export const BOATS = [
  {
    id: 'skipper', name: 'Skipper', description: 'A balanced twin hull for learning the racing line.',
    colors: { hull: '#ff592e', accent: '#fff3cb' }, hull: 'catamaran',
    transform: { character: 'Balanced twin drive', stages: [
      { part: 'foils', duration: .45 }, { part: 'intakes', duration: .35 }, { part: 'jets', duration: .5 }
    ] },
    stats: { topSpeed: .7, accel: .72, handling: .76, boost: .68, weight: .54 }
  },
  {
    id: 'needle', name: 'Needle', description: 'Cuts tight apexes and snaps back up to speed.',
    colors: { hull: '#04d6ac', accent: '#102546' }, hull: 'mono',
    transform: { character: 'Precision cutter', stages: [
      { part: 'tabs', duration: .2 }, { part: 'nozzle', duration: .32 }, { part: 'vents', duration: .18 }
    ] },
    stats: { topSpeed: .54, accel: .9, handling: .98, boost: .48, weight: .24 }
  },
  {
    id: 'halide', name: 'Halide', description: 'Leave room to turn after a blistering straight.',
    colors: { hull: '#efefff', accent: '#4635fe' }, hull: 'hydro',
    transform: { character: 'Straight-line turbine', stages: [
      { part: 'intakes', duration: .45 }, { part: 'foils', duration: .5 }, { part: 'wings', duration: .65 }
    ] },
    stats: { topSpeed: 1, accel: .52, handling: .4, boost: .77, weight: .42 }
  },
  {
    id: 'ballast', name: 'Ballast', description: 'A heavy offshore bruiser with a long windup.',
    colors: { hull: '#273142', accent: '#ffbf13' }, hull: 'mono',
    transform: { character: 'Armored offshore diesel', stages: [
      { part: 'vents', duration: .55 }, { part: 'tabs', duration: .75 }, { part: 'stacks', duration: .8 }
    ] },
    stats: { topSpeed: .84, accel: .42, handling: .55, boost: .81, weight: 1 }
  },
  {
    id: 'afterglow', name: 'Afterglow', description: 'Built to drink boost pickups and light up the straights.',
    colors: { hull: '#921fdb', accent: '#ff7192' }, hull: 'catamaran',
    transform: { character: 'Neon pulse', stages: [
      { part: 'vents', duration: .35 }, { part: 'jets', duration: .5 }, { part: 'rails', duration: .45 }
    ] },
    stats: { topSpeed: .61, accel: .65, handling: .67, boost: 1, weight: .69 }
  },
  {
    id: 'mayfly', name: 'Mayfly', description: 'A featherweight sprinter built for quick starts.',
    colors: { hull: '#bcff24', accent: '#003d52' }, hull: 'hydro',
    transform: { character: 'Spring-loaded skimmer', stages: [
      { part: 'foils', duration: .18 }, { part: 'tabs', duration: .16 }, { part: 'jets', duration: .26 }
    ] },
    stats: { topSpeed: .73, accel: 1, handling: .82, boost: .35, weight: .12 }
  },
  {
    id: 'salt-shaker', name: 'Salt Shaker', description: 'A heavy twin hull with long legs. Start turning early.',
    colors: { hull: '#eee8d6', accent: '#cb3823' }, hull: 'catamaran',
    transform: { character: 'Heavy twin diesel', stages: [
      { part: 'intakes', duration: .65 }, { part: 'stacks', duration: .8 }, { part: 'tabs', duration: .45 }
    ] },
    stats: { topSpeed: .95, accel: .47, handling: .38, boost: .68, weight: .93 }
  },
  {
    id: 'sidewinder', name: 'Sidewinder', description: 'Carves canyon bends on a dime but runs out of steam on the flats.',
    colors: { hull: '#b54418', accent: '#83ffe2' }, hull: 'mono',
    transform: { character: 'Agile river carver', stages: [
      { part: 'fins', duration: .25 }, { part: 'tabs', duration: .22 }, { part: 'nozzle', duration: .38 }
    ] },
    stats: { topSpeed: .49, accel: .86, handling: 1, boost: .58, weight: .52 }
  },
  {
    id: 'pocket-comet', name: 'Pocket Comet', description: 'Slow off the line until the booster lights up this tiny hydro.',
    colors: { hull: '#261344', accent: '#ffda68' }, hull: 'hydro',
    transform: { character: 'Sleek microjet', stages: [
      { part: 'vents', duration: .22 }, { part: 'intakes', duration: .33 }, { part: 'nozzle', duration: .55 }
    ] },
    stats: { topSpeed: .81, accel: .34, handling: .76, boost: .97, weight: .19 }
  },
  {
    id: 'tug-life', name: 'Tug Life', description: 'A chunky harbor tug with a wicked launch and a very short top gear.',
    colors: { hull: '#00665d', accent: '#ffae65' }, hull: 'mono',
    transform: { character: 'Heavy industrial', stages: [
      { part: 'stacks', duration: .9 }, { part: 'vents', duration: .55 }, { part: 'paddles', duration: .75 }
    ] },
    stats: { topSpeed: .53, accel: .98, handling: .59, boost: .73, weight: .88 }
  }
]
