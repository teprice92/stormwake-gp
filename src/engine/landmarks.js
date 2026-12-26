// The sight each circuit is remembered by, chosen by the content (docs/CONTENT.md, `landmark`). Sprints bring their own (stages.js).
// All of a course's landmarks are at most a handful of draws: one mesh of painted shapes, one of lights, and what has to move.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture } from './glsl.js';
import { landMaterial, soften } from './land.js';
import { paint } from './stages.js';
import { lerp, rng } from './util.js';

const box = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const cyl = (a, b, h, n, x = 0, y = 0, z = 0) => new THREE.CylinderGeometry(a, b, h, n).translate(x, y, z);
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();
const place = (g, x, y, z, ry = 0, s = 1, rx = 0, rz = 0) => g.applyMatrix4(M.compose(new THREE.Vector3(x, y, z), Q.setFromEuler(E.set(rx, ry, rz, 'YXZ')), new THREE.Vector3(s, s, s)));
/** A beam between two points. */
const bar = (a, b, r, n = 4) => { const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), l = d.length(); return new THREE.CylinderGeometry(r, r, l, n).translate(0, l / 2, 0).applyMatrix4(M.compose(A, Q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1))); };

export class Landmarks {
  constructor(world, direction) {
    this.world = world; this.track = world.track; this.dir = direction; this.rand = rng(world.theme.seed + 1801);
    this.solid = []; this.stone = []; this.lights = []; this.feet = []; this.moves = [];
    const kind = `_${direction.landmark}`; if (typeof this[kind] !== 'function' || this.track.open) return;
    this[kind](); this._finish();
  }

  // ---- placing ----
  /** Up to `n` spots round the course, `lo` to `hi` metres off its edge, with `room` to spare. yaw faces the water. */
  _spots(n, lo, hi, room, gap = room * 1.6) {
    const { track: T, rand, world } = this, out = [];
    for (let i = 0; i < n * 24 && out.length < n; i++) {
      const s = ((i * 0.618 + rand() * 0.05) % 1) * T.length, side = rand() < 0.5 ? -1 : 1, off = lerp(lo, hi, rand()), p = T.at(s, side * (T.bank(s, side) + off + room), {});
      if (T.distance(p.x, p.z, true) < T.half + lo * 0.7 + room || out.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < gap)) continue;
      // Landmarks stand in the lower sea: next to a raised stretch they would be at the foot of a cliff.
      if (Math.max(T.at(s, 0, {}).y || 0, T.at(T.locate(p.x, p.z, -1, {}).s, 0, {}).y || 0) > 1.5) continue;
      if (world.islands.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < o.R * 0.95 + room * 0.6)) continue;
      const near = T.at(s, 0, {}); out.push({ x: p.x, z: p.z, yaw: Math.atan2(near.x - p.x, near.z - p.z), s });
    }
    return out;
  }
  _add(bits, p, y = 0, turn = 0, scale = 1, into = this.solid) { for (const g of bits) into.push(place(g, p.x, y, p.z, p.yaw + turn, scale)); }
  /** Light in one colour. `k` over 1 blooms. */
  _glow(geo, color, k = 1.6) { const g = paint(geo, color), c = g.attributes.color.array; for (let i = 0; i < c.length; i++) c[i] *= k; return g; }
  get lit() { return this.world.theme.night ? 1 : 0.55; }

  _finish() {
    const { world } = this, put = (list, mat) => { if (!list.length) return null; const g = mergeGeometries(list.map((q) => { const o = q.index ? q.toNonIndexed() : q; for (const k of Object.keys(o.attributes)) if (!['position', 'normal', 'color'].includes(k)) o.deleteAttribute(k); return o; })), m = new THREE.Mesh(g, mat); list.forEach((q) => q.dispose()); world.scene.add(m); return m; };
    put(this.solid, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.08, flatShading: true }));
    const rock = put(this.stone, landMaterial(world, { strata: 1 })); if (rock) soften(rock.geometry, 0.55);
    put(this.lights, new THREE.MeshBasicMaterial({ vertexColors: true }));
  }
  update(time, dt) { for (const f of this.moves) f(time, dt); }

  // ---- shapes ----
  /** A stack of rock: `prof` is [radius, height] from the foot up, `tone(y 0..1, k)` its colour. */
  _stack(R, H, prof, tone, seg = 14) {
    const { rand } = this, ph = [rand() * 6, rand() * 6, rand() * 6], pos = [], col = [], c = new THREE.Color();
    const at = (i, j) => { const a = (j / seg) * Math.PI * 2, [r, y] = prof[i], n = 1 + 0.17 * Math.sin(a * 2 + ph[0]) + 0.1 * Math.sin(a * 5 + ph[1] + y * 2) + 0.07 * Math.sin(a * 9 + ph[2]); return [Math.cos(a) * R * r * n, y * H * (y > 0.9 ? 1 + 0.03 * Math.sin(a * 3 + ph[2]) : 1), Math.sin(a) * R * r * n]; };
    for (let i = 0; i < prof.length - 1; i++) for (let j = 0; j < seg; j++) {
      const A = at(i, j), B = at(i, j + 1), D = at(i + 1, j), F = at(i + 1, j + 1);
      for (const t of [[A, D, B], [B, D, F]]) { tone(c, (t[0][1] + t[1][1] + t[2][1]) / 3 / H, i); for (const v of t) { pos.push(...v); col.push(c.r, c.g, c.b); } }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); return g;
  }

  // ---- landmarks ----
  /** Sea stacks: the plain choice, for courses nobody has given a sight of their own. */
  _rocks() {
    const a = new THREE.Color(this.dir.shore), b = new THREE.Color(this.dir.highlight);
    for (const p of this._spots(12, 24, 170, 10, 40)) { const H = 14 + this.rand() * 20, R = 5 + this.rand() * 5; this.stone.push(place(this._stack(R, H + 4, [[1.35, 0], [1.05, 0.16], [0.9, 0.4], [0.95, 0.62], [0.8, 0.85], [0.6, 0.97], [0, 1]], (c, y) => c.copy(a).lerp(b, y * 0.5)), p.x, -4, p.z)); this.feet.push({ x: p.x, z: p.z, r: R * 1.15 }); }
  }

  /** Copper Cut: banded buttes with talus skirts and gold caps, some of them joined into arches. */
  _mesas() {
    const { rand, dir } = this, shore = new THREE.Color(dir.shore), dark = new THREE.Color(dir.shadow), cap = new THREE.Color(dir.highlight);
    const tone = (c, y) => { const band = Math.sin(y * 34) * 0.5 + Math.sin(y * 79 + 1) * 0.3; c.copy(shore).lerp(dark, 0.22 + 0.24 * band); if (y > 0.93) c.lerp(cap, 0.75); if (y < 0.24) c.lerp(cap, 0.18); };
    const butte = [[1.7, 0], [1.28, 0.16], [1.06, 0.27], [1, 0.29], [0.95, 0.5], [0.99, 0.52], [0.93, 0.72], [0.97, 0.74], [0.9, 0.95], [0.82, 0.985], [0, 1]];
    for (const p of this._spots(15, 26, 260, 26, 70)) {
      const far = Math.min(1, this.track.distance(p.x, p.z, true) / 260), R = lerp(13, 34, far) * (0.8 + rand() * 0.5), H = lerp(26, 62, far) * (0.75 + rand() * 0.5);
      this.stone.push(place(this._stack(R, H + 6, butte, tone, 18), p.x, -6, p.z)); this.feet.push({ x: p.x, z: p.z, r: R * 1.35 });
      // A spire beside it, sometimes with a span of rock across the gap.
      const a = p.yaw + 1.3 + rand() * 0.5, d = R * 1.7 + 9, x = p.x + Math.sin(a) * d, z = p.z + Math.cos(a) * d, h = H * (0.5 + rand() * 0.2);
      if (this.track.distance(x, z, true) < this.track.half + 24) continue;
      this.stone.push(place(this._stack(5 + rand() * 3, h + 6, [[1.5, 0], [1, 0.2], [0.75, 0.5], [0.85, 0.7], [0.6, 0.86], [0.95, 0.9], [0.8, 0.98], [0, 1]], tone, 10), x, -6, z)); this.feet.push({ x, z, r: 8 });
    }
  }

  /** Blue Rift: shelves of ice broken into sheer columns, dark in the cracks and lit along the lip. */
  _glacier() {
    const { rand, dir } = this, ice = new THREE.Color(dir.shore), deep = new THREE.Color(dir.shadow).lerp(new THREE.Color('#2f7fb8'), 0.45), lip = new THREE.Color(dir.highlight);
    for (const p of this._spots(10, 34, 200, 30, 95)) {
      const n = 11 + Math.floor(rand() * 6), H = 20 + rand() * 26;
      for (let row = 0; row < 3; row++) for (let i = 0; i < n; i++) {
        const u = (i / (n - 1) - 0.5) * 2, w = 5 + rand() * 3.4, h = H * (1 - 0.55 * u * u) * (0.62 + 0.24 * row + rand() * 0.24), g = new THREE.CylinderGeometry(w * 0.86, w, h + 8, 5 + Math.floor(rand() * 3), 5), q = g.attributes.position;
        for (let k = 0; k < q.count; k++) { const y = q.getY(k) / (h + 8) + 0.5; q.setX(k, q.getX(k) + Math.sin(y * 7 + i) * 0.5); if (y > 0.95) q.setY(k, q.getY(k) + q.getX(k) * 0.16 * (i % 2 ? 1 : -1)); }
        const o = g.toNonIndexed(), P = o.attributes.position, c = new Float32Array(P.count * 3), t = new THREE.Color();
        for (let k = 0; k < P.count; k += 3) { const y = (P.getY(k) + P.getY(k + 1) + P.getY(k + 2)) / 3 / (h + 8) + 0.5; t.copy(deep).lerp(ice, Math.min(1, y * 1.25)).lerp(lip, Math.max(0, y - 0.9) * 9 * 0.95).multiplyScalar(0.86 + rand() * 0.2); for (let v = 0; v < 3; v++) c.set([t.r, t.g, t.b], (k + v) * 3); }
        o.setAttribute('color', new THREE.BufferAttribute(c, 3)); o.computeVertexNormals();
        const x = u * n * 3.7, z = -row * 8 - Math.abs(u) * 9 + rand() * 3; this._add([o.translate(x, h / 2 - 4, z).rotateY(0)], p);
        if (!row && i % 2 === 0) this.feet.push({ x: p.x + Math.cos(p.yaw) * x + Math.sin(p.yaw) * z, z: p.z - Math.sin(p.yaw) * x + Math.cos(p.yaw) * z, r: w * 1.05 });
      }
    }
  }

  /** Ion Quay: container terminals with gantry cranes over them. */
  _cranes() {
    const { rand, dir } = this, boxes = ['#b8324f', '#2b6fb0', '#c9862b', '#3a8c74', '#6a4bb0', '#8a93a8'];
    for (const p of this._spots(6, 26, 120, 34, 130)) {
      const s = [], l = [], steel = '#5a6286', W = 74;
      s.push(paint(box(W, 7, 34, 0, -1.6, -8), '#2b2f48', (y) => 0.6 + 0.2 * y)); l.push(this._glow(box(W, 0.3, 0.3, 0, 1.5, 9.1), dir.waterGlint, 1.8 * this.lit), this._glow(box(W, 0.14, 0.3, 0, 0.7, 9.1), dir.highlight, 1.4 * this.lit));
      for (let i = 0; i < 9; i++) for (let k = 0; k < 2; k++) for (let y = 0, n = 1 + Math.floor(rand() * 5); y < n; y++) s.push(paint(box(6.6, 2.5, 2.7, (i - 4) * 7.6, 3.2 + y * 2.6, -19 + k * 3.4), boxes[Math.floor(rand() * 6)], () => 0.75 + rand() * 0.3));
      for (const cx of [-19, 18]) {
        const h = 30, X = cx + rand() * 8 - 4, up = rand() < 0.4, tip = up ? [X, h + 26, 20] : [X, h + 2, 40];
        for (const x of [-6, 6]) for (const z of [6, -12]) s.push(paint(bar([X + x, 1.6, z], [X + x * 0.8, h, z * 0.8], 0.55), steel));
        for (const z of [5, -10]) s.push(paint(bar([X - 6, 12, z], [X + 6, 12, z], 0.4), steel), paint(bar([X - 5.4, h, z], [X + 5.4, h, z], 0.5), steel)); for (const x of [-5.8, 5.8]) s.push(paint(bar([X + x, 12, 5.6], [X + x * 0.9, h, -10], 0.3), steel));
        for (const x of [-1.7, 1.7]) s.push(paint(bar([X + x, h + 1, -24], [X + x, h + 1, 5], 0.6), steel), paint(bar([X + x, h + 1, 5], [tip[0] + x, tip[1], tip[2]], 0.55), steel)); s.push(paint(bar([X, h, 2], [X, h + 14, -2], 0.7), steel), paint(bar([X, h + 14, -2], tip, 0.16, 3), steel), paint(bar([X, h + 14, -2], [X, h + 1.5, -23], 0.16, 3), steel), paint(box(5, 4, 7, X, h + 3, -14), '#c9d0e4'));
        if (!up) { const z = 14 + rand() * 14; s.push(paint(bar([X, h, z], [X, 16, z], 0.08, 3), steel), paint(box(6.6, 2.5, 2.7, X, 14.8, z).rotateY(0), boxes[Math.floor(rand() * 6)])); }
        l.push(this._glow(new THREE.SphereGeometry(0.7, 8, 6).translate(...tip), '#ff2a3a', 3), this._glow(new THREE.SphereGeometry(0.6, 8, 6).translate(X, h + 14.6, -2), '#ff2a3a', 3), this._glow(box(4.6, 0.25, 0.25, X, h + 1.4, -10.4), '#ffe6b0', 2 * this.lit)); for (const x of [-5.9, 5.9]) l.push(this._glow(bar([X + x * 1.04, 2.4, 6.5], [X + x * 0.86, h - 1, 5.4], 0.12, 3), dir.highlight, 1.6 * this.lit));
      }
      this._add(s, p); this._add(l, p, 0, 0, 1, this.lights); for (const x of [-28, -10, 10, 28]) this.feet.push({ x: p.x + Math.cos(p.yaw) * x, z: p.z - Math.sin(p.yaw) * x, r: 9 });
    }
  }

  /** Squall Line: a lighthouse on a reef, its beam going round, and dark stacks out in the rain. */
  _lighthouse() {
    const { rand, dir, world } = this, spots = this._spots(12, 26, 150, 14, 60), grey = new THREE.Color(dir.shore), dark = new THREE.Color(dir.shadow), tone = (c, y) => c.copy(dark).lerp(grey, 0.25 + y * 0.7), reef = [[1.7, 0], [1.3, 0.34], [1.02, 0.6], [0.92, 0.85], [0.6, 0.98], [0, 1]];
    spots.forEach((p, i) => {
      if (i > 2) { const R = 5 + rand() * 6, H = 12 + rand() * 22; this.stone.push(place(this._stack(R, H + 5, [[1.4, 0], [1.05, 0.2], [0.85, 0.5], [0.72, 0.8], [0.45, 0.96], [0, 1]], tone, 12), p.x, -5, p.z)); this.feet.push({ x: p.x, z: p.z, r: R * 1.2 }); return; }
      this.stone.push(place(this._stack(15, 13, reef, tone, 20), p.x, -6, p.z)); this.feet.push({ x: p.x, z: p.z, r: 18.5 });
      const s = [], l = [], h = 27; for (let k = 0; k < 6; k++) { const a = 3.5 - k * 0.25, b = 3.25 - k * 0.25; s.push(paint(cyl(b, a, h / 6, 18, 0, 6 + (k + 0.5) * (h / 6), 0), k % 2 ? '#c8382c' : '#eef0ee')); }
      s.push(paint(cyl(3.2, 2.5, 0.8, 18, 0, h + 6.4, 0), '#26313c'), paint(cyl(0.2, 2.6, 2.2, 14, 0, h + 11.6, 0), '#b52c22'), paint(cyl(0.08, 0.08, 2.4, 5, 0, h + 13.6, 0), '#26313c'), paint(cyl(4.4, 4.8, 1.4, 18, 0, 6.2, 0), '#8c969c'));
      for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; s.push(paint(cyl(0.07, 0.07, 3.8, 4, Math.cos(a) * 2, h + 8.6, Math.sin(a) * 2), '#26313c'), paint(cyl(0.05, 0.05, 1.2, 4, Math.cos(a) * 3.05, h + 7.3, Math.sin(a) * 3.05), '#dfe4e6')); } s.push(paint(new THREE.TorusGeometry(3.05, 0.06, 4, 24).rotateX(Math.PI / 2).translate(0, h + 7.9, 0), '#dfe4e6'));
      // The keeper's house, with a light on.
      s.push(paint(box(5.4, 3.4, 4.2, 7.6, 7.2, 1), '#e4e2d8'), paint(new THREE.ConeGeometry(4.6, 2.4, 4, 1).rotateY(Math.PI / 4).scale(1, 1, 0.8).translate(7.6, 10.1, 1), '#7a3a30')); l.push(this._glow(box(0.9, 1.1, 0.06, 6.6, 7.4, 3.13), dir.highlight, 2), this._glow(box(0.9, 1.1, 0.06, 8.8, 7.4, 3.13), dir.highlight, 2));
      l.push(this._glow(cyl(1.5, 1.5, 3, 14, 0, h + 8.6, 0), dir.highlight, 3.2)); for (let k = 0; k < 3; k++) l.push(this._glow(box(0.7, 1.1, 0.08, 0, 11 + k * 7, 3.3 - k * 0.38), dir.highlight, 1.7));
      this._add(s, p); this._add(l, p, 0, 0, 1, this.lights);
      const cone = new THREE.CylinderGeometry(11, 1.1, 120, 20, 1, true).translate(0, 60, 0).rotateX(Math.PI / 2), back = cone.clone().rotateY(Math.PI), beam = new THREE.Mesh(mergeGeometries([cone, back]), new THREE.ShaderMaterial({ uniforms: { uTint: { value: new THREE.Color(dir.highlight) } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
        vertexShader: 'varying float vD; varying vec3 vN; varying vec3 vP; void main() { vD = length(position.xz) / 120.0; vN = normalMatrix * normal; vec4 mv = modelViewMatrix * vec4(position, 1.0); vP = mv.xyz; gl_Position = projectionMatrix * mv; }',
        fragmentShader: 'uniform vec3 uTint; varying float vD; varying vec3 vN; varying vec3 vP; void main() { float a = pow(1.0 - vD, 1.8) * pow(abs(dot(normalize(vN), normalize(vP))), 2.0) * 0.4 * smoothstep(4.0, 30.0, length(vP)); gl_FragColor = vec4(uTint * a * 1.6, a); }' }));
      cone.dispose(); back.dispose(); beam.position.set(p.x, h + 8.6, p.z); beam.renderOrder = 6; world.scene.add(beam); this.moves.push((t) => { beam.rotation.y = t * 0.55 + i * 2; });
    });
  }

  /** Tokyo Daybreak: an elevated line across the bay with a train on it, and the city behind in the haze. */
  _viaduct() {
    const { rand, dir, track: T, world } = this, b = T.bounds, s = [], l = [], H = 17, stone = `#${new THREE.Color(dir.shore).lerp(new THREE.Color('#ffffff'), 0.25).getHexString()}`;
    // The line keeps outside the course: a wide ring round it, a little closer on one side.
    const R = b.r + 95, P = (a) => { const r = R + 26 * Math.sin(a * 2 + 1) + 16 * Math.sin(a * 3); return [b.cx + Math.cos(a) * r, b.cz + Math.sin(a) * r]; }, n = Math.round((Math.PI * 2 * R) / 30), clear = (x, z) => T.distance(x, z, true) > T.half + 22;
    for (let i = 0; i < n; i++) {
      const [x0, z0] = P((i / n) * Math.PI * 2), [x1, z1] = P(((i + 1) / n) * Math.PI * 2), len = Math.hypot(x1 - x0, z1 - z0), yaw = Math.atan2(x1 - x0, z1 - z0), mid = { x: (x0 + x1) / 2, z: (z0 + z1) / 2, yaw };
      this._add([paint(box(8, 1.5, len + 0.4, 0, H, 0), stone), paint(box(0.35, 1.2, len + 0.4, 3.9, H + 1.3, 0), stone), paint(box(0.35, 1.2, len + 0.4, -3.9, H + 1.3, 0), stone)], mid);
      if (clear(x0, z0)) { this._add([paint(box(2.2, H + 4, 2.6, 0, H / 2 - 2.6, 0), stone, (y) => 0.72 + 0.016 * y), paint(box(7.4, 1.8, 3.2, 0, H - 1.4, 0), stone), paint(box(0.25, 7, 0.25, 4.1, H + 4, 0), '#58607a'), paint(box(4.4, 0.2, 0.2, 2, H + 7.2, 0), '#58607a')], { x: x0, z: z0, yaw }); this.feet.push({ x: x0, z: z0, r: 1.8 }); }
      if (i % 2 === 0) this._add([this._glow(box(0.4, 0.3, 0.4, 3.9, H + 2.1, 0), dir.waterGlint, 1.5)], mid, 0, 0, 1, this.lights);
    }
    this.solid.push(...s); this.lights.push(...l);
    // Eight cars, moved as one instanced mesh.
    const car = mergeGeometries([paint(box(3, 3.1, 18.6, 0, 0, 0), '#eef1f6'), paint(box(3.06, 0.5, 18.7, 0, -0.55, 0), '#d8486a'), paint(box(3.08, 0.95, 16.8, 0, 0.5, 0), '#27304a')]), train = new THREE.InstancedMesh(car, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.2 }), 8);
    train.frustumCulled = false; world.scene.add(train); const q = new THREE.Object3D(), turn = 19.6 / R;
    this.moves.push((t) => { for (let i = 0; i < 8; i++) { const a = t * (38 / R) - i * turn, [x, z] = P(a), [u, v] = P(a + 0.01); q.position.set(x, H + 2.6, z); q.rotation.y = Math.atan2(u - x, v - z); q.updateMatrix(); train.setMatrixAt(i, q.matrix); } train.instanceMatrix.needsUpdate = true; });
    // Apartment blocks and a mast, behind the line.
    const map = canvasTexture(128, 256, (c, W, h) => { c.fillStyle = '#b9aebb'; c.fillRect(0, 0, W, h); for (let y = 8; y < h; y += 16) { c.fillStyle = '#8f8598'; c.fillRect(0, y + 9, W, 3); for (let x = 5; x < W; x += 15) { c.fillStyle = rand() < 0.22 ? '#ffd9a6' : rand() < 0.5 ? '#5d5a78' : '#726c88'; c.fillRect(x, y, 10, 8); } } });
    const flat = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), blocks = []; for (let i = 8; i < 16; i++) flat.attributes.uv.setXY(i, 0.01, 0.99);
    for (let i = 0; i < 120; i++) { const a = rand() * Math.PI * 2, r = R + 75 + rand() ** 1.5 * 330, x = b.cx + Math.cos(a) * r, z = b.cz + Math.sin(a) * r, w = 14 + rand() * 20; if (T.distance(x, z, true) < T.half + 60) continue; blocks.push(new THREE.Matrix4().compose(new THREE.Vector3(x, -2, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a + rand() * 0.4), new THREE.Vector3(w * 0.6, 22 + rand() ** 2 * 74, w))); }
    const city = new THREE.InstancedMesh(flat, new THREE.MeshStandardMaterial({ map, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.1, roughness: 0.7 }), blocks.length); blocks.forEach((m, i) => city.setMatrixAt(i, m)); city.frustumCulled = false; world.scene.add(city);
    const a = T.at(0).yaw, tower = { x: b.cx + Math.sin(a) * (R + 150), z: b.cz + Math.cos(a) * (R + 150), yaw: 0.4 }, t = [], leg = (y) => 17 * (1 - y / 118) ** 1.7 + 0.8;
    for (let y = 0; y < 110; y += 11) { const c = (y / 11) % 2 ? '#f3f0ee' : '#e2553a', r0 = leg(y), r1 = leg(y + 11); for (const [i, k] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) { t.push(paint(bar([i * r0, y, k * r0], [i * r1, y + 11, k * r1], 0.7), c)); const [u, v] = [[1, 1], [1, -1], [-1, -1], [-1, 1]][([[1, 1], [1, -1], [-1, -1], [-1, 1]].findIndex(([m, o]) => m === i && o === k) + 1) % 4]; t.push(paint(bar([i * r0, y, k * r0], [u * r1, y + 11, v * r1], 0.28), c), paint(bar([i * r1, y + 11, k * r1], [u * r1, y + 11, v * r1], 0.3), c)); } }
    t.push(paint(cyl(5.4, 5, 5, 12, 0, 52, 0), '#f3f0ee'), paint(cyl(0.2, 1, 24, 8, 0, 122, 0), '#e2553a')); this._add(t, tower); this._add([this._glow(new THREE.SphereGeometry(1, 8, 6).translate(0, 134, 0), '#ff5a4a', 3)], tower, 0, 0, 1, this.lights);
  }

  /** Mango Bay: sandbars with palms leaning over them, huts on stilts, parasols and a jetty. */
  _palms() {
    const { rand, dir, world } = this, sand = new THREE.Color(dir.shore).lerp(new THREE.Color('#fff0cf'), 0.45), cloth = ['#ff5d3a', '#ffc93f', '#2fc7c0', '#ff8fb0'];
    for (const p of this._spots(13, 15, 60, 13, 46)) {
      const R = 11 + rand() * 6; this.stone.push(place(this._stack(R, 3.4, [[1.18, 0], [0.98, 0.5], [0.72, 0.8], [0.35, 0.97], [0, 1]], (c) => c.copy(sand), 20), p.x, -1.9, p.z)); this.feet.push({ x: p.x, z: p.z, r: R * 0.98 });
      for (let i = 0; i < 4; i++) { const a = rand() * 6.3, d = R * (0.25 + rand() * 0.35); (world.leaning ||= []).push({ x: p.x + Math.cos(a) * d, y: 0.7, z: p.z + Math.sin(a) * d, ry: -a + (rand() - 0.5) * 0.5, tilt: -0.28 - rand() * 0.34, k: 0.95 + rand() * 0.6 }); }
      const s = [], l = [], wood = '#8a6242';
      if (rand() < 0.62) {                      // a hut over the water, facing it
        const z = R + 3.5, c = cloth[Math.floor(rand() * 4)]; for (const x of [-2.4, 2.4]) for (const q of [-2, 2]) s.push(paint(cyl(0.16, 0.18, 5, 6, x, 0.4, z + q), wood)); s.push(paint(box(6.4, 0.25, 5.6, 0, 2.6, z), '#a97c52'), paint(box(4.6, 2.4, 3.8, 0, 3.9, z - 0.4), '#c79a68'), paint(box(4.7, 0.35, 3.9, 0, 3.1, z - 0.4), c), paint(new THREE.ConeGeometry(4.5, 2.7, 4, 3).rotateY(Math.PI / 4).scale(1, 1, 0.9).translate(0, 6.3, z - 0.3), '#c9a25a', (y) => 0.55 + 0.07 * y));
        s.push(paint(box(1.3, 0.16, 7, 0, 2.2, z - 5.4), '#a97c52')); for (const x of [-3.05, 3.05]) s.push(paint(box(0.09, 0.7, 5.4, x, 3.05, z), wood)); l.push(this._glow(box(1, 1.1, 0.06, -1.1, 4.1, z + 1.54), '#ffc36b', 1.9), this._glow(box(1, 1.1, 0.06, 1.1, 4.1, z + 1.54), '#ffc36b', 1.9)); for (const x of [-3, -1.5, 0, 1.5, 3]) l.push(this._glow(new THREE.SphereGeometry(0.14, 6, 5).translate(x, 4.95 - 0.05 * x * x * 0.3, z + 2.7), cloth[Math.abs(Math.round(x)) % 4], 2.2));
      }
      for (let i = 0; i < 2; i++) { const x = (rand() - 0.5) * R, z = (rand() - 0.3) * R * 0.9, c = cloth[Math.floor(rand() * 4)]; s.push(paint(cyl(0.05, 0.05, 2.6, 5, x, 2.4, z), '#f2ede2'), paint(new THREE.ConeGeometry(1.7, 0.7, 10, 1, true).translate(x, 3.8, z), c), paint(box(0.7, 0.16, 1.9, x + 1.3, 1.5, z), '#f6f1e4')); }
      this._add(s, p); this._add(l, p, 0, 0, 1, this.lights);
    }
  }
}
