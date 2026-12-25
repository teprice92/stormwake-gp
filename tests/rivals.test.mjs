import test from 'node:test'
import assert from 'node:assert/strict'
import { RIVALS } from '../src/content/rivals.js'
import { validateRival, validateBoat } from '../src/content/schema.js'
import { loadContent } from '../src/engine/content.js'
import { rivalsFrom, Rivals } from '../src/engine/rivals.js'
import { Race } from '../src/engine/race.js'
import { Recorder } from '../src/engine/trial.js'
import { Track } from '../src/engine/track.js'

const { tracks, boats, rivals, rules } = await loadContent()
const arcade = rules.find(r => r.id === 'arcade')

test('every shipped course loads one authored card and exclusive prize', () => {
  assert.equal(RIVALS.length, 6)
  assert.deepEqual(RIVALS.map(r => r.trackId).sort(), tracks.map(t => t.id).sort())
  assert.equal(new Set(RIVALS.map(r => r.id)).size, 6)
  assert.equal(new Set([...boats, ...RIVALS.map(r => r.boat)].map(b => b.id)).size, boats.length + 6)
  assert.deepEqual(rivals.map(r => r.id), RIVALS.map(r => r.id))
  for (const [i, r] of RIVALS.entries()) {
    assert.deepEqual(validateRival(r), { ok: true, errors: [] })
    assert.deepEqual(rivals[i].driver, r.driver)
    assert.deepEqual(rivals[i].boat.boss, { rival: r.id, paint: r.look.paint, trim: r.look.trim })
    assert.equal(rivals[i].emblem, r.look.emblem)
    assert.ok(r.boat.transform.stages.length)
  }
})

test('authored traits accept both limits and reject overflow and nonfinite values', () => {
  for (const key of Object.keys(RIVALS[0].driver)) {
    const [lo, hi] = { pace: [0.85, 1.05], corner: [-0.1, 0.1], finale: [0, 0.05] }[key] ?? [0, 1]
    const r = structuredClone(RIVALS[0])
    for (const value of [lo, hi, lo - 0.001, hi + 0.001, NaN, Infinity, '1']) {
      r.driver[key] = value
      assert.equal(validateRival(r).ok, value === lo || value === hi, key)
    }
  }
})

test('strict cards reject broken fields even where the runtime has defaults', () => {
  for (const edit of [
    r => { r.lines.win = ' ' }, r => { r.look.trim = [] }, r => { r.look.trim.push('wheels') },
    r => { r.look.paint = 'unknown' }, r => { r.look.emblem = null }, r => { r.boat.stats.accel = 2 },
    r => { r.driver.refill = 1 }, r => { r.driver = null }
  ]) {
    const r = structuredClone(RIVALS[0])
    edit(r)
    assert.equal(validateRival(r).ok, false)
  }
  const [safe] = rivalsFrom([{ ...RIVALS[0], lines: null, driver: { pace: 9, start: NaN } }],
    { boats, tracks, validateBoat })
  assert.equal(safe.lines.win, '')
  assert.equal(safe.driver.pace, 1.05)
  assert.equal(safe.driver.start, null)
})

test('stock-only trials and pickup-only fuel for 1–4 players with a rival', () => {
  const garage = new Rivals({ boats, rivals })
  assert.deepEqual(garage.choice(true), boats)
  for (let count = 1; count <= 4; count++) {
    const rival = rivals[count - 1]
    const track = new Track(tracks.find(t => t.id === rival.trackId))
    const race = new Race({ track, rules: arcade, humans: boats.slice(0, count), pool: boats, rival, seed: 4 })
    assert.equal(race.humans.length, count)
    assert.ok(race.boats.every(b => b.boost === 0))
    const pickup = race.pickups.list.find(p => !p.air && !p.hover)
    race.pickups.list = []
    const input = race.humans.map(() => ({ throttle: 1, steer: 0, brake: 0, boost: true }))
    for (let i = 0; i < 720; i++) race.step(1 / 120, input)
    assert.ok(race.boats.every(b => b.boost === 0))
    const b = race.rival.boat
    race.pickups.list = [{ ...pickup, x: b.x, y: b.y, z: b.z }]
    race.pickups.step(race.time, [b])
    assert.equal(b.boost, race.pickups.worth(pickup))
  }
})

test('ghost rocket flag follows any positive meter even off the boost button', () => {
  const recorder = new Recorder()
  const pose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, boosting: false }
  for (const [i, boost] of [0, Number.EPSILON, 1, 0].entries())
    recorder.step(i / 10, { ...pose, boost })
  assert.deepEqual(recorder.samples.map(s => s[7]), [0, 1, 1, 0])
})
