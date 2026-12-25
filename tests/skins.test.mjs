import test from 'node:test'
import assert from 'node:assert/strict'
import { BOATS } from '../src/content/boats.js'
import { generateBoat } from '../src/content/generate.js'
import { validateBoat } from '../src/content/schema.js'

function checkSkins(boat) {
  assert.deepEqual(validateBoat(boat), { ok: true, errors: [] })
  assert.equal(boat.skins.length, 2, boat.id)
  assert.equal(new Set(boat.skins.map(s => s.id)).size, 2)
  assert.equal(new Set([boat, ...boat.skins].map(s => s.colors.hull)).size, 3)
  for (const skin of boat.skins) {
    assert.match(skin.id, /^[a-z0-9]+(-[a-z0-9]+)*$/)
    assert.ok(Number.isSafeInteger(skin.cost) && skin.cost > 0)
    assert.match(skin.colors.hull, /^#[a-f\d]{6}$/i)
    assert.match(skin.colors.accent, /^#[a-f\d]{6}$/i)
    assert.ok(['stripes', 'wave', 'checker', 'flames'].includes(skin.pattern))
  }
}

test('shipped paints offer two choices per boat and exceed the eye budget', () => {
  let total = 0
  for (const boat of BOATS) {
    checkSkins(boat)
    const [first, premium] = boat.skins
    assert.ok(first.cost >= 3 && first.cost <= 5)
    assert.ok(premium.cost >= 7 && premium.cost <= 10)
    total += first.cost + premium.cost
  }
  assert.ok(total > 60)
})

test('generated boats have paints and legacy boats can omit them', () => {
  checkSkins(generateBoat('harbor'))
  const { skins, ...legacy } = BOATS[0]
  assert.deepEqual(validateBoat(legacy), { ok: true, errors: [] })
})

test('invalid paints report errors under boat.skins', () => {
  const boat = BOATS[0]
  const [skin] = boat.skins
  const changes = [
    { id: 'Bad ID' }, { id: 'bad--id' }, { name: ' ' },
    { cost: 0 }, { cost: -1 }, { cost: 1.5 }, { cost: '4' },
    { colors: { ...skin.colors, hull: '#fff' } },
    { colors: { ...skin.colors, accent: '#gg0000' } },
    { pattern: 'unknown' }, { stats: boat.stats }
  ]
  const { pattern, ...missingPattern } = skin
  for (const skins of [null, {}, [null], [missingPattern], [skin, skin],
    ...changes.map(change => [{ ...skin, ...change }])]) {
    const result = validateBoat({ ...boat, skins })
    assert.equal(result.ok, false, JSON.stringify(skins))
    assert.ok(result.errors.some(error => error.startsWith('boat.skins')))
  }
})
