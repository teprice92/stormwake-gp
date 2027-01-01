// What generated models and textures there can be, and the limits they must keep. No Three in here: tools/build-models.mjs and the tests use it too.
// Making them is described in docs/GRAPHICS-ASSETS.md. An empty slot is not an error: the code draws its own.
export const TILES = {
  rock: 'cliffs, boulders and mesas', ground: 'sand, soil and grass', foam: 'wakes, surf and whitecaps',
};
export const LIMITS = { triangles: 25000, bytes: 3 << 20, texture: 2048, tile: 1024, tileBytes: 1 << 20 };

/** 'boat', 'tile' or null for a name nobody asks for. */
export function slotKind(name) {
  const m = /^(boat|tile)-([a-z0-9]+(?:-[a-z0-9]+)*)$/.exec(String(name)); if (!m) return null;
  return m[1] === 'boat' || Object.hasOwn(TILES, m[2]) ? m[1] : null;
}
/** The usable entries of assets/models/index.json: { name: { file, v, turn, size, lift, narrow, board? } }. Anything odd is dropped, never thrown.
 *  `board`: [width, y, z] in metres on the boat as raced, where the code hangs the racer's name on a model that has no lettering of its own. */
export function readIndex(json) {
  const out = {}, n = (v, d, a, b) => (Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : d);
  for (const [name, e] of Object.entries(json?.files && typeof json.files === 'object' ? json.files : {})) {
    if (!slotKind(name) || typeof e?.file !== 'string' || !/^[\w-][\w.-]*$/.test(e.file)) continue;
    out[name] = { file: e.file, v: /^\w+$/.test(e.v) ? e.v : '', turn: n(e.turn, 0, -360, 360), size: n(e.size, 1, 0.5, 1.5), lift: n(e.lift, 0, -1, 1), narrow: n(e.narrow, 1, 0.5, 1) };
    if (Array.isArray(e.board) && e.board.length === 3 && e.board.every(Number.isFinite)) out[name].board = [n(e.board[0], 1, 0.5, 3), n(e.board[1], 2, 0, 4), n(e.board[2], -3, -6, 6)];
  }
  return out;
}
/** Which slot a boat fills. A boat in a skin from the paint shop has none: a generated model wears its own paint and could not show it. */
export const boatSlot = (def) => (def?.id && !def.skin ? `boat-${def.id}` : null);

/** How to lay a model over the hull the code would have drawn, so that the rocket form, the spray and the hitbox still fit.
 *  `box` and `hull` are { min: [x, y, z], max }, the model already turned to face +Z. One scale for all axes: nothing is squashed here.
 *  A model that came out too wide for its length is made slimmer before it is measured, by the entry's `narrow` (models.js). */
export function fitModel(box, hull, { size = 1, lift = 0 } = {}) {
  const span = (b, i) => b.max[i] - b.min[i], mid = (b, i) => (b.max[i] + b.min[i]) / 2;
  if (![0, 1, 2].every((i) => span(box, i) > 1e-6)) return null;
  const scale = Math.min(span(hull, 2) / span(box, 2), (span(hull, 0) * 1.12) / span(box, 0)) * size;
  return { scale, x: mid(hull, 0) - mid(box, 0) * scale, y: hull.min[1] - box.min[1] * scale + lift, z: mid(hull, 2) - mid(box, 2) * scale };
}
/** Width and height of a PNG, JPEG or WebP, or null. */
export function pictureSize(b) {
  const d = new DataView(b.buffer, b.byteOffset, b.byteLength), tag = (i) => String.fromCharCode(...b.subarray(i, i + 4));
  if (b.length > 24 && d.getUint32(0) === 0x89504e47) return [d.getUint32(16), d.getUint32(20)];
  if (b.length > 4 && b[0] === 0xff && b[1] === 0xd8) for (let i = 2; i + 9 < b.length;) { if (b[i] !== 0xff) { i++; continue; } const m = b[i + 1]; if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return [d.getUint16(i + 7), d.getUint16(i + 5)]; i += m === 0xff ? 1 : 2 + d.getUint16(i + 2); }
  if (b.length > 30 && tag(0) === 'RIFF' && tag(8) === 'WEBP') {
    const kind = tag(12); if (kind === 'VP8 ') return [d.getUint16(26, true) & 0x3fff, d.getUint16(28, true) & 0x3fff];
    if (kind === 'VP8L') { const v = d.getUint32(21, true); return [(v & 0x3fff) + 1, ((v >>> 14) & 0x3fff) + 1]; }
    if (kind === 'VP8X') return [(d.getUint32(24, true) & 0xffffff) + 1, (d.getUint32(26, true) >>> 8) + 1];
  }
  return null;
}
/** The header of a GLB: { triangles, images, sizes, needs, outside } or an { error }. `sizes` has [width, height] or null per image. */
export function inspectGlb(bytes) {
  const d = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.byteLength < 20 || d.getUint32(0, true) !== 0x46546c67 || d.getUint32(4, true) !== 2) return { error: 'not a GLB (glTF 2.0 binary) file' };
  const n = d.getUint32(12, true); if (d.getUint32(16, true) !== 0x4e4f534a || 20 + n > bytes.byteLength) return { error: 'damaged GLB' };
  let g; try { g = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + n))); } catch { return { error: 'damaged GLB' }; }
  const count = (m) => (m.primitives || []).reduce((s, p) => s + ((p.mode ?? 4) === 4 ? (g.accessors?.[p.indices ?? p.attributes?.POSITION]?.count || 0) / 3 : 0), 0), uses = {};
  for (const node of g.nodes || []) if (node.mesh !== undefined) uses[node.mesh] = (uses[node.mesh] || 0) + 1;
  const bin = 28 + n, sizes = (g.images || []).map((x) => { const v = g.bufferViews?.[x.bufferView]; return v && !v.buffer && v.byteLength > 0 && bin + (v.byteOffset || 0) + v.byteLength <= bytes.byteLength ? pictureSize(bytes.subarray(bin + (v.byteOffset || 0), bin + (v.byteOffset || 0) + v.byteLength)) : null; });
  return { sizes, triangles: Math.round((g.meshes || []).reduce((s, m, i) => s + count(m) * (uses[i] || 0), 0)), images: (g.images || []).length, needs: g.extensionsRequired || [], outside: [...(g.images || []), ...(g.buffers || [])].some((x) => x.uri && !x.uri.startsWith('data:')) };
}
