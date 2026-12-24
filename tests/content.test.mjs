import test from 'node:test'
import assert from 'node:assert/strict'
import { TRACKS, chaosForTrack, DEFAULT_CHAOS } from '../src/content/tracks.js'
import { BOATS } from '../src/content/boats.js'
import { RULESETS, AI_DIFFICULTIES, aiDifficulty } from '../src/content/rules.js'
import { validateDifficulties, validateTrack, validateBoat, validateRules } from '../src/content/schema.js'
import { generateTrack, generateBoat, generateRuleset } from '../src/content/generate.js'

function valid(check, value) {
  assert.deepEqual(check(value), { ok: true, errors: [] })
  assert.deepEqual(JSON.parse(JSON.stringify(value)), value)
}

for (const [kind, items, count, check] of [
  ['tracks', TRACKS, 6, validateTrack],
  ['boats', BOATS, 10, validateBoat],
  ['rules', RULESETS, 6, validateRules]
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

test('legacy tracks and each independent drama layer round-trip', () => {
  const { elevation, shortcuts, collectables, rings, ...legacy } = TRACKS[0]
  legacy.props = legacy.props.filter(p => !p.shortcut)
  for (const layer of [{}, { elevation }, { shortcuts }, { collectables: [{ t: .2, offset: 0 }] }])
    valid(validateTrack, JSON.parse(JSON.stringify({ ...legacy, ...layer })))
})

test('every shipped course has a plunge, paired entrance and ten distinct challenges', () => {
  for (const track of TRACKS) {
    const { elevation, shortcuts, props, collectables } = track
    assert.ok(elevation.some((key, i) => i && elevation[i-1].height - key.height >= 40 &&
      key.t - elevation[i-1].t <= .05))
    assert.equal(collectables.length, 10)
    assert.equal(new Set(collectables.map(item => item.t)).size, 10)
    assert.ok(collectables.some(item => Math.abs(item.offset) >= .7))
    assert.ok(collectables.some(item => item.height > 0))
    assert.ok(shortcuts.length)
    for (const route of shortcuts) {
      assert.ok(props.some(p => p.shortcut === route.id && p.type === 'activator' && p.t < route.start))
      assert.ok(props.some(p => p.shortcut === route.id && p.type === 'barrier' && p.t === route.start))
      assert.ok(collectables.some(item => item.shortcut === route.id))
    }
    for (const item of collectables.filter(item => item.height))
      assert.ok(props.some(p => p.type === 'ramp' && p.offset === item.offset &&
        p.t < item.t && item.t - p.t < .02))
  }
})

test('invalid drama fields report the offending layer', () => {
  const { elevation, shortcuts, collectables, props } = TRACKS[0]
  for (const [key, value] of [
    ['elevation', null], ['elevation', []], ['elevation', elevation.slice(1)],
    ['elevation', [...elevation, { t: 1, height: 3 }]],
    ['elevation', [elevation[0], elevation[2], elevation[1], elevation.at(-1)]],
    ['elevation', [elevation[0], { t: .2, height: Infinity }, elevation.at(-1)]],
    ['shortcuts', [...shortcuts, ...shortcuts]], ['shortcuts', [{ ...shortcuts[0], end: .1 }]],
    ['shortcuts', [{ ...shortcuts[0], offset: .7 }]],
    ...[{ t: 2 }, { height: -1 }, { offset: NaN }, { shortcut: 'unknown' },
      { shortcut: 'reef', t: .9 }, { typo: true }].map(fields =>
      ['collectables', [{ ...collectables[0], ...fields }]]),
    ...props.filter(p => p.shortcut).map(p => ['props', [{ ...p, shortcut: 'missing' }]])
  ]) {
    const result = validateTrack({ ...TRACKS[0], [key]: value })
    assert.ok(result.errors.some(error => error.startsWith('track.' + key)), key)
  }
})

test('seeded drama replays with ten placements and varies across seeds', () => {
  for (let seed = 0; seed < 64; seed++) {
    const track = generateTrack(seed)
    valid(validateTrack, track)
    assert.equal(track.collectables.length, 10)
    assert.deepEqual(track, generateTrack(String(seed)))
  }
  for (const field of ['collectables', 'elevation'])
    assert.notDeepEqual(generateTrack(1)[field], generateTrack(2)[field])
})

test('each boat has its own deployment order and legacy boats remain valid', () => {
  const orders = BOATS.map(({ transform, ...legacy }) => {
    valid(validateBoat, legacy)
    assert.equal(transform.stages.length, 3)
    return transform.stages.map(stage => stage.part).join('/')
  })
  assert.equal(new Set(orders).size, BOATS.length)
})

test('transform rejects invalid stages at the offending path', () => {
  const boat = BOATS[0]
  const stage = boat.transform.stages[0]
  for (const [change, path] of [
    [{ character: ' ' }, 'character'], [{ stages: [] }, 'stages'],
    [{ stages: [stage, stage] }, 'stages[1].part'],
    [{ stages: [null] }, 'stages[0]'],
    [{ stages: [{ ...stage, part: 'unknown' }] }, 'stages[0].part'],
    [{ stages: [{ ...stage, duration: 0 }] }, 'stages[0].duration'],
    [{ stages: [{ ...stage, delay: 1 }] }, 'stages[0].delay']
  ]) {
    const result = validateBoat({ ...boat, transform: { ...boat.transform, ...change } })
    assert.ok(result.errors.some(e => e.startsWith('boat.transform.' + path + ':')))
  }
})

test('chaos schedules override, inherit or disable traffic', () => {
  const { chaos, ...legacy } = TRACKS[0]
  valid(validateTrack, legacy)
  assert.equal(chaosForTrack(legacy), DEFAULT_CHAOS)
  assert.equal(chaosForTrack(generateTrack(42)), DEFAULT_CHAOS)
  valid(validateTrack, { ...legacy, chaos: DEFAULT_CHAOS })
  assert.deepEqual(DEFAULT_CHAOS.map(pass => pass.type).sort(), ['creature', 'police', 'tour'])
  valid(validateTrack, { ...legacy, chaos: [] })
  assert.deepEqual(chaosForTrack({ chaos: [] }), [])
  for (const track of TRACKS) {
    assert.ok(track.chaos.length)
    assert.equal(chaosForTrack(track), track.chaos)
  }
  for (const [key, value] of Object.entries({
    name: '', type: 'racer', behavior: 'idle', speed: Infinity,
    firstSec: -1, intervalSec: 0, extra: true
  })) {
    const result = validateTrack({ ...legacy, chaos: [{ ...chaos[0], [key]: value }] })
    assert.ok(result.errors.some(e => e.startsWith('track.chaos[0].' + key + ':')))
  }
})

test('v0.9 spaces out clusters and extends equal charges by 25–35% over v0.6', () => {
  const previous = {
    arcade: [75, 1.2, 26], hurricane: [60, .8, 42], chill: [115, 2, 12],
    'boost-brawl': [55, .6, 15], endurance: [90, 1.5, 38]
  }
  for (const [id, [spacing, respawn, drain]] of Object.entries(previous)) {
    const { boost } = RULESETS.find(r => r.id === id)
    assert.ok(boost.pickupSpacing > spacing && boost.pickupRespawnSec > respawn, id)
    const durationRatio = drain / boost.drainPerSec
    assert.ok(durationRatio >= 1.25 && durationRatio <= 1.35, id)
  }
})

test('difficulty is optional and Normal preserves AI behaviour', () => {
  assert.deepEqual(validateDifficulties(AI_DIFFICULTIES).errors, [])
  assert.deepEqual(aiDifficulty({}), { reaction: 1, lineAccuracy: 1, pickupAggression: 1, rubberBand: 1 })
  for (const difficulty of ['easy', 'normal', 'hard']) {
    const rules = { ...RULESETS[0], difficulty }
    assert.ok(validateRules(rules).ok)
    assert.equal(aiDifficulty(rules), AI_DIFFICULTIES[difficulty])
  }
  assert.equal(validateRules({ ...RULESETS[0], difficulty: 'expert' }).ok, false)
  const table = structuredClone(AI_DIFFICULTIES)
  table.easy.reaction = 0
  table.hard.lineAccuracy = Infinity
  delete table.normal.pickupAggression
  table.hard.extra = 1
  assert.deepEqual(validateDifficulties(table).errors.map(e => e.split(':')[0]), [
    'difficulties.easy.reaction', 'difficulties.normal.pickupAggression',
    'difficulties.hard.lineAccuracy', 'difficulties.hard.extra'
  ])
})

test('Ring Master requires the complete scoring contract and preserves legacy races', () => {
  const rules = RULESETS.find(r => r.id === 'ring-master')
  const { mode, scoring, ...legacy } = rules
  assert.equal(mode, 'ring-master')
  assert.deepEqual(scoring, { pointsPerRing: 100, centerBonus: 50, streakBonus: 25,
    raisedRingBonus: 75, tieBreak: 'finish-time' })
  valid(validateRules, legacy)
  for (const fields of [{ mode }, { scoring }, { mode: 'unknown', scoring }, { mode, scoring: null }])
    assert.equal(validateRules({ ...legacy, ...fields }).ok, false)
  for (const [key, value] of Object.entries({ pointsPerRing: 0, centerBonus: -1,
    streakBonus: .5, raisedRingBonus: Infinity, tieBreak: 'speed', extra: true })) {
    const bad = { ...scoring, [key]: value }
    assert.ok(validateRules({ ...rules, scoring: bad }).errors[0].startsWith('rules.scoring.' + key + ':'))
    delete bad[key]
    if (key in scoring) assert.equal(validateRules({ ...rules, scoring: bad }).ok, false)
  }
})

test('rings validate coordinates, optional height and route membership', () => {
  const track = TRACKS[0]
  valid(validateTrack, { ...track, rings: [{ t: 0, offset: -1 }, { t: 1, offset: 1, height: 0 }] })
  assert.equal(validateTrack({ ...track, rings: {} }).ok, false)
  for (const fields of [{ t: -.1 }, { t: 1.1 }, { offset: NaN }, { offset: -1.1 },
    { offset: 1.1 }, { height: -1 }, { height: Infinity }, { shortcut: 'missing' },
    { shortcut: 'reef', t: .2 }, { shortcut: 'reef', t: .32 }, { extra: 0 }]) {
    const rings = [{ t: .26, offset: 0, ...fields }]
    assert.ok(validateTrack({ ...track, rings }).errors[0].startsWith('track.rings[0].'))
  }
})

test('ring lines cover clear water, banks, aligned jumps and available shortcuts', () => {
  for (const track of [...TRACKS, ...Array.from({ length: 50 }, (_, i) => generateTrack(i))]) {
    const { rings, shortcuts = [], props } = track
    assert.equal(rings.length, shortcuts.length ? 18 : 16)
    assert.ok(rings.every((r, i) => !i || r.t > rings[i - 1].t))
    assert.ok(rings.some(r => !r.shortcut && r.offset === 0))
    assert.ok(rings.some(r => Math.abs(r.offset) >= .6))
    for (const route of shortcuts) assert.equal(rings.filter(r => r.shortcut === route.id).length, 1)
    const jumps = rings.filter(r => r.height > 0)
    assert.ok(jumps.length > 0)
    for (const r of jumps)
      assert.ok(props.some(p => p.type === 'ramp' && p.offset === r.offset &&
        p.t < r.t && r.t - p.t <= .015), track.id)
  }
})
