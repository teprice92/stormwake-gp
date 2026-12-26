import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Surface toolkit for the boats. Every part carries its finish in vertex attributes, so a whole boat is one draw call:
//   color        base colour (white where the livery texture supplies it)
//   aMat         metalness, roughness, clearcoat, glow
//   aFx          baked shade 0..1 (see bakeShade), and the weave: CARBON, BRUSHED or GRIP
//   uv           into the livery atlas; unpainted parts sit on its plain white swatch
// Glow: 0..1 takes that much of the boost light, SELF shows the texture's own colour as light, LAMP is a lamp, NEON is a tube that is
// always lit in the boat's own light.
export const LAMP = -1, SELF = 2, NEON = 3;
export const CARBON = 1, BRUSHED = 2, GRIP = 3;

/** How finely curved surfaces are cut, 1 for the full model. Set only while a shape is being built. */
let fineness = 1;
export function atDetail(k, fn) { const was = fineness; fineness = k; try { return fn(); } finally { fineness = was; } }
const cut = (n, least = 1) => Math.max(least, Math.round(n * fineness));

/** Atlas bands, as fractions of the canvas from the top. Each covers a fixed box in boat space, in metres. */
export const ATLAS = { z0: -3.9, z1: 4.1, y0: -0.7, y1: 1.9, x: 1.9,
  starboard: [0, 0.25], port: [0.25, 0.5], deck: [0.5, 0.88], board: [0.89, 0.99, 0, 0.7], swatch: [0.94, 0.9] };

const lin = (c) => { const k = new THREE.Color(c); return [k.r, k.g, k.b]; };
export const finish = (color, metal, rough, coat = 0, glow = 0, weave = 0) => ({ c: lin(color), m: [metal, rough, coat, glow], weave });
const SWATCH = [ATLAS.swatch[1], 1 - ATLAS.swatch[0]];

function atlasUv(region, x, y, z) {
  const [a, b] = ATLAS[region], u = (z - ATLAS.z0) / (ATLAS.z1 - ATLAS.z0);
  const f = region === 'deck' ? 0.5 - x / (2 * ATLAS.x) : (ATLAS.y1 - y) / (ATLAS.y1 - ATLAS.y0);
  // Seen from the +x side the bow is on the left, so that band runs the other way and lettering reads correctly on both.
  return [region === 'port' ? 1 - u : u, 1 - (a + (b - a) * Math.min(0.995, Math.max(0.005, f)))];
}

function build(pos, nor, idx, mat, uv) {
  const n = pos.length / 3, g = new THREE.BufferGeometry(), c = new Float32Array(n * 3), m = new Float32Array(n * 4), fx = new Float32Array(n * 2);
  if (!uv) { uv = []; for (let i = 0; i < n; i++) uv.push(...SWATCH); }
  for (let i = 0; i < n; i++) { c.set(mat.c, i * 3); m.set(mat.m, i * 4); fx[i * 2] = 1; fx[i * 2 + 1] = mat.weave || 0; }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  g.setAttribute('aMat', new THREE.BufferAttribute(m, 4)); g.setAttribute('aFx', new THREE.BufferAttribute(fx, 2)); g.setIndex(idx);
  return g;
}

/** Give a stock three.js geometry a finish and a pose. */
export function prim(geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  geo.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz)));
  const n = geo.attributes.position.count, idx = geo.index ? [...geo.index.array] : Array.from({ length: n }, (_, i) => i);
  const out = build([...geo.attributes.position.array], [...geo.attributes.normal.array], idx, mat);
  geo.dispose(); return out;
}

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

/**
 * Smooth skin over cross-sections: [{ z, p: [[x, y], ...] }] from stern to bow, rings counter-clockwise seen from the bow.
 * The surface curves both along the hull and around each ring. It only creases at the listed ring points (chines, sheer).
 * With `under`, painted hulls take the livery on sides and deck, and that finish below.
 */
export function skin(secs, mat, { creases = [], along = 4, around = 3, under = null, caps = 3 } = {}) {
  along = cut(along); around = cut(around);
  const last = secs.length - 1, n = secs[0].p.length, rows = [];
  const slope = (f, k) => { const a = secs[Math.max(0, k - 1)], b = secs[Math.min(last, k + 1)]; return (f(b) - f(a)) / (b.z - a.z); };
  for (let k = 0; k <= last; k++) for (let q = 0; q < (k < last ? along : 1); q++) {
    const A = secs[k], B = secs[Math.min(last, k + 1)], t = q / along, d = B.z - A.z;
    const h = (f) => (t ? f(A) * (1 + 2 * t) * (1 - t) ** 2 + f(B) * t * t * (3 - 2 * t) + d * (slope(f, k) * t * (1 - t) ** 2 - slope(f, k + 1) * t * t * (1 - t)) : f(A));
    rows.push({ z: A.z + d * t, p: A.p.map((_, i) => [h((s) => s.p[i][0]), h((s) => s.p[i][1])]) });
  }
  const pos = [], nor = [], idx = [], uv = under ? [] : null, tint = [];
  const cuts = creases.length ? [...creases].sort((a, b) => a - b) : [0], closed = !creases.length;
  cuts.forEach((from, c) => {
    const to = closed ? n : c + 1 < cuts.length ? cuts[c + 1] : cuts[0] + n, segs = to - from, div = segs > 1 || closed ? around : 1;
    const at = (r, i) => rows[r].p[(((closed ? i : Math.min(to, Math.max(from, i))) % n) + n) % n];
    const grid = rows.map((row, r) => {
      const out = [];
      for (let i = from; i < to; i++) for (let q = 0; q < div; q++) {
        const t = q / div, a = at(r, i - 1), b = at(r, i), d = at(r, i + 1), e = at(r, i + 2);
        out.push([0, 1].map((k) => b[k] + 0.5 * t * (d[k] - a[k] + t * (2 * a[k] - 5 * b[k] + 4 * d[k] - e[k] + t * (3 * (b[k] - d[k]) + e[k] - a[k])))).concat(row.z));
      }
      out.push([...at(r, to), row.z]); return out;
    });
    const W = grid[0].length - 1, base = pos.length / 3, mean = [0, 0, 0], N = [];
    for (let r = 0; r < rows.length; r++) for (let i = 0; i <= W; i++) {
      const L = closed && i === 0 ? grid[r][W - 1] : grid[r][Math.max(0, i - 1)], R = closed && i === W ? grid[r][1] : grid[r][Math.min(W, i + 1)];
      const v = cross(sub3(R, L), sub3(grid[Math.min(rows.length - 1, r + 1)][i], grid[Math.max(0, r - 1)][i])), l = Math.hypot(...v);
      // A section that shrinks to a point has no direction of its own: carry on from the row before.
      const u = l > 1e-6 ? v.map((x) => x / l) : r ? N[(r - 1) * (W + 1) + i] : [0, 0, -1];
      N.push(u); u.forEach((x, k) => { mean[k] += x * l; }); pos.push(...grid[r][i]); nor.push(...u);
    }
    if (under) {
      // A step along the side is not a deck: painting it as one would cut the name on the hull in two.
      const narrow = (g) => g.every((row) => Math.abs(row[0][0] - row[W][0]) < 0.11);
      const l = Math.hypot(...mean) || 1, region = mean[1] / l < -0.55 ? null : mean[1] / l > (narrow(grid) ? 2 : 0.6) ? 'deck' : mean[0] > 0 ? 'port' : 'starboard';
      for (const row of grid) for (const v of row) { uv.push(...(region ? atlasUv(region, ...v) : SWATCH)); tint.push(!region); }
    }
    for (let r = 0; r < rows.length - 1; r++) for (let i = 0; i < W; i++) {
      const a = base + r * (W + 1) + i, d = a + W + 1; idx.push(a, a + 1, d, a + 1, d + 1, d);
    }
  });
  for (const [bit, r, dir] of [[1, 0, -1], [2, rows.length - 1, 1]]) if (caps & bit) {
    const { z, p } = rows[r], base = pos.length / 3;
    const mid = p.reduce((s, q) => [s[0] + q[0] / n, s[1] + q[1] / n], [0, 0]);
    for (const q of [mid, ...p]) { pos.push(q[0], q[1], z); nor.push(0, 0, dir); if (under) { uv.push(...atlasUv('starboard', q[0], q[1], z + 0.12)); tint.push(false); } }
    for (let i = 0; i < n; i++) { const a = base + 1 + i, b = base + 1 + ((i + 1) % n); idx.push(base, ...(dir > 0 ? [a, b] : [b, a])); }
  }
  const g = build(pos, nor, idx, mat, uv);
  if (under) tint.forEach((t, i) => { if (t) { g.attributes.color.array.set(under.c, i * 3); g.attributes.aMat.array.set(under.m, i * 4); g.attributes.aFx.array[i * 2 + 1] = under.weave || 0; } });
  return g;
}

// ---- ring builders ----
/** Mirror-symmetric section from its right half, bottom centre to top centre. */
export const half = (z, pts) => ({ z, p: [...pts, ...pts.slice(1, -1).reverse().map(([x, y]) => [-x, y])] });
/** Rounded box / ellipse section. `sq` 1 is an ellipse, lower is squarer. */
export const oval = (z, w, h, x = 0, y = 0, sq = 1, n = 12) => ({ z, p: Array.from({ length: n }, (_, i) => {
  const a = ((i + 0.5) / n) * Math.PI * 2 - Math.PI / 2, c = Math.cos(a), s = Math.sin(a);
  return [x + (w / 2) * Math.sign(c) * Math.abs(c) ** sq, y + (h / 2) * Math.sign(s) * Math.abs(s) ** sq];
}) });
/** Fairing that sits on a deck: flat base, domed top. Crease with DOME. */
export const dome = (z, w, b, h, full = 0.72) => half(z, [[0, b], [w, b], [w * 0.96, b + h * 0.5], [w * full, b + h * 0.89], [0, b + h]]);
export const DOME = [1, 7];
/** The same section on the other side of the boat. */
export const flip = (secs) => secs.map(({ z, p }) => ({ z, p: p.map(([x, y]) => [-x, y]).reverse() }));
export const flipCreases = (list, n) => list.map((i) => n - 1 - i);

/** Solid of revolution about z, from [radius, z] pairs running stern to bow. Repeat a point to crease it. */
export function lathe(pts, mat, x = 0, y = 0, z = 0, seg = 16) {
  return prim(new THREE.LatheGeometry(pts.map(([r, q]) => new THREE.Vector2(Math.max(r, 1e-4), q)), cut(seg, 7)), mat, x, y, z, Math.PI / 2);
}
export function tube(points, r, mat, seg = 24, sides = 6) {
  return prim(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), cut(seg, points.length - 1), r, cut(sides, 4)), mat);
}

/** Aerofoil from root to tip: [{ x, y, z, chord }], z at the leading edge. Rounded nose, sharp tail. */
export function foil(st, thick, mat) {
  const prof = [[0, 0], [0.04, 0.5], [0.25, 1], [0.6, 0.72], [1, 0.03], [0.6, -0.3], [0.25, -0.42], [0.04, -0.3]], P = prof.length;
  const pos = [], nor = [], idx = [], a = st[0], b = st[st.length - 1], L = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  // Thickness stands square to the span, so canted and upright blades work too.
  let up = [-(b.y - a.y) / L, (b.x - a.x) / L]; if (up[1] < 0) up = up.map((v) => -v);
  const point = (s, [c, t]) => [s.x + up[0] * t * thick * s.chord, s.y + up[1] * t * thick * s.chord, s.z - c * s.chord];
  const face = (q, n) => { const f = cross(sub3(pos.slice(q[1] * 3, q[1] * 3 + 3), pos.slice(q[0] * 3, q[0] * 3 + 3)), sub3(pos.slice(q[2] * 3, q[2] * 3 + 3), pos.slice(q[0] * 3, q[0] * 3 + 3))); idx.push(...(f[0] * n[0] + f[1] * n[1] + f[2] * n[2] > 0 ? q : [q[0], q[2], q[1]])); };
  const normal = (i, j) => {                               // i, j: profile points either side
    const dc = prof[j][0] - prof[i][0], dt = (prof[j][1] - prof[i][1]) * thick, l = Math.hypot(dc, dt) || 1;
    return [(up[0] * dc) / l, (up[1] * dc) / l, dt / l];
  };
  for (const [from, to] of [[0, 4], [4, 8]]) {             // upper and lower face, meeting at a hard trailing edge
    const base = pos.length / 3, n = to - from + 1;
    for (const s of st) for (let i = from; i <= to; i++) {
      const lo = i === from && from ? i : (i + P - 1) % P, hi = i === to && !from ? i : (i + 1) % P;
      pos.push(...point(s, prof[i % P])); nor.push(...normal(lo % P, hi % P));
    }
    for (let k = 0; k < st.length - 1; k++) for (let i = 0; i < n - 1; i++) {
      const p = base + k * n + i, N = normal((from + i) % P, (from + i + 1) % P); face([p, p + 1, p + n], N); face([p + 1, p + n + 1, p + n], N);
    }
  }
  for (const [s, d] of [[a, -1], [b, 1]]) {
    const base = pos.length / 3, n = [((b.x - a.x) / L) * d, ((b.y - a.y) / L) * d, 0];
    for (const q of prof) { pos.push(...point(s, q)); nor.push(...n); }
    for (let i = 1; i < P - 1; i++) face([base, base + i, base + i + 1], n);
  }
  return build(pos, nor, idx, mat);
}

/** Flat panel showing the racer's name board, facing astern. */
export function nameBoard(w, h, x, y, z, tilt, mat) {
  const g = prim(new THREE.PlaneGeometry(w, h).rotateY(Math.PI), mat, x, y, z, tilt), [a, b, l, r] = ATLAS.board;
  g.attributes.uv.array.set([l, 1 - a, r, 1 - a, l, 1 - b, r, 1 - b]); return g;
}

export const merge = (list) => { const g = mergeGeometries(list); list.forEach((x) => x.dispose()); return g; };

/** Contact shade: how much of the open sky each corner of a boat can see, 0 to 1, kept in aFx.x. Done once per shape, on a grid of
 *  small boxes marked full or empty, by looking out from every vertex in a few directions. `blockers` cast it, `targets` get it. */
const CELL = 0.085, REACH = 11;
const DIRS = Array.from({ length: 26 }, (_, i) => { const y = 1 - (2 * i + 1) / 26, r = Math.sqrt(1 - y * y), a = i * 2.39996; return [Math.cos(a) * r, y, Math.sin(a) * r]; });
export function bakeShade(targets, blockers) {
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const g of blockers) { const p = g.attributes.position.array; for (let i = 0; i < p.length; i++) { const k = i % 3; if (p[i] < lo[k]) lo[k] = p[i]; if (p[i] > hi[k]) hi[k] = p[i]; } }
  const n = [0, 1, 2].map((k) => Math.ceil((hi[k] - lo[k]) / CELL) + 3), grid = new Uint8Array(n[0] * n[1] * n[2]), o = lo.map((v) => v - CELL);
  const cell = (x, y, z) => { const i = Math.floor((x - o[0]) / CELL), j = Math.floor((y - o[1]) / CELL), k = Math.floor((z - o[2]) / CELL); return i < 0 || j < 0 || k < 0 || i >= n[0] || j >= n[1] || k >= n[2] ? -1 : (k * n[1] + j) * n[0] + i; };
  for (const g of blockers) {
    const p = g.attributes.position.array, ix = g.index.array;
    for (let t = 0; t < ix.length; t += 3) {
      const [a, b, c] = [ix[t] * 3, ix[t + 1] * 3, ix[t + 2] * 3], e = [0, 1, 2].map((k) => p[b + k] - p[a + k]), f = [0, 1, 2].map((k) => p[c + k] - p[a + k]);
      const m = Math.min(60, Math.ceil(Math.max(Math.hypot(...e), Math.hypot(...f), Math.hypot(e[0] - f[0], e[1] - f[1], e[2] - f[2])) / (CELL * 0.8)) + 1);
      for (let i = 0; i <= m; i++) for (let j = 0; i + j <= m; j++) { const u = i / m, v = j / m, q = cell(p[a] + e[0] * u + f[0] * v, p[a + 1] + e[1] * u + f[1] * v, p[a + 2] + e[2] * u + f[2] * v); if (q >= 0) grid[q] = 1; }
    }
  }
  for (const g of targets) {
    const p = g.attributes.position.array, N = g.attributes.normal.array, fx = g.attributes.aFx.array;
    for (let i = 0, k = 0; i < p.length; i += 3, k += 2) {
      let open = 0, all = 0;
      for (const [dx, dy, dz] of DIRS) {
        const w = dx * N[i] + dy * N[i + 1] + dz * N[i + 2]; if (w < 0.15) continue; all += w;
        let x = p[i] + N[i] * CELL * 1.5 + dx * CELL * 0.6, y = p[i + 1] + N[i + 1] * CELL * 1.5 + dy * CELL * 0.6, z = p[i + 2] + N[i + 2] * CELL * 1.5 + dz * CELL * 0.6, free = 1;
        for (let s = 0; s < REACH; s++) { const q = cell(x, y, z); if (q >= 0 && grid[q]) { free = s / REACH; break; } x += dx * CELL; y += dy * CELL; z += dz * CELL; }
        open += w * free;
      }
      fx[k] = all ? open / all : 1;
    }
  }
}
