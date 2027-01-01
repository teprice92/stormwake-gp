import test from 'node:test'
import assert from 'node:assert/strict'
import { Race } from '../src/engine/race.js'
import { Track } from '../src/engine/track.js'
import { Ghost, Recorder, Trials, courseId, fmtMs } from '../src/engine/trial.js'
import { TRACKS } from '../src/content/tracks.js'
import { BOATS } from '../src/content/boats.js'
import { RULESETS, TIME_TARGETS, TIME_TRIAL, medalForTime } from '../src/content/rules.js'
import { validateGhost } from '../src/content/schema.js'

const track = new Track(TRACKS[0]), id = TRACKS[0].id, boat = BOATS[0]
const content = { boats: BOATS, trial: { targets: TIME_TARGETS, medal: medalForTime, checkGhost: validateGhost } }

/** One lap with the AI's hands on the player's wheel. */
function lap({ dt = 1 / 120, respawnAt = null, humans = [boat], seen } = {}) {
  const race = new Race({ track, rules: TIME_TRIAL, humans, pool: BOATS, seed: 3 }), e = race.humans[0]
  let put = false
  while (e.finishTime === null && race.clock < 200) {
    const input = { ...e.driver.update(dt, e.boat, track, race.boats, race.pickups) }
    if (respawnAt !== null && !put && race.clock > respawnAt) { input.reset = true; put = true }
    race.step(dt, [input]); seen?.(race, e); e.boat.events.length = 0
  }
  return race
}

function withStore(store, fn) {
  globalThis.localStorage = store
  try { return fn() } finally { delete globalThis.localStorage }
}
const memory = (kept = new Map()) => ({ kept, getItem: k => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: k => kept.delete(k) })
const run = (timeSec, boatId = boat.id, trackId = id) => ({ version: 1, trackId, boatId, timeSec, samples: [[0, 0, 0, 0, 0, 0, 0, 0], [timeSec, 9, 0, 9, 0, 0, 0, 1]] })

test('a trial is one boat alone, empty at the start, in rocket form only on boost', () => {
  const race = lap({ humans: BOATS.slice(0, 3), seen: (r, e) => { if (r.clock < 0) assert.equal(e.boat.boost, 0) } })
  assert.equal(race.entries.length, 1); assert.equal(race.laps, 1)
  assert.equal(race.chaos.live.length, 0)
  assert.ok(race.trial.run.samples.some(s => s[7] === 1) && race.trial.run.samples[0][7] === 0)
  assert.equal(new Race({ track, rules: RULESETS[0], humans: [boat, boat], pool: BOATS }).trial, null)
})

test('a lap records a valid ghost at 10 Hz that ends on the finishing time', () => {
  const race = lap(), e = race.humans[0], g = race.trial.run
  assert.deepEqual(validateGhost(JSON.parse(JSON.stringify(g))), { ok: true, errors: [] })
  assert.equal(g.timeSec, e.finishTime); assert.equal(g.trackId, id); assert.equal(g.boatId, boat.id)
  g.samples.slice(0, -1).forEach((s, i) => assert.equal(s[0], i / 10))
  assert.ok(e.finishTime <= race.clock && e.finishTime > race.clock - 1 / 60)
})

test('playback follows the drive closely, and knows the way round', () => {
  const path = [], race = lap({ seen: (r, e) => { if (r.clock >= 0 && e.finishTime === null) path.push([r.clock, e.boat.x, e.boat.y, e.boat.z, e.progress]) } })
  const ghost = new Ghost(race.trial.run, track), out = {}
  let worst = 0, off = 0
  for (const [t, x, y, z, far] of path) {
    ghost.at(t, out); worst = Math.max(worst, Math.hypot(out.x - x, out.y - y, out.z - z))
    const at = ghost.timeAt(far); if (at !== null) off = Math.max(off, Math.abs(at - t))
  }
  assert.ok(worst < 1.5, `${worst} m off`); assert.ok(off < 0.15, `${off} s off`)
  assert.equal(ghost.at(-1).on, 1); assert.equal(ghost.at(race.trial.run.timeSec + 5).on, 0)
})

test('a respawn is a cut, not a slide across the course', () => {
  const g = new Ghost(lap({ respawnAt: 12 }).trial.run, track)
  assert.ok(Number.isFinite(g.at(12).x))
  // A teleport of 300 m between two samples: every pose is at one end or the other.
  const s = Array.from({ length: 6 }, (_, i) => [i / 10, i < 3 ? i : 300 + i, 0, 0, 0, 0, 0, 0])
  const cut = new Ghost({ timeSec: 0.5, boatId: 'x', samples: s }, track)
  for (let t = 0; t <= 0.5; t += 0.01) { const { x } = cut.at(t); assert.ok(x < 5 || x > 295, `${t}: ${x}`) }
})

test('angles turn the short way and the rocket flag holds until the next sample', () => {
  const g = new Ghost({ timeSec: 0.2, boatId: 'x', samples: [[0, 0, 0, 0, 3.1, 0, 0, 1], [0.1, 1, 0, 0, -3.1, 0, 0, 0], [0.2, 2, 0, 0, -3.1, 0, 0, 0]] }, track)
  assert.ok(Math.abs(g.at(0.05).yaw) > 3.1); assert.equal(g.at(0.099).rocket, true); assert.equal(g.at(0.1).rocket, false)
})

test('a run over ten minutes keeps its time but no recording', () => {
  const r = new Recorder(), b = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, boost: 0 }
  for (let i = 0; i <= 6001; i++) r.step(i / 10, b)
  assert.equal(r.finish(600.1, b, id, boat.id), null)
  withStore(memory(), () => {
    const T = new Trials(content), res = T.finish(id, boat.id, 700, null)
    assert.equal(res.record, true); assert.equal(res.ghost, false); assert.equal(T.best(id).timeSec, 700); assert.equal(T.ghost(id), null)
  })
})

test('only a strictly faster run replaces the best and its ghost', () => {
  withStore(memory(), () => {
    const T = new Trials(content), { gold, silver } = TIME_TARGETS[id]
    assert.equal(T.finish(id, boat.id, silver, run(silver)).medal, 'silver')
    assert.equal(T.finish(id, BOATS[1].id, silver, run(silver, BOATS[1].id)).record, false)
    assert.equal(T.best(id).boatId, boat.id)
    assert.equal(T.boatBest(id, BOATS[1].id), silver)
    const r = T.finish(id, BOATS[1].id, gold, run(gold, BOATS[1].id))
    assert.ok(r.record && r.ghost && r.was.timeSec === silver && r.next === null)
    const again = new Trials(content)
    assert.deepEqual(again.best(id), { timeSec: gold, medal: 'gold', boatId: BOATS[1].id })
    assert.equal(again.ghost(id).timeSec, gold)
    T.finish(id, boat.id, gold - 1, null)
    assert.equal(T.ghost(id), null, 'a record without a recording clears the old ghost')
  })
})

test('corrupt, foreign or blocked storage never breaks a trial', () => {
  const key = 'stormwake.tt.v1.', store = memory()
  withStore(store, () => {
    const T = new Trials(content)
    for (const bad of ['{broken', '[]', 'null', '"x"', '{"timeSec":-1,"boatId":"a"}', '{"timeSec":"40"}']) { store.kept.set(`${key}best.${id}`, bad); assert.equal(T.best(id), null) }
    store.kept.set(`${key}best.${id}`, JSON.stringify({ timeSec: TIME_TARGETS[id].silver, medal: 'gold', boatId: boat.id }))
    assert.equal(T.best(id).medal, 'silver', 'worked out from the time'); assert.equal(T.best(id).timeSec, TIME_TARGETS[id].silver, 'and the time itself is kept')
    store.kept.set(`${key}best.${id}`, JSON.stringify({ timeSec: 40, boatId: boat.id }))
    for (const bad of [run(41), run(40, BOATS[1].id), run(40, boat.id, 'elsewhere'), { ...run(40), version: 2 }]) { store.kept.set(`${key}ghost.${id}`, JSON.stringify(bad)); assert.equal(T.ghost(id), null) }
    store.kept.set(`${key}best.${id}`, JSON.stringify({ timeSec: 40, boatId: 'retired' })); store.kept.set(`${key}ghost.${id}`, JSON.stringify(run(40, 'retired')))
    assert.equal(T.ghost(id), null)
  })
  const no = () => { throw new Error('blocked') }
  withStore({ getItem: no, setItem: no, removeItem: no }, () => {
    const T = new Trials(content), r = T.finish(id, boat.id, 45, run(45))
    assert.equal(r.saved, false); assert.equal(T.best(id).timeSec, 45); assert.equal(T.ghost(id).timeSec, 45)
  })
  const kept = memory()
  withStore(kept, () => { const T = new Trials(content); T.finish('circuit-1', boat.id, 45, run(45, boat.id, 'circuit-1'), false); assert.equal(kept.kept.size, 0); assert.equal(T.best('circuit-1').timeSec, 45) })
})

test('an edited course keeps its own times, and a renamed one keeps them too', () => {
  const def = { ...TRACKS[0], id: 'custom-tropical-abc' }
  assert.equal(courseId(TRACKS[0], false), id)
  assert.equal(courseId({ ...def, name: 'New name' }, true), courseId(def, true))
  assert.notEqual(courseId({ ...def, width: def.width + 1 }, true), courseId(def, true))
})

test('times are rounded up, so a missed target never reads as met', () => {
  assert.equal(fmtMs(38), '0:38.000'); assert.equal(fmtMs(38.0004), '0:38.001'); assert.equal(fmtMs(61.5), '1:01.500')
})
