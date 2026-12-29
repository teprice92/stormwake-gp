#!/usr/bin/env node
// Turns finished models and textures into what the game ships: base64 text listed in assets/models/index.json. Checks the limits in src/engine/modelSlots.js.
//   node tools/build-models.mjs <folder> [--dry]    name each file after its slot (docs/GRAPHICS-ASSETS.md): boat-rooster.glb, tile-rock.jpg
//   node tools/build-models.mjs --remove <slot>     take one out again, back to what the code draws
// Optional <folder>/models.json: { "boat-rooster": { "turn": 90, "size": 1.05, "lift": 0.1, "narrow": 0.85 } }. --out <folder> writes somewhere else, for tests.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LIMITS, inspectGlb, pictureSize, slotKind } from '../src/engine/modelSlots.js';

const args = process.argv.slice(2), stop = (m) => { console.error(m); process.exit(1); };
const opt = (k) => { const i = args.indexOf(k); return i < 0 ? null : args.splice(i, 2)[1] ?? stop(`${k} needs a value`); }, flag = (k) => { const i = args.indexOf(k); return i >= 0 && !!args.splice(i, 1); };
const out = opt('--out') || fileURLToPath(new URL('../assets/models/', import.meta.url)), gone = opt('--remove'), dry = flag('--dry'), dir = args[0];
const indexFile = join(out, 'index.json'), index = existsSync(indexFile) ? JSON.parse(readFileSync(indexFile, 'utf8')) : { files: {} };
const save = () => writeFileSync(indexFile, `${JSON.stringify({ files: Object.fromEntries(Object.entries(index.files).sort(([a], [b]) => (a < b ? -1 : 1))) }, null, 1)}\n`);

if (gone) { if (!index.files[gone]) stop(`${gone} is not in ${indexFile}`); rmSync(join(out, index.files[gone].file), { force: true }); delete index.files[gone]; save(); console.log(`removed ${gone}`); process.exit(); }
if (!dir || !existsSync(dir)) stop('usage: node tools/build-models.mjs <folder with .glb, .jpg, .png or .webp files> [--dry]');

const extra = existsSync(join(dir, 'models.json')) ? JSON.parse(readFileSync(join(dir, 'models.json'), 'utf8')) : {}, files = readdirSync(dir).filter((f) => /\.(glb|jpe?g|png|webp)$/i.test(f)).sort(), bad = [], good = [];
if (!files.length) stop(`no .glb, .jpg, .png or .webp files in ${dir}`);
for (const f of files) {
  const name = basename(f, extname(f)), kind = slotKind(name), glb = /\.glb$/i.test(f), b = readFileSync(join(dir, f)), no = (why) => bad.push(`${f}: ${why}`), kb = Math.round(b.length / 1024);
  if (!kind) { no('not a slot name'); continue; } if (glb !== (kind === 'boat')) { no(kind === 'boat' ? 'a boat must be a .glb' : 'a tile must be a picture'); continue; }
  const most = kind === 'boat' ? LIMITS.bytes : LIMITS.tileBytes; if (b.length > most) no(`${kb} KB, at most ${most / 1024} KB`);
  let say = `${kb} KB`;
  if (glb) {
    const i = inspectGlb(b); if (i.error) { no(i.error); continue; }
    if (!i.triangles || i.triangles > LIMITS.triangles) no(`${i.triangles} triangles, at most ${LIMITS.triangles}`);
    if (i.needs.some((x) => /draco|meshopt|basisu/i.test(x))) no(`compressed with ${i.needs.join(', ')}: export it plain`); if (i.outside) no('refers to other files: export it with everything embedded'); if (i.sizes.some((x) => !x)) no('has a texture that is not an embedded PNG, JPEG or WebP');
    const big = Math.max(0, ...i.sizes.flat()); if (big > LIMITS.texture) no(`a texture is ${big} px, at most ${LIMITS.texture}`); say += `, ${i.triangles} triangles, ${i.images} textures${big ? ` up to ${big} px` : ''}`;
  } else { const s = pictureSize(b); if (!s) no('cannot read its size: is it really a PNG, JPEG or WebP?'); else { say += `, ${s.join('x')}`; if (s[0] !== s[1] || s[0] > LIMITS.tile || Math.log2(s[0]) % 1) no(`${s.join('x')}, must be square, a power of two and at most ${LIMITS.tile}`); } }
  good.push({ name, b, say, ext: extname(f).toLowerCase() });
}
if (bad.length) stop(`${bad.join('\n')}\nNothing was written. The names and limits are in docs/GRAPHICS-ASSETS.md.`);
for (const { name, b, say, ext } of good) {
  console.log(`${name}: ${say}`); if (dry) continue; mkdirSync(out, { recursive: true });
  const file = `${name}${ext}.b64.txt`, old = index.files[name]?.file; if (old && old !== file) rmSync(join(out, old), { force: true });
  writeFileSync(join(out, file), `${b.toString('base64').replace(/(.{120})/g, '$1\n').trim()}\n`); index.files[name] = { file, v: createHash('sha256').update(b).digest('hex').slice(0, 8), ...extra[name] };
}
if (!dry) save();
