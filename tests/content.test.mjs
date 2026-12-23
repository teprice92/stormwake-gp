import test from 'node:test'
import assert from 'node:assert/strict'
import { TRACKS } from '../src/content/tracks.js'
import { BOATS } from '../src/content/boats.js'
import { RULESETS } from '../src/content/rules.js'
import { validateTrack, validateBoat, validateRules } from '../src/content/schema.js'
import { generateTrack, generateBoat, generateRuleset } from '../src/content/generate.js'

function valid(check, value) {
  assert.deepEqual(check(value), { ok: true, errors: [] })
  assert.deepEqual(JSON.parse(JSON.stringify(value)), value)
}

for (const [kind, items, count, check] of [
  ['tracks', TRACKS, 6, validateTrack],
  ['boats', BOATS, 10, validateBoat],
  ['rules', RULESETS, 5, validateRules]
]) {
  test(kind + ' ship as valid JSON with unique IDs', () => {
    assert.equal(items.length, count)
    assert.equal(new Set(items.map(item => item.id)).size, items.length)
    for (const item of items) valid(check, item)
    for (const bad of [null, [], {}, 0, { ...items[0], extra: true }]) {
      assert.equal(check(bad).ok, false)
      assert.ok(check(bad).errors.length)
    }
  })
}

for (const [make, check] of [[generateTrack, validateTrack], [generateBoat, validateBoat], [generateRuleset, validateRules]]) {
  test(make.name + ' repeats across 50 seeds', () => {
    const values = Array.from({ length: 50 }, (_, i) => make(i))
    assert.equal(new Set(values.map(item => item.id)).size, 50)
    values.forEach((item, seed) => {
      valid(check, item)
      assert.deepEqual(make(seed), item)
    })
  })
}

test('track options select a palette, clamp width and fall back on invalid laps', () => {
  const opts = { theme: 'ion-quay', width: 80, lapsDefault: -1 }
  const track = generateTrack('dock', opts)
  valid(validateTrack, track)
  assert.deepEqual(track, generateTrack('dock', opts))
  assert.deepEqual(track.theme, TRACKS[2].theme)
  assert.notEqual(track.theme, TRACKS[2].theme)
  assert.equal(track.width, 55)
  assert.equal(track.lapsDefault, TRACKS[2].lapsDefault)
})

test('invalid fields get precise paths', () => {
  const track = structuredClone(TRACKS[0])
  track.spline[2] = [NaN, 0]
  track.props[0].offset = 2
  track.theme.sky = 'red'
  const boat = structuredClone(BOATS[0])
  boat.stats.boost = Infinity
  const rules = structuredClone(RULESETS[0])
  rules.laps = 1.5
  rules.boost.nearMiss = -1
  for (const [report, paths] of [
    [validateTrack(track), ['track.spline[2]', 'track.props[0].offset', 'track.theme.sky']],
    [validateBoat(boat), ['boat.stats.boost']],
    [validateRules(rules), ['rules.laps', 'rules.boost.nearMiss']]
  ]) {
    assert.equal(report.ok, false)
    for (const path of paths) assert.ok(report.errors.some(e => e.startsWith(path)))
  }
})

test('every shipped theme can be selected by ID', () => {
  for (const preset of TRACKS) {
    const track = generateTrack('replay', { theme: preset.id })
    valid(validateTrack, track)
    assert.deepEqual(track.theme, preset.theme)
    assert.equal(track.lapsDefault, preset.lapsDefault)
  }
})
