import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Race } from '../src/engine/race.js'
import { Track } from '../src/engine/track.js'
import { SCORES } from '../src/engine/score.js'
import { placePickups } from '../src/engine/pickups.js'
import { configureWaves } from '../src/engine/waves.js'
import { loadContent, resolveTheme } from '../src/engine/content.js'
import { validateSprint, validateWeatherProfile, validateHazardProfile } from '../src/content/schema.js'
import { SPRINTS, SPRINT_WEATHER_PROFILES, HAZARD_PROFILES, TRACK_SOUND, TRACK_SCENERY } from '../src/content/tracks.js'
import { TIME_TARGETS, medalForTime } from '../src/content/rules.js'

// v0.26, third batch of landmark courses: Iceland, Hawaii, Sydney, Norway.
const DT = 1 / 120, content = await loadContent(), arcade = content.rules.find(r => r.id === 'arcade'), courses = [...content.tracks, ...content.sprints], read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')
// Three.js does not load in Node, so what is drawn is checked by its source.
const scene = read('src/engine/places3.js'), shores = read('src/engine/shores.js'), stages = read('src/engine/stages.js'), named = k => [...new RegExp(k + ' = \\[([^\\]]+)\\]').exec(scene)[1].matchAll(/'(\w+)'/g)].map(m => m[1]), PLACES3 = named('PLACES3'), FINALES3 = named('FINALES3')
const NEW = { 'black-sand': ['kirkjufell', 7222, 'arctic', 'whale-ribs'], 'kilauea-coast': ['kilauea', 6646, 'tropical', 'lava-tube'], 'sydney-harbour': ['sydney', 6432, 'tropical', 'finger-wharf'], 'geiranger-run': ['sevensisters', 7484, 'storm', 'troll-gate'] }
test.beforeEach(() => configureWaves(1, 1)); test.after(() => configureWaves(1, 1))

for (const [id, [finale, metres, biome, path]] of Object.entries(NEW)) {
  const s = SPRINTS.find(d => d.id === id)
  test(`${id}: complete, and in the game`, () => {
    assert.deepEqual(validateSprint(s).errors, []); assert.ok(content.sprints.some(d => d.id === id), 'in the menu'); assert.equal(s.finale, finale); assert.ok(FINALES3.includes(finale)); assert.equal(resolveTheme(s).biome, biome)
    const t = new Track(s); assert.ok(Math.abs(t.length - metres) < 2, `${t.length}`); assert.ok(t.length >= 5500 && t.length <= 7500); assert.ok(new Set(s.legs.map(l => l.set)).size >= 2 && s.legs.every(l => PLACES3.includes(l.set) || l.set === 'glacier'))
    const boosts = s.props.filter(p => p.type === 'boost').map(p => p.t); assert.ok(boosts[0] < s.checkpoints[0]); [...boosts, 1].forEach((q, i) => assert.ok(q - (boosts[i - 1] ?? 0) <= 0.2, `pickups before ${q}`))
    assert.equal(s.collectables.length, 11, 'storm eyes'); assert.equal(t.shortcuts.length, 1); assert.equal(t.shortcuts[0].id, path)
    assert.ok(TRACK_SOUND[id] && TRACK_SCENERY[id] && SCORES[id]); const theme = new RegExp(`'${id}': \\{ coast: '\\w+', gate: '(\\w+)'.*kit: \\[(.*)\\] \\}`).exec(shores); assert.ok(theme && shores.includes(`\n  _${theme[1]}(o, w`), 'a gateway'); for (const [, k] of theme[2].matchAll(/\['(\w+)'/g)) assert.ok(shores.includes(`\n  ${k}: () => (`), k)
    assert.deepEqual(validateWeatherProfile(SPRINT_WEATHER_PROFILES[id]).errors, []); assert.deepEqual(validateHazardProfile(HAZARD_PROFILES[id]).errors, [])
  })
  test(`${id}: ends with a drop and a ramp, on a straight, so the landmark is in sight`, () => {
    const t = new Track(s), at = t.length; let top = 0; for (let q = at * 0.78; q < at * 0.93; q += 10) top = Math.max(top, t.heightAt(q)); assert.ok(top >= 30 && Math.abs(t.heightAt(at)) < 0.5, `down from ${top}`)
    assert.ok(t.ramps.some(r => r.s > at * 0.92)); for (let q = at - 420; q < at; q += 10) assert.ok(Math.abs(t.k[t.index(q)]) < 0.0015, `bend at ${q}`)
  })
  test(`${id}: a whole field gets home, through every gate`, () => {
    const t = new Track(s), th = resolveTheme(s); configureWaves(th.waveAmp, th.waveSpeed, t.levelField())
    const r = new Race({ track: t, rules: { ...arcade, aiCount: 4 }, humans: [], pool: content.boats, seed: 6, countdown: 0, chaos: content.chaosFor?.(s) ?? [], weather: null }); let lost = 0
    for (let i = 0; i < 260 / DT && !r.entries.every(e => e.finishTime !== null); i++) { r.step(DT, []); for (const e of r.entries) { for (const v of e.boat.events) if (v.type === 'respawn') lost++; e.boat.events.length = 0 } }
    assert.ok(r.entries.every(e => e.finishTime > 0), 'all home'); assert.ok(lost <= 2, `${lost} respawns`)
  })
  test(`${id}: the secret path is driven from mouth to exit, without a crash, and saves time`, () => {
    const t = new Track(s), th = resolveTheme(s), c = t.shortcuts[0]; configureWaves(th.waveAmp, th.waveSpeed, t.levelField())
    const go = dare => {
      const r = new Race({ track: t, rules: { ...arcade, aiCount: 1 }, humans: [], pool: [content.boats[0]], seed: 4, countdown: 0, chaos: [], weather: null, toys: null }), e = r.entries[0], b = e.boat; let inside = 0, bumps = 0
      for (let i = 0; i < 36; i++) r.step(DT, []); b.place(t, c.s0 - 150, 0, r.time); b.vx = Math.sin(b.yaw) * 40; b.vz = Math.cos(b.yaw) * 40; b.boost = 0; e.driver.asked = c; e.driver.path = dare ? c : null
      for (let i = 0; i < 40 / DT; i++) { r.step(DT, []); if (b.path === c) inside = Math.max(inside, (b.loc.s - c.mouth) / (c.exit - c.mouth)); for (const v of b.events) if (/crash|respawn/.test(v.type)) bumps++; b.events.length = 0; if (b.loc.s > c.s1 + 40) return { time: r.clock, inside, bumps } }
      assert.fail('never came out')
    }
    const hidden = go(true), open = go(false); assert.ok(hidden.inside > 0.97, `inside ${hidden.inside}`); assert.equal(open.inside, 0); assert.equal(hidden.bumps, 0); assert.ok(open.time - hidden.time > 0.5, `saves ${(open.time - hidden.time).toFixed(2)}`)
  })
  test(`${id}: boost comes from pickups only`, () => {
    const t = new Track(s); assert.ok(placePickups(t, arcade.boost.pickupSpacing).length / (t.length / 1000) < 14)
    const r = new Race({ track: t, rules: arcade, humans: [content.boats[0]], pool: content.boats, seed: 2, countdown: 0, chaos: [], weather: null }); assert.equal(r.entries[0].boat.boost, 0)
  })
}

test('landmarks3: every finale and landscape can be built, and is wired into the stages', () => {
  for (const f of FINALES3) assert.ok(scene.includes(`\n  _${f}() {`), f); for (const p of PLACES3) assert.ok(scene.includes(`\n  _${p}(a, b) {`), p)
  assert.ok(stages.includes('...PLACES3') && stages.includes('FINALES3') && stages.includes("'./places3.js'")); assert.ok(read('sw.js').includes('\nsrc/engine/places3.js\n'), 'works offline')
  for (const f of FINALES3) assert.deepEqual(validateSprint({ ...SPRINTS[2], finale: f }).errors, [], f)
})

test('a score of its own for each of the third four, in its own key and tempo', () => {
  const all = Object.values(SCORES); for (const id of Object.keys(NEW)) for (const k of ['bpm', 'key']) assert.equal(all.filter(s => s[k] === SCORES[id][k]).length, 1, `${id}: ${k}`)
})

// Medal times are measured with tools/medal-sim.mjs, like the rest since v0.25 (docs/V025-MEDALS-PERF.md);
// tests/medals.test.mjs drives a casual run and a gold run on each of these.
test('medal targets are set and ordered', () => {
  for (const id of Object.keys(NEW)) { const t = TIME_TARGETS[id]; assert.ok(t.gold < t.silver && t.silver < t.bronze, id); for (const medal of ['gold', 'silver', 'bronze']) assert.equal(medalForTime(id, t[medal]), medal, `${id}: ${medal}`) }
})

test('the courses of v0.25 keep their lengths', () => {
  for (const [id, m] of Object.entries({ 'seine-royale': 6045, 'canal-grande': 5662, 'niagara-plunge': 6922, 'grand-canyon': 7194 })) assert.ok(Math.abs(new Track(courses.find(c => c.id === id)).length - m) < 2, id)
})

test('water is laid on walls that were put up, and what erupts has its own list', () => {
  assert.ok(stages.includes('this._erupt(')); assert.ok(!/this\._range\([^)]*WALL\[/.test(scene.replace(/_wallOf\(kind[^\n]*/, '')), 'walls with falls go through _wallOf')
  for (const own of ['_flow(', '_live(', '_portal2(', '_portal(']) assert.ok(!scene.includes(`\n  ${own}`), `${own} belongs to an earlier batch`)
})
