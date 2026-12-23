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
    out.kit = kit(type, p.jets);
    cache.set(type, out);
  }
  return cache.get(type);
}

// ---- boost transformation: hydrofoils, wings, upper spoiler, burner bells ----
// Each part is modelled deployed, plus a folded pose tucked inside the hull. The two are baked into one mesh per
// material with a morph target per stage, so ten boats transforming cost a few draw calls each and no per-part nodes.
const SIDE = {                       // where the hull side, foil struts and stock wing sit on each hull type
  catamaran: { x: 1.4, y: 0.42, foil: 1.0, keel: -0.3, wing: [1.45, -2.65, 2.5] },
  hydro: { x: 1.7, y: 0.36, foil: 1.35, keel: -0.2, wing: [1.6, -2.85, 2.7] },
  mono: { x: 1.12, y: 0.58, foil: 0.85, keel: -0.3, wing: [1.42, -2.6, 2.2] },
};
const FOILS = 0, WINGS = 1, REAR = 2;
/** Flat plate from an [x, z] outline. */
const plate = (pts, thick, x, y, z, rz = 0) => {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, b))), { depth: thick, bevelEnabled: false }).rotateX(Math.PI / 2);
  g.deleteAttribute('uv'); g.rotateZ(rz); g.translate(x, y, z); return g;
};

function kit(type, jets) {
  const c = SIDE[type], out = { accent: [], metal: [], glow: [] };
  // Part, stage, then the folded pose: a turn about Z and a squash around a pivot.
  const add = (kind, stage, geo, pivot, turn = 0, squash = [0.1, 0.1, 0.1]) => out[kind].push({ geo, stage, pivot, turn, squash });
  for (const s of [1, -1]) {
    // Foils: struts swing down from the keel with a swept blade reaching outboard.
    const p = [s * c.foil, c.keel + 0.25, 0.9], cant = s * 0.2;
    add('metal', FOILS, box(0.13, 1.35, 0.55, s * (c.foil + 0.12), c.keel - 0.45, 0.9, 0.12, 0, cant), p, -s * 1.5);
    add('accent', FOILS, plate([[-s * 0.5, 0.35], [s * 1.35, -0.25], [s * 1.35, -0.55], [-s * 0.5, -0.35]], 0.09, s * (c.foil + 0.25), c.keel - 1.05, 0.9, s * 0.12), p, -s * 1.5);
    add('glow', FOILS, box(1.75, 0.07, 0.09, s * (c.foil + 0.68), c.keel - 1.02, 0.47, 0, s * 0.11, s * 0.12), p, -s * 1.5);
    const q = [s * c.foil * 0.8, c.keel + 0.25, -2.5];
    add('metal', FOILS, box(0.13, 1.25, 0.42, s * c.foil * 0.8, c.keel - 0.42, -2.5, 0.15), q, -s * 1.2);
    // Wings: swept deltas off the hull sides with upright tips, wide enough to change the outline from behind.
    const r = [s * c.x, c.y, -0.8], up = s * 0.3, tip = 1.75, tx = s * (c.x + tip * Math.cos(up)), ty = c.y + tip * Math.sin(0.3);
    add('accent', WINGS, plate([[-s * 0.15, 1.2], [s * tip, -1.45], [s * tip, -2.35], [-s * 0.15, -1.75]], 0.1, s * c.x, c.y + 0.05, 0, up), r, -s * 1.7);
    add('metal', WINGS, box(0.07, 0.95, 0.85, tx, ty + 0.25, -1.95, -0.35, 0, -s * 0.12), r, -s * 1.7);
    add('glow', WINGS, plate([[0, 1.3], [s * tip, -1.4], [s * tip, -1.56], [0, 1.06]], 0.14, s * c.x, c.y + 0.07, 0, up), r, -s * 1.7);
    add('glow', WINGS, box(0.11, 0.98, 0.1, tx, ty + 0.27, -2.4, -0.35, 0, -s * 0.12), r, -s * 1.7);
    add('glow', WINGS, plate([[0, -1.7], [s * tip, -2.3], [s * tip, -2.42], [0, -1.84]], 0.13, s * c.x, c.y + 0.07, 0, up), r, -s * 1.7);
  }
  add('metal', FOILS, box(c.foil * 1.6 + 1.3, 0.08, 0.42, 0, c.keel - 1.02, -2.62), [0, c.keel + 0.25, -2.5]);
  // Upper spoiler: rises off the stock wing on two struts.
  const [wy, wz, span] = c.wing, w = span * 1.32, pivot = [0, wy, wz], flat = [0.72, 0.04, 0.7];
  add('accent', REAR, box(w, 0.09, 0.72, 0, wy + 0.88, wz - 0.3, -0.24), pivot, 0, flat);
  add('glow', REAR, box(w, 0.1, 0.08, 0, wy + 0.79, wz - 0.67, -0.24), pivot, 0, flat);
  for (const s of [1, -1]) {
    add('metal', REAR, box(0.08, 0.95, 0.4, s * span * 0.3, wy + 0.44, wz - 0.15, -0.3), pivot, 0, flat);
    add('accent', REAR, box(0.07, 0.62, 0.95, (s * w) / 2, wy + 0.82, wz - 0.3, -0.24), pivot, 0, flat);
  }
  // Burner bells slide out of the exhausts.
  for (const [x, y, z] of jets) {
    const at = [x, y, z + 0.5], small = [0.4, 0.4, 0.1];
    add('metal', REAR, prim(new THREE.CylinderGeometry(0.27, 0.42, 0.62, 14, 1, true), x, y, z - 0.2, Math.PI / 2), at, 0, small);
    add('glow', REAR, prim(new THREE.TorusGeometry(0.42, 0.05, 6, 18), x, y, z - 0.5), at, 0, small);
  }
  for (const k in out) out[k] = morph(out[k]);
  return out;
}

/** Bake parts into one geometry: base positions folded, one relative morph target per stage that deploys them. */
function morph(list) {
  const count = list.reduce((n, p) => n + p.geo.attributes.position.count, 0), blank = () => new Float32Array(count * 3);
  const pos = blank(), nor = blank(), dp = [blank(), blank(), blank()], dn = [blank(), blank(), blank()];
  const v = new THREE.Vector3(), n = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1);
  let at = 0;
  for (const { geo, stage, pivot, turn, squash } of list) {
    const P = geo.attributes.position, N = geo.attributes.normal, c = new THREE.Vector3(...pivot), k = new THREE.Vector3(...squash);
    for (let i = 0; i < P.count; i++, at += 3) {
      v.fromBufferAttribute(P, i).sub(c).multiply(k).applyAxisAngle(Z, turn).add(c); n.fromBufferAttribute(N, i).applyAxisAngle(Z, turn);
      v.toArray(pos, at); n.toArray(nor, at);
      dp[stage].set([P.getX(i) - v.x, P.getY(i) - v.y, P.getZ(i) - v.z], at);
      dn[stage].set([N.getX(i) - n.x, N.getY(i) - n.y, N.getZ(i) - n.z], at);
    }
    geo.dispose();
  }
  const g = new THREE.BufferGeometry(), attr = (a) => new THREE.BufferAttribute(a, 3);
  g.setAttribute('position', attr(pos)); g.setAttribute('normal', attr(nor));
  g.morphAttributes.position = dp.map(attr); g.morphAttributes.normal = dn.map(attr); g.morphTargetsRelative = true;
  return g;
}

/** The boat's accent as light. Dark or grey accents borrow the hull colour, then plain ice blue. */
export function glowColor(def) {
  const c = new THREE.Color(), h = {};
  for (const src of [def.colors.accent, def.colors.hull, '#38c8ff']) {
    c.set(src).getHSL(h);
    if (h.s > 0.45 && h.l > 0.3) break;
  }
  return c.setHSL(h.h, 1, 0.55);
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
  // Transformation parts. Own materials, because sharing one between morphing and plain meshes makes three.js swap programs.
  const light = glowColor(def), moving = { accent: mats.accent.clone(), metal: std({ color: '#39434f', metalness: 0.85, roughness: 0.3, side: THREE.DoubleSide }), glow: new THREE.MeshBasicMaterial() };
  const lit = [mats.accent, moving.accent]; for (const m of lit) m.emissive.copy(light);
  const parts = Object.keys(moving).map((k) => {
    const m = new THREE.Mesh(g.kit[k], moving[k]);
    m.castShadow = m.receiveShadow = k !== 'glow'; group.add(m); return m;
  });
  const stage = (a, b) => { const x = Math.min(1, Math.max(0, (t - a) / (b - a))) - 1; return 1 + 2.4 * x * x * x + 1.4 * x * x; };   // eases out with a small overshoot
  let burn = 0, t = 0, flash = 0, was = false, frames = 0;
  return {
    group, jets: g.jets, light, lift: 0, deploy: 0,
    update(dt, boosting, time) {
      burn += ((boosting ? 1 : 0) - burn) * Math.min(1, dt * 10);
      mats.tail.color.copy(idle).lerp(hot, burn);
      // Deploy in 0.4 s, fold away in 0.5. `t` only ever slides, so a tap of the button reverses mid-move without a jump.
      if (boosting && !was) flash = 1;
      was = boosting; flash = Math.max(0, flash - dt * 2.6);
      t = Math.min(1, Math.max(0, t + (boosting ? dt / 0.4 : -dt / 0.5)));
      const down = stage(0, 0.65), out = stage(0.15, 0.85), rear = stage(0.35, 1), glow = t * (0.85 + 0.15 * Math.sin(time * 23)) + flash * 0.8;
      this.deploy = t; this.lift = 0.72 * down;
      group.scale.set(1 + 0.1 * out, 1, 1 + 0.04 * out);          // the hull itself squats wider
      for (const m of parts) {
        // Drawn for the first few frames even when folded, so the shaders compile on the grid and not on the first boost.
        m.visible = t > 0 || frames < 4;
        m.morphTargetInfluences[FOILS] = down; m.morphTargetInfluences[WINGS] = out; m.morphTargetInfluences[REAR] = rear;
      }
      for (const m of lit) m.emissiveIntensity = glow * 0.55;
      moving.glow.color.copy(light).multiplyScalar(0.4 + glow * 2.4);
      flames.forEach((f, i) => {
        f.visible = burn > 0.03 || frames < 4;
        f.scale.set(0.6 + burn * 1.05, 0.6 + burn * 1.05, burn * (4.4 + flash * 2.5 + 0.8 * Math.sin(time * 61 + i * 2) + 0.5 * Math.sin(time * 97)));
      });
      frames++;
    },
    dispose() { for (const o of [mats, moving]) for (const k in o) o[k].dispose(); outer.dispose(); inner.dispose(); board.geometry.dispose(); board.material.dispose(); map.dispose(); },
  };
}
