import { TRACKS } from './tracks.js'

// Hash the seed text once, then keep the random stream local to this call.
function stream(seed) {
  let state = 2166136261
  for (const char of String(seed)) {
    state = Math.imul(state ^ char.codePointAt(0), 16777619)
  }
  const key = (state >>> 0).toString(36)
  function random() {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
  return { key, random }
}

export function generateTrack(seed, opts = {}) {
  const { key, random } = stream(seed)
  const preset = TRACKS.find(track => track.id === opts?.theme) ??
    TRACKS[Math.floor(random() * TRACKS.length)]
  const width = Number.isFinite(opts?.width)
    ? Math.max(36, Math.min(55, opts.width)) : 36 + Math.floor(random() * 20)
  const lapsDefault = Number.isSafeInteger(opts?.lapsDefault) && opts.lapsDefault > 0
    ? opts.lapsDefault : preset.lapsDefault

  // Even angular spacing keeps points in order. Vary the shoreline with two harmonics.
  const phase = random() * Math.PI * 2
  const stretch = .85 + random() * .5
  const spline = Array.from({ length: 16 }, (_, i) => {
    const a = i * Math.PI / 8
    const r = 265 + 48 * Math.sin(3*a + phase) + 25 * Math.cos(2*a - phase) + random()*22
    return [Math.round(stretch * r * Math.sin(a)) || 0, Math.round(-r * Math.cos(a)) || 0]
  })
  const props = [{ type: 'arch', t: 0, offset: 0, scale: 1 }]
  for (let i = 1; i < 16; i++) {
    const t = i / 16
    if (i % 2) {
      for (const offset of [-.9, .9]) props.push({ type: 'buoy', t, offset, scale: 1 })
    } else {
      const type = i === 8 ? 'arch' : i % 4 ? 'ramp' : 'rock'
      const side = random() < .5 ? -1 : 1
      const offset = type === 'arch' ? 0 : side * (type === 'rock' ? .94 : .3)
      props.push({ type, t, offset, scale: 1 })
    }
  }
  // Draw after all legacy fields so existing courses retain their geometry.
  const crest = .26 + random() * .04
  const height = 35 + Math.floor(random() * 26)
  const elevation = [{ t: 0, height: 0 }, { t: crest, height },
    { t: crest + .04, height: -8 }, { t: .78, height: 0 }, { t: 1, height: 0 }]
  const collectables = props.filter(p => p.type === 'ramp')
    .map(p => ({ t: p.t + .012, offset: p.offset, height: 4 }))
  for (const t of [.04, .21, .46, .55, .71, .96])
    collectables.push({ t, offset: (random() < .5 ? -1 : 1) * (.7 + random() * .13) })
  // Frame each jump with a bank target, a ramp approach and a recovery.
  const rings = props.filter(p => p.type === 'ramp').flatMap(({ t, offset }) => [
    { t: t - .085, offset: Math.sign(offset) * .65 },
    { t: t - .035, offset },
    { t: t + .012, offset, height: 4 },
    { t: t + .075, offset: 0 }
  ])
  return {
    elevation, collectables, rings,
    id: 'circuit-' + key, name: 'Circuit ' + key.toUpperCase(),
    description: 'A rolling loop in the waters of ' + preset.name + '.',
    theme: { ...preset.theme }, width, lapsDefault, spline, props
  }
}

export function generateBoat(seed) {
  const { key, random } = stream(seed)
  const color = n => '#' + n.toString(16).padStart(6, '0')
  const paint = Math.floor(random() * 0x1000000)
  const hull = ['mono', 'hydro', 'catamaran'][Math.floor(random()*3)]
  const stat = () => (40 + Math.floor(random()*61)) / 100
  return {
    id: 'custom-' + key, name: 'Custom ' + key.toUpperCase(),
    description: 'A custom ' + hull + ' with complementary racing stripes.',
    hull, colors: { hull: color(paint), accent: color(paint ^ 0xffffff) },
    skins: [
      { id: 'signal-foam', name: 'Signal Foam', cost: 4,
        colors: { hull: paint & 0x800000 ? '#124073' : '#931449', accent: '#fff797' }, pattern: 'wave' },
      { id: 'buoy-rush', name: 'Buoy Rush', cost: 9,
        colors: { hull: paint & 0x800000 ? '#65ffda' : '#ffb842', accent: '#221338' }, pattern: 'checker' }
    ],
    stats: { topSpeed: stat(), accel: stat(), handling: stat(), boost: stat(), weight: stat() }
  }
}

export function generateRuleset(seed) {
  const { key, random } = stream(seed)
  const roll = (min, max) => min + Math.floor(random() * (max - min + 1))
  // Reuse the two retired rolls and draw respawn last to preserve other seeded settings.
  const laps = roll(2, 8)
  const pickupAmount = roll(20, 50) / 100
  const pickupSpacing = roll(95, 280)
  const startAmount = roll(0, 100)
  const drainPerSec = roll(12, 32)
  const speedMult = roll(120, 185) / 100
  return {
    id: 'cup-' + key, name: 'Cup ' + key.toUpperCase(), laps,
    rubberBand: roll(0, 100) / 100, collisions: random() < .5, aiCount: roll(1, 6),
    boost: { startAmount, drainPerSec, speedMult, pickupAmount, pickupSpacing,
      pickupRespawnSec: roll(2, 9) }
  }
}
