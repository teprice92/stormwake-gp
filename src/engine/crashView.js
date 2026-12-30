// What a wreck looks like: a flash, a fireball with its smoke, pieces of the boat thrown about, and a ring of white water. And the boat
// flickering back into the race. The rules are in crash.js. Everything is made once per race and reused.
import * as THREE from 'three';
import { CRASH, Crashes } from './crash.js';
import { FIRE, SMOKE, DROP, MIST, SPARK_GOLD } from './particles.js';
import { waveHeight } from './waves.js';
import { clamp } from './util.js';

const PIECES = 15, SETS = 3, LIFE = 4.2;      // pieces per wreck, wrecks that can lie about at once, seconds until a piece has sunk
const R = Math.random, O = new THREE.Object3D(), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

export class CrashView {
  constructor(world, race, views) {
    this.world = world; this.race = race; this.views = views; this.next = 0; this.trails = [];
    const plate = new THREE.BoxGeometry(1, 0.14, 0.62), n = PIECES * SETS;
    this.mesh = new THREE.InstancedMesh(plate, new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.2 }), n);
    this.mesh.frustumCulled = false; this.mesh.castShadow = false;
    for (let i = 0; i < n; i++) { this.mesh.setMatrixAt(i, ZERO); this.mesh.setColorAt(i, new THREE.Color('#fff')); }
    this.bits = Array.from({ length: n }, () => ({ t: LIFE }));
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,214,130,.8)'); g.addColorStop(1, 'rgba(255,110,20,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    this.glow = new THREE.CanvasTexture(c);
    this.flashes = Array.from({ length: SETS }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glow, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false, opacity: 0 })); s.visible = false; s.t = 9; world.scene.add(s); return s; });
    world.scene.add(this.mesh);
  }

  /** The bang. `ev`: { power, vx, vz } of the boat a moment before. */
  blow(time, e, ev, human) {
    const { x, z } = e.wreck || e.boat, y = Math.max(e.boat.y, waveHeight(x, z, time)), P = this.world.particles, k = ev.power, set = this.next++ % SETS, dx = ev.vx * 0.22, dz = ev.vz * 0.22;
    const much = human ? 1 : 0.6;
    for (let i = 0; i < 34 * much; i++) { const a = R() * 6.28, v = 3 + R() * 11 * k; P.emit(time, x + Math.cos(a) * R() * 1.6, y + 0.6 + R() * 1.4, z + Math.sin(a) * R() * 1.6, dx + Math.cos(a) * v, 3 + R() * 10 * k, dz + Math.sin(a) * v, 0.55 + R() * 0.65, 2.6 + R() * 3.4, FIRE); }
    for (let i = 0; i < 20 * much; i++) { const a = R() * 6.28, v = 1 + R() * 5; P.emit(time, x + Math.cos(a) * R() * 2, y + 1.5 + R() * 2.5, z + Math.sin(a) * R() * 2, dx * 0.7 + Math.cos(a) * v, 5 + R() * 8, dz * 0.7 + Math.sin(a) * v, 1.6 + R() * 1.6, 3 + R() * 3.6, SMOKE); }
    for (let i = 0; i < 46 * much; i++) { const a = R() * 6.28, v = 8 + R() * 20; P.emit(time, x, y + 1, z, dx + Math.cos(a) * v, 5 + R() * 15, dz + Math.sin(a) * v, 0.6 + R() * 0.9, 0.12 + R() * 0.16, SPARK_GOLD); }
    for (let i = 0; i < 44 * much; i++) { const a = (i / (44 * much)) * 6.28, v = 9 + R() * 7; P.emit(time, x + Math.cos(a) * 1.6, y + 0.2, z + Math.sin(a) * 1.6, Math.cos(a) * v, 5 + R() * 8, Math.sin(a) * v, 0.9 + R() * 0.5, 0.1 + R() * 0.14, i % 3 ? DROP : MIST); }
    const def = e.boat.def.colors || {}, tones = [def.hull || '#e8eef4', def.accent || '#f0b63a', def.hull || '#d0402c', '#23272e'];
    for (let i = 0; i < PIECES; i++) {
      const n = set * PIECES + i, a = R() * 6.28, v = 4 + R() * 12 * k, b = this.bits[n]; this.mesh.setColorAt(n, new THREE.Color(tones[i % 4]).multiplyScalar(i % 5 ? 0.8 : 0.35));
      Object.assign(b, { t: 0, x, y: y + 0.9, z, vx: dx + Math.cos(a) * v, vy: 6 + R() * 11, vz: dz + Math.sin(a) * v, rx: R() * 6, ry: R() * 6, wx: (R() - 0.5) * 16, wy: (R() - 0.5) * 14, k: 0.45 + R() * 1.05, l: 0.6 + R() * 1.3, wet: false, hot: i < 6 && human });
    }
    this.mesh.instanceColor.needsUpdate = true;
    const f = this.flashes[set]; f.position.set(x, y + 2, z); f.t = 0; f.visible = true;
    this.trails.push({ x, y, z, t: 0, carry: 0 }); if (this.trails.length > SETS) this.trails.shift();
    this.views[this.race.entries.indexOf(e)]?.splash(time, 1, true);
  }
  /** Back on the water: a ring of mist. */
  back(time, e) { const { x, y, z } = e.boat; for (let i = 0; i < 22; i++) { const a = (i / 22) * 6.28; this.world.particles.emit(time, x + Math.cos(a) * 2, y + 0.4, z + Math.sin(a) * 2, e.boat.vx + Math.cos(a) * 6, 2 + R() * 2, e.boat.vz + Math.sin(a) * 6, 0.9, 1.1 + R(), MIST); } }

  update(time, dt) {
    const P = this.world.particles; let moved = false;
    this.bits.forEach((b, n) => {
      if (b.t >= LIFE) return; moved = true; b.t += dt;
      if (b.t >= LIFE) { this.mesh.setMatrixAt(n, ZERO); return; }
      const top = waveHeight(b.x, b.z, time);
      if (!b.wet) { b.vy -= 17 * dt; b.y += b.vy * dt; if (b.y < top && b.vy < 0) { b.wet = true; for (let i = 0; i < 4; i++) P.emit(time, b.x, top, b.z, (R() - 0.5) * 4, 3 + R() * 4, (R() - 0.5) * 4, 0.6, 0.1 + R() * 0.1, DROP); } else if (b.hot && R() < dt * 30) P.emit(time, b.x, b.y, b.z, 0, 0, 0, 0.5 + R() * 0.4, 0.8 + R() * 0.7, R() < 0.5 ? FIRE : SMOKE); }
      else { const d = Math.exp(-2.6 * dt); b.vx *= d; b.vz *= d; b.wx *= d; b.wy *= d; b.y = top + 0.05 - Math.max(0, b.t - LIFE + 1.3) * 0.9; }
      b.x += b.vx * dt; b.z += b.vz * dt; b.rx += b.wx * dt; b.ry += b.wy * dt;
      O.position.set(b.x, b.y, b.z); O.rotation.set(b.wet ? b.rx * 0.15 : b.rx, b.ry, 0); O.scale.set(b.k * b.l, b.k, b.k); O.updateMatrix(); this.mesh.setMatrixAt(n, O.matrix);
    });
    if (moved) this.mesh.instanceMatrix.needsUpdate = true; this.mesh.visible = moved;
    for (const f of this.flashes) if (f.visible) { f.t += dt; const q = clamp(f.t / 0.42, 0, 1); f.scale.setScalar(9 + 26 * Math.sqrt(q)); f.material.opacity = (1 - q) ** 2; f.visible = q < 1; }
    // A column of smoke where she went down, for as long as she is gone.
    this.trails = this.trails.filter((s) => (s.t += dt) < CRASH.gone + 0.6);
    for (const s of this.trails) for (s.carry += dt * 11; s.carry > 1; s.carry--) P.emit(time, s.x + (R() - 0.5) * 2, s.y + 0.6, s.z + (R() - 0.5) * 2, (R() - 0.5) * 2, 4 + R() * 3, (R() - 0.5) * 2, 1.5 + R(), 2 + R() * 2, s.t < 1 && R() < 0.4 ? FIRE : SMOKE);
    // The boat that is back: flickers until it is solid, then a last blink as the shield runs out.
    this.race.entries.forEach((e, i) => { const v = this.views[i]; if (v) v.blink = e.shield > 0 && (Crashes.fade(e) < 1 || e.shield < 0.6) && Math.sin(time * 38) > 0.25; });
  }

  dispose() {
    this.world.scene.remove(this.mesh, ...this.flashes); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.dispose(); this.glow.dispose(); this.flashes.forEach((f) => f.material.dispose());
  }
}
