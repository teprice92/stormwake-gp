const arch = t => ({ type: 'arch', t, offset: 0, scale: 1 })
const boost = (t, offset) => ({ type: 'boost', t, offset, scale: 1 })
const red = (t, offset) => ({ ...boost(t, offset), tier: 'red' })
const ramp = (t, offset, scale = 1) => ({ type: 'ramp', t, offset, scale })
const rock = (t, offset, scale) => ({ type: 'rock', t, offset, scale })
const gate = t => [-.88, .88].map(offset => ({ type: 'buoy', t, offset, scale: 1 }))

const profile = pairs => pairs.map(([t, height]) => ({ t, height }))
const edge = (t, offset) => ({ t, offset })
const ring = edge
const air = (t, offset) => ({ t, offset, height: 4 })
const hidden = (t, shortcut) => ({ t, shortcut, offset: 0 })
const entrance = (shortcut, t, side) => [
  { type: 'activator', shortcut, t: t - .035, offset: side * .52, scale: 1 },
  { type: 'barrier', shortcut, t, offset: side * .84, scale: 1 }
]

const police = (name, firstSec, intervalSec, speed) =>
  ({ type: 'police', name, firstSec, intervalSec, speed, behavior: 'pursue' })
const tour = (name, firstSec, intervalSec, speed) =>
  ({ type: 'tour', name, firstSec, intervalSec, speed, behavior: 'cross' })
const creature = (name, firstSec, intervalSec, speed) =>
  ({ type: 'creature', name, firstSec, intervalSec, speed, behavior: 'breach' })

export const DEFAULT_CHAOS = [
  tour('Harbor Hopper', 12, 36, .45),
  police('Wake Patrol', 24, 36, 1.15),
  creature('Deep Blue', 36, 72, .9)
]

export const chaosForTrack = track => track.chaos ?? DEFAULT_CHAOS

export const TRACKS = [
  {
    id: 'mango-bay', name: 'Mango Bay',
    chaos: [tour('Reef Rover', 14, 32, .4), creature('Mango Ray', 30, 64, .85)],
    description: 'Sweep around a tropical lagoon at sunset and jump the reef on the way home.',
    theme: { sky: '#ff916e', water: '#087e86', fog: '#ffc495', sun: '#fff2aa', waveAmp: .62, waveSpeed: 1 },
    width: 52, lapsDefault: 3,
    spline: [[0,-175],[140,-186],[264,-134],[296,-30],[232,52],[130,45],
      [80,135],[-25,212],[-171,195],[-276,102],[-290,-12],[-215,-125],[-115,-148]],
    elevation: profile([[0,0],[.05,0],[.46,42],[.48,42],[.515,-10],[.64,-6],[.94,0],[1,0]]),
    shortcuts: [{ id: 'reef', start: .20, end: .32, offset: 1.55 }],
    rings: [ring(.035,0), ring(.06,.24), air(.087,.24), ring(.13,.38), ring(.165,.52),
      hidden(.26,'reef'), ring(.35,.3), ring(.41,-.18), ring(.47,-.68), ring(.54,-.45),
      ring(.59,-.32), air(.622,-.32), ring(.69,0), ring(.75,.65), ring(.82,.32),
      ring(.87,0), air(.902,0), ring(.96,-.18)],
    collectables: [edge(.04,-.74), air(.09,.24), edge(.14,.78), hidden(.26, 'reef'), edge(.37,-.82),
      edge(.45,.72), edge(.56,-.8), air(.625,-.32), edge(.69,.76), edge(.84,-.78)],
    props: [arch(0), ...entrance('reef', .20, 1), boost(.055, .24), ramp(.075, .24), ...gate(.16), rock(.23,-.93,1.4),
      ...gate(.32), red(.36,-.78), rock(.4,.92,1), arch(.51), ramp(.61,-.32), ...gate(.71),
      rock(.77,-.95,1.7), ramp(.89,0,1.25), ...gate(.96)]
  },
  {
    id: 'blue-rift', name: 'Blue Rift',
    chaos: [creature('Rift Eel', 12, 30, 1.05), police('Ice Watch', 27, 60, 1.12)],
    description: 'Thread the doglegs of an Arctic fjord before taking on the exposed western swells.',
    theme: { sky: '#9bc6ec', water: '#154966', fog: '#d5edff', sun: '#f4ffff', waveAmp: 1.15, waveSpeed: 1.32 },
    width: 39, lapsDefault: 3,
    spline: [[0,-320],[105,-368],[192,-299],[173,-190],[75,-95],[96,12],
      [206,103],[230,239],[147,344],[32,323],[-38,220],[-145,188],
      [-201,98],[-155,-6],[-198,-123],[-152,-245]],
    elevation: profile([[0,0],[.04,0],[.54,49],[.57,49],[.60,-14],[.69,-11],[.98,0],[1,0]]),
    shortcuts: [{ id: 'ice', start: .22, end: .34, offset: -1.6 }],
    rings: [ring(.03,.12), ring(.08,.62), ring(.135,.1), ring(.185,-.52), hidden(.28,'ice'),
      ring(.365,-.5), ring(.42,.08), ring(.475,.66), ring(.53,.35), ring(.57,0),
      ring(.62,-.38), ring(.665,0), ring(.7,.35), air(.732,.35), ring(.79,.58),
      ring(.855,.23), ring(.92,0), air(.952,0)],
    collectables: [edge(.06,.72), edge(.16,-.75), air(.212,-.24), hidden(.28, 'ice'), edge(.39,-.8),
      edge(.47,.78), edge(.64,-.72), air(.732,.35), edge(.78,.8), edge(.91,-.76)],
    props: [arch(0), ...entrance('ice', .22, -1), ...gate(.09), rock(.14,.95,1.8), ramp(.2,-.24), ...gate(.26),
      rock(.31,-.94,1.5), ...gate(.38), red(.43,.76), arch(.49), rock(.55,.93,2),
      ...gate(.65), ramp(.72,.35,1.2), rock(.81,-.92,1.7), ...gate(.88), ramp(.94,0)]
  },
  {
    id: 'ion-quay', name: 'Ion Quay',
    chaos: [police('Grid Patrol', 10, 24, 1.25), tour('Neon Loop', 22, 48, .55)],
    description: 'Race the neon docks at night. Brake for the recessed ferry slip on the back straight.',
    theme: { sky: '#100e35', water: '#142253', fog: '#573581', sun: '#ff56ce', waveAmp: .35, waveSpeed: .85 },
    width: 44, lapsDefault: 4,
    spline: [[0,-195],[155,-195],[310,-182],[357,-98],[352,48],[295,157],
      [168,160],[98,65],[-8,68],[-83,183],[-235,194],[-326,129],
      [-332,4],[-228,-49],[-170,-174]],
    elevation: profile([[0,0],[.03,0],[.285,30],[.33,30],[.36,-15],[.51,-12],[.95,0],[1,0]]),
    shortcuts: [{ id: 'slip', start: .405, end: .505, offset: -1.5 }],
    rings: [ring(.035,.35), air(.077,.35), ring(.135,.62), ring(.19,0), ring(.24,-.58),
      ring(.275,0), air(.302,0), ring(.345,-.24), ring(.37,-.52), hidden(.455,'slip'),
      ring(.525,-.3), ring(.58,.12), ring(.62,.3), air(.652,.3), ring(.72,-.25),
      ring(.77,-.68), ring(.86,.45), ring(.945,0)],
    collectables: [air(.077,-.35), edge(.12,.78), edge(.20,-.8), edge(.27,.74), hidden(.455, 'slip'),
      edge(.54,-.78), air(.652,.3), edge(.70,.8), edge(.79,-.74), edge(.94,.79)],
    props: [arch(0), ...entrance('slip', .405, -1), ramp(.065,-.35), ramp(.065,.35), ...gate(.15), arch(.24),
      ramp(.29,0), ...gate(.38), ...gate(.46), arch(.5), ...gate(.57),
      ramp(.64,.3,1.15), arch(.73), red(.77,-.8), ...gate(.81), ...gate(.92)]
  },
  {
    id: 'squall-line', name: 'Squall Line',
    chaos: [creature('Thunderback', 16, 34, 1.1), creature('Whitecap', 33, 68, .8)],
    description: 'Ride the open ocean swells through a storm and pick a launch lane on the long return.',
    theme: { sky: '#253450', water: '#083949', fog: '#758995', sun: '#c6efff', waveAmp: 2.2, waveSpeed: 1.45 },
    width: 55, lapsDefault: 2,
    spline: [[0,-310],[210,-310],[390,-240],[465,-70],[406,112],[250,240],
      [40,366],[-155,393],[-295,285],[-315,110],[-415,-48],[-390,-213],[-210,-304]],
    elevation: profile([[0,0],[.05,0],[.355,54],[.385,54],[.41,-16],[.57,-12],[.71,8],[.76,-5],[.96,0],[1,0]]),
    shortcuts: [{ id: 'eye', start: .49, end: .61, offset: 1.65 }],
    rings: [ring(.04,0), ring(.095,-.62), ring(.15,-.22), ring(.2,0), air(.25,0),
      ring(.315,.58), ring(.37,.17), ring(.41,0), ring(.455,.52), hidden(.55,'eye'),
      ring(.64,.36), ring(.69,-.12), ring(.745,-.66), ring(.79,-.31), ring(.835,.15),
      ring(.88,.6), ring(.925,.28), ring(.97,0)],
    collectables: [edge(.05,-.77), edge(.14,.8), air(.25,0), edge(.30,-.8), edge(.36,.75),
      hidden(.55, 'eye'), air(.57,-.42), edge(.68,-.78), edge(.80,.8), edge(.91,-.76)],
    props: [arch(0), ...entrance('eye', .49, 1), ...gate(.08), ...gate(.17), ramp(.24,0,1.35), ...gate(.32),
      ...gate(.41), arch(.5), boost(.54, -.42), ramp(.56,-.42), ramp(.56,.42), ...gate(.65),
      ...gate(.74), ...gate(.84), ...gate(.94)]
  },
  {
    id: 'copper-cut', name: 'Copper Cut',
    chaos: [tour('Ore Express', 13, 30, .5), police('Cut Ranger', 28, 30, 1.18)],
    description: 'Thread the sandstone bends of a desert river and sprint back down the spillway.',
    theme: { sky: '#ffbd73', water: '#297967', fog: '#d88b56', sun: '#fff7cd', waveAmp: .24, waveSpeed: 1.12 },
    width: 36, lapsDefault: 3,
    spline: [[0,-128],[135,-126],[246,-57],[352,-78],[456,-163],[553,-138],
      [591,-49],[540,46],[422,61],[314,139],[213,125],[98,42],
      [-20,52],[-145,154],[-266,134],[-315,40],[-258,-70],[-143,-125]],
    elevation: profile([[0,0],[.04,0],[.48,24],[.76,47],[.80,47],[.835,-12],[.97,0],[1,0]]),
    shortcuts: [{ id: 'flume', start: .24, end: .36, offset: 1.65 }],
    rings: [ring(.035,0), ring(.085,-.32), ring(.135,-.66), ring(.205,.52), hidden(.3,'flume'),
      ring(.37,0), ring(.405,-.64), ring(.465,.21), ring(.515,.62), ring(.575,-.42),
      ring(.64,.48), ring(.7,.08), ring(.76,-.64), ring(.815,-.25), ring(.86,.15),
      ring(.91,.22), air(.942,.22), ring(.98,0)],
    collectables: [edge(.045,.72), edge(.14,-.75), edge(.20,.8), hidden(.30, 'flume'), edge(.42,.76),
      edge(.52,-.8), edge(.62,.74), edge(.74,-.78), edge(.88,.78), air(.941,.22)],
    props: [arch(0), ...entrance('flume', .24, 1), ...gate(.07), rock(.12,.96,1.7), rock(.19,-.96,2), ...gate(.26),
      rock(.31,.98,2.2), arch(.38), red(.405, -.72), rock(.44,-.94,1.6), ...gate(.51),
      rock(.58,.96,1.9), rock(.65,-.97,2), ...gate(.72), rock(.79,.97,2.1),
      ...gate(.86), ramp(.93,.22)]
  },
  {
    id: 'tokyo-daybreak', name: 'Tokyo Daybreak',
    chaos: [police('Bay Watch', 12, 27, 1.2), tour('Sunrise Line', 21, 27, .6), creature('Dawn Serpent', 30, 54, 1)],
    description: 'Chase the first train across Tokyo Bay through peach mist and a row of bridge arches.',
    theme: { sky: '#f5a4a6', water: '#34557e', fog: '#e5b9ce', sun: '#ffe8a3', waveAmp: .48, waveSpeed: .72 },
    width: 46, lapsDefault: 3,
    spline: [[0,-272],[180,-272],[295,-242],[332,-132],[327,60],[265,119],
      [147,118],[92,187],[43,288],[-96,305],[-203,248],[-204,130],
      [-110,22],[-167,-69],[-300,-106],[-318,-213],[-202,-272]],
    elevation: profile([[0,0],[.08,0],[.24,35],[.26,35],[.29,-15],[.41,-10],[.70,13],[.75,-6],[.94,0],[1,0]]),
    shortcuts: [{ id: 'rail', start: .54, end: .66, offset: 1.5 }],
    rings: [ring(.04,0), ring(.08,.42), ring(.125,.67), ring(.18,-.32), air(.212,-.32),
      ring(.275,-.62), ring(.335,0), ring(.39,.58), ring(.445,.28), air(.502,.28),
      ring(.525,.52), hidden(.6,'rail'), ring(.69,.32), ring(.74,-.18), ring(.79,-.63),
      ring(.86,-.28), ring(.93,0), air(.962,0)],
    collectables: [edge(.11,-.76), edge(.17,.8), air(.211,-.32), edge(.32,-.75), edge(.40,.79),
      air(.501,.28), hidden(.60, 'rail'), edge(.69,-.8), edge(.78,.75), edge(.91,-.76)],
    props: [arch(0), ...entrance('rail', .54, 1), arch(.04), arch(.08), ...gate(.15), ramp(.2,-.32), ...gate(.29),
      arch(.37), ...gate(.44), ramp(.49,.28), ...gate(.57), ...gate(.66),
      arch(.73), ...gate(.81), ...gate(.89), ramp(.95,0)]
  }
]

// Dynamic weather
// Multipliers apply to the original theme, never to the previous frame.
// Separate from the circuit pool used for seeded themes, rivals and lap modes.
function sprint(course) {
  return {
    type: 'sprint', ...course,
    props: [arch(0), ...course.props, ...course.checkpoints.flatMap(gate), arch(1)]
      .sort((a, b) => a.t - b.t)
  }
}

export const SPRINTS = [
  sprint({
    id: 'ember-falls', name: 'Ember Falls',
    description: 'Climb through sunlit basalt teeth, cut behind the ridge and dive off a twin-arch spillway into the green delta.',
    theme: { sky: '#ff784c', water: '#09655c', fog: '#ffae76', sun: '#fff3ba', waveAmp: .42, waveSpeed: 1.1 },
    width: 50,
    spline: [[0,0],[180,0],[360,50],[520,170],[720,180],[900,60],[1090,0],
      [1280,80],[1420,240],[1600,320],[1820,320],[2030,240],[2210,100],[2390,70],[2580,70]],
    checkpoints: [.09,.19,.37,.48,.62,.74,.86,.95],
    elevation: profile([[0,0],[.1,0],[.45,62],[.51,62],[.55,0],[1,0]]),
    shortcuts: [{ id: 'cinder', start: .24, end: .34, offset: 2.6 }],
    chaos: [creature('Caldera Ray', 33, 90, .85)],
    props: [
      boost(.035,0), rock(.115,-.94,1), rock(.14,.96,1.4), rock(.165,-.97,1.8),
      ...entrance('cinder',.24,1), rock(.28,-.95,1.9), boost(.39,-.22),
      arch(.46), arch(.505), rock(.525,-.98,2), rock(.525,.98,2),
      red(.59,.48), ramp(.65,.28), boost(.79,-.38), ramp(.89,0,1.2)
    ],
    collectables: [edge(.065,-.7), edge(.15,.52), hidden(.29,'cinder'), edge(.41,-.68),
      edge(.49,.6), edge(.59,.48), air(.662,.28), edge(.765,-.65), air(.902,0), edge(.97,.58)]
  }),
  sprint({
    id: 'polar-relay', name: 'Polar Relay',
    description: 'Leave the beacon line at dusk, jump the pulse at the relay station and thread the ice needles past a spinning sinkhole.',
    theme: { sky: '#413984', water: '#123e68', fog: '#90bfde', sun: '#8effe3', waveAmp: .85, waveSpeed: 1.25 },
    width: 46,
    spline: [[0,0],[0,-190],[-90,-370],[-240,-490],[-300,-690],[-230,-870],
      [-90,-1010],[-60,-1210],[-140,-1390],[-300,-1550],[-340,-1750],
      [-240,-1930],[-50,-2040],[60,-2210],[60,-2410],[0,-2600],[0,-2800]],
    checkpoints: [.08,.17,.28,.39,.53,.64,.78,.88,.96],
    chaos: [tour('Last Ice Ferry', 19, 100, .52)],
    props: [
      boost(.03,0), ...gate(.055), ...gate(.11), ramp(.135,-.24),
      rock(.21,.96,1.5), red(.24,-.6), arch(.32), arch(.35), arch(.375),
      boost(.405,.18), ramp(.442,.18,1.2), arch(.5),
      rock(.56,-.96,1.8), rock(.59,.97,1.6), boost(.62,-.32),
      rock(.67,.96,2), rock(.755,-.96,1.4), red(.81,.54), ramp(.905,-.18)
    ],
    collectables: [edge(.06,.66), air(.147,-.24), edge(.24,-.6), edge(.33,.7),
      air(.454,.18), edge(.51,-.58), edge(.61,-.64), edge(.71,-.48), edge(.84,.7), air(.917,-.18)]
  })
]

export const SPRINT_WEATHER_PROFILES = {
  'ember-falls': { peak: 'chop', calmSec: 24, peakSec: 14 },
  'polar-relay': { peak: 'squall', calmSec: 14, peakSec: 12 }
}

export const WEATHER_PHASES = {
  calm:     { waveAmpMult: 1,    windStrength: 0,   gustiness: 0,   rainIntensity: 0,   fogDensity: 0,   lightningHz: 0 },
  chop:     { waveAmpMult: 1.12, windStrength: .3,  gustiness: .2,  rainIntensity: .1,  fogDensity: .1,  lightningHz: 0 },
  squall:   { waveAmpMult: 1.28, windStrength: .6,  gustiness: .55, rainIntensity: .6,  fogDensity: .35, lightningHz: .05 },
  storm:    { waveAmpMult: 1.36, windStrength: .85, gustiness: .8,  rainIntensity: .95, fogDensity: .55, lightningHz: .12 },
  clearing: { waveAmpMult: 1.06, windStrength: .15, gustiness: .1,  rainIntensity: .05, fogDensity: .1,  lightningHz: 0 }
}

export const WEATHER_PROFILES = {
  'mango-bay':      { peak: 'squall', calmSec: 20, peakSec: 10 },
  'blue-rift':      { peak: 'storm',  calmSec: 16, peakSec: 10 },
  'ion-quay':       { peak: 'squall', calmSec: 16, peakSec: 14 },
  'squall-line':    { peak: 'storm',  calmSec: 12, peakSec: 16 },
  'copper-cut':     { peak: 'chop',   calmSec: 24, peakSec: 12 },
  'tokyo-daybreak': { peak: 'chop',   calmSec: 18, peakSec: 16 }
}
export const DEFAULT_WEATHER = { peak: 'chop', calmSec: 20, peakSec: 12 }
export const WEATHER_WARNING_SEC = 5
export const WEATHER_BLEND_SEC = 3

export function weatherForTrack(track) {
  if (Object.hasOwn(SPRINT_WEATHER_PROFILES, track.id)) return SPRINT_WEATHER_PROFILES[track.id]
  return Object.hasOwn(WEATHER_PROFILES, track.id) ? WEATHER_PROFILES[track.id] : DEFAULT_WEATHER
}

const levels = ['calm', 'chop', 'squall', 'storm']
const fields = Object.keys(WEATHER_PHASES.calm)

export function weatherAt(track, elapsedSec, mode) {
  if (mode === 'time-trial') {
    return { phase: 'calm', nextPhase: null, remainingSec: null, warning: false, ...WEATHER_PHASES.calm }
  }
  const { peak, calmSec, peakSec } = weatherForTrack(track)
  const top = levels.indexOf(peak)
  const cycleSec = calmSec + (top - 1) * 10 + peakSec + 12
  let t = Math.max(0, elapsedSec) % cycleSec
  for (let i = 0; i <= top + 1; i++) {
    const phase = i <= top ? levels[i] : 'clearing'
    const nextPhase = i < top ? levels[i + 1] : i === top ? 'clearing' : 'calm'
    const duration = i === 0 ? calmSec : i < top ? 10 : i === top ? peakSec : 12
    if (t >= duration) {
      t -= duration
      continue
    }
    const remainingSec = duration - t
    const warning = remainingSec <= WEATHER_WARNING_SEC
    const sample = { phase, nextPhase, remainingSec, warning, ...WEATHER_PHASES[phase] }
    if (remainingSec < WEATHER_BLEND_SEC) {
      const mix = 1 - remainingSec / WEATHER_BLEND_SEC
      for (const key of fields) sample[key] += (WEATHER_PHASES[nextPhase][key] - sample[key]) * mix
    }
    return sample
  }
}

// Local water hazards use main-lap coordinates, independent of weather.
const clearWater = { whirlpools: [], waveMachines: [] }

export const HAZARD_PROFILES = {
  'polar-relay': {
    waveMachines: [{ t: .46, offset: 0, periodSec: 8, amplitude: 2, telegraphSec: 2, escapeSec: 5 }],
    whirlpools: [{ t: .71, offset: .48, radius: 10, strength: .5, telegraphM: 160, escapeSec: 1 }]
  },
  'mango-bay': clearWater,
  'blue-rift': {
    whirlpools: [
      { t: .885, offset: -.62, radius: 9, strength: .45, telegraphM: 110, escapeSec: 1 }
    ],
    waveMachines: []
  },
  'ion-quay': {
    whirlpools: [],
    waveMachines: [
      { t: .9, offset: .55, periodSec: 7, amplitude: 2, telegraphSec: 2, escapeSec: 3 }
    ]
  },
  'squall-line': {
    whirlpools: [
      { t: .175, offset: .6, radius: 13, strength: .65, telegraphM: 130, escapeSec: 1.25 }
    ],
    waveMachines: [
      { t: .855, offset: -.55, periodSec: 6, amplitude: 2.5, telegraphSec: 2, escapeSec: 2.5 }
    ]
  },
  'copper-cut': clearWater,
  'tokyo-daybreak': {
    whirlpools: [],
    waveMachines: [
      { t: .825, offset: -.6, periodSec: 8, amplitude: 1.5, telegraphSec: 2.5, escapeSec: 4 }
    ]
  }
}

export function hazardsForTrack(track, mode) {
  if (mode === 'time-trial' || !Object.hasOwn(HAZARD_PROFILES, track?.id)) return clearWater
  return HAZARD_PROFILES[track.id]
}
