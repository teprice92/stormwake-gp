import test from 'node:test'
import assert from 'node:assert/strict'
import { Race } from '../src/engine/race.js'
import { Track } from '../src/engine/track.js'
import { OPENING, Rings } from '../src/engine/rings.js'
import { TRACKS } from '../src/content/tracks.js'
import { BOATS } from '../src/content/boats.js'
import { RULESETS } from '../src/content/rules.js'
import { generateTrack } from '../src/content/generate.js'

// The semantics in CONTENT-NOTES.md, "Content handoff for v0.10 Ring Master".
const RULES = RULESETS.find(r => r.mode === 'ring-master')
const start = (rings, { humans = 2, laps = 3, ...def } = {}) => new Race({
  track: new Track({ ...TRACKS[0], ...def, rings }), rules: { ...RULES, aiCount: 0 },
  humans: BOATS.slice(0, humans), pool: BOATS, laps, chaos: []
})
/** Carry a boat across its next ring, `across` and `up` metres off the middle. */
function cross(race, e, across = 0, up = 0, path = true) {
  const i = e.ring.next, o = race.rings.next(e), b = e.boat
  e.progress = race.rings._at(i); b.loc.lat = o.lat + across; b.y = Rings.height(o, 0) + up; b.path = path ? o.path : null
  b.events.length = 0
  race.rings.step(0, [e])
  return b.events[0]
}

test('every authored ring is placed in order, literally where its author put it', () => {
  for (const def of [...TRACKS, ...[1, 2, 3, 4, 5].map(s => generateTrack(s))]) {
    const track = new Track(def), { list, total } = new Race({ track, rules: RULES, humans: [], pool: BOATS }).rings
    assert.equal(list.length, def.rings.length, def.id)
    assert.equal(total, def.rings.length * RULES.laps)
    list.forEach((o, i) => {
      const r = def.rings[i]
      assert.equal(o.s, r.t * track.length); assert.equal(o.height, r.height ?? 0)
      if (!r.shortcut) assert.equal(o.lat, r.offset * track.half)
      assert.equal(o.path?.id, r.shortcut)
      if (o.raised) assert.ok(o.ramp, `${def.id} ${r.t}: no ramp leads to it`)
    })
  }
})

test('scoring stacks centre, streak and height, and a centred raised hit on a streak earns 250', () => {
  const race = start([{ t: .1, offset: 0 }, { t: .2, offset: .3 }, { t: .3, offset: 0, height: 4 }]), [e] = race.humans
  assert.equal(cross(race, e, OPENING.surface * .8).gained, 100)
  assert.equal(cross(race, e, 0).gained, 175)
  assert.equal(cross(race, e, 0).gained, 250)
  assert.equal(e.ring.points, 525)
  assert.equal(e.ring.streak, 3)
  e.progress = race.track.length; race.rings.step(0, [e])
  assert.equal(e.ring.streak, 0, 'a streak ends with the lap')
  assert.equal(cross(race, e, 0).gained, 150)
})

test('a miss resets the streak, and nothing scores twice', () => {
  const race = start([{ t: .1, offset: 0 }, { t: .2, offset: 0 }, { t: .3, offset: 0 }]), [e] = race.humans
  cross(race, e); assert.equal(cross(race, e, OPENING.surface + 1.3).type, 'ringMiss')
  assert.equal(cross(race, e).gained, 150)
  const { points } = e.ring
  e.progress -= 200; race.rings.step(0, [e]); e.progress += 200; race.rings.step(0, [e])
  assert.equal(e.ring.points, points)
})

test('a boat on the water passes under a raised ring', () => {
  const race = start([{ t: .1, offset: 0, height: 4 }]), [e] = race.humans
  assert.equal(cross(race, e, 0, -4).type, 'ringMiss')
})

test('a hidden ring needs its path, and bypassing it is a miss', () => {
  const rings = [{ t: .1, offset: 0 }, { t: .26, offset: 0, shortcut: 'reef' }, { t: .4, offset: 0 }]
  const race = start(rings), [a, b] = race.humans
  for (const e of [a, b]) cross(race, e)
  assert.equal(cross(race, a).hidden, true); assert.equal(a.ring.streak, 2)
  assert.equal(cross(race, b, 0, 0, false).type, 'ringMiss'); assert.equal(b.ring.streak, 0)
})

test('ties go to the shorter time, with unfinished boats behind, then to the running order', () => {
  const at = (points, finishTime, position) => ({ ring: { points }, finishTime, position })
  const best = at(300, null, 4), fast = at(200, 90, 2), slow = at(200, 95, 1), out = at(200, null, 3), last = at(200, null, 5)
  assert.deepEqual([last, out, slow, fast, best].sort(Rings.compare), [best, fast, slow, out, last])
})

test('no rings, or another ruleset, means a plain race', () => {
  assert.equal(start([]).rings, null); assert.equal(start(undefined).rings, null)
  const race = new Race({ track: new Track(TRACKS[0]), rules: RULESETS[0], humans: [], pool: BOATS })
  assert.equal(race.rings, null); assert.equal(race.standings, race.order)
})

test('a ring on the line counts in the step that finishes the race', () => {
  const race = start([{ t: 1, offset: 0 }], { laps: 1 }), [e] = race.humans
  e.progress = race.track.length; e.finishTime = 60; e.boat.loc.lat = 0; e.boat.y = Rings.height(race.rings.list[0], 0)
  race.rings.step(0, [e])
  assert.equal(e.ring.hit, 1)
})
