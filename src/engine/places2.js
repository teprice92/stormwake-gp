// More real places for sprints (v0.25): Paris, Venice, Niagara and the Grand Canyon. Same rules as places.js: methods for Stages, only pictures,
// nothing here can be driven into. A leg names a landscape (PLACES2) as its `set`, a course names its landmark (FINALES2) as `finale`.
// In what `_stand` puts up, +z points down the course and +x to the LEFT; `lat` everywhere else is metres to the right.
import * as THREE from 'three';
import { canvasTexture } from './glsl.js';
import { MIST, SPARK, SPARK_GOLD, SPARK_GREEN, SPARK_RED, SPRAY } from './particles.js';
import { bar, box, C, clearer, cyl, hash, join, mat } from './places.js';
import { paint } from './stages.js';
import { clamp, lerp, smooth } from './util.js';

export const PLACES2 = ['quais', 'butte', 'canals', 'lagoon', 'maples', 'locks', 'gorge', 'temples'];
export const FINALES2 = ['trocadero', 'sanmarco', 'niagara', 'skywalk'];

const cone = (r, h, n, x = 0, y = 0, z = 0) => new THREE.ConeGeometry(r, h, n).translate(x, y, z);
const ball = (r, x = 0, y = 0, z = 0, k = 1, n = 12) => new THREE.SphereGeometry(r, n, Math.ceil(n * 0.7)).scale(1, k, 1).translate(x, y, z);
/** A gabled roof, w wide, d long (along z), h high, standing on y. */
const gable = (w, h, d, x = 0, y = 0, z = 0) => new THREE.CylinderGeometry(1, 1, 1, 3).rotateX(-Math.PI / 2).scale(w / 1.732, h / 1.5, d).translate(x, y + h / 3, z);
/** A dome on a drum: [radius, height] pairs from the foot up. */
const dome = (prof, n, x = 0, y = 0, z = 0) => new THREE.LatheGeometry(prof.map(([r, h]) => new THREE.Vector2(r, h)), n).translate(x, y, z);
const ONION = [[1, 0], [1, 0.35], [1.06, 0.5], [1.03, 0.85], [0.88, 1.2], [0.6, 1.5], [0.25, 1.72], [0.02, 1.8]];
const scaled = (prof, r, h) => prof.map(([a, b]) => [a * r, b * h]);
/** The Canyon's own layers, from the black schist at the river to the cream rim. */
const STRATA = [[0.16, '#5a3a3d'], [0.25, '#7a4a42'], [0.31, '#c49a68'], [0.44, '#ad4a30'], [0.55, '#bd5a38'], [0.63, '#94704c'], [0.78, '#c9683f'], [0.88, '#d98b57'], [2, '#f0d9ae']].map(([y, c]) => [y, C(c)]);
const layer = (c, u, n = 0) => c.copy(STRATA.find(([y]) => u + n < y)[1]);
/** Cliff, ledge, cliff, ledge: how the walls step back. */
const STEPS = [[0, 0], [0.04, 0.22], [0.15, 0.29], [0.19, 0.53], [0.32, 0.6], [0.36, 0.84], [0.46, 0.89], [0.5, 1], [0.7, 0.97], [1, 0]];
const BUTTE = [[1, 0], [0.8, 0.16], [0.74, 0.3], [0.56, 0.36], [0.51, 0.56], [0.36, 0.62], [0.31, 0.82], [0.17, 0.87], [0.14, 1], [0.01, 1.01]];

export const places2 = {
  // ---- building blocks ----
  /** A place near s with nothing else over the water, for a bridge. Null where there is none. */
  _free(s, room = 85) {
    const T = this.track, busy = [...T.arches, ...T.ramps]; for (let i = 0; i < 16; i++) { const q = s + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 28; if (q > 120 && !busy.some((o) => Math.abs(o.s - q) < room) && !T.fallAt(q, 90, 120) && !T.shortcutAt(q, 1) && !T.shortcutAt(q, -1)) return q; } return null;
  },
  /** Rows of houses along both banks. `rows`: [metres off, share of the height]; `tall`: from, to; `map`: one front, used on all sides. */
  _fronts(a, b, { rows, wide, deep, tall, maps, tones, roof, top, skip = 0.1, k = 0.4 }) {
    const { rand } = this, walls = maps.map(() => []), roofs = [], feet = [];
    for (let s = a + wide / 2; s < b - wide / 3; s += wide * 1.02) for (const side of [-1, 1]) for (const [off, share] of rows) {
      const skipped = rand() < skip, h = lerp(...tall, rand()) * share, tone = tones[Math.floor(rand() * tones.length)], kind = Math.floor(rand() * maps.length), jig = rand(); if (skipped) continue;
      const p = this._spot(s, side, off + jig * 2.5, deep, false); if (!p) continue; const ry = p.yaw + Math.PI / 2;
      walls[kind].push({ m: mat(p.x, p.y - 1, p.z, ry, wide, h, deep), c: C(tone) }); roofs.push({ m: mat(p.x, p.y - 1 + h, p.z, ry, wide, top, deep), c: C('#ffffff', 0.9 + 0.2 * jig) });
      if (p.y > 1.5) feet.push({ m: mat(p.x, -3, p.z, ry, wide, p.y + 2.2, deep) });
    }
    walls.forEach((list, i) => this.add(box(1, 1, 1, 0, 0.5, 0), clearer(this._std('#ffffff', { map: maps[i], roughness: 0.85 }), k), list));
    this.add(roof, clearer(this._std('#ffffff', { vertexColors: true, flatShading: true, roughness: 0.75 }), k), roofs);
    this.add(box(1, 1, 1, 0, 0.5, 0), clearer(this._std('#8f8470', { roughness: 0.95 }), k), feet);
  },
  /** A stone bridge over the course at s: one flat arch, lamps, and something golden on its four pillars. */
  _archBridge(s, { light = '#d8ccb0', dark = '#c0b293', gold = '#e0aa3e', lamp = '#ffe2a6', high = 15.5, statues = true, k = 0.4 } = {}) {
    const T = this.track, past = s > T.last; if (!past && T.fallAt(s, 40, 40)) return; const p = past ? this._out(s) : T.at(s, 0, {}), x = T.half + 13, N = 26, b = [], glow = [];
    const rise = (u) => high * Math.sqrt(1 - u * u * 0.9);
    // The span in one piece with a smooth arch cut out of it, and a ring of stones round its edge.
    const span = new THREE.Shape(); span.moveTo(-x, high + 4).lineTo(-x, rise(1)); for (let i = 1; i <= N; i++) span.lineTo(((i / N) * 2 - 1) * x, rise((i / N) * 2 - 1)); span.lineTo(x, high + 4); b.push(paint(new THREE.ExtrudeGeometry(span, { depth: 13, bevelEnabled: false }).translate(0, 0, -6.5), light));
    for (const z of [-6.7, 6.7]) for (let i = 0; i < N; i++) { const u = (i / N) * 2 - 1, v = u + 2 / N; b.push(paint(bar([u * x, rise(u) + 0.6, z], [v * x, rise(v) + 0.6, z], 0.75, 4), i % 2 ? '#efe4cc' : dark)); }
    b.push(paint(box(x * 2, 0.8, 12, 0, high + 3.4, 0), dark), paint(box(x * 2 + 130, 1, 15, 0, high + 4.4, 0), light));
    for (const q of [-7.2, 7.2]) { b.push(paint(box(x * 2 + 130, 0.35, 0.5, 0, high + 6.2, q), light)); for (let i = -x - 60; i <= x + 60; i += 3.2) b.push(paint(box(0.5, 1.3, 0.4, i, high + 5.4, q), dark)); for (let i = -x + 4; i < x; i += 11) { b.push(paint(cyl(0.12, 0.2, 3.6, 5, i, high + 7.6, q), '#23352f')); glow.push(paint(ball(0.5, i, high + 9.7, q, 1, 7), lamp)); } }
    for (const e of [-1, 1]) { b.push(paint(box(66, high + 9, 12.6, e * (x + 32), (high - 1) / 2, 0), light), paint(box(7, high + 9, 17, e * (x + 2), (high + 1) / 2, 0), light)); for (const q of [-6.5, 6.5]) for (let i = 0; i < 5; i++) { const o = e * (x + 12 + i * 11); b.push(paint(box(6.4, high - 5, 0.3, o, high / 2 - 2, q), '#5d564c'), paint(cyl(3.2, 3.2, 0.3, 14).rotateX(Math.PI / 2).translate(o, high - 4.5, q), '#5d564c'), paint(box(1.6, high + 4, 1, o + 5.5, high / 2, q), dark)); } if (statues) for (const q of [-6, 6]) b.push(paint(box(3, 9, 3, e * (x + 2), high + 8, q), light), paint(box(3.8, 0.7, 3.8, e * (x + 2), high + 12.6, q), dark), paint(ball(1.1, e * (x + 2), high + 15.2, q, 1.3, 8), gold), paint(cone(1.3, 2.4, 7, e * (x + 2), high + 14, q), gold), paint(box(0.3, 1.9, 3.8, e * (x + 2), high + 15.6, q), gold)); }
    this._stand({ ...p, y: p.y || 0 }, b, { glow, k, rough: 0.85, bright: 1.4, warm: '#33200f' });
  },
  /** Falling water on a curved line: `line` is [x, z] in the world from left to right as seen from below, `H` how high. */
  _sheet(line, H, { foot = -2, bulge = 7, repeat = 22, speed = 0.42, k = 0.16, deepTone = '#58b8b0', radius = 400, map = null, bright = 1 } = {}) {
    const rows = 9, pos = [], uv = [], col = [], idx = [], n = line.length, c = new THREE.Color(); let run = 0;
    line.forEach(([x, z], i) => {
      const [ax, az] = line[Math.max(0, i - 1)], [bx, bz] = line[Math.min(n - 1, i + 1)], l = Math.hypot(bx - ax, bz - az) || 1, nx = -(bz - az) / l, nz = (bx - ax) / l; if (i) run += Math.hypot(x - line[i - 1][0], z - line[i - 1][1]);
      for (let j = 0; j <= rows; j++) { const v = j / rows, out = bulge * (1 - (1 - v) ** 2) + 1.6 * Math.sin(i * 1.7) * v, y = lerp(H + 0.9 * Math.sin(i * 0.9), foot, v ** 1.25); pos.push(x + nx * out, y, z + nz * out); uv.push(run / repeat, 1 - v); c.set(deepTone).lerp(C('#ffffff'), smooth(0, 0.34, v) * 0.96); col.push(c.r, c.g, c.b); }
      if (i) for (let j = 0; j < rows; j++) { const q = (i - 1) * (rows + 1) + j, w = q + rows + 1; idx.push(q, q + 1, w, w, q + 1, w + 1); }
    });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, clearer(new THREE.MeshBasicMaterial({ map: map || this._streaks(speed), color: C('#ffffff', bright), vertexColors: !map, side: THREE.DoubleSide }), k)), mid = line[n >> 1]; m.userData.quiet = true; this.world.scene.add(m); this.keep(m, { center: { x: mid[0], z: mid[1] }, radius }); return m;
  },
  /** White water in streaks, tileable. One picture for the whole course. */
  _streaks(speed) {
    if (this.foamMap) return this.foamMap; const { rand } = this, map = canvasTexture(128, 256, (c, W, H) => { c.fillStyle = '#b4dbe2'; c.fillRect(0, 0, W, H); for (let i = 0; i < 260; i++) { c.fillStyle = rand() < 0.55 ? `rgba(255,255,255,${0.2 + rand() * 0.5})` : `rgba(64,140,160,${0.14 + rand() * 0.34})`; const x = rand() * W, y = rand() * H, w = 1 + rand() * 5, h = 30 + rand() * 120; for (const ox of [0, -W]) for (const oy of [0, -H]) c.fillRect(x + ox, y + oy, w, h); } });
    map.wrapS = map.wrapT = THREE.RepeatWrapping; (this.pours ||= []).push([map, speed]); return (this.foamMap = map);
  },

  // ---- Paris ----
  /** One front of a Haussmann block: shops, four floors with balconies, tall windows, some lit. */
  _haussmann() {
    const { rand } = this; return canvasTexture(160, 192, (c, W, H) => {
      c.fillStyle = '#eadfc8'; c.fillRect(0, 0, W, H); for (let y = 0; y < H; y += 6) { c.fillStyle = 'rgba(150,130,100,.13)'; c.fillRect(0, y, W, 1); }
      const F = 36; for (let f = 0; f < 4; f++) { const y = 10 + f * F; c.fillStyle = '#d2c4a6'; c.fillRect(0, y + F - 5, W, 3); for (let x = 9; x < W - 12; x += 30) { c.fillStyle = '#f7efdc'; c.fillRect(x - 2, y - 2, 17, F - 5); c.fillStyle = rand() < 0.26 ? '#ffd58a' : rand() < 0.5 ? '#5a6c80' : '#47566a'; c.fillRect(x, y, 13, F - 8); c.fillStyle = '#e9e2d2'; c.fillRect(x + 6, y, 1, F - 8); } if (f === 1 || f === 3) { c.fillStyle = '#2c3138'; c.fillRect(0, y + F - 14, W, 1); for (let x = 0; x < W; x += 3) c.fillRect(x, y + F - 14, 1, 8); } }
      c.fillStyle = '#4c3f38'; c.fillRect(0, H - 34, W, 34); for (let x = 6; x < W - 20; x += 38) { c.fillStyle = ['#a8352f', '#2f5f52', '#2d4f7c', '#c48a34'][Math.floor(rand() * 4)]; c.fillRect(x - 2, H - 33, 34, 8); c.fillStyle = '#ffdc9c'; c.fillRect(x, H - 24, 30, 20); }
    });
  },
  _mansard() {
    const zinc = '#66758c', out = [paint(new THREE.CylinderGeometry(0.58, 0.72, 0.8, 4).rotateY(Math.PI / 4).translate(0, 0.4, 0), zinc), paint(new THREE.CylinderGeometry(0.3, 0.6, 0.24, 4).rotateY(Math.PI / 4).translate(0, 0.9, 0), '#56647a'), paint(box(1.03, 0.1, 1.05, 0, 0.02, 0), '#d8cbae')];
    for (const x of [-0.32, 0, 0.32]) for (const z of [-1, 1]) out.push(paint(box(0.1, 0.5, 0.14, x, 0.36, z * 0.47), '#efe6d2'), paint(box(0.06, 0.36, 0.02, x, 0.36, z * 0.545), '#47566a')); for (const x of [-0.42, 0.42]) out.push(paint(box(0.07, 0.7, 0.3, x, 1.02, 0), '#d8cbb0'), paint(box(0.05, 0.16, 0.24, x, 1.44, 0), '#b8603e')); return join(out);
  },
  /** The Seine between its quays: blocks of cream stone under zinc roofs, a bridge, and Notre-Dame or the Louvre's pyramid on the way. */
  _quais(a, b) {
    const last = b > this.track.length - 5, n = this.told.quais;
    this._fronts(a, b, { rows: [[41, 1], [68, 1.22]], wide: 21, deep: 15, tall: [19, 25], maps: [this.blocks1 ||= this._haussmann(), this.blocks2 ||= this._haussmann()], tones: ['#ffffff', '#fff2dc', '#f4e6cc', '#ffe9d0'], roof: this._mansard(), top: 6.4, skip: 0.09 }); if (last) return;
    for (const f of n === 1 ? [0.2, 0.86] : [0.55]) { const s = this._free(lerp(a, b, f)); if (s !== null) this._archBridge(s, { statues: n !== 1 }); }
    const side = n === 1 ? 1 : -1, p = this._spot(lerp(a, b, n === 1 ? 0.52 : 0.42), side, 74, 40, false); if (!p) return; const up = { ...p, y: p.y + (n === 1 ? 2 : 1) };
    if (n === 1) this._stand(up, this._notreDame(), { k: 0.2, scale: 1.15, turn: side * 2.2 }); else this._stand(up, this._louvre(), { k: 0.25, rough: 0.35, metal: 0.25, turn: side * Math.PI / 2, glow: [paint(new THREE.ConeGeometry(15, 15, 4).rotateY(Math.PI / 4).translate(0, 8.5, 0), '#ffd99a')], bright: 0.75 });
  },
  _notreDame() {
    const s = '#e2d5ba', d = '#bfb092', dark = '#3c3a40', lead = '#5b6b78', out = [paint(box(27, 32, 84, 0, 16, -52), s), paint(gable(28, 13, 84, 0, 32, -52), lead), paint(box(58, 30, 15, 0, 15, -58), s), paint(gable(16, 11, 58).rotateY(Math.PI / 2).translate(0, 30, -58), lead), paint(cyl(13.5, 13.5, 30, 14, 0, 15, -94), s), paint(cone(14.5, 13, 14, 0, 36.5, -94), lead), paint(cone(2.2, 46, 8, 0, 64, -58), lead), paint(box(44, 44, 9, 0, 22, -6), s), paint(box(46, 1.4, 14, 0, 44, -4), d), paint(box(46, 1.2, 13, 0, 24, -3), d)];
    for (const x of [-15.5, 15.5]) { out.push(paint(box(14, 25, 14, x, 56, -6), s), paint(box(15, 1.4, 15, x, 68.6, -6), d)); for (const q of [-3, 3]) { out.push(paint(box(3.4, 18, 14.4, x + q, 56, -6), dark), paint(box(14.4, 18, 3.4, x, 56, -6 + q), dark)); } for (const q of [-7, 7]) out.push(paint(box(2, 70, 3, x + q, 35, 1.2), d)); }
    out.push(paint(new THREE.CylinderGeometry(6.6, 6.6, 0.8, 24).rotateX(Math.PI / 2).translate(0, 33.5, -1.4), '#4a6fa5'), paint(new THREE.TorusGeometry(6.8, 0.7, 6, 24).translate(0, 33.5, -1), d)); for (let i = 0; i < 12; i++) out.push(paint(box(0.35, 12.6, 0.5, 0, 0, 0).rotateZ((i * Math.PI) / 12).translate(0, 33.5, -0.9), s));
    for (const x of [-14.5, 0, 14.5]) { out.push(paint(box(7.4, 11, 0.8, x, 6.5, -1.2), dark), paint(gable(7.4, 5, 0.8, x, 12, -1.2), dark), paint(new THREE.TorusGeometry(4.4, 0.8, 5, 12, Math.PI).translate(x, 12, -0.9), d)); } for (let x = -20; x <= 20; x += 2.9) out.push(paint(cyl(0.35, 0.35, 6, 5, x, 41, -0.9), d));
    for (let z = -20; z > -92; z -= 11) for (const e of [-1, 1]) out.push(paint(box(2.4, 27, 2.6, e * 24, 13, z), d), paint(cone(1.8, 5, 4, e * 24, 29, z), d), paint(bar([e * 24, 24, z], [e * 13, 31, z], 0.9, 4), s), paint(box(0.5, 15, 4, e * 13.6, 21, z + 5), dark)); return out;
  },
  _louvre() {
    const s = '#e6d9be', d = '#c6b798', out = [paint(box(130, 3, 60, 0, -2, 0), '#cfc3a8')]; for (const q of [-1, 1]) for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { const a = [[-1, -1], [1, -1], [1, 1], [-1, 1]][i], e = [[1, -1], [1, 1], [-1, 1], [-1, -1]][i]; if (q < 0) { if (!j) out.push(paint(bar([a[0] * 10.8, 1, a[1] * 10.8], [0, 16.4, 0], 0.3, 4), '#dfe9ee')); } else for (const u of [0.17 + j * 0.34, 0.34 + j * 0.34]) out.push(paint(bar([a[0] * 10.9 * (1 - u), 1 + 15.4 * u, a[1] * 10.9 * (1 - u)], [e[0] * 10.9 * (1 - u), 1 + 15.4 * u, e[1] * 10.9 * (1 - u)], 0.16, 3), '#dfe9ee')); }
    for (const x of [-22, 22]) out.push(paint(new THREE.ConeGeometry(5, 5, 4).rotateY(Math.PI / 4).translate(x, 3, 6), '#a8c8d8')); out.push(paint(box(150, 20, 15, 0, 10, -40), s), paint(box(152, 1.2, 16.5, 0, 20, -40), d)); for (const x of [-72, 0, 72]) out.push(paint(box(22, 27, 19, x, 13.5, -39), s), paint(new THREE.CylinderGeometry(8, 15, 11, 4).rotateY(Math.PI / 4).translate(x, 32.5, -39), '#5f6e84')); for (let x = -66; x <= 66; x += 6) if (Math.abs(x) > 11) out.push(paint(box(2.5, 5, 0.5, x, 6, -32.3), '#4b596c'), paint(box(2.5, 4.4, 0.5, x, 14.6, -32.3), '#4b596c'), paint(cyl(0.5, 0.5, 17, 6, x + 3, 9.5, -32), d)); return out;
  },
  /** Montmartre: green slopes with small houses and vines, two windmills, and the white domes of Sacre-Coeur on top. */
  _butte(a, b) {
    const { rand } = this, trees = [], homes = [], tops = [], vines = [], T = this.track;
    for (const side of [-1, 1]) this._range(a, b, side, { off: 62, deep: 190, high: (s) => this._wander(s, 30, 66, side * 2), tones: ['#8f9f5a', '#74904f', '#64824a'], steep: 0.3, rough: 0.6, strata: 0.2, step: 18 });
    for (let s = a + 14; s < b - 10; s += 13) for (const side of [-1, 1]) {
      const roll = rand(), p = this._spot(s, side, 38 + rand() * 9, 8, false); if (!p) continue;
      if (roll < 0.62) { const h = 7 + rand() * 6; homes.push({ m: mat(p.x, p.y - 2, p.z, p.yaw + Math.PI / 2, 10.5, h, 8), c: C(['#fff4e0', '#f6dcc0', '#f2c9b4', '#e9e6da', '#dfe7d2'][Math.floor(rand() * 5)]) }); tops.push({ m: mat(p.x, p.y - 2 + h, p.z, p.yaw + Math.PI / 2, 10.5, 3.4, 8) }); } else trees.push({ m: mat(p.x, p.y, p.z, rand() * 6, 2 + rand() * 1.2), c: C(['#ffffff', '#e3edb4', '#cfe0a4'][Math.floor(rand() * 3)]) });
    }
    const wall = canvasTexture(64, 64, (c, W, H) => { c.fillStyle = '#ffffff'; c.fillRect(0, 0, W, H); for (const y of [7, 36]) for (const x of [6, 26, 46]) { c.fillStyle = '#3f7a74'; c.fillRect(x - 3, y, 18, 18); c.fillStyle = rand() < 0.4 ? '#ffd890' : '#4d5c6c'; c.fillRect(x + 1, y, 10, 18); } });
    this.add(box(1, 1, 1, 0, 0.5, 0), clearer(this._std('#ffffff', { map: wall, roughness: 0.9 }), 0.5), homes); this.add(join([paint(gable(1.12, 1, 1.06).rotateY(Math.PI / 2), '#b5603f'), paint(box(0.08, 0.5, 0.14, 0.3, 0.7, 0.2), '#d8cbb0')]), clearer(this._std('#ffffff', { vertexColors: true, flatShading: true }), 0.5), tops);
    this.add(join([paint(cyl(0.16, 0.26, 2.6, 6, 0, 1.2, 0), '#8d7f68'), ...[[0, 4.2, 0, 1.9], [1.2, 3.5, 0.5, 1.3], [-1.2, 3.6, -0.5, 1.35]].map(([x, y, z, r]) => paint(new THREE.IcosahedronGeometry(r, 1).translate(x, y, z), '#7d9a46', (q) => 0.45 + 0.11 * q))]), clearer(this._std('#ffffff', { vertexColors: true, flatShading: true, roughness: 0.9 }), 0.6), trees);
    for (const [f, side] of [[0.3, 1], [0.66, -1]]) { const p = this._spot(lerp(a, b, f), side, 52, 12, false); if (p) this._windmill(p, side); }
    // The church stands on a hill of its own.
    const side = -1, s = lerp(a, b, 0.46), p = this._spot(s, side, 205, 60, false); if (!p) return; const H = p.y + 62; this._peak(p, 175, H, [[1, 0], [0.8, 0.2], [0.58, 0.55], [0.4, 0.84], [0.28, 0.98], [0.01, 1]], (c, y) => c.set('#7d9450').lerp(C('#a8ad66'), y), { lumps: 0.07, k: 0.2, land: true });
    const near = T.at(s - 260, 0, {}); this._stand({ ...p, y: H - 6, yaw: Math.atan2(near.x - p.x, near.z - p.z) }, this._sacreCoeur(), { k: 0.14, flat: false, rough: 0.7, scale: 1.25 });
  },
  _sacreCoeur() {
    const w = '#f7f2e8', g = '#dcd5c6', dark = '#6d6a6c', out = [paint(box(46, 20, 62, 0, 10, 0), w), paint(box(50, 5, 70, 0, 1, 4), g), paint(box(30, 13, 9, 0, 9, 34), w), paint(gable(30, 7, 9, 0, 15.5, 34), w), paint(cyl(12, 12, 14, 20, 0, 27, -4), w), paint(dome(scaled(ONION, 12.4, 16), 22, 0, 33, -4), w), paint(cyl(2.2, 2.6, 6, 10, 0, 63, -4), w), paint(dome(scaled(ONION, 2.6, 3.4), 10, 0, 65.5, -4), g), paint(box(0.5, 4, 0.5, 0, 73, -4), '#d8a848')];
    for (const x of [-17, 17]) for (const z of [-22, 15]) out.push(paint(cyl(5, 5, 9, 14, x, 24, z), w), paint(dome(scaled(ONION, 5.3, 7.4), 14, x, 28, z), w), paint(cyl(0.8, 1, 3, 8, x, 42, z), g)); out.push(paint(box(10, 54, 10, 0, 27, -38), w), paint(dome(scaled(ONION, 5.6, 7), 12, 0, 54, -38), w));
    for (const x of [-9, 0, 9]) out.push(paint(box(5.6, 9, 0.6, x, 6.5, 38.6), dark), paint(new THREE.CylinderGeometry(2.8, 2.8, 0.6, 14).rotateX(Math.PI / 2).translate(x, 11, 38.6), dark)); for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283; out.push(paint(box(1.7, 8, 0.5, 0, 27, 12.1).rotateY(a).translate(0, 0, -4), dark)); } return out;
  },
  /** A red mill whose sails go round. */
  _windmill(p, side) {
    const face = side * Math.PI / 2 - side * 0.5, red = '#b8322b'; this._stand({ ...p, y: p.y - 1 }, [paint(box(16, 9, 12, 0, 4.5, 0), '#f2e6cf'), paint(box(17, 0.8, 13, 0, 9.2, 0), red), paint(cyl(3.4, 5, 13, 12, 0, 15.5, 0), red), paint(cone(4.2, 4.4, 12, 0, 24.2, 0), '#3b2d2a'), paint(box(1.6, 1.6, 4, 0, 20, 4), '#3b2d2a'), ...[-5, 0, 5].map((x) => paint(box(2.2, 4, 0.3, x, 3.4, 6.1), '#5a3a2c'))], { k: 0.4, turn: face, glow: [-5, 0, 5].map((x) => paint(box(2.4, 1, 0.3, x, 7, 6.2), '#ffcf7a')) });
    const m = new THREE.Mesh(join([0, 1, 2, 3].flatMap((i) => [paint(box(0.35, 11, 0.35, 0, 5.8, 0).rotateZ((i * Math.PI) / 2), '#3b2d2a'), paint(box(2, 8.4, 0.12, 1.1, 7, 0).rotateZ((i * Math.PI) / 2), '#f6ead2')])), clearer(this._std('#ffffff', { vertexColors: true, side: THREE.DoubleSide }), 0.4)), yaw = p.yaw + face; m.position.set(p.x + Math.sin(yaw) * 6.2, p.y + 19, p.z + Math.cos(yaw) * 6.2); m.rotation.order = 'YXZ'; m.rotation.y = yaw; this.world.scene.add(m); this.keep(m, { center: p, radius: 14 }); (this.mills ||= []).push(m);
  },
  /** From the terrace of the Trocadero down its cascade between water cannons, and out between the feet of the Eiffel Tower. */
  _trocadero() {
    const T = this.track, f = T.falls.at(-1), L = T.length, lip = f ? f.s0 : L - 700, H = f ? f.top : 0, gap = T.half + 12, p = T.at(lip - 5, 0, {}), s = '#eadfc6', d = '#cbbd9e', gold = '#eab04a', solid = [], glow = [];
    for (const e of [-1, 1]) {
      // The palace: a pavilion at the water and a wing that curves away from it.
      solid.push(paint(box(24, H + 34, 26, e * (gap + 12), 27 - (H + 34) / 2, 0), s), paint(box(26, 1.6, 28, e * (gap + 12), 27.6, 0), d), paint(box(9, 1.2, 20, e * (gap + 12), 29, 0), d)); for (const q of [-8, -2.7, 2.7, 8]) solid.push(paint(box(2.6, 17, 0.8, e * (gap + 12) + q, 12, -13.1), '#56647a'), paint(box(2.6, 17, 0.8, e * (gap + 12) + q, 12, 13.1), '#56647a'), paint(box(1.3, 21, 1.6, e * (gap + 12) + q + 2.6, 12, -13.4), s));
      for (let i = 0; i < 11; i++) { const a = 0.13 * (i + 0.5), x = gap + 24 + Math.sin(a) * 92, z = -(1 - Math.cos(a)) * -92; solid.push(paint(box(13.4, H + 18, 14, 0, 15 - (H + 18) / 2, 0).rotateY(-e * a).translate(e * x, 0, z), i % 2 ? s : '#e2d6bb'), paint(box(13.6, 1, 15, 0, 15.5, 0).rotateY(-e * a).translate(e * x, 0, z), d), paint(box(5, 11, 14.6, 0, 7, 0).rotateY(-e * a).translate(e * x, 0, z), '#56647a')); }
      // Gilded figures on the parapet, and steps of stone down both sides of the water.
      for (const z of [-9, 0, 9]) solid.push(paint(box(2, 2.4, 2, e * (gap + 2), 29.5, z), d), paint(cyl(0.55, 0.95, 4.4, 8, e * (gap + 2), 32.9, z), gold), paint(ball(0.75, e * (gap + 2), 35.9, z, 1.15, 8), gold)); if (f) for (let i = 0; i < 7; i++) { const u = (i + 0.5) / 7, y = -H * (1 - (1 - u) ** 2.2); solid.push(paint(box(13, H + y + 9, 16, e * (gap + 5), (y - H) / 2 + 1.5, 16 + i * 16), i % 2 ? s : d)); glow.push(paint(box(0.4, 0.5, 13, e * (gap - 1.8), y + 5.2, 16 + i * 16), '#ffe0a0')); }
    }
    const g = this._stand({ ...p, y: H }, solid, { glow, k: 0.3, rough: 0.85, bright: 1.3 }); g.userData.landmark = 'trocadero'; if (f) { this.mists = [[f.s1 - 6, 12]]; this.jets = [0, 1, 2, 3].flatMap((i) => [-1, 1].map((e) => ({ s: lip + 22 + i * 24, lat: e * (T.half + 7), e }))); }
    // The tower, one foot on each bank's quays, the finish in sight of its arch.
    const tall = 322, q = this._out(L + 138), iron = this._lattice(tall, '#a8713f', '#c48a50', 0.235), t = new THREE.Mesh(join(iron), clearer(this._std('#ffffff', { vertexColors: true, flatShading: true, roughness: 0.55, metalness: 0.25, emissive: '#ff9a3c', emissiveIntensity: 0.16 }), 0.07)); t.position.set(q.x, 3, q.z); t.rotation.y = q.yaw; t.userData.quiet = true; t.userData.landmark = 'eiffel'; this.world.scene.add(t); this.keep(t, { center: q, radius: 1400 });
    const w = tall * 0.235, pads = []; for (const x of [-1, 1]) for (const z of [-1, 1]) pads.push(paint(box(w * 0.42, 9, w * 0.42, x * w * 0.85, 1, z * w * 0.85), s), paint(box(w * 0.46, 1, w * 0.46, x * w * 0.85, 5.6, z * w * 0.85), d)); this._stand(q, pads, { k: 0.2 });
    const a = t.geometry.attributes.position, pts = []; for (let i = 0; i < 460; i++) { const k = Math.floor(this.rand() * a.count); pts.push(a.getX(k), a.getY(k), a.getZ(k)); } const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const stars = new THREE.Points(G, new THREE.ShaderMaterial({ uniforms: { uTime: this.world.uniforms.uTime }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'uniform float uTime; varying float vA; void main() { float h = fract(sin(dot(position.xyz, vec3(12.9, 78.2, 37.7))) * 43758.5); vA = pow(max(0.0, sin(uTime * (2.0 + 4.0 * h) + h * 40.0)), 8.0); vec4 v = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * v; gl_PointSize = clamp(2600.0 / -v.z, 2.0, 8.0); }', fragmentShader: 'varying float vA; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vec3(1.6, 1.35, 0.9) * vA * (1.0 - smoothstep(0.1, 1.0, d)), 1.0); }' })); stars.position.copy(t.position); stars.rotation.y = q.yaw; stars.frustumCulled = false; this.world.scene.add(stars); this.keep(stars, { center: q, radius: 1100 });
    this._archBridge(L + 560, { k: 0.2 }); this.rockets = { s: L + 330, next: 0 };
  },

  // ---- Venice ----
  /** One front of a palace on the canal: pointed windows with white tracery, shutters, a water door. White, so that every house gets its own colour. */
  _palazzo(kind) {
    const { rand } = this; return canvasTexture(128, 128, (c, W, H) => {
      c.fillStyle = '#ffffff'; c.fillRect(0, 0, W, H); for (let i = 0; i < 46; i++) { c.fillStyle = `rgba(120,90,70,${0.03 + rand() * 0.07})`; c.fillRect(rand() * W, rand() * H, 8 + rand() * 30, 4 + rand() * 18); }
      const win = (x, y, w, h) => { const shape = (g) => { c.beginPath(); c.moveTo(x - g, y + h); c.lineTo(x - g, y + w * 0.5); c.quadraticCurveTo(x - g, y + w * 0.1, x + w / 2, y - w * 0.35 - g); c.quadraticCurveTo(x + w + g, y + w * 0.1, x + w + g, y + w * 0.5); c.lineTo(x + w + g, y + h); c.closePath(); c.fill(); }; c.fillStyle = '#fffdf6'; shape(2.4); c.fillStyle = rand() < 0.18 ? '#d9a860' : '#4a4642'; shape(0); };
      for (const y of [14, 54]) { c.fillStyle = '#efe6d6'; c.fillRect(0, y + 30, W, 3); if (kind) { for (let i = 0; i < 5; i++) win(34 + i * 12.5, y, 9, 26); win(8, y, 11, 26); win(109, y, 11, 26); c.fillStyle = '#f8f2e4'; for (let i = 0; i < 20; i++) c.fillRect(32 + i * 3.3, y + 21, 1.4, 8); } else for (const x of [10, 40, 76, 106]) { win(x, y, 11, 26); c.fillStyle = '#4d7a5e'; c.fillRect(x - 7, y + 6, 5, 20); c.fillRect(x + 13, y + 6, 5, 20); } }
      c.fillStyle = '#e4d9c6'; c.fillRect(0, 92, W, 36); c.fillStyle = '#3a3a3a'; for (const x of kind ? [14, 46, 64, 82, 104] : [18, 56, 98]) { c.beginPath(); c.arc(x + 6, 106, 6, Math.PI, 0); c.rect(x, 106, 12, 22); c.fill(); } c.fillStyle = 'rgba(70,100,80,.55)'; c.fillRect(0, 120, W, 8);
    });
  },
  _tiles() { return join([paint(new THREE.CylinderGeometry(0.34, 0.76, 1, 4).rotateY(Math.PI / 4).translate(0, 0.5, 0), '#c06a44'), paint(box(1.05, 0.12, 1.06, 0, 0, 0), '#f1e8d8'), ...[[-0.3, 0.2], [0.34, -0.15]].flatMap(([x, z]) => [paint(box(0.06, 1.1, 0.08, x, 0.8, z), '#e8d8c0'), paint(new THREE.CylinderGeometry(0.07, 0.035, 0.5, 6).translate(x, 1.5, z), '#b5603f')])]); },
  /** The Grand Canal: palaces at the edge of the water, small white bridges, and on the first stretch a tower that has seen better days. */
  _canals(a, b) {
    const last = b > this.track.length - 5, n = this.told.canals;
    this._fronts(a, b, { rows: [[last ? 36 : 25, 1], [last ? 56 : 46, 1.3]], wide: 17, deep: 15, tall: [14, 21], maps: [this.pal0 ||= this._palazzo(0), this.pal1 ||= this._palazzo(1)], tones: ['#f2b79a', '#f0c98e', '#e8a08a', '#f6e3c0', '#e3b08c', '#f4cdb8', '#dd9478'], roof: this._tiles(), top: 3.6, skip: last ? 0.12 : 0.07, k: 0.45 }); if (last) return;
    for (const f of n === 1 ? [0.28, 0.8] : [0.5]) { const s = this._free(lerp(a, b, f)); if (s !== null) this._archBridge(s, { light: '#f4eee0', dark: '#dfd4bf', high: 13.5, statues: false }); }
    const p = this._spot(lerp(a, b, 0.58), n === 1 ? -1 : 1, 82, 14, false); if (p) this._stand({ ...p, y: p.y }, this._campanile(62, '#b8674a'), { k: 0.25, turn: 0.4 });
  },
  _campanile(H = 98, brick = '#b5563c') {
    const w = H * 0.125, out = [paint(box(w, H * 0.6, w, 0, H * 0.3, 0), brick), paint(box(w * 1.12, H * 0.02, w * 1.12, 0, H * 0.6, 0), '#f1e8d8'), paint(box(w * 0.98, H * 0.12, w * 0.98, 0, H * 0.67, 0), '#3d3a3c'), paint(box(w * 1.14, H * 0.02, w * 1.14, 0, H * 0.74, 0), '#f1e8d8'), paint(box(w * 0.94, H * 0.09, w * 0.94, 0, H * 0.795, 0), brick), paint(new THREE.ConeGeometry(w * 0.68, H * 0.19, 4).rotateY(Math.PI / 4).translate(0, H * 0.93, 0), '#6f9a86'), paint(ball(w * 0.09, 0, H * 1.035, 0, 1.6, 8), '#f0bc4e')];
    for (const e of [-1, 1]) for (let i = 0; i < 5; i++) { const x = (i / 4 - 0.5) * w * 0.9; out.push(paint(box(w * 0.07, H * 0.13, w * 0.07, x, H * 0.67, e * w * 0.5), '#f1e8d8'), paint(box(w * 0.07, H * 0.13, w * 0.07, e * w * 0.5, H * 0.67, x), '#f1e8d8'), paint(box(w * 0.05, H * 0.56, w * 0.03, x, H * 0.3, e * w * 0.51), '#9c4630'), paint(box(w * 0.03, H * 0.56, w * 0.05, e * w * 0.51, H * 0.3, x), '#9c4630')); } return out;
  },
  /** Out in the lagoon: painted fishermen's houses, cypresses, and the leaning tower of Burano. */
  _lagoon(a, b) {
    const { rand } = this, homes = [], tops = [], trees = [];
    for (let s = a + 8; s < b - 4; s += 10.2) for (const side of [-1, 1]) {
      const roll = rand(), p = this._spot(s, side, 31 + rand() * 2, 8, false); if (!p) continue; const ry = p.yaw + Math.PI / 2;
      if (roll < 0.8) { const h = 8.5 + rand() * 4; homes.push({ m: mat(p.x, p.y - 1.5, p.z, ry, 10, h, 9), c: C(['#f2603f', '#2f8fd0', '#ffc43a', '#58b15a', '#e8558e', '#8a5ac0', '#ff8f35', '#37b5ae', '#f4ead0'][Math.floor(rand() * 9)]) }); tops.push({ m: mat(p.x, p.y - 1.5 + h, p.z, ry, 10, 2.6, 9) }); } else for (let i = 0; i < 2; i++) trees.push({ m: mat(p.x + i * 3, p.y - 0.5, p.z + i * 2, 0, 1.5 + rand() * 0.8) });
      if (rand() < 0.35) { const q = this._spot(s, side, 48 + rand() * 14, 8, false); if (q) trees.push({ m: mat(q.x, q.y - 3, q.z, 0, 2 + rand() * 1.2) }); }
    }
    const wall = canvasTexture(64, 64, (c, W, H) => { c.fillStyle = '#ffffff'; c.fillRect(0, 0, W, H); for (const y of [8, 36]) for (const x of [8, 42]) { c.fillStyle = '#fbfbf4'; c.fillRect(x - 2, y - 2, 18, 20); c.fillStyle = '#39424c'; c.fillRect(x, y, 14, 16); c.fillStyle = '#2f6b4a'; c.fillRect(x - 5, y, 5, 16); c.fillRect(x + 14, y, 5, 16); } c.fillStyle = '#4a3a30'; c.fillRect(26, 40, 12, 24); });
    this.add(box(1, 1, 1, 0, 0.5, 0), clearer(this._std('#ffffff', { map: wall, roughness: 0.85 }), 0.5), homes); this.add(join([paint(gable(1.1, 1, 1.06).rotateY(Math.PI / 2), '#c06a44'), paint(box(0.08, 1, 0.12, -0.28, 0.9, 0.1), '#f4ead8')]), clearer(this._std('#ffffff', { vertexColors: true, flatShading: true }), 0.5), tops);
    this.add(join([paint(cyl(0.12, 0.16, 1, 5, 0, 0.5, 0), '#5a4638'), paint(new THREE.SphereGeometry(1, 7, 7).scale(0.72, 3.4, 0.72).translate(0, 4, 0), '#3f6242', (y) => 0.66 + 0.07 * y)]), clearer(this._std('#ffffff', { vertexColors: true, flatShading: true, roughness: 0.95 }), 0.6), trees);
    const p = this._spot(lerp(a, b, 0.55), -1, 62, 12, false); if (p) this._stand({ ...p, y: p.y - 1 }, this._campanile(52, '#b8674a').map((g) => g.rotateZ(0.075)), { k: 0.25, turn: 0.3 });
  },
  /** The white bridge with its shops: over the lip at the end, where everything behind it drops away. */
  _rialto(p, y, half) {
    const white = '#f6f0e2', grey = '#dccfb8', X = half + 15, solid = [], glow = [], N = 28, rise = (u) => 16.5 - 4.5 * Math.abs(u) ** 1.5, under = (u) => 12.5 * Math.sqrt(1 - u * u * 0.93);
    for (let i = 0; i < N; i++) { const u = ((i + 0.5) / N) * 2 - 1, w = (X * 2) / N + 0.1, a = under(u), b = rise(u); solid.push(paint(box(w, b - a, 20, u * X, (a + b) / 2, 0), i % 2 ? white : grey), paint(box(w, 1.1, 0.6, u * X, b + 0.9, 10), white), paint(box(w, 1.1, 0.6, u * X, b + 0.9, -10), white)); }
    for (let i = -6; i <= 6; i++) { const u = i / 7.6, b = rise(u), mid = !i, w = X / 7.6 - 0.15, h = mid ? 10 : 6.6; for (const z of [-6.4, 6.4]) { if (mid) { solid.push(paint(box(1.1, h, 3.2, u * X - w / 2, b + h / 2, z), white), paint(box(1.1, h, 3.2, u * X + w / 2, b + h / 2, z), white)); } else solid.push(paint(box(w, h, 3.2, u * X, b + h / 2, z), white), paint(box(w * 0.56, h * 0.58, 3.5, u * X, b + h * 0.3, z), '#4c463f'), paint(new THREE.CylinderGeometry(w * 0.28, w * 0.28, 3.5, 12).rotateX(Math.PI / 2).translate(u * X, b + h * 0.59, z), '#4c463f')); solid.push(paint(box(w + 0.3, 0.6, 4, u * X, b + h, z), grey)); } if (mid) solid.push(paint(box(w + 2, 1, 16.6, 0, b + h + 0.4, 0), grey), paint(gable(w + 2.4, 4, 17, 0, b + h + 0.9, 0), white)); else { solid.push(paint(gable(4.4, 1.7, w).rotateY(Math.PI / 2).translate(u * X, b + h + 0.3, 6.4), '#c06a44'), paint(gable(4.4, 1.7, w).rotateY(Math.PI / 2).translate(u * X, b + h + 0.3, -6.4), '#c06a44')); glow.push(paint(ball(0.4, u * X, b + 3, -8.4, 1.2, 7), '#ffd08a')); } }
    for (const e of [-1, 1]) solid.push(paint(box(34, y + 22, 21, e * (X + 15), 10 - (y + 22) / 2, 0), grey), paint(box(36, 1, 23, e * (X + 15), 10.4, 0), white)); return this._stand({ ...p, y }, solid, { glow, k: 0.3, rough: 0.8, bright: 1.4, warm: '#3a2614' });
  },
  /** Over the lip under the Rialto and into the basin: the Doge's palace, the basilica and the bell tower on one hand, the Salute on the other. */
  _sanmarco() {
    const T = this.track, f = T.falls.at(-1), L = T.length, lip = f ? f.s0 : L - 700, H = f ? f.top : 0, p = T.at(lip - 12, 0, {}), white = '#f6f0e2', { rand } = this;
    const g = this._rialto(p, H, T.half); g.userData.landmark = 'rialto'; this._sign('VENEZIA', p, H + 14.4, -10.5, 17, 2.2, '#ffe2a0', '#7a2420'); if (f) this.mists = [[f.s1 - 6, 14]];
    // Two columns where the piazza meets the water.
    for (const e of [-1, 1]) this._stand({ ...this._out(L + 84, e * (T.half + 20)), y: 1 }, [paint(box(8, 2, 8, 0, 1, 0), white), paint(box(6, 2, 6, 0, 3, 0), '#dccfb8'), paint(cyl(1.7, 2.1, 27, 14, 0, 17, 0), '#a98a86'), paint(box(5, 2.4, 5, 0, 31.5, 0), white), ...(e < 0 ? [paint(box(5.6, 2, 1.8, 0, 35, 0), '#d8a23c'), paint(ball(1.3, 2.9, 36.3, 0, 1.1, 8), '#d8a23c'), paint(box(0.4, 3.6, 3.8, -0.6, 37.2, 0), '#e8ba56'), ...[-2, 2].flatMap((x) => [-0.6, 0.6].map((z) => paint(box(0.6, 1.8, 0.6, x, 33.4, z), '#d8a23c')))] : [paint(cyl(0.7, 1.1, 4, 8, 0, 34.6, 0), white), paint(ball(0.75, 0, 37.3, 0, 1.15, 8), white), paint(bar([1.5, 32.6, 0], [1.5, 39, 0], 0.14, 4), '#d8a23c')])], { k: 0.2 });
    // The palace, pink above two rows of arches.
    const P = [paint(box(76, 13, 62, 0, 20.5, 0), '#f0bfa8'), paint(box(72, 14, 58, 0, 7, 0), '#54483f'), paint(box(77, 0.9, 63, 0, 13.9, 0), white), paint(box(77, 0.9, 63, 0, 7.2, 0), white), paint(box(77, 0.8, 63, 0, 27, 0), white)];
    for (const [W, D, turn] of [[76, 62, 0], [62, 76, Math.PI / 2]]) for (const e of [-1, 1]) { const put = (q) => P.push(q.rotateY(turn)), n = Math.round(W / 4.2); for (let i = 0; i <= n; i++) { const x = (i / n - 0.5) * W; put(paint(cyl(0.55, 0.65, 6.6, 7, x, 3.5, (e * D) / 2), white)); if (i < n) put(paint(new THREE.TorusGeometry(W / n / 2, 0.4, 4, 8, Math.PI).translate(x + W / n / 2, 5.4, (e * D) / 2), white)); for (const q of [0, 0.5]) if (i + q <= n) put(paint(cyl(0.28, 0.32, 5.6, 6, x + (q * W) / n, 10.6, (e * D) / 2), white)); if (i % 1 === 0) put(paint(cone(0.7, 2.6, 4, x, 28.6, (e * D) / 2), white)); } for (let i = 0; i < 6; i++) { const x = ((i + 0.5) / 6 - 0.5) * W; put(paint(box(4.2, 6, 0.5, x, 19.6, (e * D) / 2), '#4c4642')); put(paint(gable(4.2, 3, 0.5, x, 22.6, (e * D) / 2), '#4c4642')); } }
    this._stand({ ...this._out(L + 190, -(T.half + 76)), y: 1.5 }, P, { k: 0.18, scale: 1.1 });
    const dome2 = (r, x, z, y) => [paint(cyl(r, r, 5, 16, x, y, z), white), paint(dome(scaled(ONION, r * 1.06, r * 1.15), 18, x, y + 2, z), '#93a8a4'), paint(ball(r * 0.14, x, y + 2 + r * 2.2, z, 1, 7), '#f0bc4e'), paint(box(0.35, 3, 0.35, x, y + 4 + r * 2.2, z), '#f0bc4e')], B = [paint(box(54, 20, 46, 0, 10, 0), '#efe2c8'), ...dome2(9, 0, 0, 23), ...dome2(6.5, 17, 0, 22), ...dome2(6.5, -17, 0, 22), ...dome2(6.5, 0, 15, 22), ...dome2(6.5, 0, -15, 22)]; for (const e of [-1, 1]) for (let i = -2; i <= 2; i++) B.push(paint(new THREE.CylinderGeometry(4.3, 4.3, 1, 14, 1, false, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2).translate(i * 10.4, 9, e * 23.2), i ? '#4a6f9a' : '#d8a23c'), paint(new THREE.TorusGeometry(4.6, 0.7, 5, 14, Math.PI).translate(i * 10.4, 9, e * 23.5), white), paint(box(7.4, 9, 1, i * 10.4, 4.5, e * 23.2), '#57473e'), paint(gable(8, 5, 1, i * 10.4, 18.6, e * 22.8), '#f0bc4e')); this._stand({ ...this._out(L + 296, -(T.half + 108)), y: 1.5 }, B, { k: 0.14, flat: false, scale: 1.35, turn: 0.5 });
    const tower = this._stand({ ...this._out(L + 300, -(T.half + 46)), y: 1.5 }, this._campanile(104), { k: 0.1, scale: 1.2 }); tower.userData.landmark = 'sanmarco';
    // Santa Maria della Salute.
    const S = [paint(cyl(25, 25, 17, 8, 0, 8.5, 0), white), paint(cyl(26, 26, 1.2, 8, 0, 17.4, 0), '#dccfb8'), paint(cyl(14.5, 14.5, 12, 24, 0, 23, 0), white), paint(dome(scaled(ONION, 15, 11), 26, 0, 28.4, 0), '#a9b6b4'), paint(cyl(2.8, 3.2, 6, 10, 0, 50, 0), white), paint(dome(scaled(ONION, 3.2, 3.4), 10, 0, 52.6, 0), '#a9b6b4'), paint(box(0.5, 4, 0.5, 0, 60.5, 0), '#f0bc4e'), paint(cyl(8.5, 8.5, 13, 16, 0, 22, -27), white), paint(dome(scaled(ONION, 9, 7), 18, 0, 28, -27), '#a9b6b4')];
    for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283 + Math.PI / 8; S.push(paint(new THREE.TorusGeometry(3.3, 1.5, 6, 12).rotateY(Math.PI / 2).translate(0, 21, 18.6).rotateY(a), white), paint(box(8, 11, 1, 0, 6.5, 23.4).rotateY(a + Math.PI / 8), '#58504a'), paint(box(3, 15, 1.4, 5.6, 8, 23.6).rotateY(a + Math.PI / 8), white)); } for (let i = 0; i < 16; i++) S.push(paint(box(2.2, 6, 0.6, 0, 23.4, 14.5).rotateY((i / 16) * 6.283), '#58504a')); for (const x of [-9, 9]) S.push(paint(box(5, 34, 5, x, 17, -38), white), paint(dome(scaled(ONION, 2.8, 3.4), 10, x, 34, -38), '#a9b6b4'));
    this._stand({ ...this._out(L + 232, T.half + 78), y: 1.5 }, S, { k: 0.16, flat: false, scale: 1.45, turn: 0.4 });
    // San Giorgio on its island, straight ahead across the water.
    const o = this._out(L + 690, 20), I = [paint(box(150, 7, 70, 0, 0, 0), '#d9cbb0'), paint(box(26, 26, 44, 0, 15, 0), '#d88c68'), paint(gable(28, 9, 46, 0, 28, 0), '#c06a44'), paint(box(24, 24, 4, 0, 14, -23), white), paint(gable(27, 7, 4.4, 0, 26, -23), white), paint(cyl(7.5, 7.5, 8, 16, 0, 39, 8), white), paint(dome(scaled(ONION, 8, 7), 18, 0, 42, 8), '#a9b6b4'), paint(box(44, 15, 26, 38, 9, 4), '#e6a07e'), paint(box(44, 15, 26, -40, 9, 4), '#e8b48e')]; for (const x of [-9, -3, 3, 9]) I.push(paint(cyl(1.2, 1.3, 21, 9, x, 13, -25.6), white)); I.push(...this._campanile(64, '#b5563c').map((q) => q.translate(-27, 2, 16))); this._stand(o, I, { k: 0.06, scale: 2.1 });
    this.confetti = L;
  },

  // ---- Niagara ----
  /** Hills in the colours of October. */
  _maples(a, b) {
    const { rand } = this, trees = [], firs = []; for (const side of [-1, 1]) this._range(a, b, side, { off: 42, deep: 180, high: (s) => this._wander(s, 16, 48, side * 4), tones: ['#8a8a4c', '#a8763a', '#b8602f'], steep: 0.32, rough: 0.9, strata: 0.3, step: 18 });
    for (let s = a + 8; s < b; s += 6.5) for (const side of [-1, 1]) { const near = rand() < 0.5, p = this._spot(s + rand() * 6, side, near ? 30 + rand() * 13 : 50 + rand() * 62, 7, false), tone = rand(), k = rand(); if (!p || tone > 0.94) continue; const up = near ? p.y : p.y * 0.8 + this._wander(s, 16, 48, side * 4) * 0.5; if (!near && up > 60) continue; (k < 0.12 ? firs : trees).push({ m: mat(p.x, near ? p.y + 0.4 : up, p.z, rand() * 6, 2.1 + k * 1.9), c: C(['#e2492c', '#f08a2c', '#f6b73c', '#c93a34', '#f0a044', '#b7b04a'][Math.floor(tone * 6.3) % 6]) }); }
    this.add(join([paint(cyl(0.17, 0.27, 3, 5, 0, 1, 0), '#5f4a40'), ...[[0, 4.3, 0, 1.9], [1.3, 3.6, 0.4, 1.35], [-1.1, 3.7, -0.6, 1.4]].map(([x, y, z, r]) => paint(new THREE.IcosahedronGeometry(r, r > 1.5 ? 1 : 0).scale(1, 0.95, 1).translate(x, y, z), '#ffffff', (q) => 0.38 + 0.11 * q))]), clearer(this._std('#ffffff', { vertexColors: true, flatShading: true, roughness: 0.92 }), 0.6), trees);
    this.add(join([[1.5, 3, 2.4], [1.1, 2.6, 4.1], [0.7, 2.2, 5.6]].map(([r, h, y]) => paint(cone(r, h, 7, 0, y, 0), '#3b6650', (q) => 0.6 + 0.08 * q))), clearer(this._std('#ffffff', { vertexColors: true, flatShading: true, roughness: 0.95 }), 0.6), firs);
  },
  /** The ship canal: long grey walls with their gates folded open, towers, a lift bridge, and a lake freighter waiting its turn. */
  _locks(a, b) {
    const walls = [], gates = [], lamps = [], huts = [], grey = '#a9aeab'; let i = 0;
    for (let s = a + 50; s < b - 20; s += 62, i++) for (const side of [-1, 1]) { const p = this._spot(s, side, 15, 5, false); if (!p) continue; const ry = p.yaw + Math.PI / 2; walls.push({ m: mat(p.x, p.y - 4, p.z, ry, 1, 1, 1) }); lamps.push({ m: mat(p.x, p.y + 6, p.z, 0, 1), c: C(i % 2 ? '#48ff9a' : '#ff5a48', 1.7) }); if (i % 3 === 1) gates.push({ m: mat(p.x, p.y, p.z, p.yaw + side * -0.35) }); if (i % 3 === 0) { const q = this._spot(s + 20, side, 27, 6, false); if (q) huts.push({ m: mat(q.x, q.y, q.z, q.yaw + side * Math.PI / 2) }); } }
    const std = (o) => clearer(this._std('#ffffff', { vertexColors: true, roughness: 0.85, ...o }), 0.5), bits = [paint(box(50, 8.4, 5, 0, 4, 0), grey), paint(box(50.6, 0.5, 6, 0, 8.3, 0), '#d8c23c')]; for (let x = -22; x <= 22; x += 7.3) bits.push(paint(box(1.3, 8, 5.7, x, 3.8, 0), '#8d9391')); for (const z of [-2.4, 2.4]) bits.push(paint(box(50, 0.12, 0.12, 0, 9.6, z), '#e8ecec')); this.add(join(bits), std(), walls);
    const leaf = []; for (let k = 0; k < 6; k++) leaf.push(paint(box(1.4, 0.7, 19, 0, k * 2.2 - 1, 0), '#3d6f63')); leaf.push(paint(box(0.7, 13, 19, 0, 5, 0), '#4f8a78'), paint(box(2, 0.4, 19.4, 0, 11.8, 0), '#d8c23c'), paint(cyl(1, 1, 15, 8, 0, 5, 9.6), '#2f4f48')); this.add(join(leaf), std({ metalness: 0.3 }), gates); this.add(ball(0.7, 0, 0, 0, 1, 8), new THREE.MeshBasicMaterial(), lamps);
    this.add(join([paint(box(6.4, 11, 6.4, 0, 5, 0), '#d9d3c4'), paint(box(8, 3.6, 8, 0, 12.2, 0), '#45606c'), paint(box(8.8, 0.6, 8.8, 0, 14.3, 0), '#b8442f'), paint(box(8.1, 0.5, 8.1, 0, 10.6, 0), '#f1ede2')]), std(), huts);
    // The lift bridge, its span wound up out of the way.
    const s = this._free(lerp(a, b, 0.36)), T = this.track; if (s !== null) { const p = T.at(s, 0, {}), x = T.half + 12, st = '#5e7f74', out = []; for (const e of [-1, 1]) { for (const q of [-5, 5]) for (const z of [-4.4, 4.4]) out.push(paint(box(1.1, 46, 1.1, e * x + q, 20, z), st)); for (let y = 2; y < 42; y += 8) for (const z of [-4.4, 4.4]) out.push(paint(bar([e * x - 5, y, z], [e * x + 5, y + 8, z], 0.3, 4), st), paint(bar([e * x + 5, y, z], [e * x - 5, y + 8, z], 0.3, 4), st)); out.push(paint(box(13, 2, 11, e * x, 43, 0), '#4a675e'), paint(new THREE.CylinderGeometry(3, 3, 1.4, 16).rotateX(Math.PI / 2).translate(e * x, 46, 0), '#39443f'), paint(box(7, 8, 3, e * x, 12, 0), '#c9ccc6')); } out.push(paint(box(x * 2 - 10, 1.5, 10, 0, 24, 0), '#4a5552')); for (const z of [-4.6, 4.6]) { out.push(paint(box(x * 2 - 10, 0.8, 0.8, 0, 31, z), st)); for (let i = 0; i < 10; i++) { const u = -x + 5 + ((x * 2 - 10) * i) / 10, w = (x * 2 - 10) / 10; out.push(paint(bar([u, i % 2 ? 31 : 24.6, z], [u + w, i % 2 ? 24.6 : 31, z], 0.35, 4), st)); } } this._stand({ ...p, y: p.y }, out, { k: 0.4, metal: 0.3, glow: [-1, 1].map((e) => paint(ball(0.9, e * 9, 22.4, -5, 1, 8), '#ffcf5a')) }); }
    const q = this._spot(lerp(a, b, 0.72), 1, 62, 22, false); if (q) { const red = '#8f3528', out = [paint(box(20, 15, 150, 0, 5, 0), red), paint(box(20.3, 1, 150, 0, 12.6, 0), '#e9e4d6'), paint(new THREE.CylinderGeometry(10, 10, 15, 14).translate(0, 5, -75), red), paint(box(20, 13, 15, 0, 18.5, -62), '#f4f1e6'), paint(box(23, 3.4, 6, 0, 26.5, -62), '#f4f1e6'), paint(box(21, 1.6, 6.3, 0, 26.6, -62), '#3a4a58'), paint(box(20, 15, 16, 0, 19, 62), '#f4f1e6'), paint(cyl(3, 3.4, 11, 12, 0, 31, 64), red), paint(cyl(3.1, 3.1, 2, 12, 0, 33, 64), '#26292e')]; for (let z = -45; z < 50; z += 11) out.push(paint(box(14, 1.5, 8, 0, 13.5, z), '#6f2b22')); this._stand({ ...q, y: q.y + 1 }, out, { k: 0.3, turn: 0 }); }
  },
  /** Over the brink, through the gorge below, and up to the foot of the Horseshoe itself, with the American Falls on the left hand. */
  _niagara() {
    const T = this.track, f = T.falls.at(-1), L = T.length, lip = f ? f.s0 : L - 700, H = f ? f.top : 0, gap = T.half + 9, at = (d, lat) => { const e = this._out(L + d, lat); return [e.x, e.z]; };
    // Water going over on both sides of the way down, and a lookout across it.
    const p = T.at(lip, 0, {}); for (const e of [-1, 1]) { const line = []; for (let i = 0; i <= 12; i++) { const q = T.at(lip + 3 - 0.0016 * (i * 13) ** 2 * 1.2, e * (gap + 9 + i * 13), {}); line.push([q.x, q.z]); } if (f) this._sheet(e > 0 ? line : line.reverse(), H + 1, { bulge: 9, k: 0.3 }); }
    const solid = [], steel = '#5d6f78'; for (const e of [-1, 1]) solid.push(paint(box(10, H + 26, 12, e * (gap + 3), 20 - (H + 26) / 2, 0), '#8b8475'), paint(box(13, 1, 15, e * (gap + 3), 20.4, 0), '#c9c2b0'), paint(box(7, 5, 7, e * (gap + 3), 24, 0), '#e6e0d0'), paint(new THREE.ConeGeometry(6.4, 4, 4).rotateY(Math.PI / 4).translate(e * (gap + 3), 28.4, 0), '#4f8a78')); solid.push(paint(box(gap * 2, 1, 7, 0, 18.4, 0), '#c9c2b0')); for (const z of [-3.4, 3.4]) { solid.push(paint(box(gap * 2, 0.5, 0.4, 0, 20.4, z), steel)); for (let x = -gap; x < gap; x += 6) solid.push(paint(bar([x, 18, z], [x + 3, 14.6, z], 0.24, 4), steel), paint(bar([x + 3, 14.6, z], [x + 6, 18, z], 0.24, 4), steel), paint(box(0.24, 2, 0.24, x, 19.4, z), steel)); solid.push(paint(box(gap * 2, 0.5, 0.5, 0, 14.5, z), steel)); }
    this._stand({ ...p, y: H }, solid, { k: 0.3, glow: [-1, 1].map((e) => paint(ball(0.9, e * (gap - 4), 21.4, -3, 1, 8), '#ffe2a0')) }).userData.landmark = 'brink'; this._sign('NIAGARA FALLS', p, H + 16.6, -3.9, gap * 0.95, 3, '#f4fbff', '#1f5a6c');
    // The gorge.
    const rock = (c, u, i) => c.set(u > 0.9 ? '#8a7a3c' : u > 0.72 ? '#a89c86' : Math.floor(u * 9 + (i % 3) * 0.1) % 2 ? '#7d7466' : '#8f8676'); for (const side of [-1, 1]) this._range(lip + 20, T.last - 110, side, { off: 46, deep: 130, high: (s) => this._wander(s, 50, 66, side), cross: [[0, 0], [0.16, 0.3], [0.22, 0.72], [0.3, 0.78], [0.34, 1], [0.62, 0.98], [1, 0]], tint: rock, rough: 0.9, strata: 1, k: 0.35, step: 14 });
    // The rim of the falls themselves, as [metres past the finish, metres right]. Two gaps are rock: Goat Island, and the Canadian side.
    const top = 112, curve = (pts, n) => { const c = new THREE.CatmullRomCurve3(pts.map(([d, lat]) => new THREE.Vector3(d, 0, lat))), out = []; for (let i = 0; i <= n; i++) { const q = c.getPoint(i / n); out.push(at(q.x, q.z)); } return out; };
    const shoe = curve([[428, -172], [520, -168], [600, -110], [636, -20], [630, 72], [572, 150], [488, 186], [404, 184]], 60), american = curve([[96, -186], [190, -196], [290, -204], [356, -208]], 26);
    const main = this._sheet(shoe, top, { bulge: 13, k: 0.08, repeat: 30, radius: 1500 }); main.userData.landmark = 'niagara'; this._sheet(american, top - 4, { bulge: 7, k: 0.12, repeat: 24, radius: 1200 });
    const cliff = []; const block = (d, lat, w, h, deep, tone) => cliff.push([d, lat, w, h, deep, tone]); for (let i = 0; i < 5; i++) block(366 + i * 15, -214 + i * 9, 26, top + 2 + 3 * hash(i, 1), 40, i); for (let i = 0; i < 6; i++) block(396 - i * 22, 200 + 5 * i, 34, top + 3 + 3 * hash(i, 2), 54, i + 2); const o = this._out(L + 400), yaw = o.yaw, rocks = cliff.flatMap(([d, lat, w, h, deep, k]) => [0, 1, 2, 3].map((j) => paint(new THREE.CylinderGeometry(w * (0.62 - j * 0.03 + (j % 2) * 0.05), w * 0.64, h / 4, 7).rotateY(k + j).translate(-lat, (h * (j + 0.5)) / 4 - 2, d - 400), ['#6f675b', '#8d8474', '#7b7263', '#a59a84'][j]))); this._stand({ ...o, y: 0, yaw }, rocks, { k: 0.12, rough: 0.95 });
    // Above it the river comes down in rapids, and the trees of both shores.
    const pos = [], uv = [], add = (d, lat, y, v) => { const [x, z] = at(d, lat); pos.push(x, y, z); uv.push(lat / 40, v); }; for (const [x0, x1, d0, d1] of [[-176, 190, 402, 900]]) for (let i = 0; i < 12; i++) { const u0 = lerp(x0, x1, i / 12), u1 = lerp(x0, x1, (i + 1) / 12), edge = (u) => d0 + 232 * Math.sqrt(Math.max(0, 1 - ((u - 5) / 184) ** 4)); for (const [d, lat, v] of [[edge(u0), u0, 0], [edge(u1), u1, 0], [d1, u0 * 1.6, 3], [edge(u1), u1, 0], [d1, u1 * 1.6, 3], [d1, u0 * 1.6, 3]]) add(d, lat, top + (v ? 16 : 0), v); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); const flow = new THREE.Mesh(g, clearer(new THREE.MeshBasicMaterial({ map: this._streaks(0.42), color: '#7cc4c0', side: THREE.DoubleSide }), 0.1)); flow.userData.quiet = true; this.world.scene.add(flow); this.keep(flow, { center: this._out(L + 650), radius: 1500 });
    const wood = []; for (let i = 0; i < 150; i++) { const e = i % 2 ? 1 : -1, d = 130 + this.rand() * 640, lat = e * (e > 0 ? 226 + this.rand() * 120 : 236 + this.rand() * 130), q = this._out(L + d, lat), k = 4 + this.rand() * 4; wood.push(paint(new THREE.IcosahedronGeometry(k, 0).translate(q.x - o.x, top + 2 + k * 0.5 + 14 * hash(i, 3), q.z - o.z), ['#e2492c', '#f08a2c', '#f6b73c', '#c93a34', '#7f8a44'][i % 5], (y) => 0.55 + 0.03 * clamp(y - top, 0, 16))); } this._stand({ x: o.x, y: 0, z: o.z, yaw: 0 }, wood, { k: 0.12, rough: 0.95 });
    for (const e of [-1, 1]) { const land = []; for (let i = 0; i < 9; i++) land.push(paint(cyl(64, 90, top + 4, 9, -e * (268 + 20 * hash(i, 5)), (top + 4) / 2 - 2, -300 + i * 88), i % 2 ? '#8a7a4a' : '#94703c')); this._stand({ ...o, y: 0 }, land, { k: 0.12, rough: 0.95 }); }
    // The tower and the hotels on the Canadian shore.
    const city = [], lit = []; city.push(paint(cyl(4, 9, 120, 12, 0, 60, 0), '#e6e0d2'), paint(cyl(14, 9, 8, 20, 0, 122, 0), '#d8c9a0'), paint(cyl(15, 15, 5, 20, 0, 128, 0), '#4b5a68'), paint(cyl(10, 15, 5, 20, 0, 133, 0), '#d8c9a0'), paint(cyl(0.6, 1.6, 34, 6, 0, 152, 0), '#e6e0d2')); lit.push(paint(cyl(15.2, 15.2, 1.2, 20, 0, 128.4, 0), '#ffe2a0')); for (let i = 0; i < 7; i++) { const h = 32 + 46 * hash(i, 7), x = -52 - i * 6 + 30 * hash(i, 8), z = -170 + i * 52; if (Math.abs(z) < 24) continue; city.push(paint(box(26, h, 18, x, h / 2, z), ['#d8d2c4', '#c4ccd2', '#e4d6c0'][i % 3])); for (let y = 6; y < h - 3; y += 6) city.push(paint(box(26.4, 2.2, 18.4, x, y, z), '#5b7288')); } this._stand({ ...this._out(L + 410, 292), y: top - 4 }, city, { glow: lit, k: 0.07 });
    // A rainbow in the spray.
    const R = 215, bands = ['#ff4a4a', '#ff9a3c', '#ffe65a', '#5ae07a', '#4ab4ff', '#7a5aff'], arc = new THREE.Mesh(join(bands.map((c, i) => paint(new THREE.RingGeometry(R - (i + 1) * 4, R - i * 4, 56, 1, 0, Math.PI), c))), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide, fog: false })), q = this._out(L + 392, 10); arc.position.set(q.x, -26, q.z); arc.rotation.y = q.yaw; arc.renderOrder = 4; this.world.scene.add(arc); this.keep(arc, { center: q, radius: 900 });
    if (f) this.mists = [[f.s1 - 6, 24]]; this.thunder = [...shoe.filter((_, i) => i % 6 === 3), ...american.filter((_, i) => i % 8 === 4)];
  },

  // ---- Grand Canyon ----
  /** Walls in steps, every layer in its own colour, a slope between each. */
  _terraces(a, b, { off = 36, deep = 210, lo = 90, hi = 165, k = 0.3 } = {}) { for (const side of [-1, 1]) this._range(a, b, side, { off, deep, high: (s) => this._wander(s, lo, hi, side * 3), cross: STEPS, tint: (c, u, i) => layer(c, u, 0.03 * Math.sin(i * 0.7)), rough: 0.55, strata: 0.85, step: 16, k }); },
  /** Stepped stone temples of the same layers, far back from the river. */
  _stoneTemples(a, b, every, lo, hi) {
    const { rand } = this, seg = 14, lists = [[], []]; for (let s = a + 40; s < b; s += every) for (const side of [-1, 1]) { if (rand() > 0.8) continue; const R = 70 + rand() * 75, p = this._spot(s + rand() * 50, side, R * 1.1 + 60 + rand() * 260, R, false); if (p) lists[Math.floor(rand() * 2)].push({ m: mat(p.x, -5, p.z, rand() * 6, R, lerp(lo, hi, rand()), R * (0.7 + rand() * 0.5)), c: C('#ffffff', 0.92 + rand() * 0.16) }); }
    lists.forEach((list, v) => {
      const pos = [], col = [], c = new THREE.Color(), at = (i, j) => { const q = (j / seg) * 6.2832, [r, y] = BUTTE[i], n = 1 + 0.16 * Math.sin(q * 3 + v * 2) + 0.1 * Math.sin(q * 5 + v) + 0.07 * (hash(j % seg, v) - 0.5); return [Math.cos(q) * r * n, y, Math.sin(q) * r * n]; };
      for (let i = 0; i + 1 < BUTTE.length; i++) for (let j = 0; j < seg; j++) { const [A, B, D, F] = [at(i, j), at(i, j + 1), at(i + 1, j), at(i + 1, j + 1)]; for (const t of [[A, D, B], [B, D, F]]) { layer(c, clamp((t[0][1] + t[1][1] + t[2][1]) / 3 + 0.05, 0, 1)); c.multiplyScalar(0.93 + 0.14 * hash(i + v, j)); for (const q of t) { pos.push(...q); col.push(c.r, c.g, c.b); } } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); this.add(g, clearer(this._std('#ffffff', { vertexColors: true, flatShading: true, roughness: 0.95 }), 0.25), list);
    });
  },
  /** Deep in the canyon, with a side stream falling over the first ledge here and there. */
  _gorge(a, b) {
    const last = b > this.track.length - 5; this._terraces(a, last ? this.track.falls.at(-1)?.s0 ?? b : b); if (last) return;
    for (let s = a + 260, e = 1; s < b - 120; s += 430, e = -e) this._sideFall(s, e);
  },
  /** Where the walls stand back and the temples show. */
  _temples(a, b) { this._terraces(a, b, { off: 38, deep: 90, lo: 24, hi: 44, k: 0.4 }); this._stoneTemples(a, b, 105, 120, 230); },
  /** A turquoise fall over the lowest cliff of `_terraces`: from its first ledge down its slope, wider at the foot. */
  _sideFall(s, side, { lo = 90, hi = 165, off = 36, deep = 210, wide = 6 } = {}) { const T = this.track; if (T.fallAt(s, 60, 60) || T.shortcutAt(s, side)) return; const line = [], y = T.heightAt(Math.min(s, T.last)), H = 0.235 * this._wander(s, lo, hi, side * 3), far = T.bank(s, side) + off + deep * 0.055; for (let i = 0; i <= 8; i++) { const q = T.at(s + (i - 4) * wide * 0.4, side * (far - 0.12 * (i - 4) ** 2), {}); line.push([q.x, q.z]); } this._sheet(side > 0 ? line.reverse() : line, y + H, { foot: y - 1, bulge: deep * 0.055, repeat: 9, k: 0.35, radius: 60, deepTone: '#3fc8bf' }); (this.drips ||= []).push({ s, lat: side * (T.bank(s, side) + 31), y }); },
  /** Through a natural arch, over Lava Falls, under the glass walk that hangs out over the river, towards the temples in the evening light. */
  _skywalk() {
    const T = this.track, f = T.falls.at(-1), L = T.length, lip = f ? f.s0 : L - 700, H = f ? f.top : 0, gap = T.half + 13, p = T.at(lip - 10, 0, {}), tone = ['#ad4a30', '#c9683f', '#d98b57', '#bd5a38', '#e6b685'], solid = [];
    for (let r = 0; r < 3; r++) for (let i = 0; i <= 26; i++) { const u = (i / 26) * Math.PI, c = Math.cos(u), k = 5.4 + 6 * c * c + 2.4 * hash(i, r), y = Math.sin(u) ** 0.66 * 30; solid.push(paint(new THREE.DodecahedronGeometry(k, 0).rotateY(i * 1.3).scale(1.1, 0.95, 1).translate(c * (gap + 7 + k * 0.3), y - 2, (r - 1) * 7), tone[(i + r * 2) % 5])); } for (const e of [-1, 1]) for (let j = 0; j < 6; j++) solid.push(paint(cyl(15 - j * 0.6, 17, (H + 20) / 6 + 0.4, 9).rotateY(j).translate(e * (gap + 15), 14 - ((j + 0.5) * (H + 20)) / 6, 0), tone[(j + 1) % 5]));
    this._stand({ ...p, y: H }, solid, { k: 0.3, rough: 0.95, warm: '#2e1408' }).userData.landmark = 'arch'; this._sign('GRAND CANYON', p, H + 20.4, -15.5, gap * 0.95, 3.6, '#ffe2b0', '#6b3324');
    this._terraces(lip - 20, T.last - 6, { off: 34, deep: 200, lo: 120, hi: 190, k: 0.22 }); for (const [s, e] of [[L - 330, -1], [L - 130, 1], [L + 210, -1]]) this._sideFall(s, e, { lo: 120, hi: 190, off: 34, deep: 200, wide: 9 });
    // The Skywalk: a horseshoe of glass from a pier of rock on the right bank.
    const y = 47, x0 = -(T.half + 62), q = this._out(L + 112), pier = []; for (let j = 0; j < 7; j++) pier.push(paint(cyl(30 - j * 1.1 - (j % 2) * 2.4, 32 - j, y / 7 + 0.5, 10).rotateY(j * 0.8).translate(x0 - 16, ((j + 0.5) * y) / 7 - 1, 0), tone[(j * 2) % 5])); pier.push(paint(box(30, 8, 26, x0 - 14, y + 4, 0), '#d9c8ac'), paint(box(33, 1.2, 30, x0 - 14, y + 8.4, 0), '#7a4a36'), paint(box(0.6, 5, 20, x0 + 1.2, y + 4, 0), '#4f6f84'));
    const R = 17, reach = 16 - R, v = (x, z) => new THREE.Vector3(x, 0, z), rail = (r, h, w, color, into) => { const pts = [v(x0, -r)]; for (let i = 0; i <= 18; i++) { const a = -Math.PI / 2 + (i / 18) * Math.PI; pts.push(v(reach + Math.cos(a) * r, Math.sin(a) * r)); } pts.push(v(x0, r)); for (let i = 0; i + 1 < pts.length; i++) { const A = pts[i], B = pts[i + 1], l = A.distanceTo(B); into.push(paint(box(w, h[1], l + 0.5, 0, h[0], 0).rotateY(Math.atan2(B.x - A.x, B.z - A.z)).translate((A.x + B.x) / 2, y, (A.z + B.z) / 2), color)); } };
    rail(R + 3.4, [0, 2.6], 1.6, '#e9edf0', pier); rail(R - 3.4, [0, 2.6], 1.6, '#e9edf0', pier); rail(R + 3.4, [4.2, 0.3], 0.4, '#f7fafc', pier); rail(R - 3.4, [4.2, 0.3], 0.4, '#f7fafc', pier); this._stand(q, pier, { k: 0.15, rough: 0.5 }).userData.landmark = 'skywalk';
    const glass = []; rail(R, [0.6, 0.3], 6, '#9fe6f4', glass); rail(R + 3.4, [2.6, 3], 0.14, '#9fe6f4', glass); rail(R - 3.4, [2.6, 3], 0.14, '#9fe6f4', glass); const pane = new THREE.Mesh(join(glass), new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.42, roughness: 0.08, metalness: 0.2, side: THREE.DoubleSide, depthWrite: false, emissive: '#57b8d0', emissiveIntensity: 0.25 })); pane.position.set(q.x, 0, q.z); pane.rotation.y = q.yaw; pane.renderOrder = 3; this.world.scene.add(pane); this.keep(pane, { center: q, radius: 400 });
    const crowd = []; for (let i = 0; i < 26; i++) { const a = -Math.PI / 2 + this.rand() * Math.PI, r = R + (this.rand() - 0.5) * 4.6; crowd.push(paint(new THREE.CapsuleGeometry(0.45, 1, 1, 5).translate(reach + Math.cos(a) * r, y + 1.9, Math.sin(a) * r), ['#ff4b2b', '#ffc21f', '#21c8e8', '#f4f7fb', '#2fd07a'][i % 5])); } this._stand(q, crowd, { k: 0.2 });
    // Temple behind temple.
    for (const [d, lat, R1, H1] of [[1010, -60, 330, 330], [1260, 430, 380, 300], [1180, -560, 400, 340], [1620, 120, 620, 400]]) this._peak(this._out(L + d, lat), R1, H1, BUTTE, (c, u) => layer(c, clamp(u + 0.03, 0, 1)), { seg: 54, lumps: 0.16, k: 0.07, land: true }).userData.landmark = 'temple'; if (f) this.mists = [[f.s1 - 6, 24]];
  },

  // ---- gateways half way ----
  _portal2(set, w, h, add) {
    const std = (o) => this._std('#ffffff', { vertexColors: true, flatShading: true, roughness: 0.8, ...o }), out = [], lamps = [], x = w / 2;
    if (set === 'gorge' || set === 'temples') return this._portal('mesas', w, h, add);
    if (set === 'quais' || set === 'butte') {
      // Cast iron and gilt, like the entrance of the Metro.
      const iron = '#2f6b57', gold = '#e0aa3e'; for (const e of [-1, 1]) { out.push(paint(box(4, h * 0.6 + 6, 4, e * (x + 1.2), h * 0.3 - 3, 0), '#d8ccb0'), paint(box(5, 0.9, 5, e * (x + 1.2), h * 0.6, 0), '#efe6d0'), paint(cyl(0.7, 1.1, h * 0.62, 9, e * (x + 1.2), h * 0.91, 0), iron), paint(ball(1.3, e * (x + 1.2), h * 1.26, 0, 1.2, 10), gold)); lamps.push(paint(ball(1, e * (x - 1.6), h * 0.72, 0, 1.3, 10), '#ffb45a')); }
      for (let r = 0; r < 2; r++) for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI, b = ((i + 1) / 18) * Math.PI, y = (q) => h + Math.sin(q) * (r ? 4.6 : 2); out.push(paint(bar([Math.cos(a) * x, y(a), 0], [Math.cos(b) * x, y(b), 0], r ? 0.5 : 0.4, 6), iron)); if (i && i % 2) out.push(paint(new THREE.TorusGeometry(0.95 * Math.sin(a) + 0.25, 0.2, 5, 12).translate(Math.cos(a) * x, h + Math.sin(a) * 3.3, 0), i % 4 === 1 ? gold : iron)); } out.push(paint(box(w * 0.36, 2.8, 0.7, 0, h + 5.9, 0), '#f0d88c'), paint(box(w * 0.38, 0.4, 1, 0, h + 7.4, 0), iron), paint(box(w * 0.38, 0.4, 1, 0, h + 4.4, 0), iron)); for (let i = -4; i <= 4; i++) out.push(paint(box(w * 0.022, 1.3, 0.9, i * w * 0.034, h + 5.9, 0), '#2f5a48')); add(join(out), std({ metalness: 0.2, roughness: 0.5 }));
    } else if (set === 'canals' || set === 'lagoon') {
      const white = '#f6f0e2', grey = '#dccfb8', N = 20; for (const e of [-1, 1]) { out.push(paint(box(5, h + 8, 6, e * (x + 1.8), h / 2 - 3, 0), '#d98f6e'), paint(box(6, 1, 7, e * (x + 1.8), h + 1, 0), white)); for (let i = 0; i < 6; i++) out.push(paint(cyl(0.5, 0.5, 2, 8, e * (x - 0.4), i * 2 - 1, -3.6), i % 2 ? '#f7f1e4' : '#c8362e')); lamps.push(paint(ball(0.8, e * (x - 2), h * 0.66, -3.4, 1.3, 9), '#ffc46a')); }
      for (let i = 0; i < N; i++) { const u = ((i + 0.5) / N) * 2 - 1, y = h + 2.4 * Math.sqrt(1 - u * u), t = h + 2.6 + 3.2 * (1 - u * u); out.push(paint(box(w / N + 0.1, t - y, 5, u * x, (t + y) / 2, 0), i % 2 ? white : grey), paint(box(w / N + 0.1, 0.4, 0.5, u * x, t + 1.6, 2.4), white), paint(box(w / N + 0.1, 0.4, 0.5, u * x, t + 1.6, -2.4), white), paint(box(0.4, 1.4, 0.4, u * x, t + 0.7, 2.4), white), paint(box(0.4, 1.4, 0.4, u * x, t + 0.7, -2.4), white)); } add(join(out), std());
    } else {
      // A covered bridge, painted barn red.
      const red = '#a8392c', white = '#f2ece0', N = 14; for (const e of [-1, 1]) out.push(paint(box(5, h + 7, 8.4, e * (x + 2), h / 2 - 3.6, 0), '#8b8475'), paint(box(6, 0.8, 9.4, e * (x + 2), h + 0.2, 0), '#a59a84')); out.push(paint(box(w + 9, 1.2, 8, 0, h + 0.9, 0), '#5f4636'), paint(box(w + 9, 5.6, 0.5, 0, h + 4.2, -3.7), red), paint(box(w + 9, 5.6, 0.5, 0, h + 4.2, 3.7), red), paint(gable(10, 3.8, w + 11).rotateY(Math.PI / 2).translate(0, h + 7, 0), '#4f4a4c')); for (let i = 0; i <= N; i++) { const u = (i / N - 0.5) * (w + 8); for (const z of [-4, 4]) out.push(paint(box(0.35, 5.6, 0.2, u, h + 4.2, z), white)); if (i % 2) for (const z of [-4, 4]) lamps.push(paint(box(1.7, 1.8, 0.24, u + (w + 8) / N / 2, h + 4.6, z), '#ffd890')); } for (const z of [-4, 4]) out.push(paint(box(w + 9, 0.4, 0.24, 0, h + 6.8, z), white), paint(box(w + 9, 0.4, 0.24, 0, h + 1.6, z), white)); add(join(out), std());
    }
    add(join(lamps), new THREE.MeshBasicMaterial({ vertexColors: true, color: C('#ffffff', 1.4) })); return true;
  },

  // ---- what moves ----
  _flow(time, dt, boats) {
    for (const [map, v] of this.pours || []) map.offset.y = (time * v) % 1; for (const m of this.mills || []) m.rotation.z = time * 0.55;
    if (dt <= 0 || !(this.jets || this.rockets || this.confetti || this.thunder || this.drips)) return;
    const T = this.track, R = Math.random, { particles } = this.world, from = (d) => boats.some((b) => (b.loc?.s ?? -1e9) > T.length - d), often = (key, rate, f) => { for (this[key] = (this[key] || 0) + dt * rate; this[key] > 1; this[key]--) f(); };
    // The cannons of the Trocadero fire across the cascade, in turn.
    if (this.jets && from(1100)) often('jetN', 46, () => { const j = this.jets[Math.floor(R() * this.jets.length)]; if (Math.sin(time * 1.3 - j.s * 0.05) < -0.2) return; const q = T.at(j.s, j.lat, {}), v = 9 + R() * 3; particles.emit(time, q.x, q.y + 5, q.z, q.tx * 11 + q.tz * j.e * v, 15 + R() * 4, q.tz * 11 - q.tx * j.e * v, 1.7, 1 + R() * 1.4, R() < 0.55 ? SPRAY : MIST); });
    if (this.rockets && from(420) && time > this.rockets.next) { this.rockets.next = time + 0.7 + R() * 0.7; const q = this._out(this.rockets.s + R() * 120, (R() < 0.5 ? -1 : 1) * (110 + R() * 150)), y = 130 + R() * 80, kind = [SPARK_GOLD, SPARK_RED, SPARK_GREEN, SPARK][Math.floor(R() * 4)]; for (let i = 0; i < 46; i++) { const a = R() * 6.283, e = Math.acos(2 * R() - 1), v = 26 + R() * 9; particles.emit(time, q.x, y, q.z, Math.sin(e) * Math.cos(a) * v, Math.cos(e) * v + 7, Math.sin(e) * Math.sin(a) * v, 1.5 + R() * 0.7, 1.9, kind); } }
    if (this.confetti && from(260)) often('confN', 24, () => { const q = T.at(T.length + 20 + R() * 150, (R() * 2 - 1) * 42, {}); particles.emit(time, q.x, 24 + R() * 16, q.z, (R() - 0.5) * 7, R() * 3, (R() - 0.5) * 7, 2.4, 0.5, [SPARK_GOLD, SPARK_RED, SPARK_GREEN][Math.floor(R() * 3)]); });
    if (this.thunder && from(950)) often('thunN', 30, () => { const [x, z] = this.thunder[Math.floor(R() * this.thunder.length)], a = this._out(T.length + 470, 5), dx = a.x - x, dz = a.z - z, l = Math.hypot(dx, dz) || 1, r = 16 + R() * 34; particles.emit(time, x + (dx / l) * r + (R() - 0.5) * 30, 2, z + (dz / l) * r + (R() - 0.5) * 30, (dx / l) * 6, 9 + R() * 15, (dz / l) * 6, 3 + R() * 2, 14 + R() * 18, MIST); });
    if (this.drips) { const near = this.drips.filter((d) => boats.some((b) => Math.abs((b.loc?.s ?? -1e9) - d.s) < 320)); if (near.length) often('dripN', 10 * near.length, () => { const d = near[Math.floor(R() * near.length)], q = T.at(d.s + (R() - 0.5) * 14, d.lat, {}); particles.emit(time, q.x, d.y + 1.5, q.z, (R() - 0.5) * 4, 2 + R() * 4, (R() - 0.5) * 4, 1.5 + R(), 2.5 + R() * 3.5, MIST); }); }
  },
};
