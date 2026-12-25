// What makes a course more than water: barriers across hidden paths, the green activators that open them, collectables and
// moving hazards. State for one race. No Three.js in here.
import { waveHeight } from './waves.js';
import { clamp } from './util.js';

export const EYE_FLOAT = 1.9;         // height of a collectable's centre over the water when its author gave none
const KEY_REACH = 5, EYE_REACH = 4.4; // metres from the hull's centre line
const HOLD = 14;                      // seconds an activator keeps a gate open
const MEND = 30;                      // seconds until a smashed barrier is whole again
const KEY_BACK = 4;                   // seconds after the gate shuts that its activator returns
export const SINK = 0.7;              // seconds a gate takes to drop
const SMASH = 13;                     // m/s into a barrier that breaks it outright. Slower boats bounce, and the third knock breaks it
const BOW = 2.7;

/** Distance from a point to the hull's centre segment. */
const reach = (b, x, z) => {
  const dx = x - b.x, dz = z - b.z, fx = Math.sin(b.yaw), fz = Math.cos(b.yaw), a = clamp(dx * fx + dz * fz, -2, 2.4);
  return Math.hypot(dx - fx * a, dz - fz * a);
};

/** Collectables of a course in world space. Their index in the track's list is what gets saved. */
export function placeEyes(track) {
  return (Array.isArray(track.def.collectables) ? track.def.collectables : []).flatMap((c, i) => {
    if (!Number.isFinite(c?.t)) return [];
    const s = track.open ? clamp(c.t, 0, 1) * track.length : (((c.t % 1) + 1) % 1) * track.length, off = clamp(Number.isFinite(c.offset) ? c.offset : 0, -1, 1);
    const path = c.shortcut === undefined ? null : track.shortcuts.find((p) => p.id === c.shortcut);
    if (path === undefined) return [];                                   // its hidden path could not be built
    const lat = path ? path.side * path.centre(s) + off * (path.hw - 2) : off * track.half, w = track.at(s, lat);
    return [{ i, s, lat, path, x: w.x, y: w.y, z: w.z, height: Number.isFinite(c.height) ? Math.max(0, c.height) : 0, takenAt: -100 }];
  });
}

export class Drama {
  constructor(track, found = []) {
    this.track = track;
    this.barriers = track.barriers.map((o) => ({ ...o, state: 'shut', at: -100, until: 0, knocks: 0, key: null, dir: 1 }));
    this.keys = track.activators.map((o) => ({ ...o, active: true, backAt: 0, takenAt: -100, gate: null }));
    for (const c of track.shortcuts) c.barrier = null;
    for (const g of this.barriers) if (g.path) g.path.barrier = g;
    for (const k of this.keys) { k.gate = this.barriers.find((g) => g.path && g.path.id === k.target) || null; if (k.gate) k.gate.key = k; }
    const had = new Set(found);
    this.eyes = placeEyes(track).map((e) => ({ ...e, had: had.has(e.i), got: false }));
    this.hazards = track.hazards;
    this.side = this.barriers.map(() => new Map());          // which side of each barrier every boat is on
  }
  /** How many of the course's collectables are in the collection, this race included. */
  get found() { return this.eyes.reduce((n, e) => n + (e.had || e.got ? 1 : 0), 0); }

  step(dt, time, entries, live) {
    for (const o of this.hazards) {
      o.lat = o.home + o.span * Math.sin((time * 2 * Math.PI) / o.period + o.s);
      const w = this.track.at(o.s, o.lat); o.x = w.x; o.z = w.z;
    }
    this.barriers.forEach((g, i) => {
      const near = entries.some((e) => Math.hypot(e.boat.x - g.x, e.boat.z - g.z) < 32);
      if (g.state !== 'shut' && time > g.until && !near) { g.state = 'shut'; g.at = time; g.knocks = 0; this.side[i].clear(); }
      for (const e of entries) this._barrier(g, this.side[i], e.boat, time);
    });
    for (const k of this.keys) {
      if (!k.active) { if (time < k.backAt || (k.gate && k.gate.state !== 'shut')) continue; k.active = true; k.at = time; }
      if (!live) continue;
      const by = entries.find((e) => Math.abs(k.x - e.boat.x) < 9 && Math.abs(k.z - e.boat.z) < 9 && Math.abs(e.boat.y - k.y) < 5.5 && reach(e.boat, k.x, k.z) < KEY_REACH * k.scale);
      if (!by) continue;
      k.active = false; k.takenAt = time; k.backAt = time + HOLD + KEY_BACK;
      if (k.gate && k.gate.state !== 'broken') { k.gate.state = 'open'; k.gate.at = time; k.gate.until = time + HOLD; }
      by.boat.events.push({ type: 'activate' });
    }
    if (live) for (const o of this.eyes) {
      if (o.got) continue;
      for (const e of entries) {
        if (e.player < 0 || e.finishTime !== null) continue;
        const b = e.boat;
        if (Math.abs(o.x - b.x) > 8 || Math.abs(o.z - b.z) > 8) continue;
        const up = b.y - (waveHeight(o.x, o.z, time) + (o.height || EYE_FLOAT));
        // One over the water takes a jump: the hull has to get off the surface.
        if (up > 3.4 || up < -(o.height > 3 ? 2.6 : 3.2) || reach(b, o.x, o.z) > EYE_REACH) continue;
        o.got = true; o.takenAt = time;
        b.events.push({ type: 'eye', index: o.i, fresh: !o.had, count: this.found, total: this.eyes.length });
        break;
      }
    }
  }

  _barrier(g, sides, b, time) {
    const dx = b.x - g.x, dz = b.z - g.z, d = dx * g.fx + dz * g.fz, across = -dx * g.fz + dz * g.fx;
    if (Math.abs(d) > 14 || Math.abs(across) > g.w) { sides.delete(b); return; }
    const was = sides.get(b);
    if (was === undefined) { sides.set(b, d < 0 ? -1 : 1); return; }
    if (d * was > BOW) return;
    const down = g.state === 'broken' || (g.state === 'open' && time - g.at > SINK * 0.5);
    if (down || b.y > g.y + g.h) { if (d * was < 0) sides.set(b, -was); return; }
    const vn = (b.vx * g.fx + b.vz * g.fz) * -was;           // speed into it
    if (vn <= 0) return;
    if (vn > SMASH || ++g.knocks > 2) {
      const keep = b.boosting ? 0.94 : 0.86;                 // rockets punch through, a cruising hull feels it
      b.vx *= keep; b.vz *= keep;
      g.state = 'broken'; g.at = time; g.until = time + MEND; g.dir = -was; g.power = vn;
      b.events.push({ type: 'smash', power: clamp(vn / 45, 0.4, 1) });
    } else {
      b.vx += g.fx * was * vn * 1.4; b.vz += g.fz * was * vn * 1.4; b.hit(vn);
    }
  }
}
