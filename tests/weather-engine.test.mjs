import test from 'node:test'
import assert from 'node:assert/strict'
import { Boat, normalizeBoost } from '../src/engine/boat.js'
import { Race } from '../src/engine/race.js'
import { Track } from '../src/engine/track.js'
import { GUST, Weather } from '../src/engine/weather.js'
import { configureWaves, waveHeight, waveState } from '../src/engine/waves.js'
import { resolveTheme } from '../src/engine/content.js'
import { TRACKS, WEATHER_PHASES, weatherAt } from '../src/content/tracks.js'
import { BOATS } from '../src/content/boats.js'
import { RULESETS, TIME_TRIAL } from '../src/content/rules.js'

const DT = 1 / 120, def = TRACKS.find(t => t.id === 'squall-line'), track = new Track(def)
const over = (seconds, seed, fn, d = def) => {
  const w = new Weather(t => weatherAt(d, t, 'race'), seed)
  for (let i = 1; i <= seconds / DT; i++) { w.step(DT, i * DT); fn(w, i * DT); w.events.length = 0 }
  return w
}
const stormy = phase => () => ({ ...WEATHER_PHASES[phase], phase, nextPhase: null, remainingSec: 9, warning: false })
test.beforeEach(() => configureWaves(1, 1))
test.after(() => configureWaves(1, 1))

test('every change of weather is announced seconds before it is felt', () => {
  for (const d of TRACKS) {
    let told = null, changes = 0, was = null
    over(150, 1, (w, t) => {
      for (const e of w.events) {
        if (e.type === 'warn') told = { phase: e.phase, t, wave: w.now.waveAmpMult }
        if (e.type === 'phase' && t > 1) { changes++; assert.equal(told?.phase, e.phase); assert.ok(t - told.t > 4.5, `${d.id}: ${t - told.t}`) }
      }
      if (told && t - told.t < 1.5) assert.equal(w.now.waveAmpMult, told.wave, 'nothing moves yet')
      if (was !== null) assert.ok(Math.abs(waveState.amp - was) < 0.01, 'the sea never jumps')
      was = waveState.amp
    }, d)
    assert.ok(changes >= 4, d.id)
  }
})

test('a gust warns first, builds up, and passes', () => {
  let started = null, gusts = 0, last = 0
  over(200, 5, (w, t) => {
    if (w.events.some(e => e.type === 'gust')) { started = t; gusts++ }
    if (w.gust.power > 0) assert.ok(t - started >= GUST.tell - DT)
    assert.ok(Math.abs(w.wind.level - last) < 0.02, 'no jolts'); last = w.wind.level
    assert.ok(w.wind.level <= 1)
  })
  assert.ok(gusts > 8)
})

test('lightning keeps to storms, near its rate, and never flickers', () => {
  const at = []
  over(400, 9, (w, t) => { if (w.events.some(e => e.type === 'flash')) { at.push(t); assert.ok(w.now.lightningHz > 0) } assert.ok(w.flash >= 0 && w.flash <= 1) })
  assert.ok(at.length > 6 && at.length < 40, `${at.length}`)
  at.slice(1).forEach((t, i) => assert.ok(t - at[i] >= 2.5))
  over(200, 9, w => assert.equal(w.flash, 0), TRACKS.find(t => t.id === 'copper-cut'))
})

test('the same seed gives the same weather', () => {
  const log = seed => { const out = []; over(60, seed, w => out.push(w.wind.x, w.wind.z, w.flash)); return out }
  assert.deepEqual(log(3), log(3)); assert.notDeepEqual(log(3), log(4))
})

test('a gust shoves a boat aside but never across the course, and not at all on the grid', () => {
  const flat = { locate: (x, z, i, o = {}) => Object.assign(o, { i: 0, s: 0, lat: 0, tx: 0, tz: 1 }), limit: (s, l, o) => Object.assign(o, { over: -9, side: 1, path: null }), rampAt: () => null, at: () => ({ x: 0, z: 0, yaw: 0 }), index: () => 0, n: 100 }
  const drift = (boat, speed) => {
    const w = new Weather(stormy('storm'), 1), b = new Boat(boat, normalizeBoost(), 'x'); configureWaves(0.05, 1)
    b.place(flat, 0, 0, 0); b.vz = speed; w.from = Math.PI / 2; let from = null, far = 0
    for (let i = 1; i < 2400; i++) {
      w.step(DT, i * DT); b.step(DT, i * DT, { throttle: speed ? 1 : 0, brake: 0, steer: 0 }, flat, w.wind)
      if (w.gust.power > 0) { from ??= b.x; far = Math.abs(b.x - from) } else if (from !== null) break
    }
    return far
  }
  const half = Math.min(...TRACKS.map(t => t.width)) / 2
  for (const b of BOATS) { const m = drift(b, 45); assert.ok(m > 1.5 && m < half * 0.4, `${b.id}: ${m} m`) }
  assert.ok(drift(BOATS[0], 0) < 0.5)
  const race = new Race({ track, rules: RULESETS[0], humans: [BOATS[0]], pool: BOATS, weather: () => stormy('storm')() })
  while (race.clock < -DT * 2) { race.step(DT, []); assert.equal(race.weather.wind.level, 0); assert.equal(race.weather.now.phase, 'calm') }
})

test('a time trial is the same run with weather as without, to the last bit', () => {
  const lap = weather => {
    configureWaves(def.theme.waveAmp, def.theme.waveSpeed, track.levelField())
    const race = new Race({ track, rules: TIME_TRIAL, humans: [BOATS[2]], pool: BOATS, seed: 3, weather }), e = race.humans[0]
    while (e.finishTime === null && race.clock < 200) { race.step(DT, [{ ...e.driver.update(DT, e.boat, track, race.boats, race.pickups) }]); e.boat.events.length = 0; assert.equal(waveState.amp, waveState.base) }
    return race.trial.run
  }
  const run = lap(weatherAt); assert.ok(run.samples.length > 100); assert.deepEqual(run, lap(null))
})

test('weather gives no boost', () => {
  const race = new Race({ track, rules: { ...RULESETS[0], aiCount: 4 }, humans: [BOATS[0]], pool: BOATS, weather: weatherAt }); race.pickups.list.length = 0
  while (race.clock < 45) { race.step(DT, [{ throttle: 1, brake: 0, steer: 0, boost: true, jump: true, reset: false }]); for (const b of race.boats) { assert.equal(b.boost, 0); b.events.length = 0 } }
})

test('the AI gets round every track in its weather, on real waves, without help', () => {
  for (const d of TRACKS) {
    const t = new Track(d), th = resolveTheme(d); configureWaves(th.waveAmp, th.waveSpeed, t.levelField())
    const race = new Race({ track: t, rules: { ...RULESETS[0], aiCount: 6 }, humans: [], pool: BOATS, seed: 2, laps: 1, weather: weatherAt }); let respawns = 0
    while (race.finished < 6 && race.clock < 120) { race.step(DT, []); for (const b of race.boats) { respawns += b.events.filter(e => e.type === 'respawn').length; b.events.length = 0; assert.ok(Number.isFinite(b.x + b.y + b.z)) } }
    assert.equal(race.finished, 6, d.id); assert.ok(respawns <= 1, `${d.id}: ${respawns} respawns`)
  }
})

test('a broken sample means calm, not broken boats', () => {
  for (const bad of [null, undefined, {}, { ...WEATHER_PHASES.storm, windStrength: NaN }, { ...WEATHER_PHASES.storm, waveAmpMult: 'high' }]) {
    const w = new Weather(() => bad, 1); w.step(DT, 5)
    assert.equal(w.now.phase, 'calm'); assert.equal(w.wind.x, 0); assert.equal(waveState.amp, 1)
  }
})

test('no storm raises the sea past the engine limit, and a new track starts from its own', () => {
  configureWaves(2.9, 1); const w = new Weather(stormy('storm'), 1); w.step(DT, 1); assert.equal(waveState.amp, 3)
  configureWaves(0.5, 1); assert.equal(waveState.amp, 0.5)
  const low = waveHeight(10, 10, 1); w.step(DT, 1); assert.ok(Math.abs(waveHeight(10, 10, 1) - low * 1.36) < 1e-9)
})
