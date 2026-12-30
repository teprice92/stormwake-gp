import * as THREE from 'three';
import { createBoatModel } from './boatModel.js';
import { hugMaterial } from './water.js';
import { waveHeight } from './waves.js';
import { SPRAY, MIST, FLAME, DROP, SPARK, SPARK_RED, SPARK_GREEN, SPARK_GOLD } from './particles.js';
import { clamp, damp, hashString } from './util.js';

const TRAIL = 84, SPACING = 2.4;
const R = Math.random;

/** Visuals for one boat: model, wake ribbon, contact shadow and spray. */
export class BoatView {
  /** `model`: something other than a racing boat, with the same interface. `size`: how much bigger it is than one. */
  constructor(world, boat, { model = null, size = 1 } = {}) {
    this.world = world; this.boat = boat; this.size = size;
    const human = /^Player (\d)$/.exec(boat.name || '');
    this.model = model || createBoatModel(boat.def, { number: human ? human[1] : String(10 + (hashString(boat.name || boat.def.id) % 89)), label: boat.name || boat.def.name, night: world.theme.night });
    world.scene.add(this.model.group);
    this._wake(); this._shadow(); this._foam();
    this.carry = 0; this.mistCarry = 0;
  }

  _wake() {
    const n = TRAIL * 2, g = new THREE.BufferGeometry();
    const attr = (k) => { const a = new THREE.BufferAttribute(new Float32Array(n * k), k); a.setUsage(THREE.DynamicDrawUsage); return a; };
    this.wp = attr(3); this.ws = attr(2); this.wb = attr(1); this.wa = attr(1);
    const uv = new Float32Array(n * 2), idx = [];
    for (let i = 0; i < TRAIL; i++) {
      uv.set([-1, i / TRAIL, 1, i / TRAIL], i * 4);
      if (i) { const a = i * 2 - 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    g.setAttribute('position', this.wp); g.setAttribute('aSide', this.ws); g.setAttribute('aBirth', this.wb); g.setAttribute('aAlpha', this.wa);
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
    this.wake = new THREE.Mesh(g, hugMaterial(this.world.uniforms, {
      extra: { uPull: 0 },
      head: 'attribute vec2 aSide; attribute float aBirth;',
      vertex: `float age = max(0.0, uTime - aBirth); w.xz += aSide * ${this.size.toFixed(2)} * (0.9 + 3.4 * age / (0.6 + age * 0.4)); vA *= exp(-age * 0.55);`,
      body: `
        float e = abs(vUv.x);
        // Boiling centre, two crisp arms, and aerated water glowing through between them.
        float churn = smoothstep(0.66, 0.0, e), edge = smoothstep(0.58, 0.84, e) * smoothstep(1.0, 0.9, e);
        float fresh = clamp(vA, 0.0, 1.0);
        float foam = lather(vW.xz + noise2.xy * 1.5, clamp((churn * 0.62 + edge * 0.8) * fresh * (0.55 + 0.45 * fresh) * 1.3 + (noise.b - 0.55) * 0.9 * fresh, 0.0, 1.0));
        float milk = smoothstep(0.98, 0.15, e) * fresh * 0.5 * (0.6 + 0.8 * noise.a);
        vec3 white = mix(vec3(0.95), uFogColor, 0.2) * mix(1.0, 0.45, uNight) * mix(0.6, 1.0, sun) * (0.82 + 0.3 * noise.b);
        alpha = foam + milk * (1.0 - foam);
        col = mix(uCrest * (0.55 + 0.75 * sun), white, foam / max(alpha, 0.001));
        // Somebody is riding this wake: light up the lane they should stay in.
        float lane = uPull * smoothstep(0.5, 0.15, e) * smoothstep(0.0, 0.25, fresh);
        col = mix(col, vec3(0.35, 1.25, 1.5), lane * 0.75); alpha = max(alpha, lane * (0.3 + 0.35 * foam));`,
    }));
    this.wake.frustumCulled = false; this.wake.renderOrder = 3;
    this.world.scene.add(this.wake);
    this.trail = []; // newest first: {x, z, sx, sz, t, a}
  }

  // Foam pushed out by the hull itself, plus an expanding ring left by a landing.
  _foam() {
    const patch = (size, seg, extra, vertex, body, order, blending) => {
      const g = new THREE.PlaneGeometry(size[0], size[1], seg[0], seg[1]).rotateX(-Math.PI / 2);
      g.setAttribute('aAlpha', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(1), 1));
      const m = new THREE.Mesh(g, hugMaterial(this.world.uniforms, { lift: 0.09, extra, vertex, body, blending }));
      m.frustumCulled = false; m.renderOrder = order; this.world.scene.add(m); return m;
    };
    const white = 'col = mix(vec3(0.94), uFogColor, 0.2) * mix(1.0, 0.45, uNight) * mix(0.6, 1.0, sun);';
    this.skirt = patch([6.4, 10.4], [6, 10], { uFlow: 0 }, '', `
      vec2 q = (vUv - 0.5) * vec2(6.4, 10.4);            // metres; -y is the bow
      float d = length(vec2(q.x, max(abs(q.y - 0.1) - 1.9, 0.0) * 0.85)) - 1.15;
      ${white}
      alpha = uFlow * lather(vW.xz + uTime * 0.4, clamp(smoothstep(1.5, 0.0, d) * 1.15 + (noise.b - 0.5) * 0.5, 0.0, 1.0));`, 4);
    this.ring = patch([2, 2], [18, 18], { uAge: 9, uPower: 0 }, '', `
      vec2 q = (vUv - 0.5) * 2.0; float r = length(q);
      ${white}
      float band = smoothstep(0.62, 0.86, r) * smoothstep(1.0, 0.9, r) + 0.45 * smoothstep(0.85, 0.2, r) * smoothstep(0.7, 0.0, uAge);
      alpha = uPower * lather(vW.xz, clamp(band * 1.1 - uAge * 0.3, 0.0, 1.0)) * smoothstep(1.7, 0.2, uAge);`, 3);
    this.ring.visible = false;
    // Accent light thrown on the water by a boosting hull.
    this.glow = patch([10, 15], [6, 10], { uOn: 0, uTint: this.model.light }, '', `
      float r = length((vUv - 0.5) * 2.0);
      col = uTint * (0.7 + 0.6 * noise.b); alpha = uOn * pow(max(1.0 - r, 0.0), 1.6) * 0.75;`, 5, THREE.AdditiveBlending);
    // Water peeling off the bow: a sheet either side that stands up with speed and tears along its top edge.
    const U = 18, V = 5, pos = [], uv = [], al = [], idx = [];
    for (const side of [-1, 1]) { const base = pos.length / 3; for (let i = 0; i <= U; i++) for (let j = 0; j <= V; j++) { pos.push(side, i / U, j / V); uv.push(i / U, j / V); al.push(1); if (i < U && j < V) { const a = base + i * (V + 1) + j; idx.push(a, a + 1, a + V + 1, a + 1, a + V + 2, a + V + 1); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aAlpha', new THREE.Float32BufferAttribute(al, 1)); g.setIndex(idx);
    this.sheet = new THREE.Mesh(g, hugMaterial(this.world.uniforms, { lift: 0, extra: { uUp: 0, uRun: 0, uBeam: this.model.beam || 1 }, head: 'uniform float uUp; uniform float uRun; uniform float uBeam;',
      vertex: `float u = position.y, v = position.z, k = uUp * sin(3.14159 * pow(u, 0.62)) * (0.86 + 0.14 * sin(u * 17.0 - uRun * 1.7 + position.x));
        w = modelMatrix * vec4(position.x * uBeam * (0.34 + 0.86 * smoothstep(0.0, 0.42, u) + v * (0.35 + 1.1 * u) * k), 0.0, 2.75 - 5.3 * u - v * 0.7 * k, 1.0);`,
      raise: 'k * v * (1.5 - 0.62 * v) - 0.05',
      body: `
        float torn = lather(vec2(vUv.x * 9.0 + uRun, vUv.y * 2.2 - uTime * 1.5), clamp(1.25 - vUv.y * 0.95, 0.0, 1.0)), thin = smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.55, vUv.x);
        vec3 white = mix(vec3(0.96), uFogColor, 0.18) * mix(1.0, 0.5, uNight) * mix(0.62, 1.0, sun);
        col = mix(uCrest * (0.6 + 0.8 * sun), white, clamp(torn * 0.85 + vUv.y * 0.3, 0.0, 1.0));
        alpha = thin * min(1.0, uUp * 2.2) * max(torn * 0.92, 0.45 * (1.0 - vUv.y)) * smoothstep(1.0, 0.8, vUv.y);` }));
    this.sheet.frustumCulled = false; this.sheet.renderOrder = 5; this.world.scene.add(this.sheet); this.run = 0;
    this.frames = 0;
  }

  _shadow() {
    const g = new THREE.PlaneGeometry(4.4, 8.4, 4, 8).rotateX(-Math.PI / 2);
    g.setAttribute('aAlpha', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(1), 1));
    this.shadow = new THREE.Mesh(g, hugMaterial(this.world.uniforms, {
      lift: 0.1, extra: { uDark: 0.5 },
      body: `vec2 q = (vUv - 0.5) * 2.0; col = uFogColor * 0.02; alpha = uDark * smoothstep(1.0, 0.25, length(q));`,
    }));
    this.shadow.frustumCulled = false; this.shadow.renderOrder = 2;
    this.world.scene.add(this.shadow);
  }

  /** `pull`: how hard a human is being pulled along in this boat's wake, 0..1. */
  update(dt, time, pull = 0) {
    const b = this.boat, g = this.model.group;
    this.wake.material.uniforms.uPull.value = damp(this.wake.material.uniforms.uPull.value, pull, 5, dt);
    this.model.update(dt, b.boost > 0, b.boosting, time, b.speed);
    // Up on the foils in rocket form. Looks only: the physics hull stays where it was.
    g.position.set(b.x, b.y + 0.32 + this.model.lift, b.z);
    g.rotation.set(-b.pitch - this.model.trim, b.yaw, b.roll);
    const lit = b.def?.boss ? 0.3 : 0;             // a rival's tubes light the water all the time
    this.glow.visible = this.model.deploy > 0 || lit > 0 || this.frames++ < 4;
    this.glow.position.set(b.x, 0, b.z); this.glow.rotation.y = b.yaw;
    const alt = Math.max(0, b.y - waveHeight(b.x, b.z, time));
    this.glow.material.uniforms.uOn.value = Math.max(lit, this.model.deploy * (0.25 + 0.75 * this.model.burn)) * clamp(1 - alt / 9, 0, 1);
    this.shadow.position.set(b.x, 0, b.z); this.shadow.rotation.y = b.yaw;
    this.shadow.scale.setScalar((1 + alt * 0.05) * this.size);
    // With a real sun shadow in play this only has to ground the hull.
    this.shadow.material.uniforms.uDark.value = (this.world.sun.castShadow ? 0.32 : 0.55) * clamp(1 - alt / 14, 0.15, 1);
    this.skirt.position.set(b.x, 0, b.z); this.skirt.rotation.y = b.yaw; this.skirt.scale.setScalar(this.size);
    this.skirt.material.uniforms.uFlow.value = (b.onRamp ? 0 : clamp(b.contact * 1.3, 0, 1)) * clamp(0.18 + Math.abs(b.speed) / 26, 0, 1);
    const S = this.sheet.material.uniforms, up = (b.onRamp ? 0 : clamp(b.contact * 1.3, 0, 1)) * clamp((Math.abs(b.speed) - 6) / 34, 0, 1) * (1 - 0.45 * this.model.deploy) * (1 + 0.5 * Math.abs(b.steer || 0));
    this.sheet.position.set(b.x, 0, b.z); this.sheet.rotation.y = b.yaw; this.sheet.scale.setScalar(this.size);
    S.uUp.value = damp(S.uUp.value, up, 7, dt); S.uRun.value = this.run += b.speed * dt * 0.8; this.sheet.visible = S.uUp.value > 0.02 || this.frames < 4;
    if (this.ring.visible) {
      const u = this.ring.material.uniforms, age = (u.uAge.value += dt);
      this.ring.scale.setScalar(2.5 + (1 - Math.exp(-age * 2.2)) * (5 + 6 * u.uPower.value));
      if (age > 1.7) this.ring.visible = false;
    }
    for (const m of [this.shadow, this.skirt]) m.visible = !b.gone;
    // Drawn blank on the first frames, or its shader would compile, and stall the game, on the first landing.
    if ((this.warm = (this.warm || 0) + 1) < 4) this.ring.visible = true;
    this._trail(time);
    this._spray(dt, time);
  }

  _trail(time) {
    const b = this.boat, fx = Math.sin(b.yaw), fz = Math.cos(b.yaw), T = this.trail;
    const a = b.onRamp ? 0 : clamp(b.contact * 1.4, 0, 1) * clamp((Math.abs(b.speed) - 3) / 16, 0, 1) * (1 + 0.6 * this.model.burn);
    const p = { x: b.x - fx * 2.2 * this.size, z: b.z - fz * 2.2 * this.size, sx: -fz, sz: fx, t: time, a };
    if (T.length > 1 && Math.hypot(T[1].x - p.x, T[1].z - p.z) > 25) T.length = 0;  // respawned
    if (T.length < 2 || Math.hypot(T[1].x - p.x, T[1].z - p.z) > SPACING) T.unshift(p); else T[0] = p;
    if (T.length > TRAIL) T.length = TRAIL;
    for (let i = 0; i < TRAIL; i++) {
      const q = T[Math.min(i, T.length - 1)], j = i * 2, al = i >= T.length - 1 ? 0 : q.a;
      this.wp.setXYZ(j, q.x, 0, q.z); this.wp.setXYZ(j + 1, q.x, 0, q.z);
      this.ws.setXY(j, q.sx, q.sz); this.ws.setXY(j + 1, -q.sx, -q.sz);
      this.wb.setX(j, q.t); this.wb.setX(j + 1, q.t); this.wa.setX(j, al); this.wa.setX(j + 1, al);
    }
    this.wp.needsUpdate = this.ws.needsUpdate = this.wb.needsUpdate = this.wa.needsUpdate = true;
  }

  _spray(dt, t) {
    const b = this.boat, P = this.world.particles, v = Math.abs(b.speed), Z = this.size;
    const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw), rx = -fz, rz = fx;
    const wet = b.onRamp ? 0 : b.contact;
    if (wet > 0.05 && v > 7) {
      const k = clamp(v / 55, 0, 1.4), turn = Math.abs(b.steer) * k;
      this.carry += dt * wet * (50 + 210 * k * k + 110 * turn) * (b.boosting ? 1.9 : 1);
      for (; this.carry > 1; this.carry--) {
        const side = R() < 0.5 ? -1 : 1, tail = R() < 0.55;
        const back = (tail ? -2.9 : 1.3 - R() * 1.6) * Z, out = (tail ? (R() - 0.5) * 1.1 : side * 1.15) * Z;
        // The outside of a turn throws the most water.
        const push = tail ? (R() - 0.5) * 3 : side * (3.5 + R() * 5 * k + (side === -Math.sign(b.steer) ? turn * 6 : 0));
        const up = tail ? 3 + R() * 6.5 * k * (b.boosting ? 1.4 : 1) : 1.4 + R() * 3.4 * k, keep = tail ? 0.7 : 0.8;
        P.emit(t, b.x + fx * back + rx * out, b.y + 0.15, b.z + fz * back + rz * out,
          b.vx * keep + rx * push + (R() - 0.5) * 2, up, b.vz * keep + rz * push + (R() - 0.5) * 2, 0.5 + R() * 0.55, 0.35 + R() * 0.65, SPRAY);
      }
      this.mistCarry += dt * wet * 15 * k;
      for (; this.mistCarry > 1; this.mistCarry--) {
        P.emit(t, b.x - fx * 3.2 * Z + (R() - 0.5) * 2, b.y + 0.5, b.z - fz * 3.2 * Z + (R() - 0.5) * 2, b.vx * 0.65, 1.6 + R() * 1.6, b.vz * 0.65, 0.9 + R() * 0.5, 1.4 + R(), MIST);
      }
    }
    // Rooster tail: a tall fan of heavy drops that shows off speed and boost.
    if (wet > 0.05 && v > 24) {
      this.dropCarry = (this.dropCarry || 0) + dt * wet * (b.boosting ? 260 : 90) * clamp((v - 24) / 26, 0, 1.3);
      for (; this.dropCarry > 1; this.dropCarry--) {
        const s = R() * 2 - 1, w = s * (1.6 + 1.6 * R());
        P.emit(t, b.x - fx * 3.3 * Z + rx * s * 0.7, b.y + 0.1, b.z - fz * 3.3 * Z + rz * s * 0.7, b.vx * 0.6 + rx * w, (6 + R() * 5.5) * (b.boosting ? 1.5 : 1) * (1 - Math.abs(s) * 0.35), b.vz * 0.6 + rz * w, 0.8 + R() * 0.5, 0.1 + R() * 0.13, DROP);
      }
    }
    // Foil tips and paddle wheels throw a thin sheet of water off each side.
    const { tips = 0, wet: reach = 0 } = this.model;
    if (tips && wet > 0.05 && v > 12 && this.model.deploy > 0.5) for (const side of [-1, 1]) {
      this.foilCarry = (this.foilCarry || 0) + dt * wet * (30 + 40 * this.model.burn);
      for (; this.foilCarry > 1; this.foilCarry--) {
        P.emit(t, b.x + fx * reach + rx * side * tips, b.y + 0.1, b.z + fz * reach + rz * side * tips, b.vx * 0.72 + rx * side * (5 + R() * 4), 3.5 + R() * 3, b.vz * 0.72 + rz * side * (5 + R() * 4), 0.5 + R() * 0.35, 0.12 + R() * 0.14, DROP);
      }
    }
    // Slipstream: air and spray torn back past both sides of the hull.
    if (b.draft > 0.1) for (this.airCarry = (this.airCarry || 0) + dt * 70 * b.draft; this.airCarry > 1; this.airCarry--) {
      const side = R() < 0.5 ? -1 : 1, out = side * (1.7 + R() * 1.6), front = 3 + R() * 5;
      P.emit(t, b.x + fx * front + rx * out, b.y + 0.5 + R() * 1.6, b.z + fz * front + rz * out, b.vx * 0.45, 0.8 + R(), b.vz * 0.45, 0.35 + R() * 0.25, 0.14 + R() * 0.16, DROP);
    }
    if (this.model.burn > 0.05) for (const { p: [jx, jy, jz], d, k, smoke } of this.model.jets) {
      // Model space: +x is port, +z the bow.
      const x = b.x + fx * jz - rx * jx, y = b.y + jy + 0.35 + this.model.lift, z = b.z + fz * jz - rz * jx, up = Math.max(0, d[1]) * 7;
      if (b.boosting && R() < dt * 55) P.emit(t, x, y, z, b.vx * 0.72 + (R() - 0.5) * 2, up + (R() - 0.2) * 2, b.vz * 0.72 + (R() - 0.5) * 2, 0.2 + R() * 0.2, (0.5 + R() * 0.35) * Math.min(1.3, k + 0.2), FLAME);
      if (smoke && R() < dt * 16) P.emit(t, x, y + 0.3, z, b.vx * 0.55, 3 + R() * 2, b.vz * 0.55, 0.7 + R() * 0.6, 0.9 + R() * 0.6, MIST);
    }
  }

  /** A part drops into place: steam and a few sparks off the deck. */
  clunk(t, last) {
    const b = this.boat, P = this.world.particles, fx = Math.sin(b.yaw), fz = Math.cos(b.yaw);
    for (let i = 0; i < (last ? 16 : 9); i++) {
      const side = i % 2 ? 1 : -1, back = -R() * 2.4, s = side * (1 + R() * 0.4), hot = i % 3 === 0;
      P.emit(t, b.x + fx * back - fz * s, b.y + 1 + R() * 0.4, b.z + fz * back + fx * s, b.vx * 0.92 - fz * side * (2 + R() * 4), 1.5 + R() * 3, b.vz * 0.92 + fx * side * (2 + R() * 4), 0.3 + R() * 0.3, hot ? 0.16 + R() * 0.14 : 0.7 + R() * 0.5, hot ? SPARK_GOLD : MIST);
    }
  }

  /** The end of a long fall: a crown of water, then a column standing where the boat went in. `size` 0..1. */
  plunge(t, size) {
    const b = this.boat, P = this.world.particles, n = Math.round(150 + 260 * size);
    for (let i = 0; i < n; i++) {
      const a = R() * Math.PI * 2, crown = i % 3 > 0, s = crown ? (9 + R() * 11) * (0.5 + 0.5 * size) : R() * 3.5, r = crown ? 2.2 : R() * 2;
      P.emit(t, b.x + Math.cos(a) * r, b.y + 0.3, b.z + Math.sin(a) * r, b.vx * (crown ? 0.35 : 0.15) + Math.cos(a) * s, (crown ? 6 + R() * 9 : 12 + R() * 17) * (0.45 + 0.55 * size), b.vz * (crown ? 0.35 : 0.15) + Math.sin(a) * s,
        0.9 + R() * 1.1, i % 4 === 1 ? 0.16 + R() * 0.2 : 0.8 + R() * 1.7 * size, i % 4 === 1 ? DROP : i % 5 ? SPRAY : MIST);
    }
  }

  /** A pickup, activator or storm eye bursts over the boat that took it. */
  collect(t, tier) {
    const b = this.boat, P = this.world.particles, red = tier !== 'blue', n = red ? 80 : 40, kind = { blue: SPARK, red: SPARK_RED, green: SPARK_GREEN, gold: SPARK_GOLD }[tier] ?? SPARK;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, s = 4 + R() * 7, up = 1 + R() * 7;
      P.emit(t, b.x + Math.cos(a) * 1.2, b.y + 1.2, b.z + Math.sin(a) * 1.2, b.vx * 0.95 + Math.cos(a) * s, up, b.vz * 0.95 + Math.sin(a) * s, 0.35 + R() * 0.4, 0.3 + R() * 0.45, kind);
    }
  }

  /** Boost jump: the rockets kick down and the hull leaves a hole in the water. */
  jump(t, power) {
    this.splash(t, 0.45 * power, true);
    const b = this.boat, P = this.world.particles;
    for (let i = 0; i < 26; i++) {
      const a = R() * Math.PI * 2, s = 1 + R() * 4;
      P.emit(t, b.x + Math.cos(a), b.y + 0.2, b.z + Math.sin(a), b.vx * 0.85 + Math.cos(a) * s, -5 - R() * 5, b.vz * 0.85 + Math.sin(a) * s, 0.2 + R() * 0.25, 0.7 + R() * 0.6, FLAME);
    }
  }

  splash(t, power, ring = false) {
    if (ring) {
      const u = this.ring.material.uniforms; u.uAge.value = 0; u.uPower.value = clamp(0.35 + power, 0, 1);
      this.ring.position.set(this.boat.x, 0, this.boat.z); this.ring.scale.setScalar(2.5); this.ring.visible = true;
    }
    const b = this.boat, P = this.world.particles, n = Math.round(30 + 110 * power);
    for (let i = 0; i < n; i++) {
      const a = R() * Math.PI * 2, s = (3 + R() * 9) * (0.5 + power);
      P.emit(t, b.x + Math.cos(a) * 1.4, b.y + 0.1, b.z + Math.sin(a) * 1.9, b.vx * 0.55 + Math.cos(a) * s, (2.5 + R() * 8) * (0.45 + power * 0.8), b.vz * 0.55 + Math.sin(a) * s,
        0.6 + R() * 0.7, i % 3 === 1 ? 0.12 + R() * 0.12 : 0.35 + R() * 0.75 * power + 0.1, i % 3 === 1 ? DROP : i % 9 ? SPRAY : MIST);
    }
  }

  dispose() {
    this.world.scene.remove(this.model.group, this.wake, this.shadow, this.skirt, this.ring, this.glow, this.sheet);
    this.model.dispose();
    for (const m of [this.wake, this.shadow, this.skirt, this.ring, this.glow, this.sheet]) { m.geometry.dispose(); m.material.dispose(); }
  }
}
