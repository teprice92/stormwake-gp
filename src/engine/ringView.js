import * as THREE from 'three';
import { Rings } from './rings.js';
import { smooth } from './util.js';
import { softNear } from './glsl.js';

// A hoop, a thin target in the middle that shows where the centre bonus starts, and a faint film. Everybody has their own next
// ring, so the colours are set again for every viewport.
const LOOK = { surface: [2.1, 1.35, 0.12], raised: [2.1, 0.45, 1.6], hidden: [0.25, 2, 0.75] };       // as RING_COLOR in rings.js, lit up
const IDLE = 0.3, SOON = 0.62;                      // brightness of the rest, and of the one after the next
const FLASH = 0.45, HIT = [3, 3, 2.6], MISS = [2, 0.08, 0.05];
const M = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color();

let shapes;                                         // built once and kept, like the pickups'
const geometry = () => (shapes ||= { hoop: new THREE.TorusGeometry(1.05, 0.05, 10, 56), target: new THREE.TorusGeometry(0.5, 0.012, 6, 40), film: new THREE.CircleGeometry(1, 48) });

export class RingView {
  constructor(world, rings) {
    this.world = world; this.rings = rings; this.list = rings.list;
    this.turn = this.list.map((o) => new THREE.Quaternion().setFromAxisAngle(UP, o.yaw));
    const g = geometry(), glow = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false };
    const mesh = (geo, mat, order) => {
      const m = new THREE.InstancedMesh(geo, mat, this.list.length);
      m.frustumCulled = false; m.renderOrder = order; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.list.forEach((_, i) => m.setColorAt(i, C.setRGB(0, 0, 0))); m.instanceColor.setUsage(THREE.DynamicDrawUsage);
      world.scene.add(m); return m;
    };
    this.hoop = mesh(g.hoop, new THREE.MeshBasicMaterial({ fog: false }), 0);
    this.target = mesh(g.target, new THREE.MeshBasicMaterial(glow), 5);
    this.film = mesh(g.film, softNear(5, 18)(new THREE.MeshBasicMaterial({ ...glow, opacity: 0.1 })), 5);
    this.all = [this.hoop, this.target, this.film];
  }

  /** Just before drawing one player's view. */
  show(e, time) {
    const g = e.ring, next = this.rings.next(e), after = this.rings.next(e, 1);
    this.list.forEach((o, i) => {
      const age = g.last?.ring === o ? time - g.last.at : 9, flash = age < FLASH, is = o === next;
      const beat = is ? 1 + 0.03 * Math.sin(time * 7) : 1, r = o.r * beat * (flash && g.last.hit ? 1 + 0.35 * smooth(0, FLASH, age) : 1);
      const at = (m, k) => m.setMatrixAt(i, M.compose(P.set(o.x, Rings.height(o, time), o.z), this.turn[i], S.setScalar(k)));
      at(this.hoop, r); at(this.target, is ? o.r : 0); at(this.film, is || flash ? r : 0);
      const c = flash ? (g.last.hit ? HIT : MISS) : LOOK[o.kind], k = flash ? 1 - 0.6 * (age / FLASH) : is ? 1 : o === after ? SOON : IDLE;
      C.setRGB(c[0] * k, c[1] * k, c[2] * k); for (const m of this.all) m.setColorAt(i, C);
    });
    for (const m of this.all) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
  }

  dispose() { for (const m of this.all) { this.world.scene.remove(m); m.material.dispose(); m.dispose(); } }
}
