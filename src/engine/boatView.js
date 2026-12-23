import * as THREE from 'three';
import { createBoatModel } from './boatModel.js';
import { hugMaterial } from './water.js';
import { waveHeight } from './waves.js';
import { SPRAY, MIST, FLAME } from './particles.js';
import { clamp } from './util.js';

const TRAIL = 60, SPACING = 2.6;
const R = Math.random;

/** Visuals for one boat: model, wake ribbon, contact shadow and spray. */
export class BoatView {
  constructor(world, boat) {
    this.world = world; this.boat = boat;
    this.model = createBoatModel(boat.def);
    world.scene.add(this.model.group);
    this._wake(); this._shadow();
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
      head: 'attribute vec2 aSide; attribute float aBirth;',
      vertex: `float age = max(0.0, uTime - aBirth); w.xz += aSide * (0.8 + 2.6 * age / (0.6 + age * 0.45)); vA *= exp(-age * 0.75);`,
      body: `
        float e = abs(vUv.x);
        float churn = smoothstep(0.75, 0.0, e) * 0.9, edge = smoothstep(0.55, 0.88, e) * smoothstep(1.0, 0.92, e);
        float lace = smoothstep(0.28, 0.72, noise.b * 0.75 + noise2.b * 0.35 + vA * 0.32);
        col = mix(vec3(0.97), uFogColor, 0.22) * mix(1.0, 0.55, uNight);
        alpha *= (churn + edge * 1.1) * lace;`,
    }));
    this.wake.frustumCulled = false; this.wake.renderOrder = 3;
    this.world.scene.add(this.wake);
    this.trail = []; // newest first: {x, z, sx, sz, t, a}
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

  update(dt, time) {
    const b = this.boat, g = this.model.group;
    g.position.set(b.x, b.y + 0.32, b.z);
    g.rotation.set(-b.pitch, b.yaw, b.roll);
    this.model.update(dt, b.boosting, time);
    const alt = Math.max(0, b.y - waveHeight(b.x, b.z, time));
    this.shadow.position.set(b.x, 0, b.z); this.shadow.rotation.y = b.yaw;
    this.shadow.scale.setScalar(1 + alt * 0.05);
    this.shadow.material.uniforms.uDark.value = 0.55 * clamp(1 - alt / 14, 0.15, 1);
    this._trail(time);
    this._spray(dt, time);
  }

  _trail(time) {
    const b = this.boat, fx = Math.sin(b.yaw), fz = Math.cos(b.yaw), T = this.trail;
    const a = b.onRamp ? 0 : clamp(b.contact * 1.4, 0, 1) * clamp((Math.abs(b.speed) - 3) / 16, 0, 1);
    const p = { x: b.x - fx * 2.2, z: b.z - fz * 2.2, sx: -fz, sz: fx, t: time, a };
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
    const b = this.boat, P = this.world.particles, v = Math.abs(b.speed);
    const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw), rx = -fz, rz = fx;
    const wet = b.onRamp ? 0 : b.contact;
    if (wet > 0.05 && v > 7) {
      const k = clamp(v / 55, 0, 1.4), turn = Math.abs(b.steer) * k;
      this.carry += dt * wet * (50 + 210 * k * k + 110 * turn) * (b.boosting ? 1.7 : 1);
      for (; this.carry > 1; this.carry--) {
        const side = R() < 0.5 ? -1 : 1, tail = R() < 0.55;
        const back = tail ? -2.9 : 1.3 - R() * 1.6, out = tail ? (R() - 0.5) * 1.1 : side * 1.15;
        // The outside of a turn throws the most water.
        const push = tail ? (R() - 0.5) * 3 : side * (3.5 + R() * 5 * k + (side === -Math.sign(b.steer) ? turn * 6 : 0));
        const up = tail ? 3 + R() * 6.5 * k * (b.boosting ? 1.4 : 1) : 1.4 + R() * 3.4 * k, keep = tail ? 0.7 : 0.8;
        P.emit(t, b.x + fx * back + rx * out, b.y + 0.15, b.z + fz * back + rz * out,
          b.vx * keep + rx * push + (R() - 0.5) * 2, up, b.vz * keep + rz * push + (R() - 0.5) * 2, 0.5 + R() * 0.55, 0.35 + R() * 0.65, SPRAY);
      }
      this.mistCarry += dt * wet * 15 * k;
      for (; this.mistCarry > 1; this.mistCarry--) {
        P.emit(t, b.x - fx * 3.2 + (R() - 0.5) * 2, b.y + 0.5, b.z - fz * 3.2 + (R() - 0.5) * 2, b.vx * 0.65, 1.6 + R() * 1.6, b.vz * 0.65, 0.9 + R() * 0.5, 1.4 + R(), MIST);
      }
    }
    if (b.boosting) for (const [jx, jy, jz] of this.model.jets) if (R() < dt * 55) {
      P.emit(t, b.x + fx * jz - rx * jx, b.y + jy + 0.35, b.z + fz * jz - rz * jx, b.vx * 0.72 + (R() - 0.5) * 2, (R() - 0.2) * 2, b.vz * 0.72 + (R() - 0.5) * 2, 0.25 + R() * 0.25, 0.7 + R() * 0.5, FLAME);
    }
  }

  splash(t, power) {
    const b = this.boat, P = this.world.particles, n = Math.round(30 + 110 * power);
    for (let i = 0; i < n; i++) {
      const a = R() * Math.PI * 2, s = (3 + R() * 9) * (0.5 + power);
      P.emit(t, b.x + Math.cos(a) * 1.4, b.y + 0.1, b.z + Math.sin(a) * 1.9, b.vx * 0.55 + Math.cos(a) * s, (2.5 + R() * 8) * (0.45 + power * 0.8), b.vz * 0.55 + Math.sin(a) * s,
        0.6 + R() * 0.7, 0.35 + R() * 0.75 * power + 0.1, i % 9 ? SPRAY : MIST);
    }
  }

  dispose() {
    this.world.scene.remove(this.model.group, this.wake, this.shadow);
    this.model.dispose();
    for (const m of [this.wake, this.shadow]) { m.geometry.dispose(); m.material.dispose(); }
  }
}
