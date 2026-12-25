// What stands and floats around whirlpools and wave machines: warning signs, driftwood going round, spray, and the machine itself.
// The water is waves.js, its foam and the paint on it are in water.js, and the simulation is waterToys.js.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, plainDepth, shyInstances } from './glsl.js';
import { DROP, MIST, SPRAY } from './particles.js';
import { trainShape, waveSample } from './waves.js';
import { damp, smooth } from './util.js';

const WOOD = 16, POLES = 9, DEPTH = plainDepth(), R = Math.random;
const AMBER = new THREE.Color('#ffb01f'), AQUA = new THREE.Color('#35f0ff');
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Euler(), C = new THREE.Color(), W = {};

/** A diamond road sign. `draw` paints the symbol, centred on 0, 0 in a 200 wide box. */
const signTexture = (draw) => canvasTexture(256, 256, (c) => {
  c.fillStyle = '#ffb81c'; c.fillRect(0, 0, 256, 256); c.strokeStyle = '#14100a'; c.lineWidth = 12; c.strokeRect(14, 14, 228, 228);
  c.translate(128, 128); c.rotate(-Math.PI / 4); c.lineCap = c.lineJoin = 'round'; c.lineWidth = 17; draw(c);        // the board stands on its corner
});
const swirl = (c) => { for (const turn of [0, Math.PI]) { c.beginPath(); for (let i = 0; i <= 40; i++) { const a = turn + i * 0.115, r = 10 + i * 1.75; c[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } c.stroke(); } };
const waves = (c) => { for (const y of [-34, 2, 38]) { c.beginPath(); for (let i = 0; i <= 40; i++) c[i ? 'lineTo' : 'moveTo'](-64 + i * 3.2, y - 13 * Math.sin((i / 40) * Math.PI * 4)); c.stroke(); } };

export class WaterToysView {
  constructor(world, toys) {
    this.world = world; this.toys = toys; this.junk = []; this.root = new THREE.Group(); this.rigs = []; this.lamps = [];
    if (!toys.active) return;
    world.scene.add(this.root);
    const { night } = world.theme, own = (o) => { this.junk.push(o); return o; };
    this.std = (color, o = {}) => own(new THREE.MeshStandardMaterial({ color, roughness: 0.5, ...o })); this.own = own;
    this.dark = this.std('#25303c', { metalness: 0.6, roughness: 0.38 });
    const board = own(new THREE.BoxGeometry(2.7, 2.7, 0.14).rotateZ(Math.PI / 4)), post = own(new THREE.CylinderGeometry(0.13, 0.17, 7, 8).translate(0, -3.2, -0.14)), bulb = own(new THREE.SphereGeometry(0.34, 12, 8).translate(0, 2.4, 0));
    const face = (draw) => { const map = own(signTexture(draw)); return this.std('#ffffff', { map, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: night ? 0.75 : 0.22 }); };
    const kinds = { pool: toys.pools.length && face(swirl), machine: toys.machines.length && face(waves) };
    // Two signs ahead of each, on its own side of the course, off the water.
    for (const o of [...toys.pools, ...toys.machines]) {
      const from = o.kind === 'pool' ? o.r : o.long, side = Math.sign(o.lat) || 1, lamp = own(new THREE.MeshBasicMaterial()); o.kind === 'pool' ? this.lamps.push({ o, lamp }) : (o._lamp = lamp);
      for (const back of [from + 14, from + Math.min(95, (o.tell > 20 ? o.tell : 110) * 0.75)]) {
        const s = o.s - back, p = world.track.at(s, side * (world.track.bank(s, side) + 3.5)), g = new THREE.Group();
        if (world.track.fallAt(s, 10, 10)) continue;
        g.add(new THREE.Mesh(board, kinds[o.kind]), new THREE.Mesh(post, this.dark), new THREE.Mesh(bulb, lamp)); g.position.set(p.x, p.y + 4.7, p.z); g.rotation.y = p.yaw + Math.PI + side * 0.3; this.root.add(g);
      }
    }
    if (toys.pools.length) { this._driftwood(); this._poles(); }
    for (const m of toys.machines) this._machine(m);
    this.root.traverse((o) => { if (o.isMesh && !o.material.isMeshBasicMaterial) { o.castShadow = o.receiveShadow = true; o.customDepthMaterial = DEPTH; } });
  }

  /** Planks, crates and barrels going round and down. When one is swallowed another drifts in at the edge. */
  _driftwood() {
    const { pools } = this.toys, geo = this.own(new THREE.BoxGeometry(1, 1, 1)), mat = this.std('#ffffff', { roughness: 0.9 }), n = WOOD * pools.length;
    this.wood = new THREE.InstancedMesh(geo, mat, n); this.wood.frustumCulled = false; this.root.add(this.wood);
    const tones = ['#7a5a38', '#8d6a42', '#5f4630', '#c4552c', '#d8d2c0'].map((c) => new THREE.Color(c));
    this.bits = Array.from({ length: n }, (_, i) => { this.wood.setColorAt(i, tones[i % 5]); return { pool: pools[Math.floor(i / WOOD)], a: R() * 6.28, f: R(), pace: 0.8 + 0.4 * R(), roll: R() * 6, size: i % 5 === 3 ? [0.62, 0.62, 0.85] : i % 5 === 4 ? [0.7, 0.55, 0.7] : [0.22 + 0.16 * R(), 0.12, 1.1 + 1.3 * R()] }; });
  }

  /** Marker poles moored round the rim, tall enough to see over the swell. Like the course's own floats they give way to a hull. */
  _poles() {
    const { pools } = this.toys, { night } = this.world.theme, n = POLES * pools.length;
    const tone = (g, c) => { const q = g.toNonIndexed(), k = new THREE.Color(c), a = new Float32Array(q.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) k.toArray(a, i); q.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.dispose(); return q; };
    const bits = [tone(new THREE.CylinderGeometry(0.62, 0.4, 0.8, 12).translate(0, 0.1, 0), '#ffb01f'), ...[0, 1, 2, 3, 4].map((i) => tone(new THREE.CylinderGeometry(0.15, 0.15, 0.72, 8).translate(0, 0.86 + i * 0.72, 0), i % 2 ? '#fff6e0' : '#e8371c'))];
    const inst = (geo, mat) => { const m = new THREE.InstancedMesh(this.own(geo), mat, n); m.frustumCulled = false; this.root.add(m); return m; };
    this.poles = inst(mergeGeometries(bits), shyInstances(2, 6)(this.std('#ffffff', { vertexColors: true, roughness: 0.45, emissive: '#ff7a2a', emissiveIntensity: night ? 0.3 : 0.05 }))); bits.forEach((g) => g.dispose());
    this.caps = inst(new THREE.SphereGeometry(0.38, 12, 8).translate(0, 4.65, 0), shyInstances(2, 6)(this.own(new THREE.MeshBasicMaterial())));
    this.spots = pools.flatMap((p) => Array.from({ length: POLES }, (_, i) => { const a = (i / POLES) * Math.PI * 2, r = p.r + 0.7; return { p, i, x: p.x + Math.cos(a) * r, z: p.z + Math.sin(a) * r }; }));
  }

  /** On the bank beside its lane: a pontoon with two plungers on arms, a flywheel, and a mast whose lamps count down to the next wave. */
  _machine(m) {
    const { track, theme } = this.world, side = Math.sign(m.lat) || 1, s = m.s - m.long * 0.72, p = track.at(s, side * (track.bank(s, side) + 7.8)), g = new THREE.Group(), { own } = this;
    g.position.set(p.x, p.y, p.z); g.rotation.y = p.yaw; this.root.add(g);
    const paint = this.std('#f0a81c', { metalness: 0.25, roughness: 0.42 }), hull = this.std(theme.night ? '#2c3f66' : '#1c5f86', { metalness: 0.35, roughness: 0.4 }), steel = this.std('#c6d0d8', { metalness: 0.85, roughness: 0.25 });
    const stripes = own(canvasTexture(256, 32, (c) => { c.fillStyle = '#ffc21f'; c.fillRect(0, 0, 256, 32); c.fillStyle = '#16181c'; for (let i = -1; i < 9; i++) { c.beginPath(); c.moveTo(i * 32, 32); c.lineTo(i * 32 + 16, 32); c.lineTo(i * 32 + 32, 0); c.lineTo(i * 32 + 16, 0); c.fill(); } }));
    const warn = this.std('#ffffff', { map: stripes, emissive: '#ffffff', emissiveMap: stripes, emissiveIntensity: theme.night ? 0.6 : 0.12 });
    const add = (to, geo, mat, x = 0, y = 0, z = 0) => { const q = new THREE.Mesh(own(geo), mat); q.position.set(x, y, z); to.add(q); return q; };
    const cyl = (r, h, n = 20) => new THREE.CylinderGeometry(r, r, h, n);
    // Pontoon, deck and engine house. x points away from the middle of the course when `side` is -1, so everything is mirrored by k.
    const k = side;                                                     // track right is -x in here
    for (const x of [-2.1, 2.1]) add(g, cyl(0.95, 11).rotateX(Math.PI / 2), hull, x, 0.35, 0);
    add(g, new THREE.BoxGeometry(6.6, 0.5, 10.6), this.dark, 0, 1.35, 0); add(g, new THREE.BoxGeometry(6.7, 0.42, 10.7), warn, 0, 1.38, 0);
    add(g, new THREE.BoxGeometry(3, 2.5, 4.4), hull, -k * 1.4, 2.85, -1.6); add(g, new THREE.BoxGeometry(3.3, 0.24, 4.7), paint, -k * 1.4, 4.2, -1.6);
    for (const z of [-2.7, -0.6]) add(g, cyl(0.24, 1.9, 12), steel, -k * 2.2, 5.1, z);
    // Flywheel, spinning up as the pressure builds.
    const wheel = new THREE.Group(); wheel.position.set(k * 0.6, 3.3, -1.6); g.add(wheel);
    add(wheel, new THREE.TorusGeometry(1.45, 0.17, 10, 32).rotateY(Math.PI / 2), paint); add(wheel, cyl(0.3, 0.5).rotateZ(Math.PI / 2), steel);
    for (let i = 0; i < 3; i++) add(wheel, new THREE.BoxGeometry(0.14, 2.8, 0.2).rotateX((i * Math.PI) / 3), steel);
    // Arms over the edge of the course, each with a drum that slams into the water.
    const arms = [1.6, 4.2].map((z) => {
      const a = new THREE.Group(); a.position.set(k * 1.2, 2.6, z); g.add(a);
      add(a, new THREE.BoxGeometry(5.6, 0.42, 0.42), paint, k * 2.6, 0, 0); add(a, cyl(0.42, 0.9, 16).rotateX(Math.PI / 2), steel);
      add(a, cyl(0.95, 2.1, 22).rotateX(Math.PI / 2), hull, k * 5.4, -0.35, 0); for (const e of [-0.8, 0.8]) add(a, cyl(1.02, 0.24, 22).rotateX(Math.PI / 2), paint, k * 5.4, -0.35, e);
      return a;
    });
    // Mast: three lamps that light up one after the other, then the green-blue one on top while the waves run.
    add(g, cyl(0.17, 8.4, 10), this.dark, k * 1.9, 5.4, -4.4); add(g, new THREE.BoxGeometry(1.1, 4.6, 0.35), this.dark, k * 1.9, 7.6, -4.55);
    const lights = [0, 1, 2, 3].map((i) => { const mat = own(new THREE.MeshBasicMaterial()); add(g, new THREE.SphereGeometry(0.42, 14, 10), mat, k * 1.9, 5.95 + i * 1.1, -4.8); return mat; });
    this.rigs.push({ m, g, k, wheel, arms, lights, spin: 0, lift: 0, splash: 0, rest: p.y });
  }

  update(dt, time) {
    if (!this.toys.active) return;
    const { particles, theme } = this.world, blink = (time * 1.5) % 1 < 0.5;
    for (const { o, lamp } of this.lamps) lamp.color.copy(AMBER).multiplyScalar(((time * 1.5 + o.s) % 1 < 0.5 ? 3.2 : 0.25) * (theme.night ? 1.2 : 1));
    if (this.wood) {
      this.bits.forEach((b, i) => {
        const p = b.pool; b.f += dt * b.pace * 0.055 * (0.6 + 1.6 * b.f); if (b.f > 1) { b.f = 0; b.a = R() * 6.28; }
        const d = p.r * (0.97 - 0.9 * b.f); b.a += (p.spin * dt * b.pace * (1.1 + 1.6 * p.power) * 3.2) / (1.4 + d * 0.42);
        const x = p.x + Math.cos(b.a) * d, z = p.z + Math.sin(b.a) * d; waveSample(x, z, time, W);
        const k = smooth(0, 0.06, b.f) * (1 - smooth(0.9, 1, b.f));
        E.set(Math.atan(W.dz) + 0.12 * Math.sin(time * 1.7 + b.roll), -b.a + 0.3 * p.spin, -Math.atan(W.dx) + 0.12 * Math.sin(time * 1.3 + b.roll), 'XYZ');
        this.wood.setMatrixAt(i, M.compose(P.set(x, W.h + 0.04, z), Q.setFromEuler(E), S.set(...b.size).multiplyScalar(k + 0.001)));
      });
      this.wood.instanceMatrix.needsUpdate = true;
    }
    if (this.poles) {
      this.spots.forEach((o, i) => {
        waveSample(o.x, o.z, time, W); const nx = (o.x - o.p.x) / o.p.r, nz = (o.z - o.p.z) / o.p.r, t = -0.1 - 0.05 * Math.sin(time * 2.1 + i);      // the pull leans them inwards
        E.set(Math.atan(W.dz) * 0.5 + nz * t, 0, -Math.atan(W.dx) * 0.5 - nx * t, 'XYZ'); M.compose(P.set(o.x, W.h, o.z), Q.setFromEuler(E), S.set(1, 1, 1));
        this.poles.setMatrixAt(i, M); this.caps.setMatrixAt(i, M);
        // The lamps chase each other round, the way the water turns.
        const beat = (((time * 1.1 * o.p.spin - o.i / POLES) % 1) + 1) % 1; this.caps.setColorAt(i, C.copy(AMBER).multiplyScalar(0.5 + 4 * Math.max(0, 1 - Math.min(beat, 1 - beat) * 5)));
      });
      this.poles.instanceMatrix.needsUpdate = this.caps.instanceMatrix.needsUpdate = this.caps.instanceColor.needsUpdate = true;
    }
    if (dt > 0) for (const p of this.toys.pools) {
      // Mist out of the throat, and flecks of spray torn off the arms.
      for (let n = dt * 12 + R(); n >= 1; n--) { const a = R() * 6.28, d = p.r * 0.22 * R(); particles.emit(time, p.x + Math.cos(a) * d, this._h(p.x, p.z, time) + 0.3, p.z + Math.sin(a) * d, Math.cos(a) * 1.2, 3 + 4.5 * R(), Math.sin(a) * 1.2, 1.5 + 1.2 * R(), 1.1 + 1.3 * R(), MIST); }
      for (let n = dt * 26 * p.power / 0.5 + R(); n >= 1; n--) { const a = R() * 6.28, d = p.r * (0.3 + 0.65 * R()), v = (4 + 4 * R()) * p.spin, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d; particles.emit(time, x, this._h(x, z, time) + 0.1, z, -Math.sin(a) * v, 1.2 + 1.8 * R(), Math.cos(a) * v, 0.45 + 0.3 * R(), 0.16 + 0.2 * R(), DROP); }
    }
    for (const r of this.rigs) this._run(r, dt, time, blink);
  }
  _h(x, z, t) { return waveSample(x, z, t, W).h; }

  _run(r, dt, time, blink) {
    const { m, k } = r, { particles } = this.world, tell = m.phase === 'tell', pulse = m.phase === 'pulse';
    r.spin = damp(r.spin, tell ? 3 + 9 * m.on : pulse ? 14 : 0.8, 3, dt); r.wheel.rotation.x += r.spin * dt;
    // Arms go up with the warning and come down with the first crest, then pump.
    r.lift = tell ? damp(r.lift, 0.75 * m.on, 6, dt) : damp(r.lift, pulse ? 0.16 : 0.06, pulse ? 26 : 2.5, dt);
    r.arms.forEach((a, i) => { a.rotation.z = k * (r.lift - 0.2 + (pulse ? 0.22 * Math.max(0, Math.sin(m.run + i * 1.5)) : 0)); });
    r.lights.forEach((l, i) => { const on = i < 3 ? pulse || (tell && m.on >= i / 3) : pulse; l.color.copy(i < 3 ? AMBER : AQUA).multiplyScalar(on ? 4 : 0.16); });
    m._lamp.color.copy(pulse ? AQUA : AMBER).multiplyScalar(tell && blink ? 4 : pulse ? 3.4 : 0.2);
    if (dt <= 0 || !pulse) return;
    // The slam, then spray blown forward off every crest of the train.
    const c = Math.cos(r.g.rotation.y), s = Math.sin(r.g.rotation.y);
    for (let n = dt * 90 * m.env + R(); n >= 1; n--) { const x = k * (5.6 + 2 * R()), z = 1 + 4 * R(), wx = r.g.position.x + x * c + z * s, wz = r.g.position.z - x * s + z * c; particles.emit(time, wx, this._h(wx, wz, time) + 0.2, wz, (R() - 0.5) * 5 + m.tx * 5, 4 + 5 * R(), (R() - 0.5) * 5 + m.tz * 5, 0.7 + 0.5 * R(), 0.4 + 0.5 * R(), R() < 0.6 ? SPRAY : DROP); }
    for (let n = dt * 230 * m.env + R(); n >= 1; n--) {
      const i = Math.floor(R() * 5) - 2, u = ((m.run % (Math.PI * 2)) + i * Math.PI * 2) / m.wave + 0.8; if (Math.abs(u) > m.long * 0.92) continue;
      const v = (R() * 2 - 1) * m.wide * 0.86 + 0.5 * m.bend * u * u, x = m.x + m.tx * u - m.tz * v, z = m.z + m.tz * u + m.tx * v;
      if (trainShape(m, x, z, W).h < 0.5 * m.amp * m.env) continue;
      const mist = R() < 0.35, f = 16 + 10 * R(); particles.emit(time, x, this._h(x, z, time) + 0.15, z, m.tx * f, 1.6 + 2.6 * R(), m.tz * f, 0.5 + 0.5 * R(), mist ? 1.3 + R() : 0.18 + 0.3 * R(), mist ? MIST : DROP);
    }
  }

  dispose() { this.root.removeFromParent(); for (const m of [this.wood, this.poles, this.caps]) m?.dispose(); for (const o of this.junk) o.dispose(); }
}
