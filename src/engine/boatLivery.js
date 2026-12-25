import * as THREE from 'three';
import { canvasTexture } from './glsl.js';
import { ATLAS } from './boatGeo.js';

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
const designOf = (def, design) => PATTERNS.get(def.pattern) || DESIGNS[design % DESIGNS.length];
const trimOf = (hull) => (Math.abs(bright(hull) - 1) < 0.22 ? '#10161f' : '#ffffff');

/** One side of the hull on a small canvas, for the paint shop. */
export function liverySwatch(def, design, w, h) {
  const n = document.createElement('canvas'), c = n.getContext('2d'); n.width = w; n.height = h;
  c.fillStyle = def.colors.hull; c.fillRect(0, 0, w, h);
  c.translate(w / 2, h * 0.78); c.scale(w / 800, -h / 170); designOf(def, design).side(c, def.colors.accent, trimOf(def.colors.hull));
  return n;
}

/** Paint job, hull number and name board for one boat, on one texture. */
export function liveryTexture(def, design, number, label) {
  const { hull: H, accent: A } = def.colors, hb = bright(H), ab = bright(A);
  const trim = trimOf(H), seam = hb > 0.25 ? 'rgba(0,0,0,.26)' : 'rgba(255,255,255,.14)';
  const D = designOf(def, design), len = (ATLAS.z1 - ATLAS.z0) * 100;
  return canvasTexture(SIZE, SIZE, (c, W, Ht) => {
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
      c.translate(u0, ATLAS.y1 * 100 * sy); c.save(); c.scale(sx * dir, -sy); D.side(c, A, trim);
      c.fillStyle = seam; for (const u of [-205, -92, 58, 172]) c.fillRect(u, -70, 1.6, 270);
      c.fillRect(-400, 57, 800, 1.2); c.restore();
      c.scale(sx, sy);
      const edge = hb > 0.55 ? '#ffffff' : '#0b111c', ink = hb > 0.55 ? '#0b111c' : '#ffffff';
      text(def.name.toUpperCase(), 70 * dir, def.hull === 'hydro' ? -20 : -42, def.hull === 'hydro' ? 26 : 30, ink, edge); text(number, -238 * dir, -40, 44, ink, edge); text('STORMWAKE', -110 * dir, -13, 12, ink);
    });
    band(ATLAS.deck, (h) => {
      c.fillStyle = H; c.fillRect(0, 0, W, h);
      const sx = W / len, sy = h / (ATLAS.x * 200);
      c.translate(-ATLAS.z0 * 100 * sx, h / 2);
      for (const m of [1, -1]) { c.save(); c.scale(sx, sy * m); D.deck(c, A, trim); c.fillStyle = seam; for (const u of [-205, -92, 58, 172]) c.fillRect(u, 0, 1.6, 200); c.fillRect(-300, 62, 480, 1.4); c.restore(); }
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
