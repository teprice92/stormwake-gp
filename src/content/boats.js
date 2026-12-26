export const BOATS = [
  {
    id: 'skipper', name: 'Skipper', description: 'A balanced twin hull for learning the racing line.',
    colors: { hull: '#ff592e', accent: '#fff3cb' }, hull: 'catamaran',
    skins: [
      { id: 'dockside-dash', name: 'Dockside Dash', cost: 3, colors: { hull: '#153880', accent: '#70ffef' }, pattern: 'stripes' },
      { id: 'pink-squall', name: 'Pink Squall', cost: 8, colors: { hull: '#ff90cd', accent: '#3a124c' }, pattern: 'wave' }
    ],
    transform: { character: 'Balanced twin drive', stages: [
      { part: 'foils', duration: .45 }, { part: 'intakes', duration: .35 }, { part: 'jets', duration: .5 }
    ] },
    stats: { topSpeed: .7, accel: .72, handling: .76, boost: .68, weight: .54 }
  },
  {
    id: 'needle', name: 'Needle', description: 'Cuts tight apexes and snaps back up to speed.',
    colors: { hull: '#04d6ac', accent: '#102546' }, hull: 'mono',
    skins: [
      { id: 'lemon-stitch', name: 'Lemon Stitch', cost: 4, colors: { hull: '#ffe34b', accent: '#431448' }, pattern: 'stripes' },
      { id: 'hot-hem', name: 'Hot Hem', cost: 9, colors: { hull: '#970040', accent: '#fff297' }, pattern: 'flames' }
    ],
    transform: { character: 'Precision cutter', stages: [
      { part: 'tabs', duration: .2 }, { part: 'nozzle', duration: .32 }, { part: 'vents', duration: .18 }
    ] },
    stats: { topSpeed: .54, accel: .9, handling: .98, boost: .48, weight: .24 }
  },
  {
    id: 'halide', name: 'Halide', description: 'Leave room to turn after a blistering straight.',
    colors: { hull: '#efefff', accent: '#4635fe' }, hull: 'hydro',
    skins: [
      { id: 'arc-flash', name: 'Arc Flash', cost: 5, colors: { hull: '#142344', accent: '#beff38' }, pattern: 'stripes' },
      { id: 'ember-glass', name: 'Ember Glass', cost: 10, colors: { hull: '#ff6329', accent: '#280c33' }, pattern: 'flames' }
    ],
    transform: { character: 'Straight-line turbine', stages: [
      { part: 'intakes', duration: .45 }, { part: 'foils', duration: .5 }, { part: 'wings', duration: .65 }
    ] },
    stats: { topSpeed: 1, accel: .52, handling: .4, boost: .77, weight: .42 }
  },
  {
    id: 'ballast', name: 'Ballast', description: 'A heavy offshore bruiser with a long windup.',
    colors: { hull: '#273142', accent: '#ffbf13' }, hull: 'mono',
    skins: [
      { id: 'foam-freight', name: 'Foam Freight', cost: 4, colors: { hull: '#65ffdf', accent: '#17203c' }, pattern: 'wave' },
      { id: 'kiln-run', name: 'Kiln Run', cost: 8, colors: { hull: '#a91616', accent: '#fff6ac' }, pattern: 'checker' }
    ],
    transform: { character: 'Armored offshore diesel', stages: [
      { part: 'vents', duration: .55 }, { part: 'tabs', duration: .75 }, { part: 'stacks', duration: .8 }
    ] },
    stats: { topSpeed: .84, accel: .42, handling: .55, boost: .81, weight: 1 }
  },
  {
    id: 'afterglow', name: 'Afterglow', description: 'Built to drink boost pickups and light up the straights.',
    colors: { hull: '#921fdb', accent: '#ff7192' }, hull: 'catamaran',
    skins: [
      { id: 'first-light', name: 'First Light', cost: 3, colors: { hull: '#ffcb56', accent: '#4c1033' }, pattern: 'stripes' },
      { id: 'midnight-surge', name: 'Midnight Surge', cost: 10, colors: { hull: '#092850', accent: '#25fff1' }, pattern: 'wave' }
    ],
    transform: { character: 'Neon pulse', stages: [
      { part: 'vents', duration: .35 }, { part: 'jets', duration: .5 }, { part: 'rails', duration: .45 }
    ] },
    stats: { topSpeed: .61, accel: .65, handling: .67, boost: 1, weight: .69 }
  },
  {
    id: 'mayfly', name: 'Mayfly', description: 'A featherweight sprinter built for quick starts.',
    colors: { hull: '#bcff24', accent: '#003d52' }, hull: 'hydro',
    skins: [
      { id: 'pond-skater', name: 'Pond Skater', cost: 4, colors: { hull: '#51269b', accent: '#ffe799' }, pattern: 'wave' },
      { id: 'match-wing', name: 'Match Wing', cost: 7, colors: { hull: '#ff94ad', accent: '#351131' }, pattern: 'flames' }
    ],
    transform: { character: 'Spring-loaded skimmer', stages: [
      { part: 'foils', duration: .18 }, { part: 'tabs', duration: .16 }, { part: 'jets', duration: .26 }
    ] },
    stats: { topSpeed: .73, accel: 1, handling: .82, boost: .35, weight: .12 }
  },
  {
    id: 'salt-shaker', name: 'Salt Shaker', description: 'A heavy twin hull with long legs. Start turning early.',
    colors: { hull: '#eee8d6', accent: '#cb3823' }, hull: 'catamaran',
    skins: [
      { id: 'brine-line', name: 'Brine Line', cost: 5, colors: { hull: '#003e61', accent: '#86ff72' }, pattern: 'stripes' },
      { id: 'pepper-mill', name: 'Pepper Mill', cost: 9, colors: { hull: '#411834', accent: '#ffc259' }, pattern: 'checker' }
    ],
    transform: { character: 'Heavy twin diesel', stages: [
      { part: 'intakes', duration: .65 }, { part: 'stacks', duration: .8 }, { part: 'tabs', duration: .45 }
    ] },
    stats: { topSpeed: .95, accel: .47, handling: .38, boost: .68, weight: .93 }
  },
  {
    id: 'sidewinder', name: 'Sidewinder', description: 'Carves canyon bends on a dime but runs out of steam on the flats.',
    colors: { hull: '#b54418', accent: '#83ffe2' }, hull: 'mono',
    skins: [
      { id: 'dune-dice', name: 'Dune Dice', cost: 3, colors: { hull: '#ffd964', accent: '#211738' }, pattern: 'checker' },
      { id: 'violet-venom', name: 'Violet Venom', cost: 8, colors: { hull: '#4913a3', accent: '#92ffdf' }, pattern: 'flames' }
    ],
    transform: { character: 'Agile river carver', stages: [
      { part: 'fins', duration: .25 }, { part: 'tabs', duration: .22 }, { part: 'nozzle', duration: .38 }
    ] },
    stats: { topSpeed: .49, accel: .86, handling: 1, boost: .58, weight: .52 }
  },
  {
    id: 'pocket-comet', name: 'Pocket Comet', description: 'Slow off the line until the booster lights up this tiny hydro.',
    colors: { hull: '#261344', accent: '#ffda68' }, hull: 'hydro',
    skins: [
      { id: 'frost-tail', name: 'Frost Tail', cost: 4, colors: { hull: '#84edff', accent: '#362169' }, pattern: 'wave' },
      { id: 'cherry-orbit', name: 'Cherry Orbit', cost: 9, colors: { hull: '#b00035', accent: '#fff8cf' }, pattern: 'checker' }
    ],
    transform: { character: 'Sleek microjet', stages: [
      { part: 'vents', duration: .22 }, { part: 'intakes', duration: .33 }, { part: 'nozzle', duration: .55 }
    ] },
    stats: { topSpeed: .81, accel: .34, handling: .76, boost: .97, weight: .19 }
  },
  {
    id: 'tug-life', name: 'Tug Life', description: 'A chunky harbor tug with a wicked launch and a very short top gear.',
    colors: { hull: '#00665d', accent: '#ffae65' }, hull: 'mono',
    skins: [
      { id: 'wharf-wager', name: 'Wharf Wager', cost: 5, colors: { hull: '#ffac34', accent: '#251838' }, pattern: 'checker' },
      { id: 'boiler-bloom', name: 'Boiler Bloom', cost: 7, colors: { hull: '#63134e', accent: '#dbff51' }, pattern: 'flames' }
    ],
    transform: { character: 'Heavy industrial', stages: [
      { part: 'stacks', duration: .9 }, { part: 'vents', duration: .55 }, { part: 'paddles', duration: .75 }
    ] },
    stats: { topSpeed: .53, accel: .98, handling: .59, boost: .73, weight: .88 }
  }
]

// Render-only multipliers relative to the stock mesh for boat.hull.
function visual(beam, freeboard, canopy, drive, pattern, rocketAccent, rivalId = null) {
  return { beam, freeboard, canopy, drive, pattern, rocketAccent, rivalId }
}

export const DEFAULT_BOAT_VISUAL = visual(1, 1, 'bubble', 'single', 'stripes', '#80efff')
export const BOAT_VISUALS = {
  skipper:        visual(1, 1, 'bubble', 'twin', 'stripes', '#5bffff'),
  needle:         visual(.82, .84, 'wedge', 'single', 'wave', '#eaff60'),
  halide:         visual(1.12, .74, 'wedge', 'single', 'stripes', '#ff66ec'),
  ballast:        visual(1.15, 1.24, 'cab', 'stacks', 'checker', '#ff7026'),
  afterglow:      visual(.95, .88, 'bubble', 'twin', 'wave', '#58ffef'),
  mayfly:         visual(.91, .78, 'bubble', 'twin', 'checker', '#fff783'),
  'salt-shaker':  visual(1.09, 1.18, 'cab', 'twin', 'stripes', '#ffab35'),
  sidewinder:     visual(.88, .94, 'bubble', 'single', 'flames', '#5acbff'),
  'pocket-comet': visual(.85, .82, 'wedge', 'single', 'flames', '#ff589a'),
  'tug-life':     visual(1.24, 1.38, 'cab', 'stacks', 'wave', '#fff094'),

  'day-ticket':   visual(1.04, 1.14, 'cab', 'twin', 'wave', '#9affdf', 'nia-bell'),
  'deep-sample':  visual(1.18, 1.32, 'cab', 'stacks', 'stripes', '#8ebaff', 'oren-pike'),
  'rush-fee':     visual(.94, .76, 'wedge', 'twin', 'checker', '#ff5be0', 'kit-tran'),
  lampwick:       visual(1.06, 1.16, 'cab', 'single', 'stripes', '#ffb143', 'alma-reyes'),
  'hot-rivet':    visual(1.16, 1.22, 'cab', 'stacks', 'flames', '#ff6032', 'bram-holt'),
  coda:           visual(1.08, .72, 'bubble', 'single', 'wave', '#bb99ff', 'emi-mori')
}

export function visualForBoat(boat) {
  const id = typeof boat === 'string' ? boat : boat?.id
  return typeof id === 'string' && Object.hasOwn(BOAT_VISUALS, id)
    ? BOAT_VISUALS[id] : DEFAULT_BOAT_VISUAL
}
