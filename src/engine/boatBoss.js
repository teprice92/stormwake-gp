import * as THREE from 'three';
import { box, sides, turbine, upright } from './boatShapes.js';
import { foil, lathe, oval, prim, skin, tube } from './boatGeo.js';

// What sets a rival's boat apart from the fleet: bodywork bolted onto one of the three hulls, and tubes of light along its lines.
// It is all part of the same merged mesh, so a rival costs triangles but no extra draw calls. Looks only.

/** Lines to build on, per hull. sheer, chine: port side, stern to bow, [x, y, z]. tips: the bows. spine: [y, z] pairs on the centre line
 *  behind the cockpit. flank: x, y, z of the hull side amidships. pod: where a side engine hangs. arch: half width, feet, top, z. */
const LINES = {
  mono: { sheer: [[1.08, 0.62, -3.1], [1.16, 0.68, -1], [1.08, 0.78, 1], [0.74, 0.86, 2.3], [0.31, 0.9, 3.2], [0.05, 0.91, 3.74]], chine: [[0.98, 0.03, -3.05], [1.02, 0.05, -1], [0.88, 0.15, 1], [0.54, 0.35, 2.3], [0.2, 0.59, 3.2]],
    tips: [[0, 0.86, 3.6]], spine: [[1.42, -0.98], [1.4, -1.38], [1.28, -1.78], [1.1, -2.16]], flank: [1.14, 0.42, 0.1], pod: [1.62, 0.86, -1.5], arch: [1.02, 0.66, 2.02, -1.5], nose: [0, 0.98, 2.35] },
  catamaran: { sheer: [[1.43, 0.52, -3.05], [1.49, 0.57, -0.8], [1.43, 0.57, 1.3], [1.3, 0.54, 2.6], [1.17, 0.49, 3.4]], chine: [[1.38, -0.03, -3.05], [1.42, -0.04, -0.8], [1.38, 0.01, 1.3], [1.26, 0.18, 2.6], [1.15, 0.37, 3.4]],
    tips: [[1.09, 0.45, 3.5], [-1.09, 0.45, 3.5]], spine: [[1.4, -0.92], [1.38, -1.3], [1.26, -1.68], [1.08, -2.06]], flank: [1.5, 0.28, 0.1], pod: [1.98, 0.84, -1.5], arch: [1.3, 0.6, 1.98, -1.4], nose: [0, 0.7, 2.25] },
  hydro: { sheer: [[1.65, 0.35, -0.85], [1.72, 0.43, 0.4], [1.66, 0.43, 1.7], [1.46, 0.41, 2.6], [1.29, 0.37, 3.15]], chine: [[1.66, 0.0, -0.8], [1.75, -0.02, 0.4], [1.68, 0.05, 1.7], [1.47, 0.18, 2.6]],
    tips: [[1.29, 0.36, 2.95], [-1.29, 0.36, 2.95]], spine: [[1.6, -1.15], [1.62, -1.6], [1.6, -2.05]], flank: [1.72, 0.2, 0.5], pod: [1.62, 0.74, -1.45], arch: [1.28, 0.42, 2.0, -0.95], nose: [0, 0.62, 2.35] },
};
const flat = (s, line, dx = 0, dy = 0) => line.map(([x, y, z]) => [s * (x + dx), y + dy, z]);
/** A curved, tapering spike: [x, y, z, thickness], stern to bow or the other way. */
const horn = (pts, mat, flatness = 1) => { const p = pts[0][2] < pts.at(-1)[2] ? pts : [...pts].reverse(); return skin(p.map(([x, y, z, r]) => oval(z, r * 2, r * 2 * flatness, x, y)), mat, { along: 4, around: 2 }); };

/** Every one is (out, m, L): pieces go into `out`, `m` is the boat's palette, `L` its lines. */
const TRIM = {
  // Light running the length of the hull, high and low.
  edge(out, m, L) { sides((s) => { out.push(tube(flat(s, L.sheer, 0.045, -0.05), 0.026, m.neon, 30, 6), tube(flat(s, L.chine, 0.03, 0.02), 0.02, m.neon, 24, 5)); }); },
  // Tusks sweeping out of the bows, in collars.
  tusks(out, m, L) {
    const twin = L.tips.length > 1;
    for (const [x, y, z] of L.tips) for (const s of twin ? [Math.sign(x)] : [1, -1]) {
      const X = twin ? x : s * 0.2;
      out.push(horn([[X, y - 0.02, z - 0.75, 0.17], [X + s * 0.17, y - 0.02, z - 0.1, 0.15], [X + s * 0.24, y + 0.1, z + 0.45, 0.095], [X + s * 0.16, y + 0.38, z + 0.92, 0.012]], m.chrome),
        horn([[X + s * 0.1, y - 0.02, z - 0.42, 0.195], [X + s * 0.17, y - 0.02, z - 0.1, 0.185]], m.accent), horn([[X + s * 0.18, y - 0.015, z - 0.06, 0.168], [X + s * 0.2, y + 0.005, z + 0.03, 0.155]], m.neon));
    }
  },
  // One long lance over the nose.
  lance(out, m, L) {
    const [, y, z] = L.nose;
    out.push(horn([[0, y - 0.03, z - 0.7, 0.13], [0, y + 0.02, z + 0.5, 0.12], [0, y - 0.02, z + 1.6, 0.075], [0, y - 0.06, z + 2.75, 0.008]], m.chrome));
    for (const [q, r] of [[0.35, 0.15], [0.75, 0.135], [1.15, 0.12]]) out.push(lathe([[r * 0.8, -0.06], [r, -0.05], [r, 0.05], [r * 0.8, 0.06]], m.neon, 0, y + 0.02 - 0.03 * q, z + q, 14));
    sides((s) => out.push(foil([{ x: s * 0.08, y: y + 0.01, z: z + 0.95, chord: 0.85 }, { x: s * 0.62, y: y - 0.02, z: z + 0.35, chord: 0.3 }], 0.1, m.accent)));
  },
  // Fins down the spine, each with a lit trailing edge.
  crest(out, m, L) { L.spine.forEach(([y, z], i) => { const h = 0.62 - i * 0.09; out.push(upright(0, y - 0.12, y + h, z + 0.28, 0.62, 0.16, 0.42, 0.09, i % 2 ? m.hull : m.accent), upright(0, y, y + h * 0.92, z - 0.33, 0.045, 0.03, 0.17, 0.9, m.neon)); }); },
  // Scythes: swept blades standing off both flanks.
  blades(out, m, L) {
    const [x, y, z] = L.flank;
    sides((s) => [0, 1].forEach((i) => {
      const k = 1 - i * 0.22, Z = z + 0.5 - i * 1.5, st = (dx, dy, dz, chord) => ({ x: s * (x - 0.06 + dx * k), y: y + 0.22 + dy * k, z: Z + dz * k, chord: chord * k });
      out.push(foil([st(0, 0, 0.5, 1.25), st(0.42, 0.2, 0, 0.86), st(0.72, 0.66, -0.7, 0.42), st(0.78, 1.2, -1.35, 0.07)], 0.09, i ? m.accent : m.hull),
        foil([st(0.02, 0.01, 0.53, 0.05), st(0.43, 0.21, 0.03, 0.05), st(0.725, 0.67, -0.67, 0.045), st(0.783, 1.2, -1.33, 0.03)], 0.9, m.neon));
    }));
  },
  // A second pair of engines on pylons.
  pods(out, m, L) {
    const [x, y, z] = L.pod, [fx, fy] = L.flank;
    sides((s) => {
      turbine(out, m, s * x, y, z, 0.27, 1.7);
      out.push(foil([{ x: s * (fx - 0.12), y: fy + 0.24, z: z + 0.55, chord: 1.0 }, { x: s * (x - 0.1), y: y - 0.1, z: z + 0.4, chord: 0.75 }], 0.13, m.carbon), lathe([[0.3, -0.05], [0.325, -0.04], [0.325, 0.04], [0.3, 0.05]], m.neon, s * x, y, z + 0.5, 20));
    });
  },
  // An arch over the stern with lamps in it.
  arch(out, m, L) {
    const [w, y0, y1, z] = L.arch, pts = Array.from({ length: 9 }, (_, i) => { const a = (i / 8) * Math.PI, c = Math.cos(a); return [Math.sign(c) * Math.abs(c) ** 0.6 * w, y0 + (y1 - y0) * Math.sin(a) ** 0.55, z - 0.45 * Math.sin(a)]; });
    out.push(tube(pts, 0.075, m.carbon, 40, 8), tube(pts.map(([a, b, c]) => [a * 0.985, b - 0.03, c + 0.075]), 0.028, m.neon, 40, 6));
    for (const q of [-0.45, -0.15, 0.15, 0.45]) out.push(prim(new THREE.CylinderGeometry(0.1, 0.085, 0.12, 12), m.chrome, q, y1 + 0.13, z - 0.42, Math.PI / 2), prim(new THREE.CylinderGeometry(0.075, 0.075, 0.02, 12), m.neon, q, y1 + 0.13, z - 0.35, Math.PI / 2));
  },
  // Bolted armour down the sides.
  armour(out, m, L) {
    const at = (z) => { const S = L.sheer, i = Math.max(1, S.findIndex((p) => p[2] >= z)), a = S[i - 1], b = S[i], k = (z - a[2]) / (b[2] - a[2]); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, Math.atan2(b[0] - a[0], b[2] - a[2])]; };
    const from = L.sheer[0][2] + 0.5; sides((s) => { for (let i = 0; i < 3; i++) {
      const z = from + i * 0.86, [x, y, turn] = at(z), X = s * (x + 0.045);
      out.push(box(0.07, 0.42, 0.78, i % 2 ? m.steel : m.accent, X, y - 0.22, z, 0, s * turn, 0), box(0.085, 0.045, 0.6, m.neon, X, y - 0.22, z, 0, s * turn, 0));
      for (const [dy, dz] of [[0.06, 0.3], [0.06, -0.3], [-0.5, 0.3], [-0.5, -0.3]].map(([a, b]) => [a * 0.7, b])) out.push(prim(new THREE.SphereGeometry(0.035, 6, 4), m.chrome, X + s * (0.035 + Math.sin(turn) * dz), y - 0.1 + dy, z + dz));
    } });
  },
  // Teeth round the bow.
  jaws(out, m, L) {
    const run = L.sheer.slice(-3), c = new THREE.CatmullRomCurve3(run.map((p) => new THREE.Vector3(...p))), n = 7, p = new THREE.Vector3();
    sides((s) => { for (let i = 0; i < n; i++) { c.getPoint(i / n, p); const k = 0.75 + 0.35 * (i / n); for (const up of [1, -1]) out.push(prim(new THREE.ConeGeometry(0.07 * k, 0.24 * k, 6), m.white, s * (p.x + 0.05), p.y - 0.17 + up * 0.1, p.z + (up < 0 ? 0.13 : 0), up > 0 ? Math.PI : 0, 0, up > 0 ? s * 0.25 : -s * 0.25)); } });
    sides((s) => out.push(tube(run.map(([x, y, z]) => [s * (x + 0.02), y - 0.17, z]), 0.085, m.pit, 16, 6)));
  },
};
export const TRIM_NAMES = Object.keys(TRIM);
/** For a rival nobody has given a look of its own. */
const PLAIN = { mono: ['edge', 'crest', 'blades'], catamaran: ['edge', 'tusks', 'arch'], hydro: ['edge', 'tusks', 'blades'] };

export function bossTrim(out, m, hull, names) { for (const n of names || PLAIN[hull]) if (Object.hasOwn(TRIM, n)) TRIM[n](out, m, LINES[hull]); }
/** Side engines burn along with whatever the boat unfolds. */
export function bossJets(def) {
  if (!(def.boss.trim || PLAIN[def.hull] || []).includes('pods')) return [];
  const [x, y, z] = LINES[def.hull].pod; return [1, -1].map((s) => ({ p: [s * x, y, z - 1.12], d: [0, 0, -1], k: 0.7 }));
}
