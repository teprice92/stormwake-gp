// TEMPORARY fallback content, used only when a src/content/ module fails to load.
export const TRACKS = [
  {
    id: 'stub-sunset-bay', name: 'Sunset Bay (stub)', description: 'Placeholder tropical loop.',
    theme: { sky: '#3b5fa8', water: '#0f7f93', fog: '#ff9a62', sun: '#ffd08a', waveAmp: 0.9, waveSpeed: 1 },
    spline: [[0, -240], [150, -250], [290, -170], [310, -20], [210, 70], [230, 200], [120, 290], [-40, 250], [-90, 120], [-220, 90], [-310, -30], [-260, -180], [-130, -240]],
    width: 42, lapsDefault: 3,
    props: [
      { type: 'ramp', t: 0.08, offset: 0.1, scale: 1 }, { type: 'arch', t: 0.17, offset: 0, scale: 1.4 },
      { type: 'buoy', t: 0.24, offset: -0.3, scale: 1 }, { type: 'buoy', t: 0.27, offset: 0.3, scale: 1 },
      { type: 'rock', t: 0.36, offset: 0.2, scale: 1 }, { type: 'ramp', t: 0.47, offset: -0.2, scale: 1.1 },
      { type: 'rock', t: 0.6, offset: -0.5, scale: 1.2 }, { type: 'buoy', t: 0.68, offset: 0, scale: 1 },
      { type: 'arch', t: 0.78, offset: 0.1, scale: 1.2 }, { type: 'ramp', t: 0.88, offset: 0, scale: 1.2 },
    ],
  },
  {
    id: 'stub-fjord', name: 'Arctic Fjord (stub)', description: 'Placeholder icy circuit.',
    theme: { sky: '#5f9ccf', water: '#1d5675', fog: '#cfe3ee', sun: '#fff4dc', waveAmp: 1.4, waveSpeed: 1.1 },
    spline: [[0, -300], [180, -280], [260, -140], [180, 0], [260, 140], [180, 290], [0, 320], [-140, 240], [-110, 80], [-240, -20], [-260, -190], [-140, -290]],
    width: 40, lapsDefault: 3,
    props: [
      { type: 'ramp', t: 0.12, offset: 0, scale: 1.2 }, { type: 'rock', t: 0.3, offset: 0.4, scale: 1.3 },
      { type: 'rock', t: 0.42, offset: -0.4, scale: 1.1 }, { type: 'arch', t: 0.52, offset: 0, scale: 1.4 },
      { type: 'ramp', t: 0.9, offset: 0.2, scale: 1 },
    ],
  },
];
export const BOATS = [
  { id: 'stub-mono', name: 'Razorfin', description: 'Balanced mono-hull.', hull: 'mono', colors: { hull: '#e8ecf2', accent: '#ff5a1f' }, stats: { topSpeed: 0.6, accel: 0.6, handling: 0.6, boost: 0.5, weight: 0.5 } },
  { id: 'stub-cat', name: 'Twin Fang', description: 'Quick, planted catamaran.', hull: 'catamaran', colors: { hull: '#1746d1', accent: '#ffd21f' }, stats: { topSpeed: 0.7, accel: 0.5, handling: 0.7, boost: 0.5, weight: 0.6 } },
  { id: 'stub-hydro', name: 'Skylance', description: 'Loose, very fast hydroplane.', hull: 'hydro', colors: { hull: '#c8102e', accent: '#ffffff' }, stats: { topSpeed: 0.95, accel: 0.7, handling: 0.35, boost: 0.8, weight: 0.25 } },
];
export const RULESETS = [
  { id: 'stub-arcade', name: 'Arcade', laps: 3, boost: { startAmount: 0, drainPerSec: 21.5, speedMult: 1.4, pickupAmount: 0.45, pickupSpacing: 120, pickupRespawnSec: 2.2 }, rubberBand: 0.5, collisions: true, aiCount: 5 },
  { id: 'stub-duel', name: 'Duel (no AI)', laps: 3, boost: { startAmount: 0, drainPerSec: 21.5, speedMult: 1.4, pickupAmount: 0.45, pickupSpacing: 120, pickupRespawnSec: 2.2 }, rubberBand: 0, collisions: true, aiCount: 0 },
];

// Stands in for src/content/rivals.js, on the shipped tracks. The format is described at `rivalsFrom` in rivals.js.
const stages = (character, ...list) => ({ character, stages: list.map(([part, duration]) => ({ part, duration })) });
export const RIVALS = [
  {
    id: 'mako-sol', name: 'Mako Sol', title: 'The Tidebreaker', trackId: 'mango-bay', bio: 'Grew up on this bay and never lifts for a bend.',
    lines: { intro: 'My bay. My current. Try to keep up.', win: 'The tide always comes back in.', lose: 'Take the Sunfang. You earned the salt on it.' },
    look: { paint: 'scales', trim: ['edge', 'tusks', 'crest'], emblem: 'fang' },
    driver: { pace: 0.98, corner: 0.05, line: 0.75, boost: 0.6, dare: 0.1, block: 0.2, storm: 0.2, nerve: 0.55, start: 0.3 },
    boat: { id: 'sunfang', name: 'Sunfang', description: 'A tusked twin hull that carves long bends flat out.', hull: 'catamaran', colors: { hull: '#00736f', accent: '#ffb52e' },
      transform: stages('Tidal predator', ['foils', 0.4], ['fins', 0.35], ['jets', 0.5]), stats: { topSpeed: 0.72, accel: 0.7, handling: 0.86, boost: 0.64, weight: 0.5 } },
  },
  {
    id: 'isolde-frost', name: 'Isolde Frost', title: 'The Icebreaker', trackId: 'blue-rift', bio: 'Slow to start, impossible to push aside.',
    lines: { intro: 'Ice does not move over for anyone.', win: 'Come back when you have thawed.', lose: 'So something can crack it after all.' },
    look: { paint: 'claws', trim: ['armour', 'jaws', 'arch'], emblem: 'hex' },
    driver: { pace: 1, corner: 0, line: 0.6, boost: 0.75, dare: 0.05, block: 0.75, storm: 0.6, nerve: 0.7, start: 0 },
    boat: { id: 'glacier-jaw', name: 'Glacier Jaw', description: 'Armour, teeth and a very long memory. Give it room to wind up.', hull: 'mono', colors: { hull: '#c9e4f2', accent: '#1766ff' },
      transform: stages('Armoured icebreaker', ['vents', 0.45], ['tabs', 0.55], ['stacks', 0.7]), stats: { topSpeed: 0.9, accel: 0.46, handling: 0.6, boost: 0.78, weight: 0.96 } },
  },
  {
    id: 'volt-vesper', name: 'Volt Vesper', title: 'The Live Wire', trackId: 'ion-quay', bio: 'All boost, no brakes. Panics when somebody sits in the wake.',
    lines: { intro: 'Hope you brought a fuse.', win: 'Lights out, sweetheart.', lose: 'Fine. Keep the Overload. Mind the wiring.' },
    look: { paint: 'circuit', trim: ['edge', 'pods', 'blades'], emblem: 'bolt' },
    driver: { pace: 1.02, corner: 0.06, line: 0.6, boost: 1, dare: 0.1, block: 0, storm: 0.2, nerve: 0.25, start: 1 },
    boat: { id: 'overload', name: 'Overload', description: 'Four turbines and one idea: hold the button.', hull: 'hydro', colors: { hull: '#3a1277', accent: '#19f0ff' },
      transform: stages('Quad turbine', ['intakes', 0.35], ['rails', 0.45], ['jets', 0.5]), stats: { topSpeed: 0.86, accel: 0.74, handling: 0.46, boost: 0.98, weight: 0.4 } },
  },
  {
    id: 'gale-harrow', name: 'Gale Harrow', title: 'The Storm Warden', trackId: 'squall-line', bio: 'Drives the storm as if it were flat water.',
    lines: { intro: 'Hear that? That is my engine warming up.', win: 'The storm keeps what it takes.', lose: 'You rode it out. Few do.' },
    look: { paint: 'storm', trim: ['edge', 'lance', 'crest', 'blades'], emblem: 'storm' },
    driver: { pace: 0.9, corner: -0.03, line: 0.5, boost: 0.5, dare: 0.15, block: 0.3, storm: 0.8, nerve: 0.4, start: 0.4 },
    boat: { id: 'thunderhead', name: 'Thunderhead', description: 'Built for weather. It stays planted when the sea stands up.', hull: 'mono', colors: { hull: '#1d2b4d', accent: '#8fd8ff' },
      transform: stages('Storm lancer', ['tabs', 0.3], ['wings', 0.6], ['nozzle', 0.5]), stats: { topSpeed: 0.82, accel: 0.62, handling: 0.74, boost: 0.72, weight: 0.8 } },
  },
  {
    id: 'rusty-maddox', name: 'Rusty Maddox', title: 'The Wrecker', trackId: 'copper-cut', bio: 'Knows every hidden cut in the canyon and will put you into one.',
    lines: { intro: 'Mind the paint. Yours, I mean.', win: 'One more for the scrap pile.', lose: 'She is dented, she is loud, she is yours.' },
    look: { paint: 'hazard', trim: ['armour', 'pods', 'arch'], emblem: 'gear' },
    driver: { pace: 1.02, corner: 0.03, line: 0.55, boost: 0.8, dare: 0.4, block: 0.9, storm: 0.4, nerve: 0.65, start: 0.6 },
    boat: { id: 'scrap-baron', name: 'Scrap Baron', description: 'Plate steel, side jets and no manners. Wins every shoving match.', hull: 'catamaran', colors: { hull: '#7a3413', accent: '#ffc61a' },
      transform: stages('Salvage bruiser', ['intakes', 0.55], ['stacks', 0.7], ['tabs', 0.4]), stats: { topSpeed: 0.68, accel: 0.84, handling: 0.56, boost: 0.7, weight: 1 } },
  },
  {
    id: 'kage', name: 'Kage', title: 'The Last Light', trackId: 'tokyo-daybreak', bio: 'Perfect lines, perfect calm. Saves the best for the final lap.',
    lines: { intro: '...', win: 'You were loud.', lose: 'Good. Take the Night Heron before the sun is up.' },
    look: { paint: 'claws', trim: ['edge', 'lance', 'tusks', 'blades'], emblem: 'eye' },
    driver: { pace: 1.04, corner: 0.09, line: 0.95, boost: 0.95, dare: 0.15, block: 0.35, storm: 0.7, nerve: 1, start: 0.8, finale: 0.03 },
    boat: { id: 'night-heron', name: 'Night Heron', description: 'A black needle that rewards the clean line and punishes everything else.', hull: 'hydro', colors: { hull: '#14161f', accent: '#ff2348' },
      transform: stages('Silent interceptor', ['wings', 0.5], ['foils', 0.35], ['nozzle', 0.5]), stats: { topSpeed: 0.96, accel: 0.66, handling: 0.7, boost: 0.8, weight: 0.3 } },
  },
];
