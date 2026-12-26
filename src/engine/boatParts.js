import * as THREE from 'three';
import { skin, half, oval, dome, DOME, lathe, tube, foil, prim, nameBoard } from './boatGeo.js';

// The parts bin the hulls in boatShapes.js are fitted out from: engines, cockpits, wings and deck gear. Every part is a function
// (o, m, ...) that adds pieces to `o`; `m` is the boat's palette. Port is +x, the bow +z.

export const sides = (f) => { f(1); f(-1); };
export const box = (w, h, d, mat, ...pose) => prim(new THREE.BoxGeometry(w, h, d), mat, ...pose);
export const upright = (x, y0, y1, z, c0, c1, sweep, thick, mat, lean = 0) => foil([{ x, y: y0, z, chord: c0 }, { x: x + lean / 2, y: (y0 + y1) / 2, z: z - sweep / 2, chord: (c0 + c1) / 2 }, { x: x + lean, y: y1, z: z - sweep, chord: c1 }], thick, mat);
const ball = (r, mat, x, y, z, ...pose) => prim(new THREE.SphereGeometry(r, 12, 8), mat, x, y, z, ...pose);
const aim = (geo, x, y, z, dir) => geo.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...dir).normalize())).setPosition(x, y, z));

// ---- deck gear ----
/** Bonnet scoop: a lip standing off the deck, dark inside, open to the bow. */
export function scoop(o, m, x, y, z, w, h, len, mat = m.accent) {
  const S = (k, q, r) => oval(z + k * len, w * q, h * r, x, y + h * (r * 0.5 - 0.12), 0.55);
  o.push(skin([S(-1, 0.45, 0.12), S(-0.55, 0.8, 0.55), S(-0.12, 0.98, 0.95), S(0, 1.06, 1.04)], mat, { along: 3, around: 2, caps: 1 }),
    skin([S(-0.3, 0.75, 0.7), S(0.004, 0.94, 0.9)], m.pit, { along: 1, around: 2 }), box(w * 0.9, h * 0.06, 0.03, m.carbon, x, y + h * 0.42, z - 0.02));
}
/** A bank of slats over a dark opening. `side` 0 lies on deck, 1 or -1 stands on that flank. */
export function louvre(o, m, x, y, z, w, len, n = 5, side = 0, mat = m.hull) {
  o.push(side ? box(0.03, w, len, m.pit, x, y, z) : box(w, 0.02, len, m.pit, x, y, z));
  for (let i = 0; i < n; i++) { const q = z + len * ((i + 0.5) / n - 0.5); o.push(side ? box(0.02, w * 0.96, (len / n) * 0.95, mat, x + side * 0.035, y, q, 0, side * 0.42, 0) : box(w * 0.92, 0.012, (len / n) * 0.8, mat, x, y + 0.016, q, 0.26, 0, 0)); }
}
export const mirrors = (o, m, x, y, z) => sides((s) => o.push(tube([[s * (x - 0.26), y - 0.12, z - 0.04], [s * x, y, z]], 0.018, m.carbon, 2, 5),
  skin([oval(z - 0.05, 0.2, 0.11, s * (x + 0.08), y + 0.02, 0.8), oval(z + 0.06, 0.17, 0.09, s * (x + 0.08), y + 0.02, 0.8), oval(z + 0.15, 0.05, 0.03, s * (x + 0.08), y + 0.02, 0.8)], m.accent, { along: 2, around: 1 })));
/** Stern lamps in a carbon surround. */
export const lamps = (o, m, x, y, z, w = 0.3) => sides((s) => o.push(box(w * 1.16, 0.17, 0.03, m.carbon, s * x, y, z), box(w, 0.035, 0.03, m.lamp, s * x, y + 0.04, z - 0.015), box(w * 0.7, 0.03, 0.03, m.lamp, s * x, y - 0.035, z - 0.015)));
/** Running lights, always lit in the boat's colour, on a line of points. */
export const strip = (o, m, pts, r = 0.018) => sides((s) => o.push(tube(pts.map(([x, y, z]) => [s * x, y, z]), r, m.neon, pts.length * 4, 5)));
/** Four round lamps in a bar. */
export function lightBar(o, m, y, z, w) {
  o.push(tube([[-w / 2, y - 0.1, z - 0.05], [-w / 2 + 0.05, y, z], [w / 2 - 0.05, y, z], [w / 2, y - 0.1, z - 0.05]], 0.03, m.carbon, 12, 6));
  for (const q of [-0.36, -0.12, 0.12, 0.36]) o.push(lathe([[0, -0.09], [0.06, -0.07], [0.09, 0.02], [0.095, 0.05], [0.08, 0.05]], m.carbon, q * w, y + 0.075, z, 12), lathe([[0.082, 0.035], [0.05, 0.05], [0, 0.055]], m.beam, q * w, y + 0.075, z, 12));
}
export function rail(o, m, pts, posts, drop = 0.24) {
  sides((s) => { o.push(tube(pts.map(([x, y, z]) => [s * x, y, z]), 0.022, m.chrome, pts.length * 5, 6)); for (const i of posts) { const [x, y, z] = pts[i]; o.push(tube([[s * x, y, z], [s * (x + 0.02), y - drop, z - 0.03]], 0.018, m.chrome, 1, 5)); } });
}
export function aerial(o, m, x, y, z, h) { o.push(tube([[x, y, z], [x, y + h * 0.5, z - h * 0.09], [x, y + h, z - h * 0.24]], 0.011, m.carbon, 4, 4), ball(0.025, m.accent, x, y + h, z - h * 0.24)); }

// ---- cockpits ----
export function driver(o, m, y, z, s = 1) {
  const at = (dy, dz) => [0, y + dy * s, z + dz * s];
  o.push(ball(0.235 * s, m.accent, ...at(0.5, 0), 0, 0, 0, 1, 1.06, 1.14), prim(new THREE.SphereGeometry(0.242 * s, 12, 6, 0.55, Math.PI - 1.1, 1.08, 0.6), m.smoke, ...at(0.5, 0.01), 0, 0, 0, 1, 1.06, 1.15),
    skin([oval(z - 0.02 * s, 0.05 * s, 0.05 * s, 0, y + 0.76 * s, 0.6), oval(z - 0.2 * s, 0.09 * s, 0.1 * s, 0, y + 0.73 * s, 0.6), oval(z - 0.36 * s, 0.06 * s, 0.2 * s, 0, y + 0.62 * s, 0.6)], m.hull, { along: 2, around: 1 }),
    skin([oval(z - 0.28 * s, 0.6 * s, 0.4 * s, 0, y + 0.1 * s, 0.7), oval(z, 0.66 * s, 0.44 * s, 0, y + 0.1 * s, 0.7), oval(z + 0.2 * s, 0.42 * s, 0.32 * s, 0, y + 0.06 * s, 0.7)], m.hull, { along: 2, around: 1 }));
  sides((k) => o.push(tube([[k * 0.27 * s, y + 0.16 * s, z], [k * 0.33 * s, y + 0.02 * s, z + 0.24 * s], [k * 0.13 * s, y + 0.08 * s, z + 0.52 * s]], 0.055 * s, m.hull, 5, 5), ball(0.06 * s, m.seat, k * 0.13 * s, y + 0.08 * s, z + 0.54 * s), box(0.07 * s, 0.34 * s, 0.03, m.accent, k * 0.14 * s, y + 0.14 * s, z + 0.215 * s, -0.25)));
  o.push(prim(new THREE.TorusGeometry(0.15 * s, 0.02 * s, 5, 14), m.carbon, ...at(0.08, 0.6), 0.5), box(0.5 * s, 0.6 * s, 0.1 * s, m.seat, 0, y + 0.2 * s, z - 0.36 * s, -0.15));
}
/** Blown bubble with a sill, a hoop and a wiper. */
export function bubble(o, glass, m, z, y, w, len, h) {
  const S = (k, f, e, g = 0) => dome(z + len * k, w * f + g, y, h * e + g, 0.8);
  glass.push(skin([S(-0.5, 0.5, 0.42), S(-0.34, 0.88, 0.9), S(-0.1, 1, 1), S(0.18, 0.88, 0.76), S(0.4, 0.46, 0.32), S(0.52, 0.1, 0.04)], m.smoke, { creases: DOME, along: 5, around: 5 }));
  for (const k of [-0.16, 0.13]) o.push(skin([S(k - 0.018, k < 0 ? 1 : 0.92, k < 0 ? 0.98 : 0.82, 0.01), S(k, k < 0 ? 1 : 0.915, k < 0 ? 1 : 0.815, 0.03), S(k + 0.018, k < 0 ? 1 : 0.9, k < 0 ? 0.99 : 0.79, 0.01)], m.carbon, { creases: DOME, along: 1, around: 5 }));
  sides((s) => o.push(tube([[0, y + 0.02, z - len * 0.52], [s * w * 0.52, y + 0.02, z - len * 0.5], [s * w * 0.99, y + 0.03, z - len * 0.25], [s * w * 1.02, y + 0.03, z], [s * w * 0.72, y + 0.02, z + len * 0.3], [0, y + 0.03, z + len * 0.53]], 0.042, m.carbon, 20, 6)));
}
/** Flat-faced canopy: raked panes in a carbon frame, like a stealth fighter's. */
export function wedge(o, glass, m, z, y, w, len, h) {
  const S = (k, f, e, g = 0) => { const W = w * f, H = h * e; return half(z + len * k, [[0, y - 0.04], [W + g, y - 0.04], [W * 0.94 + g, y + H * 0.42], [W * 0.5 + g, y + H * 0.97 + g], [0, y + H + g]]); };
  const run = [[-0.62, 0.34, 0.5], [-0.3, 0.94, 0.98], [-0.06, 1, 1], [0.6, 0.12, 0.06]], C = [1, 2, 3, 5, 6, 7];
  glass.push(skin(run.map((r) => S(...r)), m.smoke, { creases: C, along: 1, around: 1 }));
  o.push(skin([S(-0.09, 0.99, 1, 0.01), S(-0.085, 0.99, 1, 0.035), S(-0.045, 0.985, 0.985, 0.035), S(-0.04, 0.985, 0.98, 0.01)], m.carbon, { creases: C, along: 1, around: 1 }));
  for (const i of [2, 3]) sides((s) => o.push(tube(run.map((r) => { const { z: q, p } = S(...r); return [s * p[i][0], p[i][1], q]; }), i === 3 ? 0.026 : 0.018, m.carbon, 9, 5)));
  sides((s) => o.push(tube([[s * w * 0.34, y, z - len * 0.62], [s * w * 0.95, y, z - len * 0.3], [s * w * 1.01, y, z - len * 0.06], [s * w * 0.13, y, z + len * 0.6]], 0.05, m.carbon, 12, 5)));
}
/** Closed cabin: a painted shell, a split windscreen, side glass, and gear on the roof. `y` is the deck it stands on. */
export function cab(o, m, z, y, w, len, h) {
  const S = (k, f, e, d = 0) => { const W = w * f, H = h * e, b = y - 0.06 + d; return half(z + len * k, [[0, b], [W, b], [W * 0.99, b + H * 0.42], [W * 0.74, b + H * 0.93], [W * 0.6, b + H], [0, b + H * 1.05]]); };
  const C = [1, 2, 3, 4, 6, 7, 8, 9];
  o.push(skin([S(-0.66, 0.62, 0.34), S(-0.46, 0.92, 0.84), S(-0.22, 1, 1), S(0.06, 0.98, 0.99), S(0.32, 0.84, 0.5), S(0.62, 0.5, 0.16)], m.paint, { creases: C, along: 3, around: 2, under: m.under }));
  // Glass set just proud of the shell, with the paint left as pillars.
  const pane = (pts) => { const v = pts.map((p) => new THREE.Vector3(...p)), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 1, 2, 0, 2, 3].flatMap((i) => v[i].toArray()), 3)); g.computeVertexNormals();
    // Whichever way round the corners were given, it faces out of the cabin.
    const n = g.attributes.normal, out = v[0].clone().add(v[2]).multiplyScalar(0.5).sub(new THREE.Vector3(0, y + h * 0.3, z - len * 0.15));
    if (out.x * n.getX(0) + out.y * n.getY(0) + out.z * n.getZ(0) < 0) { const p = g.attributes.position.array; for (const t of [0, 9]) for (let k = 0; k < 3; k++) [p[t + 3 + k], p[t + 6 + k]] = [p[t + 6 + k], p[t + 3 + k]]; g.computeVertexNormals(); }
    return prim(g, m.smoke); };
  const P = (k, i, out = 0.018, lift = 0) => { const near = [[-0.46, 0.92, 0.84], [-0.22, 1, 1], [0.06, 0.98, 0.99], [0.32, 0.84, 0.5]], a = near.findIndex((r, j) => j === 2 || k <= near[j + 1][0]), q = (k - near[a][0]) / (near[a + 1][0] - near[a][0]), r = near[a].map((v, j) => v + (near[a + 1][j] - v) * q), { z: zz, p } = S(k, r[1], r[2]); return [p[i][0] + out, p[i][1] + lift, zz]; };
  sides((s) => {
    const f = (p) => [s * p[0], p[1], p[2]], quad = (...p) => o.push(pane(p.map(f)));
    quad(P(-0.19, 2, 0.02, 0.05), P(0.0, 2, 0.02, 0.05), P(-0.02, 3, 0.02, -0.06), P(-0.17, 3, 0.02, -0.06)); quad(P(-0.4, 2, 0.022, 0.06), P(-0.23, 2, 0.02, 0.05), P(-0.21, 3, 0.02, -0.06), P(-0.33, 3, 0.022, -0.07));
    // Windscreen halves, corner to centre post.
    const a = P(0.29, 4, 0, 0.03), b = P(0.075, 4, 0, 0.012), mid = (k, l) => { const p = P(k, 5, 0, l); return [0.03, p[1], p[2]]; };
    quad(a, mid(0.31, 0.03), mid(0.075, 0.02), b); quad(P(0.27, 3, 0.012, 0.012), [a[0] - 0.01, a[1], a[2]], [b[0] - 0.01, b[1], b[2]], P(0.08, 3, 0.012, 0.0));
    o.push(tube([P(-0.5, 1, 0.01, 0.06), P(-0.2, 1, 0.015, 0.06), P(0.3, 1, 0.01, 0.06)].map(f), 0.03, m.carbon, 10, 5));
  });
  const top = y - 0.06 + h * 1.05;
  o.push(tube([P(0.33, 5, 0, 0.0), P(0.07, 5, 0, 0.02)].map((p) => [0, p[1] + 0.012, p[2]]), 0.026, m.carbon, 2, 5));
  scoop(o, m, 0, top - 0.02, z - len * 0.1, w * 0.84, 0.17, 0.62); sides((s) => o.push(box(0.06, 0.03, len * 0.2, m.carbon, s * w * 0.5, top - 0.02, z - len * 0.12)));
}

// ---- engines ----
/** Big outboard: sculpted cowl over a carbon mid-section, bullet gear case and a four-blade prop. */
export function outboard(o, m, x, y, z, k = 1) {
  const at = (dz, w, h, dy = 0) => oval(z + dz * k, w * k, h * k, x, y + dy * k, 0.5);
  o.push(skin([at(-0.55, 0.03, 0.04, 0.06), at(-0.525, 0.32, 0.42, 0.05), at(-0.42, 0.45, 0.6, 0.06), at(-0.18, 0.54, 0.7, 0.05), at(0.12, 0.54, 0.66, 0.01), at(0.38, 0.44, 0.48, -0.05), at(0.5, 0.24, 0.26, -0.09), at(0.53, 0.03, 0.04, -0.09)], m.hull, { along: 3, around: 2 }));
  const skirt = (dz, w) => oval(z + dz * k, w * k, 0.24 * k, x, y - 0.28 * k, 0.45);
  o.push(skin([skirt(-0.5, 0.34), skirt(-0.36, 0.5), skirt(0.18, 0.52), skirt(0.46, 0.3)], m.carbon, { along: 2, around: 1 }),
    // A fin over the top that ends in the tail lamp, an intake on each cheek, and the maker's plate.
    skin([at(-0.57, 0.12, 0.05, 0.3), at(-0.4, 0.2, 0.12, 0.38), at(-0.05, 0.2, 0.1, 0.38), at(0.34, 0.06, 0.03, 0.21)], m.accent, { along: 3, around: 1 }), box(0.3 * k, 0.05 * k, 0.03 * k, m.lamp, x, y + 0.1 * k, z - 0.55 * k), box(0.34 * k, 0.12 * k, 0.02 * k, m.carbon, x, y + 0.1 * k, z - 0.54 * k));
  sides((s) => o.push(skin([oval(z - 0.16 * k, 0.03 * k, 0.05 * k, x + s * 0.27 * k, y + 0.08 * k, 0.6), oval(z + 0.12 * k, 0.07 * k, 0.2 * k, x + s * 0.27 * k, y + 0.08 * k, 0.6), oval(z + 0.22 * k, 0.07 * k, 0.22 * k, x + s * 0.255 * k, y + 0.075 * k, 0.6)], m.accent, { along: 2, around: 1, caps: 1 }), box(0.05 * k, 0.15 * k, 0.01, m.pit, x + s * 0.255 * k, y + 0.075 * k, z + 0.225 * k),
    tube([[x + s * 0.17 * k, y - 0.34 * k, z + 0.32 * k], [x + s * 0.2 * k, y - 0.55 * k, z + 0.42 * k], [x + s * 0.12 * k, y - 0.72 * k, z + 0.34 * k]], 0.025 * k, m.chrome, 5, 5)));
  o.push(upright(x, y - 1.24 * k, y - 0.32 * k, z + 0.1 * k, 0.42 * k, 0.6 * k, -0.12 * k, 0.19, m.dark), box(0.4 * k, 0.03 * k, 0.66 * k, m.dark, x, y - 0.86 * k, z - 0.18 * k), box(0.52 * k, 0.4 * k, 0.12 * k, m.steel, x, y - 0.5 * k, z + 0.42 * k),
    upright(x, y - 1.5 * k, y - 1.2 * k, z + 0.06 * k, 0.14 * k, 0.34 * k, -0.06 * k, 0.12, m.steel));
  o.push(lathe([[0.03, -0.5], [0.08, -0.42], [0.1, -0.36], [0.115, -0.1], [0.1, 0.18], [0.05, 0.38], [0, 0.44]].map(([r, q]) => [r * k, q * k]), m.steel, x, y - 1.15 * k, z - 0.12 * k, 12));
  for (let i = 0; i < 4; i++) o.push(prim(new THREE.SphereGeometry(0.15 * k, 6, 4), m.bronze, x + Math.cos(i * 1.571) * 0.15 * k, y - 1.15 * k + Math.sin(i * 1.571) * 0.15 * k, z - 0.5 * k, 0.55, 0, i * 1.571, 1, 0.62, 0.12));
}
/** Jet turbine on a pylon: chrome lip, spinner and fan, painted barrel with plumbing, heat-stained petals. */
export function turbine(o, m, x, y, z, r, len) {
  const f = z + len / 2, b = z - len / 2;
  o.push(lathe([[r * 0.84, b + len * 0.06], [r * 1.0, b + len * 0.2], [r * 1.1, b + len * 0.34], [r * 1.1, b + len * 0.34], [r * 1.13, z + len * 0.02], [r * 1.12, f - len * 0.14]], m.hull, x, y, 0, 24),
    lathe([[r * 1.12, f - len * 0.14], [r * 1.18, f - len * 0.07], [r * 1.16, f], [r * 1.02, f + 0.05], [r * 0.9, f - 0.01], [r * 0.84, f - 0.16]], m.chrome, x, y, 0, 26),
    lathe([[r * 1.11, z - len * 0.11], [r * 1.15, z - len * 0.1], [r * 1.155, z - len * 0.02], [r * 1.12, z - len * 0.01]], m.accent, x, y, 0, 24), lathe([[r * 1.13, z + len * 0.1], [r * 1.16, z + len * 0.11], [r * 1.16, z + len * 0.14], [r * 1.13, z + len * 0.15]], m.accent, x, y, 0, 24),
    lathe([[r * 0.88, f - 0.12], [0, f - 0.13]], m.pit, x, y, 0, 18), lathe([[r * 0.32, f - 0.12], [r * 0.24, f + 0.02], [r * 0.1, f + 0.1], [0, f + 0.12]], m.accent, x, y, 0, 12),
    lathe([[r * 0.86, b + len * 0.08], [r * 0.9, b], [r * 0.9, b], [r * 0.74, b - 0.24], [r * 0.7, b - 0.32], [r * 0.62, b - 0.32]], m.burnt, x, y, 0, 22), lathe([[r * 0.63, b - 0.31], [r * 0.78, b - 0.02], [0, b - 0.03]], m.pit, x, y, 0, 16), lathe([[0, b - 0.1], [r * 0.5, b - 0.1]], m.lamp, x, y, 0, 14));
  for (let i = 0; i < 13; i++) { const a = (i / 13) * Math.PI * 2; o.push(box(r * 0.15, r * 0.56, 0.015, m.steel, x - Math.sin(a) * r * 0.58, y + Math.cos(a) * r * 0.58, f - 0.08, 0, 0.7, a)); }
  for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2 + 0.2; o.push(box(r * 0.5, 0.02, 0.3, m.steel, x + Math.sin(a) * r * 0.86, y + Math.cos(a) * r * 0.86, b - 0.12, -Math.cos(a) * 0.5, Math.sin(a) * 0.5, -a)); }
  for (const a of [-0.9, 0.9, 1.15]) o.push(tube([[x + Math.sin(a) * r * 1.12, y + Math.cos(a) * r * 1.12, b + len * 0.3], [x + Math.sin(a) * r * 1.2, y + Math.cos(a) * r * 1.2, z - len * 0.05], [x + Math.sin(a) * r * 1.17, y + Math.cos(a) * r * 1.17, f - len * 0.2]], 0.022, m.chrome, 5, 5));
}
/** A blown V8 standing in the open: ribbed covers, a blower with its belt, a three-hole hat, and eight chrome pipes. */
export function v8(o, m, x, y, z, k = 1) {
  const B = (w, h, d, mat, dx, dy, dz, ...r) => box(w * k, h * k, d * k, mat, x + dx * k, y + dy * k, z + dz * k, ...r);
  o.push(B(0.5, 0.34, 1.05, m.dark, 0, 0.12, 0), B(0.36, 0.1, 1.0, m.steel, 0, 0.33, 0), B(0.36, 0.26, 0.84, m.chrome, 0, 0.51, -0.02));
  for (let i = 0; i < 7; i++) o.push(B(0.4, 0.29, 0.035, m.chrome, 0, 0.51, -0.38 + i * 0.12));
  o.push(skin([oval(z - 0.36 * k, 0.4 * k, 0.12 * k, x, y + 0.7 * k, 0.5), oval(z - 0.12 * k, 0.52 * k, 0.26 * k, x, y + 0.77 * k, 0.5), oval(z + 0.3 * k, 0.6 * k, 0.32 * k, x, y + 0.81 * k, 0.5), oval(z + 0.4 * k, 0.64 * k, 0.34 * k, x, y + 0.82 * k, 0.5)], m.accent, { along: 2, around: 2, caps: 1 }), B(0.54, 0.25, 0.02, m.pit, 0, 0.82, 0.395));
  for (const q of [-0.17, 0, 0.17]) o.push(B(0.145, 0.2, 0.02, m.chrome, q, 0.82, 0.375, -0.5));
  // Belt drive on the front.
  for (const [dy, r] of [[0.51, 0.13], [0.06, 0.16]]) o.push(lathe([[0, -0.03], [r * k, -0.03], [r * k, 0.05], [r * 0.6 * k, 0.05], [0, 0.03]], m.accent, x, y + dy * k, z + 0.56 * k, 16));
  sides((s) => {
    o.push(B(0.03, 0.46, 0.08, m.rubber, s * 0.145, 0.29, 0.57, 0, 0, -s * 0.06), B(0.24, 0.14, 1.0, m.accent, s * 0.3, 0.33, 0, 0, 0, -s * 0.75));
    for (let i = 0; i < 5; i++) o.push(B(0.25, 0.03, 0.03, m.chrome, s * 0.345, 0.385, -0.36 + i * 0.18, 0, 0, -s * 0.75));
    for (let i = 0; i < 4; i++) { const q = 0.36 - i * 0.24, P = [[0.26, 0.12, q], [0.46, 0.1, q], [0.6, 0.26, q - 0.12], [0.66, 0.62, q - 0.32]].map(([a, b, c]) => [x + s * a * k, y + b * k, z + c * k]); o.push(tube(P, 0.05 * k, m.chrome, 9, 7), aim(lathe([[0.052 * k, -0.02], [0.058 * k, 0], [0.04 * k, 0], [0.036 * k, -0.06], [0, -0.06]], m.burnt, 0, 0, 0, 8), ...P[3], [s * 0.1, 1, -0.55])); }
  });
}
/** Stern drive: the leg that goes with an engine inboard. */
export function sternDrive(o, m, x, y, z, k = 1) {
  o.push(box(0.36 * k, 0.4 * k, 0.24 * k, m.hull, x, y, z), box(0.4 * k, 0.03, 0.6 * k, m.dark, x, y - 0.36 * k, z - 0.3 * k), upright(x, y - 0.85 * k, y + 0.12 * k, z, 0.4 * k, 0.5 * k, -0.1, 0.24, m.dark), lathe([[0.03, -0.45], [0.09, -0.36], [0.11, -0.1], [0.06, 0.22], [0, 0.28]].map(([r, q]) => [r * k, q * k]), m.steel, x, y - 0.7 * k, z - 0.2 * k, 12));
  sides((s) => o.push(tube([[x + s * 0.14 * k, y + 0.06 * k, z], [x + s * 0.17 * k, y - 0.26 * k, z - 0.42 * k]], 0.035 * k, m.chrome, 2, 6)));
  for (let i = 0; i < 4; i++) o.push(prim(new THREE.SphereGeometry(0.15 * k, 6, 4), m.bronze, x + Math.cos(i * 1.571) * 0.15 * k, y - 0.7 * k + Math.sin(i * 1.571) * 0.15 * k, z - 0.6 * k, 0.55, 0, i * 1.571, 1, 0.62, 0.12));
}

// ---- wings ----
/** Rear wing with a slat, end plates and the racer's name board along its tail. `tail`: how it stands. */
export function rearWing(o, m, y, z, span, chord, { feet = y - 0.7, at = span * 0.3, plates = 1, tail = 'spoiler', root = z } = {}) {
  const h = span / 2, st = (x, c = 1, dy = 0, dz = 0) => ({ x, y: y + dy + 0.05 * (x / h) ** 2, z: z + dz + chord / 2 - 0.12 * Math.abs(x / h), chord: chord * c * (1 - 0.12 * Math.abs(x / h)) });
  o.push(foil([st(-h), st(-h / 2), st(0), st(h / 2), st(h)], 0.11, m.accent), foil([-h, 0, h].map((x) => st(x, 0.3, 0.13, 0.13)), 0.13, m.carbon));
  sides((s) => {
    if (plates) {
      o.push(foil([{ x: s * (h + 0.015), y: y - 0.3 * plates, z: z + chord * 0.62, chord: chord * 0.95 }, { x: s * (h + 0.03), y: y + 0.02, z: z + chord * 0.56, chord: chord * 1.3 }, { x: s * (h + 0.045), y: y + 0.32, z: z + chord * 0.12, chord: chord * 0.96 }], 0.035, m.hull),
        foil([{ x: s * (h + 0.04), y: y - 0.02, z: z + chord * 0.5, chord: chord * 1.15 }, { x: s * (h + 0.045), y: y + 0.05, z: z + chord * 0.48, chord: chord * 1.13 }], 0.05, m.accent));
    }
    if (tail === 'hoop') o.push(upright(s * (at + 0.1), feet, y + 0.02, root + chord * 0.9, 0.9, 0.42, root - z + chord * 0.35, 0.13, m.hull, -s * 0.12), upright(s * (at + 0.105), feet + 0.05, y - 0.1, root + chord * 0.55, 0.1, 0.07, root - z + chord * 0.32, 0.9, m.accent, -s * 0.11));
    else if (tail === 'duck') o.push(upright(s * at, feet, y, z + chord * 0.62, 0.95, 0.5, 0.34, 0.09, m.hull), upright(s * at * 0.45, feet, y, z + chord * 0.4, 0.5, 0.3, 0.2, 0.1, m.carbon));
    else o.push(upright(s * at, feet, y, z + chord * 0.6, 0.58, 0.3, 0.36, 0.1, m.carbon), box(0.09, 0.09, 0.09, m.chrome, s * at, feet + 0.03, z + chord * 0.3));
  });
  o.push(nameBoard(span * 0.94, 0.27, 0, y + 0.1, z - chord * 0.56, 0.12, m.board), box(span * 0.94, 0.27, 0.02, m.carbon, 0, y + 0.1, z - chord * 0.56 + 0.014, 0.12));
}
/** Painted fairing behind the cockpit, with an air scoop on top. */
export function headrest(o, m, z, y, w, h, len) {
  o.push(skin([dome(z - len, w * 0.2, y - 0.04, h * 0.18), dome(z - len * 0.55, w * 0.62, y, h * 0.62), dome(z - len * 0.12, w, y, h), dome(z, w * 0.94, y, h * 0.94)], m.paint, { creases: DOME, along: 4, around: 3, under: m.under }));
  scoop(o, m, 0, y + h * 0.88, z + 0.06, w * 1.2, h * 0.42, len * 0.45);
  o.push(foil([{ x: 0, y: y + h * 0.3, z: z - len * 0.3, chord: len * 0.7 }, { x: 0, y: y + h * 1.15, z: z - len * 0.62, chord: len * 0.26 }], 0.06, m.accent));
}
