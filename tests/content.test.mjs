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
  rules.boost.pickupAmount = -1
  for (const [report, paths] of [
    [validateTrack(track), ['track.spline[2]', 'track.props[0].offset', 'track.theme.sky']],
    [validateBoat(boat), ['boat.stats.boost']],
    [validateRules(rules), ['rules.laps', 'rules.boost.pickupAmount']]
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

test('legacy boost fields are unknown even with valid pickup settings', () => {
  for (const key of ['airPerSec', 'nearMiss']) {
    const rules = structuredClone(RULESETS[0])
    rules.boost[key] = 9
    assert.deepEqual(validateRules(rules).errors, ['rules.boost.' + key + ': unknown field'])
  }
})

test('pickup settings are required and bounded', () => {
  for (const [key, value] of [['pickupAmount', 1.1], ['pickupSpacing', 0], ['pickupRespawnSec', -1]]) {
    const rules = structuredClone(RULESETS[0])
    rules.boost[key] = value
    assert.ok(validateRules(rules).errors[0].startsWith('rules.boost.' + key + ': expected'))
    delete rules.boost[key]
    assert.deepEqual(validateRules(rules).errors, ['rules.boost.' + key + ': required'])
  }
})

test('authored pickups follow the intended racing lines', () => {
  for (const [id, t, offset] of [
    ['mango-bay', .055, .24], ['squall-line', .54, -.42], ['copper-cut', .405, -.72]
  ]) {
    const track = TRACKS.find(item => item.id === id)
    valid(validateTrack, track)
    assert.deepEqual(track.props.filter(p => p.type === 'boost' && p.t === t).map(p => p.offset), [offset])
  }
})

test('only boost props accept an optional blue or red tier', () => {
  const prop = { type: 'boost', t: .5, offset: 0, scale: 1 }
  const track = { ...TRACKS[0], props: [prop] }
  valid(validateTrack, track)
  for (const tier of ['blue', 'red']) {
    prop.tier = tier
    valid(validateTrack, track)
  }
  for (const [type, tier] of [['boost', 'green'], ['rock', 'red']]) {
    Object.assign(prop, { type, tier })
    assert.match(validateTrack(track).errors[0], /^track\.props\[0\]\.tier:/)
  }
})

test('authored reds reward reachable edge lines', () => {
  const reds = TRACKS.flatMap(track => track.props.filter(p => p.tier === 'red'))
  assert.ok(reds.length >= 4)
  for (const p of reds) assert.ok(Math.abs(p.offset) >= .7 && Math.abs(p.offset) <= .8)
})

test('Arcade and Hurricane cover a cluster interval at 50 m/s on base pickups', () => {
  for (const id of ['arcade', 'hurricane']) {
    const b = RULESETS.find(r => r.id === id).boost
    assert.ok(100 * b.pickupAmount / b.drainPerSec >= b.pickupSpacing / 50)
    assert.ok(b.pickupRespawnSec <= b.pickupSpacing / 50)
  }
})

test('seeded races use automatic clusters within pickup tuning ranges', () => {
  for (let seed = 0; seed < 50; seed++) {
    const { pickupAmount, pickupSpacing, pickupRespawnSec } = generateRuleset(seed).boost
    assert.ok(pickupAmount >= .2 && pickupAmount <= .5)
    assert.ok(pickupSpacing >= 95 && pickupSpacing <= 280)
    assert.ok(pickupRespawnSec >= 2 && pickupRespawnSec <= 9)
    assert.equal(generateTrack(seed).props.some(p => p.type === 'boost'), false)
  }
})
