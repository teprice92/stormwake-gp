import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { waveHeight } from './waves.js';
import { FLOAT } from './pickups.js';
import { clamp, smooth } from './util.js';
import { softNear, shyInstances } from './glsl.js';

// Lime is used by nothing else on the water: buoys are orange, ramps amber or pink, arches cyan, checkpoints mint.
const LIME = new THREE.Color(0.62, 1.9, 0.06);
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3();

let shapes;                          // built once and kept: a race restart only makes new instance buffers
function geometry() {
  if (shapes) return shapes;
  const bolt = new THREE.Shape([[0.28, 1.3], [-0.72, -0.16], [-0.1, -0.16], [-0.32, -1.3], [0.74, 0.3], [0.1, 0.3], [0.62, 1.3]].map(([x, y]) => new THREE.Vector2(x, y)));
  const core = new THREE.ExtrudeGeometry(bolt, { depth: 0.34, bevelEnabled: true, bevelSize: 0.07, bevelThickness: 0.07, bevelSegments: 1 }).translate(0, 0, -0.17);
  const ring = new THREE.TorusGeometry(1.72, 0.15, 8, 30);
  // A soft pillar of light with a hoop where it meets the water. Vertex colours fade it out, since it is additive.
  const fade = (g, f) => {
    const p = g.attributes.position, c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) c.fill(f(p.getX(i), p.getY(i), p.getZ(i)), i * 3, i * 3 + 3);
    g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g;
  };
  const beam = mergeGeometries([
    fade(new THREE.CylinderGeometry(0.5, 0.95, 13, 14, 8, true).translate(0, 6.5, 0), (x, y) => (y < 3.2 ? 0.07 : 0.3) * (1 - y / 13) ** 1.3),
    fade(new THREE.RingGeometry(1.3, 2.7, 28, 2).rotateX(-Math.PI / 2).translate(0, 0.25, 0), (x, y, z) => 0.75 * clamp(1 - Math.abs(Math.hypot(x, z) - 2) / 0.7, 0, 1)),
  ]);
  return (shapes = { core, ring, beam });
}

/** Draws every pickup of a race in three instanced meshes. */
export class PickupView {
  constructor(world, pickups) {
    this.world = world; this.list = pickups.list;
    const n = this.list.length, g = geometry();
    const mesh = (geo, o, near, order = 0) => {
      const m = new THREE.InstancedMesh(geo, near(new THREE.MeshBasicMaterial(o)), Math.max(1, n));
      m.count = n; m.frustumCulled = false; m.renderOrder = order; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      world.scene.add(m); return m;
    };
    this.core = mesh(g.core, { color: new THREE.Color(1.0, 1.55, 0.03), fog: false }, shyInstances(2, 6));
    this.ring = mesh(g.ring, { color: LIME, fog: false }, shyInstances(2, 6));
    this.beam = mesh(g.beam, { color: LIME, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }, softNear(4, 16), 5);
  }

  update(time) {
    this.list.forEach((p, i) => {
      const gone = time - p.takenAt, back = time - p.backAt;
      // Collected: swell and vanish in a blink. Returning: spring up out of the water.
      const k = p.active ? (p.takenAt < 0 ? 1 : smooth(0, 0.45, back) * (1 + 0.25 * Math.sin(clamp(back / 0.45, 0, 1) * Math.PI))) : gone < 0.14 ? 1 + gone * 7 : 0;
      const w = waveHeight(p.x, p.z, time), ph = i * 0.9, size = k * p.scale, pulse = 1 + 0.07 * Math.sin(time * 5 + ph);
      const y = (p.air || w + FLOAT * Math.max(1, p.scale * 0.8)) + 0.22 * Math.sin(time * 2.4 + ph);
      const set = (m, rx, ry, rz, s, yy) => m.setMatrixAt(i, M.compose(P.set(p.x, yy, p.z), Q.setFromEuler(E.set(rx, ry, rz)), S.setScalar(s)));
      set(this.core, 0, time * 2.6 + ph, 0, size * pulse, y);
      set(this.ring, 0.5 * Math.sin(time * 1.7 + ph), -time * 1.6 + ph, 0.35, size * 1.02, y);
      set(this.beam, 0, 0, 0, p.active ? size * (2 - pulse) : 0, w);
    });
    for (const m of [this.core, this.ring, this.beam]) m.instanceMatrix.needsUpdate = true;
  }

  dispose() { for (const m of [this.core, this.ring, this.beam]) { this.world.scene.remove(m); m.material.dispose(); m.dispose(); } }
}
