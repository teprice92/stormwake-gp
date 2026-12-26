#!/usr/bin/env node
// How loud the code-made sounds are, so a recording can take over at the same level: prints the `gain` for each slot in soundSlots.js.
// Developer tool. Needs playwright-core and a Chromium: PLAYWRIGHT=/path/to/node_modules/playwright-core node tools/sound-levels.mjs
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LOOPS, MACHINE, SHOTS } from '../src/engine/soundSlots.js';

const root = fileURLToPath(new URL('../', import.meta.url)), { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright-core');
const TYPE = { '.js': 'text/javascript', '.html': 'text/html' };
const web = createServer((q, a) => { const p = normalize(decodeURIComponent(q.url.split('?')[0])); if (p === '/blank.html') { a.setHeader('content-type', 'text/html'); return a.end('<!doctype html>'); } try { a.setHeader('content-type', TYPE[extname(p)] || 'text/plain'); a.end(readFileSync(join(root, p))); } catch { a.statusCode = 404; a.end(); } });
await new Promise((r) => web.listen(0, '127.0.0.1', r));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined }), page = await browser.newPage(); await page.goto(`http://127.0.0.1:${web.address().port}/blank.html`);

/** Render in the page, measure with ffmpeg: { i, m } in LUFS. */
async function level(job, arg) {
  const b64 = await page.evaluate(async ([job, arg]) => {
    const { Sfx } = await import('/src/engine/sfx.js'), E = await import('/src/engine/engineSound.js'), rate = 44100, c = new OfflineAudioContext(1, rate * 4, rate);
    if (job === 'shot') new Sfx(c, c.destination).play(arg.play, arg.p);
    if (job === 'machine') new Sfx(c, c.destination).machine(arg.cue, arg.weight, 'v', 1);
    if (job === 'loop') {
      const sfx = new Sfx(c, c.destination), loops = E.engineLoops(c), g = c.createGain(); g.connect(c.destination);
      // A stand-in for a recording: pink-ish noise, levelled below like the build tool would.
      const noise = c.createBuffer(1, rate * 3, rate), d = noise.getChannelData(0); let a = 0, b = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; a = 0.98 * a + 0.1 * w; b = 0.8 * b + 0.2 * w; d[i] = (a + b + 0.1 * w) * arg.scale; }
      if (arg.raw) { const s = c.createBufferSource(); s.buffer = noise; s.loop = true; s.connect(g); s.start(); } else {
        const take = (slot) => (arg.use.includes(slot) ? { buffer: noise, gain: 1 } : null), v = arg.make === 'boat' ? new E.EngineVoice(c, g, loops, sfx.noise, take) : arg.make === 'weather' ? new E.WeatherVoice(c, g, sfx.noise, take) : new E.TrafficVoice(c, g, loops, sfx.noise, arg.make, take);
        if (arg.make === 'boat') { v.update(arg.boat, 1, 1); for (const k of ['lowG', 'highG', 'waterG', 'jetG', 'windG', 'whineG']) if (!arg.only.includes(k) && v[k]) { v[k].gain.cancelScheduledValues(0); v[k].gain.value = 0; } } else if (arg.make === 'weather') v.update(arg.w); else v.update(0, true);
      }
    }
    const out = (await c.startRendering()).getChannelData(0), u = new Uint8Array(out.buffer); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s);
  }, [job, arg]);
  const log = spawnSync('ffmpeg', ['-hide_banner', '-f', 'f32le', '-ar', '44100', '-ac', '1', '-i', 'pipe:0', '-af', 'ebur128', '-f', 'null', '-'], { input: Buffer.from(b64, 'base64') }).stderr.toString();
  return { i: Number(/I:\s+(-?[\d.]+)/.exec(log.slice(log.lastIndexOf('Summary:')))?.[1]), m: Math.max(-99, ...[...log.matchAll(/ M:\s*(-?[\d.]+)/g)].map((x) => Number(x[1]))) };
}
const lin = (db) => 10 ** (db / 20), show = (slot, gain, was, note) => console.log(`${slot.padEnd(20)} gain ${gain.toFixed(2)}${Math.abs(gain - was) > 0.12 * gain + 0.01 ? `  (is ${was})` : ''}  ${note}`);

for (const [slot, { play, gain, by }] of Object.entries(SHOTS)) { const at = await level('shot', { play, p: by === 'scale' ? 1 / 12 : by === 'far' ? 0 : 1 }); show(slot, lin(at.m + 16), gain, `stand-in ${at.m} LUFS`); }
const cue = (o, weight = 0.5) => ({ cue: { stage: 0, of: 3, seconds: 0.7, ...o }, weight }), CUES = {
  'machine-hydraulic': cue({ do: 'move', part: 'foils' }), 'machine-ratchet': cue({ do: 'move', part: 'tabs' }), 'machine-vent': cue({ do: 'move', part: 'vents' }), 'machine-lock': cue({ do: 'lock', part: 'foils' }),
  'machine-turbine': cue({ do: 'ready' }), 'machine-diesel': cue({ do: 'ready' }, 0.95), 'machine-back': cue({ do: 'back', part: 'foils' }), 'machine-shut': cue({ do: 'shut' }) };
for (const [slot, c] of Object.entries(CUES)) { const at = await level('machine', c); show(slot, lin(at.m + 16), MACHINE[slot].gain, `stand-in ${at.m} LUFS`); }

// Loops: the same boat, storm or siren with the stand-in and with levelled noise in the slot.
const scale = lin(-18 - (await level('loop', { raw: true, scale: 0.3 })).i) * 0.3, boat = { speed: 48, throttle: 1, contact: 1, boost: 1, boosting: false, draft: 1, def: { stats: { weight: 0.5 } } }, idle = { ...boat, speed: 14, throttle: 0.4 };
const JOBS = { 'engine-low': ['boat', idle, ['lowG', 'highG']], 'engine-high': ['boat', { ...boat, speed: 70, boosting: true }, ['highG']], 'hull-water': ['boat', boat, ['waterG']], 'boost-loop': ['boat', { ...boat, boosting: true }, ['jetG', 'whineG']], 'draft-loop': ['boat', boat, ['windG']],
  'traffic-police': ['police'], 'traffic-tour': ['tour'], 'traffic-creature': ['creature'], 'traffic-pool': ['pool'], rain: ['weather', { rain: 1, wind: 0 }], wind: ['weather', { rain: 0, wind: 1 }] };
for (const [slot, [make, o, only]] of Object.entries(JOBS)) {
  const use = slot === 'engine-high' ? ['engine-low', slot] : [slot], arg = { make, boat: o, w: o, only, scale }, a = (await level('loop', { ...arg, use: [] })).i, b = (await level('loop', { ...arg, use })).i;
  show(slot, lin(a - b), LOOPS[slot].gain, `stand-in ${a} LUFS, recording ${b} at gain 1`);
}
await browser.close(); web.close();
