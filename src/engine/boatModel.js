import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Boats face +Z, y = 0 is the waterline, about 6 m long. Everything is lofted
// or built from primitives, then merged into one mesh per material.

/** Skin between cross-sections. Each section is a ring of [x, y] at z. */
function loft(sections) {
  const n = sections[0].ring.length, pos = [];
  const v = (s, i) => [s.ring[i % n][0], s.ring[i % n][1], s.z];
  const tri = (a, b, c) => pos.push(...a, ...b, ...c);
  for (let k = 0; k < sections.length - 1; k++) {
    const A = sections[k], B = sections[k + 1];
    for (let i = 0; i < n; i++) {
      const a = v(A, i), b = v(A, i + 1), c = v(B, i), d = v(B, i + 1);
      tri(a, b, c); tri(b, d, c);
    }
  }
  for (const [s, flip] of [[sections[0], true], [sections[sections.length - 1], false]]) {
    for (let i = 1; i < n - 1; i++) flip ? tri(v(s, 0), v(s, i + 1), v(s, i)) : tri(v(s, 0), v(s, i), v(s, i + 1));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}
// Hull section: keel, chines, gunwales; counter-clockwise seen from +Z.
const sec = (z, keel, chineX, chineY, deckX, deckY, cx = 0) => ({ z,
  ring: [[cx, keel], [cx + chineX, chineY], [cx + deckX, deckY], [cx - deckX, deckY], [cx - chineX, chineY]] });
const box = (w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) => {
  const g = new THREE.BoxGeometry(w, h, d).toNonIndexed(); g.deleteAttribute('uv');
  g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z)); return g;
};
const prim = (g, x, y, z, rx = 0, sx = 1, sy = 1, sz = 1) => {
  g = g.toNonIndexed(); g.deleteAttribute('uv');
  g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, 0)), new THREE.Vector3(sx, sy, sz)));
  return g;
};
const mirror = (f) => [f(1), f(-1)];

function parts(type) {
  const P = { hull: [], accent: [], dark: [], glass: [], jets: [] };
  const seat = (y, z) => {
    P.dark.push(box(0.8, 0.5, 0.18, 0, y + 0.2, z - 0.55, -0.2));
    P.accent.push(prim(new THREE.SphereGeometry(0.27, 12, 8), 0, y + 0.55, z - 0.1));
    P.dark.push(box(0.4, 0.14, 0.2, 0, y + 0.56, z + 0.1), box(0.62, 0.5, 0.4, 0, y + 0.1, z - 0.15));
  };
  if (type === 'catamaran') {
    for (const s of [1, -1]) {
      P.hull.push(loft([sec(-2.9, -0.35, 0.38, -0.05, 0.42, 0.5, s * 1.0), sec(0.4, -0.42, 0.4, -0.02, 0.44, 0.56, s * 1.0),
        sec(2.2, -0.15, 0.28, 0.12, 0.32, 0.58, s * 0.98), sec(3.35, 0.38, 0.03, 0.42, 0.06, 0.56, s * 0.9)]));
      P.accent.push(box(0.06, 0.16, 4.4, s * 1.45, 0.34, -0.6), box(0.3, 0.05, 2.4, s * 1.0, 0.6, 1.1, 0.02));
      P.dark.push(box(0.5, 0.55, 0.5, s * 1.0, 0.35, -3.0));
      P.accent.push(box(0.1, 0.95, 0.7, s * 1.15, 0.95, -2.5, -0.25));
      P.jets.push([s * 1.0, 0.25, -3.3]);
    }
    P.hull.push(loft([sec(-2.7, 0.3, 0.9, 0.35, 1.1, 0.72), sec(0.6, 0.3, 0.9, 0.35, 1.0, 0.78), sec(2.3, 0.42, 0.7, 0.45, 0.72, 0.6)]));
    P.hull.push(loft([sec(-1.9, 0.6, 0.6, 0.65, 0.42, 1.15), sec(-0.4, 0.6, 0.62, 0.65, 0.4, 1.0), sec(1.6, 0.6, 0.4, 0.62, 0.2, 0.68)]));
    P.glass.push(loft([sec(-0.1, 0.8, 0.5, 0.82, 0.36, 1.32), sec(1.0, 0.7, 0.42, 0.72, 0.26, 0.86)]));
    P.accent.push(box(2.5, 0.08, 0.62, 0, 1.45, -2.65, -0.12));
    seat(0.95, -0.6);
  } else if (type === 'hydro') {
    P.hull.push(loft([sec(-3.1, 0.0, 0.42, 0.08, 0.5, 0.48), sec(-0.6, -0.02, 0.6, 0.08, 0.72, 0.62), sec(1.4, 0.08, 0.5, 0.16, 0.55, 0.6), sec(3.6, 0.3, 0.06, 0.32, 0.1, 0.42)]));
    for (const s of [1, -1]) {
      P.hull.push(loft([sec(-0.7, -0.28, 0.36, -0.02, 0.4, 0.42, s * 1.35), sec(1.2, -0.3, 0.38, -0.02, 0.4, 0.48, s * 1.35), sec(2.7, 0.18, 0.08, 0.24, 0.1, 0.38, s * 1.2)]));
      P.hull.push(box(0.95, 0.12, 1.9, s * 0.85, 0.42, 0.4));
      P.accent.push(box(0.42, 0.05, 1.5, s * 1.35, 0.5, 0.6, 0.02), box(0.09, 1.15, 0.8, s * 0.95, 1.0, -2.75, -0.2));
      P.dark.push(prim(new THREE.CylinderGeometry(0.2, 0.26, 1.9, 10), s * 0.42, 0.85, -1.9, Math.PI / 2));
      P.jets.push([s * 0.42, 0.85, -2.95]);
    }
    P.accent.push(box(2.7, 0.07, 0.85, 0, 1.6, -2.85, -0.14));
    P.accent.push(box(0.22, 0.05, 2.6, 0, 0.56, 2.0, 0.075));
    P.glass.push(prim(new THREE.SphereGeometry(0.5, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), 0, 0.6, 0.15, 0, 0.95, 1.1, 1.9));
    seat(0.62, -0.75);
  } else { // mono
    P.hull.push(loft([sec(-2.9, -0.42, 0.95, 0.02, 1.12, 0.62), sec(-0.4, -0.45, 0.98, 0.05, 1.18, 0.7), sec(1.6, -0.2, 0.62, 0.26, 0.86, 0.8), sec(2.8, 0.2, 0.2, 0.5, 0.36, 0.86), sec(3.5, 0.62, 0.02, 0.72, 0.05, 0.88)]));
    P.hull.push(loft([sec(-1.5, 0.6, 0.72, 0.68, 0.6, 1.1), sec(-0.2, 0.6, 0.72, 0.68, 0.52, 1.08), sec(2.2, 0.7, 0.3, 0.76, 0.1, 0.86)]));
    P.glass.push(loft([sec(-0.1, 0.9, 0.56, 0.95, 0.46, 1.42), sec(0.75, 0.8, 0.46, 0.9, 0.3, 1.0)]));
    for (const s of [1, -1]) {
      P.accent.push(box(0.05, 0.2, 4.0, s * 1.16, 0.5, -0.85, 0, 0.0), box(0.2, 0.05, 2.4, s * 0.3, 0.93, 1.35, 0.085));
      P.dark.push(box(0.46, 0.75, 0.55, s * 0.45, 0.5, -3.05), box(0.12, 0.7, 0.2, s * 0.45, -0.1, -3.1));
      P.accent.push(box(0.48, 0.12, 0.57, s * 0.45, 0.9, -3.05), box(0.08, 0.7, 0.5, s * 1.0, 1.05, -2.45, -0.3));
      P.jets.push([s * 0.45, 0.2, -3.4]);
    }
    P.accent.push(box(2.2, 0.08, 0.55, 0, 1.42, -2.6, -0.1));
    P.dark.push(box(1.1, 0.35, 0.9, 0, 0.8, -1.95));
    seat(0.95, -0.7);
  }
  return P;
}

const cache = new Map();
function geometry(type) {
  if (!cache.has(type)) {
    const p = parts(type), out = { jets: p.jets };
    for (const k of ['hull', 'accent', 'dark', 'glass']) out[k] = p[k].length ? mergeGeometries(p[k]) : null;
    cache.set(type, out);
  }
  return cache.get(type);
}

let flameGeo;
export function createBoatModel(def) {
  const g = geometry(def.hull), group = new THREE.Group();
  group.rotation.order = 'YXZ';
  const std = (o) => new THREE.MeshStandardMaterial({ flatShading: true, ...o });
  const mats = {
    hull: new THREE.MeshPhysicalMaterial({ color: def.colors.hull, metalness: 0.15, roughness: 0.32, clearcoat: 0.8, clearcoatRoughness: 0.15, flatShading: true }),
    accent: std({ color: def.colors.accent, metalness: 0.2, roughness: 0.4 }),
    dark: std({ color: '#14181f', metalness: 0.6, roughness: 0.45 }),
    glass: std({ color: '#0c1c2b', metalness: 0.9, roughness: 0.08, transparent: true, opacity: 0.72 }),
  };
  for (const k in mats) if (g[k]) group.add(new THREE.Mesh(g[k], mats[k]));
  flameGeo ||= new THREE.ConeGeometry(0.24, 1, 10, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -0.5);
  const outer = new THREE.MeshBasicMaterial({ color: new THREE.Color('#2f9dff').multiplyScalar(1.6), transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const inner = new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff1c9').multiplyScalar(1.8), transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
  const flames = g.jets.map(([x, y, z]) => {
    const f = new THREE.Group(); f.position.set(x, y, z);
    const a = new THREE.Mesh(flameGeo, outer), b = new THREE.Mesh(flameGeo, inner);
    b.scale.set(0.5, 0.5, 0.6); f.add(a, b); f.visible = false; group.add(f); return f;
  });
  let burn = 0;
  return {
    group, jets: g.jets,
    update(dt, boosting, time) {
      burn += ((boosting ? 1 : 0) - burn) * Math.min(1, dt * 10);
      flames.forEach((f, i) => {
        f.visible = burn > 0.03;
        f.scale.set(0.6 + burn * 0.7, 0.6 + burn * 0.7, burn * (3.6 + 0.8 * Math.sin(time * 61 + i * 2) + 0.5 * Math.sin(time * 97)));
      });
    },
    dispose() { for (const k in mats) mats[k].dispose(); outer.dispose(); inner.dispose(); },
  };
}
