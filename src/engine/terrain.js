// Land and water that follow a course's heights: canyon banks along raised and sunken stretches, the rock between the course
// and its hidden paths, the coast along the stretches at sea level (its line comes from shores.js), and waterfalls.
import * as THREE from 'three';
import { hugMaterial } from './water.js';
import { MIST, SPRAY } from './particles.js';
import { clamp, lerp, smooth } from './util.js';

const ROW = 5;                         // metres between cross-sections
const hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
/** Slow bumps along the bank, 0..1: low sills to look out over, and tall bluffs. */
const roll = (s, k) => clamp(0.5 + 0.34 * Math.sin(s * 0.031 + k * 9) + 0.26 * Math.sin(s * 0.083 + k * 23) + 0.14 * Math.sin(s * 0.19 + k * 5), 0, 1);

/** Returns {mesh, spots, feet, ground}: the banks, places for plants on them, points along the waterline, and what is underfoot. Null if there
 *  is nothing to build. `look.shore`: the Shore to follow where the water is at sea level. Without one that is left open. */
export function buildBanks(track, look, night) {
  const L = track.length, rows = Math.round((track.last - track.first) / ROW), pos = [], col = [], spots = [], feet = [], glow = [];
  const p = {}, loc = {}, lim = {}, kept = { '-1': [], 1: [] }, { shore } = look, t = new THREE.Color(), a = new THREE.Vector3(), b = new THREE.Vector3(), n = new THREE.Vector3();
  let { low, mid, high, rock } = look;          // `at(s)`: other colours along the way
  /** Keep land out of the water, this stretch's or any other's. */
  const sink = (v) => {
    track.locate(v[0], v[2], -1, loc);
    const { over, hard } = track.limit(loc.s, loc.lat, lim);
    if (over < hard - 0.4) { v[1] = Math.min(v[1], track.heightAt(loc.s) - 5); v[3] = true; }
    return v;
  };
  const tri = (A, B, C, base, tall) => {
    pos.push(A[0], A[1], A[2], B[0], B[1], B[2], C[0], C[1], C[2]);
    n.crossVectors(a.set(B[0] - A[0], B[1] - A[1], B[2] - A[2]), b.set(C[0] - A[0], C[1] - A[1], C[2] - A[2])).normalize();
    const y = (A[1] + B[1] + C[1]) / 3 - base, flat = Math.abs(n.y);
    t.copy(y < 0.9 ? low : mid); if (y >= 0.9) t.lerp(high, clamp(y / tall, 0, 1));
    if (flat < 0.8) t.lerp(rock, clamp((0.8 - flat) * 3, 0, 0.92));
    t.multiplyScalar(0.84 + 0.3 * hash(A[0], A[2]));
    for (let k = 0; k < 3; k++) col.push(t.r, t.g, t.b);
  };
  const strip = (from, to, flip) => {
    if (!from || !to) return;
    for (let j = 0; j + 1 < from.v.length; j++) {
      const [A, B, C, D] = [from.v[j], to.v[j], from.v[j + 1], to.v[j + 1]], base = (from.base + to.base) / 2;
      if (flip) { tri(A, B, C, base, 11); tri(B, D, C, base, 11); } else { tri(A, C, B, base, 11); tri(B, C, D, base, 11); }
    }
  };

  for (const side of [-1, 1]) {
    let last = null, first = null, lastWall = null;
    for (let i = 0; i <= rows; i++) {
      const s = track.open ? track.first + i * ((track.last - track.first) / rows) : (i % rows) * (L / rows), h = track.heightAt(s), c = track.shortcutAt(s, side), w = c ? track._at : 0;
      if (look.at) ({ low, mid, high, rock } = look.at(s));
      // How much bank there is here: all of it beside high, low or hidden water, none beside the open sea.
      let rise = 0; if (track.h) for (let d = -24; d <= 24; d += 6) rise = Math.max(rise, Math.abs(track.heightAt(s + d)));
      const hid = c ? smooth(c.mouth - 14, c.mouth + 8, w) * (1 - smooth(c.exit - 8, c.exit + 14, w)) : 0, high1 = Math.max(smooth(0.8, 4, rise), hid), coast = shore && high1 < 1 ? shore.cover(s, side) : 0, much = Math.max(high1, coast);
      let row = null;
      if (much > 0.02) {
        const low1 = shore ? 1 - hid : 0, form = shore?.coast, foot = track.bank(s, side) + lerp(9.6, 1.9, hid) + (coast ? coast * (1 - high1) * shore.back(s, side) : 0), bump = roll(s, side * 3 + 1);
        const usual = 1.3 + 9.5 * bump ** 1.6, top = Math.max(h, 0) + lerp(low1 ? lerp(usual, form.base + form.amp * bump ** form.pow, low1) : usual, 4.5 + 6 * bump, hid), rim = low1 ? lerp(4.5, form.cliff, low1) : 4.5, built = low1 && form.flat ? low1 : 0;
        const run = (top + 4) * 0.9, sea = Math.min(h, 0) - 4;
        const cross = [[-3, h - 5], [0.3, h + 0.7], [rim * 0.4, lerp(h, top, 0.55)], [rim, top], [Math.max(11, rim + 5), top + (1.6 * hash(i, side) - 0.4) * (1 - built)], [18, top - 1.6 * (1 - built)], [18 + run * 0.45, lerp(top, -4, 0.5)], [18 + run, -4]];
        row = { base: h, v: cross.map(([d, y], j) => {
          const jag = j > 1 && j < 7 ? 1 - built : 0; track.at(s, side * (foot + d + jag * 1.6 * (hash(i, j + side * 9) - 0.5)), p);
          return sink([p.x, lerp(sea, y, much) + jag * 1.2 * (hash(j, i + side * 7) - 0.5), p.z, false]);
        }) };
        kept[side][i] = much > 0.85 ? row.v : null;
        if (much > 0.6) {
          const f = row.v[1]; if (!f[3]) feet.push({ x: row.v[3][0], z: row.v[3][2], r: Math.max(2, Math.hypot(row.v[3][0] - f[0], row.v[3][2] - f[2]) + 0.2) });
          const g = row.v[4 + (i % 2)]; if (i % 2 && !g[3] && hash(i, side + 40) < 0.62 && g[1] > 2) spots.push({ x: g[0], y: g[1], z: g[2] });
        }
        if (night && last) { const A = last.v[3], B = row.v[3]; if (!A[3] && !B[3]) glow.push(A[0], A[1] + 0.12, A[2], B[0], B[1] + 0.12, B[2], A[0], A[1] + 0.6, A[2], B[0], B[1] + 0.12, B[2], B[0], B[1] + 0.6, B[2], A[0], A[1] + 0.6, A[2]); }
      }
      strip(last, row, side > 0); last = row; if (!i) first = row;
      // The rock between the course and a hidden path.
      let wall = null;
      if (c && w > c.mouth - 2 && w < c.exit + 2) {
        const in0 = track.half + 1, out0 = c.centre(w) - c.hw - 1, gap = Math.max(0.4, out0 - in0), nose = smooth(c.mouth - 3, c.mouth + 16, w) * (1 - smooth(c.exit - 16, c.exit + 3, w));
        const peak = h - 1 + nose * (3.4 + Math.min(6, gap * 0.45) * (0.6 + 0.6 * roll(s, 4)));
        wall = { base: h, v: [[-1.5, h - 5], [0, h + 0.5 * nose - 0.4], [0.28, lerp(h, peak, 0.8)], [0.52, peak], [0.76, lerp(h, peak, 0.75)], [1, h + 0.5 * nose - 0.4], [2.5, h - 5]].map(([f, y], j) => {
          const d = f < 0 ? in0 - 1.5 : f > 1 ? out0 + 1.5 : lerp(in0, out0, f); track.at(s, side * d, p);
          return [p.x, y + (j > 1 && j < 5 ? 1.3 * nose * (hash(i, j + 60) - 0.5) : 0), p.z];
        }) };
        if (gap > 3) feet.push({ x: wall.v[3][0], z: wall.v[3][2], r: gap * 0.45 });
        if (gap > 7 && i % 3 === 0) spots.push({ x: wall.v[3][0], y: wall.v[3][1], z: wall.v[3][2] });
      }
      strip(lastWall, wall, side > 0); lastWall = wall;
    }
  }
  if (!pos.length) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, flatShading: true, side: THREE.DoubleSide }));
  let strips = null;
  if (glow.length) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(glow, 3));
    strips = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff2fa8').multiplyScalar(1.5), side: THREE.DoubleSide }));
  }
  /** The top of the bank at s: `u` 0 at its edge over the water, 1 well back. Null where there is no solid ground. */
  const ground = (s, side, u) => {
    const i = Math.round((s - track.first) / ((track.last - track.first) / rows)), v = kept[side][track.open ? i : ((i % rows) + rows) % rows]; if (!v) return null;
    const q = clamp(u, 0, 1) * 2, j = Math.min(1, Math.floor(q)), a = v[3 + j], b = v[4 + j], f = q - j; if (a[3] || b[3] || v[2][3]) return null;
    if (u < 0) { const e = v[1], k = a[1] - e[1] > 4 ? 1 : Math.min(1, -u * 4);        // on the slope to the water, or at the foot of a cliff
      return { x: lerp(a[0], e[0], k), y: lerp(a[1], e[1], k), z: lerp(a[2], e[2], k) }; }
    return { x: lerp(a[0], b[0], f), y: lerp(a[1], b[1], f), z: lerp(a[2], b[2], f) };
  };
  return { mesh, strips, spots, feet, ground };
}

/** White water down every fall. The moving water grid gets too coarse to hold a cliff's edge at a distance, so each fall has its own fixed sheet. */
export class Falls {
  constructor(track, uniforms, scene) {
    this.track = track; this.carry = 0; this.meshes = [];
    for (const f of track.falls) {
      const from = f.s0 - 5, len = f.s1 - from + 26, rows = Math.ceil(len / 1.2), cols = 26, n = (rows + 1) * (cols + 1);
      const pos = new Float32Array(n * 3), uv = new Float32Array(n * 2), al = new Float32Array(n), idx = [], p = {};
      for (let i = 0, q = 0; i <= rows; i++) for (let j = 0; j <= cols; j++, q++) {
        const s = from + (i / rows) * len, wide = track.half + 12, lat = (j / cols - 0.5) * 2 * wide; track.at(s, lat, p);
        pos.set([p.x, 0, p.z], q * 3); uv.set([lat, s - f.s0], q * 2);
        al[q] = smooth(-5, 1.5, s - f.s0) * (1 - smooth(f.s1 - 6, f.s1 + 21, s));
        if (i < rows && j < cols) idx.push(q, q + 1, q + cols + 1, q + 1, q + cols + 2, q + cols + 1);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('aAlpha', new THREE.BufferAttribute(al, 1)); g.setIndex(idx);
      const m = new THREE.Mesh(g, hugMaterial(uniforms, { lift: 0.16, body: `
        // Long streaks racing down, finer ones over them, breaking up into foam across the pool.
        float a1 = texture2D(uNoise, vec2(vUv.x * 0.033, vUv.y * 0.0075 - uTime * 0.34)).b;
        float a2 = texture2D(uNoise, vec2(vUv.x * 0.085 + 0.4, vUv.y * 0.021 - uTime * 0.72)).b;
        float body = smoothstep(0.34, 0.66, a1 * 0.62 + a2 * 0.42 + vA * 0.1);
        vec3 white = mix(vec3(0.96), uFogColor, 0.18) * mix(1.0, 0.5, uNight) * mix(0.62, 1.0, sun);
        col = mix(uCrest * (0.35 + 0.5 * sun), white, body);
        alpha = smoothstep(0.0, 0.75, vA * 1.25 - (1.0 - body) * (1.0 - vA));` }));
      m.frustumCulled = false; m.renderOrder = 1; scene.add(m); this.meshes.push(m);
    }
  }

  /** Mist standing in the pools. */
  update(time, dt, particles, near) {
    if (!this.track.falls.length || dt <= 0) return;
    const p = {}, { half } = this.track, R = Math.random;
    for (this.carry += dt * 75; this.carry > 1; this.carry--) for (const f of this.track.falls) {
      if (near && !near(this.track.at(f.s1, 0, p))) continue; const big = clamp(f.drop / 50, 0.3, 1), s = f.s1 - 14 + R() * 22; this.track.at(s, (R() * 2 - 1) * half, p);
      particles.emit(time, p.x, p.y + 0.6, p.z, p.tx * 5 + (R() - 0.5) * 4, (3 + R() * 10) * big, p.tz * 5 + (R() - 0.5) * 4, 1.3 + R() * 1.3, (2.4 + R() * 3.6) * big, R() < 0.7 ? MIST : SPRAY);
    }
  }
}
