import test from 'node:test'
import assert from 'node:assert/strict'
import { Track } from '../src/engine/track.js'
import { resolveTheme } from '../src/engine/content.js'
import { SPRINTS, TRACKS, TRACK_SOUND, TRACK_SCENERY, SPRINT_WEATHER_PROFILES,
  HAZARD_PROFILES, weatherAt, hazardsForTrack, soundForTrack, sceneryForTrack } from '../src/content/tracks.js'
import { validateSprint, validateWeatherProfile, validateHazardProfile } from '../src/content/schema.js'
import { TIME_TARGETS, medalForTime } from '../src/content/rules.js'

const routes = [
  ['pearl-lagoon', 5163, 13, 'tropical'],
  ['neon-strait', 6419, 16, 'neon'],
  ['ember-traverse', 7786, 19, 'storm'],
  ['polar-passage', 10000, 24, 'arctic']
]

test('long courses have their own IDs alongside the original sprints', () => {
  const ids = [...TRACKS, ...SPRINTS].map(t => t.id)
  assert.equal(new Set(ids).size, ids.length)
  for (const id of ['ember-falls', 'polar-relay', ...routes.map(r => r[0])])
    assert.ok(SPRINTS.some(s => s.id === id), id)
})

for (const [id, metres, gates, biome] of routes) {
  test(id + ' covers the full run with scenery, pickups and trial targets', () => {
    const s = SPRINTS.find(s => s.id === id)
    assert.deepEqual(validateSprint(s).errors, [])
    assert.equal(resolveTheme(s).biome, biome)
    assert.ok(Math.abs(new Track(s).length - metres) < 2)
    assert.equal(s.checkpoints.length, gates)
    assert.ok(new Set(s.legs.map(l => l.set)).size >= 3)
    const pickups = s.props.filter(p => p.type === 'boost').map(p => p.t)
    assert.ok(pickups[0] > 0 && pickups[0] < s.checkpoints[0])
    for (const [i, t] of [...pickups, 1].entries())
      assert.ok(t - (pickups[i - 1] ?? 0) <= .2)
    assert.ok(TRACK_SOUND[id]?.ambience && TRACK_SOUND[id].music && TRACK_SCENERY[id]?.direction)
    assert.deepEqual(soundForTrack(s), TRACK_SOUND[id])
    assert.deepEqual(sceneryForTrack(s), TRACK_SCENERY[id])
    assert.deepEqual(validateWeatherProfile(SPRINT_WEATHER_PROFILES[id]).errors, [])
    assert.deepEqual(validateHazardProfile(HAZARD_PROFILES[id]).errors, [])
    assert.deepEqual(hazardsForTrack(s, 'race'), HAZARD_PROFILES[id])
    assert.deepEqual(hazardsForTrack(s, 'time-trial'), { waveMachines: [], whirlpools: [] })
    for (const t of [0, 33, 67, 150, 240]) assert.equal(weatherAt(s, t, 'time-trial').phase, 'calm')
    for (const [medal, pace] of Object.entries({ gold: 43, silver: 35, bronze: 28 })) {
      const seconds = TIME_TARGETS[id][medal]
      assert.ok(Math.abs(metres / seconds - pace) < 1)
      assert.equal(medalForTime(id, seconds), medal)
    }
  })
}

test('scenery must progress to the finish with known sets and complete palettes', () => {
  const s = SPRINTS.find(s => s.id === 'pearl-lagoon')
  const last = s.legs.at(-1)
  for (const legs of [[], [last, last], s.legs.slice(1, -1), [{ ...last, set: 'unknown' }], [{ ...last, land: {} }]])
    assert.equal(validateSprint({ ...s, legs }).ok, false)
})
