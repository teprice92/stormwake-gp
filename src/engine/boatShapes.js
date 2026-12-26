import * as THREE from 'three';
import { atDetail, bakeShade, skin, half, oval, dome, DOME, flip, flipCreases, lathe, tube, foil, prim, nameBoard, finish, merge, BRUSHED, CARBON, GRIP, LAMP, NEON, SELF } from './boatGeo.js';
import { aerial, box, bubble, cab, driver, headrest, lamps, lightBar, louvre, mirrors, outboard, rail, rearWing, scoop, sides, sternDrive, strip, turbine, upright, v8, wedge } from './boatParts.js';
import { bossTrim } from './boatBoss.js';
import { styleOf } from './boatLook.js';
import { clamp, lerp, smooth } from './util.js';

// Boats face +Z, y = 0 is the waterline, about 6.5 m long. Port is +x.

const palette = (def) => ({
  paint: finish('#ffffff', 0.18, 0.28, 1), hull: finish(def.colors.hull, 0.18, 0.28, 1), accent: finish(def.colors.accent, 0.2, 0.3, 1, 1),
  under: finish(new THREE.Color(def.colors.hull).multiplyScalar(0.16).lerp(new THREE.Color('#10151d'), 0.6), 0.1, 0.42, 0.7, 0, CARBON),
  carbon: finish('#1b2029', 0.35, 0.36, 0.9, 0, CARBON), dark: finish('#20252d', 0.55, 0.42, 0.5), rubber: finish('#0c0e12', 0, 0.85, 0, 0, GRIP), grip: finish('#2a2f37', 0, 0.92, 0, 0, GRIP), seat: finish('#22262e', 0, 0.8), pit: finish('#040508', 0, 0.95),
  chrome: finish('#e6edf2', 1, 0.09), steel: finish('#8b959f', 0.95, 0.3, 0, 0, BRUSHED), burnt: finish('#8a6a55', 0.95, 0.3, 0, 0, BRUSHED), bronze: finish('#d09a52', 1, 0.22),
  smoke: finish('#04070c', 0.5, 0.04, 1), white: finish('#eef1f4', 0, 0.35, 1), lamp: finish('#000000', 0, 1, 0, LAMP), beam: finish('#fff6dc', 0, 0.2, 1, SELF), board: finish('#ffffff', 0, 0.5, 0, SELF), neon: finish('#000000', 0, 1, 0, NEON),
});

// ---- hulls ----
// Every one is (B, glass, m, st). B.out takes pieces that belong to the hull and are stretched with it; B.set(x, y, z, fn) hands fn a list
// for machinery bolted on at that point, which moves with the hull but keeps its round parts round. B.burn(p) notes a stock exhaust.

/** Half a mono hull from its main lines: keel, chine, sheer and centre line. The rest is worked out: a flat lip along the chine, a
 *  knuckle with a groove above it, a chamfer at the sheer, a sunken side deck. */
function monoSection(z, k, cx, cy, sx, sy, top) {
  const t = clamp(sx / 0.7, 0.02, 1), kx = lerp(cx, sx, 0.62) + 0.055 * t, ky = lerp(cy, sy, 0.44);
  return half(z, [[0, k], [Math.max(0.004, cx - 0.12 * t), cy - 0.045 * t], [cx, cy], [kx, ky], [kx - 0.05 * t, ky + 0.055 * t], [sx, sy], [sx - 0.085 * t, sy + 0.06 * t], [sx * 0.64, sy + 0.05 * t], [sx * 0.52, lerp(sy + 0.05 * t, top, 0.72)], [0, top]]);
}
const MONO_CREASES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13, 14, 15, 16, 17];
function mono(B, glass, m, st) {
  const { out } = B, house = st.cabin === 'house', boxy = house || st.canopy === 'cab';
  const L = house ? [[-3.1, -0.4, 0.98, 0.0, 1.16, 0.7, 0.74], [-1, -0.46, 1.04, 0.0, 1.26, 0.76, 0.8], [1, -0.4, 0.96, 0.08, 1.26, 0.94, 0.96], [2.3, -0.2, 0.66, 0.26, 1.06, 1.16, 1.15], [3.15, 0.1, 0.3, 0.46, 0.62, 1.34, 1.3], [3.6, 0.5, 0.03, 0.66, 0.1, 1.44, 1.42]]
    : boxy ? [[-3.1, -0.42, 0.98, 0.0, 1.1, 0.62, 0.7], [-1, -0.46, 1.02, 0.02, 1.18, 0.68, 0.78], [1, -0.38, 0.92, 0.1, 1.12, 0.79, 0.9], [2.3, -0.14, 0.62, 0.27, 0.84, 0.9, 0.97], [3.2, 0.22, 0.28, 0.5, 0.42, 0.95, 0.99], [3.75, 0.62, 0.05, 0.74, 0.09, 0.97, 0.98]]
      : [[-3.1, -0.42, 0.96, 0.0, 1.07, 0.6, 0.68], [-1, -0.46, 1.0, 0.02, 1.16, 0.66, 0.77], [1, -0.36, 0.87, 0.12, 1.07, 0.76, 0.9], [2.3, -0.08, 0.53, 0.32, 0.74, 0.85, 0.96], [3.2, 0.32, 0.19, 0.56, 0.31, 0.89, 0.95], [3.8, 0.74, 0.012, 0.8, 0.02, 0.91, 0.925]];
  const S = L.map((r) => monoSection(...r));
  out.push(skin(S, m.paint, { creases: MONO_CREASES, along: 5, around: 4, under: m.under }));
  sides((s) => {
    const edge = S.map(({ z, p }) => [s * (p[5][0] + 0.01), p[5][1] + 0.012, z]);
    out.push(tube(edge, house ? 0.065 : 0.026, house ? m.rubber : m.chrome, 28, 6));
    // Spray rails under the bottom, and a step cut into it.
    for (const q of [0.4, 0.72]) out.push(tube(S.slice(0, 5).map(({ z, p }) => [s * p[1][0] * q, lerp(p[0][1], p[1][1], q) - 0.012, z]), 0.028, m.under, 14, 4));
    out.push(box(0.9, 0.05, 0.5, m.dark, s * 0.5, -0.3, -0.75, 0.06, 0, s * 0.42));
    // Non-slip strips along the side decks, cleats, a flank intake.
    if (!house) { out.push(box(0.17, 0.014, 1.7, m.grip, s * 0.86, 0.735, -1.5, -0.03), skin([oval(-1.75, 0.05, 0.1, s * 1.11, 0.42, 0.6), oval(-0.95, 0.15, 0.24, s * 1.12, 0.43, 0.6), oval(-0.42, 0.2, 0.3, s * 1.12, 0.45, 0.6), oval(-0.34, 0.22, 0.33, s * 1.12, 0.45, 0.6)], m.accent, { along: 2, around: 1, caps: 1 }), box(0.17, 0.26, 0.02, m.pit, s * 1.12, 0.45, -0.345)); for (const q of [-0.07, 0.03, 0.12]) out.push(box(0.17, 0.02, 0.03, m.steel, s * 1.12, 0.45 + q - 0.03, -0.33)); }
    for (const [x, y, z] of [[0.98, 0.72, -2.75], [0.5, 0.95, 2.45]]) if (!house) out.push(tube([[s * x, y, z - 0.13], [s * x, y + 0.06, z - 0.05], [s * x, y + 0.06, z + 0.05], [s * x, y, z + 0.13]], 0.02, m.chrome, 6, 5));
  });
  lamps(out, m, 0.76, 0.42, -3.115, 0.34); out.push(box(1.1, 0.03, 0.34, m.grip, 0, -0.02, -3.22));
  if (st.drive === 'stacks' && !house) sides((s) => B.set(s * 0.52, 0.24, -3.26, (o) => sternDrive(o, m, s * 0.52, 0.24, -3.26)));
  else if (st.drive !== 'single') sides((s) => { B.set(s * 0.52, 0.9, -3.4, (o) => outboard(o, m, s * 0.52, 0.9, -3.4, house ? 0.95 : 0.98)); B.burn([s * 0.52, 0.9, -3.95]); });
  else { B.set(0, 0.94, -3.42, (o) => outboard(o, m, 0, 0.94, -3.42, 1.2)); B.burn([0, 0.94, -4.05]); }
  if (house) return tugTop(B, m);
  // Foredeck: a raised spine with a vent either side.
  out.push(skin([dome(0.6, 0.34, 0.86, 0.12, 0.6), dome(1.6, 0.3, 0.9, 0.13, 0.6), dome(2.6, 0.14, 0.94, 0.08, 0.6), dome(3.3, 0.02, 0.93, 0.03, 0.6)], m.paint, { creases: DOME, along: 4, around: 2, under: m.under }));
  sides((s) => louvre(out, m, s * 0.4, 0.94, 1.75, 0.2, 0.5, 5));
  if (st.canopy === 'cab') {
    cab(out, m, -0.35, 0.8, 0.8, 2.9, 0.8);
    if (st.drive === 'stacks') engineBay(B, m, 0, 0.72, -2.1, 0.92); else { out.push(skin([dome(-2.9, 0.62, 0.62, 0.24), dome(-2.3, 0.66, 0.66, 0.36), dome(-1.75, 0.6, 0.7, 0.34)], m.paint, { creases: DOME, along: 3, around: 3, under: m.under })); louvre(out, m, 0, 1.02, -2.3, 0.62, 0.62, 6); }
  } else {
    out.push(skin([dome(-2.9, 0.42, 0.58, 0.2), dome(-1.9, 0.6, 0.64, 0.38), dome(-0.7, 0.68, 0.7, 0.42), dome(0.5, 0.6, 0.76, 0.34), dome(1.6, 0.36, 0.85, 0.2), dome(2.5, 0.06, 0.93, 0.05)], m.paint, { creases: DOME, along: 4, around: 3, under: m.under }));
    driver(out, m, 0.82, -0.35, 0.92);
    if (st.canopy === 'wedge') wedge(out, glass, m, 0.2, 0.99, 0.5, 2.2, 0.56); else bubble(out, glass, m, 0.05, 1.0, 0.46, 1.95, 0.6);
    if (st.drive === 'stacks') engineBay(B, m, 0, 0.84, -1.75, 0.86); else headrest(out, m, -0.86, 0.98, 0.36, 0.48, 1.7);
  }
  gear(B, m, st, { bow: [0.36, 0.92, 2.95], roof: st.canopy === 'cab' ? [1.72, -0.75, 1.0] : [1.62, -0.75, 0.6], mirror: st.canopy === 'cab' ? null : [0.74, 1.2, 0.62], edge: S.map(({ z, p }) => [p[4][0] + 0.012, p[4][1], z]), rail: [[0.98, 0.92, -0.9], [0.94, 1.0, 0.6], [0.72, 1.08, 1.8], [0.42, 1.14, 2.6]], deck: [0.8, 0.8, 0.6] });
  rearWing(out, m, st.canopy === 'cab' ? 1.95 : st.tail === 'duck' ? 1.62 : 1.78, -2.72, 2.3, 0.62, { feet: 0.68, at: 0.92, tail: st.tail, root: -2.4 });
}

/** An open bay with the engine on show: a carbon well, the V8, and its two exhausts. */
function engineBay(B, m, x, y, z, k) {
  B.out.push(skin([dome(z - 0.9, 0.5, y - 0.1, 0.12), dome(z - 0.75, 0.62, y - 0.1, 0.2), dome(z + 0.7, 0.62, y - 0.08, 0.2), dome(z + 0.85, 0.5, y - 0.06, 0.12)], m.carbon, { creases: DOME, along: 1, around: 2 }));
  B.set(x, y, z, (o) => v8(o, m, x, y + 0.06, z, k)); sides((s) => B.burn([x + s * 0.6 * k, y + 0.68 * k, z - 0.9], [s * 0.1, 0.55, -1], 0.7));
}

/** Extras that tell boats of one class apart. `at`: where this hull has room for them. */
function gear(B, m, st, at) {
  const { out } = B, has = (n) => st.gear?.includes(n);
  if (has('lights')) lightBar(out, m, at.roof[0], at.roof[1], at.roof[2]);
  if (has('strips')) strip(out, m, at.edge, 0.02);
  if (has('mirrors') && at.mirror) mirrors(out, m, ...at.mirror);
  if (has('rails') && at.rail) rail(out, m, at.rail, [0, 1, 2, 3]);
  if (has('fenders')) sides((s) => { for (const z of [-2.3, -1.45, -0.6]) out.push(box(0.08, 0.3, 0.72, m.steel, s * (at.edge[1][0] + 0.02), at.edge[1][1] - 0.02, z, 0, z > 0 ? -s * 0.05 : 0, 0), box(0.1, 0.04, 0.64, m.accent, s * (at.edge[1][0] + 0.025), at.edge[1][1] - 0.02, z, 0, z > 0 ? -s * 0.05 : 0, 0)); });
  if (has('rack')) { out.push(tube([[-0.62, 1.16, -1.5], [-0.62, 1.82, -1.25], [0.62, 1.82, -1.25], [0.62, 1.16, -1.5]], 0.035, m.chrome, 18, 7)); sides((s) => out.push(tube([[s * 0.45, 1.82, -1.25], [s * 0.4, 1.1, -2.1]], 0.028, m.chrome, 2, 6))); }
  // Shark strakes low on the flank, fangs under the bow, dorsal fins on the bow deck, a pair of feelers.
  if (has('strakes')) sides((s) => { for (let i = 0; i < 3; i++) out.push(foil([{ x: s * (at.edge[1][0] - 0.12), y: 0.06 + i * 0.06, z: 1.5 - i * 0.34, chord: 1.5 }, { x: s * (at.edge[1][0] + 0.12), y: 0.08 + i * 0.065, z: 0.75 - i * 0.34, chord: 0.5 }], 0.03, m.accent)); });
  if (has('fangs')) { const [x, y, z] = at.bow; sides((s) => out.push(foil([{ x: s * x * 0.4, y: y - 0.2, z: z + 0.35, chord: 0.7 }, { x: s * x * 1.05, y: y - 0.5, z: z + 0.35, chord: 0.42 }, { x: s * x * 0.95, y: y - 0.86, z: z + 0.6, chord: 0.05 }], 0.16, m.chrome))); }
  if (has('canards')) { const [x, y, z] = at.bow; sides((s) => out.push(foil([{ x: s * x * 0.9, y, z: z - 0.2, chord: 0.62 }, { x: s * x * 0.95, y: y + 0.34, z: z - 0.56, chord: 0.26 }], 0.07, m.accent))); }
  if (has('feelers')) sides((s) => out.push(tube([[s * 0.2, 0.72, 2.2], [s * 0.42, 1.25, 2.7], [s * 0.62, 1.4, 3.4]], 0.022, m.chrome, 8, 5), prim(new THREE.SphereGeometry(0.07, 10, 8), m.neon, s * 0.62, 1.4, 3.4)));
  aerial(out, m, at.deck[0] * 0.55, at.roof[0] - 0.35, -1.45, 0.95);
}

function tugTop(B, m) {
  const { out } = B;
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

function catamaran(B, glass, m, st) {
  const { out } = B;
  // Sponson, port side, from its keel, chine, sheer, deck and tunnel wall.
  const sec = (z, kx, k, cx, cy, sx, sy, top, ix, iy, jx, jy) => { const t = clamp((sx - ix) / 0.7, 0.02, 1), nx = lerp(cx, sx, 0.6) + 0.06 * t, ny = lerp(cy, sy, 0.46); return { z, p: [[kx, k], [cx - 0.09 * t, cy - 0.04 * t], [cx, cy], [nx, ny], [nx - 0.05 * t, ny + 0.055 * t], [sx, sy], [sx - 0.08 * t, sy + 0.055 * t], [kx + 0.14 * t, top - 0.02 * t], [kx + 0.06 * t, top + 0.03 * t], [ix + 0.04 * t, iy + 0.03 * t], [ix, iy - 0.03 * t], [jx, jy]] }; };
  const S = [sec(-3.05, 1.03, -0.38, 1.36, -0.04, 1.43, 0.52, 0.6, 0.7, 0.58, 0.72, -0.02), sec(-0.8, 1.03, -0.43, 1.4, -0.05, 1.49, 0.57, 0.67, 0.68, 0.64, 0.7, -0.02), sec(1.3, 1.05, -0.34, 1.36, 0, 1.43, 0.57, 0.66, 0.76, 0.62, 0.78, 0.04),
    sec(2.6, 1.08, -0.06, 1.24, 0.17, 1.3, 0.55, 0.61, 0.88, 0.57, 0.9, 0.2), sec(3.45, 1.09, 0.26, 1.15, 0.35, 1.18, 0.52, 0.55, 1.0, 0.53, 1.02, 0.36), sec(3.95, 1.09, 0.47, 1.1, 0.48, 1.105, 0.515, 0.525, 1.075, 0.52, 1.08, 0.49)];
  const N = S[0].p.length, C = S[0].p.map((_, i) => i), o = { along: 5, around: 1, under: m.under };
  out.push(skin(S, m.paint, { ...o, creases: C }), skin(flip(S), m.paint, { ...o, creases: flipCreases(C, N) }));
  // Tunnel deck and nose, then the cockpit cowl on top of it.
  const D = (z, w, b, t) => half(z, [[0, b], [w, b + 0.03], [w, b + (t - b) * 0.55], [w * 0.72, t - 0.07], [w * 0.5, t], [0, t]]);
  out.push(skin([D(-2.85, 0.86, 0.24, 0.64), D(-1, 0.88, 0.26, 0.76), D(0.9, 0.84, 0.32, 0.77), D(1.9, 0.6, 0.38, 0.7), D(2.7, 0.3, 0.44, 0.62), D(3.3, 0.05, 0.5, 0.54)], m.paint, { along: 4, around: 2, under: m.under, creases: [0, 1, 2, 3, 4, 6, 7, 8, 9] }));
  const cowl = (z, w, b, h) => half(z, [[0, b], [w, b], [w * 0.95, b + h * 0.55], [w * 0.66, b + h * 0.93], [w * 0.5, b + h], [0, b + h * 1.03]]), CC = [1, 2, 3, 4, 6, 7, 8, 9];
  const boxy = st.canopy === 'cab';
  out.push(skin(boxy ? [cowl(0.4, 0.62, 0.6, 0.28), cowl(1.4, 0.44, 0.6, 0.25), cowl(2.3, 0.16, 0.6, 0.12), cowl(2.8, 0.03, 0.58, 0.04)] : [cowl(-2.6, 0.38, 0.56, 0.22), cowl(-1.7, 0.56, 0.6, 0.4), cowl(-0.6, 0.64, 0.64, 0.46), cowl(0.6, 0.56, 0.64, 0.36), cowl(1.6, 0.34, 0.6, 0.24), cowl(2.6, 0.06, 0.58, 0.07)], m.paint, { along: 4, around: 2, under: m.under, creases: CC }));
  const stacks = st.drive === 'stacks';
  if (boxy) { cab(out, m, -0.4, 0.7, 0.78, 2.7, 0.8); if (stacks) engineBay(B, m, 0, 0.66, -2.12, 0.92); else { out.push(skin([dome(-2.8, 0.6, 0.55, 0.24), dome(-2.3, 0.64, 0.58, 0.38), dome(-1.75, 0.6, 0.62, 0.36)], m.paint, { creases: DOME, along: 3, around: 3, under: m.under })); louvre(out, m, 0, 0.96, -2.3, 0.62, 0.62, 6); } }
  else {
    driver(out, m, 0.8, -0.3, 0.92); if (st.canopy === 'wedge') wedge(out, glass, m, 0.2, 0.98, 0.5, 2.2, 0.56); else bubble(out, glass, m, 0.12, 0.98, 0.45, 1.95, 0.58);
    if (stacks) engineBay(B, m, 0, 0.8, -1.75, 0.86); else headrest(out, m, -0.8, 0.95, 0.36, 0.5, 1.6);
  }
  sides((s) => {
    out.push(tube(S.map(({ z, p }) => [s * (p[5][0] + 0.008), p[5][1] + 0.01, z]), 0.024, m.chrome, 26, 5));
    out.push(tube(S.slice(0, 5).map(({ z, p }) => [s * lerp(p[0][0], p[1][0], 0.55), lerp(p[0][1], p[1][1], 0.55) - 0.012, z]), 0.026, m.under, 14, 4));
    // Big scoops on the sponson decks, slats behind them, non-slip where the crew steps, and a wing joining the bows.
    scoop(out, m, s * 1.08, 0.68, -0.95, 0.46, 0.3, 1.3); louvre(out, m, s * 1.08, 0.7, 0.95, 0.24, 0.55, 5); out.push(box(0.28, 0.014, 0.7, m.grip, s * 1.08, 0.645, -2.66));
    out.push(foil([{ x: s * 0.14, y: 0.55, z: 3.0, chord: 0.56 }, { x: s * 1.08, y: 0.49, z: 3.25, chord: 0.46 }], 0.12, m.accent), foil([{ x: s * 0.24, y: 0.63, z: 2.62, chord: 0.2 }, { x: s * 1.0, y: 0.6, z: 2.86, chord: 0.18 }], 0.12, m.carbon));
    out.push(lathe([[0, -0.1], [0.07, -0.08], [0.085, 0.02], [0.07, 0.04]], m.chrome, s * 1.1, 0.42, 3.42, 12), lathe([[0.07, 0.02], [0, 0.05]], m.beam, s * 1.1, 0.42, 3.42, 12));
    out.push(tube([[s * 1.3, 0.6, -2.7], [s * 1.3, 0.67, -2.62], [s * 1.3, 0.67, -2.5], [s * 1.3, 0.6, -2.42]], 0.02, m.chrome, 6, 5));
  });
  gear(B, m, st, { bow: [1.09, 0.56, 2.75], roof: boxy ? [1.62, -0.75, 1.0] : [1.6, -0.75, 0.6], mirror: boxy ? null : [0.76, 1.2, 0.64], edge: S.map(({ z, p }) => [p[4][0] + 0.012, p[4][1], z]), rail: [[1.24, 0.82, -0.2], [1.22, 0.84, 0.8], [1.16, 0.82, 1.8], [1.1, 0.76, 2.5]], deck: [0.7, 0.7, 0.2] });
  lamps(out, m, 1.06, 0.3, -3.065, 0.4);
  if (stacks) sides((s) => B.set(s * 0.98, 0.2, -3.2, (q) => sternDrive(q, m, s * 0.98, 0.2, -3.2, 0.92)));
  else if (st.drive === 'twin') sides((s) => { B.set(s * 0.98, 0.76, -3.38, (q) => outboard(q, m, s * 0.98, 0.76, -3.38, 0.94)); B.burn([s * 0.98, 0.76, -3.92]); });
  else { B.set(0, 0.86, -3.2, (q) => outboard(q, m, 0, 0.86, -3.2, 1.18)); B.burn([0, 0.86, -3.85]); }
  rearWing(out, m, boxy ? 1.9 : st.tail === 'duck' ? 1.5 : 1.72, -2.66, 2.5, 0.66, { feet: 0.58, at: 1.08, tail: st.tail, root: -2.3 });
}

function hydro(B, glass, m, st) {
  const { out } = B;
  const H = (z, w, k, cy, sy, t) => { const q = clamp(w / 0.5, 0.05, 1), y = lerp(cy, sy, 0.5); return half(z, [[0, k], [w * 0.8, cy], [w, y], [w * 0.95, y + 0.045 * q], [w * 0.97, sy], [w * 0.8, sy + 0.05 * q], [w * 0.5, t - 0.02 * q], [0, t]]); };
  const o = { along: 4, around: 3, under: m.under };
  out.push(skin([H(-3.2, 0.7, -0.02, 0.04, 0.4, 0.56), H(-1.2, 0.84, -0.04, 0.05, 0.48, 0.7), H(0.8, 0.76, 0.0, 0.08, 0.5, 0.72), H(2.3, 0.46, 0.12, 0.18, 0.46, 0.6), H(3.4, 0.2, 0.27, 0.3, 0.42, 0.48), H(4.05, 0.03, 0.385, 0.39, 0.415, 0.42)], m.paint, { ...o, creases: [0, 1, 2, 3, 4, 5, 9, 10, 11, 12, 13] }));
  // Shoulder deck flowing out to the sponsons.
  const W = (z, w, b, t) => half(z, [[0, b], [w, b], [w * 0.98, b + (t - b) * 0.6], [w * 0.74, t], [w * 0.6, t], [0, t + 0.05]]);
  out.push(skin([W(-1.45, 0.8, 0.3, 0.42), W(-0.7, 1.42, 0.28, 0.5), W(0.6, 1.52, 0.26, 0.56), W(1.6, 1.34, 0.26, 0.52), W(2.3, 0.7, 0.3, 0.45)], m.paint, { ...o, creases: [1, 2, 3, 7, 8, 9] }));
  const sec = (z, x, w, k, c, s, t) => ({ z, p: [[x, k], [x + w * 0.86, c - w * 0.08], [x + w, c], [x + w * 1.1, lerp(c, s, 0.48)], [x + w * 0.96, lerp(c, s, 0.48) + w * 0.16], [x + w * 0.94, s], [x + w * 0.6, s + (t - s) * 0.8], [x, t], [x - w * 0.8, s], [x - w * 0.8, c]] });
  const P = [sec(-0.95, 1.36, 0.28, -0.22, 0.0, 0.32, 0.4), sec(0.4, 1.38, 0.36, -0.32, -0.02, 0.42, 0.55), sec(1.7, 1.36, 0.31, -0.24, 0.04, 0.42, 0.55), sec(2.7, 1.3, 0.16, 0.06, 0.18, 0.4, 0.47), sec(3.4, 1.27, 0.015, 0.35, 0.36, 0.38, 0.385)], N = P[0].p.length, C = P[0].p.map((_, i) => i);
  out.push(skin(P, m.paint, { ...o, creases: C }), skin(flip(P), m.paint, { ...o, creases: flipCreases(C, N) }));
  const boxy = st.canopy === 'cab', stacks = st.drive === 'stacks';
  if (!boxy) out.push(skin([dome(-2.7, 0.4, 0.44, 0.24), dome(-1.6, 0.56, 0.54, 0.38), dome(-0.4, 0.6, 0.58, 0.42), dome(0.8, 0.5, 0.58, 0.32), dome(2.0, 0.26, 0.5, 0.22), dome(3.1, 0.04, 0.46, 0.05)], m.paint, { ...o, creases: DOME }));
  if (boxy) cab(out, m, 0.1, 0.62, 0.66, 2.6, 0.72); else { driver(out, m, 0.66, -0.02, 0.9); if (st.canopy === 'wedge') wedge(out, glass, m, 0.42, 0.84, 0.48, 2.3, 0.52); else bubble(out, glass, m, 0.35, 0.82, 0.45, 2.0, 0.58); }
  if (stacks) engineBay(B, m, 0, 0.72, -1.75, 0.95);
  else for (const x of st.drive === 'twin' ? [0.36, -0.36] : [0]) {
    const [y, r, l] = x ? [1.1, 0.29, 1.95] : [1.14, 0.42, 2.15];
    B.set(x, y, -1.95, (q) => { turbine(q, m, x, y, -1.95, r, l); for (const z of [-1.4, -2.3]) q.push(upright(x, 0.72, y - r * 0.9, z, 0.42, 0.36, 0.04, 0.2, m.carbon)); }); B.burn([x, y, -1.95 - l / 2 - 0.3]);
  }
  sides((s) => {
    // Twin tails, the deck's intakes and slats, sponson trim, rudders and skid fins.
    out.push(upright(s * 0.66, 0.4, 1.96, -2.1, 1.35, 0.62, 0.78, 0.085, m.hull, s * 0.34), upright(s * 0.665, 0.42, 1.0, -2.1, 1.37, 1.0, 0.3, 0.1, m.accent, s * 0.135), upright(s * 0.9, 1.3, 1.9, -2.96, 0.24, 0.2, 0.3, 0.12, m.accent, s * 0.1));
    out.push(tube(P.map(({ z, p }) => [s * (p[5][0] + 0.01), p[5][1], z]), 0.022, m.chrome, 20, 5)); scoop(out, m, s * 1.02, 0.5, 0.15, 0.42, 0.24, 0.95); louvre(out, m, s * 0.96, 0.555, 1.15, 0.3, 0.55, 5);
    out.push(box(0.26, 0.014, 0.8, m.grip, s * 1.02, 0.5, -0.8, 0.05), upright(s * 0.3, -0.5, 0.1, -2.9, 0.3, 0.4, -0.1, 0.14, m.steel), upright(s * 1.72, -0.34, 0.16, 0.7, 0.55, 0.95, -0.15, 0.05, m.steel), box(0.05, 0.14, 0.4, m.dark, s * 1.71, 0.14, 0.25));
    out.push(foil([{ x: s * 0.12, y: 0.42, z: 3.05, chord: 0.42 }, { x: s * 1.27, y: 0.38, z: 3.05, chord: 0.36 }], 0.12, m.carbon), box(0.5, 0.05, 0.03, m.beam, s * 1.02, 0.385, 2.16));
  });
  lamps(out, m, 0.42, 0.26, -3.215, 0.34);
  gear(B, m, st, { bow: [1.29, 0.42, 2.7], roof: boxy ? [1.42, -0.2, 0.9] : [1.45, -0.4, 0.6], mirror: [0.7, 1.05, 0.95], edge: P.map(({ z, p }) => [p[4][0] + 0.01, p[4][1], z]), rail: null, deck: [0.9, 0.5, 0.2] });
  rearWing(out, m, 1.94, -3.12, 2.5, 0.7, { feet: 1.7, at: 0.99, plates: 0.7 });
}

const HULLS = { mono, catamaran, hydro };
/** Where the transformation kit (boatKit.js) grows from, per hull. x, y: hull side; wing: the stock wing; deck, stack: x, y, z
 *  on deck; gill: x, y, first z, spacing, height; tail: y, z of the transom; drive: a paired jet; core: y, z, radius round the
 *  stock engine. */
const MOUNTS = {
  catamaran: { x: 1.42, y: 0.44, foil: 1.02, keel: -0.3, wing: [1.72, -2.66, 2.5], deck: [1.1, 0.68, 0.2], scoop: 0.62, stack: [1.12, 0.66, -1.35], gill: [1.47, 0.3, -0.5, 0.5, 0.46], tail: [0.02, -3.05], tab: 0.72, tabX: 1.08, drive: [1.06, 0.36, -2.95], core: [0.86, -3.1, 0.5], rail: [1.42, 0.6] },
  hydro: { x: 1.5, y: 0.4, foil: 1.34, keel: -0.2, wing: [1.94, -3.12, 2.5], deck: [1.02, 0.5, 0.15], scoop: 0.66, stack: [0.62, 0.6, -1.0], gill: [0.84, 0.36, -1.35, 0.42, 0.36], tail: [0.12, -3.2], tab: 0.6, tabX: 0.42, drive: [0.74, 0.42, -3.1], core: [1.14, -2.95, 0.52], rail: [1.38, 0.5] },
  mono: { x: 1.12, y: 0.56, foil: 0.86, keel: -0.3, wing: [1.78, -2.72, 2.3], deck: [0.84, 0.74, 0.4], scoop: 0.5, stack: [0.92, 0.72, -1.25], gill: [1.13, 0.42, -1.72, 0.34, 0.42], tail: [0.02, -3.1], tab: 0.74, tabX: 0.6, drive: [0.62, 0.3, -3.05], core: [0.94, -3.2, 0.5], rail: [1.08, 0.72] },
};
const DECK = { mono: 0.7, catamaran: 0.6, hydro: 0.45 };          // height of the side deck above the water, which freeboard stretches

/** How a boat's own proportions move a point of the stock hull: beam and length scale it, freeboard stretches the topsides and lifts what
 *  stands on them, and the bow leans. */
function fitting(st, type) {
  const D = DECK[type], F = st.F, lean = (z) => st.rake * smooth(1.8, 3.9, z);
  const at = ([x, y, z]) => [x * st.B, y <= 0 ? y : y < D ? y * F : y + D * (F - 1), (z + lean(z) * (y - 0.45)) * st.L];
  return { at, scale: new THREE.Vector3(st.B, 1, st.L),
    geo(g) {
      const p = g.attributes.position.array, n = g.attributes.normal.array;
      for (let i = 0; i < p.length; i += 3) {
        const y = p[i + 1], q = at([p[i], y, p[i + 2]]), ny = n[i + 1] / (y > 0 && y < D ? F : 1), nx = n[i] / st.B, nz = n[i + 2] / st.L, l = Math.hypot(nx, ny, nz) || 1;
        p[i] = q[0]; p[i + 1] = q[1]; p[i + 2] = q[2]; n[i] = nx / l; n[i + 1] = ny / l; n[i + 2] = nz / l;
      }
      return g;
    },
    /** The same move for a whole piece, by where its anchor goes. */
    rigid(g, a) { const q = at(a); return g.translate(q[0] - a[0], q[1] - a[1], q[2] - a[2]); } };
}

export const FAR = 0.4;                // fineness of the model used at a distance
const cache = new Map();
/** Body and glass geometry of a boat, each in a near and a `far` cut, plus its kit mounts and finishes. Built once per boat, then shared. */
export function boatShape(def) {
  const style = styleOf(def), key = [def.id, def.hull, def.colors.hull, def.colors.accent, def.boss ? 1 : 0, JSON.stringify(style)].join('|');
  if (cache.has(key)) return cache.get(key);
  const m = palette(def), type = Object.hasOwn(HULLS, def.hull) ? def.hull : 'mono', fit = fitting(style, type), burns = [];
  const make = () => {
    const out = [], glass = [], bolted = []; burns.length = 0;
    const B = { out, set(x, y, z, fn) { const o = []; fn(o); bolted.push(fit.rigid(merge(o), [x, y, z])); }, burn(p, d = [0, 0, -1], k = 1) { burns.push({ p: fit.at(p), d, k }); } };
    HULLS[type](B, glass, m, style); if (def.boss) bossTrim(out, m, type, def.boss.trim);
    return { body: merge([fit.geo(merge(out)), ...bolted]), glass: glass.length ? fit.geo(merge(glass)) : null };
  };
  const near = make(), far = atDetail(FAR, make); bakeShade([near.body, far.body], [near.body]);
  const mount = { ...MOUNTS[type], wing: [...MOUNTS[type].wing], exhaust: burns.slice() };
  if (style.canopy === 'cab') mount.wing[0] = type === 'catamaran' ? 1.9 : 1.95;
  if (style.cabin === 'house') Object.assign(mount, { x: 1.24, wing: [1.98, -0.9, 1.5] });
  const shape = { style, m, mount, fit, body: near.body, glass: near.glass, far };
  cache.set(key, shape); return shape;
}
export { styleOf, box, upright, sides, turbine };
