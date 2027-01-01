import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { rng } from '../src/engine/util.js';

// The page finds three.js through its import map. Here the same two names are pointed at the same files.
const vendor = new URL('../vendor/', import.meta.url).href;
registerHooks({ resolve: (name, context, next) => (name === 'three' ? { url: `${vendor}three.module.js`, shortCircuit: true } : name.startsWith('three/addons/') ? { url: `${vendor}addons/${name.slice(13)}`, shortCircuit: true } : next(name, context)) });
const THREE = await import('three'), { createWater } = await import('../src/engine/water.js'), { inSquares } = await import('../src/engine/land.js'), { PickupView } = await import('../src/engine/pickupView.js');

const look = (x, y, z, yaw, pitch, aspect, fov) => { const c = new THREE.PerspectiveCamera(fov, aspect, 0.3, 4000); c.position.set(x, y, z); c.rotation.set(pitch, yaw, 0, 'YXZ'); c.updateProjectionMatrix(); c.updateMatrixWorld(); return c; };
const frustum = (c) => new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse));

test('water: the whole grid is there, and what a camera can see of it is always drawn', () => {
  const water = createWater({}), r = rng(7), P = new THREE.Vector3(), bands = water.children, index = bands[0].geometry.index.array, pos = bands[0].geometry.attributes.position.array;
  assert.equal(index.length / 3, 165888); assert.equal(bands.reduce((n, m) => n + m.geometry.drawRange.count, 0), index.length, 'all of it until somebody clips it');
  assert.equal(new Set(Array.from({ length: index.length / 6 }, (_, q) => index[q * 6])).size, 288 * 288, 'every cell once');
  let drawn = 0; const N = 60;
  for (let k = 0; k < N; k++) {
    const x = r() * 900 - 450, z = r() * 900 - 450, yaw = r() * 6.28, cam = look(x, 2 + r() * 60, z, yaw, r() * 1.1 - 0.9, 0.5 + r() * 3, 40 + r() * 55), cx = x - Math.sin(yaw) * 32, cz = z - Math.cos(yaw) * 32, seen = frustum(cam);
    water.clip(cam, cx, cz, -25, 90);
    const on = new Uint8Array(index.length / 6);
    for (const m of bands) if (m.visible) { const { start, count } = m.geometry.drawRange; on.fill(1, start / 6, (start + count) / 6); }
    drawn += on.reduce((a, b) => a + b, 0) / on.length;
    for (let c = 0; c < on.length; c += 3) if (!on[c]) for (let j = 0; j < 6; j++) for (const h of [-25, 0, 40, 90]) { const v = index[c * 6 + j] * 3; assert.ok(!seen.containsPoint(P.set(pos[v] + cx, h, pos[v + 2] + cz)), `camera ${k}, cell ${c}`); }
  }
  assert.ok(drawn / N < 0.6, `${drawn / N} of the grid on average`);
});

test('land in squares: every triangle once, with everything that belongs to its corners', () => {
  const r = rng(3), n = 500, p = Float32Array.from({ length: n * 9 }, () => r() * 3000 - 1500), c = Float32Array.from({ length: n * 9 }, r), g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  const key = (a, b, i) => [...a.slice(i, i + 9), ...b.slice(i, i + 9)].join(), all = new Set(Array.from({ length: n }, (_, i) => key(p, c, i * 9))), parts = inSquares(g, 600); let k = 0;
  for (const q of parts) { assert.ok(q.boundingSphere.radius > 0); for (let i = 0; i < q.attributes.position.array.length; i += 9, k++) assert.ok(all.delete(key(q.attributes.position.array, q.attributes.color.array, i))); }
  assert.equal(k, n); assert.ok(parts.length > 10);
});

test('pickups: those in view are drawn for every camera in turn, and none is lost on the way', () => {
  const r = rng(11), list = Array.from({ length: 60 }, (_, i) => ({ x: r() * 800 - 400, y: 0, z: r() * 800 - 400, tier: i % 4 ? 'blue' : 'red', scale: 1 + r(), air: 0, hover: i % 7 ? 0 : 4, active: true, takenAt: -100, backAt: 0 }));
  const view = new PickupView({ scene: new THREE.Scene(), near: () => true }, { list }); view.update(3);
  for (let k = 0; k < 20; k++) {
    const cam = look(r() * 200, 5, r() * 200, r() * 6.28, -0.1, 1.8, 70), seen = frustum(cam); view.clip(cam); let some = 0;
    for (const s of view.sets) for (const m of s.all) {
      const at = new Set(Array.from({ length: m.count }, (_, i) => `${m.instanceMatrix.array[i * 16 + 12]},${m.instanceMatrix.array[i * 16 + 14]}`)); some += m.count;
      for (const p of s.list) if (seen.containsPoint(new THREE.Vector3(p.x, 3, p.z))) assert.ok(at.has(`${Math.fround(p.x)},${Math.fround(p.z)}`), `camera ${k}`);
    }
    assert.ok(some < list.length * 3);
  }
});
