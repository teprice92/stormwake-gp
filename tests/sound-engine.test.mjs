// v0.17 sound engine: slots, stand-ins, the build tool and the shopping list. Runs on a pretend Web Audio that only keeps the books.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { BY, LOOPS, MACHINE, MOTOR, SHOTS, joinOf, kindOf, seamless, slotOf, trimmed } from '../src/engine/soundSlots.js'
import { AudioAssets } from '../src/engine/audioAssets.js'
import { AmbienceVoice, EngineVoice, TrafficVoice, WeatherVoice } from '../src/engine/engineSound.js'
import { Sfx } from '../src/engine/sfx.js'
import { loadContent } from '../src/engine/content.js'

const root = fileURLToPath(new URL('../', import.meta.url)), read = (f) => readFileSync(join(root, f), 'utf8'), content = await loadContent()
// boatKit.js needs Three.js, so its part names are read off the page.
const PARTS = [...read('src/engine/boatKit.js').split('const PARTS = {')[1].split('\n};')[0].matchAll(/^  (\w+)\(/gm)].map((m) => m[1])

/** Buffers are real, nodes only note what was started. */
function fakeContext() {
  const c = { currentTime: 10, sampleRate: 8000, started: [], osc: 0 }
  const param = () => { const p = { value: 0 }; for (const k of ['setValueAtTime', 'exponentialRampToValueAtTime', 'setTargetAtTime']) p[k] = (v) => { assert.ok(Number.isFinite(v), k); p.value = v }; return p }
  const node = (o = {}) => ({ gain: param(), frequency: param(), Q: param(), playbackRate: param(), connect() {}, disconnect() {}, stop(t) { this.stopped = t }, start(t) { this.at = t; c.started.push(this) }, ...o })
  c.createGain = c.createBiquadFilter = c.createBufferSource = () => node(); c.createOscillator = () => { c.osc++; return node() }
  c.createBuffer = (n, length, sampleRate) => { const d = Array.from({ length: n }, () => new Float32Array(length)); return { numberOfChannels: n, length, sampleRate, duration: length / sampleRate, getChannelData: (i) => d[i], copyToChannel: (x, i) => d[i].set(x) } }
  return c
}
const clip = (gain = 1) => ({ buffer: { duration: 2, mine: true }, gain })

test('names: everything the game asks for is a slot, near misses are not, takes use an underscore', () => {
  for (const s of [...Object.keys(SHOTS), ...Object.keys(MACHINE)]) { assert.equal(kindOf(s), 'shot', s); assert.equal(kindOf(`${s}_2`), 'shot', s) }
  for (const s of Object.keys(LOOPS)) { assert.equal(kindOf(s), 'loop'); assert.equal(kindOf(`${s}_2`), null); assert.ok(joinOf(s) > 0) }
  for (const s of ['voice-finish-2', 'voice-finish-1_2', 'voice-three', 'voice-rival-nia-bell-intro', 'voice-rival-beaten_3', 'voice-final-stretch']) assert.equal(kindOf(s), 'voice', s)
  for (const s of ['menu', 'results', 'race-default', 'race-ember-falls-final']) assert.equal(kindOf(s), 'music', s)
  for (const s of ['engine', 'Land', 'land-2', 'land_1', 'voice-finish-11', 'voice-rival-nia-bell', 'voice-hello', 'ambience', 'constructor', '../x', '']) assert.equal(kindOf(s), null, s)
  assert.equal(slotOf('voice-finish-1_2'), 'voice-finish-1'); assert.equal(slotOf('voice-finish-2'), 'voice-finish-2')
  assert.ok(PARTS.length >= 11); for (const part of PARTS) assert.ok(MOTOR[part] && MACHINE[MOTOR[part][0]], `no motor for ${part}`)
})

test('every effect plays its stand-in without a recording, and only the recording with one', () => {
  for (const [slot, { play }] of Object.entries(SHOTS)) for (const p of [0, 0.5, 1]) {
    let c = fakeContext(); new Sfx(c, {}).play(play, p); assert.ok(c.started.length, `${play} has no stand-in`); assert.ok(!c.started.some((n) => n.buffer?.mine))
    c = fakeContext(); new Sfx(c, {}, (s) => (s === slot ? clip() : null)).play(play, p); assert.equal(c.started.length, 1, slot); assert.ok(c.started[0].buffer.mine && c.started[0].playbackRate.value > 0.5)
  }
  const c = fakeContext(), s = new Sfx(c, {}, () => clip()); s.play('hit', 1); s.play('hit', 1); assert.equal(c.started.length, 1, 'scraping a wall must not stack recordings')
  for (const cue of [...PARTS.flatMap((part) => ['move', 'lock', 'back'].map((what) => ({ do: what, part }))), { do: 'ready' }, { do: 'shut' }]) for (const weight of [0.1, 0.95]) {
    const full = { stage: 1, of: 3, seconds: 0.5, ...cue }, a = fakeContext(), b = fakeContext()
    new Sfx(a, {}).machine(full, weight, 'v', 1); assert.ok(a.started.length, JSON.stringify(cue)); new Sfx(b, {}, () => clip()).machine(full, weight, 'v', 1); assert.equal(b.started.length, 1, JSON.stringify(cue))
  }
})

test('strength: harder is louder, further is later and quieter, a ring streak climbs from the recorded note', () => {
  assert.ok(BY.force(1).gain > BY.force(0.2).gain && BY.near(1).gain > BY.near(0).gain); assert.ok(BY.far(1).delay > BY.far(0).delay && BY.far(1).gain < BY.far(0).gain)
  assert.equal(BY.scale(1 / 12).rate, 1); assert.equal(BY.scale(1).rate, 2 ** (26 / 12)); assert.equal(BY.scale(0).rate, 1)
})

const boat = { speed: 50, throttle: 1, contact: 1, boost: 0, boosting: false, draft: 0, def: { stats: { weight: 0.5 } } }, loops = { low: { duration: 1 }, high: { duration: 1 } }, noise = { duration: 1 }
test('the boat: each part is recorded or not on its own, and the rocket is only heard with boost in the meter', () => {
  const only = (...slots) => (s) => (slots.includes(s) ? clip() : null), make = (take) => { const c = fakeContext(); return [new EngineVoice(c, {}, loops, noise, take), c] }
  for (const slot of [[], ['engine-low'], ['engine-high'], ['hull-water'], ['boost-loop'], ['draft-loop'], ['engine-low', 'engine-high', 'hull-water', 'boost-loop', 'draft-loop']]) {
    const [v, c] = make(only(...slot)); assert.equal(c.started.filter((n) => n.buffer?.mine).length, slot.length, slot.join())
    v.update(boat, 1, 1); assert.equal(v.jetG.gain.value, 0, 'no boost, no rocket'); v.update({ ...boat, boost: 0.5 }, 1, 1); const armed = v.jetG.gain.value; assert.ok(armed > 0)
    v.update({ ...boat, boost: 0.5, boosting: true }, 1, 1); assert.ok(v.jetG.gain.value > 5 * armed); v.stop(); assert.ok(c.started.every((n) => n.stopped > c.currentTime), 'everything it started ends')
  }
  const [solo] = make(only('engine-low')); assert.equal(solo.high, null, 'no synthetic scream over a real engine'); solo.update({ ...boat, speed: 0, throttle: 0 }, 1, 1); const idle = solo.low.playbackRate.value
  solo.update({ ...boat, speed: 80, boosting: true, boost: 1, contact: 0 }, 1, 1); assert.ok(idle > 0.55 && idle < 0.8 && solo.low.playbackRate.value < 2 && solo.low.playbackRate.value > 1.5)
})

test('traffic, weather and ambience take recordings too', () => {
  for (const type of ['police', 'tour', 'creature', 'pool']) for (const rec of [true, false]) { const c = fakeContext(), v = new TrafficVoice(c, {}, loops, noise, type, () => (rec ? clip() : null)); v.update(5, true); if (rec) assert.ok(c.started.length === 1 && c.osc === 0, type); v.stop(); assert.ok(c.started.every((n) => n.stopped)) }
  for (const rec of [true, false]) { const c = fakeContext(), v = new WeatherVoice(c, {}, noise, () => (rec ? clip() : null)); v.update({ rain: 1, wind: 0.5 }); assert.ok(v.rain.gain.value > 0); v.stop(); assert.ok(c.started.every((n) => n.stopped)) }
  const c = fakeContext(), a = new AmbienceVoice(c, {}, clip(0.5)); assert.equal(a.g.gain.value, 0.5); a.set(0.35); assert.ok(a.g.gain.value < 0.2); a.stop(); assert.ok(a.src.stopped)
})

/** Runs `fn` with fetch answering from `files`: name to body, or a status. Data addresses are decoded for real. */
async function served(files, fn) {
  const real = globalThis.fetch, info = console.info, warn = console.warn, asked = []; console.info = console.warn = () => {}
  globalThis.fetch = async (u) => {
    if (u.startsWith('data:')) return { arrayBuffer: async () => Buffer.from(u.split(',')[1], 'base64') }
    const name = u.replace('assets/audio/', ''); asked.push(name); const f = files[name.split('?')[0]]; if (f === 'down') throw new Error('offline')
    return typeof f === 'string' ? { ok: true, status: 200, text: async () => f, json: async () => JSON.parse(f) } : { ok: false, status: f || 404 }
  }
  try { await fn(asked) } finally { globalThis.fetch = real; console.info = info; console.warn = warn }
}
const decoder = () => { const c = fakeContext(); c.decodeAudioData = async () => { const b = c.createBuffer(1, 16000, 8000); b.getChannelData(0).fill(0.5); return b }; return Promise.resolve(c) }
const listed = (clips) => JSON.stringify({ clips })

test('files: only what the list names is asked for, bad entries are ignored, every take can come up', () => served({
  'index.json': listed({ land: { file: 'land.mp3.b64.txt', v: 'ab12', gain: 0.5 }, land_2: { file: 'land_2.mp3.b64.txt' }, 'hull-water': { file: 'hull-water.mp3.b64.txt' }, hit: { file: '../../x' }, nonsense: { file: 'n.txt' }, jump: 7, menu: { file: 'menu.mp3.b64.txt' } }),
  'land.mp3.b64.txt': 'AAAA', 'land_2.mp3.b64.txt': 'AAAA', 'hull-water.mp3.b64.txt': 'AAAA', 'menu.mp3.b64.txt': '<html>' }, async (asked) => {
  const a = new AudioAssets(decoder()); await a.want(['land', 'hit', 'jump', 'smash', 'hull-water']); assert.equal(await a.get('race-nowhere'), null)
  for (const n of ['land', 'land_2', 'hull-water']) assert.ok(await a.get(n)); assert.deepEqual(asked.sort(), ['hull-water.mp3.b64.txt', 'index.json', 'land.mp3.b64.txt?v=ab12', 'land_2.mp3.b64.txt'])
  assert.equal(a.take('smash'), null); const got = new Set(Array.from({ length: 60 }, () => a.take('land').name)); assert.deepEqual([...got].sort(), ['land', 'land_2'])
  assert.equal(a.loops, 1, 'running voices are told about the loop'); assert.ok(a.peek('hull-water').length < 16000, 'its seam is closed'); assert.equal(a.peek('land').length, 16000)
  assert.equal(await a.get('menu'), null, 'a web page is not a song')
  const plain = new AudioAssets(decoder(), { recorded: false }); await plain.index; assert.equal(await plain.get('land'), null); assert.equal(plain.take('land'), null)
}))

test('without the list, music and speech are still found by name and effects stay stand-ins', () => served({ 'voice-go.mp3.b64.txt': 'AAAA' }, async (asked) => {
  const a = new AudioAssets(decoder()); assert.ok(await a.get('voice-go')); assert.equal(await a.get('land'), null); assert.equal(await a.get('ambience-mango-bay'), null); assert.equal(a.take('voice-go'), null); assert.ok(a.peek('voice-go'))
  assert.deepEqual(asked, ['index.json', 'voice-go.mp3.b64.txt'])
}))

test('a network failure is tried again, and long music does not pile up while effects stay', () => {
  const names = ['menu', 'results', 'race-a', 'race-b', 'race-c', 'race-d', 'land', 'voice-go'], files = Object.fromEntries(names.map((n) => [`${n}.mp3.b64.txt`, 'AAAA']))
  files['index.json'] = listed(Object.fromEntries([...names, 'hit'].map((n) => [n, { file: `${n}.mp3.b64.txt` }]))); files['hit.mp3.b64.txt'] = 'down'
  return served(files, async () => {
    const a = new AudioAssets(decoder()); for (const n of ['land', 'voice-go', ...names]) await a.get(n)
    assert.deepEqual(names.filter((n) => a.peek(n)), ['race-a', 'race-b', 'race-c', 'race-d', 'land', 'voice-go']); assert.equal(await a.get('hit'), null); files['hit.mp3.b64.txt'] = 'AAAA'; assert.ok(await a.get('hit'))
  })
})

test('a loop join keeps the level and continues the wave; encoder padding goes first', () => {
  const tone = Float32Array.from({ length: 8000 }, (_, i) => Math.sin(i * 0.1) * 0.5), [d] = seamless([tone], 8000, 0.1); assert.equal(d.length, 7200); assert.ok(Math.abs(d[0] - tone[7200]) < 1e-6); assert.equal(d[1000], tone[1000])
  const padded = new Float32Array(9000); padded.set(tone.map((v) => v + 0.01), 600); assert.ok(Math.abs(trimmed([padded])[0].length - 8000) < 5); assert.equal(trimmed([new Float32Array(100)])[0].length, 100)
})

test('assets/audio holds exactly what its list says, as base64 MP3', () => {
  const dir = join(root, 'assets/audio'), { clips } = JSON.parse(read('assets/audio/index.json')); assert.deepEqual(readdirSync(dir).filter((f) => f.endsWith('.b64.txt')).sort(), Object.values(clips).map((c) => c.file).sort())
  for (const [name, c] of Object.entries(clips)) { assert.ok(kindOf(name), name); const b = Buffer.from(readFileSync(join(dir, c.file), 'utf8').slice(0, 400), 'base64'); assert.ok(b.toString('latin1', 0, 3) === 'ID3' || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0), `${c.file} is not an MP3`) }
  const sw = read('sw.js'); assert.ok(sw.includes('\nassets/audio/index.json\n'), 'the list ships with the release'); assert.ok(sw.includes("!url.pathname.endsWith('/index.json')"), 'and is not kept with the music, which outlives releases')
})

test('this is release 0.17', () => { const v = (f) => /VERSION = '([^']+)'/.exec(read(f))[1]; assert.equal(v('src/engine/version.js'), v('sw.js')); assert.ok(Number(v('sw.js').split('.')[1]) >= 17) })

test('the shopping list names every slot once, only real ones, in the words the content has', () => {
  const doc = read('docs/AUDIO-ASSETS.md'), rows = [...doc.matchAll(/^\| `([a-z0-9_-]+)` \|(.*)$/gm)].map((m) => [m[1], m[2]]), names = rows.map(([n]) => n); assert.equal(new Set(names).size, names.length)
  for (const n of names) assert.ok(kindOf(n), `${n} is not a slot`)
  const said = Object.fromEntries(rows), courses = [...content.tracks, ...content.sprints]; for (const n of [...Object.keys(SHOTS), ...Object.keys(MACHINE), ...Object.keys(LOOPS), 'ambience-default', ...courses.map((t) => `ambience-${t.id}`)]) assert.ok(said[n], `${n} is missing`)
  for (const t of courses) assert.ok(said[`ambience-${t.id}`].includes(content.sound.TRACK_SOUND[t.id].ambience), t.id)
  for (const r of content.rivals) for (const k of ['intro', 'win', 'lose']) assert.ok(said[`voice-rival-${r.id}-${k}`].includes(`"${r.lines[k]}"`), `${r.id} ${k}`)
  const batch1 = doc.split('## How to add clips')[0]; assert.equal(names.filter((n) => batch1.includes(`| \`${n}\` |`)).length, 9)
  for (const [n, rest] of rows) if (['shot', 'loop', 'ambience'].includes(kindOf(n))) { const s = Number(/([\d.]+) s \|/.exec(rest)[1]); assert.ok(s >= 0.5 && s <= 22, `${n}: ${s} s`) }
})

test('the build tool levels, trims, lists, refuses and removes', { skip: spawnSync('ffmpeg', ['-version']).error ? 'no ffmpeg' : false }, () => {
  const src = mkdtempSync(join(tmpdir(), 'sw-src-')), out = mkdtempSync(join(tmpdir(), 'sw-out-')), tool = join(root, 'tools/build-audio.mjs'), run = (...a) => spawnSync('node', [tool, ...a, '--out', out]), list = () => JSON.parse(readFileSync(join(out, 'index.json'), 'utf8')).clips
  const tone = (name, vol, lead = 0, len = 0.6) => execFileSync('ffmpeg', ['-loglevel', 'error', '-f', 'lavfi', '-i', `sine=f=440:d=${len}`, '-af', `volume=${vol},adelay=${lead}`, join(src, name)])
  const loud = (f) => { const mp3 = join(src, 'check.bin'); writeFileSync(mp3, Buffer.from(readFileSync(join(out, f), 'utf8'), 'base64')); const log = spawnSync('ffmpeg', ['-hide_banner', '-i', mp3, '-af', 'apad=pad_dur=1,ebur128', '-f', 'null', '-']).stderr.toString(); rmSync(mp3); return Math.max(...[...log.matchAll(/ M:\s*(-?[\d.]+)/g)].map((m) => Number(m[1]))) }
  try {
    tone('land.wav', 0.1, 300); tone('land_2.wav', 2); tone('engine-low.wav', 0.5, 0, 2); writeFileSync(join(src, 'clips.json'), '{"land":{"gain":0.5}}'); let r = run(src, '--dry'); assert.equal(r.status, 0, r.stderr.toString()); assert.ok(!existsSync(join(out, 'index.json')))
    r = run(src); assert.equal(r.status, 0, r.stderr.toString()); const clips = list(); assert.deepEqual(Object.keys(clips), ['engine-low', 'land', 'land_2']); assert.equal(clips.land.gain, 0.5); assert.match(clips.land.v, /^[0-9a-f]{8}$/)
    assert.ok(Math.abs(loud(clips.land.file) + 16) < 1 && Math.abs(loud(clips.land_2.file) + 16) < 1, 'quiet and loud takes come out alike'); const size = (f) => readFileSync(join(out, f)).length; assert.ok(size(clips.land.file) < size(clips.land_2.file) * 1.2, 'the silence in front is gone')
    tone('lnad.wav', 1); r = run(src); assert.equal(r.status, 1); assert.match(r.stderr.toString(), /lnad/); rmSync(join(src, 'lnad.wav')); execFileSync('ffmpeg', ['-loglevel', 'error', '-f', 'lavfi', '-i', 'anullsrc=d=1', join(src, 'hit.wav')]); r = run(src); assert.equal(r.status, 1); assert.match(r.stderr.toString(), /hit\.wav is silent/)
    assert.equal(run('--remove', 'land').status, 0); assert.ok(!list().land && !existsSync(join(out, clips.land.file)) && list().land_2)
  } finally { rmSync(src, { recursive: true }); rmSync(out, { recursive: true }) }
})
