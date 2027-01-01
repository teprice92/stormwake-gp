import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { waveHeight } from './waves.js';
import { FLOAT, TIERS } from './pickups.js';
import { clamp, smooth } from './util.js';
import { softNear, shyInstances } from './glsl.js';

// Blue: one small canister in a round hoop. Red: a pair of big tanks in a six-sided frame under a tall beam. The shapes differ
// as much as the colours do, so the tiers read in peripheral vision, on any water, and without telling red from blue.
const LOOK = {
  blue: { body: [0.02, 0.2, 1.25], glow: [0.08, 0.5, 1.75], beam: [0.12, 0.6, 1.9], tall: 13 },
  red: { body: [1.3, 0.03, 0.03], glow: [2.1, 0.1, 0.06], beam: [2.1, 0.13, 0.1], tall: 24 },
};
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3();
const SEEN = new THREE.Frustum(), BALL = new THREE.Sphere();

let shapes;                          // built once and kept: a race restart only makes new instance buffers
function geometry() {
  if (shapes) return shapes;
  const bolt = new THREE.Shape([[0.28, 1.3], [-0.72, -0.16], [-0.1, -0.16], [-0.32, -1.3], [0.74, 0.3], [0.1, 0.3], [0.62, 1.3]].map(([x, y]) => new THREE.Vector2(x, y)));
  // A soft pillar of light with a hoop where it meets the water. Vertex colours fade it out, since it is additive.
  const fade = (g, f) => {
    const p = g.attributes.position, c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) c.fill(f(p.getX(i), p.getY(i), p.getZ(i)), i * 3, i * 3 + 3);
    g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g;
  };
  const beam = (tall, wide) => mergeGeometries([
    fade(new THREE.CylinderGeometry(0.5 * wide, 0.95 * wide, tall, 14, 12, true).translate(0, tall / 2, 0), (x, y) => (y < 3.2 ? 0.07 : 0.3) * (1 - y / tall) ** 1.3),
    fade(new THREE.RingGeometry(1.3, 2.7, 28, 2).rotateX(-Math.PI / 2).translate(0, 0.25, 0), (x, y, z) => 0.75 * clamp(1 - Math.abs(Math.hypot(x, z) - 2) / 0.7, 0, 1)),
  ]);
  // The materials are unlit, so paint each part with a fixed light from above and its own colour.
  const paint = (g, [r, gr, b]) => {
    if (g.index) g = g.toNonIndexed();
    g.deleteAttribute('uv');
    const n = g.attributes.normal, c = new Float32Array(n.count * 3);
    for (let i = 0; i < n.count; i++) { const l = 0.62 + 0.38 * n.getY(i) + 0.16 * Math.abs(n.getZ(i)); c.set([r * l, gr * l, b * l], i * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g;
  };
  /** A tank with white caps and a lightning bolt across it, readable from every side as it turns. */
  const tank = (radius, height, body, x = 0) => {
    const face = (a) => new THREE.ExtrudeGeometry(bolt, { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5).scale(height * 0.24, height * 0.3, radius * 2.24).rotateY(a);
    const cap = (y) => new THREE.CylinderGeometry(radius * (y > 0 ? 0.62 : 1.08), radius * (y > 0 ? 1.08 : 0.62), height * 0.17, 18).translate(0, y, 0);
    const parts = [paint(new THREE.CylinderGeometry(radius, radius, height * 0.82, 18), body), ...[1, -1].map((q) => paint(cap(q * height * 0.48), [1.05, 1.15, 1.25])), ...[0, Math.PI / 2].map((a) => paint(face(a), [1.5, 1.55, 1.45]))];
    return mergeGeometries(parts.map((p) => p.translate(x, 0, 0)));
  };
  return (shapes = {
    blue: { core: tank(0.7, 2.2, LOOK.blue.body), ring: new THREE.TorusGeometry(1.72, 0.14, 8, 30), beam: beam(LOOK.blue.tall, 1) },
    red: { core: mergeGeometries([tank(0.8, 3, LOOK.red.body, -0.95), tank(0.8, 3, LOOK.red.body, 0.95)]), ring: new THREE.TorusGeometry(2.7, 0.24, 6, 6), beam: beam(LOOK.red.tall, 1.7) },
  });
}

/** Draws every pickup of a race in three instanced meshes per tier. */
export class PickupView {
  constructor(world, pickups) {
    this.world = world;
    this.sets = Object.keys(TIERS).map((tier) => this._set(tier, pickups.list.filter((p) => p.tier === tier))).filter((s) => s.list.length);
  }

  _set(tier, list) {
    const n = list.length, g = geometry()[tier], look = LOOK[tier], tint = (c) => new THREE.Color(...c);
    const mesh = (geo, o, near, order = 0) => {
      const m = new THREE.InstancedMesh(geo, near(new THREE.MeshBasicMaterial(o)), n);
      m.count = n; m.frustumCulled = false; m.renderOrder = order; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.world.scene.add(m); return m;
    };
    const near = tier === 'red' ? shyInstances(4, 10) : shyInstances(2, 6);
    const core = mesh(g.core, { vertexColors: true, fog: false }, near);
    const ring = mesh(g.ring, { color: tint(look.glow), fog: false }, near);
    const beam = mesh(g.beam, { color: tint(look.beam), vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }, softNear(4, 16), 5);
    return { list, core, ring, beam, all: [core, ring, beam], tall: look.tall };
  }

  update(time) { for (const s of this.sets) this._update(s, time); }

  _update({ list, core, ring, beam, all }, time) {
    let n = 0;
    list.forEach((p, i) => {
      if (!this.world.near(p.x, p.z)) return; const at = n++;          // the rest of a long sprint isn't drawn
      const gone = time - p.takenAt, back = time - p.backAt;
      // Collected: swell and vanish in a blink. Returning: spring up out of the water.
      const k = p.active ? (p.takenAt < 0 ? 1 : smooth(0, 0.45, back) * (1 + 0.25 * Math.sin(clamp(back / 0.45, 0, 1) * Math.PI))) : gone < 0.14 ? 1 + gone * 7 : 0;
      const w = waveHeight(p.x, p.z, time), ph = i * 0.9, size = k * p.scale, pulse = 1 + 0.07 * Math.sin(time * 5 + ph);
      const y = ((p.air && p.y + p.air) || (p.hover && w + p.hover) || w + FLOAT * Math.max(1, p.scale * 0.8)) + 0.22 * Math.sin(time * 2.4 + ph);
      const set = (m, rx, ry, rz, s, yy) => m.setMatrixAt(at, M.compose(P.set(p.x, yy, p.z), Q.setFromEuler(E.set(rx, ry, rz)), S.setScalar(s)));
      set(core, 0, time * 2.6 + ph, 0, size * pulse, y);
      set(ring, 0.5 * Math.sin(time * 1.7 + ph), -time * 1.6 + ph, 0.35, size * 1.02, y);
      set(beam, 0, 0, 0, p.active ? size * (2 - pulse) : 0, w);
    });
    for (const m of all) { m.count = n; (m.whole ||= new Float32Array(list.length * 16)).set(m.instanceMatrix.array); m.instanceMatrix.needsUpdate = true; }
    all.near = n;
  }

  /** Just before drawing from `cam`: only those it can see, out of the ones near the players. */
  clip(cam) {
    SEEN.setFromProjectionMatrix(M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    for (const { core, beam, all, tall } of this.sets) {
      const at = beam.whole, c = core.whole; let n = 0;
      // Round the canister and the whole beam over it. `core` says where the canister is: it may hover well above the water.
      for (let i = 0; i < all.near; i++) {
        const o = i * 16, low = Math.min(at[o + 13], c[o + 13]) - 6, high = Math.max(at[o + 13] + tall * at[o + 5], c[o + 13]) + 6;
        BALL.center.set(at[o + 12], (low + high) / 2, at[o + 14]); BALL.radius = (high - low) / 2 + 5;
        if (!SEEN.intersectsSphere(BALL)) continue;
        for (const m of all) m.instanceMatrix.array.set(m.whole.subarray(o, o + 16), n * 16);
        n++;
      }
      for (const m of all) { m.count = n; m.instanceMatrix.needsUpdate = true; }
    }
  }

  dispose() { for (const { all } of this.sets) for (const m of all) { this.world.scene.remove(m); m.material.dispose(); m.dispose(); } }
}
