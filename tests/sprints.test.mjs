import test from 'node:test'
import assert from 'node:assert/strict'
import {
  SPRINTS, TRACKS, SPRINT_WEATHER_PROFILES, weatherForTrack, hazardsForTrack
} from '../src/content/tracks.js'
import { validateSprint, validateWeatherProfile, validateHazardProfile } from '../src/content/schema.js'
import { RIVALS } from '../src/content/rivals.js'
import { TIME_TARGETS } from '../src/content/rules.js'

test('sprint IDs stay separate from circuits and home rivals, and the first two keep their records without medals', () => {
  assert.deepEqual(SPRINTS.slice(0, 2).map(s => s.id), ['ember-falls', 'polar-relay'])
  for (const { id } of SPRINTS) {
    assert.ok(!TRACKS.some(t => t.id === id))
    assert.ok(!RIVALS.some(r => r.trackId === id))
  }
  for (const { id } of SPRINTS.slice(0, 2)) assert.ok(!Object.hasOwn(TIME_TARGETS, id))
})

for (const course of SPRINTS) {
  test(course.name + ' has an open route with marked checkpoints and pickups', () => {
    const { spline, checkpoints, props } = course
    assert.deepEqual(validateSprint(course), { ok: true, errors: [] })
    assert.equal(course.type, 'sprint')
    assert.ok(!Object.hasOwn(course, 'lapsDefault'))
    assert.notDeepEqual(spline[0], spline.at(-1))
    for (const t of [0, 1]) assert.ok(props.some(p => p.type === 'arch' && p.t === t))
    assert.ok(checkpoints.length)
    let previous = 0
    for (const t of checkpoints) {
      assert.ok(previous < t && t < 1)
      const gate = props.filter(p => p.type === 'buoy' && p.t === t)
      assert.ok(gate.some(p => p.offset < 0) && gate.some(p => p.offset > 0))
      previous = t
    }
    assert.ok(props.some(p => p.type === 'boost' && p.t > 0 && p.t < checkpoints[0]))
  })

  // What the later ones have is checked in sprint-expansion-content.test.mjs.
  if (SPRINTS.indexOf(course) < 2) test(course.name + ' resolves weather and race-only hazards', () => {
    const polar = course.id === 'polar-relay'
    const weather = weatherForTrack(course)
    assert.deepEqual(weather, SPRINT_WEATHER_PROFILES[course.id])
    assert.ok(validateWeatherProfile(weather).ok)
    assert.equal(weather.peak, polar ? 'squall' : 'chop')
    const hazards = hazardsForTrack(course)
    assert.ok(validateHazardProfile(hazards).ok)
    assert.deepEqual(hazards.waveMachines.map(h => h.t), polar ? [.46] : [])
    assert.deepEqual(hazards.whirlpools.map(h => h.t), polar ? [.71] : [])
    assert.deepEqual(hazardsForTrack(course, 'time-trial'), { waveMachines: [], whirlpools: [] })
  })
}

test('validator rejects circuit settings, closed routes, missing pickups and invalid gates', () => {
  const course = SPRINTS[0]
  for (const change of [
    { type: 'circuit' }, { lapsDefault: 1 },
    { spline: [...course.spline, course.spline[0]] },
    { props: course.props.filter(p => p.type !== 'boost') },
    ...[undefined, [], [0], [1], [.5, .5], [.6, .4], [NaN]].map(checkpoints => ({ checkpoints }))
  ]) {
    const result = validateSprint({ ...course, ...change })
    assert.equal(result.ok, false)
    assert.ok(result.errors.length)
  }
})
