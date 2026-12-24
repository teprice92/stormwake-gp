import { clamp, wrapAngle } from './util.js';
import { NORMAL } from './difficulty.js';

const P = {};
/** What a boat knows about the humans around it (race.js). This one has nobody to be fair to. */
const FREE = { chased: false, ahead: 0 };
const LINE_ROOM = 0.62;        // share of the half width the racing line may use: clear of the edge markers and of most rocks

/** The racing line of a track: a string pulled tight round the course, then smoothed. `lat` and its curvature `k`, per sample. */
const lines = new WeakMap();
export function lineOf(track) {
  let line = lines.get(track);
  if (line) return line;
  const n = track.n, room = track.half * LINE_ROOM, lat = new Float32Array(n), px = new Float32Array(n), pz = new Float32Array(n), k = new Float32Array(n);
  const at = (i) => { px[i] = track.x[i] - track.tz[i] * lat[i]; pz[i] = track.z[i] + track.tx[i] * lat[i]; };
  for (let i = 0; i < n; i++) at(i);
  // Long strides first, so the shape of whole bends settles before the details.
  for (const [w, times] of [[24, 60], [12, 60], [6, 40]]) for (let t = 0; t < times; t++) for (let i = 0; i < n; i++) {
    const a = (i + n - w) % n, b = (i + w) % n, nx = -track.tz[i], nz = track.tx[i];
    const off = ((px[a] + px[b]) / 2 - track.x[i]) * nx + ((pz[a] + pz[b]) / 2 - track.z[i]) * nz;
    lat[i] += (clamp(off, -room, room) - lat[i]) * 0.7; at(i);
  }
  const W = 5;
  for (let i = 0; i < n; i++) {
    const a = (i + n - W) % n, b = (i + W) % n, ax = px[i] - px[a], az = pz[i] - pz[a], bx = px[b] - px[i], bz = pz[b] - pz[i];
    k[i] = (2 * Math.atan2(ax * bz - az * bx, ax * bx + az * bz)) / (Math.hypot(ax, az) + Math.hypot(bx, bz));
  }
  lines.set(track, (line = { lat, k }));
  return line;
}

/** Steers a boat round the course: racing line, braking, avoidance, ramps, pickups, boost. */
export class Driver {
  /** `level`: how well it drives, from difficulty.js. `skill`: this boat's own share of it, 0 to 1. */
  constructor(random, skill = 0.9, level = NORMAL) {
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
    this.input = { throttle: 1, brake: 0, steer: 0, boost: false, jump: false, reset: false };
  }

  /** `mood.chased`: a human is close behind. `mood.ahead`: 0 to 1, how far it leads the best human. */
  update(dt, boat, track, boats, pickups, mood = FREE) {
    const inp = this.input, { level } = this, loc = boat.loc, v = Math.max(5, boat.speed);
    this.timer -= dt;
    if (this.timer < 0) {
      this.timer = 2 + this.random() * 4;
      this.lane = clamp(this.lane + (this.random() * 2 - 1) * 0.5, -0.62, 0.62);
      this.wantBoost = this.random() < level.boost - 0.3 * level.restraint * mood.ahead;
    }
    if (this.lat === null) this.lat = loc.lat;

    // Racing line: drift towards the inside of the bend coming up, or follow the proper one, or something in between.
    const kAhead = track.k[track.index(loc.s + 25 + v * 0.7)];
    const line = level.line ? lineOf(track) : null, W = level.line * boat.boost;     // blue pickups lie on the rough one, so fuel comes first
    const rough = clamp(kAhead * 90, -1, 1) * track.half * 0.35;
    let lat = this.lane * track.half * 0.8 * level.wander + (line ? rough + (line.lat[track.index(loc.s + 13 + v * 0.55)] - rough) * W : rough);

    const half = track.length / 2;
    const ahead = (s) => { let d = s - loc.s; if (d < -half) d += track.length; if (d > half) d -= track.length; return d; };

    // A hidden path coming up: mostly it stays on the course, now and then it dares.
    for (const c of track.shortcuts) {
      const d = ahead(c.s0);
      if (d > 0 && d < 170 && this.asked !== c) { this.asked = c; if (this.random() < level.dare) this.path = c; } else if (d <= 0 && d > -half * 0.5 && this.asked === c && !this.path) this.asked = null;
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

    // Aim for a ramp if it is ahead and roughly in reach.
    let ramping = false;
    if (!path) for (const r of track.ramps) {
      const d = ahead(r.s);
      if (d > -r.l / 2 && d < 110 && Math.abs(r.lat - loc.lat) < 5 + d * 0.16) {
        // Commit if already lined up; otherwise it is up to the current mood.
        if (this.wantBoost || Math.abs(r.lat - loc.lat) < r.w * 0.6) { lat = r.lat; ramping = true; break; }
        lat = r.lat + Math.sign(loc.lat - r.lat || 1) * (r.w / 2 + 4);
      }
    }
    if (polite && !ramping) {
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
    if (path) {
      const g = path.barrier?.key, d = g ? ahead(g.s) : -1;
      lat = g?.active && path.barrier.state === 'shut' && d > 4 ? g.lat : path.side * path.centre(path.ahead(loc.s, look));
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
    if (!path) lat = clamp(lat, -track.half + 3, track.half - 3);
    const slew = (path ? 40 : level.slew) * dt;
    this.lat += clamp(lat - this.lat, -slew, slew);

    // Pure pursuit on a point ahead.
    // Into a hidden path it cuts straight for the mouth. Hugging the inside of the bend first would leave it too much to turn.
    const gate = path && ahead(path.mouth) > 6 && ahead(path.mouth) < 125 ? path.mouth + 10 : 0;
    if (gate && !(path.barrier?.key?.active && lat === path.barrier.key.lat)) track.at(Math.max(gate, loc.s + 16), path.side * path.centre(Math.max(gate, loc.s + 16)), P);
    else track.at(path ? path.ahead(loc.s, look) : loc.s + look, this.lat, P);
    const err = wrapAngle(Math.atan2(P.x - boat.x, P.z - boat.z) - boat.yaw);
    inp.steer = clamp(-err * 2.6, -1, 1);

    // Slow for bends the boat cannot hold.
    let limit = Infinity;
    if (gate) limit = Math.max(20, (boat.turn * 0.8 * Math.hypot(P.x - boat.x, P.z - boat.z)) / (2 * Math.abs(Math.sin(err)) + 1e-3));
    for (let d = 4; d < 130; d += 8) {
      const s = path ? path.ahead(loc.s, d) : loc.s + d; if (gate && s < gate) continue;
      const k = Math.abs(path && s > path.s0 && s < path.s1 ? Math.min(0.03, Math.abs(path.bend(s))) : line ? track.k[track.index(s)] * (1 - W) + line.k[track.index(s)] * W : track.k[track.index(s)]);
      if (k < 0.004) continue;
      const hold = (boat.turn * (0.68 + 0.14 * this.skill + level.hold)) / k;
      limit = Math.min(limit, Math.sqrt(hold * hold + 2 * 15 * Math.max(0, d - 8)));
    }
    const excess = boat.speed - limit;
    inp.throttle = excess > 1 ? 0.15 : 1;
    inp.brake = excess > 4 && !boat.plunge ? clamp(excess / 12, 0.2, 1) : 0;

    const straight = limit > boat.vmax * 1.25 && Math.abs(err) < 0.2;
    this.sure = straight ? this.sure + dt : 0;
    // It goes over a waterfall at its own pace: rockets would carry it past the bend after the pool.
    inp.boost = straight && !boat.plunge && !(track.falls.length && track.fallAt(loc.s, 90, 0)) && (boat.boosting || (this.wantBoost && this.sure >= level.react && boat.boost > 0.28 + 0.4 * level.restraint * mood.ahead));

    // Wedged against something: ask for a respawn.
    this.stuck = Math.abs(boat.speed) < 3 || Math.abs(err) > 2 ? this.stuck + dt : 0;
    inp.reset = this.stuck > 2.5;
    if (inp.reset) this.stuck = 0;
    return inp;
  }
}
