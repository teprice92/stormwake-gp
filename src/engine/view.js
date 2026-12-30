import * as THREE from 'three';
import { waveHeight } from './waves.js';
import { clamp, damp, wrapAngle } from './util.js';

/** Viewport rectangles (0..1, origin top-left) for n players. */
export function layout(n, mode = 'rows') {
  if (n <= 1) return [[0, 0, 1, 1]];
  if (n === 2) return mode === 'rows' ? [[0, 0, 1, 0.5], [0, 0.5, 1, 0.5]] : [[0, 0, 0.5, 1], [0.5, 0, 0.5, 1]];
  if (n === 3) return [[0, 0, 1, 0.5], [0, 0.5, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5]];
  return [[0, 0, 0.5, 0.5], [0.5, 0, 0.5, 0.5], [0, 0.5, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5]];
}
export const columns = (n) => Array.from({ length: n }, (_, i) => [i / n, 0, 1 / n, 1]);

const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Chase camera with speed FOV, boost kick and impact shake. */
export class ChaseCamera {
  constructor() {
    this.camera = new THREE.PerspectiveCamera(60, 1, 0.3, 4000);
    this.look = new THREE.Vector3();
    this.blast = 0; this.shake = 0; this.kick = 0; this.pull = 0; this.fall = 0; this.ready = false;
  }

  bump(p) { this.shake = Math.max(this.shake, reduced ? p * 0.15 : p); }

  update(dt, boat, time, aspect, back) {
    const cam = this.camera;
    // Follow a blend of heading and actual travel so slides read on screen.
    const spd = Math.hypot(boat.vx, boat.vz);
    let dir = boat.yaw;
    if (spd > 8 && boat.speed > 0) dir += wrapAngle(Math.atan2(boat.vx, boat.vz) - boat.yaw) * 0.5;
    if (!this.ready) { this.dir = dir; this.y = boat.y; this.swing = 0; this.fall = 0; }
    this.dir = wrapAngle(this.dir + wrapAngle(dir - this.dir) * (1 - Math.exp(-7 * dt)));
    this.y = damp(this.y, boat.y, boat.airTime > 0 ? 7 : 5, dt);
    this.kick = damp(this.kick, boat.boosting ? 1 : 0, boat.boosting ? 7 : 2.6, dt);
    this.pull = damp(this.pull, boat.draft || 0, 4, dt);
    // Over a waterfall: it hangs back above the boat, looks down past it and opens up, then snaps back after the splash.
    this.fall = damp(this.fall, boat.plunge ? clamp(0.35 - boat.vy / 32, 0, 1.4) : 0, boat.plunge ? 4 : 2.4, dt);
    this.swing = damp(this.swing, back ? Math.PI : 0, 20, dt);
    const s = clamp(spd / 55, 0, 1.3);
    // Blown up: it draws back from the fire.
    this.blast = this.ready ? damp(this.blast, boat.gone ? 1 : 0, 2.2, dt) : 0;
    const dist = this.blast * 7 + 8.6 + s * 1.3 + this.kick * 1.3 + this.fall * 2, h = this.blast * 2.6 + 3.3 + s * 0.35 + this.fall * 1.6;
    const a = this.dir + this.swing, fx = Math.sin(a), fz = Math.cos(a);
    const x = boat.x - fx * dist, z = boat.z - fz * dist;
    let y = this.y + h;
    y = Math.max(y, waveHeight(x, z, time) + 1.3);
    cam.position.set(x, y, z);
    this.shake = Math.max(0, this.shake - dt * 2.4);
    const j = this.shake * this.shake * 0.55 + (this.kick * 0.022 + this.fall * 0.03) * (reduced ? 0 : 1);
    cam.position.x += Math.sin(time * 71) * j; cam.position.y += Math.sin(time * 83 + 1) * j; cam.position.z += Math.sin(time * 67 + 2) * j;
    this.look.set(boat.x + fx * 9, this.y + 1.5 - this.fall * 5, boat.z + fz * 9);
    cam.up.set(0, 1, 0); cam.lookAt(this.look);
    // In a whirlpool the horizon tips with the water.
    this.tip = damp(this.tip || 0, !reduced && boat.whirl && !boat.whirl.free ? boat.whirl.pool.spin * 0.09 : 0, 5, dt);
    cam.rotateZ(-boat.steer * 0.035 * s + this.tip);
    const base = aspect > 2.3 ? 46 : aspect > 1.2 ? 58 : 72;
    cam.fov = base + s * 6 + this.kick * (reduced ? 6 : 17) + this.pull * (reduced ? 2 : 6) + this.fall * (reduced ? 4 : 17);
    cam.aspect = aspect; cam.updateProjectionMatrix();
    this.ready = true;
  }
}

/** Slow cinematic orbit for menus and boat select. */
export function orbit(cam, target, time, aspect, { radius = 13, height = 4, speed = 0.12, fov = 42, phase = 0, lookY = 1 }) {
  const a = phase + time * speed;
  const x = target.x + Math.sin(a) * radius, z = target.z + Math.cos(a) * radius;
  cam.position.set(x, Math.max(target.y + height, waveHeight(x, z, time) + 1.2), z);
  cam.up.set(0, 1, 0); cam.lookAt(target.x, target.y + lookY, target.z);
  cam.fov = fov; cam.aspect = aspect; cam.updateProjectionMatrix();
}
