import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Race } from '../src/engine/race.js'
import { Track } from '../src/engine/track.js'
import { Ghost, Trials } from '../src/engine/trial.js'
import { configureWaves, waveHeight } from '../src/engine/waves.js'
import { loadContent, resolveTheme } from '../src/engine/content.js'

// v0.19: nothing in the engine may depend on a sprint being short, or on there being two of them.
const DT = 1 / 120, content = await loadContent(), arcade = content.rules.find(r => r.id === 'arcade')
const idle = { throttle: 0, brake: 0, steer: 0, boost: false, jump: false, reset: false }, read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')
const wander = (km, n) => ({ id: `test-${km}`, name: 'Long', description: '', type: 'sprint', width: 44, theme: {}, spline: Array.from({ length: km * 4 + 1 }, (_, i) => [i * 250, i % 4 < 2 ? 0 : 160]), ...(n && { checkpoints: Array.from({ length: n }, (_, i) => (i + 1) / (n + 1)) }), props: [{ type: 'boost', t: 0.01, offset: 0 }], collectables: [] })
test.beforeEach(() => configureWaves(1, 1))
test.after(() => configureWaves(1, 1))

test('no cap on length or checkpoints: 25 km with 60 of them, each counted once and in order', () => {
  const t = new Track(wander(25, 60)); assert.ok(t.length > 25000); assert.equal(t.gates.length, 61)
  const r = new Race({ track: t, rules: { ...arcade, aiCount: 0 }, humans: content.boats.slice(0, 4), pool: content.boats, seed: 3, countdown: 0, chaos: [] }), seen = r.entries.map(() => [])
  for (const g of t.gates) for (const at of [g - 3, g + 1]) {
    r.entries.forEach((e, i) => e.boat.place(t, at, (i - 1.5) * 8, r.time)); r.step(DT, [idle, idle, idle, idle])
    r.entries.forEach((e, i) => { seen[i].push(...e.boat.events.filter(v => v.type === 'checkpoint')); e.boat.events.length = 0 })
  }
  for (const [i, e] of r.entries.entries()) { assert.deepEqual(seen[i].map(v => v.cp), Array.from({ length: 60 }, (_, k) => k + 1)); assert.deepEqual(seen[i].filter(v => v.last).map(v => v.cp), [60]); assert.ok(e.finishTime > 0) }
})

test('a course without checkpoints gets one every 300 m or so, however long it is', () => {
  for (const km of [2, 8, 20]) { const t = new Track(wander(km)), gap = t.length / t.gates.length; assert.ok(gap > 250 && gap < 350, `${km} km: ${gap}`) }
})

test('the nearest point is found by the quick search as by the slow one', () => {
  for (const def of [...content.tracks, ...content.sprints]) {
    const t = new Track(def), b = t.bounds, loc = {}
    for (let i = 0; i < 400; i++) {
      const x = b.minX - 200 + ((i * 0.618034) % 1) * (b.maxX - b.minX + 400), z = b.minZ - 200 + ((i * 0.754878) % 1) * (b.maxZ - b.minZ + 400)
      let best = -1, bd = Infinity; for (let k = 0; k < t.n; k++) { const d = (t.x[k] - x) ** 2 + (t.z[k] - z) ** 2; if (d < bd) { bd = d; best = k } }
      const { i: got } = t.locate(x, z, -1, loc); assert.ok(got === best || Math.abs((t.x[got] - x) ** 2 + (t.z[got] - z) ** 2 - bd) < 1e-6, `${def.id}: ${got}, ${best}`)
    }
  }
})

test('long courses keep a fine height map that a graphics chip can hold, and the first two keep theirs', () => {
  for (const def of content.sprints) { const f = new Track(def).levelField(); if (!f) continue; assert.ok(1 / f.k < 2, `${def.id}: ${1 / f.k} m`); assert.ok(f.n <= 4096 && f.m <= 4096 && f.data.length < 6e6) }
  const f = new Track(content.sprints.find(d => d.id === 'ember-falls')).levelField(); assert.ok(Math.abs(1 / f.k - 1.297) < 0.01, `${1 / f.k}: old ghosts were driven on this water`)
})

test('both drops of Ember Traverse are waterfalls, and no circuit got a new one', () => {
  assert.equal(new Track(content.sprints.find(d => d.id === 'ember-traverse')).falls.length, 2)
  for (const def of content.tracks) assert.equal(new Track(def).falls.length, 1, def.id)
})

test('every leg the content sends is one the scenery can build', () => {
  const src = read('src/engine/stages.js') + read('src/engine/places.js') + read('src/engine/places2.js') + read('src/engine/places3.js'), listed = name => [...new RegExp(name + ' = \\[([^\\]]+)\\]').exec(src)[1].matchAll(/'(\w+)'/g)].map(m => m[1]), sets = [...listed('SETS'), ...listed('PLACES'), ...listed('PLACES2'), ...listed('PLACES3')]
  for (const s of sets) assert.ok(src.includes(`\n  _${s}(a, b`), s)
  for (const def of content.sprints) for (const l of def.legs || []) assert.ok(sets.includes(l.set), `${def.id}: ${l.set}`)
  for (const def of content.sprints) assert.ok(def.legs || src.includes(`'${def.id}': [`), `${def.id} has no legs`)
})

for (const def of content.sprints) test(`${def.name}: a trial is the same run whatever the weather and hazards, and its ghost and best are kept`, () => {
  const t = new Track(def), th = resolveTheme(def), store = new Map()
  const run = (extra) => {
    configureWaves(th.waveAmp, th.waveSpeed, t.levelField())
    const r = new Race({ track: t, rules: content.trial.rules, humans: [content.boats[0]], pool: content.boats, seed: 5, countdown: 0, ...extra }), e = r.entries[0], b = e.boat, splits = []; let got = 0
    assert.ok(r.entries.length === 1 && b.boost === 0 && !r.toys.active)
    while (e.finishTime === null && r.clock < 500) { r.step(DT, [{ ...e.driver.update(DT, b, t, r.boats, r.pickups) }]); for (const v of b.events) { if (v.type === 'checkpoint') splits.push(r.clock); if (v.type === 'pickup') got++ } if (!got) assert.equal(b.boost, 0); b.events.length = 0 }
    assert.equal(splits.length, t.gates.length - 1); return r
  }
  const a = run({ weather: content.weather, toys: content.toys }), b = run({}), time = a.entries[0].finishTime, { run: tape } = a.trial
  assert.equal(time, b.entries[0].finishTime)
  assert.ok(content.trial.checkGhost(tape).ok); const ghost = new Ghost(tape, t), last = t.gates.at(-2), at = ghost.timeAt(last); assert.ok(at > 0 && at < time && ghost.timeAt(t.length - 1) > time - 1)
  globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) }
  try {
    const kept = new Trials(content), res = kept.finish(def.id, content.boats[0].id, time, tape); assert.ok(res.record && res.saved && res.ghost); assert.equal(new Trials(content).best(def.id).timeSec, time)
    assert.equal(new Trials(content).ghost(def.id).samples.length, tape.samples.length); assert.ok([...store.values()].join('').length < 400e3, 'a ghost fits in the browser many times over')
  } finally { delete globalThis.localStorage }
})

test('the longest sprint with four players: everybody starts empty, and nobody is boosted by anything but pickups', () => {
  const def = content.sprints.reduce((a, b) => (new Track(a).length > new Track(b).length ? a : b)), t = new Track(def), th = resolveTheme(def); configureWaves(th.waveAmp, th.waveSpeed, t.levelField())
  const r = new Race({ track: t, rules: { ...arcade, aiCount: 2 }, humans: content.boats.slice(0, 4), pool: content.boats, seed: 6, countdown: 0, weather: content.weather, toys: content.toys }), got = r.entries.map(() => 0)
  assert.ok(r.toys.active, 'its hazards passed the check')
  for (const e of r.entries) { assert.equal(e.boat.boost, 0); assert.ok(!e.boat.rocket) }
  while (!r.settled && r.clock < 300) {
    r.step(DT, r.humans.map(e => ({ ...e.driver.update(DT, e.boat, t, r.boats, r.pickups) })))
    r.entries.forEach((e, i) => { for (const v of e.boat.events) if (v.type === 'pickup') got[i]++; e.boat.events.length = 0; if (!got[i]) assert.equal(e.boat.boost, 0) })
  }
  assert.ok(r.settled, `${r.finished} home`); assert.ok(Number.isFinite(waveHeight(0, 0, 1)))
  assert.deepEqual(r.standings.map(e => e.finishRank), [1, 2, 3, 4, 5, 6])
})
