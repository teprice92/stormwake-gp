// Traffic that isn't racing: police boats, tour boats and things that live down there. They come through on a timetable, always
// announced, and leave swell behind that lifts any hull crossing it. State for one race. No Three.js in here.
import { waveHeight } from './waves.js';
import { clamp, damp, hashString, num, rng, smooth } from './util.js';

/** Used when neither the track nor the content module has a timetable. */
export const DEFAULT_CHAOS = [
  { type: 'tour', name: 'Harbor Hopper', firstSec: 12, intervalSec: 36, speed: 0.45, behavior: 'cross' },
  { type: 'police', name: 'Wake Patrol', firstSec: 24, intervalSec: 36, speed: 1.15, behavior: 'pursue' },
  { type: 'creature', name: 'Deep Blue', firstSec: 36, intervalSec: 72, speed: 0.9, behavior: 'breach' },
];
const PACE = 46;                       // m/s: speed 1 in a timetable
const LATE = 9;                        // seconds a pass may wait for a clear moment before it is called off
const KEEP = 0.62;                     // share of its speed a boat keeps through a collision, whatever it hit
const BRUISE = 0.9;                    // seconds before the same boat can be slowed by traffic again
const GRID = 9;                        // nothing comes through in the first seconds
export const NOTICE = { pursue: 125, cross: 270, breach: 330 };        // metres at which a player is told

/** Outline of each kind as circles along its keel, [metres ahead of the middle, radius], and the height it can be jumped at. */
const BODY = {
  police: { circles: [[2.6, 1.5], [0, 1.9], [-2.6, 1.9]], top: 3, ridge: 0.62, wide: 2.2, size: 1.28 },
  tour: { circles: [[6.4, 1.7], [3.2, 2.5], [0, 2.6], [-3.2, 2.6], [-6.4, 2.4]], top: 5.4, ridge: 0.95, wide: 3.4, size: 2.1 },
  creature: { circles: [[4, 1.5], [0, 2.1], [-4, 1.4]], top: 3, ridge: 0.8, wide: 2.6, size: 1.6 },
};
// The serpent crosses as a head and three arches. Boats fit through the arches, so only where it enters the water is solid.
const ARCH = { r: 3.7, at: [-7.5, -18.5, -29.5], tail: -38 };
const LEAP = 1.85, LEAP_HIGH = 7.2;    // seconds and metres of one leap

/** Swell: a ridge along each arm of a wake, and rings from things falling in. The view draws the same numbers. */
export const SWELL = { cells: 56, gap: 3.4, grow: 4.4, ease: 0.42, fade: 0.3, sharp: 1.7, ringSpeed: 10.5, ringFade: 0.55, ringWide: 2.6 };
/** How far out an arm has spread `age` seconds after the boat passed. */
export const armAt = (wide, age) => wide + (SWELL.grow / SWELL.ease) * (1 - Math.exp(-SWELL.ease * age));

/** What a creature looks like follows from what its author called it. */
export const speciesOf = (pass) => (/ray|manta|skate/i.test(pass.name) ? 'ray' : /eel|serpent|snake|worm|dragon|kraken/i.test(pass.name) ? 'serpent' : 'whale');

const W = {}, F = {};

class Visitor {
  constructor(pass, i, track) {
    this.pass = pass; this.i = i; this.track = track; this.name = pass.name || 'Traffic';
    this.type = BODY[pass.type] ? pass.type : 'tour'; this.behavior = NOTICE[pass.behavior] ? pass.behavior : { police: 'pursue', creature: 'breach' }[this.type] || 'cross';
    this.species = this.type === 'creature' ? speciesOf(pass) : null; this.body = BODY[this.type]; this.size = this.body.size;
    // The serpent only makes sense crossing. Told to travel along the course, it swims like the others.
    this.arches = this.species === 'serpent' && this.behavior === 'breach';
    this.pace = clamp(num(pass.speed, 1), 0.1, 2) * PACE; this.first = Math.max(GRID, num(pass.firstSec, 15)); this.every = Math.max(5, num(pass.intervalSec, 40)); this.turn = 0;
    this.loc = { s: 0, lat: 0, tx: 0, tz: 1 }; this.wake = { lat: new Float32Array(26), at: new Int32Array(26).fill(-1e6) };
    this.circles = (this.arches ? [[0, 1.7], ...ARCH.at.flatMap((a) => [[a + ARCH.r, 1.05], [a - ARCH.r, 1.05]]), [ARCH.tail, 0.9]] : this.body.circles).map(([ahead, r]) => ({ ahead, r, x: 0, z: 0, s: 0, lat: 0, low: 0, top: 0, on: true }));
    this.trail = []; this.ring = null; this.told = new Set(); this.bruised = new Map();
    this.boat = this;                                              // slipstreams treat it like an entry of the race
    // What the drawing side expects of any boat.
    Object.assign(this, { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, vx: 0, vy: 0, vz: 0, speed: 0, steer: 0, contact: 1, airTime: 0, boost: 0, boosting: false, draft: 0, onRamp: false, active: false, state: 'idle', progress: 0, warn: 0 });
  }
  /** Seconds on the race clock at which its next pass is due. */
  get due() { return this.first + this.turn * this.every; }
}

export class Chaos {
  /** `passes`: the timetable. `cap`: how many may be out at once; the game lowers it for split screens and slow machines. */
  constructor(track, passes, seed = 1) {
    this.track = track; this.random = rng(hashString(`chaos-${seed}`)); this.cap = 2; this.events = [];
    this.cast = (Array.isArray(passes) ? passes : []).filter((p) => p && typeof p === 'object').slice(0, 6).map((p, i) => new Visitor(p, i, track));
    this.live = [];
    // What a visitor has to steer round: solid props, and ramps, which it can't use.
    this.blocks = [...track.solids.map((o) => ({ s: o.s, lat: o.lat, r: o.r, l: o.r, o })), ...track.ramps.map((r) => ({ s: r.s, lat: r.lat, r: r.w / 2 + 0.5, l: r.l / 2 }))];
    track.traffic = this.cast.length ? this : null;                // boats look here for extra water, AI boats for things to avoid
  }
  _gap(a, b) { return this.track.gap(a, b); }

  step(dt, clock, time, entries) {
    this.time = time;
    if (!this.cast.length) return;
    const racing = entries.filter((e) => e.finishTime === null), humans = racing.filter((e) => e.player >= 0);
    this.watch = humans.length ? humans : entries.some((e) => e.player >= 0) ? [] : racing.slice(0, 1);     // attract mode follows a boat of the field
    for (const v of this.cast) if (!v.active && clock >= v.due) this._begin(v, clock, racing);
    for (const v of this.live) {
      v.age += dt;
      if (v.behavior === 'breach') this._breach(v, dt, time); else this._travel(v, dt, time, racing);
      if (v.active) { this._tell(v); this._bump(v, entries, time); }
    }
    if (this.live.some((v) => !v.active)) this.live = this.live.filter((v) => v.active);
  }

  /** Try to send one out. It waits while there is no room, no clear stretch of water or nobody left to see it. */
  _begin(v, clock, racing) {
    if (clock > v.due + LATE || !this.watch.length) { v.turn++; return; }
    // A site search is not for every physics step.
    if (this.live.length >= this.cap || (v.retry = (v.retry || 0) + 1) % 30 !== 1) return;
    const e = this.watch[Math.floor(this.random() * this.watch.length)], { track } = this, L = track.length;
    if (e.player >= 0 && e.lap >= (this.laps || Infinity) && L - e.boat.loc.s < 420) return;          // leave the run to the flag alone
    if (this.live.some((o) => o.behavior === v.behavior)) return;
    const { s: at } = e.boat.loc, gap = (s, q) => this._gap(s, q.boat.loc.s);
    let s = null;
    if (v.behavior === 'pursue') s = [155, 185, 215].map((d) => at - d).find((q) => !(q < track.first + 20) && this.watch.every((h) => gap(q, h) < -110 || gap(q, h) > 260));
    else if (v.behavior === 'cross') s = [290, 330, 380].map((d) => at + d).find((q) => !this._falls(q, 60, 260) && this.watch.every((h) => gap(q, h) < -90 || gap(q, h) > 240));
    else {
      // Out of the water just before the player gets there: warned about three seconds ahead, crossing as they arrive.
      const v0 = Math.max(26, e.boat.speed), need = v.arches ? 3.4 : 3;
      for (let d = v0 * need; d < v0 * need + 170 && s === null; d += 6) if (this._open(at + d, v.arches ? 10 : 34)) s = at + d;
      if (s !== null && this.watch.some((h) => h !== e && Math.abs(gap(s, h)) < 60)) s = null;
    }
    if (s == null) return;
    Object.assign(v, { active: true, state: 'coming', s, progress: s, age: 0, side: this.random() < 0.5 ? -1 : 1, for: e, y: -100, vy: 0, roll: 0, pitch: 0, contact: 1, warn: 0, hops: 0, latV: 0, retry: 0, think: 0 });
    v.turn++; v.told.clear(); v.bruised.clear(); v.trail.length = 0; v.wake.at.fill(-1e6); v.yaw = NaN;
    v.lat = v.behavior === 'cross' ? v.side * (track.half - 5) : v.behavior === 'pursue' ? this._lane(v, 0, racing) : v.side * (track.half + 3); v.speed = v.behavior === 'cross' ? v.pace : v.behavior === 'pursue' ? Math.max(v.pace, e.boat.speed) : 0;
    this.live.push(v);
    this.events.push({ type: 'begin', v });
  }
  _falls(s, before, after) { for (let d = -before; d <= after; d += 20) if (this.track.fallAt(s + d, 10, 10)) return true; return false; }
  /** Room for something to cross from bank to bank here: no falls, ramps, props or hidden mouths, and not in a tight bend. */
  _open(s, reach) {
    const { track } = this;
    if (this._falls(s, 45, 45) || Math.abs(track.k[track.index(s)]) > 0.013 || Math.abs(track.slopeAt(s)) > 0.12) return false;
    if (track.shortcutAt(s, 1) || track.shortcutAt(s, -1)) return false;
    return !this.blocks.some((o) => { const d = this._gap(o.s, s); return d > -8 - o.l && d < reach + o.l; });
  }

  /** Best lateral position to hold, given where it would like to be. Players weigh most, then rock, then everyone else. */
  _lane(v, want, racing) {
    const { track } = this, edge = track.half - v.body.wide - 1.4, look = 26 + v.speed * 1.5, wide = v.body.wide;
    let best = want, low = Infinity;
    for (let i = 0; i <= 12; i++) {
      const lat = edge * (i / 6 - 1); let cost = Math.abs(lat - want) * 0.06 + Math.abs(lat - v.lat) * 0.05;
      for (const o of this.blocks) {
        const d = this._gap(o.s, v.s); if (d < -8 - o.l || d > look + o.l) continue;
        const gap = Math.abs(lat - o.lat) - o.r - wide; if (gap < 1.5) cost += (1.5 - gap) * 4;
      }
      for (const e of racing) {
        const d = this._gap(e.boat.loc.s, v.s); if (d < -12 || d > (e.boat.speed > v.speed ? 14 : look)) continue;
        const gap = Math.abs(lat - e.boat.loc.lat) - 1.6 - wide, human = e.player >= 0; if (gap < (human ? 3.2 : 1)) cost += ((human ? 3.2 : 1) - gap) * (human ? 3 : 0.8);
      }
      if (cost < low) { low = cost; best = lat; }
    }
    v.crowd = low;
    return best;
  }

  /** Police and tour boats: along the course, one racing through, the other wandering from bank to bank. */
  _travel(v, dt, time, racing) {
    const { track } = this, chase = v.behavior === 'pursue'; let speed = v.pace;
    const near = this.watch.reduce((m, h) => { const d = this._gap(v.s, h.boat.loc.s); return Math.abs(d) < Math.abs(m) ? d : m; }, Infinity);
    if (chase) {
      const h = v.for.boat, d = this._gap(v.s, h.loc.s);
      if (!v.past) { speed = clamp(h.speed + (d < -60 ? 19 : 12), Math.min(v.pace, 40), 88); if (v.crowd > 6 && d < -8) speed = Math.min(speed, h.speed); } else speed = Math.max(v.pace, Math.min(h.speed + 20, 84));
      v.past = d > 30 || v.for.finishTime !== null;
    }
    // The end: well past everybody, or everybody well past it. A tour boat stops short of a waterfall.
    const seen = this.watch.some((h) => { const d = this._gap(v.s, h.boat.loc.s); return d > -75 && d < (chase ? 230 : 420); });
    if ((!seen && v.age > 2) || v.age > 60 || (!seen && !this.watch.length)) { if (!chase || v.past || v.age > 60 || !this.watch.length) { this._end(v); return; } }
    if (!chase && track.falls.length && track.fallAt(v.s, 70, 0)) speed = 0;
    v.speed = damp(v.speed, speed, chase ? 1.8 : 0.8, dt);
    if (!((v.think = (v.think || 0) - dt) > 0)) {
      v.think = 0.12;
      if (!chase) { v.sweep = (v.sweep ?? 0) + 0.12 * v.speed; v.want = v.side * (track.half - 5) * Math.cos((v.sweep / (track.half * 5.5)) * Math.PI); }
      v.hold = this._lane(v, chase ? v.hold ?? v.lat : v.want, racing);
    }
    const top = chase ? 13 : Math.max(3, v.speed * 0.36), rate = clamp((v.hold - v.lat) * 1.6, -top, top);
    v.latV = damp(v.latV, rate, 3, dt); v.lat += v.latV * dt; v.s += v.speed * dt; v.progress += v.speed * dt;
    if (track.open && v.s > track.last - 24) { v.s = track.last - 24; v.speed = 0; }          // nowhere left to go
    const p = track.at(v.s, v.lat, F); this._put(v, p.x, p.z, dt);
    v.loc.s = track.wrap(v.s); v.loc.lat = v.lat; v.loc.tx = p.tx; v.loc.tz = p.tz;
    // Ride the water; off a fall, drop like everybody else.
    const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw), l = v.size * 2.4, bow = waveHeight(v.x + fx * l, v.z + fz * l, time), stern = waveHeight(v.x - fx * l, v.z - fz * l, time), y = (bow + stern) / 2 - 0.22;
    if (v.y < -90) { v.y = y; v.vy = 0; }
    v.vy -= 20 * dt; const free = v.y + v.vy * dt;
    if (free <= y) { v.vy = clamp((y - v.y) / dt, -12, 6); v.y = y; v.contact = 1; } else { v.y = free; v.contact = 0; }
    const heave = v.contact ? Math.atan2(bow - stern, l * 2) * 0.8 + (chase ? 0.06 : 0) : clamp(v.vy * 0.02, -0.5, 0.1);
    v.pitch = damp(v.pitch, heave, 5, dt); v.steer = clamp(v.latV / 9, -1, 1); v.roll = damp(v.roll, v.steer * (chase ? 0.3 : 0.06) + (chase ? 0 : 0.03 * Math.sin(time * 1.1)), 4, dt);
    v.warn = damp(v.warn, chase ? (near < 6 && near > -NOTICE.pursue ? 1 : 0) : near > 0 && near < NOTICE.cross ? 0.8 : 0, 4, dt);
    this._mark(v, time);
    if (v.contact) this._leave(v, time);
    const c = Math.floor(v.progress / 2), i = ((c % 26) + 26) % 26; v.wake.lat[i] = v.lat; v.wake.at[i] = v.contact ? c : -1e6;
  }

  /** From bank to bank. First the water boils along the line it will take, then it comes. */
  _breach(v, dt, time) {
    const { track } = this, warn = 1.7, wide = track.half + 3; v.latV = 0;
    v.warn = damp(v.warn, v.age < warn || v.hops ? 1 : 0.4, 5, dt);
    if (v.arches) {
      const speed = clamp(v.pace * 0.42, 11, 21), u = v.age - warn, end = (wide * 2 - ARCH.tail + 8) / speed;
      v.head = -wide - 6 + Math.max(0, u) * speed; v.speed = u > 0 ? speed : 0;       // metres across, in its own direction
      if (u > end) { this._end(v); return; }
      const p = track.at(v.s, v.side * clamp(-v.head, -wide - 8, wide + 8), F); this._face(v, p, dt); v.x = p.x; v.z = p.z; v.lat = -v.side * v.head;
      // It slides under at both banks.
      for (const o of v.circles) { const a = v.head + o.ahead; o.lat = -v.side * a; const q = track.at(v.s, o.lat, F); o.x = q.x; o.z = q.z; o.s = v.s; o.on = u > 0 && Math.abs(a) < wide - 1; o.low = waveHeight(q.x, q.z, time) - 3; o.top = o.low + (o.ahead ? 5.6 : 7); }
      v.y = waveHeight(v.x, v.z, time); v.contact = u > 0 && Math.abs(v.head) < wide ? 1 : 0;
      if (v.contact) this._leave(v, time);
    } else {
      // Two leaps, the second back the other way and further on. Mid-leap there is room underneath.
      const u = (v.age - warn - v.hops * (LEAP + 0.9)) / LEAP, dir = v.hops % 2 ? -v.side : v.side, reach = Math.min(track.half - 1, 19), s = v.s + v.hops * 26;
      const k = clamp(u, 0, 1), lat = dir * reach * (1 - 2 * k), p = track.at(s, lat, F); this._face(v, p, dt, dir);
      const ground = waveHeight(p.x, p.z, time), y = ground - 2.4 + (LEAP_HIGH + 2.4) * 4 * k * (1 - k), wet = y < ground - 0.6;
      if (u > 0 && v.under && !wet) { this._splash(v, p, time, 0.7); this.events.push({ type: 'leap', v }); }
      if (u > 0 && !v.under && wet) { this._splash(v, p, time, 1); this.events.push({ type: 'dive', v }); }
      v.under = wet || u <= 0; v.x = p.x; v.z = p.z; v.y = u <= 0 || u >= 1 ? ground - 9 : y; v.lat = lat; v.speed = (2 * reach) / LEAP; v.contact = 0;
      v.pitch = Math.atan2((LEAP_HIGH + 2.4) * 4 * (1 - 2 * k) / LEAP, v.speed); v.roll = v.species === 'ray' ? 0.35 * Math.sin(k * 6) : 0.5 * (k - 0.5);
      for (const o of v.circles) { const a = lat - (dir * o.ahead * Math.cos(v.pitch)), q = track.at(s, a, F); o.x = q.x; o.z = q.z; o.s = s; o.lat = a; const c = v.y + o.ahead * Math.sin(v.pitch); o.low = c - o.r; o.top = c + o.r; o.on = u > 0 && u < 1 && o.top > ground; }
      if (u >= 1 && v.hops === 0 && this._open(v.s + 26, 8)) { v.hops = 1; v.under = true; } else if (u > 1.9) { this._end(v); return; }
    }
    v.loc.s = track.wrap(v.s);
  }
  _face(v, p, dt, dir = v.side) { v.yaw = Math.atan2(p.tz * dir, -p.tx * dir); v.vx = Math.sin(v.yaw) * v.speed; v.vz = Math.cos(v.yaw) * v.speed; }
  _put(v, x, z, dt) {
    if (Number.isFinite(v.yaw)) { v.vx = (x - v.x) / dt; v.vz = (z - v.z) / dt; if (v.speed > 2) { const to = Math.atan2(v.vx, v.vz); v.yaw += Math.atan2(Math.sin(to - v.yaw), Math.cos(to - v.yaw)) * Math.min(1, dt * 7); } } else { v.yaw = Math.atan2(F.tx, F.tz); v.vx = Math.sin(v.yaw) * v.speed; v.vz = Math.cos(v.yaw) * v.speed; }
    v.x = x; v.z = z;
  }
  /** Where its solid parts are now. */
  _mark(v) {
    const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw), turn = Math.sin(Math.atan2(v.latV, Math.max(4, v.speed)));
    for (const o of v.circles) { o.x = v.x + fx * o.ahead; o.z = v.z + fz * o.ahead; o.s = v.loc.s + o.ahead; o.lat = v.lat + turn * o.ahead; o.low = v.y - 2; o.top = v.y + v.body.top; o.on = true; }
  }
  _end(v) { v.active = false; v.past = false; v.hold = undefined; v.sweep = 0; v.warn = 0; v.contact = 0; v.speed = 0; v.under = true; this.events.push({ type: 'end', v }); }

  /** Each player hears about it once, when it matters to them. */
  _tell(v) {
    for (const h of this.watch) {
      if (h.player < 0 || v.told.has(h.player)) continue;
      const d = this._gap(v.loc.s, h.boat.loc.s), range = NOTICE[v.behavior];
      if (v.behavior === 'pursue' ? d < 0 && d > -range : d > 0 && d < range) { v.told.add(h.player); this.events.push({ type: 'warn', v, player: h.player }); }
    }
  }

  // ---- swell ----
  _leave(v, time) {
    const T = v.trail, back = v.arches ? 0 : v.size * 2.6, x = v.x - Math.sin(v.yaw) * back, z = v.z - Math.cos(v.yaw) * back, last = T[0];
    if (last && Math.hypot(last.x - x, last.z - z) < SWELL.gap) return;
    const power = v.body.ridge * smooth(6, v.type === 'police' ? 40 : 18, v.speed);
    T.unshift({ x, z, rx: -Math.cos(v.yaw), rz: Math.sin(v.yaw), t: time, power, joined: !!last && Math.hypot(last.x - x, last.z - z) < SWELL.gap * 4 });
    if (T.length > SWELL.cells) T.length = SWELL.cells;
  }
  _splash(v, p, time, power) { v.ring = { x: p.x, z: p.z, t: time, power: 1.15 * power }; }

  /** Anything to feel near here? Asked once per boat and step, so the rest can be skipped. */
  near(x, z) {
    for (const v of this.cast) {
      if (v.ring && Math.abs(v.ring.x - x) < 55 && Math.abs(v.ring.z - z) < 55 && this.time - v.ring.t < 5) return true;
      for (let i = 0; i < v.trail.length; i += 6) if (Math.abs(v.trail[i].x - x) < 40 && Math.abs(v.trail[i].z - z) < 40) return true;
    }
    return false;
  }
  /** Extra height of the water at a point. */
  lift(x, z, t) {
    let h = 0;
    for (const v of this.cast) {
      const g = v.ring;
      if (g) { const age = t - g.t; if (age >= 0 && age < 6) { const d = (Math.hypot(x - g.x, z - g.z) - 2 - SWELL.ringSpeed * age) / SWELL.ringWide; if (d < 3 && d > -3) h += g.power * Math.exp(-d * d - SWELL.ringFade * age); } }
      let near = 900, c = null;
      for (const q of v.trail) { const d = (q.x - x) ** 2 + (q.z - z) ** 2; if (d < near) { near = d; c = q; } }
      if (!c) continue;
      const age = Math.max(0, t - c.t), across = Math.abs((x - c.x) * c.rx + (z - c.z) * c.rz), d = (across - armAt(v.body.wide, age)) / SWELL.sharp;
      // Nearest cell too far along: past the end of the trail.
      if (d < 3 && d > -3 && Math.abs((x - c.x) * c.rz - (z - c.z) * c.rx) < SWELL.gap * 1.5) h += c.power * smooth(0, 0.35, age) * Math.exp(-d * d - SWELL.fade * age);
    }
    return h;
  }

  // ---- contact ----
  /** Nobody is stopped dead or trapped: whoever it is slides off sideways and keeps most of their speed. */
  _bump(v, entries, time) {
    for (const e of entries) {
      const b = e.boat;
      if (e.wreck || e.shield > 0) continue;
      if (Math.abs(b.x - v.x) > 46 || Math.abs(b.z - v.z) > 46) continue;
      const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw);
      for (const o of v.circles) {
        if (!o.on || b.y > o.top || b.y + 1.7 < o.low) continue;
        const a = clamp((o.x - b.x) * fx + (o.z - b.z) * fz, -1.7, 1.7), dx = b.x + fx * a - o.x, dz = b.z + fz * a - o.z, d = Math.hypot(dx, dz) || 0.01, gap = d - o.r - 1.55;
        if (gap >= 0) continue;
        // Mostly across the course, towards the side it is already on.
        const { tx, tz } = b.loc, rx = -tz, rz = tx, room = this.track.half - 2 - Math.abs(b.loc.lat), side = Math.sign(room < 1 && !v.arches ? -b.loc.lat : dx * rx + dz * rz || v.latV || 1);
        const lx = (dx / d) * tx + (dz / d) * tz; let nx = rx * side + tx * lx * 0.4, nz = rz * side + tz * lx * 0.4; const l = Math.hypot(nx, nz); nx /= l; nz /= l;
        const push = Math.min(-gap, 0.22); b.x += nx * push; b.z += nz * push;
        const vn = (b.vx - v.vx) * (dx / d) + (b.vz - v.vz) * (dz / d);
        if (vn >= 0 || time - (v.bruised.get(b) ?? -9) < BRUISE) { b.vx += nx * push * 6; b.vz += nz * push * 6; continue; }
        v.bruised.set(b, time);
        const was = b.speed, keep = Math.max(KEEP, 1 - Math.min(1, -vn / 60)), shove = Math.min(9, 3 - vn * 0.18);
        if (was > 0 && v.speed < was) { b.vx *= keep; b.vz *= keep; }
        const had = Math.hypot(b.vx, b.vz) / (was > 0 && v.speed < was ? keep : 1);
        b.vx += nx * shove; b.vz += nz * shove;
        // The shove may point backwards a little. It never costs more than promised.
        const left = Math.hypot(b.vx, b.vz); if (left > 0.1 && left < had * KEEP) { b.vx *= (had * KEEP) / left; b.vz *= (had * KEEP) / left; }
        b.events.push({ type: 'hit', power: clamp(-vn / 45, 0.25, 0.8) }, { type: 'traffic', name: v.name });
      }
    }
  }
}

/** Extra water under one point of a hull moving at (vx, vz): height, and how fast it rises as the boat sees it. */
export function swellUnder(field, x, z, vx, vz, t, out = W) {
  const e = 0.02, h = field.lift(x, z, t);
  out.h = h; out.v = clamp((field.lift(x + vx * e, z + vz * e, t + e) - h) / e, -6, 6.5);
  return out;
}
