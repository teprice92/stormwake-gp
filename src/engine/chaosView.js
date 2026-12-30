import * as THREE from 'three';
import { BoatView } from './boatView.js';
import { bodyMaterial } from './boatModel.js';
import { liveryTexture } from './boatLivery.js';
import { box, sides } from './boatShapes.js';
import { skin, half, oval, tube, foil, prim, nameBoard, finish, merge, LAMP, SELF, GRIP } from './boatGeo.js';
import { hugMaterial } from './water.js';
import { plainDepth } from './glsl.js';
import { modelFor } from './models.js';
import { SWELL } from './chaos.js';
import { waveHeight } from './waves.js';
import { SPRAY, MIST, DROP } from './particles.js';
import { smooth } from './util.js';

const R = Math.random, DEPTH = plainDepth();
const COLS = [-2.4, -1.5, -0.75, 0, 0.75, 1.5, 2.4];            // across a ridge, in units of its sharpness
const PATCH = 22;                                              // steps along a warning lane
const LANE = { police: '#3f7bff', tour: '#ffc24a', creature: '#ff5a3c' };

// ---- models ----
const still = (o) => ({ lift: 0, trim: 0, deploy: 0, burn: 0, jets: [], cues: [], update() {}, ...o });

let cutter;
/** A harbour patrol cutter at racing-boat size, so it can wear a livery: deep-V hull with a rubbing collar, raked pilothouse with glass all round,
 *  radar arch with its dome and aerials, light bar, searchlight, boarding platform and a pair of outboards. */
function patrolShape() {
  if (cutter) return cutter;
  const paint = finish('#ffffff', 0.05, 0.3, 1), under = finish('#0b1d44', 0, 0.45, 0.6), navy = finish('#12357f', 0.1, 0.32, 1), white = finish('#eef2f7', 0, 0.35, 0.8), deck = finish('#5b6672', 0, 0.85, 0, 0, GRIP), rubber = finish('#15181d', 0, 0.75), glass = finish('#07131f', 0.6, 0.06, 1), steel = finish('#c9d3da', 0.9, 0.25), hot = finish('#ff7a1a', 0, 0.45, 0.4), lamp = finish('#000000', 0, 1, 0, LAMP), sign = finish('#ffffff', 0, 0.5, 0, SELF), out = [];
  // Hull: keel, chine with a spray rail, flared topsides, and a sheer that climbs to the bow.
  const sec = (z, k, c, cy, w, top) => half(z, [[0, k], [c * 0.55, k + (cy - k) * 0.5], [c, cy], [c + 0.05, cy + 0.05], [w, top], [w - 0.1, top + 0.02], [0, top + 0.04]]);
  out.push(skin([sec(-3.4, -0.42, 1.12, -0.02, 1.36, 0.58), sec(-1.6, -0.5, 1.14, 0, 1.44, 0.62), sec(0.6, -0.48, 1.02, 0.06, 1.42, 0.7), sec(2.2, -0.32, 0.68, 0.2, 1.1, 0.84), sec(3.3, 0, 0.26, 0.42, 0.52, 0.98), sec(3.95, 0.5, 0.03, 0.74, 0.06, 1.08)], paint, { creases: [2, 3, 4, 5, 7, 8, 9, 10], along: 5, around: 2, under }));
  out.push(box(2.36, 0.03, 2.1, deck, 0, 0.66, -2.35), box(1.5, 0.03, 1.1, deck, 0, 0.86, 2.0), box(0.62, 0.07, 0.56, white, 0, 0.93, 2.1), box(0.5, 0.02, 0.44, glass, 0, 0.975, 2.1));
  // Pilothouse: a base, a band of glass that leans in, and a roof with an eyebrow over the windscreen.
  const house = (y0, y1, w0, w1, zf0, zf1, zb0, zb1, mat) => { const P = (w, y, z) => [w, y, z], g = new THREE.BufferGeometry(), v = [], q = (a, b, c, d) => v.push(...a, ...b, ...c, ...a, ...c, ...d); const A = P(-w0, y0, zf0), B = P(w0, y0, zf0), C = P(w1, y1, zf1), D = P(-w1, y1, zf1), E = P(-w0, y0, zb0), F = P(w0, y0, zb0), G = P(w1, y1, zb1), H = P(-w1, y1, zb1); q(A, B, C, D); q(F, E, H, G); q(B, F, G, C); q(E, A, D, H); q(D, C, G, H); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((v.length / 3) * 2).fill(0), 2)); g.computeVertexNormals(); return prim(g, mat); };
  out.push(house(0.62, 1.16, 1.0, 0.98, 1.5, 1.34, -1.3, -1.26, white), house(1.16, 1.7, 0.97, 0.82, 1.32, 0.72, -1.24, -1.12, glass), house(1.7, 1.82, 0.92, 0.88, 0.95, 0.86, -1.32, -1.26, white), house(0.98, 1.1, 1.012, 1.006, 1.42, 1.38, -1.31, -1.3, navy));
  out.push(prim(new THREE.BoxGeometry(0.05, 0.62, 0.05), white, 0, 1.43, 1.02, -0.84));
  // Radar arch behind it, with the dome, a bar aerial, two whips and the searchlight on the roof.
  out.push(tube([[-1.06, 0.66, -1.75], [-0.94, 1.75, -1.62], [-0.72, 2.2, -1.5], [0.72, 2.2, -1.5], [0.94, 1.75, -1.62], [1.06, 0.66, -1.75]], 0.075, navy, 30, 8), box(1.3, 0.05, 0.34, navy, 0, 2.28, -1.5), prim(new THREE.SphereGeometry(0.24, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), white, 0.34, 2.33, -1.5, 0, 0, 0, 1, 0.9, 1), prim(new THREE.CylinderGeometry(0.24, 0.24, 0.07, 14), white, 0.34, 2.31, -1.5), prim(new THREE.CylinderGeometry(0.06, 0.08, 0.16, 8), steel, -0.34, 2.38, -1.5), box(0.62, 0.07, 0.1, white, -0.34, 2.49, -1.5, 0, 0.5), prim(new THREE.CylinderGeometry(0.11, 0.09, 0.2, 12), steel, 0, 1.95, 0.62, Math.PI / 2), prim(new THREE.CylinderGeometry(0.09, 0.09, 0.02, 12), lamp, 0, 1.95, 0.73, Math.PI / 2), box(1.24, 0.07, 0.34, rubber, 0, 1.85, 0.05));
  // Engines, platform and what a crew needs.
  out.push(box(2.0, 0.08, 0.5, deck, 0, 0.2, -3.6), nameBoard(1.7, 0.27, 0, 0.42, -3.43, 0, sign), box(0.5, 0.34, 0.7, navy, 0, 0.84, -2.2), prim(new THREE.TorusGeometry(0.2, 0.06, 7, 16), hot, 0, 1.36, -1.335));
  sides((s) => {
    out.push(tube([[s * 1.36, 0.56, -3.4], [s * 1.47, 0.59, -1.6], [s * 1.45, 0.67, 0.6], [s * 1.13, 0.81, 2.2], [s * 0.54, 0.95, 3.32], [0, 1.05, 4.0]], 0.085, rubber, 26, 8));
    const board = nameBoard(1.56, 0.25, 0, 0, 0, 0, sign); board.rotateY((-s * Math.PI) / 2).translate(s * 1.022, 0.8, 0.05); out.push(board);
    for (const z of [-0.5, 0.18]) out.push(box(0.035, 0.6, 0.05, white, s * 0.915, 1.42, z, 0, 0, s * 0.27));
    out.push(tube([[s * 1.2, 0.86, 1.5], [s * 1.12, 1.24, 1.7], [s * 0.72, 1.36, 2.8], [s * 0.05, 1.46, 3.75]], 0.022, steel, 16, 5), tube([[s * 0.72, 0.94, 2.8], [s * 0.72, 1.36, 2.8]], 0.02, steel, 1, 5), tube([[s * 1.3, 0.62, -3.2], [s * 1.28, 1.05, -3.1], [s * 1.28, 1.05, -2.0], [s * 1.3, 0.66, -1.9]], 0.024, steel, 12, 5), tube([[s * 0.9, 1.8, -1.2], [s * 1.02, 3.05, -1.7]], 0.012, rubber, 1, 4));
    out.push(prim(new THREE.CylinderGeometry(0.1, 0.1, 0.42, 9), hot, s * 1.36, 0.36, -2.5), box(0.06, 0.06, 0.12, lamp, s * 0.96, 1.74, 0.5), box(0.2, 0.1, 0.04, lamp, s * 0.98, 0.42, -3.43));
    out.push(skin([oval(-4.12, 0.26, 0.3, s * 0.48, 0.92, 0.5), oval(-3.95, 0.44, 0.5, s * 0.48, 0.92, 0.5), oval(-3.5, 0.46, 0.54, s * 0.48, 0.92, 0.5), oval(-3.3, 0.32, 0.36, s * 0.48, 0.92, 0.5)], navy, { along: 3, around: 2 }), box(0.22, 1.0, 0.3, rubber, s * 0.48, 0.2, -3.78), box(0.46, 0.05, 0.4, white, s * 0.48, 0.78, -3.7));
  });
  return (cutter = merge(out));
}
/** The generated cutter (assets/models, slot boat-patrol) laid over the one above, or null while it isn't there and with ?models=code. The lamps are
 *  never part of it: they flash, so they stay code. BAR: where its light bar sits against that of the code cutter, metres up and forward. */
const BAR = { up: 0.1, on: -0.12 };
let room;
function patrolModel() {
  const { attributes: { position } } = patrolShape(); room ||= new THREE.Box3().setFromBufferAttribute(position);
  return modelFor('boat-patrol', room);
}
const FLASH = [new THREE.Color('#ff1420'), new THREE.Color('#1450ff')], DIM = new THREE.Color('#ffffff');
function police(pass, night) {
  const def = { id: 'chaos-police', name: pass.name, colors: { hull: '#f3f6fa', accent: '#123fb8' } }, map = liveryTexture(def, 0, '5', pass.name.toUpperCase()), light = new THREE.Color('#ff4a5a'), mat = bodyMaterial(map, light, night ? 0.8 : 0.3), group = new THREE.Group(), model = patrolModel(), mesh = model || new THREE.Mesh(patrolShape(), mat);
  mat.uniforms.uLamp.value.set('#fff0d0').multiplyScalar(night ? 2.6 : 1.4); if (!model) { mesh.castShadow = mesh.receiveShadow = true; mesh.customDepthMaterial = DEPTH; }
  group.userData.model = !!model; group.rotation.order = 'YXZ'; group.scale.setScalar(1.5); group.add(mesh);
  // The light bar: three cells a side under clear covers, and a pair of strobes low on the bow and on the arch.
  const cell = new THREE.BoxGeometry(0.17, 0.13, 0.26), pod = new THREE.BoxGeometry(0.15, 0.08, 0.05), glow = new THREE.SphereGeometry(1, 10, 8), lamps = [], junk = [cell, pod, glow];
  sides((s) => { const c = FLASH[s > 0 ? 0 : 1], put = (g, x, y, z, k, o = {}) => { const m = new THREE.MeshBasicMaterial({ fog: false, ...o }), q = new THREE.Mesh(g, m); q.position.set(s * x, y + (model && y > 1.5 && z > 0 ? BAR.up : 0), z + (model && y > 1.5 && z > 0 ? BAR.on : 0)); group.add(q); lamps.push({ m, c, k, s, halo: !!o.transparent, q }); junk.push(m); };
    [0.12, 0.31, 0.5].forEach((x, i) => put(cell, x, 1.94, 0.05, i)); put(pod, 0.44, 0.78, 3.42, 1); put(pod, 0.62, 2.2, -1.68, 0); put(glow, 0.36, 1.98, 0.05, 3, { transparent: true, opacity: 0.2, depthWrite: false, blending: THREE.AdditiveBlending }); });
  const blink = (t) => { for (const l of lamps) { const mine = (t * 2.4 + (l.s > 0 ? 0 : 0.5)) % 1 < 0.5, beat = (t * 14 + l.k * 0.33) % 1 < 0.6; if (l.halo) { l.m.color.copy(l.c); l.m.opacity = mine ? (night ? 0.42 : 0.24) : 0; l.q.scale.set(0.52, 0.34, 0.5); } else l.m.color.copy(l.c).lerp(DIM, mine && beat ? 0.12 : 0).multiplyScalar(mine ? (beat ? 4.5 : 1.1) : 0.16); } };
  blink(0);
  return still({ group, light, blink, dispose() { mat.dispose(); map.dispose(); junk.forEach((o) => o.dispose()); } });
}

let ferry;
/** Two decks, a striped awning and a full load of sightseers. Modelled at racing-boat size, so it can wear a livery. */
function ferryShape() {
  if (ferry) return ferry;
  const paint = finish('#ffffff', 0.05, 0.4, 0.8), under = finish('#7a1f1a', 0, 0.6), white = finish('#f4f1e8', 0, 0.5, 0.4), glass = finish('#0a1824', 0.5, 0.08, 1), trim = finish('#e2632a', 0, 0.45, 0.5), steel = finish('#c9d3da', 0.9, 0.3), lamp = finish('#000000', 0, 1, 0, LAMP), out = [];
  const sec = (z, k, w, y, top) => half(z, [[0, k], [w * 0.7, k + 0.1], [w, y], [w * 1.04, top], [w * 0.9, top + 0.02], [0, top + 0.03]]);
  out.push(skin([sec(-3.7, -0.3, 1.18, 0.1, 0.62), sec(-1.5, -0.4, 1.32, 0.1, 0.62), sec(1.2, -0.38, 1.3, 0.12, 0.7), sec(2.8, -0.22, 0.86, 0.3, 0.86), sec(3.75, 0.2, 0.08, 0.6, 1.02)], paint, { creases: [1, 3, 4, 6, 7, 9], along: 4, around: 2, under }));
  const room = (z, w, h, y) => oval(z, w, h, 0, y, 0.22, 16);
  out.push(skin([room(-3.1, 2.1, 0.78, 1.02), room(1.7, 2.1, 0.78, 1.02), room(2.0, 1.8, 0.7, 1.0)], white, { along: 1, around: 1 }), box(2.4, 0.07, 5.5, trim, 0, 1.44, -0.65), box(1.3, 0.62, 1.0, white, 0, 1.78, 1.25), box(1.16, 0.32, 0.04, glass, 0, 1.86, 1.77, -0.1), box(1.42, 0.06, 1.16, trim, 0, 2.12, 1.25));
  sides((s) => {
    for (let z = -2.7; z < 1.5; z += 0.6) out.push(box(0.03, 0.34, 0.46, glass, s * 1.05, 1.1, z));
    out.push(box(0.03, 0.3, 0.7, glass, s * 0.66, 1.86, 1.25), tube([[s * 1.14, 1.82, -3.3], [s * 1.14, 1.82, 0.7]], 0.025, steel, 2, 5), tube([[s * 1.2, 0.66, -3.6], [s * 1.36, 0.68, -1], [s * 1.3, 0.76, 1.4], [s * 0.6, 0.95, 3]], 0.05, trim, 12, 6), box(0.2, 0.1, 0.04, lamp, s * 0.8, 0.5, -3.72));
    for (const z of [-2.4, 0.2]) out.push(prim(new THREE.TorusGeometry(0.16, 0.055, 6, 14), trim, s * 1.17, 1.66, z, 0, Math.PI / 2));
    for (const z of [-3.2, -1.3, 0.6]) out.push(tube([[s * 1.08, 1.45, z], [s * 1.08, 2.42, z]], 0.03, steel, 1, 5));
  });
  for (let i = 0; i < 9; i++) out.push(box(2.36, 0.05, 0.445, i % 2 ? white : trim, 0, 2.44, -3.1 + i * 0.445));
  const shirts = ['#e8413c', '#2f7fd6', '#f5c23a', '#3fae6a', '#e77ab2', '#f0f0ea'].map((c) => finish(c, 0, 0.8)), skinTone = ['#f0c6a0', '#a86d44', '#6d4430'].map((c) => finish(c, 0, 0.8));
  for (let i = 0; i < 16; i++) { const x = (i % 4 - 1.5) * 0.55, z = -2.9 + Math.floor(i / 4) * 0.95 + (i % 3) * 0.1; out.push(box(0.24, 0.34, 0.18, shirts[(i * 5) % 6], x, 1.66, z), prim(new THREE.SphereGeometry(0.11, 7, 6), skinTone[i % 3], x, 1.94, z)); if (i % 5 === 0) out.push(box(0.07, 0.34, 0.07, skinTone[i % 3], x + 0.16, 2.0, z, 0, 0, -0.5)); }
  const sign = finish('#ffffff', 0, 0.5, 0, SELF), navy = finish('#1d4a6b', 0, 0.4, 0.6);
  out.push(prim(new THREE.CylinderGeometry(0.17, 0.21, 0.62, 12), trim, 0, 2.72, 0.95, -0.14), prim(new THREE.CylinderGeometry(0.178, 0.182, 0.14, 12), white, 0, 2.82, 0.935, -0.14), prim(new THREE.CylinderGeometry(0.12, 0.12, 0.05, 12), navy, 0, 3.04, 0.905, -0.14), box(1.5, 0.04, 1.3, navy, 0, 0.86, 2.55), prim(new THREE.CylinderGeometry(0.02, 0.03, 1.1, 5), steel, 0, 2.68, 1.62), nameBoard(2.0, 0.32, 0, 1.02, -3.13, 0, sign));
  sides((s) => {
    const board = nameBoard(1.7, 0.27, 0, 0, 0, 0, sign); board.rotateY((-s * Math.PI) / 2).translate(s * 1.235, 0.44, -1.4); out.push(board);
    out.push(tube([[s * 1.16, 0.8, 2.0], [s * 0.98, 1.28, 2.2], [s * 0.6, 1.36, 3.0], [0, 1.44, 3.7]], 0.024, steel, 14, 5), prim(new THREE.CylinderGeometry(0.13, 0.13, 0.42, 10), white, s * 0.92, 1.62, 1.35, Math.PI / 2));
    for (let i = 0; i < 8; i++) out.push(prim(new THREE.SphereGeometry(0.045, 6, 5), lamp, s * 1.17, 2.38 - 0.05 * (i % 2), -3.05 + i * 0.5));
    out.push(tube([[0, 3.2, 1.62], [s * 0.6, 2.75, -0.9], [s * 1.1, 2.48, -3.3]], 0.012, steel, 8, 4));
  });
  return (ferry = merge(out));
}
function tour(pass, night) {
  const def = { id: 'chaos-tour', name: pass.name, colors: { hull: '#f7f2e6', accent: '#e2632a' } }, map = liveryTexture(def, 0, '7', pass.name.toUpperCase()), light = new THREE.Color('#ffd28a'), mat = bodyMaterial(map, light, night ? 0.8 : 0.3), group = new THREE.Group(), mesh = new THREE.Mesh(ferryShape(), mat);
  mat.uniforms.uLamp.value.set('#ff3a1a').multiplyScalar(night ? 2.6 : 1.3); mesh.castShadow = mesh.receiveShadow = true; mesh.customDepthMaterial = DEPTH;
  group.rotation.order = 'YXZ'; group.scale.setScalar(2.1); group.add(mesh);
  return still({ group, light, dispose() { mat.dispose(); map.dispose(); } });
}

const beasts = {};
/** Creatures, in metres, swimming towards +z. */
function beast(kind) {
  if (beasts[kind]) return beasts[kind];
  const eye = finish('#ffd23a', 0, 0.2, 1), dark = finish('#06080b', 0, 0.3, 1);
  if (kind === 'whale') {
    const top = finish('#22465e', 0, 0.35, 0.8), belly = finish('#dfe6e2', 0, 0.5, 0.5), S = (z, w, h, y = 0) => oval(z, w, h, 0, y, 0.9);
    const body = skin([S(-6.6, 0.3, 0.4, 0.3), S(-4.6, 1.1, 1.4, 0.2), S(-1.6, 2.9, 3.1), S(1.6, 3.5, 3.5), S(4.4, 3.0, 2.9, 0.1), S(6.3, 1.5, 1.5, 0.3), S(6.8, 0.3, 0.3, 0.4)], top, { along: 5, around: 2 }), jaw = skin([S(-2.6, 1.2, 1.4, -0.75), S(1.2, 3.0, 2.6, -0.62), S(4.4, 2.75, 2.2, -0.45), S(6.4, 1.3, 1, -0.05), S(6.75, 0.2, 0.2, 0.1)], belly, { along: 5, around: 2 });
    const bits = [body, jaw]; sides((s) => { bits.push(foil([{ x: 0, y: 0.35, z: -5.7, chord: 1.2 }, { x: s * 1.4, y: 0.5, z: -6.0, chord: 1.2 }, { x: s * 2.7, y: 0.75, z: -7.0, chord: 0.35 }], 0.16, top), foil([{ x: s * 1.4, y: -0.8, z: 3.0, chord: 1.5 }, { x: s * 3.2, y: -1.5, z: 2.0, chord: 1.2 }, { x: s * 4.6, y: -1.7, z: 0.7, chord: 0.3 }], 0.14, top), prim(new THREE.SphereGeometry(0.17, 8, 6), dark, s * 1.38, 0.05, 4.7)); });
    bits.push(foil([{ x: 0, y: 1.5, z: -1.3, chord: 1.3 }, { x: 0, y: 2.3, z: -2.1, chord: 0.35 }], 0.14, top)); return (beasts.whale = merge(bits));
  }
  if (kind === 'ray') {
    const top = finish('#273d6e', 0, 0.35, 0.9), belly = finish('#e9ecec', 0, 0.5, 0.5), S = (z, w, h, y) => half(z, [[0, y - h * 0.45], [w * 0.5, y - h * 0.2], [w, y + 0.12 * w], [w * 0.5, y + h * 0.4], [0, y + h]]);
    const bits = [skin([S(-3.2, 0.25, 0.3, 0), S(-1.8, 2.2, 0.7, 0), S(-0.4, 4.8, 1.0, 0), S(1.0, 4.4, 1.15, 0), S(2.4, 2.0, 0.95, 0), S(3.3, 1.2, 0.5, 0)], top, { creases: [2, 6], along: 5, around: 3 }), skin([S(-1.8, 1.0, 0.4, -0.35), S(0.4, 2.6, 0.7, -0.36), S(2.6, 1.0, 0.5, -0.22)], belly, { along: 4, around: 2 }), tube([[0, 0.1, -3], [0, 0.3, -5], [0, 0.1, -7.4]], 0.09, top, 12, 6)];
    sides((s) => bits.push(foil([{ x: s * 0.75, y: 0.1, z: 4.3, chord: 1.4 }, { x: s * 1.05, y: -0.15, z: 4.5, chord: 1.1 }], 0.2, top), prim(new THREE.SphereGeometry(0.15, 8, 6), eye, s * 1.12, 0.28, 2.9))); return (beasts.ray = merge(bits));
  }
  const scale = finish('#1f7a5c', 0.1, 0.32, 0.9), band = finish('#d9c86a', 0, 0.45, 0.6), spike = finish('#e8743a', 0, 0.4, 0.6);
  if (kind === 'arch') {
    const bits = [prim(new THREE.TorusGeometry(3.7, 0.95, 12, 30, Math.PI * 1.24), scale, 0, 0, 0, 0, 0, -Math.PI * 0.12), prim(new THREE.TorusGeometry(3.35, 0.72, 10, 30, Math.PI * 1.2), band, 0, 0, 0, 0, 0, -Math.PI * 0.1)];
    for (let i = 0; i < 9; i++) { const a = 0.3 + i * 0.318; bits.push(prim(new THREE.ConeGeometry(0.3, 1.0, 5), spike, Math.cos(a) * 4.95, Math.sin(a) * 4.95, 0, 0, 0, a - Math.PI / 2)); }
    return (beasts.arch = merge(bits).applyMatrix4(new THREE.Matrix4().makeRotationY(-Math.PI / 2)));
  }
  if (kind === 'tail') return (beasts.tail = merge([tube([[0, -2, 2.4], [0, 1.4, 1.2], [0, 3.2, -0.2], [0, 4.4, -1.6]], 0.5, scale, 14, 10), foil([{ x: -0.12, y: 3.4, z: 0.8, chord: 2 }, { x: 0, y: 5.8, z: -0.8, chord: 1.6 }], 0.3, spike)]));
  // Head: neck out of the water, long jaw, horns.
  const J = (z, w, h, y) => oval(z, w, h, 0, y, 0.8), bits = [tube([[0, -3, -3.6], [0, 1.2, -3.4], [0, 4.0, -2.2], [0, 5.0, -0.2]], 0.95, scale, 20, 12), tube([[0, -3, -2.9], [0, 1.2, -2.75], [0, 3.6, -1.7], [0, 4.5, -0.1]], 0.7, band, 20, 10)];
  bits.push(skin([J(-1.0, 1.7, 1.5, 5.1), J(0.4, 2.2, 1.6, 5.3), J(1.8, 1.5, 0.9, 5.25), J(3.2, 1.1, 0.7, 5.15), J(3.7, 0.4, 0.3, 5.1)], scale, { along: 4, around: 2 }), skin([J(-0.4, 1.3, 0.7, 4.5), J(1.6, 1.2, 0.5, 4.15), J(3.1, 0.7, 0.3, 4.0)], band, { along: 3, around: 2 }));
  sides((s) => { bits.push(prim(new THREE.SphereGeometry(0.26, 10, 8), eye, s * 0.92, 5.65, 0.9), prim(new THREE.ConeGeometry(0.24, 1.9, 6), spike, s * 0.6, 6.4, -0.9, -0.9, 0, -s * 0.25)); for (const z of [1.8, 2.4, 3.0]) bits.push(prim(new THREE.ConeGeometry(0.1, 0.42, 5), finish('#fffbe8', 0, 0.4), s * 0.42, 4.72, z, Math.PI)); });
  return (beasts.head = merge(bits));
}

/** Draws a race's passing traffic: hulls and beasts, their swell, and the lane that says where they are heading. */
export class ChaosView {
  constructor(world, chaos) {
    this.world = world; this.chaos = chaos; this.frames = 0;
    this.items = chaos.cast.map((v) => this._item(v));
  }

  _item(v) {
    const { scene, theme } = this.world, it = { v, view: null, root: null, bits: [], junk: [], shown: true };
    if (v.type === 'creature') {
      const mat = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.36, clearcoat: 0.8, clearcoatRoughness: 0.25, emissive: '#ffffff', emissiveIntensity: 0 }); it.junk.push(mat);
      it.root = new THREE.Group(); scene.add(it.root);
      for (const kind of v.arches ? ['head', 'arch', 'arch', 'arch', 'tail'] : [v.species === 'serpent' ? 'whale' : v.species]) {
        const m = new THREE.Mesh(beast(kind), mat); m.castShadow = m.receiveShadow = true; m.customDepthMaterial = DEPTH; m.frustumCulled = false; m.rotation.order = 'YXZ'; it.root.add(m); it.bits.push(m);
      }
    } else {
      const pass = { ...v.pass, name: v.name }, model = (v.type === 'police' ? police : tour)(pass, theme.night);
      model.group.traverse((o) => { o.frustumCulled = false; });
      it.view = new BoatView(this.world, v, { model, size: v.size });
    }
    it.swell = this._ridge(v); it.ring = this._ring(); it.lane = this._lane(LANE[v.type]);
    return it;
  }

  // The part of the swell you see: the same ridge the hulls ride over, drawn as water with a breaking crest.
  _water(vertex, raise, head = '', extra = {}) {
    return hugMaterial(this.world.uniforms, { lift: 0.05, head, vertex, raise, extra, body: `
      float c = abs(vUv.x), crest = exp(-c * c), n = noise.b * 0.6 + texture2D(uNoise, vW.xz * 0.27).b * 0.5;
      float foam = smoothstep(0.74, 1.02, crest * 0.68 + n * 0.5) * smoothstep(0.04, 0.3, vA);
      vec3 white = mix(vec3(0.95), uFogColor, 0.2) * mix(1.0, 0.45, uNight) * mix(0.6, 1.0, sun);
      col = mix(uCrest * (0.42 + 0.5 * crest) * (0.55 + 0.5 * sun), white, foam);
      alpha = smoothstep(2.3, 1.1, c) * smoothstep(0.02, 0.22, vA) * mix(0.72, 1.0, foam);` });
  }
  _ridge(v) {
    const N = SWELL.cells, W = COLS.length, n = N * W * 2, g = new THREE.BufferGeometry(), attr = (k) => { const a = new THREE.BufferAttribute(new Float32Array(n * k), k); a.setUsage(THREE.DynamicDrawUsage); return a; };
    const uv = new Float32Array(n * 2), arm = new Float32Array(n), idx = [];
    for (let r = 0; r < N; r++) for (let q = 0; q < 2; q++) for (let c = 0; c < W; c++) {
      const i = (r * 2 + q) * W + c; uv.set([COLS[c], r / N], i * 2); arm[i] = q ? -1 : 1;
      if (r < N - 1 && c < W - 1) { const b = i + W * 2; idx.push(i, i + 1, b, i + 1, b + 1, b); }
    }
    const a = { position: attr(3), aSide: attr(2), aBirth: attr(1), aAlpha: attr(1), uv: new THREE.BufferAttribute(uv, 2), aArm: new THREE.BufferAttribute(arm, 1) }; for (const k in a) g.setAttribute(k, a[k]); g.setIndex(idx);
    const f = (x) => x.toFixed(3), mesh = new THREE.Mesh(g, this._water(`float age = max(0.0, uTime - aBirth); w.xz += aSide * aArm * (${f(v.body.wide)} + ${f(SWELL.grow / SWELL.ease)} * (1.0 - exp(-${f(SWELL.ease)} * age)) + uv.x * ${f(SWELL.sharp)}); vA *= smoothstep(0.0, 0.35, age) * exp(-${f(SWELL.fade)} * age);`, 'vA * exp(-uv.x * uv.x)', 'attribute vec2 aSide; attribute float aBirth; attribute float aArm;'));
    mesh.frustumCulled = false; mesh.renderOrder = 2; this.world.scene.add(mesh); return { mesh, a };
  }
  _ring() {
    const N = 56, W = COLS.length, pos = [], uv = [], idx = [];
    for (let i = 0; i <= N; i++) for (let c = 0; c < W; c++) { const t = (i / N) * Math.PI * 2, k = i * W + c; pos.push(Math.cos(t), 0, Math.sin(t)); uv.push(COLS[c], i / N); if (i < N && c < W - 1) idx.push(k, k + 1, k + W, k + 1, k + W + 1, k + W); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aAlpha', new THREE.Float32BufferAttribute(new Array(pos.length / 3).fill(1), 1)); g.setIndex(idx);
    const f = (x) => x.toFixed(3), mesh = new THREE.Mesh(g, this._water(`vec2 mid = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xz; w.xz = mid + position.xz * max(0.1, 2.0 + ${f(SWELL.ringSpeed)} * uAge + uv.x * ${f(SWELL.ringWide)}); vA = uPower * exp(-${f(SWELL.ringFade)} * uAge);`, 'vA * exp(-uv.x * uv.x)', 'uniform float uAge; uniform float uPower;', { uAge: 9, uPower: 0 }));
    mesh.frustumCulled = false; mesh.renderOrder = 2; this.world.scene.add(mesh); return mesh;
  }
  /** Arrows on the water along the way it is about to go. For creatures, water coming to the boil. */
  _lane(color) {
    const n = (PATCH + 1) * 2, g = new THREE.BufferGeometry(), pos = new THREE.BufferAttribute(new Float32Array(n * 3), 3), uv = new THREE.BufferAttribute(new Float32Array(n * 2), 2), idx = []; pos.setUsage(THREE.DynamicDrawUsage); uv.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < PATCH; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setAttribute('position', pos); g.setAttribute('uv', uv); g.setAttribute('aAlpha', new THREE.BufferAttribute(new Float32Array(n).fill(1), 1)); g.setIndex(idx);
    const mesh = new THREE.Mesh(g, hugMaterial(this.world.uniforms, { lift: 0.12, extra: { uOn: 0, uBoil: 0, uLen: 60, uTint: new THREE.Color(color) }, body: `
      float x = abs(vUv.x), m = vUv.y * uLen, ends = smoothstep(0.0, 0.08, vUv.y) * smoothstep(1.0, 0.75, vUv.y);
      float chev = smoothstep(0.5, 0.62, fract((m + x * 2.6) / 7.0 - uTime * 2.2)) * smoothstep(1.0, 0.86, x), rim = smoothstep(0.86, 0.94, x) * smoothstep(1.0, 0.97, x);
      float pulse = 0.65 + 0.35 * sin(uTime * 14.0), boil = smoothstep(0.42, 0.62, noise.b * 0.55 + texture2D(uNoise, vW.xz * 0.33 + uTime * 0.09).b * 0.55) * smoothstep(1.0, 0.4, x);
      col = mix(uTint * 1.7, vec3(1.0), boil * uBoil * 0.75);
      alpha = uOn * ends * max((chev * 0.55 + rim * 0.8) * pulse, boil * uBoil * 0.95);` }));
    mesh.frustumCulled = false; mesh.renderOrder = 4; this.world.scene.add(mesh); return { mesh, pos, uv };
  }

  /** `pull`: visitors some player is drafting, with how hard. */
  update(dt, time, pull = new Map()) {
    const warm = this.frames++ < 4, P = this.world.particles;
    for (const it of this.items) {
      const { v } = it, on = v.active || warm;
      if (it.shown !== on) { it.shown = on; if (it.root) it.root.visible = on; if (it.view) for (const m of [it.view.model.group, it.view.wake, it.view.shadow, it.view.skirt]) m.visible = on; if (on && it.view) it.view.trail.length = 0; }
      if (it.view && on) { if (!v.active) { v.y = -400; v.yaw ||= 0; } it.view.update(dt, time, pull.get(v) || 0); it.view.model.blink?.(time); }
      if (it.root && on) this._beast(it, time);
      this._swell(it, time, warm); this._path(it, time, warm);
      // Water boiling where something is about to come up.
      if (v.active && v.behavior === 'breach' && v.warn > 0.2 && dt > 0) for (it.carry = (it.carry || 0) + dt * 95 * v.warn; it.carry > 1; it.carry--) {
        const q = this.world.track.at(v.s + v.hops * 26 + (R() - 0.5) * 4, (R() * 2 - 1) * (this.world.track.half - 1)), y = waveHeight(q.x, q.z, time); P.emit(time, q.x, y, q.z, (R() - 0.5) * 3, 6 + R() * 9, (R() - 0.5) * 3, 0.7 + R() * 0.6, 1.4 + R() * 1.8, R() < 0.3 ? MIST : SPRAY);
      }
    }
  }

  _beast(it, time) {
    const { v, bits } = it, { track } = this.world;
    if (!v.arches) { const m = bits[0]; m.position.set(v.x, v.active ? v.y : -400, v.z); m.rotation.set(-v.pitch, v.yaw || 0, v.roll); return; }
    const wide = track.half + 3;
    [0, -7.5, -18.5, -29.5, -38].forEach((off, i) => {
      const a = (v.head ?? 0) + off, q = track.at(v.s || 0, -v.side * Math.max(-wide - 9, Math.min(wide + 9, a))), m = bits[i], sunk = smooth(wide - 5, wide + 4, Math.abs(a));
      m.position.set(q.x, (v.active && v.age > 1.7 ? waveHeight(q.x, q.z, time) - sunk * 11 + 0.35 * Math.sin(time * 3 - i * 1.3) : -400), q.z); m.rotation.set(0, v.yaw || 0, 0.05 * Math.sin(time * 2.2 - i));
      if (sunk < 0.6 && m.position.y > -300 && R() < 0.5) { const s = i > 0 && i < 4 ? (R() < 0.5 ? 3.7 : -3.7) : 0; this.world.particles.emit(time, q.x + Math.sin(v.yaw) * s, m.position.y + 0.2, q.z + Math.cos(v.yaw) * s, (R() - 0.5) * 6, 2 + R() * 4, (R() - 0.5) * 6, 0.5 + R() * 0.5, 0.5 + R() * 0.6, SPRAY); }
    });
  }

  _swell({ v, swell: { mesh, a }, ring }, time, warm) {
    const T = v.trail, n = T.length, live = n > 1 && time - T[0].t < 14; mesh.visible = live || warm;
    if (live) {
      const W = COLS.length * 2;
      for (let r = 0; r < SWELL.cells; r++) {
        const c = T[Math.min(r, n - 1)], power = r >= n - 2 ? 0 : c.power;
        for (let i = r * W; i < (r + 1) * W; i++) { a.position.setXYZ(i, c.x, 0, c.z); a.aSide.setXY(i, c.rx, c.rz); a.aBirth.setX(i, c.t); a.aAlpha.setX(i, power); }
      }
      for (const k of ['position', 'aSide', 'aBirth', 'aAlpha']) a[k].needsUpdate = true;
    }
    const g = v.ring, age = g ? time - g.t : 99; ring.visible = age < 6 || warm;
    if (age < 6) { ring.position.set(g.x, 0, g.z); ring.material.uniforms.uAge.value = age; ring.material.uniforms.uPower.value = g.power; }
  }

  _path({ v, lane: { mesh, pos, uv } }, time, warm) {
    const u = mesh.material.uniforms, on = v.active ? v.warn : 0; u.uOn.value = on; mesh.visible = on > 0.02 || warm;
    if (on <= 0.02) return;
    const { track } = this.world, breach = v.behavior === 'breach', half = track.half, reach = v.behavior === 'pursue' ? 100 : 62, wide = v.body.wide + 0.5;
    u.uBoil.value = breach ? 1 : 0; u.uLen.value = breach ? half * 2 : reach;
    for (let i = 0; i <= PATCH; i++) {
      const f = i / PATCH; let p, ax, az;
      if (breach) { p = track.at(v.s + v.hops * 26, (v.hops % 2 ? -1 : 1) * v.side * half * (1 - 2 * f)); ax = p.tx; az = p.tz; }
      else { const d = 7 + reach * f, to = v.hold ?? v.lat, lat = v.behavior === 'pursue' ? v.lat + (to - v.lat) * smooth(0, 0.35, f) : Math.max(-half + 4, Math.min(half - 4, v.lat + (v.latV * d) / Math.max(4, v.speed))); p = track.at(v.s + d, lat); ax = -p.tz; az = p.tx; }
      pos.setXYZ(i * 2, p.x - ax * wide, 0, p.z - az * wide); pos.setXYZ(i * 2 + 1, p.x + ax * wide, 0, p.z + az * wide); uv.setXY(i * 2, -1, f); uv.setXY(i * 2 + 1, 1, f);
    }
    pos.needsUpdate = uv.needsUpdate = true;
  }

  /** Something big goes through the surface. */
  splash(v, time, size) {
    const P = this.world.particles, y = waveHeight(v.x, v.z, time), n = Math.round(230 * size);
    for (let i = 0; i < n; i++) {
      const a = R() * Math.PI * 2, crown = i % 3 > 0, s = crown ? 6 + R() * 11 : R() * 4;
      P.emit(time, v.x + Math.cos(a) * 2.2, y + 0.3, v.z + Math.sin(a) * 2.2, Math.cos(a) * s + v.vx * 0.2, (crown ? 6 + R() * 9 : 11 + R() * 13) * size, Math.sin(a) * s + v.vz * 0.2, 0.9 + R(), i % 4 === 1 ? 0.18 + R() * 0.2 : 0.9 + R() * 1.6, i % 4 === 1 ? DROP : i % 6 ? SPRAY : MIST);
    }
  }

  /** Don't draw anything the lens is inside of. Called for each viewport. */
  clip(cam) {
    for (const it of this.items) if (it.view && it.shown) it.view.model.group.visible = Math.hypot(it.v.x - cam.position.x, it.v.y - cam.position.y, it.v.z - cam.position.z) > it.v.size * 3.4;
  }

  dispose() {
    for (const it of this.items) {
      it.view?.dispose(); if (it.root) this.world.scene.remove(it.root); it.junk.forEach((o) => o.dispose());
      for (const m of [it.swell.mesh, it.ring, it.lane.mesh]) { this.world.scene.remove(m); m.geometry.dispose(); m.material.dispose(); }
    }
  }
}
