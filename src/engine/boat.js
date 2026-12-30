import { waveSample } from './waves.js';
import { swellUnder } from './chaos.js';
import { clamp, num, damp, wrapAngle } from './util.js';

export const GRAVITY = 15;
// v0.24: engines pull a good third harder on their own, 12 + 11 before. Boost keeps the thrust it had: it is for top speed, not for getting going.
const PULL = 16.5, BOOST_PULL = 1.55;                              // m/s2 at rest for the least lively boat; boost multiplies it (2.1 before)
const HALF_LEN = 2.7, HALF_BEAM = 1.2;
// Boost jump: a hop bought with meter. The full price gives 3 to 4 m of height and about 1.3 s in the air.
const JUMP_COST = 0.18, JUMP_SPEED = 11.5, JUMP_ON_RAMP = 0.35;    // share of the meter, m/s upwards, share of that added on a ramp
const AIR_PUSH = 15, AIR_PUSH_MAX = 9;                            // sideways nudge while boosting in the air, m/s2 and m/s
const DRAFT_SPEED = 0.15, DRAFT_ACCEL = 0.6;                      // what a full slipstream adds, as a share of top speed and thrust
const PLUNGE = 6;                                                 // a jump becomes a plunge once the water itself has dropped away this many metres
const FALL_PULL = 1.5, FALL_STEER = 0.8;                          // then it drops this much harder, and still answers the helm this well
const BELLY = 15;                                                 // m/s: whatever is left of a faster fall the water takes at once
const FALL_TURN = 2.6;                                            // how fast the flight path swings round to the heading, per second
const SURGE = 0.16, SURGE_MAX = 9;                                // forward speed a big landing gives back, per metre fallen and at most, m/s
const CURRENT = 1.45, CURRENT_PUSH = 2.2;                         // hidden paths are fast water: top speed and thrust
const DOWNHILL = 0.55;                                            // share of gravity that pulls a boat down sloping water
const WIND_ALONG = 0.25, WIND_AIR = 0.45, WIND_LEE = 0.3;             // share of the wind felt head-on or from astern, in the air, and between the walls of a hidden path
const K_BUOY = 62, K_DAMP = 9.5; // heave spring / damping (per unit mass)

/** Ruleset boost block to engine units. The meter runs 0..1. Rulesets write startAmount and drainPerSec out of 100
 *  and pickupAmount as 0..1; values are read by size, so either style works for any of them. Every field is optional,
 *  and fields from before v0.3 (airPerSec, nearMiss) are ignored: only pickups fill the meter.
 *  startAmount is ignored too, since v0.4: every boat starts empty. */
export function normalizeBoost(b) {
  b = b || {};
  const part = (v, d) => { v = num(v, d); return v > 1 ? v / 100 : v; };
  return { drain: Math.max(0.02, part(b.drainPerSec, 20)), red: clamp(num(b.redMultiplier, 2), 1, 5), mult: clamp(num(b.speedMult, 1.45), 1, 2.5),
    pickup: clamp(part(b.pickupAmount, 0.45), 0, 1), spacing: clamp(num(b.pickupSpacing, 120), 25, 2000), respawn: clamp(num(b.pickupRespawnSec, 2.2), 0.5, 600) };
}

const S = [{}, {}, {}, {}];
const R = {}, LIM = {}, SW = {};

export class Boat {
  constructor(def, boostRules, name) {
    this.def = def;
    this.name = name || def.name;
    const st = def.stats || {};
    const s = (k) => clamp(num(st[k], 0.5), 0, 1);
    this.boostRules = boostRules;
    this.vmax = 43 + 14 * s('topSpeed');
    this.accel = PULL + 13.5 * s('accel');
    this.turn = 0.95 + 0.6 * s('handling');
    this.grip = 1.7 + 2.3 * s('handling');
    this.boostMult = 1 + (boostRules.mult - 1) * (0.75 + 0.5 * s('boost'));
    this.mass = 0.7 + 0.8 * s('weight');
    this.pace = 1;             // AI skill / rubber-band multiplier
    this.events = [];          // drained by the presentation layer each frame
    this.loc = { i: 0, s: 0, lat: 0, tx: 0, tz: 1 };
    this.x = this.y = this.z = this.vx = this.vy = this.vz = 0;
    this.yaw = this.pitch = this.roll = this.yawRate = this.pitchRate = this.rollRate = 0;
    this.steer = 0;
    this.boost = 0;            // everyone starts empty; above 0 the boat wears its rocket form
    this.boosting = false;
    this.draft = 0;            // slipstream, 0..1, set by the race
    this.hop = false;          // in the air because of a boost jump
    this.jumpHeld = false; this.sinceJump = 9;
    this.contact = 1;
    this.airTime = 0;
    this.offCourse = false;
    this.plunge = false;       // dropping off something high
    this.clear = 0;            // metres of air between hull and water
    this.path = null;          // the hidden path it is on, if any
    this.speed = 0;            // signed forward speed, m/s
    this.throttle = 0;
    this.whirl = null;         // the whirlpool that has it: { pool, t: seconds pulled, free: let go again } (waterToys.js)
    this.gone = false; this.blow = { into: 0, speed: 0, with: null };       // blown up for the moment; and the hardest thing it ran into this step (crash.js)
    this.surf = 0; this.surfing = false;       // seconds on the face of a machine's wave
  }

  place(track, s, lat, t) {
    const p = track.at(s, lat);
    this.x = p.x; this.z = p.z; this.yaw = p.yaw;
    this.y = waveSample(p.x, p.z, t, S[0]).h;
    this.vx = this.vy = this.vz = this.pitch = this.roll = this.yawRate = this.pitchRate = this.rollRate = 0;
    this.steer = this.airTime = this.speed = 0;
    this.boosting = this.hop = this.plunge = false; this.draft = this.clear = this.surf = 0; this.surfing = false; this.whirl = null; this.path = null; this.peak = this.from = this.y;
    track.locate(this.x, this.z, -1, this.loc);
    // `locate` is global here; on tight courses pin it to the requested section.
    const i = track.index(s), d = Math.abs(((this.loc.i - i + track.n * 1.5) % track.n) - track.n / 2);
    if (d > 20) track.locate(this.x, this.z, i, this.loc);
  }

  /** The only way to refill the meter: touching a boost pickup. */
  collect(amount, tier = 'blue') {
    const before = this.boost;
    this.boost = Math.min(1, this.boost + amount);
    this.events.push({ type: 'pickup', amount: this.boost - before, tier, fresh: before === 0 });
  }

  /** `wind`: push on an average boat in m/s2, { x, z }, or null. `toys`: whirlpools and wave machines (waterToys.js), or null. */
  step(dt, t, input, track, wind = null, toys = null) {
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    const rx = -fz, rz = fx;
    let u = this.vx * fx + this.vz * fz;
    let v = this.vx * rx + this.vz * rz;
    const inWater = this.contact;
    this.steer = damp(this.steer, clamp(input.steer, -1, 1), 9, dt);
    this.throttle = input.throttle;

    // --- boost ---
    if (input.boost && this.boost > 0) {
      if (!this.boosting) this.events.push({ type: 'boostStart' });
      this.boosting = true;
      this.boost = Math.max(0, this.boost - this.boostRules.drain * dt);
    } else this.boosting = false;

    // --- boost jump: from the water, a ramp, or a moment after leaving either ---
    this.sinceJump += dt;
    if (input.jump && !this.jumpHeld && this.boost > 0 && this.sinceJump > 0.35 && (inWater > 0.1 || (this.airTime < 0.12 && !this.hop))) {
      const paid = Math.min(this.boost, JUMP_COST), power = 0.55 + 0.45 * (paid / JUMP_COST);   // the last drops still buy a small one
      this.boost -= paid;
      this.vy = this.onRamp ? this.vy + JUMP_SPEED * JUMP_ON_RAMP * power : Math.max(0, this.vy) * 0.3 + JUMP_SPEED * power;
      this.hop = true; this.sinceJump = 0;
      this.events.push({ type: 'jump', power });
    }
    this.jumpHeld = !!input.jump;

    // --- thrust and drag ---
    const vm = this.vmax * this.pace * (this.boosting ? this.boostMult : 1) * (1 + DRAFT_SPEED * this.draft) * (this.path ? CURRENT : 1);
    const grip = 0.12 + 0.88 * inWater;
    const thr = this.boosting ? 1 : input.throttle;
    const acc = this.accel * (this.boosting ? BOOST_PULL : 1) * (1 + DRAFT_ACCEL * this.draft) * (this.path ? CURRENT_PUSH : 1);
    if (u < vm) u += acc * thr * (1 - Math.max(0, u / vm) ** 2) * grip * dt;
    else u = damp(u, vm, 0.9 * grip, dt);                   // bleed off excess boost speed
    if (thr < 0.05) u = damp(u, 0, 0.35 * grip, dt);        // coast
    if (input.brake > 0) u = u > 0 ? Math.max(0, u - 24 * input.brake * grip * dt) - 0.001
      : Math.max(-9, u - 9 * input.brake * grip * dt);

    // --- steering ---
    const au = Math.abs(u);
    const low = clamp(au / 9, 0.25 * thr, 1);               // little authority at standstill
    const fast = 1 - 0.3 * clamp((au - 25) / 45, 0, 1);
    const brakeTurn = 1 + 0.35 * input.brake * (u > 8 ? 1 : 0);
    const want = -this.steer * this.turn * low * fast * brakeTurn * (u < -0.5 ? -1 : 1);
    this.yawRate = damp(this.yawRate, this.plunge ? want * FALL_STEER : want, inWater > 0.1 || this.plunge ? 6.5 : this.boosting ? 3 : 1.6, dt);
    u *= 1 - Math.min(0.02, Math.abs(this.yawRate) * 0.10 * inWater * dt);   // turning scrubs speed
    v *= Math.exp(-this.grip * (0.03 + 0.97 * inWater) * dt);
    // Rockets steer in the air, where the hull can't.
    if (this.boosting && inWater < 0.1 && v * this.steer < AIR_PUSH_MAX * Math.abs(this.steer)) v += this.steer * AIR_PUSH * dt;
    this.yaw = wrapAngle(this.yaw + this.yawRate * dt);

    if (this.plunge && u > 8) {                             // a long fall is steered: the flight path follows the bow, at no cost in speed
      const a = Math.atan2(v, u) * Math.exp(-FALL_TURN * dt), sp = Math.hypot(u, v);
      u = sp * Math.cos(a); v = sp * Math.sin(a);
    }
    // Wind shoves the hull sideways; the water it sits in gives most of that back. A heavy boat minds it less. Nobody is blown about at a
    // standstill, or down a waterfall, where the player has enough to do.
    if (wind && (wind.x || wind.z) && !this.plunge) {
      const k = (clamp(au / 12, 0, 1) * (inWater > 0.1 ? 1 : WIND_AIR) * (this.path ? WIND_LEE : 1) * dt) / Math.sqrt(this.mass / 1.1);
      u += (wind.x * fx + wind.z * fz) * WIND_ALONG * k; v += (wind.x * rx + wind.z * rz) * k;
    }
    this.vx = fx * u + rx * v; this.vz = fz * u + rz * v;
    if (toys) toys.push(this, dt);

    // --- course limits: soft shallows, then a hard wall ---
    const loc = track.locate(this.x, this.z, this.loc.i, this.loc);
    const lim = track.limit(loc.s, loc.lat, LIM), over = lim.over;
    this.offCourse = over > 0; this.path = lim.path;
    if (over > 0) {
      const side = lim.side, nx = -loc.tz * side, nz = loc.tx * side; // outward
      const k = clamp(over / 6, 0, 1);
      this.vx -= nx * 26 * k * dt; this.vz -= nz * 26 * k * dt;
      const drag = Math.exp(-0.55 * k * dt);
      this.vx *= drag; this.vz *= drag;
      if (over > lim.hard) {
        const out = this.vx * nx + this.vz * nz;
        this.x -= nx * (over - lim.hard); this.z -= nz * (over - lim.hard);
        if (out > 0) {
          this.vx -= nx * out * 1.35; this.vz -= nz * out * 1.35;
          if (out > 5) this.hit(out, true);
        }
      }
    }
    // The ends of a sprint: the water turns to treacle, then there is no more of it.
    const past = track.open ? track.beyond(loc.s) : 0;
    if (past) {
      const out = Math.sign(past), v = (this.vx * loc.tx + this.vz * loc.tz) * out;
      if (v > 0) { const k = (Math.abs(past) > 12 ? 1 : 1 - Math.exp(-7 * dt)) * v * out; this.vx -= loc.tx * k; this.vz -= loc.tz * k; }
    }
    // Sloping water: a rush on the way down. Climbs cost nothing, or nobody would like them.
    if (track.h && inWater > 0.1) {
      const run = this.vx * loc.tx + this.vz * loc.tz, slope = track.slopeAt(loc.s);
      if (slope < -0.01) { const a = Math.min(12, -slope * GRAVITY * DOWNHILL) * dt; this.vx += loc.tx * a; this.vz += loc.tz * a; }
      // Nobody climbs a waterfall.
      if (run < 2 && track.fallAt(loc.s, 4, 0)) { this.vx += loc.tx * (2 - run); this.vz += loc.tz * (2 - run); }
    }
    this.x += this.vx * dt; this.z += this.vz * dt;

    // --- buoyancy: sample the surface under bow, stern, starboard, port ---
    const sp = Math.sin(this.pitch) * HALF_LEN, sr = Math.sin(this.roll) * HALF_BEAM;
    const cfx = Math.sin(this.yaw), cfz = Math.cos(this.yaw), crx = -cfz, crz = cfx;
    let force = 0, touch = 0;
    const swell = track.traffic?.near(this.x, this.z) ? track.traffic : null;      // wakes of police and tour boats, rings from creatures
    for (let i = 0; i < 4; i++) {
      const a = i === 0 ? HALF_LEN : i === 1 ? -HALF_LEN : 0;
      const b = i === 2 ? HALF_BEAM : i === 3 ? -HALF_BEAM : 0;
      const px = this.x + cfx * a + crx * b, pz = this.z + cfz * a + crz * b, w = waveSample(px, pz, t, S[i]);
      const more = swell ? swellUnder(swell, px, pz, this.vx, this.vz, t, SW).v : 0; if (swell) w.h += SW.h;
      const py = this.y + (i === 0 ? sp : i === 1 ? -sp : i === 2 ? -sr : sr);
      const depth = w.h - py;
      const c = clamp((depth + 0.12) / 0.24, 0, 1);
      if (c > 0) {
        const surfVy = w.dt + w.dx * this.vx + w.dz * this.vz + more;  // surface speed as the boat sees it
        force += K_BUOY * clamp(depth, 0, 1.1) + K_DAMP * c * (surfVy - this.vy);
        touch += c;
      }
    }
    touch /= 4;
    this.clear = this.y - (S[0].h + S[1].h) / 2;
    if (touch) this.plunge = false; else if (track.h && this.clear > PLUNGE && !this.plunge && !this.onRamp && this.from - track.heightAt(loc.s) > PLUNGE) { this.plunge = true; this.events.push({ type: 'plunge', height: this.clear }); }
    if (touch && this.vy < -BELLY) this.vy = damp(this.vy, -BELLY, 70, dt);
    let ay = Math.max(-6, force / 4) - GRAVITY * (this.plunge && this.vy < 2 ? FALL_PULL : 1);
    this.vy += ay * dt;
    // Water that climbs like a cliff (a reversed waterfall) lifts the hull, but mustn't fire it into the sky.
    if (!touch && this.vy > 10 && track.h && Math.max(track.slopeAt(loc.s), track.slopeAt(loc.s - 12)) > 0.25) this.vy = 10;
    this.y += this.vy * dt;

    // --- ramps: a hard deck that overrides the water ---
    let onRamp = false, rampPitch = 0;
    const ramp = track.rampAt(this.x, this.z, R);
    if (ramp) {
      const gap = ramp.h - this.y;
      if (gap > 1.7) {                       // hit the side or the back of it
        const r = ramp.ramp;
        const side = r.w / 2 - Math.abs(ramp.v), back = r.l / 2 - ramp.u;
        let nx, nz, push;
        if (side < back) { const q = Math.sign(ramp.v) || 1; nx = -r.fz * q; nz = r.fx * q; push = side; }
        else { nx = r.fx; nz = r.fz; push = back; }
        this.x += nx * push; this.z += nz * push;
        const vn = this.vx * nx + this.vz * nz;
        if (vn < 0) { this.vx -= nx * vn * 1.3; this.vz -= nz * vn * 1.3; if (vn < -5) this.hit(-vn, true); }
      } else if (gap > -0.05) {
        const along = this.vx * ramp.fx + this.vz * ramp.fz;
        this.y = Math.max(this.y, ramp.h);
        // Launch speed is compressed so boosted jumps stay readable.
        this.vy = Math.max(this.vy, Math.min(along * ramp.slope * 0.72, 9.5 + along * 0.07));
        rampPitch = Math.atan(ramp.slope) * (cfx * ramp.fx + cfz * ramp.fz);
        onRamp = true;
      }
    }
    this.onRamp = onRamp;
    this.contact = onRamp ? 1 : touch;
    if (this.contact > 0 && track.h) this.from = track.heightAt(loc.s);

    // --- attitude ---
    const spd = Math.hypot(this.vx, this.vz);
    let tp, tr, kp, dp;
    if (onRamp) {
      tp = rampPitch; tr = 0; kp = 240; dp = 26;
    } else if (touch > 0.02) {
      const slopeF = Math.atan2(S[0].h - S[1].h, 2 * HALF_LEN), slopeR = Math.atan2(S[3].h - S[2].h, 2 * HALF_BEAM);
      tp = slopeF * 0.85 + 0.05 * clamp(u / 25, 0, 1) + (this.boosting ? 0.06 : 0);
      tr = slopeR * 0.6 + this.steer * 0.42 * clamp(spd / 30, 0, 1);
      kp = 70 * (0.3 + 0.7 * touch); dp = 11;
    } else {                                   // flying: nose slowly follows the arc
      tp = clamp(Math.atan2(this.vy, Math.max(12, spd)) * 0.7 + 0.04, this.plunge ? -0.62 : -0.35, 0.45);
      tr = this.steer * 0.35; kp = 9; dp = 3.5;
    }
    this.pitchRate += ((tp - this.pitch) * kp - this.pitchRate * dp) * dt;
    this.rollRate += ((tr - this.roll) * kp - this.rollRate * dp) * dt;
    this.pitch = clamp(this.pitch + this.pitchRate * dt, -0.9, 0.9);
    this.roll = clamp(this.roll + this.rollRate * dt, -0.9, 0.9);

    // --- air time and landings ---
    if (this.contact < 0.02) {
      if (!this.airTime) this.peak = this.y;
      this.airTime += dt; this.peak = Math.max(this.peak, this.y);
    } else {
      if (this.airTime > 0.22) {
        const fall = this.peak - this.y;
        if (fall > 10 && this.speed > 15) { const g = Math.min(SURGE_MAX, fall * SURGE); this.vx += cfx * g; this.vz += cfz * g; }
        this.events.push({ type: 'land', air: this.airTime, fall, power: clamp(Math.max(this.airTime / 1.4, fall / 16), 0.15, 1) });
      }
      this.airTime = 0;
      if (this.sinceJump > 0.3) this.hop = false;
    }

    this.speed = this.vx * cfx + this.vz * cfz;
  }

  /** A knock, `power` in m/s. `hard`: true for what doesn't give way, or the boat it ran into. Those can wreck it. */
  hit(power, hard = false) {
    if (hard && power > this.blow.into) { const b = this.blow, slide = Math.max(0, this.vx ** 2 + this.vz ** 2 - (0.4 * power) ** 2); b.into = power; b.speed = Math.sqrt(power * power + slide); b.with = hard === true ? null : hard; }
    this.events.push({ type: 'hit', power: clamp(power / 25, 0.1, 1) });
  }
}
