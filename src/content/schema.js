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

const optional = (obj, fields) => Object.fromEntries(
  Object.entries(fields).filter(([key]) => obj && Object.hasOwn(obj, key))
)

export function validateTrack(track) {
  const errors = []
  check(track, {
    ...identity, description: string, width: positive, lapsDefault: laps,
    theme: { sky: color, water: color, fog: color, sun: color,
      waveAmp: number(0), waveSpeed: number(0),
      ...optional(track?.theme, { biome: choice('tropical', 'arctic', 'neon', 'storm') }) },
    spline: array, props: array,
    ...optional(track, { chaos: array, elevation: array, shortcuts: array, collectables: array, rings: array })
  }, 'track', errors)
  if (Array.isArray(track?.chaos)) {
    for (const [i, pass] of track.chaos.entries()) {
      check(pass, {
        type: choice('police', 'tour', 'creature'), name: string,
        firstSec: number(0), intervalSec: number(5), speed: number(.1, 2),
        behavior: choice('pursue', 'cross', 'breach')
      }, 'track.chaos[' + i + ']', errors)
    }
  }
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
  if (Array.isArray(track?.elevation)) {
    const keys = track.elevation
    if (keys.length < 2 || keys[0]?.t !== 0 || keys.at(-1)?.t !== 1 ||
        keys[0]?.height !== keys.at(-1)?.height)
      errors.push('track.elevation: span 0 to 1 with matching endpoint heights')
    for (const [i, key] of keys.entries()) {
      const path = 'track.elevation[' + i + ']'
      check(key, { t: unit, height: number(-Infinity) }, path, errors)
      if (i && Number.isFinite(key?.t) && Number.isFinite(keys[i-1]?.t) &&
          key.t <= keys[i-1].t) errors.push(path + '.t: expected increasing progress')
    }
  }
  const routes = new Map()
  if (Array.isArray(track?.shortcuts)) {
    for (const [i, route] of track.shortcuts.entries()) {
      const path = 'track.shortcuts[' + i + ']'
      check(route, { id: string, start: unit, end: unit,
        offset: v => Number.isFinite(v) && Math.abs(v) > 1 ? null : 'expected apex beyond bank'
      }, path, errors)
      if (Number.isFinite(route?.start) && Number.isFinite(route.end) && route.start >= route.end)
        errors.push(path + '.end: expected after start')
      if (string(route?.id)) continue
      if (routes.has(route.id)) errors.push(path + '.id: duplicate shortcut')
      routes.set(route.id, route)
    }
  }
  const reference = id => routes.has(id) ? null : 'expected existing shortcut id'
  for (const layer of ['collectables', 'rings']) {
    if (!Array.isArray(track?.[layer])) continue
    for (const [i, item] of track[layer].entries()) {
      const path = 'track.' + layer + '[' + i + ']'
      check(item, { t: unit, offset: number(-1, 1),
        ...optional(item, { height: number(0), shortcut: reference }) }, path, errors)
      const route = routes.get(item?.shortcut)
      if (route && Number.isFinite(item.t) && Number.isFinite(route.start) &&
          Number.isFinite(route.end) && !(route.start < item.t && item.t < route.end))
        errors.push(path + '.t: expected inside shortcut')
    }
  }
  if (Array.isArray(track?.props)) {
    for (const [i, prop] of track.props.entries()) {
      check(prop, { type: choice('buoy', 'ramp', 'arch', 'rock', 'boost', 'barrier', 'activator'),
        ...(['barrier', 'activator'].includes(prop?.type) ? { shortcut: reference } : {}),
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
    ...optional(boat, { skins: array, transform: { character: string, stages: array } }),
    stats: { topSpeed: unit, accel: unit, handling: unit, boost: unit, weight: unit }
  }, 'boat', errors)
  if (Array.isArray(boat?.skins)) {
    const ids = new Set()
    for (const [i, skin] of boat.skins.entries()) {
      const path = 'boat.skins[' + i + ']'
      check(skin, {
        id: v => typeof v === 'string' && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(v)
          ? null : 'expected kebab-case id',
        name: string, cost: number(1, Infinity, true),
        colors: { hull: color, accent: color },
        pattern: choice('stripes', 'wave', 'checker', 'flames')
      }, path, errors)
      if (ids.has(skin?.id)) errors.push(path + '.id: duplicate skin id')
      ids.add(skin?.id)
    }
  }
  const stages = boat?.transform?.stages
  if (Array.isArray(stages)) {
    if (!stages.length) errors.push('boat.transform.stages: expected at least one stage')
    const parts = new Set()
    for (const [i, stage] of stages.entries()) {
      const path = 'boat.transform.stages[' + i + ']'
      check(stage, {
        part: choice('foils', 'intakes', 'jets', 'tabs', 'nozzle', 'vents',
          'wings', 'stacks', 'rails', 'fins', 'paddles'),
        duration: number(.1, 3)
      }, path, errors)
      if (parts.has(stage?.part)) errors.push(path + '.part: duplicate deployment')
      parts.add(stage?.part)
    }
  }
  return result(errors)
}

export function validateDifficulties(table) {
  const errors = []
  const preset = { reaction: positive, lineAccuracy: positive, pickupAggression: positive, rubberBand: positive }
  check(table, { easy: preset, normal: preset, hard: preset }, 'difficulties', errors)
  return result(errors)
}

const bonus = number(0, Infinity, true)
const ringRules = {
  mode: choice('ring-master'),
  scoring: { pointsPerRing: number(1, Infinity, true), centerBonus: bonus,
    streakBonus: bonus, raisedRingBonus: bonus, tieBreak: choice('finish-time') }
}

export function validateRules(rules) {
  const errors = []
  const trial = rules?.mode === 'time-trial'
  check(rules, {
    ...identity, laps, rubberBand: unit, aiCount: number(0, Infinity, true),
    ...(trial ? { mode: choice('time-trial') } : rules && (Object.hasOwn(rules, 'mode') || Object.hasOwn(rules, 'scoring')) ? ringRules : {}),
    ...optional(rules, { difficulty: choice('easy', 'normal', 'hard') }),
    collisions: v => typeof v === 'boolean' ? null : 'expected boolean',
    boost: { startAmount: trial ? choice(0) : number(0), drainPerSec: number(0), speedMult: number(1),
      pickupAmount: unit, pickupSpacing: positive, pickupRespawnSec: positive },
    ...(trial ? { laps: choice(1), aiCount: choice(0), rubberBand: choice(0), collisions: choice(false) } : {})
  }, 'rules', errors)
  return result(errors)
}

const ghostId = v => string(v) || (v.length > 128 ? 'expected at most 128 characters' : null)

export function validateGhost(ghost) {
  const errors = []
  check(ghost, {
    version: choice(1), trackId: ghostId, boatId: ghostId,
    timeSec: v => positive(v) || number(0, 600)(v), samples: array
  }, 'ghost', errors)
  if (errors.length) return result(errors)
  const { samples, timeSec } = ghost
  if (samples.length < 2 || samples.length > 6001)
    return result(['ghost.samples: expected 2 to 6001 samples'])
  for (const [i, frame] of samples.entries()) {
    const path = 'ghost.samples[' + i + ']'
    if (!Array.isArray(frame) || frame.length !== 8 ||
        !Array.from(frame).every(Number.isFinite) || ![0, 1].includes(frame[7]))
      return result([path + ': expected [seconds,x,y,z,yaw,pitch,roll,rocket(0/1)]'])
    if (i === 0 ? frame[0] !== 0 : frame[0] <= samples[i - 1][0])
      return result([path + '[0]: times must increase strictly from zero'])
  }
  if (samples.at(-1)[0] !== timeSec) errors.push('ghost.samples: last time must equal timeSec')
  return result(errors)
}

export function validateWeatherPhase(value) {
  const errors = []
  check(value, {
    waveAmpMult: number(1, 1.5), windStrength: unit, gustiness: unit,
    rainIntensity: unit, fogDensity: unit, lightningHz: number(0, .2)
  }, 'phase', errors)
  return result(errors)
}

export function validateWeatherProfile(value) {
  const errors = []
  check(value, {
    peak: choice('chop', 'squall', 'storm'),
    calmSec: number(12, 30), peakSec: number(8, 16)
  }, 'profile', errors)
  return result(errors)
}

export function validateHazardProfile(value) {
  const errors = []
  check(value, { whirlpools: array, waveMachines: array }, 'profile', errors)
  const placement = { t: number(.1, .9), offset: number(-1, 1) }
  const shapes = {
    whirlpools: {
      ...placement, radius: number(6, 14), strength: number(.1, .75),
      telegraphM: number(100, 200), escapeSec: number(.5, 1.5)
    },
    waveMachines: {
      ...placement, periodSec: number(5, 12), amplitude: number(.5, 3),
      telegraphSec: number(1.5, 3), escapeSec: number(2, 6)
    }
  }
  for (const [key, shape] of Object.entries(shapes)) {
    const entries = value?.[key]
    if (!Array.isArray(entries)) continue
    for (const [i, entry] of entries.entries()) {
      const path = 'profile.' + key + '[' + i + ']'
      const before = errors.length
      check(entry, shape, path, errors)
      if (key === 'waveMachines' && errors.length === before) {
        const pulse = entry.periodSec - entry.telegraphSec - entry.escapeSec
        if (pulse < .5 || pulse > 2) errors.push(path + ': expected pulse duration of 0.5–2 seconds')
      }
    }
  }
  return result(errors)
}

// Full authored card. Home and ID collisions are checked across entries by rivalsFrom.
export function validateRival(rival) {
  const errors = []
  const trim = choice('edge', 'tusks', 'lance', 'crest', 'blades', 'pods', 'arch', 'armour', 'jaws')
  check(rival, {
    ...identity, title: string, bio: string, trackId: string,
    lines: { intro: string, win: string, lose: string },
    look: {
      paint: choice('scales', 'claws', 'circuit', 'storm', 'hazard'),
      emblem: choice('fang', 'hex', 'bolt', 'storm', 'gear', 'eye'),
      trim: value => {
        if (!Array.isArray(value) || !value.length || new Set(value).size !== value.length)
          return 'expected nonempty list of distinct trim parts'
        for (const part of value) if (trim(part)) return trim(part)
      }
    },
    driver: {
      pace: number(0.85, 1.05), corner: number(-0.1, 0.1), finale: number(0, 0.05),
      line: unit, boost: unit, start: unit, dare: unit, block: unit, storm: unit, nerve: unit
    },
    boat: boat => validateBoat(boat).errors.join(', ')
  }, 'rival', errors)
  return result(errors)
}

// Reuse the shared track fields without adding lap settings to the course.
export function validateSprint(course) {
  const { type, checkpoints, legs, finale, ...fields } = course ?? {}
  const errors = []
  check(type, choice('sprint'), 'sprint.type', errors)
  if (Object.hasOwn(fields, 'lapsDefault')) errors.push('sprint.lapsDefault: sprints have no laps')
  for (const error of validateTrack({ ...fields, lapsDefault: 1 }).errors)
    errors.push(error.replace(/^track\./, 'sprint.').replace(' (loop closes automatically)', ''))

  if (finale !== undefined) check(finale, choice('dam', 'icefall', 'fuji', 'greatwall', 'paris', 'rio', 'volcano',
    'trocadero', 'sanmarco', 'niagara', 'skywalk', 'kirkjufell', 'kilauea', 'sydney', 'sevensisters'), 'sprint.finale', errors)
  if (legs !== undefined) {
    if (!Array.isArray(legs) || legs.at(-1)?.to !== 1)
      errors.push('sprint.legs: expected scenery through the finish')
    if (Array.isArray(legs)) {
      let previous = 0
      for (const [i, leg] of legs.entries()) {
        const path = 'sprint.legs[' + i + ']'
        check(leg, {
          to: unit, plants: choice(true, false),
          set: choice('basalt', 'caldera', 'delta', 'beacons', 'station', 'needles',
            'mesas', 'fjord', 'glacier', 'harbour', 'sakura', 'karst', 'rampart',
            'quais', 'butte', 'canals', 'lagoon', 'maples', 'locks', 'gorge', 'temples',
            'blacksand', 'skogar', 'waikiki', 'napali', 'lavafield', 'heads', 'bondi', 'harbourside', 'bryggen', 'geiranger', 'rorbuer'),
          land: { low: color, mid: color, high: color, rock: color }
        }, path, errors)
        if (!Number.isFinite(leg?.to) || leg.to <= previous) errors.push(path + '.to: expected increasing progress')
        else previous = leg.to
      }
    }
  }
  if (!Array.isArray(checkpoints) || !checkpoints.length) {
    errors.push('sprint.checkpoints: expected a nonempty array')
  } else {
    let previous = 0
    for (const [i, t] of checkpoints.entries()) {
      if (!Number.isFinite(t) || t <= previous || t >= 1)
        errors.push('sprint.checkpoints[' + i + ']: expected increasing progress between start and finish')
      else previous = t
    }
  }
  if (Array.isArray(fields.props) && !fields.props.some(p => p?.type === 'boost' && p.t > 0 && p.t < 1))
    errors.push('sprint.props: expected a boost pickup along the course')
  return result(errors)
}

const soundProfile = { ambience: string, music: string }
const soundBus = { gain: unit, guidance: string }
const keyed = (ids, shape) => Object.fromEntries(ids.map(id => [id, shape]))
const variants = lines => {
  if (!Array.isArray(lines) || !lines.length || Array.from(lines).some(string))
    return 'expected one or more nonblank lines'
}

export function validateSound(sound, courses, rivals) {
  const errors = []
  check(sound, {
    TRACK_SOUND: keyed(courses.map(course => course.id), soundProfile),
    DEFAULT_SOUND: soundProfile,
    ANNOUNCER_VOICE: string,
    ANNOUNCER_LINES: {
      countdown: lines => variants(lines) || (lines.length !== 4 ? 'expected four cues' : null),
      boost: variants, bigAir: variants, rivalBeaten: variants,
      finalLap: variants, finalStretch: variants, win: variants
    },
    RIVAL_VOICES: keyed(rivals.map(rival => rival.id), string),
    SOUND_MIX: keyed(['ambience', 'music', 'engine', 'sfx', 'announcer', 'rival'], soundBus)
  }, 'sound', errors)
  return result(errors)
}
