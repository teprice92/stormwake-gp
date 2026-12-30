import { clamp, wrapAngle } from './util.js';
import { NORMAL } from './difficulty.js';
import { straightAhead } from './pickups.js';

const P = {};
/** What a boat knows about the humans around it (race.js). This one has nobody to be fair to. */
const FREE = { chased: false, ahead: 0 };
// Going for rings (Ring Master), in metres and m/s. Found by a sweep over all shipped tracks: see ENGINE-NOTES.md.
const RING = {
  least: 20,        // it never slows below this for one
  ramp: 42,         // up a ramp with a ring behind it: any faster and it lands in the bank
  flight: 60,       // it flies on this far past a raised one before it can steer again
  commit: 30,       // closer than this it no longer brakes to line up
  slide: 0.3,       // share of its sideways slide it steers against
  slew: 60,         // how fast its aim crosses the course: late means a steep angle, and a steep angle means missing the next one
};
// In bad weather: share of its grip in bends it no longer counts on, metres it keeps further from the edges, and share of its drift it steers against.
const FOUL = { hold: 0.14, edge: 2.5, slide: 0.55 };
// Whirlpools: metres it stays clear of the edge, and how far ahead it starts to move over. Wave machines: how far ahead it lines up for a wave.
const POOL = { clear: 2.5, look: 130 }, WAVES_LOOK = 150;
// A rival with a human on its tail, in metres and seconds: how close it takes notice, how near it stops moving over (no ramming), and how long until its nerve gives.
const DUEL = { near: 45, close: 11, rattled: 5, calm: 2.5, hold: 0.2, wide: 0.3 };
const CALM = { block: 0, storm: 0, nerve: 1 };
// Whoever is smart about it keeps boost for where it wins places: a boat to pass this close ahead, a long straight, the last stretch, or a meter this full. Metres, and share.
const SPEND = { pass: 75, run: 190, finale: 620, full: 0.72 };
const LINE_ROOM = 0.62;        // share of the half width the racing line may use: clear of the edge markers and of most rocks

/** The racing line of a track: a string pulled tight round the course, then smoothed. `lat` and its curvature `k`, per sample. */
const lines = new WeakMap();
export function lineOf(track) {
  let line = lines.get(track);
  if (line) return line;
  const n = track.n, room = track.half * LINE_ROOM, lat = new Float32Array(n), px = new Float32Array(n), pz = new Float32Array(n), k = new Float32Array(n);
  const by = (i, d) => (track.open ? clamp(i + d, 0, n - 1) : (i + n + d) % n);
  const at = (i) => { px[i] = track.x[i] - track.tz[i] * lat[i]; pz[i] = track.z[i] + track.tx[i] * lat[i]; };
  for (let i = 0; i < n; i++) at(i);
  // Long strides first, so the shape of whole bends settles before the details.
  for (const [w, times] of [[24, 60], [12, 60], [6, 40]]) for (let t = 0; t < times; t++) for (let i = 0; i < n; i++) {
    const a = by(i, -w), b = by(i, w), nx = -track.tz[i], nz = track.tx[i];
    const off = ((px[a] + px[b]) / 2 - track.x[i]) * nx + ((pz[a] + pz[b]) / 2 - track.z[i]) * nz;
    lat[i] += (clamp(off, -room, room) - lat[i]) * 0.7; at(i);
  }
  const W = 5;
  for (let i = 0; i < n; i++) {
    const a = by(i, -W), b = by(i, W), ax = px[i] - px[a], az = pz[i] - pz[a], bx = px[b] - px[i], bz = pz[b] - pz[i];
    k[i] = (2 * Math.atan2(ax * bz - az * bx, ax * bx + az * bz)) / (Math.hypot(ax, az) + Math.hypot(bx, bz) || 1);
  }
  lines.set(track, (line = { lat, k }));
  return line;
}

/** Steers a boat round the course: racing line, braking, avoidance, ramps, pickups, boost. */
export class Driver {
  /** `level`: how well it drives, from difficulty.js. `skill`: this boat's own share of it, 0 to 1. `traits`: a rival's temper (rivals.js). */
  constructor(random, skill = 0.9, level = NORMAL, traits = CALM) {
    this.traits = traits; this.rattled = 0;    // 0 to 1: how far a human close behind has got to it
    this.skill = skill; this.level = level;
    this.sure = 0;                             // seconds of clear water ahead, against its reaction time
    this.lane = (random() * 2 - 1) * 0.55;     // preferred lateral slot, -1..1
    this.random = random;
    this.timer = random() * 3;
    this.lat = null;
    this.wantBoost = false;
    this.stuck = 0;
    this.fed = 0; this.meter = 0;              // seconds since it last took a pickup, and the meter then
    this.path = null; this.asked = null;       // the hidden path it is going for, and the last one it made its mind up about
    this.plan = { key: -1, go: false, off: 0, hop: false };     // Ring Master: what it means to do about its next ring
    this.input = { throttle: 1, brake: 0, steer: 0, boost: false, jump: false, reset: false };
  }

  /** `mood.chased`: a human is close behind. `mood.ahead`: 0 to 1, how far it leads the best human.
   *  `goal`: its next ring in Ring Master (rings.js), else null. `foul`: 0 to 1, how bad the weather is.
   *  `toys`: whirlpools and wave machines (waterToys.js), or null; `clock`: seconds since GO, which the machines run by. */
  update(dt, boat, track, boats, pickups, mood = FREE, goal = null, foul = 0, toys = null, clock = 0) {
    foul *= 1 - this.traits.storm;             // some are at home in it
    const inp = this.input, { level, traits } = this, loc = boat.loc, v = Math.max(5, boat.speed);
    this.timer -= dt;
    if (this.timer < 0) {
      this.timer = 2 + this.random() * 4;
      this.lane = clamp(this.lane + (this.random() * 2 - 1) * 0.5, -0.62, 0.62);
      this.wantBoost = this.random() < level.boost - 0.3 * level.restraint * mood.ahead;
    }
    if (this.lat === null) this.lat = loc.lat;

    // Racing line: drift towards the inside of the bend coming up, or follow the proper one, or something in between.
    const kAhead = track.k[track.index(loc.s + 25 + v * 0.7)];
    const line = level.line ? lineOf(track) : null;
    let W = level.line * boat.boost;     // blue pickups lie on the rough one, so fuel comes first
    const rough = clamp(kAhead * 90, -1, 1) * track.half * 0.35;
    let lat = this.lane * track.half * 0.8 * level.wander + (line ? rough + (line.lat[track.index(loc.s + 13 + v * 0.55)] - rough) * W : rough);

    // A rival being hounded covers its pursuer's side, but not for ever: it starts to brake early and run wide, and there is the gap.
    const hunted = mood.gap < DUEL.near && !this.path;
    this.rattled = clamp(this.rattled + (hunted ? dt / DUEL.rattled : -dt / DUEL.calm), 0, 1);
    const shaken = this.rattled * (1 - traits.nerve);
    if (hunted && traits.block && mood.by && mood.gap > DUEL.close) lat += (clamp(mood.by.loc.lat, -track.half * 0.6, track.half * 0.6) - lat) * traits.block * 0.7 * (1 - shaken);
    if (shaken) lat -= clamp(kAhead * 90, -1, 1) * track.half * DUEL.wide * shaken;

    const half = track.loop / 2;
    const ahead = (s) => { let d = s - loc.s; if (d < -half) d += track.loop; if (d > half) d -= track.loop; return d; };

    // A hidden path coming up: mostly it stays on the course, now and then it dares.
    for (const c of track.shortcuts) {
      const d = ahead(c.s0);
      if (d > 0 && d < 170 && this.asked !== c) { this.asked = c; if (this.random() < (!goal ? level.dare : goal.routes.has(c) ? (level.ring || NORMAL.ring).path : 0)) this.path = c; } else if (d <= 0 && d > -half * 0.5 && this.asked === c && !this.path) this.asked = null;
    }
    // Swept into one by accident: see it through.
    if (boat.path && !boat.offCourse && !this.path) this.path = boat.path;
    if (this.path && (ahead(this.path.s1) < 0 || (ahead(this.path.s0) < -25 && !boat.path && Math.abs(loc.lat) < track.half && ahead(this.path.mouth) < 0))) { this.lane = this.path.side * 0.5; this.timer = 3; this.path = null; this.asked = null; }
    const path = this.path;

    // Drift over to the next boost pickup if it is roughly in reach and there is room in the meter.
    // Ramps, solids and traffic below can all overrule it.
    // With a human on its tail it takes one now and then and steers round the others. In the lead it leaves the red ones.
    this.fed = boat.boost > this.meter + 0.02 ? 0 : this.fed + dt; this.meter = boat.boost;
    const polite = !path && mood.chased && (this.fed < level.manners || boat.boost > 0.2);
    const hops = !mood.chased && !mood.ahead && this.wantBoost && boat.boost > 0.3;
    let target = null, near = 95, most = 0;
    const room = 1 - boat.boost;
    if (boat.boost < 0.95 && !polite && !path) for (const p of pickups.list) {
      if (!p.active || p.path || p.air || (p.hover && !hops)) continue;          // those over ramps come with the ramp
      if (p.tier === 'red' && (mood.chased || (mood.ahead > 0 && level.restraint > 0.5))) continue;
      const d = ahead(p.s);
      if (!level.smart) { if (d > 3 && d < near && Math.abs(p.lat - loc.lat) < 3 + d * 0.13) { near = d; target = p; } continue; }
      // What it would gain, less for a detour and for being far off. One that would mostly spill over is left for later.
      const reach = 3 + d * 0.13, off = Math.abs(p.lat - loc.lat), worth = pickups.worth(p), gain = Math.min(worth, room);
      if (d < 3 || d > 120 || off > reach || gain < worth * 0.4) continue;
      const score = gain * (1 - 0.35 * (Math.abs(p.lat - lat) / track.half)) * (1 - d / 260);
      if (score > most) { most = score; near = d; target = p; }
    }
    if (target) lat = target.lat;
    inp.jump = !!target?.hover && near < v * 0.62 && Math.abs(target.lat - loc.lat) < 3;

    // Ring Master: line up for the next ring. Fuel that lies well before it, and not far out of the way, comes first.
    // Those on a hidden path come with the path, and it still takes the ones on the way to its mouth.
    const ring = goal && !goal.ring.path && (!path || ahead(goal.ring.s) < ahead(path.s0)) ? this._plan(goal) : null, dRing = ring ? ahead(goal.ring.s) : -1;
    const ringing = !!ring && ring.go && dRing > 0 && dRing < 45 + v * 2.2, leap = ringing && ring.hop && !goal.ring.ramp;
    let mark = 0;                              // what it steers straight at, metres ahead: looking past it would cut the bend and miss
    if (ringing) {
      const { lat: q, r } = goal.ring;
      if (path || !target || near + 30 > dRing || Math.abs(target.lat - q) > (dRing - near) * 0.2) { lat = q + ring.off * r; W = 0; inp.jump = false; mark = dRing; }
      if (leap && dRing < v * 0.72 && dRing > v * 0.2 && Math.abs(loc.lat - q) < r * 1.2) inp.jump = true;
    }

    // Aim for a ramp if it is ahead and roughly in reach.
    let ramping = false;
    if (!path) for (const r of track.ramps) {
      const d = ahead(r.s); if (ringing && d > dRing) continue;            // past the ring: first things first
      if (d > -r.l / 2 && d < 110 && Math.abs(r.lat - loc.lat) < 5 + d * 0.16) {
        // Commit if already lined up; otherwise it is up to the current mood.
        if ((ringing && goal.ring.ramp === r) || this.wantBoost || Math.abs(r.lat - loc.lat) < r.w * 0.6) { lat = r.lat; ramping = true; if (ringing && goal.ring.ramp === r) mark = 0; break; }        // squarely up the middle, or it flies off to one side
        lat = r.lat + Math.sign(loc.lat - r.lat || 1) * (r.w / 2 + 4);
      }
    }
    if (polite && !ramping && !ringing) {
      let close = 60, spare = null;
      for (const p of pickups.list) {
        if (!p.active || p.path || p.air || p.hover) continue;
        const d = ahead(p.s);
        if (d > -3 && d < close && Math.abs(p.lat - lat) < p.r + 2) { close = d; spare = p; }
      }
      if (spare) {
        const side = Math.sign(loc.lat - spare.lat || 1), clear = spare.r + 2.2;
        lat = spare.lat + side * clear;
        if (Math.abs(lat) > track.half - 3) lat = spare.lat - side * clear;
      }
    }
    // On its way to a hidden path: the green one first if it can still be had, then along the edge and in.
    const look = path ? 11 + v * 0.4 : 13 + v * 0.55;
    if (path && !ringing) {
      const g = path.barrier?.key, d = g ? ahead(g.s) : -1;
      lat = g?.active && path.barrier.state === 'shut' && d > 4 ? g.lat : path.side * path.centre(path.ahead(loc.s, look));
    }
    // A wave machine: whoever knows the course times it and rides the wave. The others just carry on; it won't hurt them.
    const water = !path && !ringing ? toys : null;
    if (water && level.smart && !target && !ramping && !polite) for (const m of water.machines) {
      const d = ahead(m.s); if (d < -m.long || d > WAVES_LOOK || Math.abs(m.lat - loc.lat) > 6 + Math.max(0, d) * 0.16) continue;
      if (d < m.long ? m.env > 0 : water.willRun(m, d / v, clock)) lat = m.lat;
    }
    // A whirlpool: round it, on the side where there is room. That is also where its current runs with you.
    let sucked = false;
    if (toys && !path) for (const p of toys.pools) {
      const d = ahead(p.s); if (d < -p.r || d > POOL.look) continue;
      const side = -Math.sign(p.lat) || 1, clear = p.r + POOL.clear;
      if ((lat - p.lat) * side < clear) { lat = p.lat + side * clear; if (d < 70) ramping = false; mark = 0; }
      sucked = !!boat.whirl && !boat.whirl.free && boat.whirl.pool === p;
    }
    // Dodge solid props, nearest first.
    let nearest = 85;
    for (const o of track.solids) {
      const d = ahead(o.s);
      if (d < 2 || d > nearest) continue;
      const clear = o.r + 3.4;
      if (Math.abs(lat - o.lat) < clear && Math.abs(loc.lat - o.lat) < clear + 5) {
        nearest = d;
        const side = Math.sign(loc.lat - o.lat || this.lane || 1);
        let q = o.lat + side * clear;
        if (Math.abs(q) > track.half - 2 && !path) q = o.lat - side * clear;
        lat = q;
      }
    }
    // Traffic coming through: where will it be by the time this boat gets there?
    for (const v of track.traffic?.live || []) {
      const drift = v.arches ? -v.side * v.speed : v.latV, along = v.behavior === 'breach' ? 0 : v.speed, closing = Math.max(6, boat.speed - along); let risk = false;
      const clear = (q) => v.circles.every((o) => { const d = ahead(o.s); return !o.on || d < -4 || d > 90 || Math.abs(q - (o.lat + drift * (Math.max(0, d) / closing))) > o.r + 2.6; });
      if (path || !(risk = !clear(lat))) continue;
      for (let k = 1; risk && k <= 10; k++) for (const side of [Math.sign(loc.lat - v.lat) || 1, -(Math.sign(loc.lat - v.lat) || 1)]) { const q = lat + side * k * 2.4; if (risk && Math.abs(q) < track.half - 2.5 && clear(q)) { lat = q; risk = false; ramping = false; } }
    }
    // Leave room for boats directly ahead.
    if (!ramping && !path) for (const b of boats) {
      if (b === boat) continue;
      const d = ahead(b.loc.s);
      if (d > 0 && d < 20 && b.speed < boat.speed + 2 && Math.abs(b.loc.lat - lat) < 4) {
        lat = b.loc.lat + Math.sign(loc.lat - b.loc.lat || 1) * 5;
      }
    }
    const shore = track.half - 3 - FOUL.edge * foul;
    if (!path) lat = clamp(lat, -shore, shore);
    const slew = (path ? 40 : ringing ? RING.slew : level.slew) * dt;
    this.lat += clamp(lat - this.lat, -slew, slew);

    // Pure pursuit on a point ahead.
    // Into a hidden path it cuts straight for the mouth. Hugging the inside of the bend first would leave it too much to turn.
    const gate = path && !ringing && ahead(path.mouth) > 6 && ahead(path.mouth) < 125 ? path.mouth + 10 : 0;
    if (gate && !(path.barrier?.key?.active && lat === path.barrier.key.lat)) {
      const to = Math.max(gate, loc.s + 16); track.at(to, path.side * path.centre(to), P);
      // The foot of an arch or a rock in the way: past it on the side the course is on.
      const ux = P.x - boat.x, uz = P.z - boat.z, l = Math.hypot(ux, uz) || 1;
      for (const o of track.solids) {
        const d = ahead(o.s); if (d < 3 || d > to - loc.s) continue;
        const q = clamp(((o.x - boat.x) * ux + (o.z - boat.z) * uz) / l, 0, l); if (Math.hypot(boat.x + (ux / l) * q - o.x, boat.z + (uz / l) * q - o.z) > o.r + 2.6) continue;
        track.at(o.s, o.lat - path.side * (o.r + 6), P); break;
      }
    }
    else track.at(path && !ringing ? path.ahead(loc.s, look) : loc.s + (mark > 9 && mark < look * 4 ? mark : look), this.lat, P);
    // For a ring it steers by where the hull is really going: the bow alone would let it slide past on the outside.
    // The same goes for a crosswind: it points the bow up into it, or it would be set down onto the bank.
    const slide = (ringing || foul) && boat.speed > 8 ? wrapAngle(Math.atan2(boat.vx, boat.vz) - boat.yaw) * Math.max(ringing ? RING.slide : 0, FOUL.slide * foul) : 0;
    const err = wrapAngle(Math.atan2(P.x - boat.x, P.z - boat.z) - boat.yaw - slide);
    inp.steer = clamp(-err * 2.6, -1, 1);

    // Slow for bends the boat cannot hold.
    let limit = Infinity;
    if (gate) limit = Math.max(20, (boat.turn * 0.8 * Math.hypot(P.x - boat.x, P.z - boat.z)) / (2 * Math.abs(Math.sin(err)) + 1e-3));
    for (let d = 4; d < 130; d += 8) {
      const s = path ? path.ahead(loc.s, d) : loc.s + d; if (gate && s < gate) continue;
      const k = Math.abs(path && s > path.s0 && s < path.s1 ? Math.min(0.03, Math.abs(path.bend(s))) : line ? track.k[track.index(s)] * (1 - W) + line.k[track.index(s)] * W : track.k[track.index(s)]);
      if (k < 0.004) continue;
      const hold = (boat.turn * (0.68 + 0.14 * this.skill + level.hold) * (1 - FOUL.hold * foul) * (1 - DUEL.hold * shaken)) / k;
      limit = Math.min(limit, Math.sqrt(hold * hold + 2 * 15 * Math.max(0, d - 8)));
    }
    // And for rings: slow enough to turn onto this one, and from there onto the next.
    if (ringing) {
      const o = goal.ring, q = goal.after, dx = o.x - boat.x, dz = o.z - boat.z, d = Math.hypot(dx, dz), to = Math.atan2(dx, dz), grip = boat.turn * (0.68 + 0.14 * this.skill + level.hold);
      if (o.ramp) limit = Math.min(limit, Math.max(RING.ramp, Math.sqrt(RING.ramp * RING.ramp + 2 * 12 * Math.max(0, d - 40))));
      if (mark && d > RING.commit) limit = Math.min(limit, Math.max(RING.least, (grip * d) / (2 * Math.abs(Math.sin(clamp(wrapAngle(to - boat.yaw), -1.5, 1.5))) + 1e-3)));
      if (q) {
        const out = wrapAngle(Math.atan2(q.x - o.x, q.z - o.z) - to), room = Math.max(15, Math.hypot(q.x - o.x, q.z - o.z) - (o.raised ? RING.flight : 0)), hold = Math.max(RING.least, (grip * room) / (2 * Math.abs(Math.sin(clamp(out, -1.5, 1.5))) + 1e-3));
        limit = Math.min(limit, Math.sqrt(hold * hold + 2 * 15 * d));
      }
    }
    // Sliding wide with a checkpoint coming up: lift before the water throws it round the outside. Only sprints have any to miss.
    if (track.open && !path) {
      const out = loc.tx * boat.vz - loc.tz * boat.vx, to = track.gates.find((g) => g > loc.s) - loc.s;
      if (to < v * 3 && out * loc.lat > 0 && Math.abs(loc.lat + out * 1.3) > track.half + 1) limit = Math.min(limit, Math.max(24, boat.speed - 7));
    }
    const excess = boat.speed - limit;
    inp.throttle = excess > 1 ? 0.15 : 1;
    inp.brake = excess > 4 && !boat.plunge ? clamp(excess / 12, 0.2, 1) : 0;

    const straight = limit > boat.vmax * 1.25 && Math.abs(err) < 0.2;
    this.sure = straight ? this.sure + dt : 0;
    const home = track.open ? track.length - loc.s : Infinity;
    const worth = !level.smart || boat.boost > SPEND.full || home < SPEND.finale || straightAhead(track, loc.s) > SPEND.run || boats.some((b) => { if (b === boat) return false; const d = ahead(b.loc.s); return d > 4 && d < SPEND.pass; });
    // It goes over a waterfall at its own pace: rockets would carry it past the bend after the pool.
    inp.boost = straight && !boat.plunge && !(track.falls.length && track.fallAt(loc.s, 90, 0))
      && !(ringing && goal.ring.ramp && dRing < 90) && !(goal && boat.airTime > 0.2)
      && !(leap && boat.boost < 0.3)                 // it keeps enough for the jump
      && (boat.boosting || (worth && this.wantBoost && this.sure >= level.react && boat.boost > 0.28 + 0.4 * level.restraint * mood.ahead));
    // In the grip of one: power is the way out.
    if (sucked && boat.boost > 0 && Math.abs(err) < 0.8) inp.boost = true;

    // Wedged against something: ask for a respawn.
    this.stuck = Math.abs(boat.speed) < 3 || Math.abs(err) > 2 ? this.stuck + dt : 0;
    inp.reset = this.stuck > 2.5;
    if (inp.reset) this.stuck = 0;
    return inp;
  }

  /** Past the finish of a sprint: fan out and come to rest, the first ones furthest along, so that nobody stops in anybody's way.
   *  Players' boats are brought in the same way. `rank`: finishing place, of `field` boats. */
  park(dt, boat, track, rank, field) {
    const inp = this.input, { loc } = boat, stop = track.last - 60 - ((track.last - track.length - 170) * (rank - 1)) / Math.max(1, field - 1), left = stop - loc.s;
    const lat = [-0.5, 0.5, -0.1][rank % 3] * track.half; this.lat = this.lat === null ? loc.lat : this.lat + clamp(lat - this.lat, -9 * dt, 9 * dt);
    track.at(loc.s + 14 + Math.max(0, boat.speed) * 0.6, this.lat, P);
    const want = Math.sqrt(2 * 9 * Math.max(0, left)), rolling = boat.speed > 1.5 || left > 25;
    inp.steer = rolling ? clamp(-wrapAngle(Math.atan2(P.x - boat.x, P.z - boat.z) - boat.yaw) * 2.2, -1, 1) : 0;
    inp.throttle = left > 25 && boat.speed < Math.min(want, 24) ? 0.7 : 0; inp.brake = boat.speed > want && boat.speed > 1 ? clamp((boat.speed - want) / 8, 0.1, 1) : 0;
    inp.boost = inp.jump = inp.reset = false;
    return inp;
  }

  /** Made up once per ring: whether it goes for it, how far off the middle, and whether it will jump. */
  _plan({ key, ring }) {
    const p = this.plan, { go, aim, hop } = this.level.ring || NORMAL.ring;
    if (p.key !== key) Object.assign(p, { key, go: this.random() < go, off: (this.random() + this.random() - 1) * aim, hop: ring.raised && this.random() < hop });
    return p;
  }
}
