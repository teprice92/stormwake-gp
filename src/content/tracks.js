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

// On a long course 3.5% is too far ahead: the gate would shut again. `lead` is the distance as t.
const byway = (shortcut, t, side, lead) => [
  { type: 'activator', shortcut, t: t - lead, offset: side * .52, scale: 1 },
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

function leg(to, set, plants, low, mid, high, rock) {
  return { to, set, plants, land: { low, mid, high, rock } }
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
    shortcuts: [{ id: 'cinder', start: .24, end: .34, offset: -1.8 }],
    chaos: [creature('Caldera Ray', 33, 90, .85)],
    props: [
      boost(.035,0), rock(.115,-.94,1), rock(.14,.96,1.4), rock(.165,-.97,1.8),
      ...entrance('cinder',.24,-1), rock(.28,.95,1.9), boost(.39,-.22),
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
    shortcuts: [{ id: 'vault', start: .195, end: .295, offset: 1.65 }],
    props: [
      ...byway('vault', .195, 1, .035),
      boost(.03,0), ...gate(.055), ...gate(.11), ramp(.135,-.24),
      rock(.155,.96,1.5), red(.24,-.6), arch(.32), arch(.35), arch(.375),
      boost(.405,.18), ramp(.442,.18,1.2), arch(.5),
      rock(.56,-.96,1.8), rock(.59,.97,1.6), boost(.62,-.32),
      rock(.67,.96,2), rock(.755,-.96,1.4), red(.81,.54), ramp(.905,-.18)
    ],
    collectables: [edge(.06,.66), air(.147,-.24), edge(.24,-.6), edge(.33,.7),
      air(.454,.18), edge(.51,-.58), edge(.61,-.64), edge(.71,-.48), edge(.84,.7), air(.917,-.18), hidden(.249,'vault')]
  }),
  sprint({
    id: 'pearl-lagoon', name: 'Pearl Lagoon', finale: 'rio',
    description: 'Follow the channel lights through shallow sandbars, weave between black cliffs and jump into the palm delta.',
    theme: { sky: '#56cfe5', water: '#058b91', fog: '#ffe5b8', sun: '#fffcd9', waveAmp: .32, waveSpeed: .92 },
    width: 54,
    spline: [[0,0],[260,0],[510,80],[690,260],[910,355],[1150,280],[1360,90],
      [1610,30],[1850,125],[1990,350],[2010,640],[2150,860],[2400,930],
      [2680,870],[2900,700],[3160,650],[3430,760],[3650,940],[3930,990],[4220,990]],
    checkpoints: [.06,.14,.21,.29,.37,.45,.52,.6,.68,.75,.83,.91,.97],
    legs: [
      leg(.24,'beacons',true,'#ffe4ac','#81b354','#428e54','#a37d60'),
      leg(.48,'basalt',false,'#987363','#695559','#4e4047','#373346'),
      leg(.72,'station',true,'#f7c780','#85ac66','#47826a','#906452'),
      leg(1,'delta',true,'#fff1b2','#69c455','#227152','#917a62')
    ],
    chaos: [tour('Pearl Diver', 28, 80, .52)],
    shortcuts: [{ id: 'grotto', start: .503, end: .572, offset: -1.7 }],
    props: [
      ...byway('grotto', .503, -1, .022),
      boost(.025,0), ...gate(.095), ramp(.117,.24), boost(.18,-.24),
      rock(.255,-.95,1.8), rock(.272,.95,1.6), red(.32,.46), rock(.39,-.96,2),
      boost(.425,-.2), arch(.47), arch(.49), boost(.575,0), ...gate(.64), ramp(.705,-.2),
      boost(.77,-.2), rock(.81,.96,1.3), boost(.89,.22), ramp(.94,.22)
    ],
    collectables: [edge(.045,.6), air(.124,.24), edge(.2,-.52), edge(.32,.46), edge(.43,.6),
      edge(.54,-.6), edge(.65,.44), air(.712,-.2), edge(.85,-.65), air(.947,.22), hidden(.538,'grotto')]
  }),
  sprint({
    id: 'neon-strait', name: 'Neon Strait', finale: 'paris',
    description: 'Run the midnight shipping lane past the radio towers, clear the wave generator and chase the lights up the Seine to the Eiffel Tower.',
    theme: { sky: '#181039', water: '#183366', fog: '#493875', sun: '#ff96ca', waveAmp: .54, waveSpeed: 1.2 },
    width: 48,
    spline: [[0,0],[0,300],[90,560],[320,730],[600,810],[810,990],[860,1280],
      [740,1550],[500,1710],[240,1800],[60,2000],[30,2300],[110,2580],
      [310,2760],[610,2820],[920,2790],[1190,2860],[1380,3100],[1440,3390],
      [1360,3670],[1170,3870],[1100,4150],[1100,4450]],
    checkpoints: [.05,.11,.17,.24,.3,.36,.43,.49,.56,.62,.68,.74,.8,.86,.92,.97],
    legs: [
      leg(.2,'station',false,'#624878','#473963','#282540','#201937'),
      leg(.42,'beacons',false,'#207882','#284566','#38325d','#172243'),
      leg(.64,'basalt',false,'#58445d','#372951','#291c44','#191732'),
      leg(.84,'station',false,'#934571','#642b67','#412454','#291536'),
      leg(1,'beacons',false,'#4283ac','#355699','#292c63','#20234b')
    ],
    chaos: [police('Port Patrol', 46, 100, .9)],
    shortcuts: [{ id: 'drydock', start: .4, end: .445, offset: -1.7 }],
    props: [
      ...byway('drydock', .4, -1, .018),
      boost(.02,0), arch(.075), arch(.09), boost(.14,.2), ...gate(.21), red(.265,-.44),
      ramp(.335,0), boost(.395,0), rock(.45,.97,2), rock(.47,-.97,2),
      boost(.515,.28), ramp(.59,.28,1.2), arch(.65), boost(.705,-.24),
      arch(.77), arch(.78), arch(.79), red(.835,.42), ...gate(.89), boost(.945,0)
    ],
    collectables: [edge(.065,-.6), edge(.16,.52), edge(.265,-.44), air(.341,0), edge(.415,.63),
      edge(.53,-.62), air(.596,.28), edge(.72,-.55), edge(.835,.42), edge(.96,.55), hidden(.422,'drydock')]
  }),
  sprint({
    id: 'ember-traverse', name: 'Ember Traverse', finale: 'volcano',
    description: 'Climb out of the river flats, drop through the volcanic rim and ride a second cascade down to the sea.',
    theme: { sky: '#f17b51', water: '#12605e', fog: '#ffa46a', sun: '#fff0ae', waveAmp: .48, waveSpeed: 1.14 },
    width: 52,
    spline: [[0,0],[310,0],[590,-100],[820,-310],[1100,-400],[1390,-320],
      [1620,-110],[1730,180],[1950,400],[2260,460],[2550,340],[2720,80],
      [2750,-230],[2860,-520],[3120,-690],[3430,-690],[3700,-540],[3910,-310],
      [4190,-220],[4500,-270],[4750,-460],[5050,-510],[5330,-380],[5520,-130],
      [5790,10],[6110,10]],
    checkpoints: [.045,.1,.15,.2,.25,.31,.36,.41,.47,.52,.57,.62,.67,.72,.77,.83,.88,.93,.97],
    elevation: profile([[0,0],[.14,0],[.38,82],[.42,82],[.44,26],[.58,26],[.73,68],[.78,68],[.8,0],[1,0]]),
    legs: [
      leg(.16,'delta',true,'#cca561','#849648','#466139','#785446'),
      leg(.31,'basalt',false,'#664038','#583936','#975843','#392835'),
      leg(.43,'caldera',false,'#863724','#ac4629','#ef852d','#462020'),
      leg(.61,'beacons',true,'#967956','#76964a','#47653c','#51433a'),
      leg(.79,'basalt',false,'#775048','#63413d','#ab6144','#352933'),
      leg(1,'delta',true,'#fbd786','#79b93e','#368250','#735844')
    ],
    chaos: [creature('Ashwing', 37, 79, .86)],
    shortcuts: [{ id: 'vent', start: .497, end: .538, offset: 1.65 }],
    props: [
      ...byway('vent', .497, 1, .016),
      boost(.018,0), ramp(.065,.2), boost(.12,.2), rock(.18,-.96,2), rock(.21,.96,2),
      red(.235,-.46), arch(.29), boost(.34,.16), arch(.39), arch(.415),
      boost(.49,0), ...gate(.545), ramp(.59,-.3), boost(.64,-.3),
      rock(.69,.96,1.8), rock(.71,-.96,1.8), red(.75,.4), arch(.775),
      boost(.855,-.23), ramp(.9,0), boost(.95,0)
    ],
    collectables: [air(.07,.2), edge(.14,-.55), edge(.235,-.46), edge(.32,.62), edge(.4,-.58),
      edge(.51,.6), air(.595,-.3), edge(.75,.4), edge(.82,-.65), air(.905,0), hidden(.517,'vent')]
  }),
  sprint({
    id: 'polar-passage', name: 'Polar Passage',
    description: 'Cross two research outposts under the aurora, dodge the glacial eddy and escape the ice field along the rescue lights.',
    theme: { sky: '#202652', water: '#133b61', fog: '#667ba3', sun: '#a2ffea', waveAmp: .72, waveSpeed: 1.18 },
    width: 50,
    spline: [[0,0],[0,-340],[130,-650],[410,-850],[740,-920],[1030,-1100],
      [1150,-1420],[1080,-1750],[860,-2010],[540,-2130],[210,-2080],[-100,-2180],
      [-320,-2450],[-360,-2790],[-190,-3080],[120,-3220],[470,-3220],[780,-3350],
      [990,-3620],[1040,-3960],[940,-4290],[720,-4560],[640,-4890],[760,-5210],
      [1020,-5440],[1360,-5520],[1700,-5480],[2010,-5620],[2160,-5930],[2160,-6284]],
    checkpoints: [.04,.08,.12,.16,.2,.24,.28,.32,.36,.4,.44,.48,.52,.56,.6,.64,.68,.72,.76,.8,.84,.88,.92,.96],
    legs: [
      leg(.15,'station',false,'#536b86','#738bb5','#c6defb','#384164'),
      leg(.32,'needles',false,'#467fa8','#78c4de','#d3ffff','#27557f'),
      leg(.49,'beacons',false,'#646685','#927fac','#f7d3f4','#423658'),
      leg(.65,'station',false,'#434c70','#586e98','#b1c9f3','#303956'),
      leg(.86,'needles',false,'#48889c','#74b9bb','#daffec','#2b596c'),
      leg(1,'beacons',false,'#778bbf','#a2bbe2','#fffaff','#4d5482')
    ],
    chaos: [tour('Icebreaker', 36, 95, .54)],
    shortcuts: [{ id: 'hulk', start: .445, end: .482, offset: 1.65 }],
    props: [
      ...byway('hulk', .445, 1, .013),
      boost(.016,0), arch(.06), ramp(.093,-.22), boost(.14,-.22),
      rock(.175,.96,1.6), rock(.19,-.96,2), red(.22,.42), rock(.27,.95,1.8),
      boost(.305,0), ...gate(.345), ...gate(.38), boost(.415,-.22), ramp(.46,-.22),
      arch(.505), boost(.54,.2), ramp(.59,0,1.2), arch(.63), arch(.645),
      boost(.675,0), rock(.705,-.95,2), red(.74,-.42), rock(.79,.95,2),
      rock(.815,-.95,1.8), boost(.85,.25), ...gate(.9), ramp(.93,.25), boost(.955,0)
    ],
    collectables: [air(.097,-.22), edge(.155,.56), edge(.22,.42), edge(.33,-.6), air(.464,-.22),
      edge(.51,.59), air(.594,0), edge(.74,-.42), edge(.865,-.52), air(.934,.25), hidden(.463,'hulk')]
  }),
  // v0.24: courses that end at a landmark. `finale` names it (src/engine/places.js), `theme.biome` says what grows there.
  sprint({
    id: 'hoover-run', name: 'Hoover Run', finale: 'dam',
    description: 'Climb the Colorado through red canyons to Lake Mead, then go over the crest of Hoover Dam and down its spillway.',
    theme: { sky: '#3f8fce', water: '#1c7f7a', fog: '#f0c49a', sun: '#fff0c8', waveAmp: .46, waveSpeed: 1.08, biome: 'tropical' },
    width: 54,
    spline: [[0,0],[0,300],[70,590],[260,820],[540,930],[830,1010],[1010,1230],[1030,1520],
      [900,1780],[660,1940],[480,2160],[470,2450],[620,2700],[880,2840],[1170,2900],[1420,3050],
      [1530,3320],[1540,3620],[1540,3930],[1540,4240],[1540,4550],[1540,4860]],
    checkpoints: [.06,.12,.19,.26,.33,.4,.47,.54,.61,.68,.75,.82,.875,.95],
    elevation: profile([[0,0],[.07,0],[.6,66],[.893,66],[.913,0],[1,0]]),
    legs: [
      leg(.3,'mesas',false,'#8c4a30','#c1693f','#e2a06a','#6d3a29'),
      leg(.52,'basalt',false,'#9a5138','#cf7d4b','#f0c08a','#7a412d'),
      leg(.8,'mesas',false,'#a4552f','#d98c58','#f2c793','#71402e'),
      leg(1,'mesas',false,'#6d4636','#9c6242','#d49a68','#4f352c')
    ],
    chaos: [police('Lake Mead Patrol', 40, 95, .95), tour('Desert Belle', 26, 90, .45)],
    shortcuts: [{ id: 'silver-mine', start: .415, end: .462, offset: 1.75 }],
    props: [
      ...byway('silver-mine', .415, 1, .018),
      boost(.02,0), rock(.085,-.95,1.7), arch(.1), ramp(.14,.2), boost(.18,-.3), ...gate(.215), rock(.245,.95,1.9),
      red(.285,.44), arch(.31), boost(.37,0), rock(.44,-.95,1.8), boost(.5,-.25), ramp(.565,-.25,1.2),
      ...gate(.6), boost(.645,.3), ramp(.7,0), rock(.735,.96,2), red(.77,-.44), arch(.8),
      boost(.845,0), ...gate(.86), red(.925,.4), ramp(.962,0,1.35)
    ],
    collectables: [edge(.055,-.62), air(.146,.2), edge(.235,.55), edge(.285,.44), hidden(.438,'silver-mine'),
      edge(.53,.6), air(.572,-.25), air(.706,0), edge(.77,-.44), edge(.86,.5), air(.969,0)]
  }),
  sprint({
    id: 'glacier-bay', name: 'Glacier Bay', finale: 'icefall',
    description: 'Race the midnight sun up an Alaskan fjord, shoot the ice chute and fly at a glacier that is falling into the sea.',
    theme: { sky: '#5b86bd', water: '#1b6679', fog: '#f3cdb4', sun: '#ffd39a', waveAmp: .62, waveSpeed: 1.14, biome: 'arctic' },
    width: 52,
    spline: [[0,0],[320,0],[620,80],[850,290],[960,590],[1160,840],[1460,960],[1770,930],
      [2060,820],[2370,820],[2620,1000],[2730,1290],[2690,1600],[2760,1900],[2980,2120],[3280,2200],
      [3590,2190],[3890,2250],[4180,2280],[4490,2280],[4800,2280],[5110,2280],[5420,2280]],
    checkpoints: [.05,.11,.17,.23,.29,.35,.41,.47,.53,.59,.65,.71,.77,.83,.89,.95],
    elevation: profile([[0,0],[.3,0],[.62,46],[.838,46],[.858,0],[1,0]]),
    legs: [
      leg(.34,'fjord',false,'#4d6a5c','#5d7a68','#c9d8dc','#3a4d55'),
      leg(.56,'station',false,'#5d747a','#7f959a','#dbe8ee','#44575f'),
      leg(.78,'fjord',false,'#4f6863','#6d8683','#e2edf2','#3c5058'),
      leg(1,'glacier',false,'#6fb6da','#b4e0f4','#ffffff','#3f7fa6')
    ],
    chaos: [creature('Old Humpback', 30, 80, .85), tour('Inside Passage', 48, 100, .5)],
    shortcuts: [{ id: 'blue-cave', start: .44, end: .484, offset: 1.75 }],
    props: [
      ...byway('blue-cave', .44, 1, .017),
      boost(.02,0), ...gate(.075), rock(.1,.95,1.8), boost(.14,.25), ramp(.19,.25), red(.24,-.42),
      arch(.27), rock(.31,-.96,2), boost(.345,.2), ...gate(.38), rock(.46,-.96,1.8), boost(.51,0), ramp(.555,0,1.2),
      arch(.6), red(.64,.44), rock(.675,-.95,2), boost(.735,-.2), arch(.76), ...gate(.79), boost(.815,0),
      rock(.88,.96,1.7), red(.905,-.35), ramp(.945,0,1.5)
    ],
    collectables: [edge(.06,.6), edge(.155,-.55), air(.196,.25), edge(.24,-.42), edge(.33,.6), hidden(.462,'blue-cave'),
      air(.561,0), edge(.64,.44), edge(.72,.58), edge(.905,-.35), air(.953,0)]
  }),
  sprint({
    id: 'fuji-bay', name: 'Fuji Bay', finale: 'fuji',
    description: 'Out of Yokohama under a white bridge, past hills of cherry blossom and through the great torii with Mount Fuji behind it.',
    theme: { sky: '#6fb4e6', water: '#1d7291', fog: '#f6d3da', sun: '#fff1d6', waveAmp: .5, waveSpeed: 1.1, biome: 'tropical' },
    width: 50,
    spline: [[0,0],[-300,0],[-590,70],[-800,280],[-880,570],[-1050,810],[-1330,910],[-1620,870],
      [-1890,740],[-2190,710],[-2450,860],[-2560,1140],[-2530,1440],[-2620,1720],[-2850,1900],[-3150,1940],
      [-3450,1940],[-3750,1940],[-4050,1940],[-4350,1940]],
    checkpoints: [.06,.13,.2,.27,.34,.41,.48,.55,.62,.69,.76,.83,.89,.95],
    elevation: profile([[0,0],[.34,0],[.68,34],[.846,34],[.862,0],[1,0]]),
    legs: [
      leg(.36,'harbour',false,'#8f979c','#b3b8b6','#e6dfd2','#6d7479'),
      leg(.6,'sakura',false,'#6f8d58','#86a566','#f2c4d2','#5c6a52'),
      leg(.8,'beacons',false,'#7f8f7a','#9fb08a','#f0d9dd','#5b675c'),
      leg(1,'sakura',false,'#6f8d58','#8fae6c','#f7cbd8','#5c6a52')
    ],
    chaos: [tour('Sakura Maru', 22, 85, .48), police('Kaiho One', 52, 100, .95)],
    shortcuts: [{ id: 'shrine', start: .44, end: .493, offset: -1.75 }],
    props: [
      ...byway('shrine', .44, -1, .019),
      boost(.025,0), ...gate(.085), boost(.15,-.25), ramp(.2,-.25), arch(.235), red(.285,.42), rock(.32,-.95,1.5),
      boost(.37,0), rock(.47,.95,1.6), boost(.52,.25), ramp(.58,.25), ...gate(.625), arch(.655), boost(.7,-.2),
      red(.745,.44), rock(.78,.95,1.7), ...gate(.8), boost(.82,0), red(.9,.35), ramp(.935,0,1.4)
    ],
    collectables: [edge(.05,.6), edge(.13,-.58), air(.207,-.25), edge(.285,.42), edge(.355,.56), hidden(.467,'shrine'),
      edge(.545,-.6), air(.587,.25), edge(.745,.44), edge(.88,-.5), air(.942,0)]
  }),
  sprint({
    id: 'dragon-wall', name: 'Dragon Wall', finale: 'greatwall',
    description: 'Slip between the stone towers of the Li River in the mist, climb into the hills and burst through the gate of the Great Wall.',
    theme: { sky: '#7fa9b8', water: '#2a7467', fog: '#e8d9b8', sun: '#ffe2a8', waveAmp: .44, waveSpeed: 1.05, biome: 'storm' },
    width: 50,
    spline: [[0,0],[0,-310],[-80,-600],[-290,-800],[-580,-890],[-830,-1040],[-950,-1310],[-900,-1610],
      [-690,-1830],[-400,-1930],[-180,-2130],[-130,-2430],[-260,-2700],[-510,-2870],[-800,-2960],[-1040,-3150],
      [-1130,-3440],[-1060,-3740],[-850,-3960],[-640,-4180],[-580,-4480],[-580,-4790],[-580,-5100],[-580,-5410],[-580,-5720]],
    checkpoints: [.05,.105,.16,.215,.27,.325,.38,.44,.5,.56,.62,.68,.74,.8,.86,.95],
    elevation: profile([[0,0],[.36,0],[.72,58],[.9,58],[.918,0],[1,0]]),
    legs: [
      leg(.42,'karst',false,'#5d7a4c','#7d9a62','#c9c8b4','#7f8578'),
      leg(.58,'beacons',false,'#6b7d55','#8c9a6c','#d8c79c','#6f6d5c'),
      leg(.72,'karst',false,'#5a7650','#7a9360','#cfc9a8','#777c6c'),
      leg(1,'rampart',false,'#5d7a45','#7f8f58','#cbb98c','#6a6350')
    ],
    chaos: [creature('River Dragon', 34, 85, .9), tour('Bamboo Princess', 20, 95, .45)],
    shortcuts: [{ id: 'moon-gate', start: .46, end: .503, offset: -1.75 }],
    props: [
      ...byway('moon-gate', .46, -1, .017),
      boost(.02,0), ...gate(.075), rock(.095,-.95,1.6), boost(.13,.25), ramp(.175,.25), red(.23,-.42),
      arch(.255), rock(.29,.95,2), boost(.335,-.2), ...gate(.365), boost(.42,.2), rock(.48,.96,1.8), boost(.535,0), ramp(.58,0,1.2),
      arch(.61), red(.65,.44), rock(.69,-.95,1.9), boost(.73,-.25), ramp(.775,-.25), arch(.82), boost(.85,0), ...gate(.875),
      red(.932,.38), ramp(.963,0,1.35)
    ],
    collectables: [edge(.055,-.6), edge(.14,.55), air(.182,.25), edge(.23,-.42), edge(.31,.58), hidden(.481,'moon-gate'),
      air(.586,0), edge(.65,.44), air(.781,-.25), edge(.86,.55), air(.969,0)]
  }),
  // v0.25: the second set of landmark courses. Scenery in src/engine/places2.js, notes in docs/V025-LANDMARKS2.md.
  sprint({
    id: 'seine-royale', name: 'Seine Royale', finale: 'trocadero',
    description: 'Cross Paris at golden hour: past Notre-Dame, up to Montmartre, then down the Trocadero cascade and between the feet of the Eiffel Tower.',
    theme: { sky: '#6f93d2', water: '#2a7183', fog: '#f8cfa6', sun: '#ffd9a0', waveAmp: .44, waveSpeed: 1.06, biome: 'tropical' },
    width: 50,
    spline: [[0,0],[0,-300],[0,-600],[-130,-870],[-390,-1020],[-690,-1020],[-990,-970],[-1290,-1020],
      [-1480,-1250],[-1510,-1550],[-1430,-1840],[-1400,-2140],[-1530,-2410],[-1790,-2560],[-2080,-2640],[-2370,-2720],
      [-2660,-2800],[-2950,-2880],[-3240,-2960],[-3530,-3040],[-3820,-3120]],
    checkpoints: [.06,.12,.19,.26,.33,.4,.47,.54,.61,.68,.75,.82,.9,.955],
    elevation: profile([[0,0],[.36,0],[.68,36],[.862,36],[.878,0],[1,0]]),
    legs: [
      leg(.38,'quais',false,'#a99c84','#c9bb9d','#e9dcc0','#8a7e6a'),
      leg(.64,'butte',false,'#7f8d58','#8fa163','#d9cf9f','#8b8069'),
      leg(.85,'quais',false,'#a99c84','#c9bb9d','#eadfc6','#8a7e6a'),
      leg(1,'quais',false,'#a3967e','#c4b698','#ecdfc2','#857963')
    ],
    chaos: [tour('Bateau Mireille', 20, 85, .45), police('Brigade Fluviale', 50, 100, .95)],
    shortcuts: [{ id: 'catacombs', start: .43, end: .48, offset: 1.75 }],
    props: [
      ...byway('catacombs', .43, 1, .018),
      boost(.025,0), ...gate(.085), boost(.14,.25), ramp(.16,.25), arch(.225), red(.25,-.42), rock(.29,.95,1.6),
      boost(.345,0), rock(.455,-.95,1.7), boost(.505,-.25), ramp(.56,-.25,1.2), ...gate(.58), arch(.635), red(.665,.44),
      rock(.7,-.95,1.8), boost(.735,.2), ramp(.775,.2), arch(.812), boost(.835,0), red(.915,-.36), ramp(.94,0,1.4)
    ],
    collectables: [edge(.05,.6), edge(.115,-.56), air(.167,.25), edge(.25,-.42), edge(.325,.58), hidden(.455,'catacombs'),
      edge(.53,.6), air(.567,-.25), edge(.665,.44), air(.782,.2), air(.948,0)]
  }),
  sprint({
    id: 'canal-grande', name: 'Canal Grande', finale: 'sanmarco',
    description: 'Thread the bends of old Venice between palaces and gondolas, skirt the painted houses of the lagoon and drop from the Rialto to San Marco.',
    theme: { sky: '#5fb0dd', water: '#1f8a86', fog: '#f4dfc2', sun: '#fff0cf', waveAmp: .42, waveSpeed: 1.04, biome: 'tropical' },
    width: 46,
    spline: [[0,0],[300,0],[530,130],[610,370],[520,600],[430,830],[520,1060],[740,1170],
      [980,1110],[1230,1000],[1480,1040],[1630,1240],[1630,1500],[1590,1780],[1670,2050],[1750,2320],
      [1830,2590],[1910,2860],[1990,3130],[2070,3400],[2150,3670],[2230,3940]],
    checkpoints: [.055,.12,.185,.25,.315,.38,.45,.52,.59,.66,.73,.8,.9,.955],
    elevation: profile([[0,0],[.4,0],[.7,32],[.848,32],[.864,0],[1,0]]),
    legs: [
      leg(.4,'canals',false,'#b9a78c','#d8c6a6','#efe2c6','#97866f'),
      leg(.62,'lagoon',false,'#8f9a62','#a8b070','#e6dba8','#8f8468'),
      leg(.84,'canals',false,'#b9a78c','#d8c6a6','#efe2c6','#97866f'),
      leg(1,'canals',false,'#c2b294','#dccdb0','#f4ead2','#9c8d76')
    ],
    chaos: [tour('Vaporetto Uno', 24, 80, .42), police('Polizia Lagunare', 54, 100, .95)],
    shortcuts: [{ id: 'sighs', start: .44, end: .495, offset: 1.75 }],
    props: [
      ...byway('sighs', .44, 1, .019),
      boost(.025,0), rock(.08,-.95,1.4), ...gate(.09), boost(.15,0), arch(.2), red(.235,.42), ramp(.285,.2), boost(.335,-.2),
      ...gate(.355), arch(.395), boost(.41,.3), rock(.467,-.95,1.6), boost(.53,0), ramp(.565,0,1.2), rock(.61,-.95,1.6), red(.635,-.44),
      arch(.68), boost(.715,.25), ramp(.755,.25), ...gate(.78), boost(.822,0), red(.915,.36), ramp(.935,0,1.35)
    ],
    collectables: [edge(.045,-.6), edge(.11,.56), edge(.17,-.55), edge(.235,.42), air(.293,.2), edge(.37,-.58), hidden(.467,'sighs'),
      air(.573,0), edge(.635,-.44), air(.763,.25), air(.943,0)]
  }),
  sprint({
    id: 'niagara-plunge', name: 'Niagara Plunge', finale: 'niagara',
    description: 'Ride the ship locks up through blazing autumn maples, run the rapids, go over the brink and charge the thundering horseshoe of Niagara.',
    theme: { sky: '#4f95cf', water: '#1d7d80', fog: '#d8e6ea', sun: '#fff3d6', waveAmp: .6, waveSpeed: 1.14, biome: 'storm' },
    width: 54,
    spline: [[0,0],[-159,254],[-245,543],[-178,832],[26,1054],[264,1238],[449,1471],[460,1773],
      [301,2028],[80,2231],[-122,2459],[-208,2748],[-113,3031],[115,3232],[353,3416],[513,3670],
      [503,3970],[439,4260],[376,4551],[312,4841],[249,5131],[185,5422],[121,5712],[58,6003]],
    checkpoints: [.05,.11,.17,.23,.29,.35,.41,.47,.53,.59,.65,.71,.77,.83,.9,.955],
    elevation: profile([[0,0],[.2,0],[.56,57],[.872,57],[.888,0],[1,0]]),
    legs: [
      leg(.24,'maples',false,'#7c8450','#94954f','#d9a34a','#6f6a5c'),
      leg(.46,'locks',false,'#82888a','#9da3a2','#d6d9d2','#6b7174'),
      leg(.72,'maples',false,'#7c7a48','#a58a48','#dd9a44','#6c6658'),
      leg(1,'maples',false,'#6f7c4c','#8a8f52','#cf9a48','#66645a')
    ],
    chaos: [tour('Misty Maiden', 30, 90, .5), creature('Old Sturgeon', 44, 95, .85)],
    shortcuts: [{ id: 'wind-cave', start: .5, end: .545, offset: -1.75 }],
    props: [
      ...byway('wind-cave', .5, -1, .017),
      boost(.02,0), ...gate(.075), rock(.1,.95,1.8), boost(.14,-.25), ramp(.185,-.25), red(.215,.42), arch(.255), boost(.31,0),
      ...gate(.33), arch(.43), boost(.455,.25), rock(.52,.95,1.8), boost(.575,0), ramp(.61,0,1.2), arch(.648), red(.675,-.44),
      rock(.72,.96,2), boost(.735,.2), ramp(.785,.2), ...gate(.81), boost(.845,0), red(.918,.38), ramp(.942,0,1.5)
    ],
    collectables: [edge(.06,.6), edge(.125,-.55), air(.191,-.25), edge(.215,.42), edge(.37,.58), hidden(.522,'wind-cave'),
      air(.616,0), edge(.675,-.44), edge(.75,-.6), air(.791,.2), air(.95,0)]
  }),
  sprint({
    id: 'grand-canyon', name: 'Grand Canyon', finale: 'skywalk',
    description: 'Follow the Colorado round Horseshoe Bend, between stone temples a mile deep, over Lava Falls and out under the glass Skywalk.',
    theme: { sky: '#4a86cf', water: '#1f8078', fog: '#f2b98c', sun: '#ffdca6', waveAmp: .52, waveSpeed: 1.12, biome: 'tropical' },
    width: 52,
    spline: [[0,0],[-300,0],[-580,100],[-750,350],[-830,640],[-980,900],[-1260,1010],[-1540,890],
      [-1640,630],[-1550,370],[-1400,110],[-1370,-190],[-1530,-440],[-1820,-530],[-2120,-520],[-2420,-540],
      [-2670,-700],[-2800,-970],[-2870,-1260],[-3000,-1530],[-3210,-1740],[-3420,-1950],[-3630,-2160],[-3840,-2370],
      [-4050,-2580]],
    checkpoints: [.05,.105,.16,.215,.27,.33,.385,.44,.5,.56,.62,.68,.74,.8,.86,.95],
    elevation: profile([[0,0],[.06,0],[.42,36],[.47,36],[.481,8],[.53,8],[.82,62],[.893,62],[.911,0],[1,0]]),
    legs: [
      leg(.3,'gorge',false,'#7b4a3c','#b5603f','#e6b685','#6b3c34'),
      leg(.47,'temples',false,'#8d5038','#c4703f','#efc793','#74412f'),
      leg(.64,'basalt',false,'#4c3c3c','#6f4a40','#b87652','#3a3032'),
      leg(.82,'temples',false,'#94543a','#cc7845','#f2cc98','#78442f'),
      leg(1,'gorge',false,'#744439','#ad5a3d','#e9ba8a','#65393a')
    ],
    chaos: [creature('Old Razorback', 32, 90, .85), tour('River Rat', 22, 95, .5)],
    shortcuts: [{ id: 'slot', start: .345, end: .392, offset: 1.75 }],
    props: [
      ...byway('slot', .345, 1, .017),
      boost(.02,0), ...gate(.075), rock(.09,-.95,1.8), boost(.125,0), red(.185,.42), arch(.24), boost(.295,-.2), rock(.365,-.95,1.8),
      boost(.41,0), ramp(.452,0,1.2), boost(.51,-.25), ramp(.545,-.25), red(.59,.44), arch(.605), rock(.645,.95,2), boost(.69,0),
      arch(.7), ramp(.755,.25), rock(.775,-.95,1.9), boost(.83,0), ...gate(.845), red(.928,-.38), ramp(.957,0,1.4)
    ],
    collectables: [edge(.055,-.6), edge(.14,.58), edge(.185,.42), edge(.255,-.58), hidden(.368,'slot'), air(.458,0),
      air(.551,-.25), edge(.59,.44), edge(.67,-.6), air(.761,.25), air(.964,0)]
  }),
  // v0.26: the third set of landmark courses. Scenery in src/engine/places3.js, notes in docs/V026-LANDMARKS3.md.
  sprint({
    id: 'black-sand', name: 'Black Sand Run', finale: 'kirkjufell',
    description: 'Race Iceland by northern lights: past sea stacks and black beaches, under the long waterfalls, through the ice lagoon to the arrowhead mountain.',
    theme: { sky: '#26335f', water: '#15485c', fog: '#7b86ab', sun: '#ffd2b0', waveAmp: .62, waveSpeed: 1.15, biome: 'arctic' },
    width: 52,
    spline: [[0,0],[0,300],[0,600],[-140,860],[-410,990],[-710,1020],[-980,1140],[-1100,1410],
      [-1000,1690],[-780,1900],[-600,2140],[-600,2440],[-810,2660],[-1080,2780],[-1320,2960],[-1440,3230],
      [-1430,3530],[-1370,3820],[-1360,4120],[-1350,4420],[-1340,4720],[-1330,5020],[-1320,5320],[-1310,5620],
      [-1300,5920]],
    checkpoints: [.05,.105,.16,.215,.27,.325,.38,.44,.5,.56,.62,.68,.74,.8,.86,.95],
    elevation: profile([[0,0],[.14,0],[.44,38],[.478,38],[.489,10],[.53,10],[.8,58],[.884,58],[.9,0],[1,0]]),
    legs: [
      leg(.3,'blacksand',false,'#26262a','#33343a','#55683f','#2b2a2e'),
      leg(.54,'skogar',false,'#3b3d38','#4c5a3a','#6c7f46','#35343a'),
      leg(.7,'glacier',false,'#4f5c66','#8aa6b6','#e6f2f8','#46525c'),
      leg(1,'skogar',false,'#34363a','#47543a','#687a48','#323138')
    ],
    chaos: [creature('Lagarfljot Worm', 34, 90, .85), tour('Puffin Express', 20, 90, .5)],
    shortcuts: [{ id: 'whale-ribs', start: .37, end: .413, offset: 1.75 }],
    props: [
      ...byway('whale-ribs', .37, 1, .017),
      boost(.02,0), ...gate(.075), rock(.095,-.95,1.9), boost(.13,.25), ramp(.175,.25), red(.23,-.42), arch(.248), boost(.3,0),
      rock(.392,-.95,1.8), boost(.425,-.2), ramp(.452,0,1.2), boost(.515,.25), rock(.545,.95,2), arch(.59), red(.605,.44), boost(.655,-.2),
      ramp(.7,-.2), ...gate(.72), rock(.76,-.95,2), arch(.775), boost(.79,.25), boost(.85,0), red(.925,-.38), ramp(.955,0,1.45)
    ],
    collectables: [edge(.055,.6), edge(.14,-.55), air(.181,.25), edge(.23,-.42), edge(.285,.58), hidden(.392,'whale-ribs'),
      air(.458,0), edge(.605,.44), air(.706,-.2), edge(.83,-.58), air(.962,0)]
  }),
  sprint({
    id: 'kilauea-coast', name: 'Kilauea Coast', finale: 'kilauea',
    description: 'Leave the surf of Waikiki at sunset, slip along the green cliffs of Na Pali and dive through a lava arch to where the volcano meets the sea.',
    theme: { sky: '#6a78c4', water: '#0f8f98', fog: '#ffb98c', sun: '#ffe0a8', waveAmp: .6, waveSpeed: 1.1, biome: 'tropical' },
    width: 52,
    spline: [[0,0],[300,0],[570,-120],[710,-380],[700,-680],[750,-980],[990,-1160],[1280,-1100],
      [1500,-890],[1740,-710],[2040,-710],[2250,-930],[2340,-1220],[2480,-1480],[2740,-1620],[3040,-1610],
      [3340,-1560],[3640,-1570],[3940,-1580],[4240,-1590],[4540,-1600],[4840,-1610],[5140,-1620]],
    checkpoints: [.055,.11,.17,.23,.29,.35,.41,.47,.53,.59,.65,.71,.77,.83,.895,.95],
    elevation: profile([[0,0],[.3,0],[.66,50],[.868,50],[.884,0],[1,0]]),
    legs: [
      leg(.24,'waikiki',true,'#ecd09a','#6fa04a','#3f8a3c','#6b5444'),
      leg(.52,'napali',true,'#8a5a3c','#4f8f3f','#2f7436','#6a4632'),
      leg(.72,'lavafield',false,'#2f2a2c','#3f3534','#6a4a3a','#2a2528'),
      leg(.85,'napali',true,'#5a4436','#4a8a3c','#2f7036','#4f3a30'),
      leg(1,'lavafield',false,'#292528','#3a3132','#5c4036','#262226')
    ],
    chaos: [tour('Aloha Spirit', 20, 85, .45), creature('Big Honu', 40, 90, .8)],
    shortcuts: [{ id: 'lava-tube', start: .43, end: .476, offset: -1.75 }],
    props: [
      ...byway('lava-tube', .43, -1, .018),
      boost(.022,0), ...gate(.08), boost(.135,-.25), ramp(.18,-.25,1.1), red(.215,.42), rock(.25,.95,1.7), arch(.265), boost(.315,0),
      ...gate(.325), boost(.395,-.2), rock(.453,.95,1.8), boost(.51,0), ramp(.545,0,1.2), arch(.605), red(.62,-.44), rock(.64,.95,1.9),
      boost(.685,.25), ramp(.73,.25), arch(.79), boost(.81,0), ...gate(.85), red(.915,.38), ramp(.945,0,1.45)
    ],
    collectables: [edge(.045,.6), edge(.1,-.55), air(.187,-.25), edge(.215,.42), edge(.36,.58), hidden(.453,'lava-tube'),
      air(.552,0), edge(.62,-.44), edge(.67,.6), air(.737,.25), air(.953,0)]
  }),
  sprint({
    id: 'sydney-harbour', name: 'Sydney Harbour', finale: 'sydney',
    description: 'Round the sandstone heads, surf past Bondi, shoot through the laughing face of the funfair and under the great arch to the sails of the Opera House.',
    theme: { sky: '#3f97e0', water: '#14729a', fog: '#d3e9f4', sun: '#fff4d2', waveAmp: .56, waveSpeed: 1.1, biome: 'tropical' },
    width: 54,
    spline: [[0,0],[-150,-260],[-400,-370],[-640,-280],[-750,-50],[-750,220],[-750,490],[-900,750],
      [-1180,860],[-1480,910],[-1720,1090],[-1780,1380],[-1760,1680],[-1860,1960],[-2110,2130],[-2380,2250],
      [-2600,2450],[-2740,2710],[-2880,2970],[-3020,3230],[-3160,3490],[-3300,3750],[-3440,4010]],
    checkpoints: [.06,.12,.185,.25,.315,.38,.445,.51,.575,.64,.705,.77,.83,.9,.955],
    elevation: profile([[0,0],[.36,0],[.7,36],[.862,36],[.876,0],[1,0]]),
    legs: [
      leg(.28,'heads',false,'#d9b67c','#9a9a5a','#6f8a48','#c49a62'),
      leg(.46,'bondi',false,'#f0d8a0','#b9b56c','#7f9a50','#c8a26a'),
      leg(.64,'heads',false,'#d4b07a','#8f955a','#688548','#bf945e'),
      leg(1,'harbourside',false,'#c9b48c','#9aa36a','#768f52','#b0946a')
    ],
    chaos: [tour('Manly Ferry', 18, 80, .42), police('Harbour Patrol', 48, 95, .95)],
    shortcuts: [{ id: 'finger-wharf', start: .41, end: .457, offset: -1.75 }],
    props: [
      ...byway('finger-wharf', .41, -1, .018),
      boost(.025,0), ...gate(.09), boost(.145,.25), ramp(.19,.25), arch(.225), red(.265,-.42), rock(.29,.95,1.8), boost(.345,0),
      rock(.434,.95,1.7), boost(.475,-.25), ramp(.52,-.25,1.2), ...gate(.54), arch(.59), red(.615,.44), rock(.655,-.95,1.8),
      boost(.69,.2), ramp(.74,.2), arch(.8), boost(.825,0), red(.91,-.36), ramp(.938,0,1.4)
    ],
    collectables: [edge(.05,.6), edge(.11,-.56), air(.197,.25), edge(.265,-.42), edge(.335,.58), hidden(.434,'finger-wharf'),
      air(.527,-.25), edge(.615,.44), edge(.68,-.6), air(.747,.2), air(.946,0)]
  }),
  sprint({
    id: 'geiranger-run', name: 'Geiranger Run', finale: 'sevensisters',
    description: 'From the painted wharves of Bergen past the red cabins of Lofoten, through a stave church gate and down among the Seven Sisters falls.',
    theme: { sky: '#4d8fc6', water: '#175f70', fog: '#cfe0e6', sun: '#fff0d0', waveAmp: .54, waveSpeed: 1.1, biome: 'storm' },
    width: 52,
    spline: [[0,0],[0,-270],[100,-550],[340,-730],[640,-780],[910,-900],[1040,-1170],[940,-1450],
      [700,-1630],[430,-1760],[260,-2010],[310,-2310],[540,-2500],[790,-2660],[930,-2920],[880,-3220],
      [720,-3470],[590,-3740],[590,-4040],[650,-4330],[710,-4620],[770,-4910],[830,-5200],[890,-5490],
      [950,-5780],[1010,-6070]],
    checkpoints: [.05,.105,.16,.215,.27,.325,.38,.44,.5,.56,.62,.68,.74,.8,.86,.95],
    elevation: profile([[0,0],[.3,0],[.74,66],[.886,66],[.904,0],[1,0]]),
    legs: [
      leg(.2,'bryggen',false,'#6f7a68','#6d8a52','#86a060','#6a6c6a'),
      leg(.48,'geiranger',false,'#5b6a5a','#55793f','#7d9a58','#5f6468'),
      leg(.68,'rorbuer',false,'#6a7068','#6f8a50','#8ca060','#595f66'),
      leg(1,'geiranger',false,'#56655a','#4f743e','#789656','#5b6066')
    ],
    chaos: [creature('Kraken', 36, 90, .9), tour('Hurtig Mail', 20, 95, .45)],
    shortcuts: [{ id: 'troll-gate', start: .36, end: .402, offset: 1.75 }],
    props: [
      ...byway('troll-gate', .36, 1, .016),
      boost(.02,0), ...gate(.075), boost(.125,.25), ramp(.17,.25), red(.205,-.42), arch(.235), rock(.255,.95,1.8), boost(.3,0),
      ...gate(.335), rock(.381,-.95,1.9), boost(.43,-.2), ramp(.475,-.2,1.2), arch(.525), boost(.545,0), red(.6,.44), rock(.645,-.95,2),
      boost(.67,.25), ramp(.715,.25), arch(.765), boost(.785,-.2), ...gate(.825), boost(.855,0), red(.925,.38), ramp(.958,0,1.45)
    ],
    collectables: [edge(.055,-.6), edge(.14,.55), air(.176,.25), edge(.205,-.42), edge(.29,.58), hidden(.381,'troll-gate'),
      air(.481,-.2), edge(.6,.44), edge(.69,-.58), air(.721,.25), air(.965,0)]
  })
]

export const SPRINT_WEATHER_PROFILES = {
  'black-sand': { peak: 'squall', calmSec: 26, peakSec: 12 },
  'kilauea-coast': { peak: 'chop', calmSec: 28, peakSec: 12 },
  'sydney-harbour': { peak: 'chop', calmSec: 30, peakSec: 12 },
  'geiranger-run': { peak: 'squall', calmSec: 28, peakSec: 12 },
  'seine-royale': { peak: 'chop', calmSec: 28, peakSec: 12 },
  'canal-grande': { peak: 'chop', calmSec: 30, peakSec: 10 },
  'niagara-plunge': { peak: 'squall', calmSec: 24, peakSec: 14 },
  'grand-canyon': { peak: 'squall', calmSec: 28, peakSec: 10 },
  'hoover-run': { peak: 'chop', calmSec: 28, peakSec: 12 },
  'glacier-bay': { peak: 'chop', calmSec: 26, peakSec: 14 },
  'fuji-bay': { peak: 'chop', calmSec: 30, peakSec: 12 },
  'dragon-wall': { peak: 'chop', calmSec: 26, peakSec: 14 },
  'pearl-lagoon': { peak: 'chop', calmSec: 30, peakSec: 12 },
  'neon-strait': { peak: 'chop', calmSec: 22, peakSec: 16 },
  'ember-traverse': { peak: 'chop', calmSec: 28, peakSec: 16 },
  'polar-passage': { peak: 'squall', calmSec: 26, peakSec: 14 },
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
  'black-sand': {
    waveMachines: [],
    whirlpools: [{ t: .625, offset: -.5, radius: 10, strength: .5, telegraphM: 160, escapeSec: 1 }]
  },
  // The surf off Waikiki.
  'kilauea-coast': {
    waveMachines: [{ t: .15, offset: 0, periodSec: 8, amplitude: 2, telegraphSec: 2, escapeSec: 4 }],
    whirlpools: []
  },
  'sydney-harbour': clearWater,
  // The maelstrom off Lofoten.
  'geiranger-run': {
    waveMachines: [],
    whirlpools: [{ t: .575, offset: -.5, radius: 11, strength: .55, telegraphM: 160, escapeSec: 1 }]
  },
  'seine-royale': clearWater,
  'canal-grande': clearWater,
  'niagara-plunge': {
    waveMachines: [],
    whirlpools: [{ t: .7, offset: .5, radius: 11, strength: .55, telegraphM: 160, escapeSec: 1 }]
  },
  'grand-canyon': {
    waveMachines: [],
    whirlpools: [{ t: .655, offset: -.5, radius: 10, strength: .5, telegraphM: 160, escapeSec: 1 }]
  },
  'hoover-run': clearWater,
  'fuji-bay': clearWater,
  'glacier-bay': {
    waveMachines: [],
    whirlpools: [{ t: .69, offset: .5, radius: 10, strength: .5, telegraphM: 160, escapeSec: 1 }]
  },
  'dragon-wall': {
    waveMachines: [],
    whirlpools: [{ t: .385, offset: -.5, radius: 10, strength: .5, telegraphM: 160, escapeSec: 1 }]
  },
  'pearl-lagoon': clearWater,
  'ember-traverse': clearWater,
  'neon-strait': {
    waveMachines: [{ t: .345, offset: 0, periodSec: 8, amplitude: 2, telegraphSec: 2, escapeSec: 4 }],
    whirlpools: []
  },
  'polar-passage': {
    waveMachines: [{ t: .597, offset: 0, periodSec: 8, amplitude: 2, telegraphSec: 2, escapeSec: 4 }],
    whirlpools: [{ t: .785, offset: .5, radius: 10, strength: .5, telegraphM: 160, escapeSec: 1 }]
  },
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

// Loop directions and spoken copy for the ElevenLabs session.
export const TRACK_SOUND = {
  'black-sand': {
    ambience: 'Cold surf drags over black pebbles below a tall waterfall and a few terns.',
    music: 'Wordless voices float over rolling toms, glassy arpeggios and a deep bowed bass.'
  },
  'kilauea-coast': {
    ambience: 'Long surf breaks on a beach while palms rustle and lava hisses far along the shore.',
    music: 'A steel guitar slides over strummed ukulele, gourd drums and a round warm bass.'
  },
  'sydney-harbour': {
    ambience: 'Harbour ripples slap a timber wharf as halyards clink and magpies warble.',
    music: 'Reverb-soaked surf guitar races over a low droning pipe and driving drums.'
  },
  'geiranger-run': {
    ambience: 'Thin waterfalls hiss down a deep valley behind creaking boats and distant goat bells.',
    music: 'A droning folk fiddle dances over stamping feet, a low horn and bright plucked strings.'
  },
  'seine-royale': {
    ambience: 'Quay water laps old stone under faint cafe chatter and one far church bell.',
    music: 'A breathy accordion swings over brushed offbeats and a walking upright bass.'
  },
  'canal-grande': {
    ambience: 'Ripples slap mooring poles in a narrow canal as pigeons flutter overhead.',
    music: 'Racing harpsichord figures chase bowed strings above a tight dance beat.'
  },
  'niagara-plunge': {
    ambience: 'A vast waterfall roars behind dry leaves and the groan of steel lock gates.',
    music: 'Bold horn calls charge over double-time snares and a rolling banjo.'
  },
  'grand-canyon': {
    ambience: 'Canyon wrens call down tall stone walls above a muffled stretch of rapids.',
    music: 'A lone wooden flute soars over deep hand drums and a slow desert bass.'
  },
  'hoover-run': {
    ambience: 'Hot wind hums along canyon walls over the far thunder of a spillway.',
    music: 'Twanging lead riffs stomp over a swung kick, floor toms and a growling bass.'
  },
  'glacier-bay': {
    ambience: 'Ice cracks and booms across still water while gulls circle a cold inlet.',
    music: 'A slow bright bell climbs over driving snares and one long bowed bass note.'
  },
  'fuji-bay': {
    ambience: 'Harbour bells fade into a light breeze through cherry trees and small waves.',
    music: 'Plucked five-note phrases skip over crisp claps and a quick round bass.'
  },
  'dragon-wall': {
    ambience: 'River mist drips from stone while bamboo creaks and a distant gong settles.',
    music: 'War drums roll under a reed melody that answers itself in fourths.'
  },
  'pearl-lagoon': {
    ambience: 'Reef surf rolls under the dry rustle of palm fans and distant tern calls.',
    music: 'Syncopated steel pans trade short phrases with muted guitar over a light kick.'
  },
  'neon-strait': {
    ambience: 'Container chains clink against a low wash of midnight ferry engines.',
    music: 'Clipped electro drums and bright arpeggios ride a rolling square bass.'
  },
  'ember-traverse': {
    ambience: 'Steam hisses in pulses over the deep roar of two distant falls.',
    music: 'Layered floor toms drive a rising brass ostinato with sharp marimba accents.'
  },
  'polar-passage': {
    ambience: 'Long ice cracks echo across the channel above the churn of an icebreaker.',
    music: 'Glassy bell patterns drift across rapid broken beats and sustained bowed bass.'
  },
  'mango-bay': {
    ambience: 'Reef fizz close by, palm leaves rustling and gulls far across the lagoon.',
    music: 'Sunny disco bass, offbeat guitar chops and a steel pan answering each phrase.'
  },
  'blue-rift': {
    ambience: 'Low ice groans roll down the fjord over a steady wash of cold surf.',
    music: 'Half-time electronic drums under fast glass arpeggios with long frozen tails.'
  },
  'ion-quay': {
    ambience: 'Electric crane motors, chain chatter and water slapping hollow ferry ramps.',
    music: 'Tight electro breakbeat with rubbery synth bass and clipped neon stabs.'
  },
  'squall-line': {
    ambience: 'Wide ocean roar with gusts of fine spray and distant rolling thunder.',
    music: 'Driving floor toms, distorted bass pulses and rising brass against the beat.'
  },
  'copper-cut': {
    ambience: 'Dry wind whistles over sandstone as spillway hiss echoes off the walls.',
    music: 'Galloping muted guitar, boot stomps and bright slide runs over a shuffle.'
  },
  'tokyo-daybreak': {
    ambience: 'Early trains clack across the arches above gentle harbor ripples.',
    music: 'Bright city pop with electric piano, bouncing octave bass and string runs.'
  },
  'ember-falls': {
    ambience: 'Twin cascades rumble through basalt with a fine crackle of drifting mist.',
    music: 'Quick hand drums and interlocking wooden mallets over a climbing synth pulse.'
  },
  'polar-relay': {
    ambience: 'Thin wind sings between ice spires above a faint relay transformer hum.',
    music: 'Fast drum and bass with a deep steady sub and sparse radio-like plucks.'
  }
}

export const DEFAULT_SOUND = {
  ambience: 'Open water lapping in a soft breeze.',
  music: 'Steady four-on-the-floor kick with warm synth chords and a rolling bass line.'
}

export function soundForTrack(track) {
  return Object.hasOwn(TRACK_SOUND, track.id) ? TRACK_SOUND[track.id] : DEFAULT_SOUND
}

export const ANNOUNCER_VOICE = 'Upbeat dockside commentator. Crisp starts, short breaths. Save the biggest lift for the finish.'
export const ANNOUNCER_LINES = {
  countdown: ['Three!', 'Two!', 'One!', 'Go!'],
  boost: ['Boost on!', 'Light it up!'],
  bigAir: ['Big air!', 'Look at that hang time!'],
  rivalBeaten: ['Rival beaten!', 'You beat the local!'],
  finalLap: ['Final lap!', 'One lap to go!'],
  finalStretch: ['Final stretch!', 'Take it home!'],
  win: ['You win!', 'First across the line!']
}

export const RIVAL_VOICES = {
  'nia-bell': 'Warm, carrying ferry call. Smile through the punch line like a regular is boarding.',
  'oren-pike': 'Low gravelly rumble. Take a long beat before the last word, quietly amused.',
  'kit-tran': 'Bright and breathless. Clip the ends of phrases like the clock is still running.',
  'alma-reyes': 'Level, clear radio voice. Count each light carefully and soften into praise.',
  'bram-holt': 'Booming chest voice with a chuckle just under the words. Punch the verbs.',
  'emi-mori': 'Light, precise alto. Keep a strict pulse and let the final syllable ring.'
}

export const SOUND_MIX = {
  ambience: { gain: 0.18, guidance: 'Keep loops wide and even. Leave space for hazard warnings.' },
  music: { gain: 0.32, guidance: 'Use instrumental loops. Halve gain under speech and ease back up.' },
  engine: { gain: 0.38, guidance: 'Keep throttle changes audible. Share the level across local boats.' },
  sfx: { gain: 0.62, guidance: 'Keep warnings and pickups above spray. Limit stacked impacts.' },
  announcer: { gain: 0.9, guidance: 'Center dry speech. Give countdown and finish priority over tricks.' },
  rival: { gain: 0.85, guidance: 'Match dialogue loudness across drivers. Wait for the announcer to finish.' }
}
export const SOUND = { TRACK_SOUND, DEFAULT_SOUND, ANNOUNCER_VOICE, ANNOUNCER_LINES, RIVAL_VOICES, SOUND_MIX }

function scenery(landmark, shore, shadow, highlight, waterGlint, direction) {
  return { landmark, shore, shadow, highlight, waterGlint, direction }
}

export const DEFAULT_SCENERY = scenery('rocks', '#787e81', '#384959', '#dfd6c2', '#dcfaff',
  'Break the horizon with low outcrops and catch sunlight on their upper edges.')
export const TRACK_SCENERY = {
  'black-sand': scenery('rocks', '#3a3b42', '#27304e', '#c9f5d8', '#d6fff0',
    'Keep sand and columns black under green crowns, and let white falls and the aurora carry the light.'),
  'kilauea-coast': scenery('caldera', '#4f8f3f', '#3c2f4a', '#ffc07a', '#fff0cc',
    'Fold the cliffs deep green against a peach sky, then turn the shore black and let the lava glow.'),
  'sydney-harbour': scenery('rocks', '#d9b67c', '#4f6078', '#fff0c8', '#f4ffff',
    'Cut honey sandstone against hard blue water and close on a grey steel arch framing white sails.'),
  'geiranger-run': scenery('glacier', '#55793f', '#2f4a58', '#fff0cc', '#f0ffff',
    'Raise green walls until the sky is a strip, string them with white threads and paint every cabin red.'),
  'seine-royale': scenery('viaduct', '#c9bb9d', '#54566c', '#ffc88a', '#ffe9c8',
    'Line the quays with cream stone and blue zinc roofs, and let the iron tower grow until it straddles the river.'),
  'canal-grande': scenery('viaduct', '#d8c6a6', '#5c5a5e', '#ffdca8', '#fff4dc',
    'Stand faded rose and ochre palaces at the edge of green water and close on domes and a brick bell tower.'),
  'niagara-plunge': scenery('rocks', '#94954f', '#3f5260', '#ffd08a', '#f2ffff',
    'Burn the maples red and gold beside grey lock walls, then curve a wall of white water across the sky.'),
  'grand-canyon': scenery('mesas', '#b5603f', '#54303a', '#ffc98c', '#fff0cc',
    'Step the walls in cream, rust and dark schist, and stack temple after temple into the evening haze.'),
  'hoover-run': scenery('mesas', '#c1693f', '#5b3328', '#ffd29a', '#fff0c4',
    'Wall the river in banded red rock until the lake opens and the pale curve of the dam cuts the sky.'),
  'glacier-bay': scenery('glacier', '#6f8f86', '#2c4a5a', '#ffd9b8', '#fff0dc',
    'Raise dark spruce slopes to rose snowfields and close the fjord with a blue wall of ice.'),
  'fuji-bay': scenery('viaduct', '#8fae6c', '#4b6158', '#ffc4d6', '#fff4ea',
    'Trade glass towers for blossom hills and hold the white cone of Fuji over the last straight.'),
  'dragon-wall': scenery('rocks', '#7d9a62', '#3f5648', '#ffe0a2', '#fff3cf',
    'Fade limestone towers into gold mist, then draw the Wall along every ridge to the gate.'),
  'pearl-lagoon': scenery('palms', '#ffe4ac', '#227152', '#ffac68', '#d9ffff',
    'Lead from sandbars through dark columns to a sunlit palm delta.'),
  'neon-strait': scenery('cranes', '#624878', '#201937', '#ff72bf', '#68ffff',
    'Alternate violet port towers and blue beacon lanes around a dark central breakwater.'),
  'ember-traverse': scenery('basalt', '#775048', '#352933', '#ef852d', '#fff5ba',
    'Lift the river above the flats twice, cooling the banks to green below each drop.'),
  'polar-passage': scenery('glacier', '#78c4de', '#27557f', '#f7d3f4', '#daffec',
    'Separate the outposts with cyan ice, rose beacon lights and a mint glacier wall.'),
  'mango-bay': scenery('palms', '#e7ad70', '#254757', '#ff9163', '#fff1bd',
    'Group leaning palms over scalloped sandbars and rim the fronds in sunset orange.'),
  'blue-rift': scenery('glacier', '#92cfe4', '#264470', '#d5fffa', '#bbffff',
    'Stack sheer ice shelves above dark blue fissures with narrow sunlit lips.'),
  'ion-quay': scenery('cranes', '#424066', '#181831', '#ff55ba', '#4feaff',
    'Step gantry cranes behind container stacks and break neon reflections into short dashes.'),
  'squall-line': scenery('lighthouse', '#576575', '#202f45', '#ffcd78', '#cedeea',
    'Isolate a warm steady beacon on a distant reef against layered rain curtains.'),
  'copper-cut': scenery('mesas', '#bd633c', '#673849', '#ffcd85', '#ffe7ab',
    'Alternate striated sandstone buttresses with recessed gullies and cap them in gold.'),
  'tokyo-daybreak': scenery('viaduct', '#897e95', '#494465', '#ffad90', '#ffe1cf',
    'Repeat slender rail piers across the far bay and fade apartment blocks into peach haze.'),
  'ember-falls': scenery('basalt', '#525054', '#243337', '#adc858', '#efffcd',
    'Step moss-capped basalt columns down into ribbons of spray below the spillway.'),
  'polar-relay': scenery('antennae', '#6989af', '#302b59', '#fa93cd', '#9ff9ff',
    'Frame the relay masts with tapered ice needles and tint their upper facets rose.')
}

export function sceneryForTrack(track) {
  const id = typeof track === 'string' ? track : track?.id
  return typeof id === 'string' && Object.hasOwn(TRACK_SCENERY, id)
    ? TRACK_SCENERY[id] : DEFAULT_SCENERY
}
