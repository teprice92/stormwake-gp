import * as THREE from 'three';
import { canvasTexture } from './glsl.js';
import { ATLAS } from './boatGeo.js';
import { clamp, rng } from './util.js';

const FACE = '"Barlow Condensed", Impact, sans-serif';
const SIZE = 1024;
const bright = (c) => { const k = new THREE.Color(c).convertLinearToSRGB(); return k.r * 0.3 + k.g * 0.59 + k.b * 0.11; };
const shade = (c, k) => `#${new THREE.Color(c).multiplyScalar(k).getHexString()}`;

// Shapes are in centimetres. Along the hull 0 is midships and +380 the bow; across it is height on the
// sides (0 at the waterline) or distance from the centre line on the deck.
const poly = (c, color, pts) => { c.fillStyle = color; c.beginPath(); pts.forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](x, y)); c.closePath(); c.fill(); };
const swoosh = (c, color, a, b, w0, w1) => { c.fillStyle = color; c.beginPath(); c.moveTo(-400, a); c.bezierCurveTo(-120, a, 40, b, 400, b); c.lineTo(400, b + w1); c.bezierCurveTo(40, b + w1 + 6, -120, a + w0, -400, a + w0); c.closePath(); c.fill(); };

/** Each design paints a side (u along, y up) and a deck (u along, x across, mirrored by the caller). */
const DESIGNS = [
  { // Wave: the accent sweeps up from the bow and fills the stern.
    side(c, A, T) { swoosh(c, A, 8, 74, 52, 18); swoosh(c, T, 63, 96, 5, 4); poly(c, A, [[-400, 60], [-180, 60], [-250, 200], [-400, 200]]); },
    deck(c, A, T) { c.fillStyle = A; c.beginPath(); c.moveTo(400, 0); c.bezierCurveTo(150, 14, -40, 30, -400, 78); c.lineTo(-400, 0); c.fill(); poly(c, T, [[400, 3], [120, 21], [-400, 84], [-400, 90], [120, 27]]); } },
  { // Le Mans stripes.
    side(c, A, T) { poly(c, A, [[-400, 14], [400, 48], [400, 66], [-400, 40]]); poly(c, T, [[-400, 44], [400, 69], [400, 73], [-400, 49]]); },
    deck(c, A, T) { poly(c, A, [[-400, 9], [400, 9], [400, 31], [-400, 31]]); poly(c, T, [[-400, 35], [400, 35], [400, 38], [-400, 38]]); } },
  { // Slashes: a solid stern breaking up into bars.
    side(c, A, T) { poly(c, A, [[-400, -70], [-250, -70], [-160, 200], [-400, 200]]); [0, 1, 2, 3].forEach((i) => { const u = -232 + i * 38, w = 24 - i * 5; poly(c, i === 3 ? T : A, [[u, -70], [u + w, -70], [u + w + 90, 200], [u + 90, 200]]); }); },
    deck(c, A, T) { poly(c, A, [[-400, 0], [-270, 0], [-180, 200], [-400, 200]]); [0, 1, 2, 3].forEach((i) => { const u = -252 + i * 38, w = 24 - i * 5; poly(c, i === 3 ? T : A, [[u, 0], [u + w, 0], [u + w + 90, 200], [u + 90, 200]]); }); poly(c, A, [[400, 0], [250, 0], [190, 60], [400, 60]]); } },
  { // Bolt: hard-edged shards running aft from the nose.
    side(c, A, T) { poly(c, A, [[400, 120], [400, 40], [150, 22], [190, 44], [-60, 20], [-10, 44], [-400, 4], [-150, 52], [-210, 60], [70, 78], [30, 90]]); poly(c, T, [[400, 34], [180, 14], [205, 24], [-20, 4], [160, 8]]); poly(c, T, [[-400, 66], [-190, 72], [-400, 82]]); },
    deck(c, A, T) { poly(c, A, [[400, 0], [400, 60], [90, 30], [130, 58], [-120, 40], [-70, 74], [-400, 60], [-400, 48], [-160, 50], [-210, 22], [40, 26], [0, 6], [200, 0]]); poly(c, T, [[-400, 90], [-120, 84], [-400, 100]]); } },
  { // Workboat: a boot-top band, a cream sheer line and a plated deck.
    side(c, A, T) { poly(c, A, [[-400, -70], [400, -70], [400, 44], [-400, 20]]); poly(c, T, [[-400, 23], [400, 47], [400, 52], [-400, 28]]); poly(c, T, [[-400, 60], [400, 104], [400, 108], [-400, 64]]); },
    deck(c, A, T) { poly(c, shade('#b48a5a', 0.75), [[-400, 0], [240, 0], [200, 64], [-400, 92]]); c.fillStyle = 'rgba(20,10,4,.35)'; for (let x = 8; x < 92; x += 12) c.fillRect(-400, x, 620, 1.2); } },
];

/** Tongues of fire: `[root, tip height, half width at the root, length]`, burning aft from the bow. */
const tongues = (c, color, list, grow = 0) => { c.fillStyle = color; for (const [y, to, w, len] of list) {
  const r = w + grow, tip = 400 - len - grow * 2.2, m = 400 - len * 0.5;
  c.beginPath(); c.moveTo(410, y - r); c.bezierCurveTo(m + 60, y - r, m + 20, to - r * 1.15, tip, to); c.bezierCurveTo(m + 40, to + r * 0.55, m + 90, y + r, 410, y + r); c.closePath(); c.fill(); } };
const squares = (c, color, x0, y0, cols, rows, w, h) => { c.fillStyle = color; for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) if ((i + j) % 2 === 0) c.fillRect(x0 + i * w, y0 + j * h, w, h); };

/** Patterns that skins ask for by name (docs/CONTENT.md). Any other name keeps the boat's own design, in the skin's colours. */
const PATTERNS = new Map([
  ['wave', DESIGNS[0]],
  ['stripes', DESIGNS[1]],
  ['checker', { // Big squares over the stern half, closed off by a bar.
    side(c, A, T) { squares(c, A, -400, -70, 8, 5, 54, 54); poly(c, A, [[32, -70], [56, -70], [56, 200], [32, 200]]); poly(c, T, [[62, -70], [68, -70], [68, 200], [62, 200]]); poly(c, A, [[400, 72], [150, 72], [180, 92], [400, 92]]); },
    deck(c, A, T) { squares(c, A, -400, 0, 8, 4, 54, 54); poly(c, A, [[32, 0], [56, 0], [56, 200], [32, 200]]); poly(c, T, [[62, 0], [68, 0], [68, 200], [62, 200]]); poly(c, A, [[400, 0], [180, 0], [150, 22], [400, 22]]); } }],
  ['flames', { // Licks from the nose, edged in the trim colour.
    side(c, A, T) { const l = [[112, 128, 30, 600], [72, 84, 26, 750], [38, 40, 22, 620], [4, 2, 26, 780], [-34, -34, 26, 540]]; tongues(c, T, l, 5); tongues(c, A, l); c.fillRect(330, -70, 80, 270); },
    deck(c, A, T) { const l = [[0, 0, 24, 780], [36, 42, 20, 600], [70, 84, 22, 760], [108, 126, 22, 580]]; tongues(c, T, l, 5); tongues(c, A, l); c.fillRect(330, 0, 80, 200); } }],
]);
/** Patterns that leave room for the name. */
const QUIET = new Set([DESIGNS[1], DESIGNS[4]]);
// ---- rivals: painted at twice the size, over a fade to near black towards the stern ----
const bolt = (c, color, pts, w) => { c.strokeStyle = color; c.lineWidth = w; c.lineJoin = 'miter'; c.lineCap = 'butt'; c.beginPath(); pts.forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](x, y)); c.stroke(); };
/** A forked bolt from stern to bow, `y0` to `y1`, with a hot core. The same every time. */
const lightning = (c, A, T, y0, y1, amp, seed) => {
  const R = rng(seed), n = 15, pts = Array.from({ length: n + 1 }, (_, i) => [-410 + (820 * i) / n + (R() - 0.5) * 30, y0 + ((y1 - y0) * i) / n + (i % 2 ? 1 : -1) * amp * (0.4 + R() * 0.6)]);
  const forks = pts.filter((_, i) => i % 3 === 1).map(([x, y], i) => { const d = i % 2 ? 1 : -1; return [[x, y], [x - 34, y + d * amp * 1.3], [x - 58, y + d * amp * 1.1], [x - 104, y + d * amp * 2.5]]; });
  for (const [color, w] of [[A, 11], [T, 3.4]]) { bolt(c, color, pts, w); for (const f of forks) bolt(c, color, f, w * 0.55); }
};
const cells = (c, color, y0, y1, r, fade) => { c.strokeStyle = color; c.lineWidth = 2; const h = r * Math.sqrt(3); for (let i = 0, x = -400; x < 400; i++, x += r * 1.5) for (let y = y0 + (i % 2 ? h / 2 : 0); y < y1; y += h) { const a = fade(x, y); if (a < 0.03) continue; c.globalAlpha = a; c.beginPath(); for (let k = 0; k < 6; k++) c[k ? 'lineTo' : 'moveTo'](x + r * 0.9 * Math.cos(k * 1.0472), y + r * 0.9 * Math.sin(k * 1.0472)); c.closePath(); c.stroke(); if ((i * 7 + Math.round(y)) % 5 === 0) { c.fillStyle = color; c.globalAlpha = a * 0.5; c.fill(); } } c.globalAlpha = 1; };
const scales = (c, A, T, y0, y1, r) => { for (let j = 0, y = y1; y > y0 - r; j++, y -= r * 0.62) for (let x = -400 + (j % 2) * r; x < 420; x += r * 2) { const k = clamp((250 - x) / 520, 0, 1); if (k <= 0) continue; c.globalAlpha = k; c.fillStyle = A; c.beginPath(); c.arc(x, y, r, Math.PI, 0); c.fill(); c.globalAlpha = k * 0.8; c.strokeStyle = '#05070c'; c.lineWidth = 2.4; c.stroke(); c.strokeStyle = T; c.lineWidth = 0.9; c.beginPath(); c.arc(x, y, r * 0.72, Math.PI * 1.15, Math.PI * 1.85); c.stroke(); } c.globalAlpha = 1; };
const claws = (c, color, x0, y0, y1, n) => { for (let i = 0; i < n; i++) { const x = x0 + i * 46, w = 13 - Math.abs(i - (n - 1) / 2) * 2.5; c.fillStyle = color; c.beginPath(); c.moveTo(x + 70, y1); c.quadraticCurveTo(x + 40, (y0 + y1) / 2, x - 40, y0); c.quadraticCurveTo(x + 40 - w * 2, (y0 + y1) / 2, x + 70, y1); c.fill(); } };
const BOSS = {
  storm: { side: (c, A, T) => { lightning(c, A, T, 26, 74, 15, 7); lightning(c, A, T, -22, 24, 9, 21); }, deck: (c, A, T) => lightning(c, A, T, 60, 18, 13, 7) },
  circuit: { side: (c, A, T) => { cells(c, A, -70, 200, 17, (x) => clamp((180 - x) / 480, 0, 0.95)); poly(c, A, [[-400, 30], [400, 62], [400, 69], [-400, 40]]); poly(c, T, [[-400, 43], [400, 71], [400, 73], [-400, 46]]); }, deck: (c, A, T) => { cells(c, A, 0, 190, 17, (x, y) => clamp((160 - x) / 460, 0, 0.9) * clamp(y / 40, 0, 1)); poly(c, A, [[-400, 0], [400, 0], [400, 7], [-400, 13]]); poly(c, T, [[-400, 17], [400, 10], [400, 12], [-400, 20]]); } },
  scales: { side: (c, A, T) => { scales(c, A, T, -70, 200, 21); poly(c, T, [[410, 66], [60, 58], [410, 72]]); }, deck: (c, A, T) => { scales(c, A, T, 0, 200, 21); poly(c, T, [[410, 0], [60, 3], [410, 9]]); } },
  claws: { side: (c, A, T) => { claws(c, T, -196, -60, 120, 4); claws(c, A, -200, -60, 120, 4); poly(c, A, [[410, 130], [410, 34], [250, 46], [292, 60], [196, 66], [262, 84], [150, 100]]); }, deck: (c, A, T) => { claws(c, T, -196, 4, 180, 4); claws(c, A, -200, 4, 180, 4); poly(c, A, [[410, 0], [410, 60], [270, 44], [310, 32], [190, 22], [250, 10], [120, 0]]); } },
  hazard: { side: (c, A, T) => { c.save(); c.beginPath(); c.rect(-400, 4, 800, 34); c.clip(); for (let x = -480; x < 460; x += 52) poly(c, A, [[x, 0], [x + 27, 0], [x + 67, 40], [x + 40, 40]]); c.restore(); poly(c, T, [[-400, 41], [400, 41], [400, 44], [-400, 44]]); poly(c, A, [[-400, 62], [-120, 62], [-70, 120], [-400, 120]]); }, deck: (c, A, T) => { c.save(); c.beginPath(); c.rect(-400, 40, 800, 26); c.clip(); for (let x = -480; x < 460; x += 52) poly(c, A, [[x, 34], [x + 27, 34], [x + 67, 74], [x + 40, 74]]); c.restore(); poly(c, T, [[-400, 36], [400, 36], [400, 38], [-400, 38]]); poly(c, A, [[410, 0], [250, 0], [280, 24], [410, 24]]); } },
};
export const BOSS_PAINTS = Object.keys(BOSS);
const designOf = (def, design) => PATTERNS.get(def.pattern) || (def.boss && Object.hasOwn(BOSS, design) && BOSS[design]) || PATTERNS.get(def.visual?.pattern) || DESIGNS[Number.isInteger(design) ? design % DESIGNS.length : 0];
/** What the hull is painted with before its design. */
const ground = (c, def, k = 1) => { if (!def.boss) return def.colors.hull; const g = c.createLinearGradient(-400, 0, 400, 0), h = def.colors.hull; g.addColorStop(0, shade(h, 0.22 * k)); g.addColorStop(0.42, shade(h, 0.75 * k)); g.addColorStop(0.75, h); g.addColorStop(1, `#${new THREE.Color(h).lerp(new THREE.Color('#ffffff'), 0.12).getHexString()}`); return g; };
const rivets = (c, color) => { c.fillStyle = color; for (const u of [-209, -96, 54, 168]) for (let y = -60; y < 150; y += 11) { c.beginPath(); c.arc(u, y, 1.3, 0, 7); c.fill(); } };
const trimOf = (hull) => (Math.abs(bright(hull) - 1) < 0.22 ? '#10161f' : '#ffffff');

/** One side of the hull on a small canvas, for the paint shop. */
export function liverySwatch(def, design, w, h) {
  const n = document.createElement('canvas'), c = n.getContext('2d'); n.width = w; n.height = h;
  c.fillStyle = def.colors.hull; c.fillRect(0, 0, w, h);
  c.translate(w / 2, h * 0.78); c.scale(w / 800, -h / 170); c.fillStyle = ground(c, def); c.fillRect(-400, -70, 800, 300); designOf(def, design).side(c, def.colors.accent, trimOf(def.colors.hull));
  return n;
}

/** Paint job, hull number and name board for one boat, on one texture. */
export function liveryTexture(def, design, number, label) {
  const { hull: H, accent: A } = def.colors, hb = bright(H), ab = bright(A);
  const trim = trimOf(H), seam = hb > 0.25 ? 'rgba(0,0,0,.26)' : 'rgba(255,255,255,.14)';
  const D = designOf(def, design), len = (ATLAS.z1 - ATLAS.z0) * 100, size = def.boss ? SIZE * 2 : SIZE;
  return canvasTexture(size, size, (c, W, Ht) => {
    c.fillStyle = '#fff'; c.fillRect(0, 0, W, Ht);
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    const band = ([a, b], fn) => { c.save(); c.beginPath(); c.rect(0, a * Ht, W, (b - a) * Ht); c.clip(); c.translate(0, a * Ht); fn((b - a) * Ht); c.restore(); };
    const text = (s, x, y, size, color, edge, turn = 0) => {
      c.save(); c.translate(x, y); c.rotate(turn); c.font = `italic 800 ${size}px ${FACE}`;
      if (edge) { c.strokeStyle = edge; c.lineWidth = size * 0.14; c.strokeText(s, 0, 0); }
      c.fillStyle = color; c.fillText(s, 0, 0); c.restore();
    };
    for (const region of ['starboard', 'port']) band(ATLAS[region], (h) => {
      c.fillStyle = H; c.fillRect(0, 0, W, h);
      // Centimetres, origin at midships on the waterline, y up. The port band is drawn bow-left.
      const sx = W / len, sy = h / ((ATLAS.y1 - ATLAS.y0) * 100), dir = region === 'port' ? -1 : 1;
      const u0 = region === 'port' ? ATLAS.z1 * 100 * sx : -ATLAS.z0 * 100 * sx;
      c.translate(u0, ATLAS.y1 * 100 * sy); c.save(); c.scale(sx * dir, -sy); if (def.boss) { c.fillStyle = ground(c, def); c.fillRect(-400, -80, 820, 300); } D.side(c, A, trim); if (def.boss) rivets(c, seam);
      c.fillStyle = seam; for (const u of [-205, -92, 58, 172]) c.fillRect(u, -70, 1.6, 270);
      c.fillRect(-400, 57, 800, 1.2); c.restore();
      c.scale(sx, sy);
      const edge = hb > 0.55 ? '#ffffff' : '#0b111c', ink = hb > 0.55 ? '#0b111c' : '#ffffff';
      // On a busy pattern the name gets a plate of its own, so it stays readable.
      if (!def.boss && !QUIET.has(D)) { c.font = `italic 800 ${def.hull === 'hydro' ? 26 : 30}px ${FACE}`; const w = c.measureText(def.name.toUpperCase()).width / 2 + 14, y = def.hull === 'hydro' ? -20 : -42, h = def.hull === 'hydro' ? 13.5 : 15.5, u = 70 * dir; for (const [g, col] of [[2.6, A], [0, edge]]) poly(c, col, [[u - w - g - 5, y + h + g], [u - w - g + 5, y - h - g], [u + w + g + 5, y - h - g], [u + w + g - 5, y + h + g]]); }
      text(def.name.toUpperCase(), 70 * dir, def.hull === 'hydro' ? -20 : -42, def.hull === 'hydro' ? 26 : 30, ink, edge); text(number, -238 * dir, -40, 44, ink, edge); text('STORMWAKE', -110 * dir, -13, 12, ink);
    });
    band(ATLAS.deck, (h) => {
      c.fillStyle = H; c.fillRect(0, 0, W, h);
      const sx = W / len, sy = h / (ATLAS.x * 200);
      c.translate(-ATLAS.z0 * 100 * sx, h / 2);
      for (const m of [1, -1]) { c.save(); c.scale(sx, sy * m); if (def.boss) { c.fillStyle = ground(c, def); c.fillRect(-400, 0, 820, 200); } D.deck(c, A, trim); c.fillStyle = seam; for (const u of [-205, -92, 58, 172]) c.fillRect(u, 0, 1.6, 200); c.fillRect(-300, 62, 480, 1.4); c.restore(); }
      c.scale(sx, sy);
      // Number roundels where the chase camera and the stands can read them.
      for (const x of [-1, 1]) { c.fillStyle = '#fff'; c.beginPath(); c.arc(-168, x * 98, 21, 0, 7); c.fill(); text(number, -167, x * 98, 30, '#0b111c', null, Math.PI / 2); }
      text(number, 236, 0, 44, '#ffffff', '#0b111c', Math.PI / 2);
    });
    { // Name board on the wing.
      const [a, b, l, r] = ATLAS.board, y = a * Ht, h = (b - a) * Ht, w = (r - l) * W;
      c.fillStyle = '#0b111c'; c.fillRect(0, y - 6, w + 6, h + 12); c.fillStyle = A; c.fillRect(0, y - 6, w * 0.22, h + 12); c.fillRect(0, y + h - 8, w + 6, 14);
      c.save(); c.translate(0, y + h / 2 - 2); c.font = `italic 800 ${h * 0.86}px ${FACE}`; c.fillStyle = ab > 0.5 ? '#0b111c' : '#fff'; c.fillText(number, w * 0.108, 2, w * 0.2);
      c.fillStyle = '#fff'; c.font = `italic 800 ${h * 0.76}px ${FACE}`; c.fillText(label.toUpperCase(), w * 0.61, 2, w * 0.72); c.restore();
    }
    c.fillStyle = '#fff'; c.fillRect(W * 0.76, Ht * 0.885, W * 0.24, Ht * 0.115);
  });
}
