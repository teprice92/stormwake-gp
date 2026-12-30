import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { Race } from '../src/engine/race.js'
import { Track } from '../src/engine/track.js'
import { CRASH, isWreck } from '../src/engine/crash.js'
import { configureWaves } from '../src/engine/waves.js'
import { loadContent, resolveTheme } from '../src/engine/content.js'
import { RATE, SCORES, arrange, play, playing, scoreOf } from '../src/engine/score.js'
import { Music } from '../src/engine/music.js'
import { kindOf } from '../src/engine/soundSlots.js'

// v0.23: wrecks, a piece of music for every course, and hidden paths that lead somewhere.
const DT = 1 / 120, content = await loadContent(), arcade = content.rules.find(r => r.id === 'arcade'), courses = [...content.tracks, ...content.sprints]
const FLAT = { id: 'test-wreck', name: 'Test', description: '', type: 'sprint', width: 40, theme: {}, spline: [[0, 0], [200, 0], [400, 0], [600, 0], [900, 0], [1200, 0]], checkpoints: [0.25, 0.5, 0.75], props: [], collectables: [] }
const flat = new Track(FLAT), gas = { throttle: 1, brake: 0, steer: 0, boost: false, jump: false, reset: false }, idle = { ...gas, throttle: 0 }
const race = (o = {}) => { configureWaves(0.1, 1); return new Race({ track: flat, rules: { ...arcade, aiCount: 0 }, humans: [content.boats[0]], pool: content.boats, seed: 3, countdown: 0, chaos: [], ...o }) }
/** Send a boat off from s, `off` degrees away from straight ahead, at v m/s. */
const launch = (r, b, s, lat, off, v) => { b.place(r.track, s, lat, r.time); b.yaw -= off * Math.PI / 180; b.vx = Math.sin(b.yaw) * v; b.vz = Math.cos(b.yaw) * v; b.speed = v; b.contact = 1 }
const run = (r, seconds, input = gas, each) => { const seen = []; for (let i = 0; i < seconds / DT; i++) { r.step(DT, r.humans.map(() => input)); for (const e of r.entries) { seen.push(...e.boat.events.map(ev => ({ ...ev, e, t: r.time }))); e.boat.events.length = 0 } each?.(r) } return seen }
const types = (list, type) => list.filter(e => e.type === type)
test.beforeEach(() => configureWaves(1, 1))
test.after(() => configureWaves(1, 1))

test('what wrecks a boat: speed into it and angle, both', () => {
  assert.ok(isWreck(30, 50, CRASH.speed)); assert.ok(!isWreck(20, 20, CRASH.speed), 'too slow, however square')
  assert.ok(!isWreck(27.5, 70, CRASH.speed), 'fast, but a scrape'); assert.ok(isWreck(45, 45, CRASH.speed * CRASH.ai))
})

test('a hard hit on the wall blows the boat up, and it comes back on clear water, moving, pointing the right way', () => {
  const r = race(), e = r.humans[0], b = e.boat; run(r, 1, idle)
  for (let s = 300; s <= 420; s += 30) { launch(r, b, s, 0, 0, 40); run(r, 0.41) }
  launch(r, b, 460, 8, 60, 55); const seen = run(r, 1.5), at = b.loc.s
  assert.equal(types(seen, 'crash').length, 1); assert.ok(e.wreck && b.gone && b.speed === 0, 'gone'); const where = [b.x, b.z]
  run(r, 0.2); assert.deepEqual([b.x, b.z], where, 'a wreck stays put, whatever the player presses')
  const back = run(r, CRASH.gone); assert.equal(types(back, 'reborn').length, 1); assert.ok(!e.wreck && !b.gone && e.shield > 0)
  assert.ok(b.speed > CRASH.pace * 0.8 && Math.abs(b.loc.lat) < flat.half && !b.offCourse, 'on course and under way')
  const d = at - b.loc.s; assert.ok(d < 200, `not thrown back to the start: ${d} m`)
  run(r, 6); assert.ok(b.loc.s > at + 50 && e.shield === 0, 'and the race goes on')
})

test('soft bumps and scrapes are what they were', () => {
  for (const [off, v] of [[60, 24], [18, 60], [90, 20]]) { const r = race(), b = r.boats[0]; run(r, 0.5, idle); launch(r, b, 400, 24, off, v); const seen = run(r, 2, idle); assert.equal(types(seen, 'crash').length, 0, `${off}° at ${v} m/s`); assert.ok(types(seen, 'hit').length) }
})

test('rocks wreck too, and the shield holds off a second wreck', () => {
  const t = new Track({ ...FLAT, props: [{ type: 'rock', t: 0.5, offset: 0, scale: 1 }] }), r = race({ track: t }), e = r.humans[0], b = e.boat, rock = t.solids.find(o => o.kind !== 'buoy'); assert.ok(rock); run(r, 0.5, idle)
  launch(r, b, rock.s - 40, rock.lat, 0, 55); assert.equal(types(run(r, 1), 'crash').length, 1)
  run(r, CRASH.gone); assert.ok(e.shield > 0); launch(r, b, rock.s - 40, rock.lat, 0, 55); assert.equal(types(run(r, 1), 'crash').length, 0)
  run(r, CRASH.shield + 1, idle); launch(r, b, rock.s - 40, rock.lat, 0, 55); assert.equal(types(run(r, 1), 'crash').length, 1, 'once it is gone, it is gone')
})

test('boats: whoever rams pays for it, and AI boats can be wrecked as well', () => {
  const r = race({ rules: { ...arcade, aiCount: 1 } }), [a, z] = r.entries.map(e => e.boat); run(r, 0.5, idle); launch(r, a, 400, 0, 0, 58); launch(r, z, 425, 0, 0, 1); const seen = run(r, 1.2)
  const hit = types(seen, 'crash'); assert.equal(hit.length, 1); assert.equal(hit[0].e.boat, a)
  const q = race({ rules: { ...arcade, aiCount: 1 } }), ai = q.entries.find(e => e.player < 0); run(q, 0.5, idle); launch(q, ai.boat, 460, 8, 70, 60); assert.equal(types(run(q, 1), 'crash').length, 1); run(q, CRASH.gone + 3); assert.ok(!ai.wreck && ai.boat.speed > 15)
})

test('no wrecks in time trials, before the start, after the finish, or with the setting off', () => {
  const smash = (r, before) => { run(r, 0.4, idle); before?.(r); launch(r, r.boats[0], 460, 8, 60, 58); return types(run(r, 1.2), 'crash').length }
  assert.equal(smash(race()), 1); assert.equal(smash(race({ crashes: false })), 0)
  const trial = race({ rules: { ...arcade, mode: 'trial' } }); if (trial.trial) assert.equal(smash(trial), 0, 'old ghosts stay fair'); assert.equal(trial.trial ? trial.crashes.on : false, false)
  assert.equal(smash(race(), r => { r.entries[0].finishTime = 12 }), 0)
})

test('wrecked again and again, everywhere on every course, a boat always gets back on the water and under way', () => {
  for (const def of courses) {
    const t = new Track(def), th = resolveTheme(def); configureWaves(th.waveAmp, th.waveSpeed, t.levelField())
    const r = new Race({ track: t, rules: { ...arcade, aiCount: 1 }, humans: [], pool: content.boats, seed: 5, countdown: 0, laps: 3, chaos: [], toys: content.toys, weather: null }), e = r.entries[0], b = e.boat
    let last = 0, back = 0
    for (let i = 0; i < 100 / DT && e.finishTime === null; i++) {
      r.step(DT, []); for (const ev of b.events) if (ev.type === 'reborn') { back++; const lim = t.limit(b.loc.s, b.loc.lat, {}); assert.ok(lim.over <= 0, `${def.id}: back off course at ${b.loc.s | 0}`); assert.ok(!t.solids.some(o => Math.hypot(o.x - b.x, o.z - b.z) < o.r + 1), `${def.id}: back inside a rock`) } b.events.length = 0
      if (r.clock > 3 && r.clock - last > 8 && !e.wreck) { last = r.clock; r.crashes.wreck(e) }
    }
    assert.ok(back >= 5, `${def.id}: ${back}`); assert.ok(e.progress > 1200, `${def.id}: got no further than ${e.progress | 0} m`)
  }
})

test('every hidden path can be found, entered, driven and left, and is worth it', () => {
  for (const def of courses) {
    const t = new Track(def), th = resolveTheme(def); assert.ok(t.shortcuts.length, `${def.id} has one`)
    configureWaves(th.waveAmp, th.waveSpeed, t.levelField())
    for (const c of t.shortcuts) {
      const time = dare => {
        const r = new Race({ track: t, rules: { ...arcade, aiCount: 1 }, humans: [], pool: [content.boats[0]], seed: 4, countdown: 0, laps: 2, chaos: [], weather: null, toys: null }), e = r.entries[0], b = e.boat; let inside = 0, t0 = null
        for (let i = 0; i < 0.3 / DT; i++) r.step(DT, [])
        b.place(t, c.s0 - 150, 0, r.time); b.vx = Math.sin(b.yaw) * 40; b.vz = Math.cos(b.yaw) * 40; b.boost = 0; e.driver.asked = c; e.driver.path = dare ? c : null
        for (let i = 0; i < 40 / DT; i++) {
          r.step(DT, []); inside = Math.max(inside, b.path === c ? (b.loc.s - c.mouth) / (c.exit - c.mouth) : 0)
          const d = b.loc.s - (c.s1 + 40); if (d > 0 && d < 60) { t0 = r.clock; break }
        }
        return { t: t0, inside }
      }
      const way = time(true), round = time(false)
      assert.ok(way.t !== null && way.inside > 0.9, `${def.id} ${c.id}: through it (${way.inside.toFixed(2)}, ${way.t})`)
      assert.ok(way.t < round.t + 0.4, `${def.id} ${c.id}: ${way.t.toFixed(2)} s, against ${round.t.toFixed(2)} s on the course`)
    }
    // Something to find in there, and something that opens it.
    assert.ok(def.collectables.some(o => t.shortcuts.some(c => { const s = o.t * t.length; return s > c.s0 && s < c.s1 })), `${def.id}: a storm eye on the way`)
    assert.ok(t.shortcuts.every(c => c.barrier), `${def.id}: boards across the mouth`)
  }
})

test('every course has music of its own', async () => {
  const index = JSON.parse(readFileSync(new URL('../assets/audio/index.json', import.meta.url))).clips, seen = new Map()
  for (const id of [...courses.map(c => c.id), 'default']) {
    const name = `race-${id}`, clip = index[name]; assert.equal(kindOf(name), 'music')
    assert.ok(clip || scoreOf(name), `${id} has a recording or a score`)
    const print = clip ? createHash('sha1').update(readFileSync(new URL(`../assets/audio/${clip.file}`, import.meta.url))).digest('hex') : JSON.stringify([SCORES[id].hook, SCORES[id].reply])
    assert.ok(!seen.has(print), `${id} sounds like ${seen.get(print)}`); seen.set(print, id)
  }
  const m = new Music({ get: async n => (index[n] || scoreOf(n) ? n : null) }), got = await Promise.all(courses.map(async c => (await m.prepare(c.id)).name)); assert.equal(new Set(got).size, courses.length)
  const scores = Object.values(SCORES); for (const k of ['bpm', 'key', 'lead']) assert.ok(new Set(scores.map(s => s[k])).size >= (k === 'lead' ? 5 : scores.length), `they differ in ${k}`)
  assert.equal(scoreOf('race-nowhere'), null); assert.equal(scoreOf('menu'), null); assert.deepEqual(scoreOf('race-pearl-lagoon-final'), { id: 'pearl-lagoon', final: true })
})

test('scores are written out properly and play as clean loops', () => {
  for (const [id, s] of Object.entries(SCORES)) {
    for (const bar of [...s.hook, ...s.reply, s.bass.at, s.bass.steps, ...(s.arp ? [s.arp.steps] : []), ...(s.comp ? [s.comp.at] : []), ...Object.values(s.drums)]) assert.equal(bar.length, 16, `${id}: ${bar}`)
    const { notes, seconds } = arrange(id); assert.ok(notes.length > 300 && seconds > 20 && seconds < 40 && notes.every(n => n.at < seconds))
    const [l, r] = play(id, false, 8000); let peak = 0, sum = 0, jump = 0; for (let i = 0; i < l.length; i++) { assert.ok(Number.isFinite(l[i])); peak = Math.max(peak, Math.abs(l[i]), Math.abs(r[i])); sum += l[i] ** 2; if (i) jump = Math.max(jump, Math.abs(l[i] - l[i - 1])) }
    const rms = Math.sqrt(sum / l.length); assert.ok(peak <= 0.93 && rms > 0.1 && rms < 0.18, `${id}: peak ${peak.toFixed(2)}, level ${rms.toFixed(2)}`); assert.ok(Math.abs(l[0] - l.at(-1)) <= jump, `${id}: no click at the seam`)
  }
  let n = 0; for (const g = playing('default', true); !g.next().done;) n++; assert.ok(n > 100, 'in many small pieces'); assert.ok(RATE >= 22050)
})

test('the new files are part of the game', () => { for (const f of ['shores', 'crash', 'crashView', 'score']) assert.ok(existsSync(new URL(`../src/engine/${f}.js`, import.meta.url))) })
