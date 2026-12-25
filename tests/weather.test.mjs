import test from 'node:test'
import assert from 'node:assert/strict'
import { TRACKS } from '../src/content/tracks.js'
import { TIME_TRIAL } from '../src/content/rules.js'
import { validateWeatherPhase, validateWeatherProfile } from '../src/content/schema.js'
import {
  DEFAULT_WEATHER, WEATHER_PHASES, WEATHER_PROFILES, weatherAt, weatherForTrack
} from '../src/content/tracks.js'

test('every shipped track has a valid profile and unknown IDs use the fallback', () => {
  assert.deepEqual(Object.keys(WEATHER_PROFILES).sort(), TRACKS.map(t => t.id).sort())
  for (const profile of [...Object.values(WEATHER_PROFILES), DEFAULT_WEATHER]) {
    assert.deepEqual(validateWeatherProfile(profile).errors, [])
  }
  for (const id of ['generated-42', 'constructor']) assert.equal(weatherForTrack({ id }), DEFAULT_WEATHER)
  for (const patch of [{ peak: 'hail' }, { calmSec: 11 }, { peakSec: 17 }, { boost: 1 }]) {
    assert.equal(validateWeatherProfile({ ...DEFAULT_WEATHER, ...patch }).ok, false)
  }
})

test('phase parameters stay finite and bounded', () => {
  for (const phase of Object.values(WEATHER_PHASES)) assert.deepEqual(validateWeatherPhase(phase).errors, [])
  for (const key of Object.keys(WEATHER_PHASES.calm)) {
    for (const bad of [NaN, Infinity, -1, 2, '0']) {
      assert.equal(validateWeatherPhase({ ...WEATHER_PHASES.calm, [key]: bad }).ok, false)
    }
  }
})

test('each cycle warns before blending, reaches its peak and recovers smoothly', () => {
  for (const track of TRACKS) {
    const { peak, calmSec, peakSec } = weatherForTrack(track)
    const phases = ['calm', 'chop', 'squall', 'storm']
    phases.splice(phases.indexOf(peak) + 1, Infinity, 'clearing')
    let start = 0
    for (const phase of phases) {
      const end = start + ({ calm: calmSec, clearing: 12, [peak]: peakSec }[phase] ?? 10)
      const next = weatherAt(track, end)
      assert.equal(weatherAt(track, end - 6).warning, false)
      const cue = weatherAt(track, end - 5)
      assert.equal(cue.phase, phase)
      assert.equal(cue.warning, true)
      assert.equal(cue.nextPhase, next.phase)
      const mid = weatherAt(track, end - 1.5)
      for (const [key, value] of Object.entries(WEATHER_PHASES[phase])) {
        assert.equal(cue[key], value)
        assert.ok(Math.abs(mid[key] - (value + next[key]) / 2) < 1e-9)
      }
      start = end
    }
    assert.deepEqual(weatherAt(track, start), weatherAt(track, 0))
  }
})

test('trial ghosts always get baseline conditions', () => {
  for (const track of [...TRACKS, { id: 'custom' }]) {
    for (const t of [0, 11, 36, 600]) {
      assert.deepEqual(weatherAt(track, t, TIME_TRIAL.mode), {
        phase: 'calm', nextPhase: null, remainingSec: null, warning: false,
        waveAmpMult: 1, windStrength: 0, gustiness: 0, rainIntensity: 0, fogDensity: 0, lightningHz: 0
      })
    }
  }
})
