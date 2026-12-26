#!/usr/bin/env node
// Turns finished recordings into what the game ships: levelled MP3s written as base64 text, listed in assets/audio/index.json. Needs ffmpeg.
//   node tools/build-audio.mjs <folder> [--dry]     name each file after its slot (docs/AUDIO-ASSETS.md): engine-low.mp3, land_2.wav
//   node tools/build-audio.mjs --remove <name>      take one out again, back to the stand-in
//   node tools/build-audio.mjs --scan               list files that were put into assets/audio/ by hand, and forget those that are gone
// Optional <folder>/clips.json: { "land": { "gain": 0.8 }, "race-ember-falls": { "loop": [1.85, 107.4] } }. Loop points are seconds, music only.
// --out <folder> writes somewhere else, for tests.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { kindOf } from '../src/engine/soundSlots.js';

const args = process.argv.slice(2), stop = (m) => { console.error(m); process.exit(1); };
const opt = (k) => { const i = args.indexOf(k); return i < 0 ? null : args.splice(i, 2)[1] ?? stop(`${k} needs a value`); }, flag = (k) => { const i = args.indexOf(k); return i >= 0 && !!args.splice(i, 1); };
const out = opt('--out') || fileURLToPath(new URL('../assets/audio/', import.meta.url)), gone = opt('--remove'), dry = flag('--dry'), scan = flag('--scan'), dir = args[0], END = '.mp3.b64.txt';
const indexFile = join(out, 'index.json'), index = existsSync(indexFile) ? JSON.parse(readFileSync(indexFile, 'utf8')) : { clips: {} };
const save = () => writeFileSync(indexFile, `${JSON.stringify({ clips: Object.fromEntries(Object.entries(index.clips).sort(([a], [b]) => (a < b ? -1 : 1))) }, null, 1)}\n`);

/** Loudness in LUFS, bitrate, channels and the longest file worth shipping. One-shots go by their loudest 0.4 s, since an average means little there. */
const KIND = {
  music: { lufs: -14, rate: '80k', ch: 2, most: 240 }, ambience: { lufs: -20, rate: '64k', ch: 2, most: 40 }, voice: { lufs: -16, rate: '96k', ch: 1, most: 8 },
  loop: { lufs: -18, rate: '96k', ch: 1, most: 20 }, shot: { lufs: -16, rate: '96k', ch: 1, most: 6 },
};
const PEAK = -1.5, SQUEEZE = 4;      // dB: the highest peak, and how much of a spike the limiter may take off to reach the level

function run(cmd, a, input) {
  const r = spawnSync(cmd, a, { input, maxBuffer: 1 << 28 });
  if (r.error) stop(r.error.code === 'ENOENT' ? `${cmd} is not installed` : r.error.message);
  if (r.status) stop(`${cmd}: ${r.stderr.toString().trim().split('\n').slice(-3).join('\n')}`);
  return r;
}
const ff = (...a) => run('ffmpeg', ['-hide_banner', '-nostdin', ...a]);
const secondsOf = (file) => Number(run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]).stdout);
/** { i, m, peak }: average loudness, loudest moment, highest sample. The silence added at the end only gives short sounds enough to measure. */
function measure(file, pre) {
  const log = ff('-i', file, '-vn', '-af', `${pre}apad=pad_dur=1,ebur128=peak=sample`, '-f', 'null', '-').stderr.toString(), tail = log.slice(log.lastIndexOf('Summary:'));
  return { i: Number(/I:\s+(-?[\d.]+|-inf)/.exec(tail)?.[1]), m: Math.max(-99, ...[...log.matchAll(/ M:\s*(-?[\d.]+)/g)].map((x) => Number(x[1]))), peak: Number(/Peak:\s+(-?[\d.]+)/.exec(tail)?.[1]) };
}

if (gone) {
  if (!index.clips[gone]) stop(`${gone} is not in ${indexFile}`);
  rmSync(join(out, index.clips[gone].file), { force: true }); delete index.clips[gone]; save(); console.log(`removed ${gone}`); process.exit();
}
if (scan) {
  for (const [name, c] of Object.entries(index.clips)) if (!existsSync(join(out, c.file))) { delete index.clips[name]; console.log(`gone: ${name}`); }
  for (const f of readdirSync(out).filter((x) => x.endsWith(END))) {
    const name = f.slice(0, -END.length); if (index.clips[name]) continue;
    if (!kindOf(name)) { console.warn(`not a slot, left out: ${f}`); continue; }
    const mp3 = Buffer.from(readFileSync(join(out, f), 'utf8'), 'base64'), r = run('ffmpeg', ['-hide_banner', '-i', 'pipe:0', '-f', 'null', '-'], mp3), at = [...r.stderr.toString().matchAll(/time=(\d+):(\d+):([\d.]+)/g)].at(-1);
    index.clips[name] = { file: f, seconds: at ? Number((at[1] * 3600 + at[2] * 60 + Number(at[3])).toFixed(2)) : 0 }; console.log(`listed: ${name}`);
  }
  save(); process.exit();
}
if (!dir || !existsSync(dir)) stop('usage: node tools/build-audio.mjs <folder with sound files> [--dry]');

const extra = existsSync(join(dir, 'clips.json')) ? JSON.parse(readFileSync(join(dir, 'clips.json'), 'utf8')) : {}, files = readdirSync(dir).filter((f) => /\.(mp3|wav|ogg|flac|m4a)$/i.test(f)).sort();
const nameOf = (f) => basename(f, extname(f)), wrong = files.filter((f) => !kindOf(nameOf(f)));
if (wrong.length) stop(`not slot names: ${wrong.join(', ')}\nThe names are in docs/AUDIO-ASSETS.md. Nothing was written.`);
if (!files.length) stop(`no sound files in ${dir}`);
const twice = files.map(nameOf).filter((n, i, all) => all.indexOf(n) !== i); if (twice.length) stop(`more than one file for: ${twice.join(', ')}\nNothing was written.`);

mkdirSync(out, { recursive: true }); let total = 0;
for (const f of files) {
  const name = nameOf(f), src = join(dir, f), kind = kindOf(name), k = KIND[kind], len = secondsOf(src);
  // One-shots and words start on the sound: silence ahead of it would play as lag.
  const pre = kind === 'shot' || kind === 'voice' ? 'silenceremove=start_periods=1:start_threshold=-45dB,' : '', at = measure(src, pre), now = kind === 'shot' ? at.m : at.i;
  if (!Number.isFinite(now) || now < -60 || !Number.isFinite(at.peak)) stop(`${f} is silent, or too quiet to use. The files before it were written.`);
  const want = k.lufs - now, gain = Math.min(want, PEAK - at.peak + SQUEEZE);
  const mp3 = ff('-loglevel', 'error', '-i', src, '-vn', '-map_metadata', '-1', '-t', String(k.most), '-af', `${pre}volume=${gain.toFixed(2)}dB,alimiter=limit=${(10 ** (PEAK / 20)).toFixed(3)}:level=0:attack=1:release=40`, '-ac', String(k.ch), '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', k.rate, '-f', 'mp3', '-').stdout;
  const text = mp3.toString('base64'), clip = { file: `${name}${END}`, seconds: Number(Math.min(len, k.most).toFixed(2)), v: createHash('sha1').update(text).digest('hex').slice(0, 8) };
  if (extra[name]?.gain > 0) clip.gain = extra[name].gain; if (kind === 'music' && extra[name]?.loop?.length === 2) clip.loop = extra[name].loop;
  if (!dry) { writeFileSync(join(out, clip.file), text); index.clips[name] = clip; save(); } total += text.length;
  console.log(`${name.padEnd(34)} ${clip.seconds.toFixed(1).padStart(6)} s ${(text.length / 1024).toFixed(0).padStart(6)} KB  ${gain >= 0 ? '+' : ''}${gain.toFixed(1)} dB${want - gain > 1 ? `  still ${(want - gain).toFixed(1)} dB quieter than the rest: one sharp spike` : ''}${len > k.most ? `  cut from ${len.toFixed(1)} s` : ''}`);
}
console.log(`${files.length} files, ${(total / 1048576).toFixed(2)} MB of text${dry ? ', nothing written' : ` in ${out}`}`);
