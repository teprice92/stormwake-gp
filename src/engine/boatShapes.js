import * as THREE from 'three';
import { skin, half, oval, dome, DOME, flip, flipCreases, lathe, tube, foil, prim, nameBoard, finish, merge, LAMP, NEON, SELF } from './boatGeo.js';
import { bossTrim } from './boatBoss.js';
import { clamp, hashString, num } from './util.js';

// Boats face +Z, y = 0 is the waterline, about 6.5 m long. Port is +x.

/** Character of each shipped boat. Anything missing comes from its stats, so generated boats get a body of their own too. */
const CAST = {
  skipper: { L: 1, B: 1, engines: 1, design: 0 },
  afterglow: { L: 0.98, B: 0.98, engines: 2, design: 3 },
  'salt-shaker': { L: 1.06, B: 1.07, H: 1.05, engines: 2, design: 1 },
  needle: { L: 1.05, B: 0.86, H: 0.94, engines: 1, design: 1 },
  ballast: { L: 1.07, B: 1.1, H: 1.08, engines: 2, cabin: 'visor', design: 2 },
  sidewinder: { L: 0.96, B: 1, engines: 1, design: 3 },
  'tug-life': { L: 0.95, B: 1.1, H: 1, engines: 1, cabin: 'house', design: 4 },
  halide: { L: 1.07, B: 1.02, engines: 1, design: 3 },
  mayfly: { L: 0.95, B: 0.95, H: 0.94, engines: 1, design: 0 },
  'pocket-comet': { L: 0.93, B: 0.98, engines: 2, design: 2 },
};
export function styleOf(def) {
  const s = (k) => clamp(num(def.stats?.[k], 0.5), 0, 1), seed = hashString(def.id);
  return { L: 0.95 + 0.12 * s('topSpeed'), B: 0.9 + 0.18 * s('weight'), H: 0.95 + 0.12 * s('weight'), engines: s('weight') > 0.6 ? 2 : 1,
    cabin: def.hull === 'mono' && s('weight') > 0.75 ? 'visor' : 'bubble', design: seed % 4, ...CAST[def.id] };
}

const palette = (def) => ({
  paint: finish('#ffffff', 0.12, 0.3, 1), hull: finish(def.colors.hull, 0.12, 0.3, 1), accent: finish(def.colors.accent, 0.15, 0.32, 1, 1),
  under: finish(new THREE.Color(def.colors.hull).multiplyScalar(0.16).lerp(new THREE.Color('#10151d'), 0.6), 0.1, 0.5, 0.5),
  carbon: finish('#171c24', 0.45, 0.42, 0.6), rubber: finish('#0c0e12', 0, 0.85), seat: finish('#22262e', 0, 0.8), pit: finish('#05070a', 0, 0.9),
  chrome: finish('#dbe3ea', 0.95, 0.16), steel: finish('#77828e', 0.9, 0.34), burnt: finish('#6e5a4c', 0.85, 0.4),
  smoke: finish('#04070c', 0.5, 0.06, 1), white: finish('#eef1f4', 0, 0.35, 1), lamp: finish('#000000', 0, 1, 0, LAMP), board: finish('#ffffff', 0, 0.5, 0, SELF), neon: finish('#000000', 0, 1, 0, NEON),
});

const sides = (f) => { f(1); f(-1); };
const box = (w, h, d, mat, ...pose) => prim(new THREE.BoxGeometry(w, h, d), mat, ...pose);
const upright = (x, y0, y1, z, c0, c1, sweep, thick, mat, lean = 0) => foil([{ x, y: y0, z, chord: c0 }, { x: x + lean / 2, y: (y0 + y1) / 2, z: z - sweep / 2, chord: (c0 + c1) / 2 }, { x: x + lean, y: y1, z: z - sweep, chord: c1 }], thick, mat);

/** Driver under the canopy. */
function driver(out, m, y, z, s = 1) {
  out.push(prim(new THREE.SphereGeometry(0.25 * s, 14, 10), m.accent, 0, y + 0.5 * s, z, 0, 0, 0, 1, 1.08, 1.12),
    prim(new THREE.SphereGeometry(0.256 * s, 12, 6, 0.5, Math.PI - 1, 1.05, 0.72), m.smoke, 0, y + 0.5 * s, z + 0.005, 0, 0, 0, 1, 1.08, 1.13),
    skin([oval(z - 0.28 * s, 0.56 * s, 0.42 * s, 0, y + 0.1 * s, 0.7), oval(z, 0.62 * s, 0.46 * s, 0, y + 0.1 * s, 0.7), oval(z + 0.22 * s, 0.4 * s, 0.34 * s, 0, y + 0.06 * s, 0.7)], m.seat, { along: 2, around: 1 }));
}
/** Bubble canopy with a painted sill and centre frame. */
function canopy(out, glass, m, z, y, w, len, h) {
  const S = (k, f, e, g = 0) => dome(z + len * k, w * f + g, y, h * e + g, 0.8);
  glass.push(skin([S(-0.5, 0.5, 0.42), S(-0.34, 0.88, 0.9), S(-0.1, 1, 1), S(0.18, 0.88, 0.76), S(0.4, 0.46, 0.32), S(0.52, 0.1, 0.04)], m.smoke, { creases: DOME, along: 4, around: 4 }));
  out.push(skin([S(-0.16, 1, 0.97, 0.014), S(-0.13, 1, 1, 0.03), S(-0.1, 1, 0.99, 0.014)], m.carbon, { creases: DOME, along: 1, around: 4 }));
  for (const s of [1, -1]) out.push(tube([[s * w * 0.5, y + 0.02, z - len * 0.5], [s * w * 0.99, y + 0.03, z - len * 0.25], [s * w * 1.02, y + 0.03, z], [s * w * 0.72, y + 0.02, z + len * 0.3], [0, y + 0.03, z + len * 0.53]], 0.028, m.chrome, 14, 5));
}
/** Outboard: rounded cowl, swept leg, gear case and propeller. */
function outboard(out, m, x, y, z, k = 1) {
  const at = (dz, w, h, dy = 0) => oval(z + dz * k, w * k, h * k, x, y + dy * k, 0.62);
  out.push(skin([at(-0.565, 0.03, 0.04, 0.02), at(-0.53, 0.3, 0.38, 0.02), at(-0.44, 0.44, 0.56, 0.03), at(-0.22, 0.52, 0.66, 0.02), at(0.12, 0.52, 0.64), at(0.38, 0.42, 0.5, -0.03), at(0.48, 0.2, 0.26, -0.05), at(0.51, 0.03, 0.04, -0.05)], m.hull, { along: 3, around: 2 }));
  const band = (dz) => at(dz, 0.545, 0.685, 0.017);        // accent sash round the cowl, vent and badge on top
  out.push(skin([band(-0.27), band(-0.12)], m.accent, { along: 1, around: 2 }), box(0.2 * k, 0.05 * k, 0.26 * k, m.carbon, x, y + 0.33 * k, z + 0.14 * k),
    box(0.3 * k, 0.05 * k, 0.02 * k, m.lamp, x, y + 0.08 * k, z - 0.575 * k));
  out.push(skin([oval(z - 0.4 * k, 0.4 * k, 0.12 * k, x, y - 0.35 * k, 0.6), oval(z + 0.3 * k, 0.4 * k, 0.12 * k, x, y - 0.35 * k, 0.6)], m.carbon, { along: 1, around: 1 }));
  out.push(upright(x, y - 1.25 * k, y - 0.34 * k, z + 0.1 * k, 0.4 * k, 0.55 * k, -0.12 * k, 0.17, m.carbon), box(0.36 * k, 0.03 * k, 0.6 * k, m.carbon, x, y - 0.86 * k, z - 0.16 * k));
  out.push(lathe([[0, -0.42], [0.07, -0.36], [0.1, -0.1], [0.09, 0.2], [0, 0.42]].map(([r, q]) => [r * k, q * k]), m.steel, x, y - 1.15 * k, z - 0.12 * k, 10));
  for (let i = 0; i < 3; i++) out.push(prim(new THREE.SphereGeometry(0.13 * k, 6, 4), m.chrome, x + Math.cos(i * 2.09) * 0.14 * k, y - 1.15 * k + Math.sin(i * 2.09) * 0.14 * k, z - 0.46 * k, 0.5, 0, i * 2.09, 1, 0.6, 0.14));
}
/** Jet turbine: lipped intake, painted barrel, hot nozzle. */
function turbine(out, m, x, y, z, r, len) {
  const f = z + len / 2, b = z - len / 2;
  out.push(lathe([[r * 0.8, b], [r * 0.98, b + len * 0.22], [r * 1.06, z], [r * 1.08, f - len * 0.12]], m.hull, x, y, 0, 20),
    lathe([[r * 1.08, f - len * 0.12], [r * 1.1, f - 0.06], [r * 1.02, f + 0.03], [r * 0.88, f - 0.02], [r * 0.82, f - 0.14]], m.chrome, x, y, 0, 20),
    lathe([[r * 1.085, z - len * 0.16], [r * 1.1, z - len * 0.13], [r * 1.115, z + len * 0.02], [r * 1.09, z + len * 0.06]], m.accent, x, y, 0, 20),
    lathe([[r * 0.85, f - 0.14], [0, f - 0.13]], m.pit, x, y, 0, 16), lathe([[r * 0.3, f - 0.14], [r * 0.2, f - 0.02], [0, f + 0.06]], m.steel, x, y, 0, 10),
    lathe([[r * 0.62, b - 0.3], [r * 0.68, b - 0.28], [r * 0.8, b - 0.02], [r * 0.82, b + 0.04]], m.burnt, x, y, 0, 18),
    lathe([[r * 0.82, b - 0.02], [r * 0.6, b - 0.3]], m.pit, x, y, 0, 16), lathe([[0, b - 0.12], [r * 0.6, b - 0.12]], m.lamp, x, y, 0, 14));
  for (let i = 0; i < 9; i++) out.push(box(r * 0.08, r * 0.62, 0.02, m.steel, x - Math.sin(i * 0.698) * r * 0.5, y + Math.cos(i * 0.698) * r * 0.5, f - 0.1, 0, 0.6, i * 0.698));
}
/** Rear wing with end plates, struts and the racer's name board along its tail. */
function rearWing(out, m, y, z, span, chord, { feet = y - 0.7, at = span * 0.3, plates = 1 } = {}) {
  const h = span / 2, st = (x) => ({ x, y: y + 0.05 * (x / h) ** 2, z: z + chord / 2 - 0.12 * Math.abs(x / h), chord: chord * (1 - 0.12 * Math.abs(x / h)) });
  out.push(foil([st(-h), st(-h / 2), st(0), st(h / 2), st(h)], 0.11, m.accent));
  sides((s) => {
    // Raked end plates: tall at the tail, tapering into the leading edge.
    if (plates) out.push(foil([{ x: s * (h + 0.015), y: y - 0.3 * plates, z: z + chord * 0.62, chord: chord * 0.95 }, { x: s * (h + 0.03), y: y + 0.02, z: z + chord * 0.56, chord: chord * 1.25 }, { x: s * (h + 0.04), y: y + 0.3, z: z + chord * 0.12, chord: chord * 0.92 }], 0.035, m.hull));
    out.push(upright(s * at, feet, y, z + chord * 0.5, 0.42, 0.26, 0.3, 0.1, m.carbon));
  });
  out.push(nameBoard(span * 0.94, 0.27, 0, y + 0.1, z - chord * 0.56, 0.12, m.board), box(span * 0.94, 0.27, 0.02, m.carbon, 0, y + 0.1, z - chord * 0.56 + 0.014, 0.12));
}
const lamps = (out, m, x, y, z, w = 0.3) => sides((s) => out.push(box(w, 0.07, 0.03, m.lamp, s * x, y, z)));
/** Painted fairing behind the canopy with an air scoop on top. */
function headrest(out, m, z, y, w, h, len) {
  out.push(skin([dome(z - len, w * 0.2, y - 0.04, h * 0.18), dome(z - len * 0.55, w * 0.62, y, h * 0.62), dome(z - len * 0.12, w, y, h), dome(z, w * 0.94, y, h * 0.94)], m.paint, { creases: DOME, along: 4, around: 3, under: m.under }));
  out.push(skin([oval(z - len * 0.35, w * 0.7, h * 0.2, 0, y + h * 0.86, 0.8), oval(z - 0.02, w * 1.1, h * 0.34, 0, y + h * 1.04, 0.8), oval(z + 0.07, w * 1.16, h * 0.36, 0, y + h * 1.06, 0.8)], m.accent, { along: 2, around: 2, caps: 1 }),
    skin([oval(z, w * 0.98, h * 0.25, 0, y + h * 1.06, 0.8), oval(z + 0.075, w * 1.12, h * 0.33, 0, y + h * 1.06, 0.8)], m.pit, { along: 1, around: 2 }));
}

// ---- hulls ----
function mono(out, glass, m, st) {
  // Keel, chine, topside, sheer, deck edge, centre line.
  const sec = (z, k, cx, cy, tx, ty, sx, sy, dx, dy, top) => half(z, [[0, k], [cx, cy], [tx, ty], [sx, sy], [dx, dy], [0, top]]);
  const tug = st.cabin === 'house';
  const S = tug ? [sec(-3.1, -0.4, 0.98, 0.0, 1.14, 0.34, 1.16, 0.7, 0.8, 0.72, 0.74), sec(-1, -0.46, 1.04, 0.0, 1.22, 0.38, 1.26, 0.76, 0.84, 0.78, 0.8), sec(1, -0.4, 0.96, 0.08, 1.2, 0.5, 1.26, 0.94, 0.82, 0.94, 0.96),
    sec(2.3, -0.2, 0.66, 0.26, 0.98, 0.72, 1.06, 1.16, 0.66, 1.14, 1.15), sec(3.15, 0.1, 0.3, 0.46, 0.54, 0.88, 0.62, 1.34, 0.38, 1.3, 1.3), sec(3.6, 0.5, 0.03, 0.66, 0.08, 1.0, 0.1, 1.44, 0.06, 1.42, 1.42)]
    : [sec(-3.1, -0.42, 0.96, 0.02, 1.1, 0.32, 1.08, 0.62, 0.72, 0.7, 0.73), sec(-1, -0.46, 1, 0.04, 1.17, 0.36, 1.16, 0.68, 0.76, 0.79, 0.83), sec(1, -0.36, 0.86, 0.14, 1.06, 0.46, 1.08, 0.78, 0.68, 0.9, 0.95),
      sec(2.3, -0.08, 0.52, 0.34, 0.7, 0.6, 0.74, 0.86, 0.46, 0.96, 1.0), sec(3.2, 0.34, 0.18, 0.58, 0.28, 0.74, 0.31, 0.9, 0.18, 0.96, 0.98), sec(3.8, 0.74, 0.012, 0.8, 0.02, 0.86, 0.022, 0.91, 0.014, 0.925, 0.93)];
  out.push(skin(S, m.paint, { creases: [0, 1, 3, 7, 9], along: 5, around: 3, under: m.under }));
  sides((s) => {
    out.push(tube(S.map(({ z, p }) => [s * (p[3][0] + 0.015), p[3][1], z]), tug ? 0.06 : 0.034, tug ? m.rubber : m.chrome, 28, 6));
    out.push(tube(S.slice(0, 5).map(({ z, p }) => [s * (p[1][0] * 0.62), p[0][1] + (p[1][1] - p[0][1]) * 0.6 - 0.02, z]), 0.03, m.under, 14, 4));   // spray rail
    // Side intakes.
    if (!tug) out.push(skin([oval(-1.6, 0.05, 0.12, s * 1.13, 0.46, 0.7), oval(-0.9, 0.16, 0.22, s * 1.15, 0.47, 0.7), oval(-0.45, 0.2, 0.26, s * 1.14, 0.48, 0.7)], m.accent, { along: 2, around: 1, caps: 1 }), box(0.17, 0.22, 0.02, m.pit, s * 1.14, 0.48, -0.47));
  });
  lamps(out, m, 0.84, 0.46, -3.115, 0.26);
  const pair = st.engines > 1;
  if (pair) sides((s) => outboard(out, m, s * 0.5, 0.88, -3.38, tug ? 0.95 : 1)); else outboard(out, m, 0, 0.92, -3.4, 1.16);
  if (tug) return tugTop(out, m);
  if (st.cabin === 'visor') {
    // Long offshore cabin with a wraparound visor.
    out.push(skin([dome(-2.5, 0.5, 0.62, 0.3), dome(-1.7, 0.7, 0.68, 0.62), dome(-0.7, 0.8, 0.72, 0.86, 0.8), dome(0.1, 0.78, 0.76, 0.78, 0.8), dome(1.0, 0.62, 0.82, 0.42), dome(2.1, 0.3, 0.9, 0.12), dome(2.5, 0.05, 0.94, 0.03)], m.paint, { creases: DOME, along: 4, around: 4, under: m.under }));
    const V = (z, w, b, h) => half(z, [[0, b], [w, b], [w * 0.985, b + h * 0.5], [w * 0.8, b + h * 0.89], [0, b + h]]);
    out.push(skin([V(-0.62, 0.81, 1.08, 0.38), V(-0.1, 0.825, 1.05, 0.52), V(0.35, 0.79, 1.02, 0.44), V(0.8, 0.68, 0.98, 0.3), V(1.12, 0.45, 0.95, 0.1)], m.smoke, { creases: DOME, along: 4, around: 4 }));
    out.push(skin([oval(-1.7, 0.4, 0.1, 0, 1.38, 0.8), oval(-0.95, 0.72, 0.22, 0, 1.6, 0.8), oval(-0.72, 0.76, 0.24, 0, 1.62, 0.8)], m.accent, { along: 2, around: 2 }), box(0.62, 0.15, 0.02, m.pit, 0, 1.62, -0.71));
    sides((s) => { for (let i = 0; i < 3; i++) out.push(lathe([[0.075, -0.3], [0.085, -0.28], [0.07, 0.2], [0, 0.22]], m.chrome, s * (0.4 + i * 0.2), 0.86 - i * 0.03, -2.35, 10)); });
  } else {
    out.push(skin([dome(-2.9, 0.42, 0.6, 0.22), dome(-1.9, 0.6, 0.66, 0.4), dome(-0.7, 0.68, 0.7, 0.44), dome(0.5, 0.6, 0.76, 0.38), dome(1.6, 0.36, 0.85, 0.24), dome(2.5, 0.06, 0.94, 0.05)], m.paint, { creases: DOME, along: 4, around: 3, under: m.under }));
    driver(out, m, 0.86, -0.35, 0.92); canopy(out, glass, m, 0.05, 1.0, 0.46, 1.95, 0.6); headrest(out, m, -0.86, 1.0, 0.34, 0.5, 1.7);
  }
  rearWing(out, m, st.cabin === 'visor' ? 1.95 : 1.78, -2.72, 2.3, 0.62, { feet: 0.7, at: 0.92 });
}

function tugTop(out, m) {
  // Wheelhouse, funnel, tyres and a bow fender.
  const R = (z, w, h, y) => oval(z, w, h, 0, y, 0.34, 16);
  out.push(skin([R(-0.95, 1.2, 1.1, 1.3), R(-0.88, 1.28, 1.16, 1.3), R(0.35, 1.28, 1.16, 1.3), R(0.62, 1.16, 1.0, 1.24)], m.white, { along: 3, around: 2 }));
  out.push(skin([R(-1.16, 1.4, 0.1, 1.93), R(-0.2, 1.52, 0.15, 1.95), R(0.86, 1.36, 0.1, 1.91)], m.accent, { along: 3, around: 1 }));
  out.push(box(0.98, 0.4, 0.05, m.smoke, 0, 1.56, 0.56, -0.24));
  sides((s) => { for (const z of [-0.6, 0.02]) out.push(box(0.05, 0.38, 0.46, m.smoke, s * 0.63, 1.57, z)); out.push(box(0.34, 0.42, 0.05, m.smoke, s * 0.3, 1.56, -0.93)); });
  out.push(lathe([[0.23, 0], [0.25, 0.04], [0.23, 0.8], [0.26, 0.84], [0.26, 0.92], [0.19, 0.93]], m.hull, 0, 0, 0, 16).applyMatrix4(new THREE.Matrix4().makeRotationX(-Math.PI / 2 - 0.16).setPosition(0, 0.85, -1.62)));
  out.push(lathe([[0.245, 0.42], [0.252, 0.44], [0.25, 0.64], [0.243, 0.66]], m.accent, 0, 0, 0, 16).applyMatrix4(new THREE.Matrix4().makeRotationX(-Math.PI / 2 - 0.16).setPosition(0, 0.85, -1.62)));
  out.push(lathe([[0.2, 0.9], [0, 0.88]], m.pit, 0, 0, 0, 12).applyMatrix4(new THREE.Matrix4().makeRotationX(-Math.PI / 2 - 0.16).setPosition(0, 0.85, -1.62)));
  out.push(tube([[0, 1.98, -0.3], [0, 2.5, -0.38]], 0.025, m.chrome, 2, 6), prim(new THREE.SphereGeometry(0.07, 8, 6), m.lamp, 0, 2.52, -0.38));
  sides((s) => {
    for (const z of [-1.75, -1.08, -0.41]) out.push(prim(new THREE.TorusGeometry(0.21, 0.085, 8, 16), m.rubber, s * 1.27, 0.42, z, 0, Math.PI / 2));
    out.push(tube([[s * 1.12, 0.74, -2.9], [s * 1.12, 1.12, -2.85], [s * 1.16, 1.14, -1.3], [s * 1.16, 0.8, -1.2]], 0.028, m.chrome, 16, 5));
  });
  out.push(tube([[0.92, 1.0, 2.55], [0.55, 1.14, 3.25], [0, 1.2, 3.68], [-0.55, 1.14, 3.25], [-0.92, 1.0, 2.55]], 0.13, m.rubber, 22, 8));
  out.push(lathe([[0.1, 0], [0.1, 0.18], [0.15, 0.2], [0.15, 0.26], [0, 0.27]], m.steel, 0, 0, 0, 10).applyMatrix4(new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(0, 1.13, 2.4)));
  out.push(nameBoard(1.5, 0.27, 0, 2.02, -1.2, 0.05, m.board), box(1.5, 0.27, 0.02, m.carbon, 0, 2.02, -1.185, 0.05));
}

function catamaran(out, glass, m, st) {
  // Sponson, port side: keel, chine, topside, sheer, deck, inner sheer, inner chine.
  const sec = (z, ...p) => ({ z, p });
  const S = [sec(-3.05, [1.03, -0.38], [1.36, -0.04], [1.46, 0.24], [1.42, 0.52], [1.08, 0.62], [0.7, 0.58], [0.72, -0.02]), sec(-0.8, [1.03, -0.43], [1.4, -0.05], [1.52, 0.26], [1.48, 0.57], [1.1, 0.69], [0.68, 0.64], [0.7, -0.02]),
    sec(1.3, [1.05, -0.34], [1.36, 0], [1.46, 0.28], [1.42, 0.57], [1.1, 0.68], [0.76, 0.62], [0.78, 0.04]), sec(2.6, [1.08, -0.06], [1.24, 0.17], [1.31, 0.36], [1.29, 0.54], [1.09, 0.61], [0.88, 0.57], [0.9, 0.2]),
    sec(3.4, [1.09, 0.28], [1.14, 0.36], [1.17, 0.42], [1.16, 0.49], [1.09, 0.52], [1.02, 0.5], [1.03, 0.36]), sec(3.75, [1.09, 0.44], [1.1, 0.45], [1.1, 0.455], [1.1, 0.46], [1.09, 0.465], [1.08, 0.46], [1.08, 0.45])];
  const C = [0, 1, 3, 5, 6], o = { along: 4, around: 3, under: m.under };
  out.push(skin(S, m.paint, { ...o, creases: C }), skin(flip(S), m.paint, { ...o, creases: flipCreases(C, 7) }));
  // Tunnel deck and nose, then the cockpit cowl on top of it.
  const D = (z, w, b, t) => half(z, [[0, b], [w, b + 0.03], [w, b + (t - b) * 0.55], [w * 0.55, t - 0.03], [0, t]]);
  out.push(skin([D(-2.85, 0.86, 0.24, 0.66), D(-1, 0.88, 0.26, 0.8), D(0.9, 0.84, 0.32, 0.8), D(1.9, 0.6, 0.38, 0.72), D(2.7, 0.3, 0.44, 0.63), D(3.2, 0.04, 0.5, 0.54)], m.paint, { ...o, creases: [0, 1, 2, 6, 7] }));
  out.push(skin([dome(-2.6, 0.36, 0.56, 0.24), dome(-1.7, 0.54, 0.62, 0.42), dome(-0.6, 0.62, 0.66, 0.5), dome(0.6, 0.54, 0.66, 0.4), dome(1.6, 0.32, 0.6, 0.26), dome(2.5, 0.06, 0.58, 0.07)], m.paint, { ...o, creases: DOME }));
  driver(out, m, 0.82, -0.3, 0.92); canopy(out, glass, m, 0.12, 0.98, 0.44, 1.95, 0.58); headrest(out, m, -0.8, 0.96, 0.34, 0.52, 1.6);
  sides((s) => {
    out.push(tube(S.map(({ z, p }) => [s * (p[3][0] + 0.012), p[3][1], z]), 0.03, m.chrome, 26, 5));
    // Flush scoops on the sponson decks, mirrors on stalks, and a canard joining the bows.
    out.push(skin([oval(-2.4, 0.3, 0.05, s * 1.1, 0.65, 0.7), oval(-1.6, 0.42, 0.2, s * 1.1, 0.72, 0.7), oval(-1.2, 0.44, 0.24, s * 1.1, 0.74, 0.7)], m.accent, { along: 3, around: 2, caps: 1 }), box(0.37, 0.17, 0.02, m.pit, s * 1.1, 0.75, -1.2));
    out.push(tube([[s * 0.5, 1.12, 0.62], [s * 0.76, 1.22, 0.66]], 0.018, m.carbon, 2, 5), skin([oval(0.6, 0.2, 0.1, s * 0.86, 1.24, 0.8), oval(0.72, 0.1, 0.05, s * 0.86, 1.24, 0.8)], m.accent, { along: 1, around: 1 }));
    out.push(foil([{ x: s * 0.2, y: 0.56, z: 2.9, chord: 0.5 }, { x: s * 1.06, y: 0.5, z: 3.1, chord: 0.42 }], 0.12, m.accent));
  });
  lamps(out, m, 1.06, 0.42, -3.065, 0.34);
  if (st.engines > 1) sides((s) => outboard(out, m, s * 0.98, 0.72, -3.36, 0.92)); else outboard(out, m, 0, 0.84, -3.2, 1.14);
  rearWing(out, m, 1.72, -2.66, 2.5, 0.66, { feet: 0.6, at: 1.08 });
}

function hydro(out, glass, m, st) {
  const B = (z, w, k, cy, e, sy, t) => half(z, [[0, k], [w * 0.8, cy], [w, (cy + sy) / 2], [w * 0.96, sy], [w * 0.55, t - 0.05], [0, t]]);
  const o = { along: 4, around: 3, under: m.under };
  out.push(skin([B(-3.2, 0.7, -0.02, 0.04, 0, 0.4, 0.56), B(-1.2, 0.84, -0.04, 0.05, 0, 0.48, 0.7), B(0.8, 0.76, 0.0, 0.08, 0, 0.5, 0.72), B(2.3, 0.46, 0.12, 0.18, 0, 0.46, 0.6), B(3.4, 0.2, 0.27, 0.3, 0, 0.42, 0.48), B(4.0, 0.03, 0.38, 0.385, 0, 0.41, 0.42)], m.paint, { ...o, creases: [0, 1, 3, 7, 9] }));
  // Shoulder deck flowing out to the sponsons.
  const W = (z, w, b, t) => half(z, [[0, b], [w, b], [w * 0.98, b + (t - b) * 0.6], [w * 0.6, t], [0, t + 0.05]]);
  out.push(skin([W(-1.35, 0.8, 0.3, 0.44), W(-0.6, 1.42, 0.28, 0.5), W(0.6, 1.52, 0.26, 0.56), W(1.6, 1.34, 0.26, 0.52), W(2.2, 0.7, 0.3, 0.46)], m.paint, { ...o, creases: DOME }));
  const sec = (z, x, w, k, c, s, t) => ({ z, p: [[x, k], [x + w, c], [x + w * 1.05, (c + s) / 2], [x + w * 0.92, s], [x, t], [x - w * 0.8, s], [x - w * 0.8, c]] });
  const P = [sec(-0.85, 1.36, 0.3, -0.24, 0.0, 0.34, 0.42), sec(0.4, 1.38, 0.36, -0.32, -0.02, 0.42, 0.54), sec(1.7, 1.36, 0.31, -0.24, 0.04, 0.42, 0.54), sec(2.6, 1.3, 0.16, 0.06, 0.18, 0.4, 0.46), sec(3.15, 1.27, 0.015, 0.33, 0.34, 0.36, 0.365)], C = [0, 1, 3, 5, 6];
  out.push(skin(P, m.paint, { ...o, creases: C }), skin(flip(P), m.paint, { ...o, creases: flipCreases(C, 7) }));
  out.push(skin([dome(-2.7, 0.4, 0.44, 0.24), dome(-1.6, 0.56, 0.54, 0.38), dome(-0.4, 0.6, 0.58, 0.42), dome(0.8, 0.5, 0.58, 0.32), dome(2.0, 0.26, 0.5, 0.22), dome(3.0, 0.04, 0.46, 0.05)], m.paint, { ...o, creases: DOME }));
  driver(out, m, 0.68, -0.02, 0.9); canopy(out, glass, m, 0.35, 0.82, 0.44, 2.0, 0.58);
  if (st.engines > 1) sides((s) => turbine(out, m, s * 0.33, 1.08, -1.95, 0.3, 1.9)); else turbine(out, m, 0, 1.12, -1.95, 0.4, 2.1);
  sides((s) => {
    out.push(upright(s * 0.66, 0.4, 1.9, -2.2, 1.15, 0.62, 0.62, 0.1, m.hull, s * 0.34), upright(s * 0.665, 0.42, 1.0, -2.2, 1.17, 0.95, 0.25, 0.115, m.accent, s * 0.135));
    out.push(tube(P.map(({ z, p }) => [s * (p[3][0] + 0.012), p[3][1], z]), 0.026, m.chrome, 20, 5));
    out.push(skin([oval(-0.6, 0.1, 0.08, s * 1.36, 0.46, 0.8), oval(0.5, 0.3, 0.14, s * 1.38, 0.55, 0.8), oval(1.6, 0.06, 0.05, s * 1.36, 0.55, 0.8)], m.accent, { along: 3, around: 1 }));
    out.push(upright(s * 0.3, -0.5, 0.1, -2.9, 0.3, 0.4, -0.1, 0.14, m.steel), box(0.03, 0.3, 0.8, m.steel, s * 1.72, -0.06, 0.2));      // rudders, skid fins
  });
  lamps(out, m, 0.46, 0.3, -3.215, 0.26);
  rearWing(out, m, 1.92, -3.12, 2.5, 0.7, { feet: 1.7, at: 0.99, plates: 0.7 });
}

const HULLS = { mono, catamaran, hydro };
/** Where the transformation kit (boatKit.js) grows from, per hull. x, y: hull side; wing: the stock wing; deck, stack: x, y, z
 *  on deck; gill: x, y, first z, spacing, height; tail: y, z of the transom; drive: a paired jet; core: y, z, radius round the
 *  stock engine; exhaust: where the stock engines breathe out. */
const MOUNTS = {
  catamaran: { x: 1.42, y: 0.44, foil: 1.02, keel: -0.3, wing: [1.72, -2.66, 2.5], deck: [1.1, 0.68, 0.2], scoop: 0.62, stack: [1.12, 0.66, -1.35], gill: [1.47, 0.3, -0.5, 0.5, 0.46], tail: [0.02, -3.05], tab: 0.72, tabX: 1.08, drive: [1.06, 0.36, -2.95], core: [0.84, -3.1, 0.5], rail: [1.42, 0.6],
    exhaust: (n) => (n > 1 ? [[0.9, 0.7, -3.9], [-0.9, 0.7, -3.9]] : [[0, 0.84, -3.85]]) },
  hydro: { x: 1.5, y: 0.4, foil: 1.34, keel: -0.2, wing: [1.92, -3.12, 2.5], deck: [1.02, 0.5, 0.15], scoop: 0.66, stack: [0.62, 0.6, -1.0], gill: [0.84, 0.36, -1.35, 0.42, 0.36], tail: [0.12, -3.2], tab: 0.6, tabX: 0.42, drive: [0.74, 0.42, -3.1], core: [1.1, -2.95, 0.52], rail: [1.38, 0.5],
    exhaust: (n) => (n > 1 ? [[0.33, 1.08, -3.2], [-0.33, 1.08, -3.2]] : [[0, 1.12, -3.3]]) },
  mono: { x: 1.12, y: 0.56, foil: 0.86, keel: -0.3, wing: [1.78, -2.72, 2.3], deck: [0.84, 0.74, 0.4], scoop: 0.5, stack: [0.92, 0.72, -1.25], gill: [1.13, 0.42, -1.72, 0.34, 0.42], tail: [0.02, -3.1], tab: 0.74, tabX: 0.6, drive: [0.62, 0.3, -3.05], core: [0.92, -3.2, 0.5], rail: [1.08, 0.72],
    exhaust: (n) => (n > 1 ? [[0.5, 0.88, -3.95], [-0.5, 0.88, -3.95]] : [[0, 0.92, -4.05]]) },
};

const cache = new Map();
/** Body and glass geometry of a boat, plus its kit mounts and finishes. Built once per boat, then shared. */
export function boatShape(def) {
  const key = `${def.id}|${def.hull}|${def.colors.hull}|${def.colors.accent}|${def.boss ? 1 : 0}`;
  if (cache.has(key)) return cache.get(key);
  const style = styleOf(def), m = palette(def), out = [], glass = [], type = HULLS[def.hull] ? def.hull : 'mono';
  HULLS[type](out, glass, m, style); if (def.boss) bossTrim(out, m, type, def.boss.trim);
  const mount = { ...MOUNTS[type], wing: [...MOUNTS[type].wing] };
  if (style.cabin === 'visor') mount.wing[0] = 1.95;
  if (style.cabin === 'house') Object.assign(mount, { x: 1.24, wing: [1.98, -0.9, 1.5] });
  const fit = new THREE.Matrix4().makeScale(style.B, style.H, style.L), shape = { style, m, mount, fit, body: merge(out).applyMatrix4(fit), glass: glass.length ? merge(glass).applyMatrix4(fit) : null };
  cache.set(key, shape); return shape;
}
export { box, upright, sides, turbine };
