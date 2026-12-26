import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { Race } from '../src/engine/race.js'
import { Track } from '../src/engine/track.js'
import { Rivals, rivalsFrom, countsFor, traitsOf, levelFor, paceFor } from '../src/engine/rivals.js'
import { LEVELS } from '../src/engine/difficulty.js'
import { loadContent } from '../src/engine/content.js'
import { RIVALS as STAND_IN } from '../src/engine/stubs.js'
import { validateBoat } from '../src/content/schema.js'
import { TIME_TRIAL } from '../src/content/rules.js'

const DT = 1 / 120, KEY = 'stormwake.rivals'
const content = await loadContent(), { boats, tracks, rivals } = content
const rules = content.rules.find(r => countsFor(r)), ring = content.rules.find(r => r.mode)
const opts = { boats, tracks, validateBoat }
const quiet = fn => { const w = console.warn; let n = 0; console.warn = () => { n++ }; try { return [fn(), n] } finally { console.warn = w } }
// localStorage for the length of one test. `set` throwing stands for a browser that refuses to save.
const stored = (value, fn, { refuse = false } = {}) => {
  const had = Object.getOwnPropertyDescriptor(globalThis, 'localStorage'), m = new Map(value === undefined ? [] : [[KEY, value]])
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: k => m.get(k) ?? null, setItem: (k, v) => { if (refuse) throw new Error('full'); m.set(k, String(v)) }, removeItem: k => m.delete(k) } })
  try { return fn(m) } finally { if (had) Object.defineProperty(globalThis, 'localStorage', had); else delete globalThis.localStorage }
}
const race = (rival, more = {}) => new Race({ track: new Track(tracks.find(t => t.id === rival.trackId)), rules, humans: [boats[0]], pool: boats.slice(1), seed: 5, rival, chaos: [], ...more })

test('every rival on offer has a home track of its own, a valid boat and a look the engine can build', () => {
  assert.ok(rivals.length); assert.equal(new Set(rivals.map(r => r.trackId)).size, rivals.length)
  for (const r of rivals) {
    assert.ok(tracks.some(t => t.id === r.trackId)); const { boss, visual, ...def } = r.boat; assert.ok(boss); assert.ok(visual); assert.ok(validateBoat(def).ok, r.id); assert.ok(!boats.some(b => b.id === r.boat.id)); assert.equal(r.boat.boss.rival, r.id)
  }
})

test('a roster with mistakes in it loses the broken entries and keeps the rest', () => {
  const good = STAND_IN[0], bad = [null, 7, {}, { ...good }, { ...STAND_IN[1], trackId: 'nowhere' }, { ...STAND_IN[2], boat: { ...STAND_IN[2].boat, id: boats[0].id } }, { ...STAND_IN[3], boat: { ...STAND_IN[3].boat, stats: {} } }, { ...STAND_IN[4], look: 'x', lines: 3, driver: [] }]
  const [out, warned] = quiet(() => rivalsFrom([good, ...bad], opts))
  assert.deepEqual(out.map(r => r.id), [good.id, STAND_IN[4].id]); assert.equal(warned, bad.length - 1)
  assert.deepEqual(quiet(() => rivalsFrom(undefined, opts))[0], [])
})

test('traits stay in range, and no rival is ever faster than its boat', () => {
  const t = traitsOf({ pace: 9, corner: -5, line: NaN, block: 'x', finale: 1 }); assert.equal(t.pace, 1.05); assert.equal(t.corner, -.1); assert.equal(t.line, null); assert.equal(t.block, 0); assert.equal(t.finale, .05)
  for (const l of LEVELS) for (const r of rivals) { const p = paceFor(levelFor(l, r.driver), r.driver); assert.ok(p > .5 && p <= 1) }
  const order = rivals.map(r => LEVELS.map(l => paceFor(l, r.driver))); for (const p of order) for (let i = 1; i < p.length; i++) assert.ok(p[i] >= p[i - 1], 'harder is not slower')
})

test('only a plain race on the shipped home track counts', () => {
  const R = new Rivals({ rivals, boats }), home = tracks.find(t => t.id === rivals[0].trackId)
  assert.equal(R.at(home, rules, tracks), rivals[0])
  assert.equal(R.at({ ...home }, rules, tracks), null, 'an edited copy'); assert.equal(R.at(home, { ...rules, aiCount: 0 }, tracks), null)
  if (ring) assert.equal(R.at(home, ring, tracks), null)
  assert.equal(R.at(home, TIME_TRIAL, tracks), null)
})

test('the rival takes one AI place, once, starts without boost like everybody, and never runs in a time trial', () => {
  for (const rival of rivals) {
    const r = race(rival), ai = r.entries.filter(e => e.player < 0); assert.equal(ai.length, rules.aiCount); assert.equal(r.entries.filter(e => e.rival).length, 1)
    assert.equal(r.rival.boat.name, rival.name); assert.equal(new Set(ai.map(e => e.boat.name)).size, ai.length); for (const b of r.boats) assert.equal(b.boost, 0)
  }
  const t = new Race({ track: new Track(tracks[0]), rules: TIME_TRIAL, humans: [boats[0]], pool: boats, seed: 1, rival: rivals[0] }); assert.equal(t.rival, null); assert.equal(t.entries.length, 1)
})

test('a race without a rival is the same race as before, to the last bit', () => {
  const run = extra => { const r = new Race({ track: new Track(tracks[0]), rules, humans: [boats[0]], pool: boats.slice(1), seed: 9, ...extra }); for (let i = 0; i < 30 / DT; i++) { r.step(DT, []); for (const b of r.boats) b.events.length = 0 } return r.boats.map(b => [b.x, b.z, b.vx, b.boost]) }
  assert.deepEqual(run({}), run({ rival: null }))
})

test('home before the rival is a win over it, whoever does it; after it is not', () => {
  const duel = order => {
    const r = race(rivals[0], { humans: boats.slice(0, 4), pool: boats }); r.clock = 60
    for (const [who, at] of order) { const e = who === 'r' ? r.rival : r.humans[who]; e.finishTime = at; r._duel(e) }
    return r
  }
  let r = duel([[2, 60], [0, 61], ['r', 62.5]]); assert.equal(r.beaten.player, 2); assert.equal(r.beaten.ahead, 2.5)
  for (const h of r.humans) assert.equal(h.boat.events.filter(e => e.type === 'rivalBeaten').length, 1, 'every player hears of it, once')
  r = duel([['r', 60], [0, 61], [1, 62]]); assert.equal(r.beaten, null)
  r = duel([[3, 60]]); assert.equal(r.beaten.player, 3); assert.equal(r.beaten.ahead, null, 'still out there')
})

test('a rival drives its whole race, with weather, whirlpools and wave machines on, without help', () => {
  const some = rivals.filter(r => { const t = content.toys?.(tracks.find(d => d.id === r.trackId), 'race'); return t && t.whirlpools.length + t.waveMachines.length }).slice(0, 2)
  assert.ok(some.length)
  for (const rival of some) {
    const r = race(rival, { weather: content.weather, toys: content.toys, laps: 1 }); let respawns = 0
    while (r.rival.finishTime === null && r.clock < 300) { r.step(DT, []); for (const b of r.boats) { if (b === r.rival.boat) respawns += b.events.filter(e => e.type === 'respawn').length; b.events.length = 0 } }
    assert.ok(r.rival.finishTime !== null, `${rival.id} gets home`); assert.equal(respawns, 0, rival.id)
  }
})

test('a win opens the boat for good, keeps the best time, and survives a reload', () => stored(undefined, m => {
  const [a, b] = rivals, A = new Rivals({ rivals, boats }); assert.ok(!A.open(a.boat)); assert.ok(A.open(boats[0]))
  assert.equal(A.beat(a, { trackId: a.trackId, difficulty: 'normal', timeSec: 90 }), true); assert.equal(A.beat(a, { trackId: a.trackId, difficulty: 'easy', timeSec: 95 }), false); assert.equal(A.beaten[a.id].timeSec, 90)
  assert.equal(A.beat(a, { trackId: a.trackId, difficulty: 'hard', timeSec: 80 }), false)
  const B = new Rivals({ rivals, boats }); assert.ok(B.open(a.boat)); assert.ok(!B.open(b.boat)); assert.equal(B.won, 1); assert.deepEqual(B.beaten[a.id], { trackId: a.trackId, difficulty: 'hard', timeSec: 80 })
  assert.equal(JSON.parse(m.get(KEY)).version, 1)
}))

test('a damaged store opens nothing by accident and breaks nothing', () => {
  for (const raw of ['', '{', 'null', '[]', '7', '{"beaten":[]}', '{"beaten":"x"}', `{"beaten":{"${rivals[0].id}":true,"${rivals[1].id}":null}}`, '{"beaten":{"__proto__":{}}}']) stored(raw, () => {
    const R = new Rivals({ rivals, boats }); assert.equal(R.won, 0, raw); assert.equal(R.beat(rivals[0], { trackId: 'x', difficulty: 'easy', timeSec: 1 }), true)
  })
  stored('{"version":1,"beaten":{"somebody-later":{"timeSec":3}}}', m => { new Rivals({ rivals, boats }).beat(rivals[0], { trackId: 'x', difficulty: 'easy', timeSec: 1 }); assert.ok(JSON.parse(m.get(KEY)).beaten['somebody-later'], 'rivals of another version are kept') })
})

test('a browser that will not save still opens the boat until the page is closed, and says so', () => stored(undefined, () => {
  const R = new Rivals({ rivals, boats }); assert.equal(R.beat(rivals[0], { trackId: 'x', difficulty: 'easy', timeSec: 1 }), true); assert.ok(R.open(rivals[0].boat)); assert.equal(R.saved, false)
}, { refuse: true }))

test('time trials offer the stock boats only, so ghosts and records stay comparable', () => {
  const R = new Rivals({ rivals, boats }); assert.equal(R.choice(true), boats); assert.equal(R.choice(false).length, boats.length + rivals.length); assert.deepEqual(R.choice(false).slice(0, boats.length), boats)
})

test('without a roster there are no rivals and nothing is locked', () => {
  const R = new Rivals({ rivals: [], boats }); assert.equal(R.any, false); assert.equal(R.at(tracks[0], rules, tracks), null); for (const b of R.choice(false)) assert.ok(R.open(b))
})

test('every script is in the offline cache, under the version on the title screen', () => {
  const root = new URL('..', import.meta.url), sw = readFileSync(new URL('sw.js', root), 'utf8'), version = /'(\d+\.\d+\.\d+)'/.exec(readFileSync(new URL('src/engine/version.js', root), 'utf8'))[1]
  assert.equal(/const VERSION = '([^']+)'/.exec(sw)[1], version)
  for (const dir of ['src/engine/', 'src/content/']) for (const f of readdirSync(new URL(dir, root))) if (f.endsWith('.js')) assert.ok(sw.includes(`${dir}${f}\n`), `${dir}${f}`)
  for (const [, f] of sw.matchAll(/^(src\/\S+\.js)$/gm)) assert.ok(existsSync(new URL(f, root)), `${f} is listed but missing`)
})
