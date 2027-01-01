// Real places for sprints (v0.24): landscapes a leg can run through, and the landmark a course ends at. All of it is methods for Stages
// (stages.js), so it is placed, cut into stretches and hidden out of sight like everything else there. Nothing here can be driven into:
// the course's own banks stand in front of it. A leg names a landscape as its `set`; a course names its landmark as `finale`.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture } from './glsl.js';
import { landMaterial, soften } from './land.js';
import { MIST, SPRAY } from './particles.js';
import { paint } from './stages.js';
import { clamp, lerp, smooth } from './util.js';

export const PLACES = ['mesas', 'fjord', 'glacier', 'harbour', 'sakura', 'karst', 'rampart'];
export const FINALES = ['dam', 'icefall', 'fuji', 'greatwall', 'paris', 'rio', 'volcano'];
/** How far to either side of the last stretch, and past the water behind the finish, islands keep out of the picture. Metres. */
export const CLEAR = { from: -900, to: 1900, wide: 470 };

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), UP = new THREE.Vector3(0, 1, 0);
export const mat = (x, y, z, ry = 0, sx = 1, sy = sx, sz = sx) => M.compose(new THREE.Vector3(x, y, z), Q.setFromEuler(E.set(0, ry, 0)), new THREE.Vector3(sx, sy, sz)).clone();
export const box = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
export const cyl = (a, b, h, n, x = 0, y = 0, z = 0) => new THREE.CylinderGeometry(a, b, h, n).translate(x, y, z);
export const bar = (a, b, r, n = 4, r2 = r) => { const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), l = d.length(); return new THREE.CylinderGeometry(r2, r, l, n).translate(0, l / 2, 0).applyMatrix4(new THREE.Matrix4().compose(A, new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()), new THREE.Vector3(1, 1, 1))); };
export const join = (list) => { const g = mergeGeometries(list.map((q) => { const o = q.index ? q.toNonIndexed() : q; for (const k of Object.keys(o.attributes)) if (!['position', 'normal', 'color'].includes(k)) o.deleteAttribute(k); return o; })); list.forEach((q) => q.dispose()); return g; };
export const hash = (a, b) => { const s = Math.sin(a * 91.7 + b * 47.3) * 43758.5453; return s - Math.floor(s); };
export const C = (c, k = 1) => new THREE.Color(c).multiplyScalar(k);
/** A slanted roof with four sides: w x d at the eaves, h high, curling up a little at the corners like in the east. */
const roof = (w, d, h, color, y = 0, curl = 0.18) => { const g = new THREE.CylinderGeometry(0.3, 1, 1, 4, 3).rotateY(Math.PI / 4).scale(w * 0.707, h, d * 0.707).translate(0, y + h / 2, 0), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = clamp((p.getY(i) - y) / h, 0, 1), e = Math.min(Math.abs(p.getX(i)) / (w / 2), Math.abs(p.getZ(i)) / (d / 2)); p.setY(i, y + h * u ** 1.5 + (u < 0.05 ? curl * h * e ** 3 : 0)); } g.computeVertexNormals(); return paint(g, color); };

/** Less haze for what has to be seen from far away. `k`: share of the usual, squared distances. */
export function clearer(m, k = 0.2) {
  const was = m.onBeforeCompile, key = Object.hasOwn(m, 'customProgramCacheKey') ? m.customProgramCacheKey() : `${was}`;
  m.onBeforeCompile = (s, r) => { was?.call(m, s, r); s.fragmentShader = s.fragmentShader.replace('#include <fog_fragment>', `#ifdef USE_FOG\n  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth * ${k.toFixed(3)}));\n#endif`); };
  m.customProgramCacheKey = () => `clearer-${k}-${key}`; return m;
}

export const places = {
  // ---- building blocks ----
  /** A wall of land along the course: cliffs, hills or mountains. `high(s)`: metres, `off`: from the edge of the water, `deep`: to its far foot.
   *  `cross`: its profile as [share of deep, share of high], `tint(c, u, i)`: colours by height instead of the three `tones`. */
  _range(a, b, side, { off = 40, deep = 90, high, step = 15, tones, snow = null, steep = 0.5, rough = 1, strata = 0.8, ice = false, k = 0.45, ridge = null, cross = null, tint = null }) {
    const T = this.track, pos = [], col = [], c = new THREE.Color(), t = (tones || []).map((x) => C(x)), white = snow && C('#f4f9ff'), loc = {}, seed = side * 7 + a * 0.01; let last = null, i = 0;
    cross ||= [[0, 0], [0.1, steep], [0.2, steep + 0.18], [0.42, 1], [0.62, 0.9], [1, 0]]; const J = cross.length - 1;
    for (let s = a; s <= b + 0.1; s += step, i++) {
      const fade = smooth(a, a + 60, s) * (1 - smooth(b - 60, b, s)), H = Math.max(4, high(s) * (0.35 + 0.65 * fade)), at = s > T.last - 4 || s < T.first + 4 ? null : s, foot = T.bank(s, side) + off, base = Math.max(0, T.heightAt(s));
      const row = cross.map(([f, u], j) => {
        const lat = side * (foot + f * deep + (j && j < J ? rough * 7 * (hash(i, j + seed) - 0.5) : 0)), p = at === null ? this._out(s, lat) : T.at(s, lat, {});
        const o = T.locate(p.x, p.z, -1, loc), near = Math.abs(o.lat) < T.bank(o.s, Math.sign(o.lat) || 1) + off * 0.75;
        const y = near ? -7 : u ? base * (1 - f) + H * u * (1 + rough * 0.16 * (hash(i + 3, j + seed) - 0.5)) : -6; return [p.x, y, p.z, near];
      });
      if (ridge) ridge.push(row[3][3] ? null : { x: row[3][0], y: row[3][1], z: row[3][2], s });
      if (last) for (let j = 0; j < J; j++) for (const tri of side > 0 ? [[last[j], last[j + 1], row[j]], [last[j + 1], row[j + 1], row[j]]] : [[last[j], row[j], last[j + 1]], [last[j + 1], row[j], row[j + 1]]]) {
        if (tri.every((v) => v[1] < -5)) continue; const y = (tri[0][1] + tri[1][1] + tri[2][1]) / 3, u = clamp((y - base) / H, 0, 1);
        if (tint) tint(c, u, i); else c.copy(t[0]).lerp(t[1], smooth(0, 0.4, u)).lerp(t[2], smooth(0.45, 0.95, u)); if (white) c.lerp(white, smooth(snow - 0.12, snow + 0.1, u + 0.16 * (hash(i, j + 5) - 0.5)));
        c.multiplyScalar(0.88 + 0.24 * hash(i * 3 + j, seed)); for (const v of tri) { pos.push(v[0], v[1], v[2]); col.push(c.r, c.g, c.b); }
      }
      last = row;
    }
    if (!pos.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    if (ice) g.computeVertexNormals(); else soften(g, 0.72);
    const m = ice ? this._std('#ffffff', { vertexColors: true, flatShading: true, roughness: 0.3, side: THREE.DoubleSide, emissive: '#2b86c8', emissiveIntensity: 0.16 }) : landMaterial(this.world, { strata });
    this.cut(new THREE.Mesh(g, clearer(m, k)), 700);
  },
  /** World point `lat` right of the line on which the course goes on for ever, past the water behind the finish. */
  _out(s, lat = 0, y = 0) { const T = this.track, e = T.at(T.length, 0, {}), d = s - T.length; return { x: e.x + e.tx * d - e.tz * lat, y, z: e.z + e.tz * d + e.tx * lat, yaw: e.yaw, tx: e.tx, tz: e.tz, s }; },
  /** Something that stands once, at a point of the kind `_out` gives. `solid`: painted shapes; `glow`: lit ones. */
  _stand(p, solid, { glow = null, k = 0.25, rough = 0.75, metal = 0.05, flat = true, bright = 1.4, scale = 1, turn = 0, warm = null } = {}) {
    const g = new THREE.Group(), put = (list, m) => { const q = new THREE.Mesh(join(list), clearer(m, k)); q.userData.quiet = true; g.add(q); return q; };
    if (solid?.length) put(solid, this._std('#ffffff', { vertexColors: true, flatShading: flat, roughness: rough, metalness: metal, side: THREE.DoubleSide, ...(warm && { emissive: warm }) }));
    if (glow?.length) put(glow, new THREE.MeshBasicMaterial({ vertexColors: true, color: C('#ffffff', bright), side: THREE.DoubleSide }));
    g.position.set(p.x, p.y || 0, p.z); g.rotation.y = p.yaw + turn; g.scale.setScalar(scale); this.world.scene.add(g); g.updateMatrixWorld(true);
    const r = new THREE.Box3().setFromObject(g).getBoundingSphere(new THREE.Sphere()); this.keep(g, { center: r.center, radius: r.radius + 500 }); return g;
  },
  /** A single mountain: `prof` is [radius, height] from the foot up, 0 to 1. */
  _peak(p, R, H, prof, tone, { seg = 40, lumps = 0.12, k = 0.1, land = false } = {}) {
    const ph = [1, 2, 3].map(() => this.rand() * 6), pos = [], col = [], c = new THREE.Color(), at = (i, j) => { const a = (j / seg) * 6.2832, [r, y] = prof[i], n = 1 + lumps * (Math.sin(a * 3 + ph[0] + y * 2) * 0.6 + Math.sin(a * 7 + ph[1]) * 0.35 + Math.sin(a * 13 + ph[2] - y * 4) * 0.25); return [Math.cos(a) * R * r * n, y * H - 4, Math.sin(a) * R * r * n, y, a]; };
    for (let i = 0; i + 1 < prof.length; i++) for (let j = 0; j < seg; j++) { const [A, B, D, F] = [at(i, j), at(i, j + 1), at(i + 1, j), at(i + 1, j + 1)]; for (const t of [[A, D, B], [B, D, F]]) for (const v of t) { tone(c, v[3], v[4]); pos.push(v[0], v[1], v[2]); col.push(c.r, c.g, c.b); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); soften(g, 0.4);
    const m = new THREE.Mesh(g, clearer(land ? landMaterial(this.world, { strata: 0.5 }) : this._std('#ffffff', { vertexColors: true, roughness: 0.95 }), k)); m.position.set(p.x, 0, p.z); m.userData.quiet = true; this.world.scene.add(m); this.keep(m, { center: p, radius: R + 1500 }); return m;
  },
  _windows(base, on, share = 0.5) { return canvasTexture(64, 128, (c, W, H) => { c.fillStyle = base; c.fillRect(0, 0, W, H); for (let y = 4; y < H - 4; y += 8) for (let x = 4; x < W - 4; x += 8) if (this.rand() < share) { c.fillStyle = on[Math.floor(this.rand() * on.length)]; c.fillRect(x, y, 5, 5); } }); },
  _wander(s, lo, hi, q = 0) { return lerp(lo, hi, clamp(0.5 + 0.3 * Math.sin(s * 0.011 + q) + 0.24 * Math.sin(s * 0.029 + q * 2.3) + 0.12 * Math.sin(s * 0.071 + q * 4), 0, 1)); },

  // ---- landscapes ----
  /** Red canyon walls in bands, and flat-topped buttes behind them. */
  _mesas(a, b) {
    const { rand } = this, land = ['#8c4a30', '#c1693f', '#e2a06a'], list = [];
    for (const side of [-1, 1]) this._range(a, b, side, { off: 36, deep: 150, high: (s) => this._wander(s, 26, 78, side * 2), tones: land, steep: 0.62, strata: 1 });
    for (let s = a + 60; s < b; s += 95) for (const side of [-1, 1]) { if (rand() > 0.7) continue; const p = this._spot(s + rand() * 50, side, 200 + rand() * 230, 60, false); if (p) list.push({ m: mat(p.x, -4, p.z, rand() * 6, 34 + rand() * 40, 70 + rand() * 75, 30 + rand() * 34) }); }
    const bits = [[1.35, 0, 0.3, land[0]], [1, 0.3, 0.25, land[1]], [0.96, 0.55, 0.12, '#a4552f'], [0.92, 0.67, 0.2, '#cf7d4b'], [0.95, 0.87, 0.08, '#8f4a2c'], [0.9, 0.95, 0.05, land[2]]].map(([r, y, h, c], i) => paint(cyl(r * (i ? 0.97 : 0.76), r, h, 9).rotateY(i * 0.3).translate(0, y + h / 2, 0), c));
    this.add(join(bits), clearer(this._std('#ffffff', { vertexColors: true, flatShading: true, roughness: 0.95 }), 0.4), list);
  },
  /** Dark mountains straight out of the sea, snow on their heads. */
  _fjord(a, b) {
    for (const side of [-1, 1]) this._range(a, b, side, { off: 52, deep: 210, high: (s) => this._wander(s, 80, 185, side * 3), tones: ['#38505a', '#4a6350', '#69777e'], snow: 0.6, steep: 0.42, rough: 1.8, step: 20, strata: 0.6, k: 0.3 });
    // Meltwater falling down them.
    const veil = [], { rand } = this; for (let s = a + 90; s < b - 60; s += 170) { const side = rand() < 0.5 ? -1 : 1, p = this._spot(s, side, 62, 40, false); if (p) veil.push({ m: mat(p.x, -2, p.z, p.yaw - side * Math.PI / 2, 3 + rand() * 3, 48 + rand() * 26, 1) }); }
    const g = new THREE.PlaneGeometry(1, 1, 3, 8).translate(0, 0.5, 0), q = g.attributes.position; for (let i = 0; i < q.count; i++) { const y = q.getY(i); q.setXYZ(i, q.getX(i) * (1.5 - y) + 0.3 * Math.sin(y * 9), y, -y * 22); }
    const map = canvasTexture(64, 256, (c, W, H) => { c.fillStyle = '#000'; c.fillRect(0, 0, W, H); for (let i = 0; i < 90; i++) { c.fillStyle = `rgba(255,255,255,${0.1 + rand() * 0.35})`; const x = 8 + rand() * 46, y = rand() * H, h = 30 + rand() * 90; for (const o of [0, -H]) c.fillRect(x, y + o, 1 + rand() * 4, h); } }); map.wrapT = THREE.RepeatWrapping; (this.lava ||= []).push(map); this.pour ||= [];
    this.add(g, clearer(new THREE.MeshBasicMaterial({ alphaMap: map, color: '#eefaff', transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }), 0.4), veil);
  },
  /** Between two walls of ice, mountains behind. */
  _glacier(a, b) {
    for (const side of [-1, 1]) {
      this._range(a, b, side, { off: 27, deep: 60, high: (s) => this._wander(s, 20, 44, side), tones: ['#5fb0dc', '#a9dcf3', '#eefaff'], ice: true, steep: 0.8, rough: 1.3, step: 9 });
      this._range(a, b, side, { off: 150, deep: 260, high: (s) => this._wander(s, 120, 210, side * 5), tones: ['#45606c', '#5a737e', '#8397a1'], snow: 0.45, steep: 0.4, rough: 2, step: 26, k: 0.25 });
    }
  },
  /** A big city's waterfront in daylight: glass and concrete, a red lattice tower, and a suspension bridge over the course. */
  _harbour(a, b) {
    const { rand } = this, L = [[], [], []];
    for (let s = a + 30; s < b; s += 24) for (const side of [-1, 1]) for (const off of [48, 95, 150]) { if (rand() > 0.62) continue; const p = this._spot(s + rand() * 14, side, off + rand() * 30, 26); if (!p) continue; const w = 13 + rand() * 13; L[Math.floor(rand() * 3)].push({ m: mat(p.x, -1, p.z, p.yaw + (rand() < 0.3 ? 0.5 : 0), w, 22 + rand() ** 2 * (off > 60 ? 130 : 48), w * (0.7 + rand() * 0.5)), c: C(['#ffffff', '#dfe8f2', '#f4e6da'][Math.floor(rand() * 3)], 0.8 + rand() * 0.3) }); }
    const lit = this.world.theme.night;
    [['#aebccb', ['#5e7d9c', '#7597b5', '#dff0ff']], ['#d9d3c9', ['#59697a', '#75818c']], ['#7f9db6', ['#a8c8df', '#5b7f9d', '#c9e4f5']]].forEach(([base, on], i) => { const g = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0); for (let k = 8; k < 16; k++) g.attributes.uv.setXY(k, 0.001, 0.001); const map = this._windows(base, on, 0.8); this.add(g, clearer(this._std('#ffffff', { map, roughness: 0.4, metalness: 0.15, ...(lit ? { emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.4 } : {}) }), 0.6), L[i]); });
    const t = this._spot(lerp(a, b, 0.35), 1, 120, 40, false); if (t) this._stand({ ...t, y: 0 }, this._lattice(150, '#f0532d', '#fff3ea'), { k: 0.4 });
    this._bridge(lerp(a, b, 0.72), { rise: 27, tower: 74, span: 230, color: '#eef3f7', deck: '#8d99a6' });
  },
  /** A tower of four legs that lean together, with two decks. H metres high. */
  _lattice(H, color, second = color, foot = 0.21) {
    const out = [], wide = (u) => H * foot * ((1 - u) ** 2.6 * 0.86 + 0.14 * (1 - u) + 0.012), N = 13, u = (i) => 1 - (1 - i / N) ** 1.25;
    for (let i = 0; i < N; i++) { const [u0, u1] = [u(i), u(i + 1)], [w0, w1] = [wide(u0), wide(u1)], [y0, y1] = [u0 * H, u1 * H], tone = i % 4 < 2 ? color : second, r = H * lerp(0.0085, 0.003, u0);
      for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const t = i < 5 ? 0.3 : 0; for (const [dx, dz] of t ? [[0, 0], [-x * t, 0], [0, -z * t], [-x * t, -z * t]] : [[0, 0]]) out.push(paint(bar([(x + dx) * w0, y0, (z + dz) * w0], [(x + dx) * w1, y1, (z + dz) * w1], r), tone)); if (t) for (const [p, q] of [[[0, 0], [-x * t, 0]], [[0, 0], [0, -z * t]]]) out.push(paint(bar([(x + p[0]) * w0, y0, (z + p[1]) * w0], [(x + q[0]) * w1, y1, (z + q[1]) * w1], r * 0.6, 3), tone), paint(bar([(x + q[0]) * w0, y0, (z + q[1]) * w0], [(x + p[0]) * w1, y1, (z + p[1]) * w1], r * 0.6, 3), tone)); }
      if (i > 4) for (const [A, B] of [[[-1, -1], [1, -1]], [[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]]]) out.push(paint(bar([A[0] * w0, y0, A[1] * w0], [B[0] * w1, y1, B[1] * w1], r * 0.55, 3), tone), paint(bar([B[0] * w0, y0, B[1] * w0], [A[0] * w1, y1, A[1] * w1], r * 0.55, 3), tone)); }
    for (const [v, k] of [[0.19, 1.16], [0.38, 1.3], [0.9, 2]]) { const w = wide(v) * 2 * k; out.push(paint(box(w, H * 0.014, w, 0, v * H, 0), second), paint(box(w * 0.92, H * 0.012, w * 0.92, 0, v * H + H * 0.016, 0), color)); }
    for (const r of [0, 1]) for (const s of [-1, 1]) { const w = wide(0) * 0.72, ring = new THREE.TorusGeometry(w, H * 0.006, 4, 18, Math.PI).scale(1, 1.15, 1).translate(0, H * 0.055, s * wide(0.1) * 0.98); out.push(paint(r ? ring.rotateY(Math.PI / 2) : ring, second)); }
    out.push(paint(cyl(H * 0.002, H * 0.006, H * 0.09, 5, 0, H * 1.045, 0), second)); return out;
  },
  /** A suspension bridge across the course at s. */
  _bridge(s, { rise = 26, tower = 70, span = 220, color = '#e8eef4', deck = '#7d8894', glow = null } = {}) {
    const T = this.track, p = s > T.last ? this._out(s) : T.at(s, 0, {}); if (T.fallAt(s, 40, 40)) return; const h = span / 2, out = [paint(box(span * 2, 2.2, 13, 0, rise, 0), deck), paint(box(span * 2, 0.8, 13.6, 0, rise + 1.6, 0), color)], lamps = [];
    const feet = Math.max(T.bank(Math.min(s, T.last), 1), T.bank(Math.min(s, T.last), -1)) + 20, X = Math.max(feet, h * 0.5);
    for (const x of [-X, X]) { for (const z of [-5.6, 5.6]) out.push(paint(box(3.4, tower + 8, 2.6, x, tower / 2 - 4, z), color)); for (const y of [rise - 4, tower * 0.72, tower]) out.push(paint(box(3.2, 2.4, 13, x, y, 0), color)); }
    const cable = (x) => { const u = Math.abs(x) / X; return u <= 1 ? rise + 4 + (tower - rise - 4) * u * u : lerp(tower, rise + 2, (u - 1) / (span / X - 1)); };
    for (const z of [-5.6, 5.6]) for (let x = -span; x < span; x += 11) { out.push(paint(bar([x, cable(x), z], [Math.min(span, x + 11), cable(Math.min(span, x + 11)), z], 0.42, 4), color), paint(bar([x, rise, z], [x, cable(x), z], 0.14, 3), color)); if (glow) lamps.push(paint(box(0.9, 0.9, 0.9, x, cable(x), z), glow)); }
    this._stand({ ...p, y: 0 }, out, { glow: lamps, k: 0.45, turn: 0 });
  },
  /** Low green hills under cherry trees in full bloom, with pagodas. */
  _sakura(a, b) {
    const { rand } = this, trees = [], pag = [], lamps = [];
    for (const side of [-1, 1]) this._range(a, b, side, { off: 38, deep: 170, high: (s) => this._wander(s, 14, 44, side * 4), tones: ['#6f8d58', '#5f8a4d', '#4b7448'], steep: 0.3, rough: 0.6, strata: 0.2, step: 18 });
    for (let s = a + 12; s < b; s += 8.5) for (const side of [-1, 1]) { if (rand() > 0.72) continue; const p = this._spot(s + rand() * 7, side, 26 + rand() ** 1.6 * 24, 8, false); if (p) trees.push({ m: mat(p.x, 1.4 + rand() * 2, p.z, rand() * 6, 2 + rand() * 1.5), c: C(['#ffffff', '#ffdbe7', '#ffb9d2'][Math.floor(rand() * 3)]) }); }
    this.add(join([paint(bar([0, -2, 0], [0.3, 2.2, 0], 0.32, 6, 0.2), '#4b3733'), paint(bar([0.3, 2, 0], [1.7, 3.7, 0.4], 0.17, 4, 0.08), '#4b3733'), paint(bar([0.3, 2, 0], [-1.3, 3.8, -0.4], 0.17, 4, 0.08), '#4b3733'), ...[[0.2, 4.7, 0, 2], [2, 4, 0.5, 1.5], [-1.7, 4.1, -0.5, 1.6], [0.3, 4, 1.6, 1.4], [0.2, 4.1, -1.7, 1.4]].map(([x, y, z, r]) => paint(new THREE.IcosahedronGeometry(r, 1).scale(1, 0.74, 1).translate(x, y, z), '#ff9fc0', (q) => 0.5 + 0.11 * q))]), clearer(this._std('#ffffff', { vertexColors: true, flatShading: true, roughness: 0.9 }), 0.6), trees);
    for (let s = a + 130; s < b - 60; s += 310) { const side = rand() < 0.5 ? -1 : 1, p = this._spot(s, side, 58, 16, false); if (p) pag.push({ m: mat(p.x, 8, p.z, p.yaw, 1.5) }); }
    this.add(join(this._pagoda()), clearer(this._std('#ffffff', { vertexColors: true, flatShading: true, roughness: 0.7 }), 0.4), pag);
    for (let s = a + 20; s < b; s += 34) for (const side of [-1, 1]) { const p = this._spot(s, side, 11, 4, false); if (p) lamps.push({ m: mat(p.x, p.y + 0.4, p.z, p.yaw) }); }
    this.add(join([paint(box(1.5, 0.35, 1.5), '#5d4335'), paint(box(1.1, 1.5, 1.1, 0, 0.95, 0), '#ffd9a6'), paint(box(1.4, 0.2, 1.4, 0, 1.8, 0), '#5d4335')]), new THREE.MeshBasicMaterial({ vertexColors: true }), lamps);
  },
  _pagoda(tiers = 5, red = '#c8412c', tile = '#38505f', wall = '#f3e8d6') {
    const out = [paint(box(15, 9, 15, 0, -3.2, 0), '#8d8a80')]; let y = 1.4, w = 9;
    for (let i = 0; i < tiers; i++) { out.push(paint(box(w, 3.6, w, 0, y + 1.8, 0), wall)); for (const x of [-1, 1]) for (const z of [-1, 1]) out.push(paint(box(0.5, 3.6, 0.5, (x * w) / 2, y + 1.8, (z * w) / 2), red)); out.push(paint(box(w * 1.12, 0.4, w * 1.12, 0, y + 0.3, 0), red), roof(w * 1.75, w * 1.75, 2.1, tile, y + 3.5)); y += 4.6; w *= 0.87; }
    out.push(paint(cyl(0.12, 0.25, 7, 6, 0, y + 3.4, 0), '#caa24a')); for (let i = 0; i < 5; i++) out.push(paint(cyl(0.75 - i * 0.1, 0.75 - i * 0.1, 0.16, 10, 0, y + 1.6 + i * 0.8, 0), '#caa24a')); return out;
  },
  /** Limestone towers in the mist, green on top. */
  _karst(a, b) {
    const { rand } = this, lists = [[], [], []];
    const put = (s, side, off, R, H) => { const p = this._spot(s, side, off + R, R * 0.8, false); if (p) { lists[Math.floor(rand() * 3)].push({ m: mat(p.x, -4, p.z, rand() * 6, R, H, R * (0.8 + rand() * 0.4)), c: C('#ffffff', 0.86 + rand() * 0.25) }); this.feet.push({ x: p.x, z: p.z, r: R }); } };
    for (let s = a + 20; s < b; s += 46) for (const side of [-1, 1]) { if (rand() < 0.55) put(s + rand() * 30, side, 22 + rand() * 26, 13 + rand() * 12, 42 + rand() * 55); if (rand() < 0.75) put(s + rand() * 40, side, 85 + rand() * 90, 24 + rand() * 24, 85 + rand() * 85); if (rand() < 0.6) put(s + rand() * 40, side, 230 + rand() * 240, 40 + rand() * 45, 120 + rand() * 120); }
    lists.forEach((list, v) => {
      const seg = 12, prof = [[1.12, 0], [1, 0.12], [0.93, 0.35], [0.85, 0.58], [0.7, 0.78], [0.45, 0.93], [0.02, 1]], pos = [], col = [], c = new THREE.Color(), at = (i, j) => { const q = (j / seg) * 6.2832, [r, y] = prof[i], n = 1 + 0.16 * Math.sin(q * 2 + v * 2) + 0.12 * Math.sin(q * 5 + v + y * 3) + 0.08 * (hash(i + v * 9, j % seg) - 0.5); return [Math.cos(q) * r * n, y, Math.sin(q) * r * n]; };
      for (let i = 0; i + 1 < prof.length; i++) for (let j = 0; j < seg; j++) { const [A, B, D, F] = [at(i, j), at(i, j + 1), at(i + 1, j), at(i + 1, j + 1)]; for (const t of [[A, D, B], [B, D, F]]) { const y = (t[0][1] + t[1][1] + t[2][1]) / 3, green = clamp(smooth(0.55, 0.85, y) + (1 - smooth(0.02, 0.2, y)) + 0.24 * hash(i + v, j), 0, 1); c.set(hash(j, i + v) < 0.5 ? '#b3b3a5' : '#bcbbac').lerp(C(hash(i, j + v) < 0.5 ? '#547c49' : '#5c8549'), green * 0.85); for (const p of t) { pos.push(...p); col.push(c.r, c.g, c.b); } } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
      this.add(g, clearer(this._std('#ffffff', { vertexColors: true, flatShading: true, roughness: 0.95 }), 0.5), list);
    });
  },
  /** Green mountains with the Great Wall along their ridges. */
  _rampart(a, b) {
    for (const side of [-1, 1]) { const ridge = []; this._range(a, b, side, { off: 34, deep: 170, high: (s) => this._wander(s, 34, 92, side * 6), tones: ['#5d7a45', '#4f7443', '#76805a'], steep: 0.4, rough: 0.7, strata: 0.35, ridge }); this._wall(ridge); }
  },
  /** Wall and watchtowers over a line of points; null leaves a gap. */
  _wall(line, { every = 7, tall = 6, wide = 6, k = 0.35 } = {}) {
    const seg = [], teeth = [], towers = [], fires = [];
    for (let i = 0; i + 1 < line.length; i++) {
      const A = line[i], B = line[i + 1]; if (!A || !B) continue; const dx = B.x - A.x, dz = B.z - A.z, l = Math.hypot(dx, dz) || 1, yaw = Math.atan2(dx, dz), n = Math.max(1, Math.round(l / 5));
      for (let j = 0; j < n; j++) { const f = (j + 0.5) / n, x = A.x + dx * f, z = A.z + dz * f, y = lerp(A.y, B.y, f); seg.push({ m: mat(x, y - 5, z, yaw, wide, tall + 5, l / n + 0.5) }); teeth.push({ m: mat(x, y + tall, z, yaw, wide, 1, l / n) }); }
      if (i % every === 3) { towers.push({ m: mat(A.x, A.y - 3, A.z, yaw) }); fires.push({ m: mat(A.x, A.y + tall + 11.4, A.z, 0, 1) }); }
    }
    const stone = () => clearer(this._std('#ffffff', { vertexColors: true, flatShading: true, roughness: 0.95 }), k);
    this.add(paint(box(1, 1, 1, 0, 0.5, 0), '#b3a386', (y) => 0.72 + 0.3 * y), stone(), seg); this.add(join([-1, 1].flatMap((x) => [-0.25, 0.25].map((z) => paint(box(0.13, 1.7, 0.27, x * 0.44, 0.7, z), '#c2b394')))), stone(), teeth);
    this.add(join(this._tower()), stone(), towers); this.add(new THREE.OctahedronGeometry(1.5, 0).scale(1, 1.7, 1), clearer(new THREE.MeshBasicMaterial({ color: C('#ff9a3a', 1.9) }), 0.1), fires);
  },
  _tower() { const out = [paint(box(11, 14, 11, 0, 6, 0), '#ad9d80', (y) => 0.8 + 0.02 * y), paint(box(12.2, 1.2, 12.2, 0, 13.4, 0), '#c4b596')]; for (const x of [-5.4, -1.8, 1.8, 5.4]) for (const z of [-5.6, 5.6]) out.push(paint(box(2, 1.8, 0.9, x, 14.8, z), '#c4b596'), paint(box(0.9, 1.8, 2, z, 14.8, x), '#c4b596')); for (const x of [-2.6, 2.6]) for (const s of [-1, 1]) out.push(paint(box(1.7, 2.8, 0.3, x, 9.4, s * 5.55), '#2c261f'), paint(box(0.3, 2.8, 1.7, s * 5.55, 9.4, x), '#2c261f')); return out; },

  // ---- gateways half way, in the style of the leg ----
  /** False where the leg has none of its own. Posts have to stand at half the span: that is where the physics has them. */
  _portal(set, w, h, add) {
    const std = (o) => this._std('#ffffff', { vertexColors: true, flatShading: true, roughness: 0.8, ...o }), out = [], x = w / 2;
    if (set === 'mesas') { const tone = ['#a4552f', '#c1693f', '#d98c58', '#8c4a30']; for (let r = 0; r < 2; r++) for (let i = 0; i <= 18; i++) { const u = (i / 18) * Math.PI, k = 3.6 + 2.6 * Math.abs(Math.cos(u)) ** 2 + hash(i, r); out.push(paint(new THREE.DodecahedronGeometry(k, 0).rotateY(i).translate(Math.cos(u) * (x + 2.6), Math.sin(u) ** 0.72 * (h + 3.2) - 0.6, (r - 0.5) * 4.6), tone[(i + r) % 4])); } add(join(out), std()); return true; }
    if (set === 'glacier' || set === 'fjord') { for (let r = 0; r < 2; r++) for (let i = 0; i <= 16; i++) { const u = (i / 16) * Math.PI, k = 2.9 + 1.8 * Math.abs(Math.cos(u)) + hash(i, r); out.push(paint(cyl(k * 0.7, k, 7.4, 6).rotateZ(u - Math.PI / 2 + (hash(i, 4) - 0.5) * 0.4).translate(Math.cos(u) * (x + 2.4), Math.sin(u) ** 0.8 * (h + 2.6) - 0.4, (r - 0.5) * 3.8), ['#8fd0ef', '#c6ebfb', '#ecfaff'][(i + r) % 3])); } add(join(out), std({ roughness: 0.2, emissive: '#2b86c8', emissiveIntensity: 0.25 })); return true; }
    if (set === 'sakura' || set === 'harbour') { add(join(this._torii(w, h)), std({ roughness: 0.5 })); return true; }
    if (set === 'karst' || set === 'rampart') {
      const red = '#b8332a', gold = '#e8b44a', tile = '#2f6b57'; for (const s of [-1, 1]) for (const q of [1, 0.52]) out.push(paint(cyl(1, 1.15, h + 8, 10, s * x * q, (h + 8) / 2 - 5 + (q < 1 ? h + 9 : 0) * 0, 0).scale(1, q < 1 ? 0 : 1, 1), red));
      const solid = out.filter((g, i) => i % 2 === 0); out.filter((g, i) => i % 2).forEach((g) => g.dispose());
      for (const s of [-1, 1]) solid.push(paint(box(4, 3, 4, s * x, 0, 0), '#a79f90')); solid.push(paint(box(w + 3, 2.4, 1.5, 0, h, 0), red), paint(box(w + 1, 0.5, 1.7, 0, h + 1.5, 0), gold), paint(box(w * 0.5, 2.6, 1.3, 0, h + 3.4, 0), '#1f4f86'), paint(box(w * 0.5 + 1, 0.4, 1.6, 0, h + 4.8, 0), gold), roof(w * 0.62, 7, 3, tile, h + 5), roof(w * 0.3, 6, 2.4, tile, h + 1.8).translate(-w * 0.41, 0, 0), roof(w * 0.3, 6, 2.4, tile, h + 1.8).translate(w * 0.41, 0, 0)); add(join(solid), std({ roughness: 0.55 }));
      const lamps = []; for (let i = -3; i <= 3; i++) if (i) lamps.push(paint(new THREE.SphereGeometry(0.95, 10, 7).scale(1, 1.15, 1).translate((i * w) / 7.5, h - 2.7, 0), '#ff5a34')); add(join(lamps), new THREE.MeshBasicMaterial({ vertexColors: true, color: C('#ffffff', 1.5) })); return true;
    }
    return false;
  },
  /** A gate of two posts and two beams, w between the posts and h to the lower beam. */
  _torii(w, h, red = '#dc4327', cap = '#23202a') {
    const x = w / 2, r = Math.max(0.9, w * 0.022), top = h * 1.24 + 1.5, out = []; for (const s of [-1, 1]) { out.push(paint(bar([s * (x + r * 1.4), -6, 0], [s * (x - r * 0.4), top, 0], r * 1.25, 14, r), red), paint(cyl(r * 1.7, r * 1.9, r * 2.2, 14, s * (x + r), r * 0.5, 0), cap)); for (const z of [-1, 1]) out.push(paint(cyl(r * 0.6, r * 0.7, h * 0.55, 10, s * x, h * 0.2, z * r * 4), red), paint(box(r * 0.7, r * 0.7, r * 8, s * x, h * 0.34, 0), red)); }
    out.push(paint(box(w * 1.08, r * 1.5, r * 1.3, 0, h, 0), red), paint(box(r * 2.6, top - h, r * 0.8, 0, (h + top) / 2, 0), cap));
    for (const [y, t, k, c] of [[top, r * 1.7, 1.24, red], [top + r * 1.5, r * 1.1, 1.34, cap]]) { const g = new THREE.BoxGeometry(w * k, t, r * 2.2, 14, 1, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + y + (Math.abs(p.getX(i)) / (w * k * 0.5)) ** 3 * r * 1.9); g.computeVertexNormals(); out.push(paint(g, c)); } return out;
  },

  // ---- finales ----
  /** Over the crest of a great arch dam and down its face: intake towers on the lake, power houses at the foot, a bridge high over the finish. */
  _dam() {
    const T = this.track, f = T.falls.at(-1), L = T.length, lip = f ? f.s0 : L - 480, H = f ? f.top : 0, half = T.half, gap = half + 11, W = 260; if (!f) return;
    for (const side of [-1, 1]) this._range(lip - 60, T.last - 6, side, { off: 30, deep: 150, high: (s) => this._wander(s, 74, 104, side * 2) - (s < lip ? 0 : 0), tones: ['#5b4034', '#7a4d38', '#b57750'], steep: 0.74, rough: 1.3, strata: 1, k: 0.35 });
    const p = T.at(lip + 5, 0, {}), stone = '#d8cfbd', dark = '#b7ad99', solid = [], glow = [], bend = (x) => -(x * x) / 620, N = 26;
    // The wall, either side of the spillway: thick at the foot, bowed towards the lake. +z runs down the river.
    for (const s of [-1, 1]) for (let i = 0; i < N; i++) {
      const x0 = gap + ((W - gap) * i) / N, x1 = gap + ((W - gap) * (i + 1)) / N, g = new THREE.BufferGeometry(), prof = [[-H - 8, 34], [-H * 0.7, 21], [-H * 0.4, 11], [-H * 0.15, 5.6], [7, 5]], v = []; const at = (x, [y, z]) => [s * x, y, z + bend(x)];
      for (let j = 0; j + 1 < prof.length; j++) { const A = at(x0, prof[j]), B = at(x1, prof[j]), D = at(x0, prof[j + 1]), F = at(x1, prof[j + 1]); v.push(...A, ...B, ...D, ...B, ...F, ...D); }
      for (const [a, b] of [[[7, 5], [7, -6]], [[7, -6], [-14, -6]]]) { const A = at(x0, a), B = at(x1, a), D = at(x0, b), F = at(x1, b); v.push(...A, ...B, ...D, ...B, ...F, ...D); } if (!i) { const at0 = prof.map((q) => at(x0, q)); for (let j = 0; j + 1 < at0.length; j++) v.push(...at0[j], ...at0[j + 1], s * x0, at0[j][1], -6, ...at0[j + 1], s * x0, at0[j + 1][1], -6, s * x0, at0[j][1], -6); }
      g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); solid.push(paint(g, i % 4 ? stone : dark, (y) => 0.8 + 0.2 * clamp((y + H) / H, 0, 1)), paint(box((W - gap) / N + 0.4, 1.4, 1, s * (x0 + x1) / 2, 7.7, 4.6 + bend((x0 + x1) / 2)), stone)); if (i % 3 === 1) { solid.push(paint(cyl(0.16, 0.2, 5, 5, s * x0, 10, 3.6 + bend(x0)), '#59616a')); glow.push(paint(new THREE.SphereGeometry(0.6, 8, 6).translate(s * x0, 12.7, 3.6 + bend(x0)), '#ffe2ad')); }
    }
    // Piers of the spillway, with a road over it.
    for (const s of [-1, 1]) { solid.push(paint(box(7, H + 34, 22, s * (gap + 1), 26 - (H + 34) / 2, 3), stone), paint(box(8.4, 2, 23.4, s * (gap + 1), 26.6, 3), dark), paint(box(5, 6, 8, s * (gap + 1), 30, 3), stone), paint(cyl(0.2, 0.3, 14, 6, s * (gap + 1), 39, 3), '#c9d3da')); for (let y = -H + 6; y < 22; y += 11) solid.push(paint(box(7.3, 0.7, 22.3, s * (gap + 1), y, 3), dark)); }
    solid.push(paint(box(gap * 2 + 4, 3, 10, 0, 20.4, 3), dark), paint(box(gap * 2 + 4, 1.4, 0.8, 0, 22.6, 7.8), stone), paint(box(gap * 2 + 4, 1.4, 0.8, 0, 22.6, -1.8), stone)); for (let x = -gap + 6; x < gap; x += 7) glow.push(paint(box(2.2, 0.5, 0.3, x, 19.8, -2.2), '#ffd48a'));
    // Four intake towers standing in the lake.
    for (const s of [-1, 1]) for (const [x, z] of [[gap + 34, -34], [gap + 66, -62]]) { const X = s * x; for (let i = 0; i < 12; i++) { const a = i * 0.5236; solid.push(paint(box(1.7, 30, 1.7, X + Math.cos(a) * 6.6, 4, z + Math.sin(a) * 6.6), stone)); } solid.push(paint(cyl(6.2, 6.6, 32, 12, X, 3, z), dark), paint(cyl(8, 8, 1.6, 12, X, 19.8, z), stone), paint(cyl(4.6, 5.4, 5, 12, X, 23, z), stone), paint(cyl(1.4, 4.6, 2.6, 12, X, 26.8, z), '#4e8a7c')); glow.push(paint(new THREE.SphereGeometry(0.8, 8, 6).translate(X, 29, z), '#ff6a4a')); solid.push(paint(bar([X, 18.6, z], [X, 8, bend(x) - 3], 1, 4), dark)); }
    // Power houses along the walls below, lit from inside.
    for (const s of [-1, 1]) { const x = s * (half + 20); solid.push(paint(box(15, 17, 120, x, -H + 6, 108), '#cbbfa8'), paint(box(16, 1.2, 121, x, -H + 15, 108), stone)); for (let z = 54; z < 166; z += 8) { solid.push(paint(box(0.8, 15, 2, x - s * 7.8, -H + 7, z), stone)); glow.push(paint(box(0.2, 8, 3, x - s * 7.65, -H + 8, z + 4), '#ffd796')); } }
    const g = this._stand({ ...p, y: H }, solid, { glow, k: 0.3, rough: 0.9, bright: 1.25 }); g.userData.landmark = 'dam';
    this._sign('HOOVER DAM', p, H + 20.4, -2.6, gap * 1.1, 2.6, '#f6e7c6', '#4a3a2b');
    // The arch bridge, high over the river behind the finish.
    const b = [], q = this._out(L + 118), R = 150, top = 92; for (const z of [-7, 7]) for (let i = 0; i < 24; i++) { const a = (i / 24) * 2 - 1, c = ((i + 1) / 24) * 2 - 1, y = (u) => top - 6 - 62 * u * u; b.push(paint(bar([a * R, y(a), z], [c * R, y(c), z], 2.3, 4), '#d6cdbd')); if (i % 3 === 0) b.push(paint(box(2.4, Math.max(2, top - y(a)), 2.4, a * R, (top + y(a)) / 2, z), '#cfc5b3')); }
    b.push(paint(box(560, 3.4, 22, 0, top + 1, 0), '#bfb5a4')); for (const s of [-1, 1]) { b.push(paint(box(560, 1.4, 0.6, 0, top + 3.4, s * 10.6), '#e2dacb')); for (const x of [R + 24, R + 70, R + 116]) b.push(paint(box(5, top + 8, 12, s * x, top / 2 - 4, 0), '#cfc5b3')); } this._stand(q, b, { k: 0.18, rough: 0.9 });
    this.mists = [[f.s1 - 8, 26]];
  },
  /** Letters across the course at height y, `ahead` metres along from p, readable for whoever comes. */
  _sign(text, p, y, ahead, w, h, ink, ground) {
    const map = canvasTexture(1024, 96, (c, W, H) => { c.fillStyle = ground; c.fillRect(0, 0, W, H); c.fillStyle = ink; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '800 74px "Barlow Condensed", Impact, sans-serif'; c.fillText(text.split('').join('\u200a'), W / 2, H / 2 + 4); });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), clearer(this._std('#ffffff', { map, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.45 }), 0.3)); m.position.set(p.x + p.tx * ahead, y, p.z + p.tz * ahead); m.rotation.y = p.yaw + Math.PI; m.userData.quiet = true; this.world.scene.add(m); this.keep(m, { center: p, radius: 40 });
  },
  /** The front of a tidewater glacier right across the end of the fjord. It calves while you come in. */
  _icefall() {
    const T = this.track, L = T.length, D = L + 462, pos = [], col = [], c = new THREE.Color(), N = 74, W = 380, prof = [[0, -6], [0.6, 0.2], [2.2, 0.55], [1.2, 0.86], [6, 1], [46, 1.12], [170, 1.5], [420, 2.3]];
    const tall = (i) => 104 + 17 * Math.sin(i * 0.33) + 11 * Math.sin(i * 0.81 + 1), at = (i, j) => { const u = (i / N) * 2 - 1, [z, y] = prof[j], fold = j < 5 ? 9 * Math.sin(i * 1.9) * (hash(i, 2) - 0.2) : 0, e = this._out(D + z + fold + 44 * u * u * (j > 5 ? 0 : -1), u * W * (1 + z / 900)); return [e.x, y < 0 ? y : y * tall(i) * (j > 0 && j < 6 ? 0.94 + 0.14 * hash(i, j) : 1), e.z]; };
    for (let i = 0; i < N; i++) for (let j = 0; j + 1 < prof.length; j++) { const [A, B, F, G] = [at(i, j), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1)]; for (const t of [[A, B, F], [B, G, F]]) { c.set(j > 4 ? '#f3faff' : hash(i, j + 3) < 0.34 ? '#4aa6dc' : hash(i, j) < 0.6 ? '#9ad6f2' : '#d6f1fd').multiplyScalar(0.9 + 0.2 * hash(i * 2, j)); for (const v of t) { pos.push(...v); col.push(c.r, c.g, c.b); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, clearer(this._std('#ffffff', { vertexColors: true, flatShading: true, roughness: 0.28, side: THREE.DoubleSide, emissive: '#2f8fd0', emissiveIntensity: 0.2 }), 0.14)); m.userData.quiet = true; m.userData.landmark = 'icefall'; const mid = this._out(D); this.world.scene.add(m); this.keep(m, { center: mid, radius: 900 });
    for (const [d, lat, R, H] of [[1150, -520, 520, 420], [1350, 120, 620, 520], [1100, 640, 480, 390]]) this._peak(this._out(L + d, lat), R, H, [[1, 0], [0.8, 0.14], [0.56, 0.38], [0.36, 0.62], [0.17, 0.85], [0.01, 1]], (k, y, a) => k.set('#5a717e').lerp(C('#f6fbff'), smooth(0.18, 0.42, y + 0.09 * Math.sin(a * 9))), { lumps: 0.2, k: 0.06 });
    // Three slabs that lean out and go down, one after the other.
    this.slabs = [-95, 40, 150].map((lat, i) => { const s = new THREE.Mesh(paint(cyl(12, 17, 92, 7), '#bfe8fb', (y) => 0.86 + 0.002 * y), clearer(this._std('#ffffff', { vertexColors: true, flatShading: true, roughness: 0.25, emissive: '#2f8fd0', emissiveIntensity: 0.25 }), 0.14)), p = this._out(D - 13 - 44 * (lat / W) ** 2, lat); s.position.set(p.x, 41, p.z); s.rotation.y = p.yaw; s.rotation.order = 'YXZ'; s.userData.quiet = true; this.world.scene.add(s); this.keep(s, { center: p, radius: 700 }); return { s, p, at: i * 5.2, wet: false }; });
  },
  /** The mountain, snow half way down, and a torii as wide as the bay in front of it. */
  _fuji() {
    const T = this.track, L = T.length;
    this._peak(this._out(L + 1720, -40), 1050, 560, [[1, 0], [0.74, 0.1], [0.52, 0.24], [0.35, 0.42], [0.22, 0.62], [0.125, 0.83], [0.075, 0.97], [0.062, 1], [0.03, 0.965]], (c, y, a) => c.set('#4f679a').lerp(C('#7488b4'), y).lerp(C('#ffffff', 1.25), smooth(0.45, 0.55, y + 0.05 * Math.sin(a * 11) + 0.035 * Math.sin(a * 23))), { seg: 64, lumps: 0.035, k: 0.018 }).userData.landmark = 'fuji';
    for (const side of [-1, 1]) this._range(L - 60, T.last - 6, side, { off: 46, deep: 190, high: (s) => this._wander(s, 20, 42, side * 4), tones: ['#6f8d58', '#5f8a4d', '#557f52'], steep: 0.3, rough: 0.6, strata: 0.2 });
    this._stand(this._out(L + 105), this._torii(T.width + 26, 33), { k: 0.3, rough: 0.5 });
    for (const [lat, d, k] of [[T.half + 62, 60, 2.7], [-T.half - 74, 190, 2.2]]) this._stand({ ...this._out(L + d, lat), y: 7 }, this._pagoda(), { k: 0.3, scale: k });
    this._petals = true;
  },
  /** Through the gate the Wall crosses the river by, down the weir behind it; more wall climbs the mountains ahead. */
  _greatwall() {
    const T = this.track, f = T.falls.at(-1), L = T.length, lip = f ? f.s0 : L - 500, H = f ? f.top : 0, gap = T.half + 9, p = T.at(lip - 4, 0, {}), solid = [], glow = [], stone = '#b3a386', pale = '#c9bb9d';
    for (const s of [-1, 1]) {
      const x = s * (gap + 9); solid.push(paint(box(19, H + 34, 20, x, 24 - (H + 34) / 2, 0), stone, (y) => 0.86 + 0.004 * y), paint(box(21, 1.6, 22, x, 24.6, 0), pale)); for (const q of [-8, -2.7, 2.7, 8]) for (const z of [-10, 10]) solid.push(paint(box(3, 2.2, 1.1, x + q, 26.4, z), pale)); for (const q of [-5, 5]) solid.push(paint(box(3, 5, 0.4, x + q, 14, -10.1), '#2c261f'), paint(box(3, 5, 0.4, x + q, 14, 10.1), '#2c261f'));
      solid.push(...this._hall(11, 5.5, 25.4).map((g) => g.translate(x, 0, 0))); glow.push(paint(new THREE.SphereGeometry(1.7, 10, 8).scale(1, 1.2, 1).translate(s * (gap - 2), 12, -8), '#ff5a34'), paint(new THREE.SphereGeometry(1.7, 10, 8).scale(1, 1.2, 1).translate(s * (gap - 2), 12, 8), '#ff5a34'));
    }
    // Over the water: a parapet with a two-storey hall on it.
    solid.push(paint(box(gap * 2 + 2, 7, 14, 0, 21, 0), stone), paint(box(gap * 2 + 2, 1.2, 15.4, 0, 24.8, 0), pale)); for (let x = -gap + 2; x < gap; x += 4.6) for (const z of [-7, 7]) solid.push(paint(box(2.5, 2, 1, x, 26.2, z), pale)); solid.push(...this._hall(gap * 1.15, 11, 25.4, 2)); for (let x = -gap + 6; x < gap; x += 6.5) glow.push(paint(new THREE.SphereGeometry(1, 9, 7).scale(1, 1.2, 1).translate(x, 15.8, -6), '#ff6a3c'));
    const g = this._stand({ ...p, y: H }, solid, { glow, k: 0.3, rough: 0.85, bright: 1.5 }); g.userData.landmark = 'greatwall'; this._sign('GREAT WALL', p, H + 21.2, -7.4, gap * 0.9, 3.2, '#ffd98a', '#7a1f1a');
    // From the gate up the slopes on both sides.
    for (const s of [-1, 1]) { const line = []; for (let i = 0; i <= 16; i++) { const lat = s * (gap + 18 + i * 13), q = T.at(lip - 4 + 14 * Math.sin(i * 0.7), lat, {}); line.push({ x: q.x, z: q.z, y: Math.max(0, H + 2) * (i < 1 ? 1 : 1) + 5.4 * i + 8 * Math.sin(i * 0.6) }); } this._wall(line, { every: 6, tall: 7, k: 0.25 });
      const r = []; this._range(lip - 40, T.last - 6, s, { off: 36, deep: 210, high: (q) => this._wander(q, 70, 128, s * 6), tones: ['#587845', '#4c7142', '#7a835e'], steep: 0.42, rough: 0.8, strata: 0.35, ridge: r, k: 0.3 }); this._wall(r, { k: 0.25 }); }
    // And across the mountains beyond the last water.
    const back = [], high = (u) => 120 + 95 * Math.sin(u * 2.1 + 0.6) + 50 * Math.sin(u * 5.3), pos = [], col = [], c = new THREE.Color(), D = L + 760, N = 56, at = (i, j) => { const u = (i / N) * 2 - 1, [z, y] = [[-250, 0], [-150, 0.36], [-70, 0.7], [0, 1], [160, 0.5]][j], e = this._out(D + z + 26 * (hash(i, j) - 0.5), u * 760); return [e.x, y ? y * high(u) * (0.94 + 0.12 * hash(i, j + 4)) : -5, e.z]; };
    for (let i = 0; i <= N; i++) { const e = at(i, 3); back.push({ x: e[0], y: e[1], z: e[2] }); if (i < N) for (let j = 0; j < 4; j++) { const [A, B, F, G] = [at(i, j), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1)]; for (const t of [[A, B, F], [B, G, F]]) { c.set(['#5d7a45', '#4f7443', '#5e7a4a', '#7d8862'][j]).multiplyScalar(0.88 + 0.24 * hash(i, j + 8)); for (const v of t) { pos.push(...v); col.push(c.r, c.g, c.b); } } } }
    const land = new THREE.BufferGeometry(); land.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); land.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); soften(land, 0.6); const m = new THREE.Mesh(land, clearer(landMaterial(this.world, { strata: 0.3 }), 0.12)); m.userData.quiet = true; this.world.scene.add(m); this.keep(m, { center: this._out(D), radius: 1500 }); this._wall(back, { every: 8, tall: 11, wide: 11, k: 0.1 });
    if (f) this.mists = [[f.s1 - 6, 20]];
  },
  /** A hall with red columns under a tiled roof, on a floor at height y. */
  _hall(w, d, y, floors = 1) { const out = []; for (let i = 0; i < floors; i++) { const W = w * (1 - i * 0.22), D = d * (1 - i * 0.2), Y = y + i * 7.4; out.push(paint(box(W * 0.86, 5, D * 0.7, 0, Y + 2.5, 0), '#8e2b22')); const n = Math.max(2, Math.round(W / 5)); for (let k = 0; k <= n; k++) for (const s of [-1, 1]) out.push(paint(cyl(0.35, 0.4, 5, 7, -W * 0.46 + (k / n) * W * 0.92, Y + 2.5, s * D * 0.44), '#c43a2a')); out.push(paint(box(W, 0.8, D, 0, Y + 5, 0), '#2a5d86'), roof(W * 1.28, D * 1.7, 4.4, '#46594b', Y + 5.2)); } return out; },
  /** The Seine at night: stone quays with lit windows, a bridge over the finish, and the tower behind it, sparkling. */
  _paris() {
    const T = this.track, L = T.length, { rand } = this, walls = [], roofs = [], lamps = [];
    for (let s = L - 760; s < T.last - 20; s += 21) for (const side of [-1, 1]) for (const [off, k] of [[44, 1], [78, 1.25]]) { if (rand() < 0.1) continue; const p = this._spot(s, side, off, 24, false); if (!p) continue; const h = (17 + rand() * 7) * k; walls.push({ m: mat(p.x, 0, p.z, p.yaw + Math.PI / 2, 20.5, h, 15), c: C(['#ffffff', '#ffeed2', '#f3e2c4'][Math.floor(rand() * 3)]) }); roofs.push({ m: mat(p.x, h, p.z, p.yaw + Math.PI / 2, 20.5, 5.5, 15) }); }
    const map = canvasTexture(128, 128, (c, W, H) => { c.fillStyle = '#5a5146'; c.fillRect(0, 0, W, H); c.fillStyle = '#6f6454'; for (let y = 0; y < H; y += 25) c.fillRect(0, y, W, 3); for (let y = 6; y < H - 14; y += 25) for (let x = 8; x < W - 8; x += 20) { c.fillStyle = rand() < 0.62 ? ['#ffd894', '#ffc774', '#ffe7bb'][Math.floor(rand() * 3)] : '#20242e'; c.fillRect(x, y, 9, 16); } });
    const g = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0); this.add(g, clearer(this._std('#ffffff', { map, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.95, roughness: 0.8 }), 0.4), walls);
    this.add(paint(new THREE.CylinderGeometry(0.52, 0.72, 1, 4).rotateY(Math.PI / 4).translate(0, 0.5, 0), '#39435a'), clearer(this._std('#ffffff', { vertexColors: true, flatShading: true }), 0.4), roofs);
    for (let s = L - 760; s < T.last - 10; s += 23) for (const side of [-1, 1]) { const p = this._spot(s, side, 14, 5, false); if (p) lamps.push({ m: mat(p.x, p.y, p.z, p.yaw) }); }
    this.add(join([paint(cyl(0.12, 0.2, 6.4, 6, 0, 3.4, 0), '#141b20'), paint(new THREE.SphereGeometry(0.55, 8, 6).translate(0, 7, 0), '#ffe0a0')]), new THREE.MeshBasicMaterial({ vertexColors: true, color: C('#ffffff', 1.5) }), lamps);
    // A stone bridge with one great arch, lamps along it.
    const x = T.half + 13, b = [], glow = []; for (const z of [-6, 6]) for (let i = 0; i < 26; i++) { const u0 = (i / 26) * 2 - 1, u = u0 + 1 / 26, up = 15.5 * Math.sqrt(1 - u * u * 0.92); b.push(paint(box((x * 2) / 26 + 0.2, 20.5 - up, 1.4, u * x, (20.5 + up) / 2 - 0.4, z), i % 2 ? '#cbbd9e' : '#b9ab8d')); glow.push(paint(box((x * 2) / 26, 0.35, 0.3, u * x, up - 0.1, z + Math.sign(z) * 0.8), '#ffca78')); }
    b.push(paint(box(x * 2 + 220, 1.6, 15, 0, 20.4, 0), '#c6b898')); for (const s of [-1, 1]) { b.push(paint(box(108, 26, 13, s * (x + 54), 7, 0), '#a89b80'), paint(box(9, 30, 17, s * (x + 3), 10, 0), '#cbbd9e'), paint(cyl(1.1, 1.5, 11, 8, s * (x + 3), 30, 0), '#cbbd9e')); glow.push(paint(new THREE.OctahedronGeometry(2.4, 0).translate(s * (x + 3), 37.5, 0), '#ffc65a')); b.push(paint(box(x * 2 + 216, 1.6, 0.5, 0, 22, s * 7.2), '#d8caa9')); } for (let q = -x; q <= x; q += 9) for (const z of [-7.2, 7.2]) glow.push(paint(new THREE.SphereGeometry(0.5, 7, 5).translate(q, 26, z), '#ffe6b4')); this._stand(this._out(L + 88), b, { glow, k: 0.3, bright: 1.6 });
    // The tower, floodlit from below.
    const tall = 300, p = this._out(L + 600), gold = this._lattice(tall, '#ffb347', '#ffc970').map((q) => q), t = new THREE.Mesh(join(gold), clearer(new THREE.MeshBasicMaterial({ vertexColors: true, color: C('#ffffff', 1.12) }), 0.05)); t.position.set(p.x, 0, p.z); t.rotation.y = p.yaw; t.userData.quiet = true; t.userData.landmark = 'paris'; this.world.scene.add(t); this.keep(t, { center: p, radius: 1100 });
    this._stand(p, [paint(box(150, 5, 150, 0, 0.5, 0), '#7d7566')], { k: 0.1 });
    const pts = [], a = t.geometry.attributes.position; for (let i = 0; i < 520; i++) { const k = Math.floor(rand() * a.count); pts.push(a.getX(k), a.getY(k), a.getZ(k)); } const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); const stars = new THREE.Points(G, new THREE.ShaderMaterial({ uniforms: { uTime: this.world.uniforms.uTime }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'uniform float uTime; varying float vA; void main() { float h = fract(sin(dot(position.xyz, vec3(12.9, 78.2, 37.7))) * 43758.5); vA = pow(max(0.0, sin(uTime * (3.0 + 5.0 * h) + h * 40.0)), 8.0); vec4 v = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * v; gl_PointSize = clamp(3600.0 / -v.z, 2.0, 9.0); }', fragmentShader: 'varying float vA; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vec3(2.2, 2.1, 1.8) * vA * (1.0 - smoothstep(0.1, 1.0, d)), 1.0); }' }));
    stars.position.copy(t.position); stars.rotation.y = p.yaw; stars.frustumCulled = false; this.world.scene.add(stars); this.keep(stars, { center: p, radius: 1100 });
    const beam = canvasTexture(4, 64, (c, W, H) => { const l = c.createLinearGradient(0, 0, 0, H); l.addColorStop(0, '#000'); l.addColorStop(1, '#fff'); c.fillStyle = l; c.fillRect(0, 0, W, H); }), ray = new THREE.Mesh(join([0, Math.PI].map((r) => new THREE.ConeGeometry(20, 620, 12, 1, true).rotateX(Math.PI / 2).translate(0, 0, -310).rotateX(-0.04).rotateY(r))), new THREE.MeshBasicMaterial({ color: '#fff0c4', transparent: true, opacity: 0.09, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); beam.dispose(); ray.position.set(p.x, tall * 0.93, p.z); ray.frustumCulled = false; this.world.scene.add(ray); this.keep(ray, { center: p, radius: 1100 }); this.rays = [ray];
  },
  /** Sugarloaf on one hand, and on the other the peak with the statue, arms wide, over the bay. */
  _rio() {
    const L = this.track.length, green = (c, y, a) => c.set('#3f7a45').lerp(C('#8c7f73'), smooth(0.35, 0.75, y + 0.16 * Math.sin(a * 5))).lerp(C('#4d8a4a'), smooth(0.93, 1, y)), hump = [[1, 0], [0.86, 0.14], [0.76, 0.34], [0.66, 0.56], [0.52, 0.76], [0.34, 0.91], [0.16, 0.985], [0.01, 1]];
    this._peak(this._out(L + 760, 330), 150, 235, hump, green, { lumps: 0.07, k: 0.09, land: true }); this._peak(this._out(L + 640, 520), 170, 120, hump, green, { lumps: 0.09, k: 0.1, land: true });
    const p = this._out(L + 820, -235), H = 262; this._peak(p, 330, H, [[1, 0], [0.74, 0.13], [0.5, 0.33], [0.32, 0.56], [0.19, 0.79], [0.085, 0.97], [0.05, 1]], (c, y, a) => c.set('#357a45').lerp(C('#7f7a6c'), smooth(0.5, 0.9, y + 0.12 * Math.sin(a * 6))), { lumps: 0.13, k: 0.09, land: true }); this._peak(this._out(L + 1300, 60), 700, 210, hump, green, { lumps: 0.2, k: 0.06, land: true });
    const s = '#f1ede2', robe = new THREE.LatheGeometry([[5.2, 0], [4.7, 4], [3.9, 14], [3.7, 22], [4.1, 27], [3.2, 30], [1.4, 31.4]].map(([r, y]) => new THREE.Vector2(r, y)), 14).scale(1, 1, 0.78), arms = []; for (const q of [-1, 1]) arms.push(paint(bar([q * 2, 27.4, 0], [q * 15.4, 26.4, 0], 1.9, 8, 1), s), paint(box(11.5, 4.6, 1.5, q * 8, 24.8, 0), s), paint(new THREE.SphereGeometry(1, 8, 6).scale(1.5, 0.8, 0.9).translate(q * 16.4, 26.3, 0), s));
    this._stand({ ...p, y: H - 6, yaw: p.yaw + Math.PI }, [paint(box(12, 10, 12, 0, 1, 0), '#a49c8c'), ...[paint(robe, s), ...arms, paint(new THREE.SphereGeometry(2.1, 12, 9).scale(1, 1.25, 1).translate(0, 33.4, 0.3), s)].map((g) => g.translate(0, 6, 0))], { k: 0.05, flat: false, scale: 2.1 }).userData.landmark = 'rio';
  },
  /** The mountain all that lava comes from, at last in full. */
  _volcano() {
    const L = this.track.length, p = this._out(L + 1080, 60), H = 370; this._peak(p, 620, H, [[1, 0], [0.76, 0.1], [0.55, 0.27], [0.38, 0.48], [0.25, 0.71], [0.155, 0.93], [0.14, 1], [0.09, 0.93]], (c, y, a) => { const vein = smooth(0.93, 1, Math.sin(a * 6 + Math.sin(y * 9) * 0.9)) * smooth(0.08, 0.6, y); c.set('#3f3133').lerp(C('#6b4438'), y).lerp(C('#ff6a1c', 2), vein); if (y > 0.95) c.lerp(C('#ff8a2a', 1.8), 0.6); }, { seg: 72, lumps: 0.08, k: 0.07 }).userData.landmark = 'volcano';
    this._stand({ ...p, y: H - 8 }, null, { glow: [paint(new THREE.SphereGeometry(78, 20, 10).scale(1, 0.25, 1), '#ff7a1e')], k: 0.05, bright: 1.7 }); this.plume = { x: p.x, y: H + 10, z: p.z };
  },

  // ---- what moves ----
  _live(time, dt, boats) {
    for (const r of this.rays || []) r.rotation.y = time * 0.35;
    if (dt <= 0) return; const T = this.track, R = Math.random, { particles } = this.world, near = (d) => boats.some((b) => (b.loc?.s ?? -1e9) > T.length - d);
    if (this.slabs) for (const o of this.slabs) {
      const t = (time + o.at) % 15.6, fall = Math.max(0, t - 9), y = 41 - Math.min(140, fall * fall * 13); o.s.position.y = t > 14.4 ? lerp(-99, 41, smooth(14.4, 15.6, t)) : y; o.s.rotation.x = -Math.min(0.5, Math.max(0, t - 7.5) ** 2 * 0.05) * (t > 14.4 ? 0 : 1); const splash = t > 10.4 && t < 12.6 && near(1100); if (!splash) continue;
      for (let i = 0; i < 3; i++) particles.emit(time, o.p.x + (R() - 0.5) * 46, 1, o.p.z + (R() - 0.5) * 46, (R() - 0.5) * 14, 12 + R() * 24, (R() - 0.5) * 14, 2 + R() * 1.4, 8 + R() * 9, R() < 0.6 ? MIST : SPRAY);
    }
    if (this.plume && near(2600)) for (this.puff = (this.puff || 0) + dt * 5; this.puff > 1; this.puff--) particles.emit(time, this.plume.x + (R() - 0.5) * 60, this.plume.y, this.plume.z + (R() - 0.5) * 60, 6 + R() * 8, 24 + R() * 16, (R() - 0.5) * 8, 7 + R() * 4, 46 + R() * 40, MIST);
    for (const [s, n] of this.mists || []) { const p = T.at(s, 0, {}); if (!near(T.length - s + 700)) continue; for (this.damp = (this.damp || 0) + dt * n; this.damp > 1; this.damp--) { const q = T.at(s + (R() - 0.5) * 20, (R() * 2 - 1) * (T.half + 16), {}); particles.emit(time, q.x, p.y + 0.5, q.z, (R() - 0.5) * 6, 5 + R() * 12, (R() - 0.5) * 6, 1.6 + R() * 1.6, 4 + R() * 6, MIST); } }
  },
};
