import { test as nodeTest } from 'node:test'
import assert from 'node:assert/strict'
import { Boat, normalizeBoost } from '../src/engine/boat.js'
import { Race } from '../src/engine/race.js'
import { Track } from '../src/engine/track.js'
import { WaterToys, toyNames } from '../src/engine/waterToys.js'
import { configureWaves, setToys, showToys, toyState, waveHeight, waveSample } from '../src/engine/waves.js'
import { resolveTheme } from '../src/engine/content.js'
import { TRACKS, hazardsForTrack, weatherAt } from '../src/content/tracks.js'
import { BOATS } from '../src/content/boats.js'
import { RULESETS, TIME_TRIAL } from '../src/content/rules.js'

const DT = 1 / 120, POOL = { t: .3, offset: .6, radius: 13, strength: .75, telegraphM: 130, escapeSec: 1.25 }
const MACHINE = { t: .3, offset: -.55, periodSec: 6, amplitude: 2.5, telegraphSec: 2, escapeSec: 2.5 }
const def = TRACKS.find(t => t.id === 'squall-line'), track = new Track(def)
const some = TRACKS.filter(d => { const p = hazardsForTrack(d, 'race'); return p.whirlpools.length + p.waveMachines.length })
const make = (whirlpools, waveMachines, t = track) => new WaterToys(t, { whirlpools, waveMachines })
// Open, flat water all round, for boats alone with a toy.
const open = { length: 1e4, half: 500, h: null, n: 100, k: new Float32Array(100), at: (s, lat = 0, o = {}) => Object.assign(o, { x: -lat, y: 0, z: s, tx: 0, tz: 1, yaw: 0 }), index: () => 0,
  locate: (x, z, i, o = {}) => Object.assign(o, { i: 0, s: z, lat: -x, tx: 0, tz: 1 }), limit: (s, l, o) => Object.assign(o, { over: 0, side: 1, path: null }), rampAt: () => null }
const go = (toys, boat, { s, lat = 0, speed, boost = 0, seconds = 5, clock = 1, input = () => ({}) }) => {
  const b = new Boat(boat, normalizeBoost(), 'x'), log = []; b.place(open, s, lat, 0); b.vz = b.speed = speed; b.boost = boost
  for (let i = 1; i <= seconds / DT; i++) {
    toys?.step(DT, clock + i * DT); b.step(DT, i * DT, { throttle: 1, brake: 0, steer: 0, ...input(b) }, open, null, toys)
    log.push({ v: b.speed, held: b.whirl?.t || 0, free: !!b.whirl?.free, on: b.whirl, boost: b.boost }); assert.ok(Number.isFinite(b.x + b.y + b.z + b.yaw))
  }
  return { b, log, events: b.events.map(e => e.type) }
}
const pool = () => make([{ ...POOL, t: .1, offset: 0 }], [], open), machine = () => make([], [{ ...MACHINE, t: .1, offset: 0 }], open)
// Not beforeEach: index.js runs every file in one process, where a hook here would reach the other files' tests too.
const test = (name, fn) => nodeTest(name, () => { configureWaves(.05, 1); try { fn() } finally { configureWaves(1, 1) } })

test('slopes and speeds of the water match its height, so boats sit on what the shaders draw', () => {
  configureWaves(1, 1); const t = make([POOL], [{ ...MACHINE, t: .6 }]), e = 1e-3, h = (x, z) => waveSample(x, z, 5, {}).h
  for (const clock of [2.2, 2.7, 3.3]) for (const o of [...t.pools, ...t.machines]) for (let i = 0; i < 200; i++) {
    t.step(DT, clock); const x = o.x + Math.sin(i * 1.7) * 40, z = o.z + Math.cos(i * 2.3) * 40, w = waveSample(x, z, 5, {})
    assert.ok(Math.abs((h(x + e, z) - h(x - e, z)) / 2 / e - w.dx) < 1e-3); assert.ok(Math.abs((h(x, z + e) - h(x, z - e)) / 2 / e - w.dz) < 1e-3); assert.equal(waveHeight(x, z, 5), w.h)
  }
  const at = c => { t.step(DT, c); return waveSample(t.machines[0].x + 3, t.machines[0].z, 5, {}) }, w = { ...at(2.3) }, still = (setToys(), waveSample(t.machines[0].x + 3, t.machines[0].z, 5, {}).dt)
  assert.ok(Math.abs((at(2.301).h - at(2.299).h) / .002 + still - w.dt) < .05)
})

test('a wave machine warns, sends its waves, and leaves the water quiet again', () => {
  const t = machine(), m = t.machines[0]; let told = null, last = 0, starts = 0
  t.step(DT, -1); assert.equal(m.phase, 'quiet'); assert.equal(m.env, 0)
  for (let i = 1; i < 30 / DT; i++) {
    const c = i * DT; t.step(DT, c); for (const e of t.events) { if (e.type === 'tell') told = c; else { starts++; assert.ok(c - told >= MACHINE.telegraphSec - 2 * DT) } } t.events.length = 0
    const into = c % MACHINE.periodSec; if (into < MACHINE.telegraphSec || into >= MACHINE.periodSec - MACHINE.escapeSec) assert.equal(m.env, 0)
    assert.ok(Math.abs(m.env - last) < .05, 'the water never jumps'); last = m.env
  }
  assert.equal(starts, 5)
})

test('riding a wave pays, and nobody is thrown far', () => {
  for (const boat of BOATS) for (const [speed, at] of [[25, 1.6], [48, 1.3]]) {
    const o = { s: 955, speed, clock: at, seconds: 2.4 }, wave = go(machine(), boat, o), calm = (setToys(), go(null, boat, o))
    assert.ok(wave.b.z > calm.b.z + 1, `${boat.id} at ${speed}: ${(wave.b.z - calm.b.z).toFixed(1)} m`); assert.ok(wave.events.includes('surf'))
    assert.ok(wave.b.boost === 0 && !wave.events.includes('hit'))
    assert.ok(Math.max(0, ...wave.b.events.filter(e => e.type === 'land').map(e => e.air)) < 1.2)
  }
})

test('a whirlpool holds nobody longer than its escape time, then leaves them be until they are out', () => {
  for (const boat of BOATS) for (const [s, lat, speed] of [[1000, 3, 0], [993, -5, 6], [985, 0, 20], [985, 6, 45]]) {
    const { b, log } = go(pool(), boat, { s, lat, speed, seconds: 8 })
    assert.ok(Math.max(...log.map(l => l.held)) <= POOL.escapeSec + DT)
    let free = false; for (const l of log) { if (free && l.on) assert.ok(l.free); free = l.free }
    assert.ok(!b.whirl && Math.hypot(b.x, b.z - 1000) > 13, `${boat.id} gets out by itself`); assert.ok(b.speed > 25); assert.equal(b.boost, 0)
  }
})

test('boost and helm are the way out, and doing nothing costs speed', () => {
  for (const boat of BOATS) {
    const o = { s: 984, lat: 3, speed: 40, seconds: 1.4 }, dead = go(pool(), boat, o), calm = (setToys(), go(null, boat, o))
    const helm = go(pool(), boat, { ...o, input: b => ({ steer: b.whirl && !b.whirl.free ? 1 : 0 }) }), rocket = go(pool(), boat, { ...o, boost: 1, input: () => ({ boost: true }) })
    const left = r => r.log.reduce((a, l) => a + (l.on && !l.free ? DT : 0), 0)
    assert.ok(dead.b.z < calm.b.z - 2, `${boat.id} loses ground`); assert.ok(dead.log.at(-1).v > 12, 'but never much more than that')
    assert.ok(left(rocket) < left(dead), 'boost'); assert.ok(helm.b.x < dead.b.x - 1, 'helm'); assert.ok(rocket.b.z > dead.b.z + 5)
  }
})

test('its inner side runs with the course', () => {
  for (const offset of [.6, -.6]) { const p = make([{ ...POOL, offset }], []).pools[0], d = -Math.sign(offset), nx = -p.tz * d, nz = p.tx * d; assert.ok((-nz * p.tx + nx * p.tz) * p.spin > .99) }
})

test('bad weather brings a whirlpool up to its full strength, never past it', () => {
  const t = pool(), p = t.pools[0]; t.step(DT, 5, 0); const calm = p.power; t.step(DT, 5, .85); assert.ok(p.power > calm); t.step(DT, 5, 9); assert.equal(p.power, POOL.strength)
})

test('players are told in time, and the middle of the course stays clear', () => {
  for (const d of some) {
    const t = new Track(d), w = new WaterToys(t, hazardsForTrack(d, 'race'))
    for (const p of w.pools) { assert.equal(w.ahead(p.s - p.r - p.tell + 1)?.toy, p, d.id); assert.ok(Math.abs(p.lat) > p.r * .75) }
    for (const m of w.machines) { w.step(DT, m.tell / 2); assert.equal(w.ahead(m.s - m.long - 200)?.toy, m, d.id); assert.ok(Math.abs(m.lat) - m.wide >= 2) }
  }
})

test('a time trial has no toys, whatever the content says, and is the same run to the last bit', () => {
  const lap = toys => {
    configureWaves(def.theme.waveAmp, def.theme.waveSpeed, track.levelField())
    const race = new Race({ track, rules: TIME_TRIAL, humans: [BOATS[2]], pool: BOATS, seed: 3, toys }), e = race.humans[0]; assert.equal(race.toys.active, false)
    while (e.finishTime === null && race.clock < 200) { race.step(DT, [{ ...e.driver.update(DT, e.boat, track, race.boats, race.pickups) }]); e.boat.events.length = 0 }
    return race.trial.run
  }
  const run = lap(() => ({ whirlpools: [POOL], waveMachines: [MACHINE] })); assert.ok(run.samples.length > 100); assert.deepEqual(run, lap(null))
})

test('the AI gets round every track that has them, at every level, in the weather', () => {
  for (const d of some) for (const difficulty of ['easy', 'normal', 'hard']) {
    const t = new Track(d), th = resolveTheme(d); configureWaves(th.waveAmp, th.waveSpeed, t.levelField())
    const race = new Race({ track: t, rules: { ...RULESETS[0], aiCount: 6 }, humans: [], pool: BOATS, seed: 4, laps: 1, difficulty, weather: weatherAt, toys: hazardsForTrack }); let respawns = 0, caught = 0
    assert.ok(race.toys.active)
    while (race.finished < 6 && race.clock < 120) { race.step(DT, []); for (const b of race.boats) { for (const e of b.events) { respawns += e.type === 'respawn'; caught += e.type === 'whirl' } b.events.length = 0 } }
    assert.equal(race.finished, 6, d.id); assert.ok(respawns <= 1, `${d.id} ${difficulty}: ${respawns} respawns`); assert.ok(caught <= 3, `${d.id} ${difficulty}: ${caught} caught`)
  }
})

test('toys go with their race, and a broken profile makes none', () => {
  make([POOL], [MACHINE]); assert.deepEqual([...toyState.count], [1, 1]); configureWaves(1, 1); assert.deepEqual([...toyState.count], [0, 0])
  for (const bad of [null, undefined, {}, { whirlpools: 3, waveMachines: null }]) { const t = new WaterToys(track, bad); t.step(DT, 1); assert.equal(t.active, false); assert.equal(t.ahead(0), null) }
  const w = make([{ t: NaN, radius: 'big' }], [{}]); w.step(DT, 2.5); assert.ok(Number.isFinite(waveHeight(w.pools[0].x, w.pools[0].z, 1)))
  // A long course may have more than the shaders hold: the boats feel them all, and a view is drawn with the nearest.
  const many = make(Array.from({ length: 9 }, (_, i) => ({ ...POOL, t: 0.1 + i * 0.09 })), []); many.step(DT, 1); assert.equal(many.pools.length, 9); assert.equal(toyState.count[0], 4)
  for (const p of many.pools) { showToys(p.x + 2, p.z); assert.equal(toyState.count[0], 4); assert.ok(Math.hypot(toyState.pools[0] - p.x, toyState.pools[1] - p.z) < 0.01); assert.ok(waveHeight(p.x, p.z, 1) < waveHeight(p.x + p.r * 3, p.z, 1)) }
})

test('track select names the hazards, and none for a time trial', () => {
  assert.deepEqual(toyNames({ whirlpools: [1], waveMachines: [1] }), ['WHIRLPOOL', 'WAVE MACHINE'])
  for (const none of [false, null, undefined, {}, { whirlpools: [], waveMachines: [] }]) assert.deepEqual(toyNames(none), [])
})
