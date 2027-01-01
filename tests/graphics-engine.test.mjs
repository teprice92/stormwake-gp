import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as boats from '../src/content/boats.js';
import * as tracks from '../src/content/tracks.js';
import { RIVALS } from '../src/content/rivals.js';
import { CANOPIES, DRIVES, styleOf, visualOf } from '../src/engine/boatLook.js';
import { LIMITS, TILES, boatSlot, fitModel, inspectGlb, pictureSize, readIndex, slotKind } from '../src/engine/modelSlots.js';
import { painted } from '../src/engine/unlocks.js';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const BOATS = boats.BOATS ?? boats.default, TRACKS = tracks.TRACKS ?? tracks.default;

/** The smallest GLB with `n` triangles in it. */
function glb(n = 1, patch = {}, tail = Buffer.alloc(0)) {
  const pos = new Float32Array(n * 9); for (let i = 0; i < n; i++) pos.set([0, 0, 0, 1, 0, 0, 0, 1, 2], i * 9);
  const json = { asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }], meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }], accessors: [{ bufferView: 0, componentType: 5126, count: n * 3, type: 'VEC3', min: [0, 0, 0], max: [1, 1, 2] }], bufferViews: [{ buffer: 0, byteLength: pos.byteLength }], buffers: [{ byteLength: pos.byteLength }], ...patch };
  let j = Buffer.from(JSON.stringify(json)); j = Buffer.concat([j, Buffer.alloc((4 - (j.length % 4)) % 4, 32)]);
  const u = (...v) => { const b = Buffer.alloc(v.length * 4); v.forEach((x, i) => b.writeUInt32LE(x, i * 4)); return b; }, bin = Buffer.concat([Buffer.from(pos.buffer), tail]);
  return Buffer.concat([u(0x46546c67, 2, 12 + 8 + j.length + 8 + bin.length), u(j.length, 0x4e4f534a), j, u(bin.length, 0x004e4942), bin]);
}

test('every boat has a look the engine can build, and the fleet does not look alike', () => {
  const all = [...BOATS, ...RIVALS.map((r) => r.boat).filter((b) => b && typeof b === 'object')]; assert.ok(all.length >= 10);
  for (const b of all) { const v = visualOf({ ...b, visual: boats.visualForBoat?.(b) }), s = styleOf({ ...b, visual: boats.visualForBoat?.(b) }); assert.ok(s, b.id); if (v) { assert.ok(CANOPIES.includes(v.canopy), b.id); assert.ok(DRIVES.includes(v.drive), b.id); } }
  assert.ok(new Set(BOATS.map((b) => { const v = boats.visualForBoat(b); return [v.canopy, v.drive, v.pattern].join(); })).size >= 6);
});
test('a boat without a look, or with a broken one, still gets a shape', () => {
  for (const visual of [undefined, null, {}, 'x', { beam: 'wide', canopy: 'none', drive: 7 }, { beam: 1e9, freeboard: -4, canopy: 'cab', drive: 'twin' }]) {
    const s = styleOf({ ...BOATS[0], id: 'home-made', visual }); assert.ok(s); const v = visualOf({ visual }); if (v) assert.ok(v.beam > 0.5 && v.beam < 1.6 && v.freeboard > 0.5 && v.freeboard < 1.6, JSON.stringify(v));
  }
});
test('every landmark the tracks ask for can be built', () => {
  const src = read('src/engine/landmarks.js');
  for (const t of TRACKS) { const { landmark } = tracks.sceneryForTrack(t); assert.ok(src.includes(`  _${landmark}() {`), `${t.id}: ${landmark}`); }
  assert.ok(src.includes(`  _${tracks.DEFAULT_SCENERY.landmark}() {`));
});
test('slot names', () => {
  assert.equal(slotKind('boat-salt-shaker'), 'boat'); for (const t of Object.keys(TILES)) assert.equal(slotKind(`tile-${t}`), 'tile');
  for (const bad of ['tile-lava', 'boat-', 'boat-../x', 'boat-A', 'constructor', 'tile-constructor', '', null]) assert.equal(slotKind(bad), null, String(bad));
});
test('the list of models survives nonsense', () => {
  for (const bad of [null, undefined, 3, {}, { files: 4 }, { files: { 'boat-x': null, 'boat-y': { file: '../../x' }, nope: { file: 'a.glb' } } }]) assert.deepEqual(readIndex(bad), {});
  assert.deepEqual(readIndex({ files: { 'boat-x': { file: 'x.glb.b64.txt', v: 'ab12', turn: 90, size: 99 } } }), { 'boat-x': { file: 'x.glb.b64.txt', v: 'ab12', turn: 90, size: 1.5, lift: 0, narrow: 1 } });
  const board = (v) => readIndex({ files: { 'boat-x': { file: 'x.glb', board: v } } })['boat-x'];
  assert.deepEqual(board([2.1, 2.2, -3.16]).board, [2.1, 2.2, -3.16]); assert.deepEqual(board([99, -9, -99]).board, [3, 0, -6]);
  for (const bad of [undefined, null, 2, [], [1, 2], [1, 2, '3'], [1, NaN, 3], [1, 2, 3, 4]]) assert.ok(!('board' in board(bad)), String(bad));
  for (const [given, kept] of [[0.844, 0.844], [0, 0.5], [3, 1], ['0.8', 1], [NaN, 1]]) assert.equal(readIndex({ files: { 'boat-x': { file: 'x.glb', narrow: given } } })['boat-x'].narrow, kept, String(given));
});
test('what ships in assets/models is listed, there and a slot of a real boat', () => {
  const json = JSON.parse(read('assets/models/index.json')), list = readIndex(json); assert.deepEqual(Object.keys(list), Object.keys(json.files));
  const ids = new Set([...BOATS.map((b) => b.id), ...RIVALS.map((r) => r.boat?.id), 'patrol']);      // the patrol cutter is traffic, not a boat to race
  for (const [name, e] of Object.entries(list)) { assert.ok(existsSync(new URL(`../assets/models/${e.file}`, import.meta.url)), name); if (slotKind(name) === 'boat') assert.ok(ids.has(name.slice(5)), name); }
  const files = readdirSync(new URL('../assets/models/', import.meta.url)).filter((f) => f !== 'index.json'); assert.deepEqual(files.sort(), Object.values(list).map((e) => e.file).sort());
});
/** The bytes of a shipped file. */
const shipped = (e) => Buffer.from(read(`assets/models/${e.file}`), 'base64');
/** Length, height and width of a shipped boat as the game measures it: bow along X in the file, `narrow` applied to the width. */
const measure = (b, e) => {
  const g = JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12))), lo = [9, 9, 9], hi = [-9, -9, -9];
  for (const m of g.meshes) for (const p of m.primitives) { const a = g.accessors[p.attributes.POSITION]; for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], a.min[i]); hi[i] = Math.max(hi[i], a.max[i]); } }
  return { l: hi[0] - lo[0], h: hi[1] - lo[1], w: (hi[2] - lo[2]) * e.narrow };
};
test('the whole fleet and every rival have a model, both land tiles and the foam have a picture, all within the limits and marked with what is in them', async () => {
  const { createHash } = await import('node:crypto'), list = readIndex(JSON.parse(read('assets/models/index.json')));
  for (const b of BOATS) assert.ok(list[`boat-${b.id}`], b.id); for (const r of RIVALS) assert.ok(list[`boat-${r.boat.id}`]?.board, `${r.boat.id}: a model with a name board`); for (const t of Object.keys(TILES)) assert.ok(list[`tile-${t}`], t);
  for (const [name, e] of Object.entries(list)) {
    const b = shipped(e); assert.equal(createHash('sha256').update(b).digest('hex').slice(0, 8), e.v, name);
    if (slotKind(name) === 'tile') { const [w, h] = pictureSize(b); assert.ok(w === h && w <= LIMITS.tile && b.length <= LIMITS.tileBytes, name); continue; }
    const i = inspectGlb(b); assert.ok(!i.error && !i.outside && !i.needs.some((x) => /draco|meshopt|basisu/i.test(x)), name); assert.ok(b.length <= LIMITS.bytes && i.triangles > 0 && i.triangles <= LIMITS.triangles, name); assert.ok(i.sizes.flat().every((s) => s && s <= LIMITS.texture), name); assert.equal(e.turn, 90, name);
  }
});
// Length x width in metres of the hulls the code draws, from docs/GRAPHICS-ASSETS.md.
test('no boat is so wide that it would be drawn shorter than its hull, and needle is slender in the file itself', () => {
  const hull = { skipper: [7.94, 3.04], needle: [9.02, 2.03], halide: [8.37, 3.98], ballast: [7.99, 2.82], afterglow: [7.98, 2.89], mayfly: [7.36, 3.23], 'salt-shaker': [8.28, 3.32], sidewinder: [8.07, 2.18], 'pocket-comet': [7.2, 3.16], 'tug-life': [7.44, 3.36],
    'day-ticket': [8.62, 3.24], 'deep-sample': [8.13, 3.03], 'rush-fee': [7.75, 4.61], lampwick: [9.75, 3.97], 'hot-rivet': [7.92, 5.35], coda: [9.49, 5.3] };
  const list = readIndex(JSON.parse(read('assets/models/index.json')));
  for (const [id, [l, w]] of Object.entries(hull)) { const e = list[`boat-${id}`], m = measure(shipped(e), e), wide = (l / w) / (m.l / m.w); assert.ok(wide > 0.95 && wide < 1.12, `${id}: ${wide.toFixed(3)} times as wide as the hull`); }
  const e = list['boat-needle'], m = measure(shipped(e), e); assert.equal(e.narrow, 1); assert.ok(Math.abs(m.l / m.w - 4.44) < 0.02, String(m.l / m.w));
});
test('a skin from the paint shop always shows, so painted boats keep the hull the code draws', () => {
  const b = BOATS[0]; assert.equal(boatSlot(b), `boat-${b.id}`); assert.equal(boatSlot(painted(b, { id: 'any', colors: {}, pattern: 'stripes' })), null); assert.equal(boatSlot(null), null);
});
test('a model is laid over the hull without being squashed', () => {
  const hull = { min: [-1.2, -0.4, -3], max: [1.2, 1.2, 3] }, f = fitModel({ min: [0, 0, 0], max: [1, 1, 4] }, hull);
  assert.equal(f.scale, 1.5); assert.ok(Math.abs(f.x + 0.75) < 1e-9 && Math.abs(f.y + 0.4) < 1e-9 && Math.abs(f.z + 3) < 1e-9);
  const wide = fitModel({ min: [-4, 0, -4], max: [4, 1, 4] }, hull); assert.ok(wide.scale * 8 <= 2.4 * 1.12 + 1e-9);        // a wide one shrinks instead of outgrowing its hitbox
  assert.equal(fitModel({ min: [0, 0, 0], max: [1, 0, 1] }, hull), null);
});
test('GLB headers', () => {
  assert.equal(inspectGlb(glb(7)).triangles, 7); assert.ok(inspectGlb(new Uint8Array(40)).error); assert.ok(inspectGlb(glb().subarray(0, 40)).error);
  assert.equal(inspectGlb(glb(1, { images: [{ uri: 'skin.png' }] })).outside, true);
});
/** Just enough of a picture for its size to be read. */
const png = (w, h) => { const b = Buffer.alloc(32); b.writeUInt32BE(0x89504e47, 0); b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20); return b; };
test('picture sizes: PNG, JPEG and all three kinds of WebP', () => {
  const webp = (kind, put) => { const b = Buffer.alloc(40); b.write('RIFF', 0); b.write('WEBP', 8); b.write(kind, 12); put(b); return b; };
  assert.deepEqual(pictureSize(png(1024, 512)), [1024, 512]);
  assert.deepEqual(pictureSize(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 17, 8, 2, 0, 4, 0, 3, 0, 0, 0])), [1024, 512]);
  assert.deepEqual(pictureSize(webp('VP8 ', (b) => { b.writeUInt16LE(1024, 26); b.writeUInt16LE(512, 28); })), [1024, 512]);
  assert.deepEqual(pictureSize(webp('VP8L', (b) => b.writeUInt32LE(1023 | (511 << 14), 21))), [1024, 512]);
  assert.deepEqual(pictureSize(webp('VP8X', (b) => { b.writeUIntLE(1023, 24, 3); b.writeUIntLE(511, 27, 3); })), [1024, 512]);
  assert.equal(pictureSize(Buffer.alloc(40)), null);
});
test('build-models holds textures to their limits', () => {
  const dir = mkdtempSync(join(tmpdir(), 'sw-tiles-')), run = () => spawnSync(process.execPath, [new URL('../tools/build-models.mjs', import.meta.url).pathname, dir, '--dry'], { encoding: 'utf8' });
  const boat = (px) => glb(1, { images: [{ bufferView: 1, mimeType: 'image/png' }], bufferViews: [{ buffer: 0, byteLength: 36 }, { buffer: 0, byteOffset: 36, byteLength: 32 }] }, png(px, px));
  try {
    writeFileSync(join(dir, 'boat-skipper.glb'), boat(LIMITS.texture)); assert.equal(run().status, 0, run().stderr);
    writeFileSync(join(dir, 'boat-skipper.glb'), boat(LIMITS.texture * 2)); assert.match(run().stderr, /texture is 4096 px/); rmSync(join(dir, 'boat-skipper.glb'));
    writeFileSync(join(dir, 'tile-rock.png'), png(1024, 1024)); assert.equal(run().status, 0, run().stderr);
    writeFileSync(join(dir, 'tile-rock.png'), png(1024, 512)); assert.match(run().stderr, /square/);
    writeFileSync(join(dir, 'tile-rock.png'), 'no picture at all, whatever the name says'); assert.match(run().stderr, /cannot read/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
test('build-models writes what fits and refuses the rest without writing anything', () => {
  const dir = mkdtempSync(join(tmpdir(), 'sw-models-')), a = join(dir, 'in'), out = join(dir, 'out'), run = (...x) => spawnSync(process.execPath, [new URL('../tools/build-models.mjs', import.meta.url).pathname, ...x, '--out', out], { encoding: 'utf8' });
  try {
    spawnSync('mkdir', [a]); writeFileSync(join(a, 'boat-rooster.glb'), glb(5)); writeFileSync(join(a, 'models.json'), '{"boat-rooster":{"turn":90}}');
    assert.equal(run(a, '--dry').status, 0); assert.equal(existsSync(out), false);
    assert.equal(run(a).status, 0); const list = readIndex(JSON.parse(readFileSync(join(out, 'index.json'), 'utf8'))); assert.equal(list['boat-rooster'].turn, 90);
    assert.deepEqual(Buffer.from(readFileSync(join(out, list['boat-rooster'].file), 'utf8'), 'base64'), glb(5));
    writeFileSync(join(a, 'boat-pike.glb'), glb(LIMITS.triangles + 1)); const r = run(a); assert.equal(r.status, 1); assert.match(r.stderr, /triangles/); assert.equal(readdirSync(out).length, 2);
    assert.equal(run('--remove', 'boat-rooster').status, 0); assert.deepEqual(readdirSync(out), ['index.json']);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
