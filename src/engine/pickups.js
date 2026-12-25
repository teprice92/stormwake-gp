import { waveHeight } from './waves.js';
import { clamp, hashString, num, rng } from './util.js';

// Boost pickups: where they go on a course, and who has collected them. No Three.js in here.

/** `amount` multiplies the ruleset's pickupAmount. Red is worth a detour, or a jump. */
export const TIERS = {
  blue: { amount: 1, reach: 4.2 },    // reach: metres from the hull's centre line at scale 1, about 3x the visible radius
  red: { amount: 2, reach: 4.6 },
};
const HIGH_REACH = 5.6;               // easier to hit in the air, where a boat can hardly steer
export const FLOAT = 1.9;             // height of a pickup's centre over the water
export const HOVER = 5.2;             // height of one that takes a boost jump: a hull has to be 1.8 m up to touch it
const UNDER = 3.4;                    // how far below a high pickup a hull may pass and still take it
const SPARSE = 200;                   // metres between clusters above which the line gets a second blue one
const GRID = 90, LEAD = 45;           // no automatic pickups on the starting grid, or in the first metres after the line

const HOME = 70;                      // and on a sprint, none in the last metres before the finish

// What goes with the blue one on the racing line, cluster by cluster: another blue one off the line, a red one by the edge
// markers, a red one overhead, or nothing. Whoever is behind still gets the blue one: see fairness in race.js.
const CLUSTERS = ['blue', 'red', null, 'high', null];

/** Metres right of the centre where a boat cutting the coming bend will be. */
export const racingLine = (track, s) => clamp(track.k[track.index(s + 45)] * 90, -1, 1) * track.half * 0.35;

/** World-space pickups for a track: its own `boost` props plus automatic clusters every `spacing` metres. */
export function placePickups(track, spacing) {
  const out = [], L = track.length, random = rng(hashString(track.def.id) ^ 0xb0057);
  // `air` is a fixed height over the water at rest, for those hung over ramps. `hover` is a height over the moving water.
  const add = (s, lat, { tier = 'blue', scale = 1, air = 0, hover = 0, path = null } = {}) => {
    const w = track.at(s, lat);
    out.push({ x: w.x, y: w.y, z: w.z, path, s: track.wrap(s), lat, tier, scale, air, hover, r: (hover ? HIGH_REACH : TIERS[tier].reach) * scale, active: true, backAt: 0, takenAt: -100 });
  };
  const deck = {};
  for (const o of track.boosts) {
    const ramp = track.rampAt(o.x, o.z, deck);        // an author may put one on a ramp: float it over the deck
    add(o.s, o.lat, { tier: o.tier, scale: o.scale, air: ramp ? Math.max(0, ramp.h - track.heightAt(o.s)) + FLOAT : 0 });
  }

  // Clear of every solid and ramp in world space, so sections that pass close by count too.
  const free = (s, lat) => {
    const { x, z } = track.at(s, lat);
    return !track.fallAt(s, 12, 6) && !track.solids.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 4)
      && !track.ramps.some((r) => {
        const dx = x - r.x, dz = z - r.z;
        return Math.abs(dx * r.fx + dz * r.fz) < r.l / 2 + 5 && Math.abs(dz * r.fx - dx * r.fz) < r.w / 2 + 2.5;
      })
      && !out.some((o) => Math.hypot(o.x - x, o.z - z) < 9);
  };
  const edge = track.half - 3.2;                      // reachable without leaving the course
  const put = (s, lat, opts) => {
    // Try the wanted line, then slide along the course and towards the middle until something is clear.
    for (const [ds, k] of [[0, 1], [9, 1], [-9, 1], [0, 0.6], [16, 0.8], [0, -0.5], [-16, 0.3], [20, 0]]) {
      const at = clamp(lat * k, -edge, edge);
      if (free(s + ds, at)) { add(s + ds, at, opts); return; }
    }
  };

  // Every ramp: a red one in the air for whoever jumps, a blue one on the water beside it for whoever doesn't.
  for (const r of track.ramps) {
    add(r.s + r.l / 2 + 13, r.lat, { tier: 'red', air: r.h + 2.2 });
    const side = -Math.sign(r.lat) || (random() < 0.5 ? -1 : 1);
    put(r.s, r.lat + side * (r.w / 2 + 7));
  }

  // Hidden paths pay: fuel all the way through, for a boat that is running out of room to use it.
  for (const c of track.shortcuts) {
    const at = (f) => c.mouth + (c.exit - c.mouth) * f, lane = (s) => c.side * c.centre(s);
    for (const [f, tier] of [[0.3, 'blue'], [0.55, 'red'], [0.85, 'blue']]) if (!track.fallAt(at(f), 12, 6)) add(at(f), lane(at(f)), { tier, path: c });
  }

  const room = L - (track.open ? HOME : GRID) - LEAD;
  if (room < 40) return out;
  const n = Math.max(1, Math.round(room / spacing)), gap = room / n;
  const start = Math.floor(random() * CLUSTERS.length);
  // A hull in the air flies straight on, so one overhead needs a straight run-up. In a bend it waits for the next cluster.
  const straight = (s) => { for (let d = -36; d <= 12; d += 6) if (Math.abs(track.k[track.index(s + d)]) > 0.0075) return false; return true; };
  let flip = random() < 0.5 ? -1 : 1, owed = 0;
  for (let i = 0; i < n; i++) {
    const s = LEAD + (i + 0.5) * gap, line = racingLine(track, s) + (random() - 0.5) * 0.2 * track.half;
    let extra = CLUSTERS[(start + i) % CLUSTERS.length];
    if (extra === 'high') { owed++; extra = 'blue'; }
    const at = [12, 24, 0, 36, -12].find((d) => d + 12 < gap && straight(s + d));
    if (owed && extra !== 'red' && at !== undefined) { owed--; extra = 'high'; }
    flip = -flip;
    const away = Math.abs(line) > 2 ? -Math.sign(line) : flip;       // to the outside of a bend
    put(s, line);
    if (gap > SPARSE) put(s + 14, line);                             // sparse rules: two in a row on the line
    if (extra === 'red') put(s + 10, away * track.half * 0.84, { tier: 'red' });
    else if (extra === 'high') put(s + at, line + away * track.half * 0.4, { tier: 'red', hover: HOVER });
    else if (extra) put(s + 10, line + away * track.half * 0.5);
  }
  return out;
}

/** The pickups of one race, shared by every boat. Collected ones come back after `respawn` seconds. */
export class Pickups {
  constructor(track, rules) {
    this.amount = rules.pickup; this.respawn = rules.respawn; this.red = num(rules.red, TIERS.red.amount);
    this.list = placePickups(track, rules.spacing);
  }

  /** How much of the meter a pickup is worth, 0..1. */
  worth(p) { return Math.min(1, this.amount * (p.tier === 'red' ? this.red : TIERS.blue.amount)); }

  /** `waitFor(boat)`: seconds until something that boat took is back, if not the usual. */
  step(time, boats, waitFor) {
    for (const p of this.list) {
      if (!p.active) { if (time < p.backAt) continue; p.active = true; }
      let best = null, bd = p.r;
      for (const b of boats) {
        const dx = p.x - b.x, dz = p.z - b.z;
        if (Math.abs(dx) > p.r + 3 || Math.abs(dz) > p.r + 3) continue;
        const high = p.hover ? waveHeight(p.x, p.z, time) - p.y + p.hover : p.air, up = b.y - p.y - (high || FLOAT);
        if (up > 3.6 || (high && up < -UNDER)) continue;              // sailing over a low one, or under a high one
        const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw), a = clamp(dx * fx + dz * fz, -2, 2.4);
        const d = Math.hypot(dx - fx * a, dz - fz * a);
        if (d < bd) { bd = d; best = b; }
      }
      if (!best) continue;
      p.active = false; p.takenAt = time; p.backAt = time + (waitFor?.(best) ?? this.respawn);
      best.collect(this.worth(p), p.tier);
    }
  }
}
