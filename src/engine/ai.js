import { clamp, wrapAngle } from './util.js';

const P = {};
/** What a boat knows about the humans around it (race.js). This one has nobody to be fair to. */
const FREE = { chased: false, ahead: 0 };
const MANNERS = 6;             // seconds an AI boat goes without another pickup while a human is on its tail

/** Steers a boat round the course: racing line, braking, avoidance, ramps, pickups, boost. */
export class Driver {
  constructor(random, skill = 0.9) {
    this.skill = skill;
    this.lane = (random() * 2 - 1) * 0.55;     // preferred lateral slot, -1..1
    this.random = random;
    this.timer = random() * 3;
    this.lat = null;
    this.wantBoost = false;
    this.stuck = 0;
    this.fed = 0; this.meter = 0;              // seconds since it last took a pickup, and the meter then
    this.input = { throttle: 1, brake: 0, steer: 0, boost: false, jump: false, reset: false };
  }

  /** `mood.chased`: a human is close behind. `mood.ahead`: 0 to 1, how far it leads the best human. */
  update(dt, boat, track, boats, pickups, mood = FREE) {
    const inp = this.input, loc = boat.loc, v = Math.max(5, boat.speed);
    this.timer -= dt;
    if (this.timer < 0) {
      this.timer = 2 + this.random() * 4;
      this.lane = clamp(this.lane + (this.random() * 2 - 1) * 0.5, -0.62, 0.62);
      this.wantBoost = this.random() < 0.55 - 0.3 * mood.ahead;
    }
    if (this.lat === null) this.lat = loc.lat;

    // Racing line: drift towards the inside of the bend coming up.
    const kAhead = track.k[track.index(loc.s + 25 + v * 0.7)];
    let lat = this.lane * track.half * 0.8 + clamp(kAhead * 90, -1, 1) * track.half * 0.35;

    const ahead = (s) => { let d = s - loc.s; if (d < -track.length / 2) d += track.length; if (d > track.length / 2) d -= track.length; return d; };

    // Drift over to the next boost pickup if it is roughly in reach and there is room in the meter.
    // Ramps, solids and traffic below can all overrule it.
    // With a human on its tail it takes one now and then and steers round the others. In the lead it leaves the red ones.
    this.fed = boat.boost > this.meter + 0.02 ? 0 : this.fed + dt; this.meter = boat.boost;
    const polite = mood.chased && (this.fed < MANNERS || boat.boost > 0.2);
    const hops = !mood.chased && !mood.ahead && this.wantBoost && boat.boost > 0.3;
    let target = null, near = 95;
    if (boat.boost < 0.95 && !polite) for (const p of pickups.list) {
      if (!p.active || p.air || (p.hover && !hops)) continue;          // those over ramps come with the ramp
      if (p.tier === 'red' && (mood.chased || mood.ahead > 0)) continue;
      const d = ahead(p.s);
      if (d > 3 && d < near && Math.abs(p.lat - loc.lat) < 3 + d * 0.13) { near = d; target = p; }
    }
    if (target) lat = target.lat;
    inp.jump = !!target?.hover && near < v * 0.62 && Math.abs(target.lat - loc.lat) < 3;

    // Aim for a ramp if it is ahead and roughly in reach.
    let ramping = false;
    for (const r of track.ramps) {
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
        if (!p.active || p.air || p.hover) continue;
        const d = ahead(p.s);
        if (d > -3 && d < close && Math.abs(p.lat - lat) < p.r + 2) { close = d; spare = p; }
      }
      if (spare) {
        const side = Math.sign(loc.lat - spare.lat || 1), clear = spare.r + 2.2;
        lat = spare.lat + side * clear;
        if (Math.abs(lat) > track.half - 3) lat = spare.lat - side * clear;
      }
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
        if (Math.abs(q) > track.half - 2) q = o.lat - side * clear;
        lat = q;
      }
    }
    // Leave room for boats directly ahead.
    if (!ramping) for (const b of boats) {
      if (b === boat) continue;
      const d = ahead(b.loc.s);
      if (d > 0 && d < 20 && b.speed < boat.speed + 2 && Math.abs(b.loc.lat - lat) < 4) {
        lat = b.loc.lat + Math.sign(loc.lat - b.loc.lat || 1) * 5;
      }
    }
    lat = clamp(lat, -track.half + 3, track.half - 3);
    this.lat += clamp(lat - this.lat, -16 * dt, 16 * dt);

    // Pure pursuit on a point ahead.
    const look = 13 + v * 0.55;
    track.at(loc.s + look, this.lat, P);
    const err = wrapAngle(Math.atan2(P.x - boat.x, P.z - boat.z) - boat.yaw);
    inp.steer = clamp(-err * 2.6, -1, 1);

    // Slow for bends the boat cannot hold.
    let limit = Infinity;
    for (let d = 4; d < 130; d += 8) {
      const k = Math.abs(track.k[track.index(loc.s + d)]);
      if (k < 0.004) continue;
      const hold = (boat.turn * (0.68 + 0.14 * this.skill)) / k;
      limit = Math.min(limit, Math.sqrt(hold * hold + 2 * 15 * Math.max(0, d - 8)));
    }
    const excess = boat.speed - limit;
    inp.throttle = excess > 1 ? 0.15 : 1;
    inp.brake = excess > 4 ? clamp(excess / 12, 0.2, 1) : 0;

    const straight = limit > boat.vmax * 1.25 && Math.abs(err) < 0.2;
    inp.boost = straight && (boat.boosting || (this.wantBoost && boat.boost > 0.28 + 0.4 * mood.ahead));

    // Wedged against something: ask for a respawn.
    this.stuck = Math.abs(boat.speed) < 3 || Math.abs(err) > 2 ? this.stuck + dt : 0;
    inp.reset = this.stuck > 2.5;
    if (inp.reset) this.stuck = 0;
    return inp;
  }
}
