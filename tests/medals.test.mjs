import test from 'node:test'
import assert from 'node:assert/strict'
import { SPRINTS, TRACKS } from '../src/content/tracks.js'
import { TIME_TARGETS, medalForTime } from '../src/content/rules.js'
import { configureWaves } from '../src/engine/waves.js'
import { loadContent } from '../src/engine/content.js'
import { drive } from '../tools/medal-driver.mjs'

// Whole time trials, driven by the scripts of tools/medal-sim.mjs. They are deterministic: the same seed is the same run.
const content = await loadContent(), SKIPPER = content.boats.findIndex(b => b.id === 'skipper')
const courses = [...TRACKS, ...SPRINTS].filter(d => Object.hasOwn(TIME_TARGETS, d.id))
/** One run per course that wins gold: [boat, seed of its habits]. After a change to the course or the boats, tools/medal-sim.mjs --json finds new ones. */
const GOLD = {
  'mango-bay': ['skipper', 5031],
  'blue-rift': ['sidewinder', 5098],
  'ion-quay': ['sidewinder', 5068],
  'squall-line': ['salt-shaker', 5087],
  'copper-cut': ['mayfly', 5046],
  'tokyo-daybreak': ['afterglow', 5085],
  'pearl-lagoon': ['afterglow', 5065],
  'neon-strait': ['pocket-comet', 5029],
  'ember-traverse': ['halide', 5023],
  'polar-passage': ['afterglow', 5115],
  'hoover-run': ['pocket-comet', 5029],
  'glacier-bay': ['pocket-comet', 5069],
  'fuji-bay': ['halide', 5113],
  'dragon-wall': ['afterglow', 5115],
  'seine-royale': ['halide', 43],
  'canal-grande': ['pocket-comet', 9],
  'niagara-plunge': ['pocket-comet', 9],
  'grand-canyon': ['pocket-comet', 99],
  'black-sand': ['pocket-comet', 59],
  'kilauea-coast': ['ballast', 1054],
  'sydney-harbour': ['pocket-comet', 1039],
  'geiranger-run': ['halide', 33]
}
test.after(() => configureWaves(1, 1))

test('medal times step evenly: silver a tenth over gold, bronze a good third', () => {
  for (const [id, { gold, silver, bronze }] of Object.entries(TIME_TARGETS)) {
    assert.ok([gold, silver, bronze].every(Number.isInteger), id)
    assert.equal(silver, Math.round(gold * 1.1), id); assert.equal(bronze, Math.round(gold * 1.35), id)
  }
})
for (const def of courses) test(`${def.id}: an easy-going run earns a medal but not gold, and gold can be won`, () => {
  const easy = drive(content, { def, boat: SKIPPER, kind: 'casual', seed: 1 })
  assert.ok(['silver', 'bronze'].includes(medalForTime(def.id, easy.time)), `casual: ${easy.time}`)
  const [boat, seed] = GOLD[def.id], best = drive(content, { def, boat: content.boats.findIndex(b => b.id === boat), kind: 'best', seed })
  assert.equal(medalForTime(def.id, best.time), 'gold', `${boat}: ${best.time}`)
})
