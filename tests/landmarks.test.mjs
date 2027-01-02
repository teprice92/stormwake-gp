import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { Race } from '../src/engine/race.js'
import { Track } from '../src/engine/track.js'
import { SCORES } from '../src/engine/score.js'
import { keyness, placePickups, straightAhead } from '../src/engine/pickups.js'
import { configureWaves } from '../src/engine/waves.js'
import { loadContent, resolveTheme } from '../src/engine/content.js'
import { readIndex, slotKind } from '../src/engine/modelSlots.js'
import { validateSprint, validateWeatherProfile, validateHazardProfile } from '../src/content/schema.js'
import { SPRINTS, SPRINT_WEATHER_PROFILES, HAZARD_PROFILES, TRACK_SOUND, TRACK_SCENERY } from '../src/content/tracks.js'
import { TIME_TARGETS, medalForTime } from '../src/content/rules.js'

// v0.24: courses that end at a landmark, fewer pickups in better places, engines that pull harder, the patrol cutter's model.
const DT = 1 / 120, content = await loadContent(), arcade = content.rules.find(r => r.id === 'arcade'), courses = [...content.tracks, ...content.sprints], read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')
// Three.js does not load in Node, so what is drawn is checked by its source.
const scene = read('src/engine/places.js'), shores = read('src/engine/shores.js'), named = k => [...new RegExp(k + ' = \\[([^\\]]+)\\]').exec(scene)[1].matchAll(/'(\w+)'/g)].map(m => m[1]), PLACES = named('PLACES'), FINALES = named('FINALES')
const NEW = { 'hoover-run': ['dam', 6272, 'tropical'], 'glacier-bay': ['icefall', 6880, 'arctic'], 'fuji-bay': ['fuji', 5709, 'tropical'], 'dragon-wall': ['greatwall', 7337, 'storm'] }
test.beforeEach(() => configureWaves(1, 1)); test.after(() => configureWaves(1, 1))

for (const [id, [finale, metres, biome]] of Object.entries(NEW)) {
  const s = SPRINTS.find(d => d.id === id)
  test(`${id}: complete, and in the game`, () => {
    assert.deepEqual(validateSprint(s).errors, []); assert.ok(content.sprints.some(d => d.id === id), 'in the menu'); assert.equal(s.finale, finale); assert.equal(resolveTheme(s).biome, biome)
    const t = new Track(s); assert.ok(Math.abs(t.length - metres) < 2, `${t.length}`); assert.ok(new Set(s.legs.map(l => l.set)).size >= 2 && s.legs.some(l => PLACES.includes(l.set)))
    const boosts = s.props.filter(p => p.type === 'boost').map(p => p.t); assert.ok(boosts[0] < s.checkpoints[0]); [...boosts, 1].forEach((q, i) => assert.ok(q - (boosts[i - 1] ?? 0) <= 0.2, `pickups before ${q}`))
    assert.ok(TRACK_SOUND[id] && TRACK_SCENERY[id] && SCORES[id]); const theme = new RegExp(`'${id}': \\{ coast: '\\w+', gate: '(\\w+)'.*kit: \\[(.*)\\] \\}`).exec(shores); assert.ok(theme && shores.includes(`\n  _${theme[1]}(o, w`), 'a gateway'); for (const [, k] of theme[2].matchAll(/\['(\w+)'/g)) assert.ok(shores.includes(`\n  ${k}: () => (`), k)
    assert.deepEqual(validateWeatherProfile(SPRINT_WEATHER_PROFILES[id]).errors, []); assert.deepEqual(validateHazardProfile(HAZARD_PROFILES[id]).errors, [])
    for (const medal of ['gold', 'silver', 'bronze']) { assert.ok(TIME_TARGETS[id]?.[medal] > 0, medal); assert.equal(medalForTime(id, TIME_TARGETS[id][medal]), medal) }
  })
  test(`${id}: ends with a drop and a ramp, on a straight, so the landmark is in sight`, () => {
    const t = new Track(s), at = t.length; let top = 0; for (let q = at * 0.78; q < at * 0.9; q += 10) top = Math.max(top, t.heightAt(q)); assert.ok(top >= 30 && Math.abs(t.heightAt(at)) < 0.5, `down from ${top}`)
    assert.ok(t.ramps.some(r => r.s > at * 0.92)); for (let q = at - 420; q < at; q += 10) assert.ok(Math.abs(t.k[t.index(q)]) < 0.0015, `bend at ${q}`)
  })
  test(`${id}: a whole field gets home, through every gate`, () => {
    const t = new Track(s), th = resolveTheme(s); configureWaves(th.waveAmp, th.waveSpeed, t.levelField())
    const r = new Race({ track: t, rules: { ...arcade, aiCount: 4 }, humans: [], pool: content.boats, seed: 6, countdown: 0, chaos: content.chaosFor?.(s) ?? [], weather: null }); let lost = 0
    for (let i = 0; i < 260 / DT && !r.entries.every(e => e.finishTime !== null); i++) { r.step(DT, []); for (const e of r.entries) { for (const v of e.boat.events) if (v.type === 'respawn') lost++; e.boat.events.length = 0 } }
    assert.ok(r.entries.every(e => e.finishTime > 0), 'all home'); assert.ok(lost <= 2, `${lost} respawns`)
  })
}

test('landmarks: every finale and landscape named in the content can be built, and only in known words', () => {
  for (const f of FINALES) assert.ok(scene.includes(`\n  _${f}() {`), f); for (const p of PLACES) assert.ok(scene.includes(`\n  _${p}(a, b) {`), p)
  for (const f of FINALES) assert.deepEqual(validateSprint({ ...SPRINTS[2], finale: f }).errors, [], f); assert.equal(validateSprint({ ...SPRINTS[2], finale: 'atlantis' }).ok, false)
  assert.equal(validateSprint({ ...SPRINTS[2], theme: { ...SPRINTS[2].theme, biome: 'lunar' } }).ok, false)
  assert.deepEqual(Object.fromEntries(SPRINTS.filter(s => FINALES.includes(s.finale) && !NEW[s.id]).map(s => [s.id, s.finale])), { 'pearl-lagoon': 'rio', 'neon-strait': 'paris', 'ember-traverse': 'volcano' })
})

test('old courses keep their geometry: only pictures changed at their finish', () => {
  const was = { 'pearl-lagoon': 5163, 'neon-strait': 6419, 'ember-traverse': 7786, 'polar-passage': 10000, 'ember-falls': 2861, 'polar-relay': 3268 }
  for (const [id, m] of Object.entries(was)) assert.ok(Math.abs(new Track(courses.find(c => c.id === id)).length - m) < 2, id)
})

test('a score of its own for each, in its own key and tempo', () => {
  const all = Object.values(SCORES); for (const id of Object.keys(NEW)) for (const k of ['bpm', 'key']) assert.equal(all.filter(s => s[k] === SCORES[id][k]).length, 1, `${id}: ${k}`)
})

test('boost pickups: a quarter fewer than v0.23, and the good ones where they win places', () => {
  // Pickups per course in v0.23, Arcade.
  const before = { 'mango-bay': 31, 'blue-rift': 33, 'ion-quay': 36, 'squall-line': 43, 'copper-cut': 35, 'tokyo-daybreak': 38 }; let was = 0, now = 0
  for (const [id, n] of Object.entries(before)) { const c = placePickups(new Track(courses.find(d => d.id === id)), arcade.boost.pickupSpacing).length; was += n; now += c; assert.ok(c < n && c > n * 0.62, `${id}: ${n} to ${c}`) }
  assert.ok(now / was > 0.68 && now / was < 0.82, `${(now / was).toFixed(2)} of what there was`)
  let good = 0, all = 0; for (const def of courses) { const t = new Track(def); for (const p of placePickups(t, arcade.boost.pickupSpacing)) good += keyness(t, p.s); for (let s = 60; s < t.length - 80; s += 10) all += keyness(t, s) / ((t.length - 140) / 10) }
  const n = courses.reduce((q, def) => q + placePickups(new Track(def), arcade.boost.pickupSpacing).length, 0); assert.ok(good / n > (all / courses.length) * 1.1, `worth ${(good / n).toFixed(2)}, anywhere ${(all / courses.length).toFixed(2)}`)
  const t = new Track(courses.find(d => d.id === 'hoover-run')); assert.ok(straightAhead(t, t.length - 400) > 250)
})

test('boats pull away harder without boost, reach the same top speed, and still get boost from pickups only', () => {
  const flat = new Track({ id: 'flat', name: 'F', description: '', type: 'sprint', width: 60, theme: {}, spline: [[0, 0], [400, 0], [800, 0], [1200, 0], [1600, 0], [2000, 0], [2400, 0], [2800, 0]], checkpoints: [0.5], props: [], collectables: [] }); configureWaves(0, 1)
  for (const def of content.boats) {
    const go = boosting => { const r = new Race({ track: flat, rules: { ...arcade, aiCount: 0 }, humans: [def], pool: content.boats, seed: 1, countdown: 0, chaos: [], weather: null, toys: null }), b = r.boats[0]; r.pickups.list?.splice?.(0); let t40 = null, top = 0; for (let i = 0; i < 12 / DT; i++) { if (boosting) b.boost = 1; else if (i < 60) assert.equal(b.boost, 0); r.step(DT, [{ throttle: 1, brake: 0, steer: 0, boost: boosting, jump: false, reset: false }]); if (t40 === null && b.speed > 40) t40 = r.clock; if (!boosting && b.boost > 0) break; top = Math.max(top, b.speed) } return { t40, b } }
    const { t40, b } = go(false); assert.ok(t40 < 3.1, `${def.id}: ${t40} s to 40 m/s`); assert.ok(b.vmax >= 43 && b.vmax <= 57); assert.ok(go(true).t40 < t40, 'boost is still quicker')
  }
})

test('the patrol cutter ships a model in a slot of its own, and draws itself without one', () => {
  const list = readIndex(JSON.parse(read('assets/models/index.json'))), e = list['boat-patrol']; assert.equal(slotKind('boat-patrol'), 'boat'); assert.ok(e && e.turn === 90 && existsSync(new URL(`../assets/models/${e.file}`, import.meta.url)))
  const src = read('src/engine/chaosView.js'); assert.ok(src.includes("modelFor('boat-patrol'") && src.includes('model || new THREE.Mesh(patrolShape(), mat)'))
})

test('release 0.26: version and files', () => {
  for (const f of ['src/engine/version.js', 'sw.js']) assert.ok(read(f).includes("VERSION = '0.26")); assert.ok(read('sw.js').includes('\nsrc/engine/places.js\n')); assert.ok(read('sw.js').includes('\nsrc/engine/places2.js\n')); assert.ok(read('sw.js').includes('\nsrc/engine/places3.js\n'))
})
