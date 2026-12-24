import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { waveHeight } from './waves.js';
import { EYE_FLOAT, SINK } from './drama.js';
import { clamp, smooth } from './util.js';
import { shyInstances, softNear } from './glsl.js';

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3();
const GREEN = [0.12, 2, 0.45], GOLD = new THREE.Color(1.75, 0.92, 0.04), GHOST = new THREE.Color(0.2, 0.27, 0.36);
const WALL = { tropical: ['#8a5a30', '#b27a42'], storm: ['#4f4438', '#6d5d4b'], arctic: ['#a9d8ec', '#e4f6ff'], neon: ['#1d1440', '#2a1d5c'] };

let eyeGeo;
/** The storm eye: a hurricane seen from above, three arms round an open centre. Thick enough to read edge-on as it spins. */
function eye() {
  if (eyeGeo) return eyeGeo;
  const arm = (a0) => {
    const outer = [], inner = [];
    for (let i = 0; i <= 14; i++) {
      const f = i / 14, r = 0.62 + 0.78 * f, a = a0 + f * 1.75, w = 0.3 * (1 - f) ** 0.8 + 0.02;
      outer.push(new THREE.Vector2(Math.cos(a) * (r + w), Math.sin(a) * (r + w))); inner.unshift(new THREE.Vector2(Math.cos(a) * (r - w), Math.sin(a) * (r - w)));
    }
    return new THREE.ExtrudeGeometry(new THREE.Shape([...outer, ...inner]), { depth: 0.34, bevelEnabled: false }).translate(0, 0, -0.17);
  };
  const g = mergeGeometries([0, 1, 2].map((i) => arm((i * Math.PI * 2) / 3)).concat(new THREE.TorusGeometry(0.62, 0.17, 8, 26).toNonIndexed()));
  g.deleteAttribute('uv'); g.computeVertexNormals();
  // Unlit, so shade it here: bright faces, darker rims.
  const n = g.attributes.normal, c = new Float32Array(n.count * 3);
  for (let i = 0; i < n.count; i++) c.fill(0.5 + 0.5 * Math.abs(n.getZ(i)) + 0.12 * n.getY(i), i * 3, i * 3 + 3);
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return (eyeGeo = g);
}

/** Draws a race's barriers, activators, collectables and hazards. */
export class DramaView {
  constructor(world, drama) {
    this.world = world; this.drama = drama; this.root = new THREE.Group(); this.junk = [];
    world.scene.add(this.root);
    this.gates = drama.barriers.map((g) => this._gate(g));
    this.keys = drama.keys.map((k) => this._key(k));
    this.mines = drama.hazards.map((o) => this._mine(o));
    if (drama.eyes.length) {
      const m = shyInstances(1.5, 4)(this._keep(new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })));
      this.eyes = new THREE.InstancedMesh(eye(), m, drama.eyes.length); this.eyes.frustumCulled = false; this.eyes.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      drama.eyes.forEach((o, i) => this.eyes.setColorAt(i, o.had ? GHOST : GOLD)); this.root.add(this.eyes);
    }
  }
  _keep(o) { this.junk.push(o); return o; }

  _gate(g) {
    const box = new THREE.Group(), { night, biome } = this.world.theme, [dark, light] = WALL[biome] || WALL.tropical, ice = biome === 'arctic';
    box.position.set(g.x, 0, g.z); box.rotation.y = Math.atan2(g.fx, g.fz); this.root.add(box);
    const mats = [dark, light].map((c) => this._keep(new THREE.MeshStandardMaterial({ color: c, roughness: ice ? 0.18 : 0.85, flatShading: true, emissive: ice ? '#3a86a8' : '#000000', emissiveIntensity: 0.25 })));
    const sign = this._keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(night ? '#ff2fa8' : '#ff8a1a').multiplyScalar(night ? 1.5 : 1.15) }));
    const n = Math.max(4, Math.round((g.w * 2) / 1.75)), step = (g.w * 2) / n, boards = [];
    const add = (geo, mat, x, y, z, rz = 0) => {
      const m = new THREE.Mesh(this._keep(geo), mat); m.position.set(x, y, z); m.rotation.z = rz; m.castShadow = m.receiveShadow = mat !== sign; box.add(m);
      boards.push({ m, home: m.position.clone(), rz, v: new THREE.Vector3(), w: new THREE.Vector3() });
    };
    for (let i = 0; i < n; i++) {
      const tall = g.h + 2.4 + Math.sin(i * 2.7) * 0.5, geo = ice ? new THREE.ConeGeometry(step * 0.62, tall + 1.2, 5) : new THREE.BoxGeometry(step * 0.9, tall, 0.34);
      add(geo, mats[i % 2], -g.w + (i + 0.5) * step, g.h - tall / 2 + (i % 3) * 0.18, 0, Math.sin(i * 5.1) * 0.05);
    }
    for (const y of [1.1, g.h - 1.2]) add(new THREE.BoxGeometry(g.w * 2, 0.42, 0.5), mats[0], 0, y, -0.12);
    // Broken arrows: this one gives way.
    const bar = Math.min(g.w * 0.42, 3.4);
    for (const k of [-1, 1]) { add(new THREE.BoxGeometry(bar, 0.5, 0.12), sign, k * bar * 0.36, g.h * 0.52, -0.46, k * 0.75); add(new THREE.BoxGeometry(bar, 0.5, 0.12), sign, k * bar * 0.36, g.h * 0.52 + 1.2, -0.46, k * 0.75); }
    // Two lamps on the rock: orange while shut, green while open.
    const lamp = this._keep(new THREE.MeshBasicMaterial()), bulb = this._keep(new THREE.SphereGeometry(0.5, 12, 8)), post = this._keep(new THREE.CylinderGeometry(0.22, 0.3, g.h + 5, 8));
    const posts = new THREE.Group(); posts.position.copy(box.position); posts.rotation.copy(box.rotation); this.root.add(posts);
    for (const k of [-1, 1]) {
      const a = new THREE.Mesh(post, mats[0]), l = new THREE.Mesh(bulb, lamp); a.position.set(k * (g.w - 0.6), g.y + g.h / 2 - 0.6, 0); l.position.set(k * (g.w - 0.6), g.y + g.h + 2.2, 0); a.castShadow = true; posts.add(a, l);
    }
    return { g, box, boards, lamp, state: 'shut', at: -100 };
  }

  _key(k) {
    const tint = new THREE.Color(...GREEN), mat = (o) => this._keep(new THREE.MeshBasicMaterial({ fog: false, ...o })), g = new THREE.Group(); this.root.add(g);
    // Two stacked chevrons, "open this", in a square frame. Nothing else on the water is square or green.
    const v = new THREE.Shape([[-1.1, -0.5], [0, 0.45], [1.1, -0.5], [1.1, 0.1], [0, 1.05], [-1.1, 0.1]].map(([x, y]) => new THREE.Vector2(x, y)));
    const chev = this._keep(new THREE.ExtrudeGeometry(v, { depth: 0.4, bevelEnabled: false }).translate(0, 0, -0.2)), white = mat({ color: new THREE.Color(1.3, 1.6, 1.35) }), green = mat({ color: tint });
    const core = new THREE.Group(); for (const [y, m] of [[-0.85, green], [0.1, white]]) { const c = new THREE.Mesh(chev, m); c.position.y = y; core.add(c); }
    const ring = new THREE.Mesh(this._keep(new THREE.TorusGeometry(2.3, 0.2, 6, 4)), green); ring.rotation.z = Math.PI / 4;
    const bg = this._keep(new THREE.CylinderGeometry(0.7, 1.3, 20, 14, 10, true).translate(0, 10, 0)), p = bg.attributes.position, c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) c.fill(0.3 * (1 - p.getY(i) / 20) ** 1.3, i * 3, i * 3 + 3);
    bg.setAttribute('color', new THREE.BufferAttribute(c, 3));
    const beam = new THREE.Mesh(bg, softNear(4, 16)(mat({ color: tint, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }))); beam.renderOrder = 5;
    const spin = new THREE.Group(); spin.add(core, ring); g.add(spin, beam); g.position.set(k.x, 0, k.z);
    return { k, g, spin };
  }

  _mine(o) {
    const g = new THREE.Group(), bits = [new THREE.SphereGeometry(1, 18, 14).toNonIndexed()], v = new THREE.Vector3();
    for (const d of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, -1], [0.7, 0.7, 0], [-0.7, 0.7, 0], [0, 0.7, 0.7], [0, 0.7, -0.7]]) {
      Q.setFromUnitVectors(P.set(0, 1, 0), v.set(...d).normalize()); bits.push(new THREE.CylinderGeometry(0.09, 0.14, 0.5, 6).translate(0, 1.15, 0).applyQuaternion(Q).toNonIndexed());
    }
    const ball = new THREE.Mesh(this._keep(mergeGeometries(bits)), this._keep(new THREE.MeshStandardMaterial({ color: '#2a2f38', roughness: 0.45, metalness: 0.6 })));
    const lamp = this._keep(new THREE.MeshBasicMaterial()), band = new THREE.Mesh(this._keep(new THREE.TorusGeometry(1.01, 0.09, 8, 28).rotateX(Math.PI / 2)), lamp);
    ball.castShadow = true; g.add(ball, band); g.scale.setScalar(o.r); this.root.add(g);
    return { o, g, lamp };
  }

  update(time, dt) {
    for (const v of this.gates) this._moveGate(v, time, dt);
    for (const { k, g, spin } of this.keys) {
      const gone = time - k.takenAt, size = (k.active ? (k.takenAt < 0 ? 1 : smooth(0, 0.5, time - (k.at || 0))) : gone < 0.15 ? 1 + gone * 7 : 0) * k.scale;
      g.visible = size > 0; g.scale.setScalar(size || 1); g.position.y = waveHeight(k.x, k.z, time);
      spin.position.y = 2.6 + 0.25 * Math.sin(time * 2.3); spin.rotation.y = time * 1.9;
    }
    for (const { o, g, lamp } of this.mines) {
      g.position.set(o.x, waveHeight(o.x, o.z, time) + o.r * 0.35, o.z); g.rotation.set(0.2 * Math.sin(time * 1.7), time * 0.5, 0.2 * Math.cos(time * 1.3));
      const on = Math.sin(time * 9) > 0; lamp.color.setRGB(on ? 2.4 : 0.35, on ? 0.12 : 0.02, 0.03);
    }
    if (!this.eyes) return;
    this.drama.eyes.forEach((o, i) => {
      const gone = time - o.takenAt, size = o.got ? Math.max(0, 1 - gone / 0.4) : 1.15;
      const y = waveHeight(o.x, o.z, time) + (o.height || EYE_FLOAT) + 0.2 * Math.sin(time * 2 + i) + (o.got ? gone * 7 : 0);
      this.eyes.setMatrixAt(i, M.compose(P.set(o.x, y, o.z), Q.setFromEuler(E.set(0, time * 2.2 + i, 0)).multiply(new THREE.Quaternion().setFromAxisAngle(S.set(0, 0, 1), -time * 1.5)), S.setScalar(size * (o.had ? 0.85 : 1))));
    });
    this.eyes.instanceMatrix.needsUpdate = true;
  }

  _moveGate(v, time, dt) {
    const { g, box, boards, lamp } = v, since = time - g.at;
    if (v.state !== g.state || v.at !== g.at) {
      v.state = g.state; v.at = g.at;
      if (g.state === 'broken') for (const b of boards) {
        const push = g.dir * (g.power || 30) * (0.35 + 0.5 * Math.random());
        b.v.set((Math.random() - 0.5) * 16 + b.home.x * 0.9, 3 + Math.random() * 12, push); b.w.set((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 9, (Math.random() - 0.5) * 14);
      } else for (const b of boards) { b.m.position.copy(b.home); b.m.rotation.set(0, 0, b.rz); }
    }
    const down = g.h + 3.5;
    // Shut again: it rises out of the water. Open: it drops into it.
    box.position.y = g.y - (g.state === 'open' ? down * smooth(0, SINK, since) : g.state === 'shut' && g.at > 0 ? down * (1 - smooth(0, 1.2, since)) : 0);
    box.visible = g.state === 'broken' ? since < 2.4 : g.state === 'shut' || since < SINK + 0.1;
    if (g.state === 'broken' && box.visible) for (const b of boards) {
      b.v.y -= 20 * dt; b.m.position.addScaledVector(b.v, dt); b.m.rotation.x += b.w.x * dt; b.m.rotation.y += b.w.y * dt; b.m.rotation.z += b.w.z * dt;
      if (b.m.position.y < -0.2) { b.v.multiplyScalar(1 - clamp(4 * dt, 0, 1)); b.w.multiplyScalar(1 - clamp(4 * dt, 0, 1)); }
    }
    const pulse = 0.8 + 0.5 * Math.sin(time * 5);
    if (g.state === 'shut') lamp.color.setRGB(2.2 * pulse, 0.75 * pulse, 0.08); else lamp.color.setRGB(...GREEN);
  }

  dispose() {
    this.world.scene.remove(this.root);
    for (const o of this.junk) o.dispose();
    this.eyes?.dispose();
  }
}
