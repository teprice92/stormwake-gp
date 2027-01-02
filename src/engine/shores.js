// What a course runs through at sea level: a coast of its own with coves left open, what stands on that coast, and the gateways of its
// hidden paths. terrain.js builds the ground from `Shore`; the rest is drawn in instances through World._scatter, so on a sprint only
// what is near costs anything. Colours of the ground still come from the biome, the content's scenery and a sprint's legs.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { paint } from './stages.js';
import { MIST, SPARK_GOLD, SPRAY } from './particles.js';
import { clamp, hashString, lerp, rng, smooth } from './util.js';

/** How a coast is cut. `base`: height of its top in metres, `amp` and `pow`: hills on it. `cliff`: metres from the waterline to the full
 *  height. `bay`: how far it falls back from the course in places. `cover`: how much of the course has one. `flat`: built, not grown. */
const COAST = {
  beach: { base: 1.1, amp: 4.6, pow: 2, cliff: 5, bay: 9, cover: 0.76 },
  jungle: { base: 1.6, amp: 8.5, pow: 1.4, cliff: 3.4, bay: 7, cover: 0.8 },
  ice: { base: 2.6, amp: 9, pow: 1.3, cliff: 0.8, bay: 8, cover: 0.78 },
  quay: { base: 1.9, amp: 0, pow: 1, cliff: 0.35, bay: 12, cover: 0.84, flat: true },
  reef: { base: 1.2, amp: 12, pow: 1.5, cliff: 2, bay: 10, cover: 0.68 },
  mesa: { base: 2.4, amp: 11, pow: 1, cliff: 1.4, bay: 8, cover: 0.82 },
  lava: { base: 1.8, amp: 7.5, pow: 1.2, cliff: 1.6, bay: 8, cover: 0.78 },
};
/** Each course: its coast, what stands on it ([piece, metres between, chance, scale from, to]), and the gateway of its
 *  hidden path. `wild`: share of the biome's own trees that grow on its banks, 1 unless given. `grove`: the same for palms on the islands behind, nearest first. */
export const THEMES = {
  'mango-bay': { coast: 'beach', gate: 'falls', kit: [['hut', 74, 0.7, 1.47, 1.86], ['parasol', 27, 0.62, 1.57, 2.19], ['dinghy', 58, 0.6, 1.35, 1.72], ['stack', 88, 0.6, 2.6, 5]] },
  'blue-rift': { coast: 'ice', gate: 'ice', kit: [['serac', 24, 0.72, 1.2, 2.85], ['mast', 190, 0.8, 1.35, 1.62], ['hump', 41, 0.6, 2, 4.4]] },
  'ion-quay': { coast: 'quay', gate: 'dock', kit: [['boxes', 31, 0.74, 1.03, 1.15], ['crane', 210, 0.85, 0.89, 1.1], ['pylon', 26, 0.92, 1.45, 1.45], ['shed', 96, 0.7, 1.03, 1.26]] },
  'squall-line': { coast: 'reef', gate: 'wreck', kit: [['stack', 34, 0.66, 2.6, 6.5], ['tetra', 21, 0.6, 1.5, 2.55], ['snag', 47, 0.5, 1.6, 2.4], ['hulk', 420, 1, 1.15, 1.32]] },
  'copper-cut': { coast: 'mesa', gate: 'mine', wild: 0.3, kit: [['hoodoo', 32, 0.66, 1.36, 3.06], ['cactus', 23, 0.6, 1.36, 2.38], ['rig', 230, 0.9, 1.45, 1.74]] },
  'tokyo-daybreak': { coast: 'quay', gate: 'torii', wild: 0, kit: [['cherry', 19, 0.78, 1.44, 2.16], ['house', 43, 0.72, 1.33, 1.61], ['lantern', 15, 0.8, 1.6, 1.6]] },
  'ember-falls': { coast: 'lava', gate: 'basalt', kit: [['snag', 39, 0.55, 1.44, 2.4], ['shard', 27, 0.6, 1.6, 3.36], ['fern', 13, 0.62, 1.35, 2.55]] },
  'polar-relay': { coast: 'ice', gate: 'ice', kit: [['serac', 29, 0.6, 1.2, 2.55], ['mast', 118, 0.75, 1.35, 1.82], ['crates', 72, 0.6, 1.5, 1.8]] },
  'pearl-lagoon': { coast: 'jungle', gate: 'falls', kit: [['clam', 118, 0.75, 1.8, 3.06], ['fern', 15, 0.7, 1.5, 2.85], ['stack', 64, 0.55, 2.4, 5], ['dinghy', 105, 0.6, 1.35, 1.8]] },
  'neon-strait': { coast: 'quay', gate: 'dock', kit: [['boxes', 37, 0.72, 1.03, 1.15], ['crane', 270, 0.8, 0.95, 1.21], ['pylon', 30, 0.92, 1.45, 1.45], ['shed', 112, 0.65, 1.03, 1.38]] },
  'ember-traverse': { coast: 'lava', gate: 'basalt', kit: [['snag', 45, 0.55, 1.44, 2.56], ['shard', 31, 0.55, 1.6, 3.52], ['fern', 18, 0.55, 1.35, 2.4]] },
  'polar-passage': { coast: 'ice', gate: 'wreck', kit: [['serac', 36, 0.6, 1.2, 3], ['hulk', 760, 0.9, 1.15, 1.49], ['crates', 96, 0.6, 1.5, 1.95], ['mast', 210, 0.75, 1.35, 1.89]] },
  'hoover-run': { coast: 'mesa', gate: 'mine', wild: 0, kit: [['hoodoo', 47, 0.55, 1.3, 2.6], ['cactus', 21, 0.62, 1.36, 2.5], ['joshua', 34, 0.6, 1.4, 2.2], ['stack', 71, 0.5, 2.4, 5]] },
  'glacier-bay': { coast: 'ice', gate: 'ice', wild: 0, kit: [['spruce', 11, 0.72, 1.5, 3.1], ['totem', 260, 0.85, 1.4, 1.8], ['serac', 58, 0.5, 1.1, 2.2], ['crates', 210, 0.6, 1.5, 1.8]] },
  'fuji-bay': { coast: 'beach', gate: 'torii', wild: 0, kit: [['cherry', 17, 0.76, 1.44, 2.3], ['lantern', 23, 0.8, 1.6, 1.6], ['dinghy', 92, 0.55, 1.35, 1.7], ['house', 88, 0.55, 1.33, 1.61]] },
  'dragon-wall': { coast: 'jungle', gate: 'moon', wild: 0.4, kit: [['bamboo', 13, 0.72, 1.5, 2.6], ['sampan', 97, 0.6, 1.4, 1.7], ['stack', 52, 0.6, 2.6, 6], ['lantern', 41, 0.6, 1.6, 1.6]] },
  'seine-royale': { coast: 'quay', gate: 'catacomb', wild: 0, kit: [['plane', 17, 0.74, 1.5, 2.2], ['streetlamp', 24, 0.9, 1.5, 1.5], ['bookstall', 31, 0.6, 1.4, 1.5], ['cafe', 64, 0.6, 1.4, 1.6], ['barge', 150, 0.7, 1.1, 1.3]] },
  'canal-grande': { coast: 'quay', gate: 'sighs', wild: 0, kit: [['moorings', 15, 0.72, 1.3, 1.9], ['gondola', 42, 0.68, 1.3, 1.5], ['streetlamp', 46, 0.7, 1.35, 1.35], ['cafe', 105, 0.5, 1.3, 1.5]] },
  'niagara-plunge': { coast: 'jungle', gate: 'falls', wild: 0, kit: [['maple', 12, 0.72, 1.5, 2.7], ['spruce', 33, 0.5, 1.5, 2.6], ['barrel', 88, 0.6, 1.5, 1.9], ['stack', 49, 0.55, 2.4, 5]] },
  'grand-canyon': { coast: 'mesa', gate: 'slot', wild: 0, kit: [['juniper', 19, 0.62, 1.3, 2.3], ['ocotillo', 27, 0.6, 1.3, 2.1], ['stack', 37, 0.6, 2.6, 6], ['raft', 120, 0.65, 1.3, 1.5], ['hoodoo', 83, 0.5, 1.2, 2.2]] },
  'black-sand': { coast: 'lava', gate: 'whalebone', wild: 0, kit: [['cairn', 31, 0.6, 1.4, 2.2], ['horse', 44, 0.55, 1.4, 1.7], ['shard', 37, 0.5, 1.6, 3.4], ['floe', 84, 0.5, 1.1, 2], ['stack', 53, 0.55, 2.4, 5.5]] },
  'kilauea-coast': { coast: 'lava', gate: 'lavatube', wild: 0.3, grove: 0.35, kit: [['surfboards', 47, 0.6, 1.4, 1.7], ['tiki', 92, 0.65, 1.4, 1.9], ['outrigger', 74, 0.6, 1.3, 1.6], ['fern', 14, 0.62, 1.4, 2.7], ['hut', 128, 0.55, 1.47, 1.8]] },
  'sydney-harbour': { coast: 'beach', gate: 'wharf', wild: 0, kit: [['gum', 21, 0.66, 1.5, 2.4], ['yacht', 54, 0.62, 1.3, 1.8], ['parasol', 39, 0.5, 1.57, 2.1], ['surfboards', 83, 0.5, 1.4, 1.6], ['stack', 67, 0.5, 2.2, 4.6]] },
  'geiranger-run': { coast: 'jungle', gate: 'troll', wild: 0, kit: [['birch', 15, 0.68, 1.4, 2.3], ['spruce', 19, 0.6, 1.5, 2.9], ['faering', 61, 0.6, 1.3, 1.6], ['boathouse', 112, 0.62, 1.3, 1.5], ['stack', 58, 0.5, 2.4, 5]] },
};
/** Courses nobody has drawn up: random ones and those from the editor. */
export const BIOME_THEMES = {
  tropical: { coast: 'beach', gate: 'falls', kit: [['hut', 96, 0.6, 1.47, 1.86], ['parasol', 40, 0.5, 1.57, 2.1], ['stack', 62, 0.55, 2.4, 5]] },
  arctic: { coast: 'ice', gate: 'ice', kit: [['serac', 29, 0.65, 1.2, 2.7], ['crates', 130, 0.6, 1.5, 1.8]] },
  neon: { coast: 'quay', gate: 'dock', kit: [['boxes', 38, 0.7, 1.03, 1.15], ['pylon', 28, 0.9, 1.45, 1.45], ['crane', 330, 0.8, 0.95, 1.1]] },
  storm: { coast: 'reef', gate: 'wreck', kit: [['stack', 42, 0.6, 2.6, 6], ['tetra', 30, 0.5, 1.5, 2.4], ['snag', 58, 0.5, 1.6, 2.24]] },
};
export const themeOf = (id, biome) => (Object.hasOwn(THEMES, id) ? THEMES[id] : BIOME_THEMES[biome] || BIOME_THEMES.tropical);
export const PIECES = ['hut', 'parasol', 'dinghy', 'stack', 'serac', 'mast', 'hump', 'boxes', 'crane', 'pylon', 'shed', 'tetra', 'snag', 'hulk', 'hoodoo', 'cactus', 'rig', 'cherry', 'house', 'lantern', 'shard', 'fern', 'crates', 'clam', 'joshua', 'spruce', 'totem', 'bamboo', 'sampan', 'plane', 'streetlamp', 'bookstall', 'cafe', 'barge', 'moorings', 'gondola', 'maple', 'barrel', 'juniper', 'ocotillo', 'raft', 'cairn', 'horse', 'floe', 'surfboards', 'tiki', 'outrigger', 'gum', 'yacht', 'birch', 'faering', 'boathouse'];
export const GATES = ['falls', 'ice', 'dock', 'wreck', 'mine', 'torii', 'basalt', 'moon', 'catacomb', 'sighs', 'slot', 'whalebone', 'lavatube', 'wharf', 'troll'];

const wave = (s, a, b, c) => 0.5 + 0.25 * Math.sin(s * 0.0171 + a) + 0.17 * Math.sin(s * 0.0393 + b) + 0.12 * Math.sin(s * 0.0077 + c);

/** The line of the coast along one course: where there is one, how far back it stands and what shape it has. No Three.js needed. */
export class Shore {
  /** `setAt(s)`: the landmark set of a sprint's leg there, or undefined. */
  constructor(track, biome, setAt = null) {
    this.track = track; this.theme = themeOf(track.def.id, biome); this.coast = COAST[this.theme.coast]; this.setAt = setAt;
    const r = rng(hashString(`shore-${track.def.id}`)); this.phase = { '-1': [r() * 6, r() * 6, r() * 6], 1: [r() * 6, r() * 6, r() * 6] };
  }
  /** Closing the loop of a circuit: the pattern has to meet itself at the line. */
  _wave(s, side) { const { track: T } = this, w = wave(s, ...this.phase[side]); return T.open ? w : lerp(w, wave(s - T.length, ...this.phase[side]), smooth(T.length - 160, T.length, s)); }
  /** 0 to 1: open sea, or land. */
  cover(s, side) { const c = 1 - this.coast.cover; return smooth(c - 0.02, c + 0.09, this._wave(s, side)); }
  /** Metres the waterline stands back from where it usually would. Never closer. */
  back(s, side) {
    const { track: T, coast } = this, q = 0.5 + 0.5 * Math.sin(s * 0.023 + this.phase[side][1] * 2) * Math.sin(s * 0.0091 + this.phase[side][0]); let d = coast.bay * (coast.flat ? Math.round(q * 2) / 2 : q);
    if (T.open) {                         // room for the stands at both ends, and for whatever a leg has standing in the water
      const set = this.setAt?.(s); if (set === 'delta') d += 9; else if (set === 'station') d = Math.max(d, 24); else if (set === 'beacons') d += 4;
      d = Math.max(d, 24 * Math.max(1 - smooth(70, 130, s), smooth(T.length - 130, T.length - 90, s)));
    }
    return d;
  }
}

// ---- pieces ----
const box = (w, h, d, x = 0, y = 0, z = 0, ry = 0) => new THREE.BoxGeometry(w, h, d).rotateY(ry).translate(x, y, z);
const cyl = (a, b, h, n, x = 0, y = 0, z = 0) => new THREE.CylinderGeometry(a, b, h, n).translate(x, y, z);
const cone = (r, h, n, x = 0, y = 0, z = 0) => new THREE.ConeGeometry(r, h, n).translate(x, y, z);
const ball = (r, x = 0, y = 0, z = 0, k = 1) => new THREE.IcosahedronGeometry(r, 0).scale(1, k, 1).translate(x, y, z);
const UP = new THREE.Vector3(0, 1, 0);
const bar = (a, b, r, n = 5, r2 = r) => { const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), l = d.length(); return new THREE.CylinderGeometry(r2, r, l, n).translate(0, l / 2, 0).applyMatrix4(new THREE.Matrix4().compose(A, new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()), new THREE.Vector3(1, 1, 1))); };
const join = (list) => { const g = mergeGeometries(list); list.forEach((q) => q.dispose()); return g; };
const lit = (c, k) => new THREE.Color(c).multiplyScalar(k);

/** `solid`: painted shapes; `glow`: lamps, unlit; `rock`: a boulder in the ground's own stone. `tones`: one is picked per instance.
 *  +z faces the water. `sink`: metres it is set into the ground, `out`: where between the edge (0) and the back (1) of the bank. */
const PIECE = {
  hut: () => ({ out: [0.3, 0.9], tones: ['#ffffff', '#ffe2b8', '#d8f0ea'], solid: [...[-2, 2].flatMap((x) => [-1.6, 1.6].map((z) => paint(cyl(0.12, 0.14, 4.4, 6, x, 1.6, z), '#7b5a3a'))), paint(box(5, 0.24, 4.2, 0, 0.7, 0), '#a87a4a'), paint(box(4.2, 1.1, 0.3, 0, 1.4, 1.7), '#d9883f'), paint(box(4.5, 0.12, 0.8, 0, 2, 1.8), '#6d4a2c'), paint(box(4, 2.4, 0.16, 0, 2, -1.6), '#c79a62'), paint(cone(4, 2.2, 9, 0, 4.7, 0), '#c9a557', (y) => 0.55 + 0.09 * y), paint(cone(1.7, 1.2, 9, 0, 6, 0), '#a8853f')], glow: [paint(ball(0.2, -1.6, 3.3, 1.7), '#ffb84d'), paint(ball(0.2, 0, 3.3, 1.9), '#ffb84d'), paint(ball(0.2, 1.6, 3.3, 1.7), '#ffb84d')] }),
  parasol: () => ({ out: [0, 0.35], tones: ['#ff5a4a', '#ffc53a', '#2fb7c9', '#ffffff', '#ff7fb0'], solid: [paint(cyl(0.06, 0.07, 3, 5, 0, 1.5, 0), '#ffffff'), paint(cone(1.9, 0.8, 8, 0, 3, 0), '#ffffff', (y) => 0.2 + 0.26 * y), paint(box(0.75, 0.16, 2, -1.3, 0.45, 0.3), '#ffffff'), paint(box(0.75, 0.16, 0.9, -1.3, 0.75, -0.95).rotateX(0.02), '#ffffff'), paint(box(0.75, 0.16, 2, 1.3, 0.45, 0.3), '#ffffff')] }),
  dinghy: () => ({ out: [0, 0.12], tones: ['#e8563a', '#2f8fc4', '#f4efe0', '#3aa27a', '#f0b63a'], solid: [paint(new THREE.SphereGeometry(1, 10, 5, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(0.9, 0.85, 2.7).rotateZ(0.16).translate(0, 0.75, 0), '#ffffff'), paint(box(1.5, 0.1, 0.4, 0, 0.72, -0.6), '#8a6238'), paint(box(1.5, 0.1, 0.4, 0, 0.72, 0.9), '#8a6238'), paint(bar([-0.4, 0.8, -2], [0.9, 1.1, 1.9], 0.05), '#d8b98a')], double: true }),
  stack: () => ({ out: [0, 0.8], rock: 5, tall: [1, 1.7], sink: 1.5 }),
  hump: () => ({ out: [0.2, 1], rock: 9, tall: [0.35, 0.6], sink: 0.6, tint: '#eef7ff' }),
  serac: () => ({ out: [0, 0.7], ice: true, sink: 1.2, tones: ['#c5e8fa', '#9fd6f2', '#e6f6ff'], solid: [[0, 0, 2.2, 7.4, 0.08], [2, 0.9, 1.6, 5, -0.2], [-1.9, 0.6, 1.8, 4.3, 0.26], [0.7, -1.9, 1.5, 5.8, -0.1], [-1, 2.1, 1.1, 2.5, 0.3]].map(([x, z, r, h, tilt], i) => paint(cyl(r * 0.5, r, h, 5).rotateY(i * 1.7).rotateZ(tilt).translate(x, h / 2, z), '#ffffff', (y) => 0.5 + 0.075 * y)) }),
  mast: () => ({ out: [0.4, 1], solid: [paint(cyl(0.1, 0.24, 13, 6, 0, 6.5, 0), '#c8d3de'), ...[3, 6, 9].map((y) => paint(cyl(0.25, 0.28, 1.4, 6, 0, y, 0), '#e4552c')), paint(box(2.6, 1.7, 2.1, 1.9, 0.85, 0), '#e4552c'), paint(box(2.8, 0.2, 2.3, 1.9, 1.75, 0), '#eef4fa'), paint(box(3.2, 0.12, 0.12, 0, 11.4, 0), '#8796a8'), paint(new THREE.SphereGeometry(0.9, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(1.2).translate(0, 8, 0.5), '#eef4fa')], glow: [paint(ball(0.3, 0, 13.3, 0), '#ff3b30'), paint(box(0.9, 0.6, 0.06, 1.9, 1, 1.08), '#ffd08a')], double: true }),
  boxes: () => ({ out: [0.25, 0.9], along: true, tones: ['#ffffff', '#ffd9c2', '#c2e4ff'], solid: [[0, 1.3, 0, 0], [0, 3.9, 0, 1], [0, 1.3, 2.7, 2], [0, 3.9, 2.7, 3], [0.8, 6.5, 0, 4], [12.6, 1.3, 0.4, 5], [12.6, 1.3, 3.1, 1], [12.2, 3.9, 0.6, 3]].flatMap(([x, y, z, k]) => [paint(box(12, 2.5, 2.4, x - 6, y, z - 1.4), ['#c8472f', '#2c6fae', '#d99a2b', '#2f8a66', '#7a4aa0', '#4a5568'][k]), ...[-5.4, 5.4].map((e) => paint(box(0.3, 2.62, 2.52, x - 6 + e, y, z - 1.4), '#1d2230'))]), glow: [paint(box(0.12, 5, 0.12, -12.1, 2.6, 2.6), '#22d8ff'), paint(box(0.12, 5, 0.12, 12.7, 2.6, 2.9), '#ff2fa8')] }),
  crane: () => ({ out: [0.5, 0.7], solid: [...[-6, 6].flatMap((x) => [-5, 5].map((z) => paint(box(1, 27, 1, x, 13.5, z), '#d8602c'))), ...[-6, 6].flatMap((x) => [paint(box(0.8, 0.9, 10, x, 8, 0), '#d8602c'), paint(box(1.2, 1.4, 11, x, 26, 0), '#b84c20')]), paint(box(3, 1.8, 52, 0, 28, 7), '#e9763c'), paint(box(4.5, 3.4, 8, 0, 30, -13), '#39465c'), paint(bar([0, 41, 0], [0, 29, 31], 0.25), '#39465c'), paint(bar([0, 41, 0], [0, 29, -17], 0.25), '#39465c'), paint(box(1.2, 13, 1.2, 0, 35, 0), '#d8602c'), paint(box(2.2, 2.4, 2.6, 0, 26, 19), '#eef2f6'), paint(cyl(0.07, 0.07, 9, 4, 0, 21, 25), '#141a24'), paint(box(9, 2.5, 2.4, 0, 15.6, 25), '#2c6fae')], glow: [paint(ball(0.55, 0, 42, 0), '#ff3b30'), paint(ball(0.5, 0, 29.4, 33), '#ff3b30'), paint(box(0.2, 0.3, 44, 1.65, 27.4, 8), '#ffd27a'), paint(box(0.2, 0.3, 44, -1.65, 27.4, 8), '#ffd27a')] }),
  pylon: () => ({ out: [0.02, 0.06], solid: [paint(box(0.34, 5.4, 0.34, 0, 2.7, 0), '#222a3c'), paint(box(0.26, 0.26, 2.2, 0, 5.4, 1), '#222a3c'), paint(cyl(0.45, 0.55, 0.8, 8, 0, 0.4, 0), '#3a4258')], glow: [paint(box(0.34, 0.14, 1.5, 0, 5.22, 1.2), '#ffffff'), paint(box(0.1, 3.4, 0.1, 0, 2.7, 0.2), '#ffffff')], lamps: ['#ff4fb4', '#36e0ff', '#ffc04a'] }),
  shed: () => ({ out: [0.75, 1], along: true, tones: ['#ffffff', '#cfd8ff', '#ffd6ea'], solid: [paint(box(19, 7, 9, 0, 3.5, -4), '#3a4560'), paint(new THREE.CylinderGeometry(4.6, 4.6, 19.6, 12, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2).scale(1, 0.5, 1).translate(0, 7, -4), '#28314a'), ...[-6, 0, 6].map((x) => paint(box(4, 4.8, 0.2, x, 2.4, 0.55), '#566487'))], glow: [paint(box(17, 0.28, 0.2, 0, 6.3, 0.6), '#ff4fb4'), ...[-6, 0, 6].map((x) => paint(box(1.4, 0.4, 0.2, x, 5.4, 0.7), '#ffe0a0'))] }),
  tetra: () => ({ out: [-0.3, -0.12], sink: 0.4, tones: ['#9aa3a8', '#7f888e', '#b0b4b2'], solid: [[0, 0, 0, 0], [2.4, -0.2, 0.9, 1.3], [-2, -0.1, 1.3, 2.6]].flatMap(([x, y, z, r]) => [[0, 1.5, 0], [1.3, -0.6, 0.1], [-0.7, -0.6, 1.1], [-0.7, -0.6, -1.1]].map(([a, b, c]) => paint(bar([x, y + 0.7, z], [x + a * Math.cos(r) - c * Math.sin(r), y + 0.7 + b, z + a * Math.sin(r) + c * Math.cos(r)], 0.52, 6, 0.36), '#ffffff'))) }),
  snag: () => ({ out: [0.2, 1], sink: 0.5, tones: ['#ffffff', '#c9b6a4'], solid: [paint(bar([0, 0, 0], [0.7, 4.6, 0.2], 0.34, 6, 0.2), '#5a4a3f'), paint(bar([0.7, 4.6, 0.2], [0.2, 7.6, 0.6], 0.2, 5, 0.05), '#6b5a4c'), paint(bar([0.5, 3.4, 0.1], [2.7, 5.7, -0.5], 0.14, 5, 0.04), '#6b5a4c'), paint(bar([0.35, 2.6, 0.1], [-1.7, 4.5, 0.7], 0.14, 5, 0.04), '#5a4a3f'), paint(bar([0.6, 5.1, 0.3], [-0.9, 6.9, -0.7], 0.1, 4, 0.03), '#6b5a4c')] }),
  hulk: () => ({ out: [-0.1, 0.1], along: true, sink: 1.8, tilt: 0.2, solid: hull().concat([paint(box(5, 4.5, 6, -9, 9.5, 0), '#b9b2a4'), paint(box(5.2, 1, 6.2, -9, 10.4, 0), '#242c34'), paint(cyl(0.9, 1.1, 4, 8, -10, 13.4, 0), '#8c3a24'), paint(bar([3, 6, 0], [2.2, 17, 0], 0.25), '#7a6a58'), paint(bar([2.4, 14, 0], [10, 9, 0], 0.12), '#7a6a58')]) }),
  hoodoo: () => ({ out: [0, 0.8], sink: 0.8, tones: ['#ffffff', '#ffe3c8', '#f0c2a0'], solid: [[1.9, 0, 1.5, '#9a5138'], [1.5, 1.5, 1.3, '#b86d49'], [1.75, 2.8, 0.8, '#8c4028'], [1.2, 3.6, 1.7, '#c98558'], [0.95, 5.3, 1.3, '#b65a36'], [1.25, 6.6, 0.6, '#8c4028'], [1.85, 7.2, 1.3, '#d3a070']].map(([r, y, h, c], i) => paint(cyl(r * 0.93, r, h, 8).rotateY(i * 0.6).translate(Math.sin(i * 2) * 0.16, y + h / 2, Math.cos(i * 2) * 0.16), c)) }),
  cactus: () => ({ out: [0.1, 1], sink: 0.3, tones: ['#ffffff', '#d8e8b0'], solid: [paint(cyl(0.36, 0.42, 4.6, 8, 0, 2.3, 0), '#3f7a45'), paint(ball(0.37, 0, 4.6, 0), '#4c8a50'), paint(bar([0, 1.9, 0], [1.2, 2.1, 0], 0.25, 7), '#3f7a45'), paint(cyl(0.24, 0.26, 1.7, 7, 1.2, 2.9, 0), '#4c8a50'), paint(bar([0, 2.6, 0], [-1, 2.7, 0], 0.22, 7), '#3f7a45'), paint(cyl(0.2, 0.22, 1.2, 7, -1, 3.2, 0), '#4c8a50'), paint(ball(0.16, 0, 5, 0), '#ff6f8a')] }),
  rig: () => ({ out: [0.5, 0.8], solid: [...[[-3, -3], [3, -3], [-3, 3], [3, 3]].flatMap(([x, z]) => [paint(bar([x, 0, z], [x * 0.35, 14, z * 0.35], 0.24), '#6d4a30'), paint(bar([x, 1, z], [-x * 0.72, 7, z * 0.72], 0.13), '#8a6240')]), paint(box(3.4, 1.7, 3.4, 0, 14.6, 0), '#8a6240'), paint(new THREE.TorusGeometry(1.5, 0.18, 6, 18).translate(0, 16.4, 0), '#3b2c22'), paint(box(6, 3.4, 5, -7, 1.7, 0), '#93603a'), paint(cone(4.8, 1.9, 4).rotateY(Math.PI / 4).translate(-7, 4.3, 0), '#5a3a28'), paint(bar([0, 15, 1], [9, 0.6, 1], 0.2), '#6d4a30')], glow: [paint(ball(0.32, 0, 13, 1.9), '#ffb54a'), paint(box(1.1, 1, 0.1, -7, 1.9, 2.55), '#ffc870')] }),
  cherry: () => ({ out: [0.05, 0.75], sink: 0.2, tones: ['#ffffff', '#ffe0ea', '#ffc9da'], solid: [paint(bar([0, 0, 0], [0.3, 2.4, 0], 0.3, 6, 0.2), '#4f3a36'), paint(bar([0.3, 2.4, 0], [1.6, 4, 0.5], 0.17, 5, 0.08), '#4f3a36'), paint(bar([0.3, 2.4, 0], [-1.2, 4.1, -0.5], 0.17, 5, 0.08), '#4f3a36'), ...[[0.2, 5, 0, 1.9], [1.9, 4.5, 0.6, 1.4], [-1.5, 4.5, -0.6, 1.5], [0.4, 4.4, 1.5, 1.3], [0.2, 4.5, -1.6, 1.3]].map(([x, y, z, r]) => paint(new THREE.IcosahedronGeometry(r, 1).scale(1, 0.76, 1).translate(x, y, z), '#ff9dbd', (q) => 0.45 + 0.11 * q))] }),
  house: () => ({ out: [0.55, 1], along: true, tones: ['#ffffff', '#f4e4d2', '#dfe6ee'], solid: [paint(box(8, 3.2, 6, 0, 1.6, 0), '#e9dcc8'), paint(box(8.1, 0.3, 6.1, 0, 3, 0), '#5d4335'), paint(box(6, 2.6, 4.6, 0, 5, -0.4), '#f2e9da'), ...[[3.3, 10, 7.8], [6.4, 8, 6.2]].map(([y, w, d]) => paint(new THREE.CylinderGeometry(0.72, 1, 1, 4, 1).rotateY(Math.PI / 4).scale(w * 0.707, 1.1, d * 0.707).translate(0, y + 0.5, y > 5 ? -0.4 : 0), '#33506a')), ...[-3, -1, 1, 3].map((x) => paint(box(0.16, 2.8, 0.1, x, 1.6, 3.05), '#5d4335'))], glow: [paint(box(1.7, 1.6, 0.06, -2, 1.6, 3.03), '#ffcf8f'), paint(box(1.7, 1.6, 0.06, 2, 1.6, 3.03), '#ffcf8f'), paint(box(2.6, 1.1, 0.06, 0, 5, 1.94), '#ffdca8')] }),
  lantern: () => ({ out: [0.01, 0.03], solid: [paint(cyl(0.09, 0.11, 3.4, 6, 0, 1.7, 0), '#8d2f24'), paint(box(0.1, 0.1, 1.2, 0, 3.3, 0.5), '#8d2f24')], glow: [paint(new THREE.SphereGeometry(0.42, 8, 6).scale(1, 1.2, 1).translate(0, 2.7, 1), '#ffffff')], lamps: ['#ff7a4a', '#ffb45a', '#ff8f70'] }),
  shard: () => ({ out: [-0.05, 0.6], sink: 0.8, tones: ['#ffffff', '#c9a99a', '#a8a0a8'], solid: [[0, 0, 0.9, 5.6, 0.2], [1.3, 0.4, 0.7, 3.8, -0.34], [-1.1, 0.7, 0.75, 3.2, 0.5], [0.3, -1.1, 0.6, 4.3, -0.1]].map(([x, z, r, h, t], i) => paint(cone(r, h, 5).rotateY(i).rotateZ(-t).translate(x, h / 2, z), '#4a3e44', (y) => 0.55 + 0.13 * y)), glow: [paint(ball(0.9, 0.1, 0.35, 0.3, 0.25), '#ff5a18')] }),
  fern: () => ({ out: [0, 1], sink: 0.15, double: true, quiet: true, tones: ['#6fae48', '#4f9444', '#8cbf4f'], solid: Array.from({ length: 8 }, (_, i) => { const g = new THREE.PlaneGeometry(0.7, 2.3, 1, 3).rotateX(-Math.PI / 2).translate(0, 0, 1.15), p = g.attributes.position; for (let k = 0; k < p.count; k++) { const z = p.getZ(k); p.setX(k, p.getX(k) * (1.1 - z * 0.44)); p.setY(k, 1.05 * z - 0.4 * z * z); } g.computeVertexNormals(); return paint(g.rotateY(i * 0.785 + (i % 2) * 0.2), '#ffffff', (y) => 0.5 + 0.6 * y); }) }),
  crates: () => ({ out: [0.15, 0.9], along: true, tones: ['#ffffff', '#ffe2c4'], solid: [paint(box(6, 2.4, 2.6, 0, 1.3, 0), '#e4552c'), paint(box(6.1, 0.3, 2.7, 0, 2.4, 0), '#eef4fa'), paint(box(1.6, 1.4, 1.6, 4.8, 0.8, 0.5, 0.3), '#c98f3a'), paint(box(1.3, 1.1, 1.3, 4.6, 2, 0.4, 0.7), '#3f7f9a'), ...[0, 1.2, 0.6].map((x, i) => paint(cyl(0.5, 0.5, 1.4, 9, -4.5 + x, i === 2 ? 2 : 0.7, i === 2 ? 0 : 0.2), i % 2 ? '#2f6f9e' : '#d9a62e'))], glow: [paint(box(1, 0.8, 0.06, -1, 1.5, 1.34), '#ffd08a'), paint(box(1, 0.8, 0.06, 1.4, 1.5, 1.34), '#ffd08a')] }),
  clam: () => ({ out: [0, 0.3], sink: 0.2, double: true, tones: ['#ffffff', '#ffe0ea', '#e4e0ff'], solid: [0, 1].map((up) => { const g = new THREE.SphereGeometry(2.4, 18, 5, 0, Math.PI, 0, Math.PI), p = g.attributes.position; g.rotateX(-Math.PI / 2); for (let k = 0; k < p.count; k++) { const a = Math.atan2(p.getX(k), p.getZ(k)); p.setY(k, p.getY(k) * (0.42 + 0.06 * Math.cos(a * 12))); } g.translate(0, 0, up ? 1.9 : 0).rotateX(up ? -0.95 : 0.06).rotateX(up ? 0 : Math.PI).translate(0, up ? 0.7 : 0.95, 0); g.computeVertexNormals(); return paint(g, up ? '#f3c6cf' : '#e9b2c4'); }), glow: [paint(new THREE.SphereGeometry(0.62, 12, 9).translate(0, 1.25, 0.9), '#dff2ff')] }),
  joshua: () => ({ out: [0.15, 1], sink: 0.3, tones: ['#ffffff', '#e6e2b4'], solid: [paint(bar([0, 0, 0], [0.2, 2.6, 0], 0.3, 6, 0.24), '#7d6448'), ...[[1.4, 4, 0.5], [-1.2, 4.3, -0.3], [0.4, 4.9, -1], [-0.2, 3.8, 1.3]].flatMap(([x, y, z], i) => [paint(bar([0.2, 2.4, 0], [x, y, z], 0.2, 5, 0.14), '#7d6448'), ...[0, 1, 2].map((k) => paint(cone(0.62, 1.1, 5).rotateX(k * 2.1).rotateZ(k * 1.3 + i).translate(x, y + 0.3, z), k % 2 ? '#6f8a4a' : '#8a9c58'))])] }),
  spruce: () => ({ out: [0.05, 1], sink: 0.4, tones: ['#ffffff', '#d4e6dc', '#b9d0c4'], solid: [paint(cyl(0.16, 0.24, 1.6, 5, 0, 0.6, 0), '#4b3a2e'), ...[[1.7, 2.6, 2.2], [1.35, 2.3, 3.7], [1, 2, 5], [0.62, 1.9, 6.3]].map(([r, h, y], i) => paint(cone(r, h, 7).rotateY(i * 0.7).translate(0, y, 0), '#2f5c4a', (q) => 0.62 + 0.075 * q)), paint(cone(0.34, 0.8, 6, 0, 7, 0), '#eef6fa')] }),
  totem: () => ({ out: [0.03, 0.2], tones: ['#ffffff'], solid: [...[[0, '#b5402e'], [1.7, '#2f7f86'], [3.4, '#d9a441'], [5.1, '#b5402e']].flatMap(([y, c], i) => [paint(cyl(0.72, 0.78, 1.6, 9, 0, y + 0.8, 0), c), paint(box(0.3, 0.34, 0.3, -0.32, y + 1.05, 0.62), '#f3ead8'), paint(box(0.3, 0.34, 0.3, 0.32, y + 1.05, 0.62), '#f3ead8'), paint(i % 2 ? box(0.9, 0.22, 0.3, 0, y + 0.4, 0.66) : cone(0.24, 0.9, 5).rotateX(Math.PI / 2).translate(0, y + 0.6, 0.98), i % 2 ? '#1f2426' : '#e8c25a')]), paint(box(4.6, 0.9, 0.2, 0, 5.9, 0), '#2f7f86'), paint(box(4.8, 0.2, 0.24, 0, 6.3, 0), '#f3ead8'), paint(cone(0.6, 1, 6, 0, 7.3, 0), '#1f2426')] }),
  bamboo: () => ({ out: [0.05, 0.9], sink: 0.3, double: true, tones: ['#ffffff', '#e8f2b8', '#c8dca0'], solid: Array.from({ length: 9 }, (_, i) => { const a = i * 2.4, r = 0.3 + 0.13 * i, x = Math.cos(a) * r, z = Math.sin(a) * r, h = 5 + (i % 4) * 0.9, k = 0.5 + 0.1 * (i % 3); return [paint(bar([x, 0, z], [x * (1 + k), h, z * (1 + k)], 0.1, 5, 0.05), i % 2 ? '#8fa84a' : '#74963f'), ...[0.55, 0.75, 0.95].map((u, j) => paint(new THREE.PlaneGeometry(1.5, 0.42).rotateX(-0.9).rotateY(a + j * 2).translate(x * (1 + k * u) + Math.cos(a + j) * 0.5, h * u, z * (1 + k * u) + Math.sin(a + j) * 0.5), j % 2 ? '#6f9c3c' : '#8cb54e'))]; }).flat() }),
  sampan: () => ({ out: [-0.12, 0.02], along: true, double: true, tones: ['#ffffff', '#ead9c0'], solid: [paint(new THREE.SphereGeometry(1, 10, 5, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(4.4, 0.9, 1.1).translate(0, 0.75, 0), '#6d4a32'), paint(new THREE.CylinderGeometry(1, 1, 3.4, 10, 1, true, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2).translate(-0.6, 0.8, 0), '#b98d4f'), paint(cyl(0.05, 0.06, 3.4, 5, 2.6, 2.2, 0), '#5a4130')], glow: [paint(ball(0.3, 2.6, 3.4, 0.35), '#ff8a3c')] }),
  // v0.25: Paris, Venice, Niagara, Grand Canyon
  plane: () => ({ out: [0.12, 0.7], sink: 0.2, tones: ['#ffffff', '#e8f0c0', '#d2e0b0'], solid: [paint(bar([0, 0, 0], [0.1, 2.6, 0], 0.24, 6, 0.17), '#a89c84'), paint(bar([0.1, 2.5, 0], [1, 3.9, 0.3], 0.13, 5, 0.07), '#a89c84'), paint(bar([0.1, 2.5, 0], [-0.9, 4, -0.3], 0.13, 5, 0.07), '#a89c84'), ...[[0, 5, 0, 1.6], [1.1, 4.3, 0.5, 1.15], [-1.1, 4.4, -0.4, 1.2], [0.2, 4.2, -1.1, 1.05]].map(([x, y, z, r]) => paint(new THREE.IcosahedronGeometry(r, 1).scale(1, 0.86, 1).translate(x, y, z), '#7d9a46', (q) => 0.4 + 0.12 * q))] }),
  streetlamp: () => ({ out: [0.01, 0.04], solid: [paint(cyl(0.07, 0.11, 3.5, 7, 0, 1.75, 0), '#23352f'), paint(cyl(0.2, 0.28, 0.5, 8, 0, 0.25, 0), '#23352f'), paint(box(1.3, 0.08, 0.08, 0, 3.35, 0), '#23352f'), ...[-0.65, 0, 0.65].map((x) => paint(cone(0.2, 0.2, 6, x, x ? 3.98 : 4.5, 0), '#23352f'))], glow: [-0.65, 0, 0.65].map((x) => paint(cyl(0.19, 0.12, 0.46, 6, x, x ? 3.65 : 4.16, 0), '#ffe2a4')) }),
  bookstall: () => ({ out: [0.06, 0.1], along: true, tones: ['#ffffff'], solid: [-2.3, 0, 2.3].flatMap((x, i) => [paint(box(2, 0.9, 0.9, x, 1.35, 0), '#2f6b4a'), paint(box(2, 0.1, 1.1, x, 2.35, -0.35).rotateX(-0.12), '#3a7d58'), paint(box(0.12, 1, 0.12, x - 0.8, 0.5, 0), '#22372d'), paint(box(0.12, 1, 0.12, x + 0.8, 0.5, 0), '#22372d'), ...[-0.7, -0.35, 0, 0.35, 0.7].map((q, k) => paint(box(0.28, 0.42, 0.12, x + q, 1.98, 0.1), ['#d8483a', '#f2e6c8', '#3a6fa8', '#e0a63a', '#8a4a86'][(i + k) % 5]))]) }),
  cafe: () => ({ out: [0.2, 0.6], along: true, tones: ['#ffffff', '#ffe6d8'], solid: [paint(box(7, 0.14, 2.6, 0, 2.9, 0.2).rotateX(0.14), '#b8332f'), ...[-2.8, -1.4, 0, 1.4, 2.8].map((x) => paint(box(0.7, 0.16, 2.62, x, 2.91, 0.2).rotateX(0.14), '#fbf3e2')), ...[-3.3, 3.3].map((x) => paint(cyl(0.05, 0.05, 2.8, 5, x, 1.4, 1.4), '#2b2b2f')), ...[-2.2, 0, 2.2].flatMap((x) => [paint(cyl(0.45, 0.45, 0.07, 9, x, 0.95, 0.7), '#f4efe4'), paint(cyl(0.05, 0.05, 0.95, 5, x, 0.47, 0.7), '#2b2b2f'), paint(box(0.4, 0.5, 0.4, x - 0.75, 0.25, 0.7), '#8a5a34'), paint(box(0.4, 0.5, 0.4, x + 0.75, 0.25, 0.7), '#8a5a34')])], glow: [-2.6, 0, 2.6].map((x) => paint(ball(0.13, x, 2.5, 1.2), '#ffcf84')) }),
  barge: () => ({ out: [-0.25, -0.1], along: true, sink: 0.3, tones: ['#ffffff', '#cfe0f0', '#ffe0c8'], solid: [paint(box(17, 1.9, 4, 0, 0.6, 0), '#2f4a63'), paint(box(17.2, 0.3, 4.2, 0, 1.6, 0), '#e9e2d0'), paint(cone(2, 2.6, 4).rotateY(Math.PI / 4).rotateZ(-Math.PI / 2).scale(1, 0.66, 1.4).translate(9.6, 0.7, 0), '#2f4a63'), paint(box(9, 1.6, 3, -1.5, 2.4, 0), '#c8503a'), paint(box(9.3, 0.2, 3.3, -1.5, 3.3, 0), '#f2ead8'), paint(box(2.6, 2.2, 2.6, -6.8, 2.8, 0), '#f2ead8'), ...[2.2, 4, 5.8].map((x, i) => paint(ball(0.55, x, 2.2, 0.8 - i * 0.7), i % 2 ? '#e05a7a' : '#5f9a48'))], glow: [-4.5, -2.5, -0.5, 1.5].flatMap((x) => [-1, 1].map((s) => paint(box(1, 0.7, 0.06, x, 2.5, s * 1.52), '#ffdf9e'))) }),
  moorings: () => ({ out: [-0.24, -0.02], sink: 0.5, tones: ['#ffffff'], solid: [[0, 0, 5.2, '#c8362e'], [1.5, 0.5, 4.5, '#2b5fa8'], [-1.3, 0.8, 4.8, '#c8362e']].flatMap(([x, z, h, c]) => [...Array.from({ length: 7 }, (_, i) => paint(cyl(0.13, 0.13, h / 7, 7).translate(x, ((i + 0.5) * h) / 7, z), i % 2 ? '#f7f1e4' : c)), paint(ball(0.2, x, h + 0.1, z), '#e8b64a')]) }),
  gondola: () => ({ out: [-0.3, -0.12], along: true, double: true, sink: 0.1, tones: ['#ffffff'], solid: [paint((() => { const g = new THREE.SphereGeometry(1, 14, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(5.4, 0.75, 0.8), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + 0.75 + 1.1 * (Math.abs(p.getX(i)) / 5.4) ** 3); g.computeVertexNormals(); return g; })(), '#15171c'), paint(box(1.5, 0.35, 1, -0.4, 0.75, 0), '#b02a30'), paint(box(0.2, 0.9, 1, -1.2, 1.1, 0), '#b02a30'), paint(box(0.1, 1.5, 0.3, 5.3, 2.3, 0), '#d8dde2'), ...[0, 1, 2, 3].map((i) => paint(box(0.5, 0.1, 0.24, 5.55, 1.8 + i * 0.26, 0), '#d8dde2')), paint(cyl(0.16, 0.2, 1, 6, -3.6, 1.7, 0), '#1c2230'), paint(cyl(0.18, 0.18, 0.7, 6, -3.6, 2.4, 0), '#f4f0e6'), paint(ball(0.17, -3.6, 2.95, 0), '#e8b48e'), paint(cyl(0.34, 0.34, 0.07, 9, -3.6, 3.1, 0), '#e8cf86'), paint(bar([-3.4, 2.4, 0.2], [-5.4, 0.2, 1.7], 0.04, 4), '#a8753f')] }),
  maple: () => ({ out: [0.05, 1], sink: 0.3, tones: ['#e2492c', '#f08a2c', '#f6b73c', '#c93a34', '#f0a044'], solid: [paint(bar([0, 0, 0], [0.15, 2.4, 0], 0.26, 6, 0.17), '#5f4a40'), ...[[0, 4.4, 0, 1.7], [1.2, 3.8, 0.4, 1.25], [-1.1, 3.9, -0.5, 1.3], [0.3, 3.7, -1.2, 1.1], [-0.2, 3.6, 1.2, 1.1]].map(([x, y, z, r]) => paint(new THREE.IcosahedronGeometry(r, 1).scale(1, 0.9, 1).translate(x, y, z), '#ffffff', (q) => 0.36 + 0.12 * q))] }),
  barrel: () => ({ out: [0, 0.3], sink: 0.15, tones: ['#ffffff', '#ffe6c4'], solid: [[0, 0, 0], [1.9, 0.5, 1]].flatMap(([x, z, lie]) => { const g = [paint(new THREE.LatheGeometry([[0, 0], [0.62, 0], [0.82, 0.55], [0.86, 0.95], [0.82, 1.35], [0.62, 1.9], [0, 1.9]].map(([r, y]) => new THREE.Vector2(r, y)), 11), '#a9713c'), ...[0.3, 0.95, 1.6].map((y) => paint(cyl(0.83 - 0.2 * Math.abs(y - 0.95), 0.83 - 0.2 * Math.abs(y - 0.95), 0.13, 11, 0, y, 0), '#3a3f46'))]; return g.map((q) => (lie ? q.rotateZ(Math.PI / 2).translate(x + 0.9, 0.85, z) : q.translate(x, 0, z))); }) }),
  juniper: () => ({ out: [0.1, 1], sink: 0.3, tones: ['#ffffff', '#e6eccc', '#cfdcb8'], solid: [paint(bar([0, 0, 0], [0.5, 1.6, 0.1], 0.26, 5, 0.15), '#7a6250'), paint(bar([0.5, 1.5, 0.1], [-0.3, 2.5, -0.2], 0.16, 5, 0.08), '#7a6250'), ...[[0.5, 2.5, 0, 1], [-0.6, 2.9, -0.3, 0.85], [0.3, 3.4, 0.3, 0.75], [1.1, 1.9, 0.5, 0.7]].map(([x, y, z, r]) => paint(new THREE.IcosahedronGeometry(r, 0).scale(1, 0.8, 1).translate(x, y, z), '#5c7448', (q) => 0.55 + 0.14 * q))] }),
  ocotillo: () => ({ out: [0.1, 1], sink: 0.2, tones: ['#ffffff', '#e6e0c0'], solid: Array.from({ length: 8 }, (_, i) => { const a = i * 0.785, r = 0.9 + (i % 3) * 0.35, h = 3.4 + (i % 4) * 0.4; return [paint(bar([0, 0, 0], [Math.cos(a) * r, h, Math.sin(a) * r], 0.07, 4, 0.035), '#6d7a4a'), paint(cone(0.12, 0.6, 5, Math.cos(a) * r, h + 0.2, Math.sin(a) * r), '#f0452c')]; }).flat() }),
  raft: () => ({ out: [-0.1, 0.05], along: true, tones: ['#ffffff', '#cfe6ff', '#fff0b0'], solid: [...[-1.15, 1.15].map((z) => paint(new THREE.CapsuleGeometry(0.48, 4.6, 3, 8).rotateZ(Math.PI / 2).translate(0, 0.6, z), '#e8b52c')), ...[-2, 0, 2].map((x) => paint(new THREE.CapsuleGeometry(0.36, 1.8, 2, 7).rotateX(Math.PI / 2).translate(x, 0.7, 0), '#2f6fa8')), paint(box(1.3, 0.7, 1, 1, 1.3, 0), '#f4efe4'), paint(bar([-1, 1.1, 0.8], [0.6, 1.3, 3], 0.05, 4), '#8a6238'), paint(bar([-1, 1.1, -0.8], [0.6, 1.3, -3], 0.05, 4), '#8a6238')] }),
  // v0.26: Iceland, Hawaii, Sydney, Norway
  cairn: () => ({ out: [0.1, 0.9], sink: 0.2, tones: ['#ffffff', '#d8d4e0', '#b8b4bc'], solid: [[1.05, 0.7], [0.86, 0.62], [0.7, 0.55], [0.52, 0.5], [0.34, 0.5]].reduce(([y, l], [r, h], i) => [y + h * 0.86, [...l, paint(new THREE.DodecahedronGeometry(r, 0).rotateY(i * 1.9).scale(1, h / r * 0.62, 0.9).translate(Math.sin(i * 2.3) * 0.1, y + h / 2, 0), i % 2 ? '#5c5a63' : '#484750')]], [0, []])[1] }),
  horse: () => ({ out: [0.25, 0.9], along: true, tones: ['#8a5230', '#d8b48a', '#3b302c', '#f0e8dc', '#b06a38'], solid: [[0, 0, 0], [3, 0, -1.4]].flatMap(([a, , c]) => [paint(ball(0.62, 0, 0, 0, 1).scale(1.65, 0.95, 0.8).translate(a, 1.35, c), '#ffffff'), paint(bar([a + 0.75, 1.55, c], [a + 1.35, 2.3, c], 0.32, 6, 0.2), '#ffffff'), paint(box(0.75, 0.34, 0.3, a + 1.6, 2.25, c).rotateZ(0), '#ffffff'), paint(box(0.7, 0.75, 0.16, a + 0.95, 2.15, c), '#e8d8b4'), paint(bar([a - 0.95, 1.6, c], [a - 1.25, 0.6, c], 0.14, 5, 0.2), '#e8d8b4'), ...[-0.65, 0.65].flatMap((x) => [-0.25, 0.25].map((z) => paint(cyl(0.12, 0.1, 1.1, 5, a + x, 0.55, c + z), '#ffffff')))]) }),
  floe: () => ({ out: [-0.25, 0.1], ice: true, sink: 0.5, tones: ['#c8ecfb', '#8fd4f2', '#eefaff'], solid: [[0, 0, 1.5, 1.5, 0.25], [1.5, 0.7, 0.9, 1, -0.3], [-1.3, 0.8, 0.8, 0.8, 0.5]].map(([x, z, r, h, t], i) => paint(new THREE.DodecahedronGeometry(r, 0).rotateY(i * 2).rotateZ(t).scale(1, h / r, 0.85).translate(x, h * 0.55, z), '#ffffff', (y) => 0.72 + 0.16 * y)) }),
  surfboards: () => ({ out: [0.05, 0.45], tones: ['#ffffff'], solid: [[-1.3, '#ff5a3c', 2.9], [-0.45, '#ffd23a', 3.3], [0.45, '#2fb4d0', 2.7], [1.3, '#ff8ab0', 3.1]].flatMap(([x, c, h], i) => [paint(ball(1).scale(0.38, h / 2, 0.1).rotateX(-0.16).translate(x, h / 2, 0), c), paint(box(0.08, h * 0.9, 0.24).rotateX(-0.16).translate(x, h / 2, 0), i % 2 ? '#ffffff' : '#fff3cf')]).concat([paint(box(3.8, 0.14, 0.14, 0, 1.3, -0.5), '#7a5234'), ...[-1.8, 1.8].map((x) => paint(box(0.14, 1.5, 0.14, x, 0.7, -0.5), '#7a5234'))]) }),
  tiki: () => ({ out: [0.03, 0.3], tones: ['#ffffff', '#ffe0c0'], solid: [paint(cyl(0.72, 0.8, 3.6, 9, 0, 1.8, 0), '#7a4a2a'), paint(box(1.5, 0.36, 0.5, 0, 2.95, 0.56), '#4a2a18'), paint(box(0.3, 1, 0.5, 0, 2.3, 0.72), '#5c351f'), paint(box(1.15, 0.7, 0.3, 0, 1.25, 0.72), '#f4e6c4'), paint(box(1.2, 0.1, 0.34, 0, 1.25, 0.74), '#4a2a18'), ...[-0.3, 0, 0.3].map((x) => paint(box(0.07, 0.7, 0.34, x, 1.25, 0.74), '#4a2a18')), ...[0, 1, 2, 3, 4].map((i) => paint(cone(0.26, 1.3, 4).rotateZ((i - 2) * -0.3).translate((i - 2) * 0.33, 4.1 - Math.abs(i - 2) * 0.12, 0), i % 2 ? '#d8402c' : '#e8b03a')), ...[-2, 2].map((x) => paint(cyl(0.07, 0.09, 3.2, 5, x, 1.6, 0.3), '#8a6238'))], glow: [...[-0.38, 0.38].map((x) => paint(ball(0.17, x, 2.62, 0.72), '#ffb43a')), ...[-2, 2].map((x) => paint(cone(0.24, 0.8, 6, x, 3.6, 0.3), '#ff9a2a'))] }),
  outrigger: () => ({ out: [-0.16, 0.04], along: true, double: true, sink: 0.1, tones: ['#ffffff', '#ffe0a8', '#ffc4a8'], solid: [paint(new THREE.SphereGeometry(1, 12, 5, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(4.8, 0.8, 0.55).translate(0, 0.85, 0), '#c8402c'), paint(box(8.6, 0.14, 0.9, 0, 0.9, 0), '#f6e8c8'), paint(new THREE.CapsuleGeometry(0.17, 4.6, 2, 6).rotateZ(Math.PI / 2).translate(0, 0.35, 2.3), '#f2c03a'), ...[-1.5, 1.5].map((x) => paint(bar([x, 1, -0.3], [x, 0.45, 2.3], 0.07, 5), '#7a5234')), ...[-2, 0, 2].map((x) => paint(box(0.3, 0.1, 0.9, x, 1, 0), '#7a5234'))] }),
  gum: () => ({ out: [0.1, 1], sink: 0.3, tones: ['#ffffff', '#e6ecd0', '#cfdcc8'], solid: [paint(bar([0, 0, 0], [0.35, 3.2, 0], 0.27, 6, 0.17), '#e6dccb'), paint(bar([0.3, 3, 0], [1.6, 5, 0.4], 0.14, 5, 0.07), '#d8c8b4'), paint(bar([0.3, 2.6, 0], [-1.3, 4.7, -0.4], 0.14, 5, 0.07), '#e6dccb'), ...[[1.7, 5.3, 0.4, 1.25], [0.3, 5.9, -0.2, 1.1], [-1.4, 5, -0.4, 1.2], [0.5, 4.8, 1.2, 0.85]].map(([x, y, z, r]) => paint(new THREE.IcosahedronGeometry(r, 1).scale(1.15, 0.58, 1).translate(x, y, z), '#7f9a68', (q) => 0.3 + 0.12 * q))] }),
  yacht: () => ({ out: [-0.42, -0.18], along: true, double: true, sink: 0.2, tones: ['#ffffff', '#ffffff', '#ffd8c8', '#cfe6ff'], solid: [paint(new THREE.SphereGeometry(1, 12, 5, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(3.6, 1, 1).translate(0, 0.95, 0), '#ffffff'), paint(box(6.4, 0.14, 1.5, 0, 0.95, 0), '#d8b888'), paint(box(2.2, 0.55, 1, -0.2, 1.3, 0), '#f4f6f6'), paint(cyl(0.05, 0.07, 8, 5, 0.5, 5, 0), '#d8dcde'), ...[[[0.4, 1.9, 0], [0.4, 8.7, 0], [-3, 1.9, 0.5]], [[0.7, 1.5, 0], [0.6, 8, 0], [3.3, 1.3, -0.4]]].map((t) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(t.flat(), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 0, 1, 1, 0], 2)); g.computeVertexNormals(); return paint(g, '#fdfcf6'); })] }),
  birch: () => ({ out: [0.05, 1], sink: 0.2, tones: ['#ffffff', '#e8f4b8', '#f4e08a'], solid: [[0, 0, 5], [0.9, 0.5, 4.1]].flatMap(([x, z, h]) => [paint(bar([x, 0, z], [x + 0.2, h, z], 0.14, 6, 0.06), '#f2efe6'), ...[0.22, 0.4, 0.58].map((u) => paint(cyl(0.15 - 0.05 * u, 0.15 - 0.05 * u, 0.13, 6, x + 0.2 * u, h * u, z), '#3a3632')), ...[[0, 0.98, 0.95], [0.5, 0.76, 0.75], [-0.5, 0.7, 0.72]].map(([a, v, r]) => paint(new THREE.IcosahedronGeometry(r, 1).scale(0.9, 1.15, 0.9).translate(x + a, h * v, z), '#86ad4e', (q) => 0.45 + 0.1 * q))]) }),
  faering: () => ({ out: [-0.14, 0.04], along: true, double: true, sink: 0.1, tones: ['#ffffff', '#ffe8c8'], solid: [paint((() => { const g = new THREE.SphereGeometry(1, 14, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(3.6, 0.85, 0.95), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + 0.85 + 0.85 * (Math.abs(p.getX(i)) / 3.6) ** 3); g.computeVertexNormals(); return g; })(), '#b0743f'), ...[-1.3, 0.2, 1.6].map((x) => paint(box(0.34, 0.1, 1.5, x, 0.75, 0), '#e0b878')), ...[-1, 1].map((e) => paint(bar([-0.4, 0.9, e * 0.7], [-1, 0.2, e * 3], 0.05, 4), '#e8d2a0')), paint(box(0.6, 0.45, 0.6, 2.4, 0.8, 0), '#c23a2c')] }),
  boathouse: () => ({ out: [0.3, 0.7], tones: ['#ffffff', '#ffe2b0', '#ffd0c4'], sink: 0.3, solid: [paint(box(5, 3, 7, 0, 1.5, -1), '#b8382c'), ...[-1, 1].map((e) => paint(box(3.5, 0.3, 7.8).rotateZ(-e * 0.72).translate(e * 1.4, 4, -1), '#4f5250')), paint(cone(2.5, 2.2, 3).rotateY(Math.PI / 6).scale(1.15, 1, 0.1).translate(0, 3.9, 2.45), '#b8382c'), paint(box(2.6, 2.5, 0.14, 0, 1.25, 2.55), '#2f2826'), ...[-1.4, 1.4].map((x) => paint(box(0.24, 2.7, 0.2, x, 1.35, 2.6), '#fbf6ea')), paint(box(3.1, 0.24, 0.2, 0, 2.65, 2.6), '#fbf6ea'), paint(box(2.2, 0.14, 4, 0, 0.2, 4.3).rotateX(0), '#9a7a58')] }),
};
/** Half a rusted ship, bow at +x. */
function hull(tone = '#7d4a34') {
  const S = [[-13, 3.2], [-8, 3.8], [-1, 3.9], [6, 3], [11, 1.2], [14, 0.1]], pos = []; const P = ([x, w], side, up) => [x + (up ? (x > 5 ? 1.8 : 0) : 0), up ? 6.6 + (x > 5 ? (x - 5) * 0.16 : 0) : 0, side * w * (up ? 1 : 0.62)];
  const quad = (a, b, c, d) => pos.push(...a, ...b, ...c, ...b, ...d, ...c);
  for (let i = 0; i + 1 < S.length; i++) { for (const s of [-1, 1]) quad(P(S[i], s, 0), P(S[i + 1], s, 0), P(S[i], s, 1), P(S[i + 1], s, 1)); quad(P(S[i], -1, 1), P(S[i + 1], -1, 1), P(S[i], 1, 1), P(S[i + 1], 1, 1)); }
  quad(P(S[0], -1, 0), P(S[0], 1, 0), P(S[0], -1, 1), P(S[0], 1, 1));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  return [paint(g, tone, (y) => (y < 2.6 ? 0.55 : 1))];
}

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), Z = new THREE.Vector3();
const at = (x, y, z, ry, k, ky = k, rz = 0) => M.compose(V.set(x, y, z), Q.setFromEuler(E.set(0, ry, rz, 'YXZ')), Z.set(k, ky, k)).clone();

/** Puts a course's kit on its coast, builds the gateways of its hidden paths, and keeps what moves about them moving. */
export class Dressing {
  constructor(world, shore) {
    this.world = world; this.track = world.track; this.shore = shore; this.feet = []; this.gates = []; this.sheets = []; this.carry = 0; this.count = 0;
    this.rand = rng(world.theme.seed + 2300); this.mats = {};
    for (const row of shore.theme.kit) this._row(...row);
    for (const c of this.track.shortcuts) this._gate(c);
  }
  _std(double, ice) {
    return (this.mats[`${double}${ice}`] ||= new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: ice ? 0.22 : 0.78, side: double ? THREE.DoubleSide : THREE.FrontSide, ...(ice ? { emissive: '#2b86c8', emissiveIntensity: 0.2 } : {}) }));
  }
  get _bright() { const { night, biome } = this.world.theme; return night ? 1.9 : biome === 'arctic' ? 1.5 : 1.15; }
  _lamp() { return (this.mats.glow ||= new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })); }

  /** One kind of piece all along the coast, on both sides. */
  _row(kind, every, chance, small, big) {
    const { track: T, rand, world } = this, def = PIECE[kind](), list = [], lamps = [], span = T.last - T.first, ground = world.banks?.ground; if (!ground) return;
    for (const side of [-1, 1]) for (let d = every * (0.3 + 0.4 * rand()); d < span - 10; d += every * (0.8 + 0.4 * rand())) {
      const roll = rand(), u = lerp(...def.out, rand()), k = lerp(small, big, rand()), jig = rand() - 0.5, tone = rand(), s = T.first + d; if (roll > chance) continue;
      const p = ground(s, side, u); if (!p) continue;
      const near = T.at(s, 0, {}), face = def.along ? near.yaw + (side > 0 ? -Math.PI / 2 : Math.PI / 2) : Math.atan2(near.x - p.x, near.z - p.z) + (def.rock || def.ice ? jig * 6 : jig * 0.5);
      const tall = def.tall ? k * lerp(...def.tall, tone) : k, m = at(p.x, p.y - (def.sink || 0) * (def.rock ? 0.6 * k : k), p.z, face, k, tall, (def.tilt || 0) * (jig < 0 ? -1 : 1));
      const c = new THREE.Color(def.rock ? def.tint || this._stone(s) : def.tones ? def.tones[Math.floor(tone * def.tones.length)] : '#ffffff').multiplyScalar(def.rock ? 0.75 + 0.5 * roll / chance : 1);
      list.push({ m, c }); if (def.glow) lamps.push({ m, c: lit(def.lamps ? def.lamps[Math.floor(d / 90) % def.lamps.length] : '#ffffff', this._bright) });
    }
    this.count += list.length;
    if (def.rock) { const g = world._rockGeo(def.rock, 0.26, 1); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3)); g.deleteAttribute('uv'); world._scatter(g, world.stone(), list, {}); return; }
    world._scatter(join(def.solid), this._std(!!def.double, !!def.ice), list, { quiet: !!def.quiet });
    if (def.glow) world._scatter(join(def.glow), this._lamp(), lamps, { quiet: true });
  }
  /** The ground's own rock at s. */
  _stone(s) { const own = this.world.stages?.look(s)?.rock; return own ? own.clone().multiplyScalar(1.2) : this.world.tones.rock; }

  // ---- hidden paths ----
  /** The gateway at the mouth, just past the boards, and a lesser one where the path comes out. All of it is in one mesh per finish. */
  _gate(c) {
    const { track: T, world } = this, kind = this.shore.theme.gate, solid = [], ice = [], glow = [], root = new THREE.Group(), p = {}, q = {};
    const frame = (s, last) => {
      T.at(s, c.side * c.centre(s), p); T.at(s + 3, c.side * c.centre(s + 3), q); const yaw = Math.atan2(q.x - p.x, q.z - p.z), y = T.heightAt(s), w = c.hw + 1.4, o = { solid: [], ice: [], glow: [] };
      this[`_${kind}`](o, w, last); const m = new THREE.Matrix4().makeRotationY(yaw).setPosition(p.x, y, p.z);
      for (const g of o.solid) solid.push(g.applyMatrix4(m)); for (const g of o.ice) ice.push(g.applyMatrix4(m)); for (const g of o.glow) glow.push(g.applyMatrix4(m));
      return { x: p.x, y, z: p.z, yaw, w, s };
    };
    const { deep, gap } = { falls: { deep: 1 }, ice: { deep: 4, gap: 6.5 }, dock: { deep: 4, gap: 8 }, wreck: { deep: 5, gap: 5.5 }, mine: { deep: 5, gap: 6 }, torii: { deep: 5, gap: 7 }, basalt: { deep: 2, gap: 6 }, moon: { deep: 4, gap: 8 }, catacomb: { deep: 5, gap: 6 }, sighs: { deep: 3, gap: 9 }, slot: { deep: 6, gap: 5.5 }, whalebone: { deep: 7, gap: 5 }, lavatube: { deep: 6, gap: 5.5 }, wharf: { deep: 6, gap: 7 }, troll: { deep: 4, gap: 7.5 } }[kind];
    const from = c.mouth + 11, room = c.exit - from - 24, step = Math.min(gap || 1, room / deep), mouth = frame(from, false); for (let i = 1; i < deep; i++) if (step > 2.5) frame(from + i * step, false);
    frame(Math.max(from + 12, c.exit - 7), true);
    // Two floating lamps on the way there, close together: the only pair on the water that nobody explains.
    for (const [d, r] of [[46, 0.5], [22, 0.62]]) { const s = c.s0 - d, a = T.at(s, c.side * (T.bank(s, c.side) + 1.2), {}); solid.push(paint(cyl(0.7, 0.85, 0.6, 10, a.x, a.y + 0.15, a.z), '#3a4048'), paint(cyl(0.08, 0.1, 1.6, 6, a.x, a.y + 1, a.z), '#3a4048')); glow.push(paint(new THREE.SphereGeometry(r, 10, 7).translate(a.x, a.y + 2, a.z), kind === 'ice' || kind === 'dock' ? '#7af0ff' : '#ffc46a')); }
    const put = (list, mat, shade) => { if (!list.length) return; const m = new THREE.Mesh(join(list), mat); m.userData.quiet = !shade; root.add(m); };
    put(solid, this._std(true, false), true); put(ice, this._std(true, true), true); put(glow, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, color: lit('#ffffff', this._bright) }), false);
    if (kind === 'falls') this._curtain(root, mouth, '#dff7ff', 0.62);
    world.scene.add(root); world.stages?.keep(root, { center: mouth, radius: c.len }); this.gates.push({ c, mouth, kind });
  }
  /** A natural arch, stone by stone: radius w, open below. */
  _arch(w, tones, { rise = 1.05, thick = 3.2, rows = 2, n = 15, sides = 6 } = {}) {
    const { rand } = this, out = [];
    for (let r = 0; r < rows; r++) for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI, R = w + thick * 0.45, x = Math.cos(a) * R, y = Math.max(-1, Math.sin(a) ** 0.8 * (R * rise + 1.5) - 0.4), k = thick * (0.72 + 0.3 * rand() + 0.25 * Math.abs(Math.cos(a))); out.push(paint(new THREE.DodecahedronGeometry(k * 0.86, 0).rotateY(rand() * 6).scale(1, 0.95, 1.1).translate(x, y + k * 0.1, (r - (rows - 1) / 2) * thick * 1.05), tones[Math.floor(rand() * tones.length)], () => 1)); }
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) out.push(paint(cyl(thick * 0.6, thick * 0.95, 7, sides).rotateY(rand() * 3).translate(s * (w + thick * (0.55 + i * 0.4)), -1, (i - 1) * thick * 0.9), tones[i % tones.length]));
    return out;
  }
  _tones() { const s = new THREE.Color(this._stone(this.track.shortcuts[0]?.s0 || 0)); return [1.1, 0.88, 1.28].map((k) => s.clone().multiplyScalar(k)); }
  _falls(o, w) { o.solid.push(...this._arch(w, this._tones(), { thick: 3.6, rise: 1.0 })); const { rand } = this; for (let i = 0; i < 9; i++) { const a = 0.35 + (i / 8) * 2.44; o.solid.push(paint(ball(1.2 + rand(), Math.cos(a) * (w + 2), Math.sin(a) * (w + 4.4) + 0.6, (rand() - 0.5) * 3, 0.6), ['#3f8a35', '#5b9c3a', '#2f6f3a'][i % 3])); } }
  _ice(o, w, last) {
    for (let i = 0; i <= 12; i++) { const a = (i / 12) * Math.PI, k = 2.2 + this.rand() * 0.9, y = Math.sin(a) * (w + 2.6); o.ice.push(paint(cyl(k * 0.7, k, 5.2, 5).rotateZ(a - Math.PI / 2 + (this.rand() - 0.5) * 0.3).translate(Math.cos(a) * (w + 2.2), Math.max(-0.5, y), (this.rand() - 0.5) * 2), ['#bfe6fb', '#8accf0', '#e2f5ff'][i % 3])); if (i > 2 && i < 10) o.ice.push(paint(cone(0.42, 2.2 + this.rand() * 1.4, 5).rotateX(Math.PI).translate(Math.cos(a) * (w - 0.3), Math.max(5.6, Math.sin(a) * (w + 0.4)), 0), '#d8f2ff')); }
    if (!last) for (const s of [-1, 1]) o.glow.push(paint(ball(0.5, s * (w - 0.1), 1.8, 1, 1.6), '#4fd2ff'));
  }
  _dock(o, w, last) {
    for (const s of [-1, 1]) { o.solid.push(paint(box(1.3, 14, 1.3, s * (w + 0.6), 3, 0), '#2a3348')); o.glow.push(paint(box(0.18, 8.4, 0.3, s * (w - 0.12), 4.4, 0), last ? '#36f2a0' : '#ff3fae')); }
    o.solid.push(paint(box(w * 2 + 3, 2.5, 2.4, 0, 10.6, 0), last ? '#2f8a66' : '#c8472f'), paint(box(w * 2 + 5, 0.4, 3.4, 0, 9.2, 0), '#1c2333')); o.glow.push(paint(box(w * 2 - 1, 0.16, 0.3, 0, 8.9, 0), '#22d8ff'));
  }
  _wreck(o, w, last) {
    const rust = ['#7d4a34', '#5f3a2b', '#8f5a3c'], N = 9; for (const s of [-1, 1]) for (let i = 0; i < N; i++) { const a = [w * (1.02 - 0.42 * (i / N) ** 2.2), -2 + (i / N) * 12.4], i1 = i + 1, b = [w * (1.02 - 0.42 * (i1 / N) ** 2.2), -2 + (i1 / N) * 12.4]; o.solid.push(paint(bar([s * a[0], a[1], 0], [s * b[0], b[1], 0], 0.42, 4), rust[i % 3])); if (!last && i !== 4 && this.rand() < 0.62) o.solid.push(paint(box(0.16, 1.32, 5, s * (a[0] + b[0]) * 0.5, (a[1] + b[1]) / 2, 2.6), rust[(i + 1) % 3])); }
    o.solid.push(paint(box(w * 1.3, 0.7, 0.7, 0, 10.2, 0), rust[1])); o.glow.push(paint(ball(0.34, 0, 9.5, 0), last ? '#7dffb0' : '#ffb54a'));
  }
  _mine(o, w, last) {
    for (const s of [-1, 1]) { o.solid.push(paint(bar([s * (w + 1.6), -4, 0], [s * (w + 0.1), 10, 0], 0.5, 6), '#7a5233'), paint(bar([s * (w + 0.4), 6.6, 0], [s * (w - 3), 9.8, 0], 0.26), '#5f3f28')); o.glow.push(paint(ball(0.36, s * (w - 1.4), 8.4, 0), '#ffb54a')); }
    o.solid.push(paint(box(w * 2 + 5, 0.95, 0.95, 0, 10.2, 0), '#8a6240'), paint(box(w * 2 + 3, 0.3, 6, 0, 11, 3), '#6d4a30')); if (!last) o.solid.push(paint(box(0.24, 0.3, 6.2, -1.1, 11.4, 3), '#4a4f58'), paint(box(0.24, 0.3, 6.2, 1.1, 11.4, 3), '#4a4f58'));
  }
  _torii(o, w) {
    for (const s of [-1, 1]) o.solid.push(paint(bar([s * (w + 0.9), -4, 0], [s * (w + 0.2), 9.6, 0], 0.62, 10), '#d8412b'), paint(cyl(0.85, 0.95, 1.6, 10, s * (w + 0.8), 0.4, 0), '#1f1c22'));
    o.solid.push(paint(box(w * 2 + 3.4, 0.75, 0.7, 0, 8, 0), '#d8412b'), paint(box(w * 2 + 5.6, 0.8, 1, 0, 9.9, 0), '#d8412b'), paint(box(w * 2 + 6.8, 0.42, 1.4, 0, 10.5, 0), '#1f1c22'), paint(box(1.6, 1.4, 0.3, 0, 8.95, 0), '#1f1c22')); for (const s of [-1, 1]) o.glow.push(paint(new THREE.SphereGeometry(0.55, 10, 7).scale(1, 1.25, 1).translate(s * (w - 1.4), 6.9, 0), '#ff9a58'));
  }
  /** A whitewashed wall under tiles with a round opening, as in a Chinese garden. */
  _moon(o, w, last) {
    const N = 20, r = w + 0.5, wall = '#efe6d2', tile = '#3f5a58'; for (let i = 0; i < N; i++) { const a0 = (i / N) * Math.PI, a1 = ((i + 1) / N) * Math.PI, x0 = Math.cos(a0) * r, x1 = Math.cos(a1) * r, y = Math.min(Math.sin(a0), Math.sin(a1)) * r * 0.92, top = r + 3.2; o.solid.push(paint(box(Math.abs(x0 - x1) + 0.02, top - y, 1.6, (x0 + x1) / 2, (top + y) / 2, 0), wall)); o.solid.push(paint(bar([x0, Math.sin(a0) * r * 0.92, 0], [x1, Math.sin(a1) * r * 0.92, 0], 1, 6), '#a8362a')); }
    for (const s of [-1, 1]) { o.solid.push(paint(box(4, r + 8, 1.6, s * (r + 2), r / 2 - 0.8, 0), wall)); if (!last) o.glow.push(paint(new THREE.SphereGeometry(0.6, 10, 7).scale(1, 1.25, 1).translate(s * (w - 1.6), w * 0.62 + 1, -1.3), '#ff6a3c')); }
    o.solid.push(paint(box(r * 2 + 9, 0.5, 3.4, 0, r + 3.4, 0), tile), paint(box(r * 2 + 8, 0.6, 1.9, 0, r + 3.9, 0), tile), paint(box(r * 2 + 8.4, 0.4, 0.7, 0, r + 4.4, 0), '#2b3f3e'));
  }
  /** A vault of old masonry with lamps in niches, the way down under Paris. */
  _catacomb(o, w, last) {
    const tone = ['#b8ab90', '#a3967c', '#c9bda2'], N = 13, r = w + 0.6; for (let i = 0; i < N; i++) { const a = ((i + 0.5) / N) * Math.PI; o.solid.push(paint(box(2.5, (Math.PI * (r + 1.2)) / N + 0.1, 2.6).rotateZ(a).translate(Math.cos(a) * (r + 1.2), Math.sin(a) * (r + 1.2) * 0.94, 0), i === 6 ? '#d8cdb4' : tone[i % 3])); }
    for (const s of [-1, 1]) { o.solid.push(paint(box(3.4, 8, 2.8, s * (r + 1.5), -3.4, 0), tone[1]), paint(box(5, 1, 3.6, s * (r + 1.5), 0.8, 0), tone[2])); o.glow.push(paint(ball(0.4, s * (w - 0.2), 3.4, -0.8, 1.3), '#ffc46a')); }
    if (!last) o.solid.push(paint(ball(0.9, 0, r * 0.94 + 2.4, -1.3), '#efe6d0'), paint(box(0.8, 0.5, 0.7, 0, r * 0.94 + 1.5, -1.4), '#efe6d0'));
  }
  /** The covered white bridge between the palace and the prison: barred windows over a low arch. */
  _sighs(o, w, last) {
    const r = w + 0.5, N = 12, white = '#f1e9da', grey = '#cfc4b0'; for (const s of [-1, 1]) o.solid.push(paint(box(3.2, 22, 4.6, s * (r + 1.7), 4, 0), last ? '#c98b72' : '#d9a184'), paint(box(3.6, 0.6, 5, s * (r + 1.7), 8.2, 0), white), paint(box(3.8, 0.5, 5.2, s * (r + 1.7), 15, 0), white), paint(new THREE.ConeGeometry(3.6, 2.2, 4).rotateY(Math.PI / 4).scale(0.85, 1, 1.15).translate(s * (r + 1.7), 16.2, 0), '#c0603f'));
    for (const s of [-1, 1]) for (const y of [4.8, 11.6]) o.solid.push(paint(box(3.5, 3.4, 1.9, s * (r + 1.7), y, 0), white), paint(box(3.6, 2.9, 1.3, s * (r + 1.7), y, 0), '#3b3f48'), paint(box(1.6, 3.4, 4.9, s * (r + 1.7), y, 0), white), paint(box(1.1, 2.9, 5, s * (r + 1.7), y, 0), '#3b3f48'));
    for (let i = 0; i < N; i++) { const u = ((i + 0.5) / N) * 2 - 1, y = 7.4 + 2.5 * Math.sqrt(1 - u * u * 0.9); o.solid.push(paint(box((r * 2) / N + 0.05, 11.4 - y, 3.4, u * r, (11.4 + y) / 2, 0), i % 2 ? white : grey)); }
    o.solid.push(paint(box(r * 2, 3.6, 3.2, 0, 13.1, 0), white), paint(box(r * 2 + 0.8, 0.4, 4, 0, 11.4, 0), grey), paint(box(r * 2 + 0.8, 0.5, 4, 0, 15, 0), grey)); for (let i = 0; i < 9; i++) { const u = ((i + 0.5) / 9) * 2 - 1; o.solid.push(paint(box((r * 2) / 9 + 0.05, 1.5 * Math.cos(u * 1.2) + 0.2, 2.8, u * r, 15.2 + 0.75 * Math.cos(u * 1.2), 0), white)); }
    for (const s of [-1, 1]) for (const z of [-1.64, 1.64]) { o.solid.push(paint(box(2.2, 1.9, 0.1, s * r * 0.42, 13.2, z), '#3b3f48')); for (const q of [-0.6, 0, 0.6]) o.solid.push(paint(box(0.12, 1.9, 0.18, s * r * 0.42 + q, 13.2, z), white)); }
    for (const s of [-1, 1]) o.glow.push(paint(ball(0.4, s * (w - 0.5), 5.4, -2, 1.3), '#ffd28a'));
  }
  /** Walls of wind-carved sandstone that lean together over the water. */
  _slot(o, w) {
    const tone = ['#c8643a', '#e08a4c', '#b04e34', '#eea868'], { rand } = this, twist = rand() * 6; for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { const y = -2 + i * 2, lean = (i / 9) ** 1.8 * w * 0.86 + 0.5 * Math.sin(i * 1.1 + twist + s); o.solid.push(paint(cyl(2.6, 2.9, 2.3, 9).rotateY(rand() * 3).scale(1.15, 1, 1.25).translate(s * (w + 2.9 - Math.min(lean, Math.max(0, i - 3) * 0.95)), y, 0), tone[i % 4])); }
    o.glow.push(paint(ball(0.35, w - 0.4, 3, -1.6, 1.2), '#ffc46a'));
  }
  /** Under the ribs of a whale that came ashore long ago. The skull hangs over the way out. */
  _whalebone(o, w, last) {
    const r = w + 1.4, N = 8, bone = ['#f1ead8', '#ddd3bd', '#fbf7ea']; for (const s of [-1, 1]) for (let i = 0; i < N; i++) { const p = (k) => { const a = (k / N) * Math.PI * 0.5; return [s * (Math.cos(a) * r + 0.9 * Math.sin(a * 2)), Math.sin(a) * (r + 2.6) - 1.5 * (1 - k / N), 0.8 * Math.sin(a * 2)]; }; o.solid.push(paint(bar(p(i), p(i + 1.06), 0.62 - 0.03 * i, 6, 0.58 - 0.03 * i), bone[i % 3])); }
    o.solid.push(paint(ball(1.35, 0, r + 2.9, 0, 0.8), bone[2]), paint(box(0.5, 2, 1.1, 0, r + 4.2, 0), bone[1]), paint(box(3.2, 0.4, 0.9, 0, r + 3, 0), bone[1]), paint(cyl(0.7, 0.7, 5, 7).rotateX(Math.PI / 2).translate(0, r + 2.7, 2.4), bone[1])); for (const s of [-1, 1]) o.solid.push(paint(cyl(1, 1.5, 6, 7, s * (r + 0.1), -3.6, 0), '#3b3a42'));
    for (const s of [-1, 1]) o.glow.push(paint(ball(0.36, s * (w - 0.4), 3.2, -0.9, 1.3), last ? '#ffd28a' : '#8fffd0'));
  }
  /** A tunnel a river of lava left behind: a skin of black rock, still hot in the cracks. */
  _lavatube(o, w, last) {
    const { rand } = this, tone = ['#3a3032', '#2a2427', '#4c3a36'], r = w + 2, N = 11; for (let i = 0; i <= N; i++) { const a = (i / N) * Math.PI, k = 2.1 + rand() * 0.7; o.solid.push(paint(new THREE.DodecahedronGeometry(k, 0).rotateY(i * 1.3).scale(1, 1, 1.45).translate(Math.cos(a) * (r + k * 0.5), Math.sin(a) * (r + k * 0.4) * 0.92, (rand() - 0.5) * 1.4), tone[i % 3])); } for (const s of [-1, 1]) o.solid.push(paint(cyl(2.6, 3.4, 8, 8, s * (r + 1.8), -3.6, 0), tone[1]));
    for (let i = 1; i < 8; i++) { const a = (i / 8) * Math.PI + 0.1, b = a + 0.26, q = r - 0.1; if (i % 3) o.glow.push(paint(bar([Math.cos(a) * q, Math.sin(a) * q * 0.92, -2.3], [Math.cos(b) * (q + 0.6), Math.sin(b) * (q + 0.6) * 0.92, -2.3], 0.17, 4), i % 2 ? '#ff6a1c' : '#ffb43a')); } if (!last) for (const x of [-2.2, 0.8, 2.6]) o.solid.push(paint(new THREE.ConeGeometry(0.4, 1.8, 6).rotateX(Math.PI).translate(x, r * 0.86, -0.6), tone[0]));
  }
  /** Under an old finger wharf: piles on both hands, planks overhead, and the gable of the shed at its end. */
  _wharf(o, w, last) {
    const y = 9.4, wood = '#8a6f56', dark = '#5f4b3c'; for (const s of [-1, 1]) { for (const q of [0.9, 3.6]) o.solid.push(paint(cyl(0.48, 0.55, 18, 8, s * (w + q), y - 9, 0), q > 1 ? dark : wood), paint(cyl(0.62, 0.66, 1.5, 8, s * (w + q), 0.6, 0), '#47604a')); o.solid.push(paint(bar([s * (w + 0.9), 4.2, 0], [s * (w - 1.8), y, 0], 0.26, 5), wood), paint(bar([s * (w + 0.9), 1, 0.5], [s * (w + 3.6), 7, 0.5], 0.2, 5), dark)); o.glow.push(paint(ball(0.36, s * (w - 0.7), 6.2, -0.8, 1.3), '#ffe0a0')); }
    o.solid.push(paint(box(w * 2 + 10, 0.9, 1.1, 0, y, 0), dark)); for (let z = -3; z <= 3; z += 1.5) o.solid.push(paint(box(w * 2 + 10, 0.34, 1.34, 0, y + 0.65, z), (z / 1.5) % 2 ? '#a88c6e' : '#96795c'));
    if (!last) { o.solid.push(paint(box(w * 2 + 5, 5.4, 4, 0, y + 3.5, 0.8), '#3f7f8c'), paint(new THREE.CylinderGeometry(1, 1, 5, 3).rotateX(-Math.PI / 2).scale((w * 2 + 7) / 1.732, 2.4, 1).translate(0, y + 7.3, 0.8), '#e8e2d2')); for (let i = -2; i <= 2; i++) o.solid.push(paint(box(1.7, 2.4, 0.2, i * 2.6, y + 3.6, -1.3), '#f6f2e6'), paint(box(1.3, 2, 0.24, i * 2.6, y + 3.6, -1.34), '#34505c')); }
  }
  /** Two trolls that the sun caught, still holding up the lintel. */
  _troll(o, w, last) {
    const { rand } = this, tone = ['#7a7f78', '#686d68', '#8b9087'], moss = '#62844a', rock = (r, x, y, z, k = 1) => new THREE.DodecahedronGeometry(r, 0).rotateY(rand() * 6).scale(1, k, 0.9).translate(x, y, z); for (const s of [-1, 1]) { const x = s * (w + 3); o.solid.push(paint(cyl(2.4, 3, 9, 7, x, -3.5, 0), tone[1]), paint(rock(2.9, x, 2.6, 0, 1.2), tone[0]), paint(rock(2.3, x, 6, 0, 1), tone[2]), paint(rock(1.9, x - s * 0.3, 8.9, -0.5, 1), tone[0]), paint(rock(1.9, x, 10.3, 0.2, 0.45), moss), paint(rock(1.6, x + s * 1.2, 7.4, 0, 0.5), moss), paint(new THREE.ConeGeometry(0.62, 2, 6).rotateX(-Math.PI / 2).translate(x - s * 0.5, 8.7, -2.7), tone[1]), paint(bar([x - s * 1, 6.4, -0.6], [x - s * 2.3, 9.4, -0.6], 0.72, 6), tone[2]), paint(box(1.7, 0.3, 0.5, x - s * 0.4, 7.7, -2), '#3f443f')); for (const e of [-0.55, 0.55]) if (!last) o.glow.push(paint(ball(0.24, x - s * 0.4 + e, 9.4, -2.1), '#ffe27a')); }
    const N = 7; for (let i = 0; i < N; i++) { const u = ((i + 0.5) / N) * 2 - 1; o.solid.push(paint(rock(1.75, u * (w + 2), 11.3 + 0.7 * (1 - u * u), 0, 0.75), tone[i % 3]), paint(rock(1.5, u * (w + 2), 12.5 + 0.7 * (1 - u * u), 0.1, 0.42), moss)); }
  }
  _basalt(o, w, last) {
    const tone = this._tones(), { rand } = this; for (let r = 0; r < 2; r++) for (let i = 0; i <= 18; i++) { const u = (i / 18) * 2 - 1, x = u * (w + 3), up = (w + 2.4) * Math.sqrt(Math.max(0, 1 - Math.abs(u) ** 3.6)), end = Math.abs(u) > 0.86, h = end ? up + 9 : 3.6 + 3 * Math.abs(u) ** 3 + rand() * 1.6; o.solid.push(paint(cyl(1.05, 1.05, h, 6, x, end ? h / 2 - 5 : up + h / 2 - 0.6, (r - 0.5) * 1.9 + (i % 2) * 0.8), tone[Math.floor(rand() * 3)])); }
    if (!last) for (const s of [-1, 1]) o.glow.push(paint(box(0.7, 9, 0.5, s * (w + 1.1), 3.4, -2.2), '#ff6a1c'), paint(box(0.3, 9.2, 0.55, s * (w + 1), 3.4, -2.25), '#ffd04a'));
  }
  /** Water pouring off an arch, with a gap in the middle wide enough to see the way through. */
  _curtain(root, p, color, opacity) {
    const c = document.createElement('canvas'); c.width = 128; c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, 128, 128); for (let i = 0; i < 150; i++) { x.fillStyle = `rgba(255,255,255,${0.05 + this.rand() * 0.28})`; const a = this.rand() * 128, y = this.rand() * 128, h = 20 + this.rand() * 80, w = 1 + this.rand() * 4; x.fillRect(a, y, w, h); x.fillRect(a, y - 128, w, h); }
    const map = new THREE.CanvasTexture(c); map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(1.4, 1); this.sheets.push(map);
    const bits = []; for (const s of [-1, 1]) { const g = new THREE.PlaneGeometry(p.w * 0.72, 11, 6, 6).translate(s * p.w * 0.62, 5, -1.9), q = g.attributes.position; for (let i = 0; i < q.count; i++) { const e = clamp((Math.abs(q.getX(i)) - p.w * 0.26) / (p.w * 0.74), 0, 1), top = Math.cos(e * 1.25) * (p.w + 0.6); q.setY(i, Math.min(q.getY(i), top)); } bits.push(g); }
    const m = new THREE.Mesh(join(bits), new THREE.MeshBasicMaterial({ alphaMap: map, color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide })); m.position.set(p.x, p.y, p.z); m.rotation.y = p.yaw; m.renderOrder = 4; root.add(m);
  }

  /** Mist and embers at the mouths, when a player is near enough to wonder about them. */
  update(time, dt, boats, particles) {
    for (const m of this.sheets) m.offset.y = (time * 0.75) % 1;
    if (dt <= 0) return; const R = Math.random;
    for (const { mouth: p, kind } of this.gates) {
      if (!boats.some((b) => Math.hypot(b.x - p.x, b.z - p.z) < 190)) continue; const cx = Math.cos(p.yaw), cz = -Math.sin(p.yaw);
      const wet = kind === 'falls', hot = kind === 'basalt'; for (this.carry += dt * (wet ? 26 : 7); this.carry > 1; this.carry--) {
        const s = (R() < 0.5 ? -1 : 1) * p.w * (wet ? 0.3 + R() * 0.65 : 0.8 + R() * 0.3); particles.emit(time, p.x + cx * s, p.y + 0.4, p.z + cz * s, (R() - 0.5) * 3, 1.5 + R() * 3, (R() - 0.5) * 3, 1 + R(), hot ? 0.3 + R() * 0.2 : 1.6 + R() * 2.2, hot ? SPARK_GOLD : wet && R() < 0.4 ? SPRAY : MIST);
      }
    }
  }
}
