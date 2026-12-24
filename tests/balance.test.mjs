import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { LEVELS, levelOf, savedLevel, saveLevel } from '../src/engine/difficulty.js'
import { normalizeBoost } from '../src/engine/boat.js'
import { Race } from '../src/engine/race.js'
import { Track } from '../src/engine/track.js'
import { VERSION } from '../src/engine/version.js'
import { TRACKS } from '../src/content/tracks.js'
import { BOATS } from '../src/content/boats.js'
import { RULESETS } from '../src/content/rules.js'

const root = new URL('../', import.meta.url), sw = readFileSync(new URL('sw.js', root), 'utf8')

test('service worker ships this version and every source file', () => {
  assert.equal(/const VERSION = '([^']+)'/.exec(sw)[1], VERSION)
  const files = new Set(/const FILES = `([^`]+)`/.exec(sw)[1].trim().split(/\s+/))
  for (const dir of ['src/engine/', 'src/content/'])
    for (const name of readdirSync(new URL(dir, root))) assert.ok(files.has(dir + name), dir + name)
  for (const file of files) if (file !== './') readFileSync(new URL(file, root))
})

test('difficulty defaults to Normal and is remembered', () => {
  assert.deepEqual(LEVELS.map(l => l.id), ['easy', 'normal', 'hard'])
  assert.equal(savedLevel(), 'normal')
  const kept = new Map()
  globalThis.localStorage = { getItem: k => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) }
  try {
    saveLevel('hard'); assert.equal(savedLevel(), 'hard')
    kept.set('stormwake.difficulty', '"nonsense"'); assert.equal(savedLevel(), 'normal')
    kept.set('stormwake.difficulty', '{broken'); assert.equal(savedLevel(), 'normal')
  } finally { delete globalThis.localStorage }
  assert.equal(levelOf(undefined).id, 'normal')
})

test('a harder field finishes sooner', () => {
  const track = new Track(TRACKS[0])
  const mean = LEVELS.map(({ id }) => {
    const race = new Race({ track, rules: { ...RULESETS[0], aiCount: 6 }, humans: [], pool: BOATS, difficulty: id })
    while (race.finished < 6 && race.clock < 400) { race.step(1 / 120, []); race.boats.forEach(b => { b.events.length = 0 }) }
    assert.equal(race.finished, 6, id)
    return race.entries.reduce((a, e) => a + e.finishTime, 0) / 6
  })
  assert.ok(mean[0] > mean[1] && mean[1] > mean[2], mean.join(' > '))
})

test('a full meter outlasts v0.8 by 25 to 35 percent', () => {
  const before = { arcade: 26, hurricane: 42, chill: 12, 'boost-brawl': 15, endurance: 38 }
  for (const id of Object.keys(before)) {
    const { boost } = RULESETS.find(r => r.id === id)
    const longer = before[id] / 100 / normalizeBoost(boost).drain
    assert.ok(longer >= 1.25 && longer <= 1.35, `${id}: ${longer}`)
  }
})
