// A sprint's checkpoints and finish: numbered light towers whose colour says what they are to the player looking, a curtain of light across
// the one to take next, and fireworks for whoever gets home. The scenery is stages.js, the rules are sprint.js.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, plainDepth, softNear } from './glsl.js';
import { SIGHT } from './stages.js';
import { SPARK, SPARK_GOLD, SPARK_GREEN, SPARK_RED } from './particles.js';

const NEXT = [2.2, 1.35, 0.2], DONE = [0.12, 1.15, 0.72], LATER = [0.2, 0.5, 0.75], MISSED = [2.4, 0.2, 0.12], HEIGHT = 11;
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color(), DEPTH = plainDepth();

export class SprintView {
  constructor(world, race) {
    this.world = world; this.race = race; this.junk = []; this.root = new THREE.Group(); this.shells = []; this.time = 0; world.scene.add(this.root);
    const { track } = race, own = (o) => { this.junk.push(o); return o; }, dim = world.theme.night || world.theme.biome === 'arctic', std = (color, o) => own(new THREE.MeshStandardMaterial({ color, roughness: 0.45, ...o }));
    const steel = std('#27333f', { metalness: 0.55 }), N = race.sprint.count;
    this.posts = []; this.gates = []; this.boards = [];
    for (let i = 0; i < N; i++) for (const side of [-1, 1]) {
      const s = track.gates[i], p = track.at(s, side * (track.bank(s, side) + 1.8)); this.posts.push({ i, side, ...p });
      if (side > 0) { const a = this.posts[i * 2], x = (a.x + p.x) / 2, z = (a.z + p.z) / 2; this.gates.push({ x, z, y: track.heightAt(s), yaw: track.at(s, 0).yaw, w: Math.hypot(a.x - p.x, a.z - p.z) }); }
    }
    const inst = (geo, mat, order = 0) => {
      const m = new THREE.InstancedMesh(own(geo), mat, this.posts.length); m.frustumCulled = false; m.renderOrder = order;
      this.posts.forEach((p, k) => { m.setMatrixAt(k, M.compose(P.set(p.x, p.y, p.z), Q.setFromAxisAngle(UP, p.yaw), S.set(p.side, 1, 1))); m.setColorAt(k, C.setRGB(1, 1, 1)); }); this.root.add(m); return m;
    };
    const join = (list) => { const g = mergeGeometries(list); list.forEach((q) => q.dispose()); return g; };
    // A leaning fin on a float, with a strip of light up the inside and a lamp on top.
    const shape = new THREE.Shape([[0.9, 0], [1.5, 0], [0.35, HEIGHT], [-0.6, HEIGHT], [-0.15, HEIGHT * 0.45]].map(([x, y]) => new THREE.Vector2(x, y)));
    const fin = new THREE.ExtrudeGeometry(shape, { depth: 0.7, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.12, bevelSegments: 1 }).translate(0, 0, -0.35).scale(-1, 1, 1);
    steel.side = THREE.DoubleSide;
    const body = inst(join([fin, new THREE.CylinderGeometry(1.7, 2.1, 1.4, 14).toNonIndexed().translate(-1, 0, 0), new THREE.CylinderGeometry(0.4, 0.5, 6, 8).toNonIndexed().translate(-1, -3, 0)]), steel); body.castShadow = body.receiveShadow = true; body.customDepthMaterial = DEPTH;
    const strip = [0, 1, 2, 3, 4, 5].map((k) => new THREE.BoxGeometry(0.22, 1.35, 0.9).translate(k < 3 ? -0.62 + k * 0.32 : 0.3 + (k - 3) * 0.12, 1.6 + k * 1.72, 0));
    this.light = inst(join([...strip, new THREE.SphereGeometry(0.5, 12, 8).translate(0.1, HEIGHT + 0.7, 0), new THREE.TorusGeometry(1.95, 0.12, 6, 20).rotateX(Math.PI / 2).translate(-1, 0.6, 0)]), own(new THREE.MeshBasicMaterial()));
    this.shaft = inst(new THREE.CylinderGeometry(0.9, 0.9, 44, 12, 1, true).translate(0, 26, 0), softNear(5, 26)(own(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.22, map: own(canvasTexture(4, 128, (c, W, H) => { const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#000'); g.addColorStop(1, '#fff'); c.fillStyle = g; c.fillRect(0, 0, W, H); })), blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }))), 5);
    // The number, on a board on either side.
    const board = own(new THREE.BoxGeometry(3.6, 2.5, 0.18));
    for (const p of this.posts) {
      let map = this.gates[p.i].map; map ||= this.gates[p.i].map = own(canvasTexture(192, 128, (c, W, H) => {
        c.fillStyle = '#081a2c'; c.fillRect(0, 0, W, H); c.strokeStyle = '#28f0c0'; c.lineWidth = 8; c.strokeRect(5, 5, W - 10, H - 10); c.textAlign = 'center'; c.fillStyle = '#28f0c0'; c.font = '700 26px "Barlow Condensed", Impact, sans-serif'; c.fillText('CHECKPOINT', W / 2, 36);
        c.fillStyle = '#fff'; c.font = 'italic 800 78px "Barlow Condensed", Impact, sans-serif'; c.fillText(`${p.i + 1}/${N}`, W / 2, 108);
      }));
      const m = new THREE.Mesh(board, this.gates[p.i].mat ||= std('#ffffff', { map, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: dim ? 0.8 : 0.35 })); m.position.set(p.x, p.y + 6.2, p.z); m.rotation.y = p.yaw + Math.PI + p.side * 0.2; m.translateX(p.side * 2.6); this.root.add(m); this.boards.push(m);
    }
    // The curtain: thin lines of light over the water, brightest at the bottom, sliding upwards.
    this.sheen = own(canvasTexture(8, 128, (c, W, H) => { c.fillStyle = '#000'; c.fillRect(0, 0, W, H); for (let k = 0; k < 4; k++) { const g = c.createLinearGradient(0, k * 32, 0, k * 32 + 32); g.addColorStop(0, '#fff'); g.addColorStop(0.25, '#333'); g.addColorStop(1, '#0a0a0a'); c.fillStyle = g; c.fillRect(0, k * 32, W, 32); } }));
    this.sheen.wrapT = THREE.RepeatWrapping;
    this.curtain = new THREE.Mesh(own(new THREE.PlaneGeometry(1, 7.5).translate(0, 3.6, 0)), softNear(6, 30)(own(new THREE.MeshBasicMaterial({ map: this.sheen, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }))));
    this.curtain.renderOrder = 5; this.root.add(this.curtain);
  }

  /** Just before drawing one player's view. */
  show(e) {
    const { next, missed } = e.leg, set = (m, k, c, f) => m.setColorAt(k, C.setRGB(c[0] * f, c[1] * f, c[2] * f)), beat = 0.85 + 0.15 * Math.sin(this.time * 6);
    this.posts.forEach((p, k) => {
      const is = p.i === next, c = is ? (missed ? MISSED : NEXT) : p.i < next ? DONE : LATER; set(this.light, k, c, is ? beat : 1); set(this.shaft, k, c, is ? 1 : 0.35);
    });
    for (const b of this.boards) b.visible = Math.hypot(b.position.x - e.boat.x, b.position.z - e.boat.z) < SIGHT;
    this.light.instanceColor.needsUpdate = this.shaft.instanceColor.needsUpdate = true;
    const g = this.gates[next]; this.curtain.visible = !!g; if (!g) return;
    this.curtain.position.set(g.x, g.y, g.z); this.curtain.rotation.y = g.yaw; this.curtain.scale.set(g.w - 3, 1, 1);
    const c = missed ? MISSED : NEXT; this.curtain.material.color.setRGB(c[0] * 0.6, c[1] * 0.6, c[2] * 0.6);
  }

  /** Somebody is home. The winner gets the big ones; for later finishers it is a single rocket. */
  celebrate(time, e) {
    const { track } = this.race, n = e.finishRank === 1 ? 9 : e.player >= 0 ? 5 : 1;
    for (let i = 0; i < n; i++) { const p = track.at(track.length + 15 + Math.random() * 70, (i % 2 ? 1 : -1) * (track.half + 8 + Math.random() * 14)); this.shells.push({ at: time + 0.15 + i * 0.32, x: p.x, y: p.y + 24 + Math.random() * 18, z: p.z, kind: [SPARK_GOLD, SPARK_RED, SPARK, SPARK_GREEN][i % 4] }); }
  }

  update(dt, time) {
    this.time = time; this.sheen.offset.y = (-time * 0.35) % 1;
    const R = Math.random, { particles } = this.world;
    this.shells = this.shells.filter((s) => {
      if (time < s.at) return true;
      for (let i = 0; i < 90; i++) { const a = R() * 6.283, u = R() * 2 - 1, r = Math.sqrt(1 - u * u), v = 32 + R() * 12; particles.emit(time, s.x, s.y, s.z, Math.cos(a) * r * v, u * v, Math.sin(a) * r * v, 1.1 + R() * 0.9, 1 + R() * 0.9, s.kind); }
      return false;
    });
  }

  dispose() { this.world.scene.remove(this.root); for (const m of [this.light, this.shaft]) m.dispose(); this.junk.forEach((o) => o.dispose()); }
}
