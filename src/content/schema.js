// A field is either a nested shape or a check returning an error message.
const number = (min, max = Infinity, integer = false) => value => {
  if (Number.isFinite(value) && value >= min && value <= max &&
      (!integer || Number.isSafeInteger(value))) return
  return 'expected ' + (integer ? 'safe integer' : 'finite number') +
    (max === Infinity ? ' >= ' + min : ' in [' + min + ', ' + max + ']')
}
const positive = v => Number.isFinite(v) && v > 0 ? null : 'expected positive finite number'
const unit = number(0, 1)
const laps = number(1, Infinity, true)
const color = v => typeof v === 'string' && /^#[a-f\d]{6}$/i.test(v) ? null : 'expected #RRGGBB'
const string = v => typeof v === 'string' && v.trim() ? null : 'expected nonempty string'
const choice = (...values) => v => values.includes(v) ? null : 'expected one of ' + values.join(', ')
const identity = { id: string, name: string }

function check(value, shape, path, errors) {
  if (typeof shape === 'function') {
    const message = shape(value)
    if (message) errors.push(path + ': ' + message)
    return
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    errors.push(path + ': expected object')
    return
  }
  for (const [key, field] of Object.entries(shape)) {
    const location = path + '.' + key
    if (!Object.hasOwn(value, key)) errors.push(location + ': required')
    else check(value[key], field, location, errors)
  }
  for (const key of Object.keys(value)) {
    if (!Object.hasOwn(shape, key)) errors.push(path + '.' + key + ': unknown field')
  }
}

const result = errors => ({ ok: !errors.length, errors })
const array = v => Array.isArray(v) ? null : 'expected array'

export function validateTrack(track) {
  const errors = []
  check(track, {
    ...identity, description: string, width: positive, lapsDefault: laps,
    theme: { sky: color, water: color, fog: color, sun: color,
      waveAmp: number(0), waveSpeed: number(0) },
    spline: array, props: array
  }, 'track', errors)
  const points = track?.spline
  if (Array.isArray(points)) {
    if (points.length < 8) errors.push('track.spline: expected at least 8 points')
    const seen = new Set()
    for (const [i, point] of points.entries()) {
      const path = 'track.spline[' + i + ']'
      if (!Array.isArray(point) || point.length !== 2 ||
          !Number.isFinite(point[0]) || !Number.isFinite(point[1])) {
        errors.push(path + ': expected finite [x, z]')
      } else if (seen.has(point.join())) {
        errors.push(path + ': duplicate point (loop closes automatically)')
      } else seen.add(point.join())
    }
  }
  if (Array.isArray(track?.props)) {
    for (const [i, prop] of track.props.entries()) {
      check(prop, { type: choice('buoy', 'ramp', 'arch', 'rock', 'boost'),
        t: unit, offset: number(-1, 1), scale: positive,
        ...(prop?.type === 'boost' && Object.hasOwn(prop, 'tier')
          ? { tier: choice('blue', 'red') } : {})
      }, 'track.props[' + i + ']', errors)
    }
  }
  return result(errors)
}

export function validateBoat(boat) {
  const errors = []
  check(boat, {
    ...identity, description: string, colors: { hull: color, accent: color },
    hull: choice('catamaran', 'mono', 'hydro'),
    stats: { topSpeed: unit, accel: unit, handling: unit, boost: unit, weight: unit }
  }, 'boat', errors)
  return result(errors)
}

export function validateRules(rules) {
  const errors = []
  check(rules, {
    ...identity, laps, rubberBand: unit, aiCount: number(0, Infinity, true),
    collisions: v => typeof v === 'boolean' ? null : 'expected boolean',
    boost: { startAmount: number(0), drainPerSec: number(0), speedMult: number(1),
      pickupAmount: unit, pickupSpacing: positive, pickupRespawnSec: positive }
  }, 'rules', errors)
  return result(errors)
}
