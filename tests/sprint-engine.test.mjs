import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Race } from '../src/engine/race.js'
import { Track } from '../src/engine/track.js'
import { Driver } from '../src/engine/ai.js'
import { courseId } from '../src/engine/trial.js'
import { configureWaves, waterLevel, waveSample } from '../src/engine/waves.js'
import { loadContent, resolveTheme } from '../src/engine/content.js'
import { inspect } from '../src/engine/customTracks.js'
import { Unlocks } from '../src/engine/unlocks.js'
import { Finds } from '../src/engine/finds.js'
import { rng } from '../src/engine/util.js'

// The engine's side of sprints, on a course of its own so that content can change freely, and on every one that ships.
const DT = 1 / 120, content = await loadContent(), arcade = content.rules.find(r => r.id === 'arcade')
const COURSE = { id: 'test-sprint', name: 'Test', description: '', type: 'sprint', width: 40, theme: {}, spline: [[0, 0], [150, 0], [320, 60], [480, 60], [640, 0], [800, 0]], checkpoints: [0.25, 0.5, 0.75], props: [{ type: 'boost', t: 0.3, offset: 0 }], collectables: [] }
const flat = new Track(COURSE), idle = { throttle: 0, brake: 0, steer: 0, boost: false, jump: false, reset: false }
const race = (o = {}) => { configureWaves(0.2, 1); return new Race({ track: flat, rules: { ...arcade, aiCount: 0 }, humans: [content.boats[0]], pool: content.boats, seed: 3, countdown: 0, chaos: [], ...o }) }
/** Put a boat down and let the race notice, as if it had driven there. */
const go = (r, s, lat = 0, steps = 1) => { const b = r.boats[0], seen = []; b.place(r.track, s, lat, r.time); for (let i = 0; i < steps; i++) { r.step(DT, [idle]); seen.push(...b.events.map(e => ({ ...e }))); b.events.length = 0 } return seen }
test.beforeEach(() => configureWaves(1, 1))
test.after(() => configureWaves(1, 1))

test('a sprint is an open course: it starts and ends where it says, with water before and after', () => {
  for (const def of [COURSE, ...content.sprints]) {
    const t = new Track(def), a = t.at(0, 0), z = t.at(t.length, 0), [p, q] = [def.spline[0], def.spline.at(-1)]
    assert.ok(t.open && Math.hypot(a.x - p[0], a.z - p[1]) < 0.5 && Math.hypot(z.x - q[0], z.z - q[1]) < 0.5, def.id)
    assert.ok(t.first < -120 && t.last > t.length + 300)
    assert.equal(t.wrap(t.length + 5), t.length + 5); assert.equal(t.gap(t.length, 0), t.length, 'the ends are far apart')
    assert.deepEqual([...t.gates].sort((a, b) => a - b), t.gates); assert.equal(t.gates.at(-1), t.length)
    assert.ok(t.arches.some(o => o.start) && t.arches.some(o => o.finish))
    const o = {}; for (let s = t.first + 5; s < t.last - 5; s += 41) { t.at(s, 7, o); const l = t.locate(o.x, o.z, -1, {}); assert.ok(Math.abs(l.s - s) < 1.5 && Math.abs(l.lat - 7) < 0.6, `${def.id} at ${s}`) }
  }
})

test('the sea on a sprint has the height of the course all the way along', () => {
  for (const def of content.sprints) {
    const t = new Track(def); if (!t.h) continue
    configureWaves(0, 1, t.levelField())
    for (let s = t.first + 20; s < t.last - 20; s += 23) if (!t.fallAt(s, 10, 10)) { const p = t.at(s, 5); assert.ok(Math.abs(waterLevel(p.x, p.z) - t.heightAt(s)) < 0.6, `${def.id} at ${s}`) }
  }
})

test('circuits still go round', () => {
  const t = new Track(content.tracks[0]); assert.ok(!t.open && t.loop === t.length)
  assert.equal(t.wrap(-10), t.length - 10); assert.ok(Math.abs(t.gap(5, t.length - 5) - 10) < 1e-9)
  assert.equal(race({ track: t }).sprint, null)
})

test('everybody starts behind the line with an empty meter, and there are no laps', () => {
  const r = race({ rules: { ...arcade, aiCount: 11, laps: 9 } })
  assert.equal(r.laps, 1); assert.equal(r.entries.length, 12)
  for (const e of r.entries) { assert.ok(e.boat.loc.s < 0 && e.boat.loc.s > flat.first + 20); assert.equal(e.boat.boost, 0); assert.ok(!e.boat.rocket) }
})

test('checkpoints count one after the other, and only the last one ends the race', () => {
  const r = race(), e = r.entries[0], seen = []
  for (const g of flat.gates) { go(r, g - 3); assert.equal(e.finishTime, null); seen.push(...go(r, g + 1)) }
  assert.deepEqual(seen.filter(v => v.type === 'checkpoint').map(v => [v.cp, v.of, v.last]), [[1, 3, false], [2, 3, false], [3, 3, true]])
  assert.equal(seen.filter(v => v.type === 'finish').length, 1); assert.equal(e.finishRank, 1); assert.ok(e.finishTime > 0)
  assert.ok(!seen.some(v => v.type === 'lap')); assert.equal(r.sprint.left(e), 0)
})

test('past a checkpoint without going through it: no progress, then back to the last one', () => {
  const r = race(), e = r.entries[0], [one, two] = flat.gates
  go(r, one + 1); assert.equal(e.leg.next, 1)
  go(r, two - 2); const missed = go(r, two + 1, flat.half + 8)
  assert.ok(missed.some(v => v.type === 'cpMiss' && v.cp === 2)); assert.ok(e.leg.missed && e.leg.left > 3); assert.equal(e.progress, two, 'and no place gained by it')
  const wait = go(r, two + 12, 0, 5 / DT)
  assert.ok(wait.some(v => v.type === 'respawn')); assert.equal(e.leg.next, 1); assert.ok(!e.leg.missed)
  assert.ok(Math.abs(e.boat.loc.s - one) < 25, `back at ${e.boat.loc.s}`)
})

test('turning back for a missed checkpoint puts it right', () => {
  const r = race(), e = r.entries[0], [one] = flat.gates
  go(r, one - 2); go(r, one + 1, -flat.half - 8); assert.ok(e.leg.missed)
  go(r, one - 4); assert.ok(!e.leg.missed); assert.equal(e.leg.left, null)
  go(r, one + 1); assert.equal(e.leg.next, 1)
})

test('the reset button brings a boat back to its last checkpoint, or to the start', () => {
  const r = race(), b = r.boats[0]; go(r, 60); r.step(DT, [{ ...idle, reset: true }]); assert.ok(b.loc.s < 5 && b.loc.s > -40, `${b.loc.s}`)
  const q = race(), c = q.boats[0]; go(q, flat.gates[0] + 1); go(q, flat.gates[1] - 20); q.step(DT, [{ ...idle, reset: true }]); assert.ok(Math.abs(c.loc.s - flat.gates[0]) < 10, `${c.loc.s}`)
})

test('driving the wrong way counts down to the last checkpoint', () => {
  const r = race(), b = r.boats[0], e = r.entries[0]; go(r, flat.gates[0] + 1); go(r, flat.gates[1] - 30)
  b.yaw += Math.PI; b.vx = b.vz = 0; let warned = false, back = false
  for (let i = 0; i < 9 / DT && !back; i++) { r.step(DT, [{ ...idle, throttle: 1 }]); warned ||= e.leg.left !== null && e.wrongWay > 1; back = b.events.some(v => v.type === 'respawn'); b.events.length = 0 }
  assert.ok(warned && back); assert.ok(Math.abs(b.loc.s - flat.gates[0]) < 25)
})

test('no boat leaves the water at either end', () => {
  for (const [s, turn, out] of [[flat.last - 60, 0, 1], [flat.first + 60, Math.PI, -1]]) {
    const r = race(), b = r.boats[0]; b.place(flat, s, 0, 0); b.yaw += turn; b.vx = Math.sin(b.yaw) * 60; b.vz = Math.cos(b.yaw) * 60;
    for (let i = 0; i < 4 / DT; i++) { b.step(DT, i * DT, { ...idle, throttle: 1 }, flat); b.events.length = 0 }
    const end = out > 0 ? flat.last : flat.first; assert.ok(Math.abs(b.loc.s - end) < 20 && Math.hypot(b.x - flat.at(end).x, b.z - flat.at(end).z) < 25, `${b.loc.s} of ${end}`)
  }
})

test('AI boats race every sprint home, in any weather, without missing a checkpoint, and come to rest', () => {
  for (const def of content.sprints) {
    const t = new Track(def), th = resolveTheme(def); configureWaves(th.waveAmp, th.waveSpeed, t.levelField())
    const r = new Race({ track: t, rules: { ...arcade, aiCount: 6 }, humans: [], pool: content.boats, seed: 4, countdown: 0, weather: content.weather, toys: content.toys })
    let missed = 0, back = 0, after = 0, last = r.entries.map(() => 0); const got = r.entries.map(() => 0)
    while (after < 12 && r.clock < 200) {
      r.step(DT, []); if (r.settled) after += DT
      r.entries.forEach((e, i) => {
        for (const v of e.boat.events) { missed += v.type === 'cpMiss'; back += v.type === 'respawn'; if (v.type === 'pickup') got[i]++ }
        if (e.boat.boost > last[i] + 1e-9) assert.ok(got[i] > 0, 'boost only ever comes from pickups'); last[i] = e.boat.boost; e.boat.events.length = 0
      })
    }
    assert.ok(r.entries.every(e => e.finishTime !== null && e.leg.next === t.gates.length), def.id); assert.equal(missed, 0, def.id); assert.ok(back <= 1, `${def.id}: ${back} respawns`)
    assert.deepEqual(r.standings.map(e => e.finishRank), [1, 2, 3, 4, 5, 6]); assert.ok(r.standings.every((e, i, a) => !i || e.finishTime >= a[i - 1].finishTime))
    for (const b of r.boats) assert.ok(Math.abs(b.speed) < 3 && b.loc.s < t.last, `${def.id}: at rest, ${b.speed}`)
  }
})

test('a time trial on a sprint is one run, with a ghost that follows it from start to finish', () => {
  const run = () => {
    const r = race({ rules: { ...content.trial.rules }, humans: [content.boats[0]] }), pilot = new Driver(rng(1), 1), b = r.boats[0]
    while (r.entries[0].finishTime === null && r.clock < 90) { r.step(DT, [{ ...pilot.update(DT, b, flat, r.boats, r.pickups) }]); b.events.length = 0 }
    return r
  }
  const a = run(), b = run(); assert.ok(a.trial && a.trial.run, 'recorded'); assert.equal(a.entries.length, 1)
  assert.equal(a.entries[0].finishTime, b.entries[0].finishTime, 'the same run takes the same time'); assert.equal(a.entries[0].bestLap, a.entries[0].finishTime)
  assert.equal(courseId(COURSE), COURSE.id, 'and its times are kept under its own name')
})

test('Ring Master and rivals leave sprints alone', () => {
  const ring = content.rules.find(r => r.scoring === 'rings' || r.id === 'ring-master')
  if (ring) { const r = race({ rules: { ...ring, aiCount: 2 } }); assert.equal(r.rings, null, 'the first one home wins') }
  for (const def of content.sprints) assert.ok(!content.rivals.some(r => r.trackId === def.id))
})

test('sprints stay out of the editor, and out of the circuits', () => {
  assert.match(inspect(COURSE, () => ({ ok: true, errors: [] })).errors[0], /Sprints/); assert.ok(content.tracks.every(t => t.type !== 'sprint')); assert.ok(content.sprints.length >= 2)
})

test('one release number, and everything new works offline', () => {
  const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), sw = read('sw.js')
  assert.match(read('src/engine/version.js'), /'0\.16\.\d+'/); assert.equal(/VERSION = '([^']+)'/.exec(sw)[1], /VERSION = '([^']+)'/.exec(read('src/engine/version.js'))[1])
  for (const f of ['sprint', 'sprintView', 'stages']) assert.ok(sw.includes(`src/engine/${f}.js`), f)
})

test('the race itself could take a rival on a sprint, should the content ever send one there', () => {
  const r = race({ rules: { ...arcade, aiCount: 3 }, rival: content.rivals[0] }), pilot = new Driver(rng(2), 1), b = r.humans[0].boat
  assert.ok(r.rival)
  while (r.entries.some(e => e.finishTime === null) && r.clock < 90) { r.step(DT, [pilot.update(DT, b, flat, r.boats, r.pickups)]); for (const q of r.boats) q.events.length = 0 }
  assert.deepEqual(r.entries.map(e => [e.rival?.id, e.finishTime !== null, e.leg.missed]), r.entries.map(e => [e.rival?.id, true, false]))
})

test('storm eyes found on a sprint can be spent like any other', () => {
  const finds = new Finds(), u = new Unlocks(content, finds), all = [...content.tracks, ...content.sprints].reduce((n, t) => n + (t.collectables?.length || 0), 0)
  assert.equal(u.total, all); finds.add(content.sprints[0], 0); assert.equal(u.balance, 1)
})
