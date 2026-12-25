const stages = (character, ...list) => ({ character, stages: list.map(([part, duration]) => ({ part, duration })) });
export const RIVALS = [
  {
    id: 'nia-bell', name: 'Nia Bell', title: 'Ferry Skipper', trackId: 'mango-bay',
    bio: 'Knows every bend by the tilt of a full coffee cup. Crowd her on exit.',
    lines: { intro: 'Last ferry out! Watch your toes.', win: 'Didn’t spill a drop.', lose: 'You get the keys. I get a seat by the window.' },
    look: { paint: 'scales', trim: ['edge', 'tusks', 'crest'], emblem: 'fang' },
    driver: { pace: 0.96, corner: 0.04, line: 0.76, boost: 0.6, dare: 0.08, block: 0.15, storm: 0.2, nerve: 0.48, start: 0.3, finale: 0 },
    boat: {
      id: 'day-ticket', name: 'Day Ticket', description: 'A nimble twin hull with a modest top end. Carry speed through turns.',
      hull: 'catamaran', colors: { hull: '#006257', accent: '#ff7570' },
      transform: stages('Flying ferry', ['foils', 0.4], ['fins', 0.35], ['jets', 0.5]),
      stats: { topSpeed: 0.71, accel: 0.72, handling: 0.87, boost: 0.62, weight: 0.49 }
    }
  },
  {
    id: 'oren-pike', name: 'Oren Pike', title: 'Core Driller', trackId: 'blue-rift',
    bio: 'Takes a while to get moving. Once up to speed he guards the channel.',
    lines: { intro: 'I drilled here in winter. That ice goes down a mile.', win: 'Plenty of room behind me.', lose: 'You found a seam I missed. Keep the rig.' },
    look: { paint: 'claws', trim: ['armour', 'jaws', 'arch'], emblem: 'hex' },
    driver: { pace: 1, corner: 0, line: 0.62, boost: 0.74, dare: 0.04, block: 0.78, storm: 0.64, nerve: 0.72, start: 0, finale: 0 },
    boat: {
      id: 'deep-sample', name: 'Deep Sample', description: 'Heavy plating and long legs. Leave room to accelerate.',
      hull: 'mono', colors: { hull: '#293e65', accent: '#63ffde' },
      transform: stages('Bore rig', ['vents', 0.45], ['tabs', 0.55], ['stacks', 0.7]),
      stats: { topSpeed: 0.89, accel: 0.48, handling: 0.61, boost: 0.79, weight: 0.95 }
    }
  },
  {
    id: 'kit-tran', name: 'Kit Tran', title: 'Night Courier', trackId: 'ion-quay',
    bio: 'First off the line. Checks the mirror too often when chased.',
    lines: { intro: 'Sign here. I’ll fill in the time later.', win: 'Thirty seconds to spare. Want a receipt?', lose: 'You take the next delivery. I need a nap.' },
    look: { paint: 'circuit', trim: ['edge', 'pods', 'blades'], emblem: 'bolt' },
    driver: { pace: 1.02, corner: 0.055, line: 0.64, boost: 0.98, dare: 0.12, block: 0.02, storm: 0.21, nerve: 0.22, start: 1, finale: 0 },
    boat: {
      id: 'rush-fee', name: 'Rush Fee', description: 'Punchy jets on a light hydro. Straighten up before firing.',
      hull: 'hydro', colors: { hull: '#65149b', accent: '#eaff38' },
      transform: stages('Express jets', ['intakes', 0.35], ['rails', 0.45], ['jets', 0.5]),
      stats: { topSpeed: 0.87, accel: 0.76, handling: 0.48, boost: 0.96, weight: 0.38 }
    }
  },
  {
    id: 'alma-reyes', name: 'Alma Reyes', title: 'Buoy Tender', trackId: 'squall-line',
    bio: 'Runs the buoy line through heavy seas but brakes early under pressure.',
    lines: { intro: 'If a light goes out, tell me which one.', win: 'All lights accounted for. Even yours.', lose: 'Nice work. Take the dawn patrol tomorrow?' },
    look: { paint: 'storm', trim: ['edge', 'lance', 'crest', 'blades'], emblem: 'storm' },
    driver: { pace: 0.86, corner: -0.045, line: 0.52, boost: 0.52, dare: 0.14, block: 0.28, storm: 0.86, nerve: 0.38, start: 0.42, finale: 0 },
    boat: {
      id: 'lampwick', name: 'Lampwick', description: 'A steady patrol hull with bright rails and predictable turn-in.',
      hull: 'mono', colors: { hull: '#b83319', accent: '#fff28a' },
      transform: stages('Beacon wings', ['tabs', 0.3], ['wings', 0.6], ['nozzle', 0.5]),
      stats: { topSpeed: 0.81, accel: 0.64, handling: 0.75, boost: 0.73, weight: 0.82 }
    }
  },
  {
    id: 'bram-holt', name: 'Bram Holt', title: 'Bridge Welder', trackId: 'copper-cut',
    bio: 'Cuts corners and shuts doors. Bait him to one side before passing.',
    lines: { intro: 'Built that bridge. Bet I can beat you under it.', win: 'Still got time for lunch.', lose: 'You rattled a weld loose. Here, take my torch.' },
    look: { paint: 'hazard', trim: ['armour', 'pods', 'arch'], emblem: 'gear' },
    driver: { pace: 1.01, corner: 0.025, line: 0.56, boost: 0.8, dare: 0.44, block: 0.88, storm: 0.38, nerve: 0.63, start: 0.58, finale: 0 },
    boat: {
      id: 'hot-rivet', name: 'Hot Rivet', description: 'A quick launch and plenty of ballast. Short on outright speed.',
      hull: 'catamaran', colors: { hull: '#342637', accent: '#ff941b' },
      transform: stages('Forge stacks', ['intakes', 0.55], ['stacks', 0.7], ['tabs', 0.4]),
      stats: { topSpeed: 0.69, accel: 0.86, handling: 0.55, boost: 0.71, weight: 0.99 }
    }
  },
  {
    id: 'emi-mori', name: 'Emi Mori', title: 'First Chair', trackId: 'tokyo-daybreak',
    bio: 'A cellist who holds a precise line and picks up the tempo on the last lap.',
    lines: { intro: 'Two taps on the deck. That’s your cue.', win: 'You came in a beat late.', lose: 'I heard you go by. Beautiful timing.' },
    look: { paint: 'claws', trim: ['edge', 'lance', 'tusks', 'blades'], emblem: 'eye' },
    driver: { pace: 1.035, corner: 0.085, line: 0.96, boost: 0.94, dare: 0.16, block: 0.32, storm: 0.68, nerve: 0.98, start: 0.78, finale: 0.035 },
    boat: {
      id: 'coda', name: 'Coda', description: 'Fast and delicate. A clean apex pays down the straight.',
      hull: 'hydro', colors: { hull: '#230f37', accent: '#ff528e' },
      transform: stages('Concert foils', ['wings', 0.5], ['foils', 0.35], ['nozzle', 0.5]),
      stats: { topSpeed: 0.95, accel: 0.68, handling: 0.71, boost: 0.82, weight: 0.31 }
    }
  },
]
