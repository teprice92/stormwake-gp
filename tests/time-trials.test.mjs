import test from 'node:test'
import assert from 'node:assert/strict'
import { SPRINTS, TRACKS } from '../src/content/tracks.js'
import { TIME_TRIAL, TIME_TARGETS, medalForTime } from '../src/content/rules.js'
import { validateRules, validateGhost } from '../src/content/schema.js'

test('solo one-lap rules require an empty start and no opponents', () => {
  assert.deepEqual(validateRules(TIME_TRIAL), { ok: true, errors: [] })
  for (const change of [{ laps: 2 }, { aiCount: 1 }, { collisions: true }, { rubberBand: .1 },
    { boost: { ...TIME_TRIAL.boost, startAmount: 1 } }, { scoring: {} }])
    assert.equal(validateRules({ ...TIME_TRIAL, ...change }).ok, false)
})

test('every course with targets awards the highest qualifying medal including ties', () => {
  assert.equal(TRACKS.length, 6)
  for (const { id } of TRACKS) assert.ok(TIME_TARGETS[id], id)
  for (const id of Object.keys(TIME_TARGETS)) {
    assert.ok([...TRACKS, ...SPRINTS].some(t => t.id === id), id)
    const { gold, silver, bronze } = TIME_TARGETS[id]
    assert.ok(0 < gold && gold < silver && silver < bronze && Number.isFinite(bronze))
    for (const [time, medal] of [[gold, 'gold'], [gold + .001, 'silver'], [silver, 'silver'],
      [silver + .001, 'bronze'], [bronze, 'bronze'], [bronze + .001, null], [0, null], [NaN, null]])
      assert.equal(medalForTime(id, time), medal)
  }
  assert.equal(medalForTime('custom', 1), null)
})

const frame = t => [t, -10, 2, 4, .3, -.2, 0, t ? 1 : 0]
const ghost = { version: 1, trackId: 'mango-bay', boatId: 'skipper', timeSec: 38,
  samples: [frame(0), frame(.1), frame(38)] }

test('ghost accepts JSON and the full ten-minute recording', () => {
  assert.deepEqual(validateGhost(JSON.parse(JSON.stringify(ghost))), { ok: true, errors: [] })
  assert.ok(validateGhost({ ...ghost, timeSec: 600,
    samples: Array.from({ length: 6001 }, (_, i) => frame(i / 10)) }).ok)
})

test('ghost rejects malformed metadata, transforms, chronology and oversized streams', () => {
  const streams = [null, [], [frame(0)], [null, frame(38)], [frame(1), frame(38)],
    [frame(0), frame(0), frame(38)], [frame(0), frame(2), frame(1), frame(38)],
    [frame(0), frame(37)], [frame(0), frame(38).slice(1)], [frame(0), [...frame(38), 0]],
    Array.from({ length: 6002 }, (_, i) => frame(38 * i / 6001))]
  for (const [index, value] of [[1, NaN], [2, Infinity], [4, '0'], [7, 2], [7, true]]) {
    const bad = frame(38)
    bad[index] = value
    streams.push([frame(0), bad])
  }
  for (const change of [{ version: 2 }, { trackId: ' ' }, { boatId: 'a'.repeat(129) },
    { extra: true }, { timeSec: 601, samples: [frame(0), frame(601)] },
    ...streams.map(samples => ({ samples }))]) {
    const result = validateGhost({ ...ghost, ...change })
    assert.equal(result.ok, false)
    assert.match(result.errors[0], /^ghost\./)
  }
})
