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
