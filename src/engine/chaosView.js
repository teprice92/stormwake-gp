import * as THREE from 'three';
import { BoatView } from './boatView.js';
import { createBoatModel, bodyMaterial } from './boatModel.js';
import { liveryTexture } from './boatLivery.js';
import { box, sides } from './boatShapes.js';
import { skin, half, oval, tube, foil, prim, nameBoard, finish, merge, LAMP, SELF } from './boatGeo.js';
import { hugMaterial } from './water.js';
import { plainDepth } from './glsl.js';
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

function police(pass, night) {
  const def = { id: 'chaos-police', name: pass.name, hull: 'mono', colors: { hull: '#f3f6fa', accent: '#123fb8' }, stats: { weight: 0.9, topSpeed: 1 } };
  const m = createBoatModel(def, { number: 5, label: pass.name.toUpperCase(), night, kit: false }), lamps = ['#ff1420', '#1450ff'].map((c) => ({ c: new THREE.Color(c), m: new THREE.MeshBasicMaterial({ fog: false }) }));
  m.group.scale.setScalar(1.28);
  const bar = new THREE.BoxGeometry(0.52, 0.2, 0.3), pod = new THREE.BoxGeometry(0.26, 0.16, 0.05), junk = [bar, pod, ...lamps.map((l) => l.m)];
  lamps.forEach((l, i) => { const s = i ? -1 : 1; for (const [g, x, y, z] of [[bar, 0.3, 1.82, -0.95], [pod, 0.82, 0.78, -3.13]]) { const q = new THREE.Mesh(g, l.m); q.position.set(s * x, y, z); m.group.add(q); } });
  return { ...m, blink(t) { lamps.forEach((l, i) => l.m.color.copy(l.c).multiplyScalar((t * 2.4 + i * 0.5) % 1 < 0.5 ? ((t * 14) % 1 < 0.65 ? 5 : 1.2) : 0.12)); }, dispose() { m.dispose(); junk.forEach((o) => o.dispose()); } };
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
  out.push(nameBoard(2.0, 0.32, 0, 1.02, -3.13, 0, finish('#ffffff', 0, 0.5, 0, SELF)));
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
