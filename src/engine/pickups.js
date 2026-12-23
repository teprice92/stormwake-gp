import { clamp, hashString, rng } from './util.js';

// Boost pickups: where they go on a course, and who has collected them. No Three.js in here.

const REACH = 4.2;                  // metres from the hull's centre line at scale 1, about 3x the visible radius
export const FLOAT = 1.9;           // height of a pickup's centre over the water
const GRID = 90, LEAD = 45;         // no automatic pickups on the starting grid, or in the first metres after the line

// Lateral slots (-1..1 of the half width) for one cluster. A boat on one line usually gets one pickup,
// so a cluster is a choice of lines rather than a pile. Mirrored on alternate clusters.
const CLUSTERS = [
  [-0.3, 0.42],
  [0.8, -0.12],                     // one hugging the edge markers, one easy
  [0],
  [-0.62, 0.62],
  [0.3, -0.84],
];

/** World-space pickups for a track: its own `boost` props plus automatic clusters every `spacing` metres. */
export function placePickups(track, spacing) {
  const out = [], L = track.length, random = rng(hashString(track.def.id) ^ 0xb0057);
  const add = (s, lat, scale = 1, air = 0) => {
    const w = track.at(s, lat);
    out.push({ x: w.x, z: w.z, s: ((s % L) + L) % L, lat, scale, air, r: REACH * scale, active: true, backAt: 0, takenAt: -100 });
  };
  const deck = {};
  for (const o of track.boosts) {
    const ramp = track.rampAt(o.x, o.z, deck);        // an author may put one on a ramp: float it over the deck
    add(o.s, o.lat, o.scale, ramp ? Math.max(0, ramp.h) + FLOAT : 0);
  }

  // Clear of every solid and ramp in world space, so sections that pass close by count too.
  const free = (s, lat) => {
    const { x, z } = track.at(s, lat);
    return !track.solids.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 4)
      && !track.ramps.some((r) => {
        const dx = x - r.x, dz = z - r.z;
        return Math.abs(dx * r.fx + dz * r.fz) < r.l / 2 + 5 && Math.abs(dz * r.fx - dx * r.fz) < r.w / 2 + 2.5;
      })
      && !out.some((o) => Math.hypot(o.x - x, o.z - z) < 9);
  };
  const edge = track.half - 3.2;                      // reachable without leaving the course
  const put = (s, slot) => {
    // Try the wanted line, then slide along the course and towards the middle until something is clear.
    for (const [ds, k] of [[0, 1], [9, 1], [-9, 1], [0, 0.6], [16, 0.8], [0, -0.5], [-16, 0.3], [20, 0]]) {
      const lat = clamp(slot * track.half * k, -edge, edge);
      if (free(s + ds, lat)) { add(s + ds, lat); return; }
    }
  };

  const room = L - GRID - LEAD;
  if (room < 40) return out;
  const n = Math.max(1, Math.round(room / spacing)), gap = room / n, used = new Set();
  const start = Math.floor(random() * CLUSTERS.length);
  let flip = random() < 0.5 ? -1 : 1;
  for (let i = 0; i < n; i++) {
    const s = LEAD + (i + 0.5) * gap;
    flip = -flip;
    // A nearby ramp takes over this cluster: one pickup in the air for whoever jumps, one on the water beside it.
    const ramp = track.ramps.find((r) => !used.has(r) && Math.abs(r.s - s) < Math.min(gap / 2, 60));
    if (ramp) {
      used.add(ramp);
      add(ramp.s + ramp.l / 2 + 13, ramp.lat, 1, ramp.h + 2.2);
      const side = -Math.sign(ramp.lat) || flip;
      put(ramp.s, clamp((ramp.lat + side * (ramp.w / 2 + 7)) / track.half, -0.85, 0.85));
    } else for (const slot of CLUSTERS[(start + i) % CLUSTERS.length]) put(s, slot * flip);
  }
  return out;
}

/** The pickups of one race, shared by every boat. Collected ones come back after `respawn` seconds. */
export class Pickups {
  constructor(track, rules) {
    this.amount = rules.pickup; this.respawn = rules.respawn;
    this.list = placePickups(track, rules.spacing);
  }

  step(time, boats) {
    for (const p of this.list) {
      if (!p.active) { if (time < p.backAt) continue; p.active = true; }
      let best = null, bd = p.r;
      for (const b of boats) {
        const dx = p.x - b.x, dz = p.z - b.z;
        if (Math.abs(dx) > p.r + 3 || Math.abs(dz) > p.r + 3) continue;
        const up = b.y - (p.air || FLOAT);
        if (up > 3.6 || (p.air && up < -3.4)) continue;               // sailing over a low one, or under a high one
        const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw), a = clamp(dx * fx + dz * fz, -2, 2.4);
        const d = Math.hypot(dx - fx * a, dz - fz * a);
        if (d < bd) { bd = d; best = b; }
      }
      if (!best) continue;
      p.active = false; p.takenAt = time; p.backAt = time + this.respawn;
      best.collect(this.amount);
    }
  }
}
