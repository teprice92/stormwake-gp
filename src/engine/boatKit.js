import * as THREE from 'three';
import { upright, sides, box } from './boatShapes.js';
import { bossJets } from './boatBoss.js';
import { bakeShade, foil, lathe, skin, oval, tube, prim, merge, finish, LAMP } from './boatGeo.js';
import { clamp, hashString, num } from './util.js';

// Transformations. A boat's sequence is a list of stages, and each stage deploys one named part. Every moving piece is
// rigid and rides on its own bone: it swings on a hinge, slides on rails or telescopes, and a boat's whole kit is still one
// skinned mesh, so one draw call. Pieces are modelled deployed. A pose says where they come from.

/** Content writes durations by feel. The whole sequence is fitted into this many seconds, keeping the proportions. */
const SHORTEST = 0.5, LONGEST = 1.1;
const fitTime = (sum) => clamp(0.28 + 0.36 * sum, SHORTEST, LONGEST);

/** For boats without a `transform`: generated ones, and content from before v0.8. */
const FALLBACK = {
  catamaran: [['foils', 0.45], ['intakes', 0.35], ['jets', 0.5]],
  hydro: [['vents', 0.25], ['foils', 0.4], ['nozzle', 0.5]],
  mono: [['tabs', 0.25], ['vents', 0.25], ['nozzle', 0.4]],
  heavy: [['vents', 0.5], ['tabs', 0.6], ['stacks', 0.8]],
};

/** Same part, different boat. Shipped boats get their own cut of a part; anything else takes the plain one. */
const CUT = {
  mayfly: { foils: 'legs', jets: 'tails' }, afterglow: { jets: 'rings' }, 'salt-shaker': { intakes: 'blower', stacks: 'fan' },
  sidewinder: { nozzle: 'strike' }, needle: { nozzle: 'spike' }, 'pocket-comet': { nozzle: 'comet' }, 'tug-life': { stacks: 'funnels', vents: 'cowls' }, ballast: { stacks: 'row' },
};

/** Parts made of barrels and pipes. They follow the hull's proportions as a whole, so that they stay round. */
const ROUND = new Set(['jets', 'nozzle', 'stacks']);

const X = 0, Y = 1, Z = 2;
/** A solid of revolution along any direction: `pts` are [radius, distance]. */
function can(pts, mat, at, dir = [0, 0, -1], seg = 18) {
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...dir).normalize());
  return lathe(pts, mat, 0, 0, 0, seg).applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), q, new THREE.Vector3(1, 1, 1)));
}
const along = (at, d, k) => { const l = Math.hypot(...d); return at.map((v, i) => v + (d[i] / l) * k); };

// Each part: (add, c, m, cut, jets). `add(pose, ...pieces)` with pose { at: hinge, turn, slide, squash, spin: [axis, rad/s], from, to }.
// `from`..`to` is the slice of the stage it moves in, so a row can open one by one. `jets` collects exhausts: { p, d, k }.
const PARTS = {
  // Blades that swing down and lift the hull. The mayfly stands on six thin legs instead.
  foils(add, c, m, cut) {
    if (cut === 'legs') {
      sides((s) => [1.9, 0.2, -1.6].forEach((z, i) => {
        const hip = [s * c.x * 0.86, c.y - 0.05, z], knee = [s * (c.x + 0.85), c.y + 0.42, z - 0.15 + 0.1 * i], foot = [s * (c.x + 1.35), c.keel - 0.5, z - 0.35];
        add({ at: hip, turn: [0, s * (1.2 - i * 0.2), s * 0.9], squash: [0.35, 0.6, 0.6], from: i * 0.18, to: 0.64 + i * 0.18 }, tube([hip, knee], 0.055, m.accent, 3, 6), tube([knee, foot], 0.04, m.chrome, 3, 6),
          prim(new THREE.SphereGeometry(0.11, 8, 6), m.glow, ...knee), skin([oval(foot[Z] - 0.75, 0.05, 0.03, foot[X], foot[Y]), oval(foot[Z] - 0.1, 0.34, 0.07, foot[X], foot[Y] - 0.04), oval(foot[Z] + 0.6, 0.06, 0.03, foot[X], foot[Y] + 0.1)], m.glow, { along: 2, around: 1 }));
      }));
      return;
    }
    const y = c.keel - 1.05;
    sides((s) => {
      const x0 = s * (c.foil - 0.3), x1 = s * (c.foil + 1.4), at = [s * c.foil, c.keel + 0.25, 0.9];
      add({ at, turn: [0, 0, -s * 1.5], squash: [0.6, 0.8, 0.8] }, upright(s * (c.foil + 0.16), y, c.keel + 0.3, 1.2, 0.42, 0.62, -0.15, 0.17, m.steel, -s * 0.2),
        foil([{ x: x0, y, z: 1.3, chord: 0.66 }, { x: (x0 + x1) / 2, y: y + 0.06, z: 1.08, chord: 0.52 }, { x: x1, y: y + 0.26, z: 0.7, chord: 0.24 }], 0.13, m.accent), foil([{ x: x0, y, z: 0.66, chord: 0.07 }, { x: x1, y: y + 0.26, z: 0.48, chord: 0.06 }], 0.9, m.glow));
      // The ram that pushes it down, bolted to the hull side where you can see it.
      const top = [s * (c.x + 0.02), c.y + 0.24, 0.5];
      add({ at: top, turn: [0, 0, -s * 0.9], squash: [0.5, 0.5, 0.5] }, tube([top, [s * (c.foil + 0.85), y + 0.2, 0.9]], 0.05, m.chrome, 2, 6), prim(new THREE.SphereGeometry(0.12, 8, 6), m.steel, ...top));
      add({ at: [s * c.foil * 0.8, c.keel + 0.25, -2.5], turn: [0, 0, -s * 1.2], squash: [0.6, 0.6, 0.6], from: 0.25 }, upright(s * c.foil * 0.8, c.keel - 1.03, c.keel + 0.25, -2.3, 0.34, 0.5, -0.12, 0.17, m.steel));
    });
    add({ at: [0, c.keel + 0.25, -2.5], slide: [0, 0.8, 0], squash: [0.5, 0.5, 0.5], from: 0.25 }, foil([{ x: -c.foil * 0.8 - 0.65, y: c.keel - 1.0, z: -2.42, chord: 0.36 }, { x: 0, y: c.keel - 1.04, z: -2.3, chord: 0.5 }, { x: c.foil * 0.8 + 0.65, y: c.keel - 1.0, z: -2.42, chord: 0.36 }], 0.13, m.steel));
  },

  // Deck scoops hinging up at the front. Salt Shaker lifts a supercharger out of each hull.
  intakes(add, c, m, cut) {
    const [dx, dy, dz] = c.deck;
    sides((s) => {
      const x = s * dx;
      if (cut === 'blower') {
        const y = dy + 0.34, z = dz - 0.2;
        add({ at: [x, dy, z], slide: [0, -0.75, 0], to: 0.7 }, box(0.52, 0.42, 1.15, m.chrome, x, y, z), ...[-0.4, -0.2, 0, 0.2, 0.4].map((q) => box(0.58, 0.46, 0.05, m.steel, x, y, z + q)), box(0.44, 0.12, 0.9, m.carbon, x, y + 0.27, z));
        add({ at: [x, y, z + 0.66], slide: [0, -0.75, 0], spin: [Z, 16], to: 0.7 }, can([[0.05, -0.1], [0.24, -0.1], [0.24, 0], [0.2, 0.02], [0, 0.02]], m.accent, [x, y, z + 0.66], [0, 0, 1], 12), box(0.06, 0.4, 0.03, m.pit, x, y, z + 0.69));
        for (const [i, q] of [-0.27, 0, 0.27].entries()) add({ at: [x, y + 0.4, z + q], turn: [-1.1, 0, 0], slide: [0, -0.8, 0], squash: [0.6, 0.6, 0.6], from: 0.3 + i * 0.12, to: 0.76 + i * 0.12 }, box(0.52, 0.32, 0.2, m.accent, x, y + 0.52, z + q, -0.35), box(0.44, 0.22, 0.02, m.pit, x, y + 0.56, z + q + 0.1, -0.35));
        return;
      }
      const w = c.scoop, h = w * 0.86, S = (z, k, up) => oval(z, w * k, h * k, x, dy + up * h, 0.7);
      add({ at: [x, dy, dz - 0.75], turn: [0.55, 0, 0], slide: [0, -0.35, 0], squash: [0.9, 0.25, 0.9] }, skin([S(dz - 0.85, 0.2, 0.05), S(dz - 0.4, 0.72, 0.32), S(dz + 0.25, 1, 0.55), S(dz + 0.55, 1.1, 0.62)], m.accent, { along: 3, around: 2, caps: 1 }),
        skin([S(dz + 0.3, 0.9, 0.58), S(dz + 0.56, 1.02, 0.62)], m.pit, { along: 1, around: 2 }), ...[-0.25, 0, 0.25].map((q) => box(w * 0.86, 0.035, 0.05, m.glow, x, dy + (0.62 + q) * h, dz + 0.5)));
    });
  },

  // A pair of drives running out of the stern on rails.
  jets(add, c, m, cut, jets) {
    const slim = cut === 'tails', rings = cut === 'rings', [x, y, z] = slim ? [0.64, c.tail[0] + 0.42, -3.1] : rings ? [0.44, 0.98, -3.0] : c.drive, r = slim ? 0.15 : rings ? 0.27 : 0.33, long = slim ? 1.75 : 1.15;
    sides((s) => {
      const d = slim ? [s * 0.32, 0.2, -1] : [0, 0, -1], at = [s * x, y, z], end = along(at, d, long), back = d.map((v) => -v * (long + 0.2) / Math.hypot(...d));
      add({ at, slide: back, to: rings ? 0.55 : 1 }, can([[r * 0.9, 0], [r * 1.04, 0.1], [r * 1.04, long * 0.55], [r * 0.94, long * 0.62]], m.hull, at, d), can([[r * 1.06, long * 0.3], [r * 1.12, long * 0.32], [r * 1.12, long * 0.48], [r * 1.06, long * 0.5]], m.accent, at, d),
        ...(slim ? [] : [box(0.12, 0.1, long * 1.1, m.steel, s * x, y - r * 1.05, z - long * 0.3), box(0.05, 0.05, long * 1.1, m.glow, s * x, y - r * 1.18, z - long * 0.3)]));
      if (rings) for (let i = 0; i < 3; i++) add({ at, slide: [0, 0, 0.5 + 0.34 * i], squash: [0.7, 0.7, 1], from: 0.3 + 0.16 * i, to: 0.68 + 0.16 * i }, can([[r * (1.5 - i * 0.2), long * 0.66 + i * 0.3], [r * (1.62 - i * 0.2), long * 0.68 + i * 0.3], [r * (1.62 - i * 0.2), long * 0.68 + i * 0.3 + 0.12], [r * (1.5 - i * 0.2), long * 0.7 + i * 0.3 + 0.12]], i === 1 ? m.chrome : m.glow, at, d, 22));
      else add({ at: end, slide: back, squash: [0.6, 0.6, 0.6], from: 0.15 }, can([[r * 0.96, -long * 0.4], [r * 0.8, -0.12], [r * 1.12, 0.22], [r * 1.18, 0.24]], m.chrome, end, d, 20), can([[r * 1.12, 0.22], [r * 0.8, -0.1], [r * 0.58, -0.22]], m.burnt, end, d, 18), can([[r * 0.6, -0.2], [0, -0.24]], m.glow, end, d, 14), can([[r * 0.34, -0.24], [r * 0.24, 0.0], [0, 0.12]], m.steel, end, d, 12), can([[r * 1.14, 0.2], [r * 1.24, 0.22], [r * 1.24, 0.28], [r * 1.14, 0.28]], m.glow, end, d));
      jets.push({ p: along(end, d, rings ? 0.05 : 0.12), d, k: slim ? 0.72 : 1 });
    });
  },

  // Trim plates folding down off the transom, each on two rams.
  tabs(add, c, m) {
    const [y, z] = c.tail, w = c.tab;
    sides((s) => {
      const x = s * c.tabX, at = [x, y, z], plate = (dz, k) => oval(z - dz, w * k, 0.07, x, y - 0.24 * dz, 0.4);
      add({ at, turn: [1.75, 0, 0], squash: [1, 1, 0.75], to: 0.85 }, skin([plate(1.15, 1.12), plate(0.6, 1.05), plate(0, 0.9)], m.accent, { along: 1, around: 1 }), box(w * 1.1, 0.075, 0.09, m.glow, x, y - 0.24 * 1.17, z - 1.18), ...[-0.3, 0, 0.3].map((q) => box(0.05, 0.12, 0.85, m.steel, x + q * w, y - 0.07, z - 0.52, -0.24)),
        ...[-1, 1].map((q) => upright(x + q * w * 0.53, y - 0.42, y + 0.1, z - 0.42, 0.75, 0.5, 0.1, 0.06, m.hull)));
      for (const q of [-0.26, 0.26]) add({ at: [x + q * w, y + 0.52, z + 0.02], turn: [1.1, 0, 0], squash: [1, 1, 0.45] }, tube([[x + q * w, y + 0.52, z + 0.02], [x + q * w, y - 0.08, z - 0.66]], 0.045, m.chrome, 2, 6), tube([[x + q * w, y + 0.52, z + 0.02], [x + q * w, y + 0.24, z - 0.3]], 0.075, m.steel, 2, 8));
    });
  },

  // One big exhaust running out over the stock engine and closing round it.
  nozzle(add, c, m, cut, jets) {
    const [y, z, r0] = c.core, r = r0 * (cut === 'comet' ? 1.2 : cut === 'spike' ? 0.88 : 1), long = cut === 'spike' ? 1.5 : 1.2, d = [0, 0, -1], at = [0, y, z];
    const strike = cut === 'strike', first = strike ? { at: [0, y, z + 0.5], turn: [0, 1.9, 0], slide: [0.9, 0, 0.3], squash: [0.7, 0.7, 0.7], to: 0.75 } : { at, slide: [0, 0, long + 0.4], squash: [0.85, 0.85, 1], to: 0.6 };
    const bands = strike ? [0.12, 0.34, 0.56, 0.78] : [0.3];
    add(first, can([[r * 0.95, -0.35], [r * 1.05, -0.2], [r * 1.05, long * 0.5], [r * 0.98, long * 0.56]], m.hull, at, d, 24), can([[r * 0.98, -0.33], [r * 0.9, 0.2], [r * 0.7, long * 0.4]], m.pit, at, d, 18), ...bands.map((q) => can([[r * 1.05, long * (q - 0.09) - 0.2], [r * 1.12, long * (q - 0.07) - 0.2], [r * 1.12, long * (q + 0.05) - 0.2], [r * 1.05, long * (q + 0.07) - 0.2]], m.accent, at, d, 24)));
    if (strike) for (const a of [0.9, 2.24, 4.04, 5.38]) add(first, prim(new THREE.ConeGeometry(0.11, 0.42, 5), m.glow, Math.sin(a) * r * 1.2, y + Math.cos(a) * r * 1.2, z - long * 0.25, -Math.PI / 2 - 0.35, 0, 0));
    // Petals: eight plates that snap open round the mouth.
    const n = cut === 'comet' ? 5 : 8, mouth = z - long * 0.56, len = cut === 'comet' ? 0.95 : 0.6;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, ux = Math.sin(a), uy = Math.cos(a), hinge = [ux * r, y + uy * r, mouth], wide = (Math.PI * 2 * r) / n, flare = cut === 'comet' ? 0.62 : 0.2;
      const p = foil(cut === 'comet' ? [{ x: -wide * 0.5, y: 0, z: 0, chord: len * 0.35 }, { x: 0, y: 0.03, z: 0, chord: len * 1.5 }, { x: wide * 0.5, y: 0, z: 0, chord: len * 0.35 }] : [{ x: -wide * 0.52, y: 0, z: 0, chord: len }, { x: 0, y: 0.02, z: 0, chord: len * 1.12 }, { x: wide * 0.52, y: 0, z: 0, chord: len }], 0.09, i % 2 && cut !== 'comet' ? m.steel : m.accent), edge = cut === 'comet' ? box(0.09, 0.06, len * 1.1, m.glow, 0, 0.09, -len * 0.75) : box(wide * 0.9, 0.05, 0.07, m.glow, 0, 0.02, -len * 1.02);
      const seat = new THREE.Matrix4().makeRotationZ(-a).setPosition(...hinge).multiply(new THREE.Matrix4().makeRotationX(flare));
      const lag = strike ? 0.6 : 0.45;
      add({ at: hinge, turn: [-uy * 1.5, 0, 0].map((v, k) => (k === 1 ? ux * 1.5 : v)), slide: strike ? [0.6, 0, 0.8] : [0, 0, long * 0.5], squash: [0.4, 0.4, 0.4], from: lag + (i / n) * 0.2, to: lag + 0.2 + (i / n) * 0.2 }, p.applyMatrix4(seat), edge.applyMatrix4(seat));
    }
    if (cut === 'spike') add({ at, slide: [0, 0, 1.8], from: 0.4 }, can([[r * 0.45, long * 0.2], [r * 0.5, long * 0.5], [r * 0.2, long * 0.95], [0, long * 1.35]], m.chrome, at, d, 14), can([[r * 0.52, long * 0.44], [r * 0.52, long * 0.52]], m.glow, at, d, 14));
    else add({ at, slide: [0, 0, 1.2], from: 0.4 }, can([[r * 0.9, long * 0.5], [r * 0.6, long * 0.22]], m.burnt, at, d, 20), can([[r * 0.64, long * 0.25], [0, long * 0.2]], m.glow, at, d, 16), can([[r * 0.4, long * 0.2], [r * 0.3, long * 0.42], [0, long * 0.56]], m.steel, at, d, 14), can([[r * 0.8, long * 0.4], [r * 0.84, long * 0.42], [r * 0.8, long * 0.44]], m.glow, at, d, 22));
    jets.push({ p: [0, y, mouth - 0.1], d, k: cut === 'comet' ? 1.9 : cut === 'spike' ? 1.25 : 1.5 });
  },

  // Gills along the flanks, opening front to back. The tug swings up ship's ventilators.
  vents(add, c, m, cut) {
    if (cut === 'cowls') {
      sides((s) => {
        const x = s * 0.82, y = 0.76, z = -2.55, neck = [[x, y, z], [x, y + 0.62, z], [x, y + 0.92, z + 0.1], [x, y + 1.0, z + 0.36]];
        add({ at: [x, y, z], slide: [0, -1.1, 0], turn: [0, s * 2.6, 0], squash: [0.9, 0.5, 0.9] }, tube(neck, 0.17, m.white, 12, 10), can([[0.17, 0], [0.34, 0.2], [0.37, 0.24], [0.33, 0.24]], m.accent, [x, y + 0.99, z + 0.3], [0, 0.12, 1]), can([[0.33, 0.22], [0.14, 0.05], [0, 0.04]], m.glow, [x, y + 0.99, z + 0.3], [0, 0.12, 1]), can([[0.24, 0], [0.24, 0.08], [0.18, 0.1]], m.steel, [x, y, z], [0, 1, 0]));
      });
      return;
    }
    const [x, y, z0, gap, h] = c.gill;
    sides((s) => { for (let i = 0; i < 4; i++) {
      const z = z0 - i * gap, at = [s * x, y, z], lean = s * 0.62;
      const slat = box(0.05, h * (1 - i * 0.08), gap * 1.25, m.accent, 0, 0, -gap * 0.62), lip = box(0.07, h * (1 - i * 0.08), 0.06, m.glow, 0, 0, -gap * 1.24), seat = new THREE.Matrix4().makeRotationY(lean).setPosition(...at);
      add({ at, turn: [0, -lean, 0], squash: [0.3, 1, 1], from: i * 0.18, to: 0.46 + i * 0.18 }, slat.applyMatrix4(seat), lip.applyMatrix4(seat));
      add({ at, slide: [-s * 0.15, 0, 0], from: i * 0.18, to: 0.46 + i * 0.18 }, box(0.04, h * 0.8, gap * 0.8, m.glow, s * (x + 0.005), y, z - gap * 0.5));
    } });
  },

  // Swept side panels: the one jet-fighter move left, for the straight-line hydro.
  wings(add, c, m) {
    sides((s) => {
      const tip = 1.7, up = 0.3, tx = c.x + tip * Math.cos(up), ty = c.y + tip * Math.sin(up), pose = { at: [s * c.x, c.y, -0.8], turn: [0, s * 0.9, -s * 1.7], squash: [0.35, 0.6, 0.6], to: 0.8 };
      const st = (k, z, chord) => ({ x: s * (c.x - 0.15 + (tx - c.x + 0.15) * k), y: c.y + (ty - c.y) * k, z, chord });
      add(pose, foil([st(0, 1.0, 2.7), st(0.35, 0.1, 1.95), st(1, -1.4, 0.95)], 0.055, m.accent), foil([st(0.02, 1.07, 0.13), st(0.35, 0.18, 0.12), st(1, -1.33, 0.1)], 0.5, m.glow), foil([st(0.1, -1.62, 0.1), st(1, -2.32, 0.08)], 0.45, m.glow));
      add({ at: [s * tx, ty, -1.6], turn: [0, 0, s * 1.5], slide: [-s * 1.5, 0.2, 0.6], squash: [0.4, 0.4, 0.4], from: 0.45 }, upright(s * tx, ty - 0.22, ty + 0.78, -1.35, 1.05, 0.6, 0.42, 0.075, m.hull, s * 0.1), upright(s * tx, ty - 0.2, ty + 0.76, -2.4, 0.09, 0.07, 0, 0.5, m.glow, s * 0.1));
    });
    const [wy, wz, span] = c.wing, w = span * 0.62, q = (x, d = 0, chord = 0.68) => ({ x, y: wy + 0.84 + 0.05 * (x / w) ** 2, z: wz + 0.24 + d - 0.12 * Math.abs(x / w), chord });
    add({ at: [0, wy, wz], slide: [0, -0.8, 0], squash: [0.72, 0.3, 0.8], from: 0.4 }, foil([q(-w), q(0), q(w)], 0.1, m.accent), foil([q(-w, -0.66, 0.09), q(0, -0.66, 0.09), q(w, -0.66, 0.09)], 0.6, m.glow), upright(span * 0.27, wy, wy + 0.84, wz + 0.22, 0.44, 0.32, 0.14, 0.12, m.steel), upright(-span * 0.27, wy, wy + 0.84, wz + 0.22, 0.44, 0.32, 0.14, 0.12, m.steel));
  },

  // Vertical exhausts, telescoping in two sections. Fire comes out of the top.
  stacks(add, c, m, cut, jets) {
    const [dx, dy, dz] = c.stack;
    const pipe = (x, z, r, tall, d, from, to, crown = 0) => {
      const at = [x, dy, z], mid = along(at, d, tall * 0.5), top = along(at, d, tall), low = d.map((v) => (-v * tall * 0.95) / Math.hypot(...d));
      add({ at, slide: low.map((v) => v * 0.55), from, to: from + (to - from) * 0.6 }, can([[r * 1.5, 0], [r * 1.5, 0.07], [r * 1.16, 0.1], [r * 1.16, tall * 0.55], [r * 1.24, tall * 0.55], [r * 1.24, tall * 0.61], [r, tall * 0.62]], crown ? m.hull : m.steel, at, d, 14));
      add({ at: mid, slide: low, from, to }, can([[r, -tall * 0.3], [r, tall * 0.4], [r * 1.12, tall * 0.42], [r * 1.12, tall * 0.5], [r * 0.9, tall * 0.5], [r * 0.85, tall * 0.4]], crown ? m.accent : m.chrome, mid, d, 14), can([[r * 0.88, tall * 0.44], [0, tall * 0.42]], m.glow, mid, d, 12));
      if (crown) add({ at: mid, slide: low, from, to }, ...[0, 1, 2, 3, 4, 5].map((i) => { const a = i * 1.047; return box(r * 0.5, 0.2, 0.05, m.chrome, top[X] + Math.sin(a) * r * 1.16, top[Y] + 0.06, top[Z] + Math.cos(a) * r * 1.16, 0, a, 0); }), can([[r * 1.02, tall * 0.18], [r * 1.05, tall * 0.19], [r * 1.05, tall * 0.29], [r * 1.02, tall * 0.3]], m.glow, mid, d, 14));
      // Rain cap: flips open last, and rattles.
      const lid = along(top, d, 0.02), rear = [lid[X], lid[Y], lid[Z] - r];
      if (!crown) add({ at: rear, slide: low, turn: [-1.35, 0, 0], from, to: Math.min(1, to + 0.1), rattle: 1 }, box(r * 2, 0.03, r * 2, m.accent, lid[X], lid[Y] + r * 0.98, lid[Z] - r * 1.25, -1.35));
      return { p: top, d };
    };
    if (cut === 'funnels') sides((s) => { const o = pipe(s * 0.5, -1.72, 0.2, 2.15, [s * 0.12, 1, -0.2], s > 0 ? 0 : 0.2, s > 0 ? 0.8 : 1, 1); jets.push({ p: o.p, d: [s * 0.1, 1, -0.75], k: 0.62, smoke: 1 }); });
    else if (cut === 'fan') sides((s) => { for (let i = 0; i < 4; i++) { const o = pipe(s * dx, dz + 0.35 - i * 0.36, 0.1, 1.25 + i * 0.12, [s * (0.75 - i * 0.07), 1, -0.35 - i * 0.14], i * 0.14, 0.58 + i * 0.14); if (i % 2) jets.push({ p: o.p, d: [s * 0.45, 0.8, -1], k: 0.42, smoke: i > 2 }); } });
    else { const n = cut === 'row' ? 3 : 1; sides((s) => { for (let i = 0; i < n; i++) { const o = pipe(s * (dx + i * 0.02), dz - i * 0.42, n > 1 ? 0.13 : 0.17, 1.55 - i * 0.17, [s * 0.14, 1, -0.22], i * 0.2, 0.6 + i * 0.2); jets.push({ p: o.p, d: [s * 0.1, 0.7, -1], k: 0.46, smoke: i === 0 }); } }); }
  },

  // Neon tubes rising on legs along both hulls.
  rails(add, c, m) {
    const [x, y] = c.rail;
    sides((s) => [[2.3, 0.75], [0.7, -0.95], [-1.0, -2.75]].forEach(([a, b], i) => {
      const lift = 0.44 + i * 0.13, X0 = s * x, X1 = s * (x + 0.17), q = (z) => [X1, y + lift, z], from = i * 0.2, to = 0.6 + i * 0.2;
      add({ at: [X0, y, (a + b) / 2], slide: [-s * 0.1, -lift - 0.12, 0], from, to }, tube([q(a), q((a + b) / 2), q(b)], 0.075, m.glow, 6, 8), tube([[X1, y + lift - 0.13, a], [X1, y + lift - 0.13, b]], 0.03, m.chrome, 2, 5), ...[a - 0.15, b + 0.15].map((z) => upright(X0, y - 0.05, y + lift, z, 0.28, 0.16, 0.05, 0.16, m.hull, X1 - X0)));
    }));
  },

  // Steering blades: they snap out of the chines and curve down like fangs.
  fins(add, c, m) {
    sides((s) => [1.75, 0.25, -1.55].forEach((z, i) => {
      const x = s * c.x * (i ? 1 : 0.82), y = c.y - 0.12, k = 1 - i * 0.12, at = [x, y, z], p = [[0, 0, 0, 0.8], [0.5, 0.06, -0.12, 0.66], [0.86, -0.34, -0.32, 0.42], [0.98, -1.05, -0.62, 0.06]];
      add({ at, turn: [0, s * 1.35, s * 0.5], squash: [0.4, 0.7, 0.8], from: i * 0.17, to: 0.6 + i * 0.2 }, foil(p.slice(0, 3).map(([a, b, q, chord]) => ({ x: x + s * a * k, y: y + b * k, z: z + q + chord / 2, chord })), 0.14, m.accent), foil(p.slice(2).map(([a, b, q, chord]) => ({ x: x + s * a * k, y: y + b * k, z: z + q + chord / 2, chord })), 0.14, m.chrome),
        tube([p[0], p[1], p[2]].map(([a, b, q]) => [x + s * a * k, y + b * k + 0.03, z + q + 0.36]), 0.035, m.glow, 8, 5));
    }));
  },

  // Paddle wheels dropping into the water on swing arms. They turn with the boat's speed.
  paddles(add, c, m) {
    const x = c.x + 0.62, y = 0.42, z = -0.62, r = 0.98;
    sides((s) => {
      const pose = { at: [s * c.x, 1.25, z], turn: [0, 0, s * 1.15], slide: [-s * 0.55, -0.2, 0], squash: [0.55, 0.75, 0.75] }, hub = [s * x, y, z], bits = [], light = [];
      for (const q of [-0.3, 0.3]) bits.push(prim(new THREE.TorusGeometry(r * 0.8, 0.05, 6, 24), m.accent, hub[X] + q, y, z, 0, Math.PI / 2));
      for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2, u = Math.cos(a), v = Math.sin(a); bits.push(box(0.7, 0.07, 0.42, i % 2 ? m.white : m.accent, hub[X], y + u * r * 0.82, z + v * r * 0.82, a + Math.PI / 2)); if (i % 2) bits.push(tube([hub, [hub[X], y + u * r * 0.8, z + v * r * 0.8]], 0.04, m.steel, 1, 5)); else light.push(box(0.12, 0.06, 0.06, m.glow, hub[X] + s * 0.32, y + u * r * 0.8, z + v * r * 0.8, a)); }
      add({ ...pose, spin: [X, 1], pin: hub, roll: r }, ...bits, ...light, can([[0.13, -0.42], [0.16, -0.38], [0.16, 0.38], [0.13, 0.42]], m.steel, hub, [1, 0, 0], 12));
      // Half a paddle box over the top, with the arm that carries it.
      const arch = Array.from({ length: 9 }, (_, i) => { const a = -1.25 + (i / 8) * 2.5; return [hub[X], y + Math.cos(a) * r * 1.16, z + Math.sin(a) * r * 1.16]; });
      add(pose, ...[-0.4, 0.4].map((q) => tube(arch.map(([a, b, d]) => [a + q, b, d]), 0.055, m.chrome, 20, 6)), ...arch.slice(1).map((p, i) => { const o = arch[i], mid = p.map((v, k) => (v + o[k]) / 2); return box(0.82, 0.045, Math.hypot(p[1] - o[1], p[2] - o[2]) * 1.04, i % 2 ? m.hull : m.white, ...mid, -Math.atan2(p[1] - o[1], p[2] - o[2])); }), tube([[s * (c.x - 0.1), 1.2, z], hub], 0.075, m.steel, 2, 8));
    });
  },
};
export const PART_NAMES = Object.keys(PARTS);

/** A boat's stages, checked: [{ part, from, to }] as fractions of `seconds`. Unknown and repeated parts are dropped. */
export function sequence(def, cabin) {
  const heavy = cabin === 'house' || num(def.stats?.weight, 0.5) > 0.8, own = Array.isArray(def.transform?.stages) ? def.transform.stages : [], seen = new Set();
  let list = own.filter((s) => PARTS[s?.part] && !seen.has(s.part) && seen.add(s.part)).map((s) => [s.part, clamp(num(s.duration, 0.4), 0.1, 3)]);
  if (!list.length) list = FALLBACK[heavy ? 'heavy' : def.hull] || FALLBACK.mono;
  const sum = list.reduce((n, [, d]) => n + d, 0); let at = 0;
  return { seconds: fitTime(sum), stages: list.map(([part, d]) => { const from = at / sum; at += d; return { part, from, to: at / sum }; }) };
}

/** Everything a boat unfolds: skinned geometry, bones, exhausts and timing. */
export function buildKit(def, { mount: c, m: base, fit, style, body }) {
  const m = { ...base, glow: finish('#000000', 0, 1, 0, LAMP) }, { seconds, stages } = sequence(def, style.cabin);
  const bones = [], geos = [], jets = [], cuts = CUT[def.id] || {}, v3 = (a) => new THREE.Vector3(...a), { scale } = fit, put = (a) => v3(fit.at(a));
  let fire = -1;
  stages.forEach(({ part }, stage) => {
    const had = jets.length;
    PARTS[part]((pose, ...pieces) => {
      const g = ROUND.has(part) ? fit.rigid(merge(pieces), pose.at) : fit.geo(merge(pieces)), n = g.attributes.position.count, id = new Uint8Array(n * 4), w = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) { id[i * 4] = bones.length; w[i * 4] = 1; }
      g.setAttribute('skinIndex', new THREE.BufferAttribute(id, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4)); geos.push(g);
      bones.push({ stage, at: put(pose.at), turn: pose.turn || [0, 0, 0], slide: v3(pose.slide || [0, 0, 0]).multiply(scale), squash: pose.squash || [1, 1, 1], spin: pose.spin || null, pin: pose.pin ? put(pose.pin) : null, roll: pose.roll || 0, rattle: pose.rattle || 0, from: pose.from || 0, to: pose.to ?? 1 });
    }, c, m, cuts[part], jets);
    if (jets.length > had) fire = stage;
  });
  // The stock engines burn too: alone if the kit brings no exhaust of its own, softly if all of that points up.
  const up = jets.length && jets.every((j) => j.d[1] > 0.3);
  if (!jets.length || up) for (const j of c.exhaust) jets.push({ ...j, k: j.k * (up ? 0.8 : 1.5), set: true });
  if (def.boss) jets.push(...bossJets(def));
  const has = (p) => stages.some((s) => s.part === p), seed = hashString(def.id);
  const geo = merge(geos); bakeShade([geo], [geo, body]);
  return { geo, bones, seconds, stages, fire, seed,
    jets: jets.map((j) => ({ ...j, p: j.set ? j.p : fit.at(j.p) })),
    // How it rides once deployed: metres up at rest and at speed, and how far the bow comes up.
    ride: has('foils') ? [0.2, 0.52] : has('tabs') ? [0.06, 0.3] : [0.04, 0.16], trim: has('foils') ? 0 : has('paddles') ? 0.05 : 0.03,
    tips: has('foils') ? (c.foil + 1.2) * style.B : has('paddles') ? (c.x + 0.62) * style.B : 0, wet: has('paddles') ? -0.6 : 0.6 };
}

const T = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(), O = new THREE.Vector3(), N = new THREE.Matrix4();
/** Eases out with a small overshoot: heavy parts arrive with a bump. */
const settle = (x) => { x = clamp(x, 0, 1) - 1; return 1 + 2.1 * x * x * x + 1.1 * x * x; };
/** Pose one bone at stage progress `p`, 0 stowed to 1 out. */
export function pose(b, p, spun, time, out) {
  const raw = clamp((p - b.from) / (b.to - b.from), 0, 1);
  if (raw <= 0) return out.makeScale(0, 0, 0);
  const k = settle(raw), r = 1 - k, pop = Math.min(1, raw * 7), rattle = b.rattle ? 0.12 * Math.sin(time * 47 + b.at.z * 9) * spun.fire : 0;
  T.copy(b.at).addScaledVector(b.slide, r);
  Q.setFromEuler(E.set(b.turn[0] * r + rattle, b.turn[1] * r, b.turn[2] * r));
  S.set(...b.squash.map((q) => Math.max(1e-3, (1 + (q - 1) * Math.min(1, Math.max(0, r))) * pop)));
  out.compose(T, Q, S).multiply(N.makeTranslation(-b.at.x, -b.at.y, -b.at.z));
  if (b.spin) {
    const [axis, rate] = b.spin, a = b.roll ? spun.road / b.roll : spun.turn * rate, c = b.pin || b.at;
    E.set(axis === X ? a : 0, axis === Y ? a : 0, axis === Z ? a : 0); O.set(1, 1, 1);
    out.multiply(N.compose(c, Q.setFromEuler(E), O)).multiply(N.makeTranslation(-c.x, -c.y, -c.z));
  }
  return out;
}
