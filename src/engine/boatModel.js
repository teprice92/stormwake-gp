import * as THREE from 'three';
import { canvasTexture } from './glsl.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Boats face +Z, y = 0 is the waterline, about 6 m long. Everything is lofted
// or built from primitives, then merged into one mesh per material.

const SUB = 5;
/** Skin between cross-sections (rings of [x, y] at z). Curves are smoothed along the
 *  length while ring corners stay hard, so hulls get clean highlights and crisp chines. */
function loft(sections) {
  const n = sections[0].ring.length, last = sections.length - 1;
  const slope = (f, k) => { const a = sections[Math.max(0, k - 1)], b = sections[Math.min(last, k + 1)]; return (f(b) - f(a)) / (b.z - a.z); };
  const rows = [];
  for (let k = 0; k <= last; k++) for (let q = 0; q < (k < last ? SUB : 1); q++) {
    const A = sections[k], B = sections[Math.min(last, k + 1)], t = q / SUB, d = B.z - A.z;
    const h = (f) => (t ? f(A) * (1 + 2 * t) * (1 - t) ** 2 + f(B) * t * t * (3 - 2 * t) + d * (slope(f, k) * t * (1 - t) ** 2 - slope(f, k + 1) * t * t * (1 - t)) : f(A));
    rows.push(A.ring.map((_, i) => [h((s) => s.ring[i][0]), h((s) => s.ring[i][1]), A.z + d * t]));
  }
  const pos = [], nor = [], m = rows.length - 1;
  const normal = (r, i, at) => {               // of strip i, at ring point `at`
    const a = rows[r][i], b = rows[r][(i + 1) % n], c = rows[Math.max(0, r - 1)][at], e = rows[Math.min(m, r + 1)][at];
    const ux = b[0] - a[0], uy = b[1] - a[1], vx = e[0] - c[0], vy = e[1] - c[1], vz = e[2] - c[2];
    const x = uy * vz, y = -ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1;
    return [x / l, y / l, z / l];
  };
  for (let r = 0; r < m; r++) for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    for (const [q, at] of [[r, i], [r, j], [r + 1, i], [r, j], [r + 1, j], [r + 1, i]]) { pos.push(...rows[q][at]); nor.push(...normal(q, i, at)); }
  }
  for (const [row, z] of [[rows[0], -1], [rows[m], 1]]) for (let i = 1; i < n - 1; i++) {
    const [b, c] = z < 0 ? [i + 1, i] : [i, i + 1];
    pos.push(...row[0], ...row[b], ...row[c]); nor.push(0, 0, z, 0, 0, z, 0, 0, z);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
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
  const P = { hull: [], accent: [], dark: [], glass: [], metal: [], tail: [], jets: [] };
  const tube = (r, len, x, y, z, rx = Math.PI / 2) => prim(new THREE.CylinderGeometry(r, r, len, 10), x, y, z, rx);
  const seat = (y, z) => {
    P.dark.push(box(0.8, 0.5, 0.18, 0, y + 0.2, z - 0.55, -0.2));
    P.accent.push(prim(new THREE.SphereGeometry(0.27, 12, 8), 0, y + 0.55, z - 0.1));
    P.dark.push(box(0.4, 0.14, 0.2, 0, y + 0.56, z + 0.1), box(0.62, 0.5, 0.4, 0, y + 0.1, z - 0.15),
      box(0.13, 0.13, 0.55, 0.27, y + 0.2, z + 0.2, 0.25, -0.2), box(0.13, 0.13, 0.55, -0.27, y + 0.2, z + 0.2, 0.25, 0.2));   // arms
    P.metal.push(prim(new THREE.TorusGeometry(0.2, 0.03, 6, 16), 0, y + 0.18, z + 0.5, -0.4));                          // wheel
  };
  if (type === 'catamaran') {
    for (const s of [1, -1]) {
      P.hull.push(loft([sec(-2.9, -0.35, 0.38, -0.05, 0.42, 0.5, s * 1.0), sec(0.4, -0.42, 0.4, -0.02, 0.44, 0.56, s * 1.0),
        sec(2.2, -0.15, 0.28, 0.12, 0.32, 0.58, s * 0.98), sec(3.35, 0.38, 0.03, 0.42, 0.06, 0.56, s * 0.9)]));
      P.accent.push(box(0.06, 0.16, 4.4, s * 1.45, 0.34, -0.6), box(0.3, 0.05, 2.4, s * 1.0, 0.6, 1.1, 0.02));
      P.dark.push(box(0.5, 0.55, 0.5, s * 1.0, 0.35, -3.0));
      P.accent.push(box(0.1, 0.95, 0.7, s * 1.15, 0.95, -2.5, -0.25));
      P.metal.push(tube(0.17, 0.3, s * 1.0, 0.25, -3.3), tube(0.045, 2.6, s * 1.4, 0.62, 0.4), box(0.1, 0.5, 0.1, s * 1.0, -0.1, -3.2));
      P.dark.push(box(0.34, 0.22, 0.7, s * 0.72, 0.86, -1.9, 0.1), box(0.52, 0.05, 0.9, s * 1.0, 0.585, -2.2));   // scoops, engine hatches
      P.tail.push(box(0.36, 0.07, 0.04, s * 1.0, 0.56, -3.27));
      P.jets.push([s * 1.0, 0.25, -3.3]);
    }
    P.hull.push(loft([sec(-2.7, 0.3, 0.9, 0.35, 1.1, 0.72), sec(0.6, 0.3, 0.9, 0.35, 1.0, 0.78), sec(2.3, 0.42, 0.7, 0.45, 0.72, 0.6)]));
    P.hull.push(loft([sec(-1.9, 0.6, 0.6, 0.65, 0.42, 1.15), sec(-0.4, 0.6, 0.62, 0.65, 0.4, 1.0), sec(1.6, 0.6, 0.4, 0.62, 0.2, 0.68)]));
    P.glass.push(loft([sec(-0.1, 0.8, 0.5, 0.82, 0.36, 1.32), sec(1.0, 0.7, 0.42, 0.72, 0.26, 0.86)]));
    P.accent.push(box(2.5, 0.08, 0.62, 0, 1.45, -2.65, -0.12));
    P.plate = [2.5, 1.56, -2.98];
    seat(0.95, -0.6);
  } else if (type === 'hydro') {
    P.hull.push(loft([sec(-3.1, 0.0, 0.42, 0.08, 0.5, 0.48), sec(-0.6, -0.02, 0.6, 0.08, 0.72, 0.62), sec(1.4, 0.08, 0.5, 0.16, 0.55, 0.6), sec(3.6, 0.3, 0.06, 0.32, 0.1, 0.42)]));
    for (const s of [1, -1]) {
      P.hull.push(loft([sec(-0.7, -0.28, 0.36, -0.02, 0.4, 0.42, s * 1.35), sec(1.2, -0.3, 0.38, -0.02, 0.4, 0.48, s * 1.35), sec(2.7, 0.18, 0.08, 0.24, 0.1, 0.38, s * 1.2)]));
      P.hull.push(box(0.95, 0.12, 1.9, s * 0.85, 0.42, 0.4));
      P.accent.push(box(0.42, 0.05, 1.5, s * 1.35, 0.5, 0.6, 0.02), box(0.09, 1.15, 0.8, s * 0.95, 1.0, -2.75, -0.2));
      P.dark.push(prim(new THREE.CylinderGeometry(0.2, 0.26, 1.9, 10), s * 0.42, 0.85, -1.9, Math.PI / 2));
      P.metal.push(tube(0.28, 0.12, s * 0.42, 0.85, -2.86), tube(0.27, 0.1, s * 0.42, 0.85, -1.05), tube(0.04, 1.6, s * 1.35, 0.55, 0.6));
      P.dark.push(box(0.05, 0.3, 1.1, s * 1.74, 0.2, 0.4), box(0.14, 0.4, 0.3, s * 0.25, -0.12, -3.0));
      P.tail.push(box(0.24, 0.07, 0.04, s * 0.36, 0.38, -3.12));
      P.jets.push([s * 0.42, 0.85, -2.95]);
    }
    P.accent.push(box(2.7, 0.07, 0.85, 0, 1.6, -2.85, -0.14));
    P.plate = [2.7, 1.69, -3.29];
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
      P.metal.push(tube(0.13, 0.35, s * 0.45, 0.2, -3.38), tube(0.07, 0.8, s * 0.36, 1.05, -2.05), tube(0.035, 2.0, s * 0.92, 0.9, 0.3));
      P.dark.push(box(0.1, 0.09, 5.2, s * 1.15, 0.67, -0.35, 0.0, s * 0.02));                       // rub rail
      P.tail.push(box(0.3, 0.08, 0.04, s * 0.88, 0.45, -2.92));
      P.jets.push([s * 0.45, 0.2, -3.4]);
    }
    P.accent.push(box(2.2, 0.08, 0.55, 0, 1.42, -2.6, -0.1));
    P.plate = [2.2, 1.53, -2.89];
    P.dark.push(box(1.1, 0.35, 0.9, 0, 0.8, -1.95));
    seat(0.95, -0.7);
  }
  return P;
}

const KINDS = ['hull', 'accent', 'dark', 'glass', 'metal', 'tail'];
const cache = new Map();
function geometry(type) {
  if (!cache.has(type)) {
    const p = parts(type), out = { jets: p.jets, plate: p.plate };
    for (const k of KINDS) out[k] = p[k].length ? mergeGeometries(p[k]) : null;
    cache.set(type, out);
  }
  return cache.get(type);
}

// Name board on the trailing edge of the wing, where the chase camera can read it.
function boardTexture(def, number, label) {
  return canvasTexture(512, 72, (c, W, H) => {
    c.fillStyle = '#0b111c'; c.fillRect(0, 0, W, H);
    c.fillStyle = def.colors.accent; c.fillRect(0, 0, 118, H); c.fillRect(0, H - 7, W, 7);
    c.textBaseline = 'middle'; c.textAlign = 'center'; c.font = 'italic 800 64px "Barlow Condensed", Impact, sans-serif';
    const a = new THREE.Color(def.colors.accent), pale = a.r * 0.3 + a.g * 0.59 + a.b * 0.11 > 0.3;
    c.fillStyle = pale ? '#0b111c' : '#fff'; c.fillText(number, 58, H / 2 + 2); c.fillStyle = '#fff';
    c.font = 'italic 800 52px "Barlow Condensed", Impact, sans-serif'; c.fillText(label.toUpperCase(), 315, H / 2 + 1, 370);
  });
}

let flameGeo;
export function createBoatModel(def, { number = 1, label = def.name, night = false } = {}) {
  const g = geometry(def.hull), group = new THREE.Group();
  group.rotation.order = 'YXZ';
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const mats = {
    hull: new THREE.MeshPhysicalMaterial({ color: def.colors.hull, metalness: 0.2, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.08 }),
    accent: std({ color: def.colors.accent, metalness: 0.2, roughness: 0.4 }),
    dark: std({ color: '#14181f', metalness: 0.6, roughness: 0.45 }),
    glass: std({ color: '#0c1c2b', metalness: 0.9, roughness: 0.08, transparent: true, opacity: 0.72 }),
    metal: std({ color: '#c8d2dc', metalness: 0.95, roughness: 0.22 }),
    tail: new THREE.MeshBasicMaterial(),
  };
  const idle = new THREE.Color('#ff2010').multiplyScalar(night ? 2.4 : 1.1), hot = new THREE.Color('#ff8a3c').multiplyScalar(5);
  for (const k in mats) if (g[k]) { const m = new THREE.Mesh(g[k], mats[k]); m.castShadow = k !== 'tail'; m.receiveShadow = k !== 'tail' && k !== 'glass'; group.add(m); }
  const map = boardTexture(def, number, label), [bw, by, bz] = g.plate;
  const board = new THREE.Mesh(mergeGeometries([new THREE.PlaneGeometry(bw, bw * 0.14).rotateY(Math.PI), new THREE.PlaneGeometry(bw, bw * 0.14).translate(0, 0, 0.03)]), new THREE.MeshStandardMaterial({ map, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: night ? 0.7 : 0.25, roughness: 0.5 }));
  board.position.set(0, by, bz); group.add(board);
  flameGeo ||= new THREE.ConeGeometry(0.24, 1, 10, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -0.5);
  const outer = new THREE.MeshBasicMaterial({ color: new THREE.Color('#2f9dff').multiplyScalar(2), transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const inner = new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff1c9').multiplyScalar(2.6), transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false });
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
      mats.tail.color.copy(idle).lerp(hot, burn);
      flames.forEach((f, i) => {
        f.visible = burn > 0.03;
        f.scale.set(0.6 + burn * 0.7, 0.6 + burn * 0.7, burn * (3.6 + 0.8 * Math.sin(time * 61 + i * 2) + 0.5 * Math.sin(time * 97)));
      });
    },
    dispose() { for (const k in mats) mats[k].dispose(); outer.dispose(); inner.dispose(); board.geometry.dispose(); board.material.dispose(); map.dispose(); },
  };
}
