// A sprint's scenery changes on the way: every course is told in legs, each with its own land, plants and landmarks. Also what stands
// at both ends: grandstands, flags and boards that count down the distance. Static, except for what `update` moves.
// The content says which legs a course has (`legs`, docs/CONTENT.md). The first two courses have theirs here. Any other sprint gets one leg in the
// colours of its biome, and still the start and finish.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, shyInstances } from './glsl.js';
import { MIST } from './particles.js';
import { FINALES, PLACES, places } from './places.js';
import { rng, smooth } from './util.js';

/** `to`: where the leg ends, as t. `land`: colours, instead of the biome's. `plants`: false for bare rock. `set`: what stands there. */
const LEGS = {
  'ember-falls': [
    { to: 0.23, set: 'basalt', plants: false, land: { low: '#40322d', mid: '#4d3a33', high: '#8d5538', rock: '#2b2425' } },
    { to: 0.5, set: 'caldera', plants: false, land: { low: '#4a342b', mid: '#6b4030', high: '#b8683a', rock: '#33292a' } },
    { to: 1, set: 'delta', land: { low: '#e0c48c', mid: '#4f9a3a', high: '#2c7034', rock: '#6f5a48' } },
  ],
  'polar-relay': [
    { to: 0.27, set: 'beacons', land: { low: '#5d6b7c', mid: '#8293a6', high: '#e9f3fb', rock: '#46536a' } },
    { to: 0.57, set: 'station', plants: false, land: { low: '#56647a', mid: '#7687a0', high: '#dfeafb', rock: '#3e4a62' } },
    { to: 1, set: 'needles', plants: false, land: { low: '#6d93b4', mid: '#a7cfe6', high: '#f3fbff', rock: '#5b8fb8' } },
  ],
};
export const SIGHT = 1500;                    // metres to the furthest scenery drawn. The haze has it by then
const BLOCK = 420;                     // scenery is kept in stretches this long, so what is out of sight costs nothing
const CLOTH = ['#ff4b2b', '#ffc21f', '#21c8e8', '#f4f7fb', '#7b5cff', '#2fd07a', '#ff5fa2', '#22314d'];
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Euler();
const mat = (x, y, z, ry = 0, sx = 1, sy = sx, sz = sx, rx = 0, rz = 0) => M.compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz, 'YXZ')), S.set(sx, sy, sz)).clone();
const C = (c, k = 1) => new THREE.Color(c).multiplyScalar(k);

/** One colour for a whole piece, so that many can be merged into one mesh. `fade(y)`: brightness by height. */
export function paint(geo, color, fade) {
  const g = geo.index ? geo.toNonIndexed() : geo, n = g.attributes.position.count, a = new Float32Array(n * 3), k = C(color); if (g !== geo) geo.dispose();
  for (let i = 0; i < n; i++) { const f = fade ? fade(g.attributes.position.getY(i)) : 1; a[i * 3] = k.r * f; a[i * 3 + 1] = k.g * f; a[i * 3 + 2] = k.b * f; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g;
}
const merge = (bits) => { const g = mergeGeometries(bits); bits.forEach((b) => b.dispose()); return g; };
const box = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const cyl = (a, b, h, n, x = 0, y = 0, z = 0) => new THREE.CylinderGeometry(a, b, h, n).translate(x, y, z);

/** What a leg can be made of: each has a method of the same name below. */
export const SETS = ['basalt', 'caldera', 'delta', 'beacons', 'station', 'needles', ...PLACES];
const STRIPES = ['#e8402a', '#1f86c9', '#e0a21c', '#2f9e6a'];     // lighthouses, one colour to a leg

export class Stages {
  constructor(world) {
    this.world = world; this.track = world.track; this.rand = rng(world.theme.seed + 16); this.feet = []; this.blocks = []; this.spin = []; this.pulses = []; this.vents = []; this.carry = 0;
    const { id, legs } = this.track.def, known = (l) => Number.isFinite(l?.to) && (!l.set || SETS.includes(l.set)), own = Array.isArray(legs) && legs.length && legs.every(known) ? legs : LEGS[id]; this.legs = own || [{ to: 1 }];
    this.looks = new Map(this.legs.map((l) => [l, l.land && Object.fromEntries(Object.entries(l.land).map(([k, c]) => [k, C(c)]))]));
  }
  leg(s) { const t = s / this.track.length; return this.legs.find((l) => t < l.to) || this.legs[this.legs.length - 1]; }
  /** Land colours at s, or null for the biome's own. */
  look(s) { return this.looks.get(this.leg(s)); }
  /** The ground on which plants may grow. */
  green(p) { return this.legAt(p).plants !== false; }
  legAt(p) { return this.leg(this.track.locate(p.x, p.z, -1, this.loc ||= {}).s); }
  /** What grows on a leg: a river delta has palms, except in the ice. The rest is as the biome has it. */
  kind(l, usual) { return l.set === 'delta' && usual !== 'city' && this.world.theme.biome !== 'arctic' ? 'palm' : usual; }

  /** Everything that stands along the course. The islands have to be there already. */
  build() {
    const T = this.track, L = T.length; let from = 0; this.told = {};
    for (const l of this.legs) { this.now = l; if (l.set) { this.told[l.set] = (this.told[l.set] || 0) + 1; this[`_${l.set}`](from * L, Math.min(1, l.to) * L); } from = l.to; }
    if (FINALES.includes(this.track.def.finale)) this[`_${this.track.def.finale}`]();
    this._ends(); this._boards();
    if (this.world.theme.biome === 'arctic' && this.track.def.finale !== 'icefall') this._aurora();      // no northern lights under a midnight sun
  }

  // ---- placing ----
  /** A spot `off` metres outside the edge of the water, or null where that is on another stretch, down a fall or inside an island. */
  _spot(s, side, off, room = 6, dry = true) {
    const T = this.track; if (T.fallAt(s, 12, 8)) return null;
    const p = T.at(s, side * (T.bank(s, side) + off)); if (T.distance(p.x, p.z) < T.half + Math.min(off, room) - 1) return null;
    const c = T.locate(p.x, p.z, -1, this.loc ||= {}); if (T.shortcutAt(c.s, Math.sign(c.lat)) && c.over < room) return null;
    if (dry && this.world.islands.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < o.R * 0.9 + room)) return null;
    p.side = side; p.s = s; return p;
  }
  _std(color, o = {}) { return new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...o }); }
  _night(day, night) { return this.world.theme.night || this.world.theme.biome === 'arctic' ? night : day; }

  // ---- Ember Falls ----
  /** Six-sided columns in clusters, tallest in the middle, like organ pipes out of the sea. */
  _columns(list, x, y, z, R, H, warm = 0) {
    const { rand } = this, w = 1.75, n = Math.ceil(R / w), stone = this._stone();
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
      const dx = (i + (j % 2) * 0.5) * w * 1.74, dz = j * w * 1.5, d = Math.hypot(dx, dz) / R; if (d > 1) continue;
      const h = H * (1 - d ** 1.6) * (0.72 + rand() * 0.34) + 1.2;
      list.push({ m: mat(x + dx, y - 5, z + dz, 0, w, h + 5, w), c: C(rand() < 0.5 ? stone[0] : stone[1], 0.62 + rand() * 0.45).lerp(C('#a4512c'), warm * rand() * 0.6) });
    }
    this.feet.push({ x, z, r: R * 0.92 });
  }
  /** Two shades of basalt, towards the leg's own rock where the content has painted it. */
  _stone(l = this.now) { const own = this.track.def.legs && l?.land?.rock; return ['#5a4a47', '#6d5850'].map((c) => (own ? C(c).lerp(C(own, 1.35), 0.6) : C(c))); }
  _hex() { return merge([paint(cyl(0.98, 1.02, 1, 6, 0, 0.5, 0), '#ffffff', (y) => 0.55 + 0.45 * y), paint(cyl(0.72, 0.98, 0.012, 6, 0, 1.006, 0), '#ffd9b8')]); }
  _basalt(a, b, far = 1, warm = 0) {
    const { rand } = this, list = [];
    for (let s = a + 30; s < b; s += 34) for (const side of [-1, 1]) {
      if (rand() > 0.72) continue; const R = 4 + rand() * 7, p = this._spot(s + rand() * 20, side, R + 9 + rand() ** 2 * 60 * far, R * 0.5 + 4); if (!p) continue;
      this._columns(list, p.x, p.y, p.z, R, 9 + R * (1 + rand() * 1.6), warm);
    }
    this.add(this._hex(), this._std('#ffffff', { vertexColors: true, flatShading: true, roughness: 0.82 }), list);
  }
  /** The climb round the volcano: the same rock with fire in it. Lava runs down the tallest clusters and steams where it meets the sea. */
  _caldera(a, b) {
    this._basalt(a, b, 0.6, 1);
    const { rand } = this, cols = [], flows = [], pools = [];
    for (let s = a + 60, side = 1; s < b - 40; s += 105, side = -side) {
      const p = this._spot(s, side, 34, 12, false); if (!p) continue; const H = 34 + rand() * 14, k = side;
      this._columns(cols, p.x, Math.max(0, p.y), p.z, 15, H, 1);
      // Facing the course: right of the track is where the tangent turned by -90° points.
      const nx = p.tz * k, nz = -p.tx * k, yaw = Math.atan2(nx, nz);
      flows.push({ m: mat(p.x + nx * 9.5, Math.max(0, p.y) - 2, p.z + nz * 9.5, yaw, 7 + rand() * 3, H * 0.86, 9) }); pools.push({ m: mat(p.x + nx * 17, p.y + 0.35, p.z + nz * 17, yaw, 9, 1, 5) });
      this.vents.push({ x: p.x + nx * 17, y: p.y + 0.5, z: p.z + nz * 17, s });
    }
    this.add(this._hex(), this._std('#ffffff', { vertexColors: true, flatShading: true, roughness: 0.82 }), cols);
    if (!flows.length) return;
    const g = new THREE.PlaneGeometry(1, 1, 6, 18).translate(0, 0.5, 0), q = g.attributes.position;
    for (let i = 0; i < q.count; i++) { const y = q.getY(i), x = q.getX(i); q.setXYZ(i, x * (1.15 - 0.6 * y) + 0.1 * Math.sin(y * 9), y, 0.95 * (1 - y) ** 1.7 - 0.12 * x * x * 4 + 0.05 * Math.sin(y * 23 + x * 5)); }
    g.computeVertexNormals();
    // Crust on fire: dark islands on a bright stream, moving by its texture.
    const map = canvasTexture(128, 256, (c, W, H) => {
      const l = c.createLinearGradient(0, 0, W, 0); l.addColorStop(0, '#3a0a02'); l.addColorStop(0.2, '#ff5a10'); l.addColorStop(0.5, '#ffc23a'); l.addColorStop(0.8, '#ff5a10'); l.addColorStop(1, '#3a0a02'); c.fillStyle = l; c.fillRect(0, 0, W, H);
      for (let i = 0; i < 90; i++) { const x = rand() * W, y = rand() * H, r = 3 + rand() * 11; c.fillStyle = `rgba(${40 + rand() * 40},8,2,${0.35 + rand() * 0.5})`; for (const o of [-H, 0, H]) { c.beginPath(); c.ellipse(x, y + o, r * 0.7, r * 1.6, rand(), 0, 7); c.fill(); } }
    });
    map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(1, 1.6); (this.lava ||= []).push(map);
    const hot = new THREE.MeshBasicMaterial({ map, color: C('#ffffff', 1.55), side: THREE.DoubleSide });
    this.add(g, hot, flows); this.add(new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: C('#ff7a1c', 1.3), transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }), pools);
  }
  /** Below the falls: a river village on stilts, jetties and lantern lines between the palms. */
  _delta(a, b) {
    const { rand } = this, huts = [], roofs = [], lamps = [], boats = [];
    for (let s = a + 190; s < b - 20; s += 46) for (const side of [-1, 1]) {
      if (rand() > 0.62) continue;
      for (let i = 0, n = 1 + Math.floor(rand() * 3); i < n; i++) {
        const p = this._spot(s + i * 13, side, 13 + rand() * 9 + i * 3, 9); if (!p) continue;
        const ry = p.yaw + Math.PI / 2 + (rand() - 0.5) * 0.5, k = 0.9 + rand() * 0.5; huts.push({ m: mat(p.x, p.y, p.z, ry, k) }); roofs.push({ m: mat(p.x, p.y + 5.5 * k, p.z, ry, k), c: C(['#b5472c', '#c98a3a', '#3f7f86', '#8f5a34'][Math.floor(rand() * 4)]) });
        for (const e of [-1, 1]) lamps.push({ m: mat(p.x + Math.sin(ry) * 3.6 * k + Math.cos(ry) * 2.5 * e * k, p.y + 4.3 * k, p.z + Math.cos(ry) * 3.6 * k - Math.sin(ry) * 2.5 * e * k, 0, 0.3) });
        if (rand() < 0.6) boats.push({ m: mat(p.x - p.tx * 6, p.y + 0.15, p.z - p.tz * 6, p.yaw + rand() * 0.6, 1), c: C(CLOTH[Math.floor(rand() * 6)]) });
        this.feet.push({ x: p.x, z: p.z, r: 2.4 });
      }
    }
    const bits = [paint(box(6.4, 0.35, 8, 0, 2.2, 0.6), '#8a6238'), paint(box(4.8, 2.9, 4.6, 0, 3.8, -0.4), '#d9b27a'), paint(box(1.2, 2, 0.1, 0, 3.4, 1.95), '#3b2616'), paint(box(6.6, 0.1, 0.1, 0, 3.2, 4.5), '#6f4a28')];
    for (const x of [-1.6, 1.6]) bits.push(paint(box(0.9, 0.9, 0.1, x, 4, 1.95), '#ffd98a'));
    for (const x of [-2.9, 2.9]) for (const z of [-2.9, 0.6, 4.2]) bits.push(paint(cyl(0.17, 0.2, 7, 7, x, -1.2, z), '#5e4126'));
    this.add(merge(bits), this._std('#ffffff', { vertexColors: true, roughness: 0.85 }), huts);
    this.add(merge([paint(new THREE.ConeGeometry(4.9, 2.7, 4, 3).rotateY(Math.PI / 4).scale(1, 1, 0.95).translate(0, 0.9, -0.3), '#ffffff', (y) => 0.7 + 0.2 * y), paint(new THREE.ConeGeometry(1.7, 1.4, 4).rotateY(Math.PI / 4).translate(0, 2.5, -0.3), '#ffffff')]), this._std('#ffffff', { vertexColors: true, flatShading: true, roughness: 0.9 }), roofs);
    this.add(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshBasicMaterial({ color: C('#ffb347', 1.8) }), lamps);
    const hull = new THREE.SphereGeometry(1, 12, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(0.8, 0.75, 2.6).translate(0, 0.4, 0);
    this.add(merge([paint(hull, '#ffffff'), paint(box(1.3, 0.08, 0.4, 0, 0.36, -0.6), '#a5804e'), paint(box(1.3, 0.08, 0.4, 0, 0.36, 0.8), '#a5804e')]), this._std('#ffffff', { vertexColors: true, side: THREE.DoubleSide }), boats);
  }

  // ---- Polar Relay ----
  /** Lighthouses in a row down both sides, their beams sweeping one after the other. */
  _beacons(a, b) {
    const list = [], heads = [], beams = [];
    for (let s = a + 70, i = 0; s < b; s += 92, i++) {
      const side = i % 2 ? 1 : -1, p = this._spot(s, side, 15, 7, false); if (!p) continue;
      list.push({ m: mat(p.x, p.y, p.z, p.yaw) }); heads.push({ m: mat(p.x, p.y + 15.6, p.z, 0) }); beams.push({ x: p.x, y: p.y + 15.6, z: p.z, a: -i * 0.8 }); this.feet.push({ x: p.x, z: p.z, r: 5 });
    }
    if (!list.length) return;
    const bits = [paint(cyl(3.2, 5.4, 4.6, 8, 0, 0, 0), '#5b6880'), paint(cyl(1.85, 1.85, 0.3, 16, 0, 14.4, 0), '#26303f'), paint(new THREE.ConeGeometry(1.5, 1.5, 16).translate(0, 17.6, 0), '#e8402a'), paint(cyl(0.07, 0.07, 1.8, 6, 0, 19, 0), '#dfe8f2')];
    for (let i = 0; i < 6; i++) bits.push(paint(cyl(1.72 - i * 0.1, 1.82 - i * 0.1, 2.05, 16, 0, 3.2 + i * 2.05, 0), i % 2 ? '#f2f7fc' : STRIPES[(this.told.beacons - 1) % STRIPES.length]));
    for (let i = 0; i < 6; i++) { const t = (i / 6) * 6.283; bits.push(paint(cyl(0.05, 0.05, 2.2, 5, Math.cos(t) * 1.2, 15.6, Math.sin(t) * 1.2), '#26303f')); }
    this.add(merge(bits), this._std('#ffffff', { vertexColors: true, roughness: 0.5 }), list);
    this.add(new THREE.SphereGeometry(0.85, 14, 10), new THREE.MeshBasicMaterial({ color: C('#fff2c4', 2.4) }), heads);
    const light = merge([0, Math.PI].map((r) => new THREE.ConeGeometry(5.5, 70, 14, 1, true).toNonIndexed().rotateX(-Math.PI / 2).translate(0, 0, 35.5).rotateY(r)));
    const map = canvasTexture(4, 64, (c, W, H) => { const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#fff'); g.addColorStop(1, '#000'); c.fillStyle = g; c.fillRect(0, 0, W, H); });
    const m = new THREE.InstancedMesh(light, new THREE.MeshBasicMaterial({ map, color: '#fff0c0', transparent: true, opacity: 0.13, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }), beams.length);
    m.frustumCulled = false; m.renderOrder = 5; this.world.scene.add(m); this.spin.push({ m, beams });
  }
  /** The relay itself: domes, a great dish that follows the pulse, huts with lit windows, masts, and rings of light running up the tower. */
  _station(a, b) {
    const { rand } = this, domes = [], pods = [], masts = [], tips = [], seen = [], huts = [];
    const put = (s, side, off, room) => { const p = this._spot(s, side, off, room, false); if (!p || seen.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < (o.room + room) * 0.9)) return null; p.room = room; seen.push(p); return p; };
    const deck = (p, r) => { pods.push({ m: mat(p.x, p.y, p.z, p.yaw, r, 1, r) }); this.feet.push({ x: p.x, z: p.z, r }); };
    const mid = (a + b) / 2;
    for (const [s, side] of [[mid - 70, 1], [mid + 60, -1]]) { const p = put(s, side, 32, 13); if (p) this._dish(p, deck); }
    for (let s = a + 45; s < b; s += 38) for (const side of [-1, 1]) {
      if (rand() < 0.4) continue; const r = 4.5 + rand() * 3.5, p = put(s, side, r + 12 + rand() * 10, r); if (!p) continue; deck(p, r);
      if (rand() < 0.6) domes.push({ m: mat(p.x, p.y + 1.5, p.z, rand() * 6, r * 0.78) }); else { const h = 11 + rand() * 9; masts.push({ m: mat(p.x, p.y + 1.4, p.z, p.yaw, 1, h, 1) }); tips.push({ m: mat(p.x, p.y + 1.6 + h, p.z, 0, 0.42), c: C(rand() < 0.5 ? '#ff3b30' : '#36f2ff', 2) }); }
      const q = put(s + 17, side, 13, 4); if (q) { huts.push({ m: mat(q.x, q.y + 1.5, q.z, q.yaw + Math.PI / 2) }); deck(q, 4.4); }
    }
    this.add(merge([paint(cyl(1, 1, 0.5, 24, 0, 1.25, 0), '#8b98aa'), paint(cyl(1.02, 1.02, 0.12, 24, 0, 1.44, 0), '#ffb01f'), ...[0, 1, 2, 3, 4].map((i) => paint(cyl(0.06, 0.07, 9, 7, 0.8 * Math.cos(i * 1.257), -3.2, 0.8 * Math.sin(i * 1.257)), '#4c5a6e'))]), this._std('#ffffff', { vertexColors: true, metalness: 0.3 }), pods);
    // A radome: white panels with dark seams, and a warm glow at the foot.
    const shell = new THREE.IcosahedronGeometry(1, 2), seams = new THREE.IcosahedronGeometry(1.012, 2), up = (g) => { const q = g.attributes.position; for (let i = 0; i < q.count; i++) q.setY(i, Math.max(-0.12, q.getY(i))); return g.translate(0, 0.12, 0); };
    this.add(up(shell), this._std('#eaf2fa', { flatShading: true, roughness: 0.35, emissive: '#5fb4d8', emissiveIntensity: 0.12 }), domes);
    this.add(up(seams), new THREE.MeshBasicMaterial({ color: '#5c7690', wireframe: true, transparent: true, opacity: 0.55 }), domes);
    const bits = [paint(box(9, 3.2, 3.6, 0, 1.6, 0), '#e0562c'), paint(box(9.2, 0.3, 3.8, 0, 3.3, 0), '#f2f7fc'), paint(cyl(0.3, 0.3, 1.4, 10, 2.8, 4, 0), '#7f8da0')];
    this.add(merge(bits), this._std('#ffffff', { vertexColors: true, roughness: 0.5 }), huts);
    this.add(merge([-3, -1, 1, 3].flatMap((x) => [1.84, -1.84].map((z) => box(1.2, 1, 0.08, x, 1.9, z)))), new THREE.MeshBasicMaterial({ color: C('#ffc875', 1.5) }), huts);
    const mast = [paint(cyl(0.12, 0.3, 1, 6, 0, 0.5, 0), '#b9c6d6')]; for (let i = 1; i < 6; i++) mast.push(paint(box(1.7 - i * 0.2, 0.012, 0.16, 0, i / 6, 0), '#e0562c'));
    this.add(merge(mast), this._std('#ffffff', { vertexColors: true, metalness: 0.4 }), masts); this.add(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshBasicMaterial(), tips);
  }
  _dish(p, deck) {
    deck(p, 12); const g = new THREE.Group(), white = this._std('#eef4fa', { side: THREE.DoubleSide, roughness: 0.4 }), dark = this._std('#3b485c', { metalness: 0.5 }), red = this._std('#e0562c'), add = (to, geo, m) => { const q = new THREE.Mesh(geo, m); to.add(q); return q; };
    g.position.set(p.x, p.y + 1.5, p.z); this.world.scene.add(g);
    add(g, cyl(2.2, 4.4, 9, 10, 0, 4.5, 0), dark); add(g, cyl(2.5, 2.5, 1, 20, 0, 9.4, 0), red);
    const head = new THREE.Group(); head.position.y = 12.5; g.add(head);
    const bowl = new THREE.LatheGeometry(Array.from({ length: 13 }, (_, i) => new THREE.Vector2((i / 12) * 10.5, ((i / 12) ** 2) * 3.4)), 40).rotateX(Math.PI / 2); const tilt = new THREE.Group(); tilt.rotation.x = -0.45; head.add(tilt);
    add(tilt, bowl, white); add(tilt, new THREE.TorusGeometry(10.5, 0.24, 8, 48).translate(0, 0, 3.4), red); add(tilt, box(3, 3, 3, 0, 0, -1.4), dark);
    for (let i = 0; i < 3; i++) add(tilt, cyl(0.1, 0.1, 11.4, 6).rotateX(Math.PI / 2 - 0.95).translate(0, 4.6, 5.9).rotateZ(i * 2.094), dark);
    add(tilt, new THREE.SphereGeometry(0.8, 14, 10).translate(0, 0, 9.2), new THREE.MeshBasicMaterial({ color: C('#37f3ff', 2.4) }));
    // Rings of light leaving the dish: the pulse the course is named for.
    const rings = [0, 1, 2].map(() => { const m = new THREE.MeshBasicMaterial({ color: '#37f3ff', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }); const r = add(tilt, new THREE.TorusGeometry(1, 0.035, 8, 48), m); r.renderOrder = 5; return r; });
    this.pulses.push({ head, rings, yaw: p.yaw + Math.PI / 2, s: p.s });
  }
  /** Tall shards of old ice leaning over the water, lit from within. */
  _needles(a, b) {
    const { rand } = this, list = [], low = [];
    for (let s = a + 40; s < b + 60; s += 27) for (const side of [-1, 1]) {
      if (rand() > 0.72) continue; const big = 0.7 + rand() ** 2 * 1.5, p = this._spot(s + rand() * 15, side, 14 + rand() ** 2 * 45 + big * 4, 7 + big * 2); if (!p) continue;
      const n = 4 + Math.floor(rand() * 4); this.feet.push({ x: p.x, z: p.z, r: 5.5 * big });
      for (let i = 0; i < n; i++) {
        const t = rand() * 6.283, d = i ? (1.4 + rand() * 3.4) * big : 0, h = (i ? 7 + rand() * 10 : 21 + rand() * 11) * big, r = (i ? 1.1 + rand() * 0.8 : 2.2) * big, lean = i ? 0.1 + rand() * 0.28 : rand() * 0.1;
        list.push({ m: mat(p.x + Math.cos(t) * d, p.y - 3, p.z + Math.sin(t) * d, Math.PI / 2 - t, r, h, r, lean), c: C('#c9ecff').lerp(C(rand() < 0.25 ? '#a7a0ff' : '#66c4f0'), rand() * 0.7) });
      }
      low.push({ m: mat(p.x, p.y + 0.2, p.z, rand() * 6, 5.2 * big, 1.1 * big, 5.2 * big) });
    }
    // A six-sided shaft with a slanted point. Paler at the top, where the light gets in.
    const g = merge([paint(cyl(0.8, 1, 0.78, 6, 0, 0.39, 0), '#ffffff', (y) => 0.5 + 0.55 * y), paint(new THREE.ConeGeometry(0.8, 0.22, 6).translate(0, 0.89, 0), '#ffffff')]), q = g.attributes.position;
    for (let i = 0; i < q.count; i++) if (q.getY(i) > 0.99) q.setX(i, 0.34); g.computeVertexNormals();
    this.add(g, this._std('#ffffff', { vertexColors: true, flatShading: true, roughness: 0.16, metalness: 0.08, emissive: '#2b86c8', emissiveIntensity: 0.34 }), list);
    this.add(cyl(0.8, 1, 1, 9), this._std('#e6f4ff', { flatShading: true, roughness: 0.7 }), low);
  }
  /** Northern lights: curtains hung round whoever is looking, so they are always up there. */
  _aurora() {
    const g = new THREE.PlaneGeometry(1, 1, 90, 1), u = this.world.uniforms, m = new THREE.ShaderMaterial({
      uniforms: { uTime: u.uTime, uNoise: u.uNoise, uRain: u.uRain }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: `uniform float uTime; varying vec2 vUv; void main() { vUv = uv; float a = (uv.x - 0.5) * 4.4 + 0.35 * sin(uv.x * 11.0 + uTime * 0.07), r = 1500.0 + 240.0 * sin(uv.x * 17.0 + uTime * 0.11);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(sin(a) * r, 240.0 + uv.y * 620.0 + 70.0 * sin(uv.x * 9.0 - uTime * 0.05), cos(a) * r, 1.0); }`,
      fragmentShader: `uniform float uTime; uniform float uRain; uniform sampler2D uNoise; varying vec2 vUv; void main() {
        float ray = texture2D(uNoise, vec2(vUv.x * 5.0 + uTime * 0.006, 0.3 + uTime * 0.003)).b, band = texture2D(uNoise, vec2(vUv.x * 1.3 - uTime * 0.004, 0.7)).a;
        float a = smoothstep(0.0, 0.1, vUv.y) * pow(1.0 - vUv.y, 1.7) * smoothstep(0.25, 0.8, ray) * smoothstep(0.3, 0.75, band) * smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.88, vUv.x);
        gl_FragColor = vec4(mix(vec3(0.12, 1.0, 0.62), vec3(0.55, 0.25, 1.0), smoothstep(0.1, 0.75, vUv.y)) * a * 0.75 * (1.0 - 0.85 * smoothstep(0.05, 0.5, uRain)), 1.0); }`,
    });
    this.sky = new THREE.Mesh(g, m); this.sky.frustumCulled = false; this.sky.renderOrder = -5; this.sky.rotation.y = this.track.at(this.track.length / 2).yaw; this.world.scene.add(this.sky);
  }

  // ---- both ends ----
  /** Floating stands full of people, and flags, at the start and along the last stretch. */
  _ends() {
    const { track: T, rand } = this, L = T.length, stands = [], people = [], poles = [], flags = [];
    const stand = (s, side) => {
      const p = this._spot(s, side, 11, 8, false); if (!p) return; const face = p.yaw - side * Math.PI / 2 + Math.PI, c = Math.cos(face), n = Math.sin(face);
      stands.push({ m: mat(p.x, p.y, p.z, face) }); this.feet.push({ x: p.x, z: p.z, r: 7 });
      for (let row = 0; row < 5; row++) for (let i = 0; i < 17; i++) { if (rand() < 0.16) continue; const lx = (i - 8) * 1.12 + (rand() - 0.5) * 0.3, ly = 2 + row * 1.05, lz = 2.6 - row * 1.45; people.push({ m: mat(p.x + lx * c + lz * n, p.y + ly, p.z - lx * n + lz * c, face + (rand() - 0.5) * 0.7, 0.92 + rand() * 0.2), c: C(CLOTH[Math.floor(rand() * CLOTH.length)]) }); }
    };
    for (const s of [-52, -26, 24]) for (const side of [-1, 1]) stand(s, side);
    for (const s of [L - 74, L - 48, L + 26, L + 52]) for (const side of [-1, 1]) stand(s, side);
    for (const [from, to, step] of [[-110, 70, 18], [L - 250, L + 110, 18]]) for (let s = from, i = 0; s <= to; s += step, i++) for (const side of [-1, 1]) {
      const p = this._spot(s, side, 3.6, 3, false); if (!p) continue; poles.push({ m: mat(p.x, p.y, p.z) }); flags.push({ m: mat(p.x, p.y + 6.6, p.z, p.yaw + Math.PI / 2 + 0.4, 1), c: C(CLOTH[(i + (side > 0 ? 3 : 0)) % 6]) });
    }
    const bits = [paint(box(21, 1.3, 9.5, 0, 0.6, 0), '#33415a'), paint(box(21.2, 0.25, 9.7, 0, 1.2, 0), '#ff6a1a'), paint(box(21, 7.4, 0.3, 0, 4.8, -4.6), '#22304a')];
    for (let r = 0; r < 5; r++) bits.push(paint(box(20, 1.05, 1.5, 0, 1.4 + r * 1.05, 2.4 - r * 1.45), r % 2 ? '#dfe6ee' : '#c3cedb'));
    for (const x of [-9.9, 9.9]) bits.push(paint(cyl(0.16, 0.16, 11, 8, x, 6, 3.4), '#dfe6ee'), paint(cyl(0.16, 0.16, 11, 8, x, 6, -4.4), '#dfe6ee'));
    const roof = box(22, 0.3, 10, 0, 0, 0).rotateX(0.1).translate(0, 11.3, -0.4); bits.push(paint(roof, '#ff6a1a'), paint(box(22, 0.7, 0.3, 0, 10.7, 4.6), '#ffffff'));
    this.add(merge(bits), this._std('#ffffff', { vertexColors: true, roughness: 0.6 }), stands);
    this.crowd = this.add(merge([paint(new THREE.CapsuleGeometry(0.27, 0.5, 1, 6).translate(0, 0.52, 0), '#ffffff'), paint(new THREE.SphereGeometry(0.2, 6, 4).translate(0, 1.18, 0), '#ffdcc0')]), this._wave(this._std('#ffffff', { vertexColors: true }), 'crowd', 'float hop = max(0.0, sin(uTime * 5.0 + instanceMatrix[3].x * 7.0 + instanceMatrix[3].z * 3.0)); transformed.y += hop * hop * 0.22;'), people);
    this.add(cyl(0.07, 0.1, 10, 7, 0, 3, 0), shyInstances(2, 6)(this._std('#e8eef5', { metalness: 0.4 })), poles);
    this.add(new THREE.PlaneGeometry(2.6, 1.5, 8, 2).translate(1.3, 0.5, 0), this._wave(this._std('#ffffff', { side: THREE.DoubleSide }), 'flag', 'float u = position.x / 2.6; transformed.z += sin(position.x * 2.6 - uTime * 8.0 + instanceMatrix[3].x) * 0.3 * u; transformed.y -= u * u * 0.25;'), flags);
  }
  /** Lets a material's instances move by themselves. */
  _wave(m, key, code) {
    const { uTime } = this.world.uniforms;
    m.onBeforeCompile = (s) => { s.uniforms.uTime = uTime; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', `#include <begin_vertex>\n${code}`); };
    m.customProgramCacheKey = () => `stages-${key}`; return m;
  }
  /** Boards on the way: how far it still is. */
  _boards() {
    const T = this.track, L = T.length, g = new THREE.BoxGeometry(5.4, 2.7, 0.2), post = [], glow = this._night(0.3, 0.8);
    for (let left = 500; left < L - 200; left += 500) for (const side of [-1, 1]) {
      let p = null, s = L - left; for (let k = 0; k < 6 && !p; k++) p = this._spot(s + k * 0.5, side, 5.5, 4, false); if (!p) continue;
      const map = canvasTexture(256, 128, (c, W, H) => { c.fillStyle = '#0b1a30'; c.fillRect(0, 0, W, H); c.strokeStyle = '#28f0c0'; c.lineWidth = 8; c.strokeRect(6, 6, W - 12, H - 12); c.fillStyle = '#fff'; c.textAlign = 'center'; c.font = 'italic 800 74px "Barlow Condensed", Impact, sans-serif'; c.fillText(left >= 1000 ? `${(left / 1000).toFixed(1)} KM` : `${left} M`, W / 2, 74); c.fillStyle = '#28f0c0'; c.font = '700 27px "Barlow Condensed", Impact, sans-serif'; c.fillText('TO FINISH', W / 2, 108); });
      const b = new THREE.Mesh(g, this._std('#ffffff', { map, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: glow })); b.position.set(p.x, p.y + 4.6, p.z); b.rotation.y = p.yaw + Math.PI + side * 0.25; this.world.scene.add(b); this.keep(b, { center: p, radius: 6 }); post.push({ m: mat(p.x, p.y, p.z) });
    }
    this.add(cyl(0.16, 0.2, 9, 8, 0, 0, 0), this._std('#39424d'), post);
  }

  /** An arch half way, instead of the plain gantry: whatever this leg is built of. Posts stand where the physics has them. False: no idea. */
  arch(o, group) {
    const { set } = this.leg(o.s), w = o.span, h = o.height, add = (g, m) => { const q = new THREE.Mesh(g, m); group.add(q); return q; };
    if (set === 'caldera' || set === 'basalt' || (set === 'delta' && this.track.h)) {
      // Rock grown over the course, column by column.
      const bits = [], N = 34, { rand } = this, tone = this.track.def.legs ? this._stone(this.leg(o.s)) : ['#54443f', '#6e4c3c'];
      for (let layer = 0; layer < 3; layer++) for (let i = 0; i <= N; i++) {
        const u = (i / N) * 2 - 1, x = u * (w / 2 + 2.6), up = h * 1.12 * Math.sqrt(Math.max(0, 1 - Math.abs(u) ** 3.4)), thick = 3.4 + 4.6 * Math.abs(u) ** 3 + rand() * 1.8, end = Math.abs(u) > 0.93, y = end ? -5 : up - 0.6 - rand() * 0.8;
        bits.push(paint(cyl(1.25, 1.25, (end ? up + 6 : thick + 0.8), 6, x, y + (end ? up + 6 : thick + 0.8) / 2, (layer - 1) * 2.1 + (i % 2) * 1), rand() < 0.5 ? tone[0] : tone[1], () => 0.8 + 0.3 * rand()));
      }
      add(merge(bits), this._std('#ffffff', { vertexColors: true, flatShading: true, roughness: 0.85 })); return true;
    }
    if (PLACES.includes(set)) return this._portal(set, w, h, add);
    if (set === 'station') {
      // A relay gate: a heavy half ring with light running round the inside.
      const dark = this._std('#3a4860', { metalness: 0.5, roughness: 0.35 }), white = this._std('#e9f1f8', { roughness: 0.4 }), R = w / 2, k = (h + 1) / R;
      add(new THREE.TorusGeometry(R + 0.9, 1.5, 6, 40, Math.PI).scale(1, k, 1), dark); add(new THREE.TorusGeometry(R - 0.3, 0.5, 8, 60, Math.PI).scale(1, k, 1), new THREE.MeshBasicMaterial({ color: C('#37f3ff', 1.9) }));
      for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI, m = add(new THREE.BoxGeometry(2.6, 3.4, 3.9), white); m.position.set(Math.cos(a) * (R + 1.2), Math.sin(a) * (R + 1.2) * k, 0); m.rotation.z = a; }
      for (const s of [-1, 1]) add(cyl(1.7, 2.4, 8, 10, s * (R + 0.9), -3, 0), dark); return true;
    }
    return false;
  }

  /** Instances by stretch of the course, each only drawn when somebody is near and looking. */
  add(geo, material, list) {
    if (!list?.length) { geo.dispose(); material.dispose(); return null; }
    const loc = {}, by = new Map();
    for (const o of list) { const e = o.m.elements, k = Math.floor(this.track.locate(e[12], e[14], -1, loc).s / BLOCK); if (!by.has(k)) by.set(k, []); by.get(k).push(o); }
    for (const part of by.values()) {
      const m = new THREE.InstancedMesh(geo, material, part.length); part.forEach((o, i) => { m.setMatrixAt(i, o.m); if (o.c) m.setColorAt(i, o.c); });
      m.computeBoundingSphere(); this.world.scene.add(m); this.keep(m, m.boundingSphere);
    }
    return true;
  }
  /** A mesh of loose triangles that runs the whole length, in squares of the map instead. */
  cut(mesh, size = 500) {
    const { geometry: g, material } = mesh, names = Object.keys(g.attributes), p = g.attributes.position.array, by = new Map();
    for (let i = 0; i < p.length; i += 9) { const k = `${Math.floor(p[i] / size)},${Math.floor(p[i + 2] / size)}`; if (!by.has(k)) by.set(k, []); by.get(k).push(i); }
    for (const list of by.values()) {
      const part = new THREE.BufferGeometry();
      for (const n of names) { const from = g.attributes[n].array, to = new Float32Array(list.length * 9); list.forEach((at, i) => to.set(from.subarray(at, at + 9), i * 9)); part.setAttribute(n, new THREE.BufferAttribute(to, 3)); }
      part.computeBoundingSphere(); const m = new THREE.Mesh(part, material); this.world.scene.add(m); this.keep(m, part.boundingSphere);
    }
    g.dispose();
  }
  /** Leaves `mesh` out of sight for viewports further away than anybody can see. */
  keep(mesh, sphere) { this.blocks.push({ mesh, x: sphere.center.x, z: sphere.center.z, r: sphere.radius }); }
  /** Before drawing the view from around `focus`. */
  aim(focus) {
    for (const b of this.blocks) b.mesh.visible = Math.hypot(b.x - focus.x, b.z - focus.z) < SIGHT + b.r;
    this.sky?.position.set(focus.x, 0, focus.z);
  }

  update(time, dt, boats) {
    for (const { m, beams } of this.spin) { beams.forEach((o, i) => m.setMatrixAt(i, mat(o.x, o.y, o.z, o.a + time * 0.7))); m.instanceMatrix.needsUpdate = true; }
    for (const { head, rings, yaw } of this.pulses) {
      head.rotation.y = yaw + Math.sin(time * 0.16) * 0.8;
      rings.forEach((r, i) => { const f = (time * 0.35 + i / 3) % 1; r.position.z = 9 + f * 42; r.scale.setScalar(2 + f * 9); r.material.opacity = smooth(0, 0.12, f) * (1 - f) * 0.8; });
    }
    for (const l of this.lava || []) l.offset.y = (time * 0.055) % 1;
    this._live(time, dt, boats);
    if (dt <= 0 || !this.vents.length) return;
    const near = this.vents.filter((v) => boats.some((b) => Math.hypot(b.x - v.x, b.z - v.z) < 420)), R = Math.random; if (!near.length) return;
    for (this.carry += dt * 9 * near.length; this.carry > 1; this.carry--) { const v = near[Math.floor(R() * near.length)]; this.world.particles.emit(time, v.x + (R() - 0.5) * 12, v.y, v.z + (R() - 0.5) * 12, (R() - 0.5) * 2, 3 + R() * 4, (R() - 0.5) * 2, 2 + R() * 1.6, 3.5 + R() * 4, MIST); }
  }
}
Object.assign(Stages.prototype, places);
