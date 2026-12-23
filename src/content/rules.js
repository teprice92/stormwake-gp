export const RULESETS = [
  {
    id: 'arcade', name: 'Arcade', laps: 3,
    boost: { airPerSec: 18, nearMiss: 9, startAmount: 40, drainPerSec: 26, speedMult: 1.45 },
    rubberBand: 0.45, collisions: true, aiCount: 4
  },
  {
    id: 'hurricane', name: 'Hurricane', laps: 5,
    boost: { airPerSec: 36, nearMiss: 22, startAmount: 0, drainPerSec: 42, speedMult: 1.85 },
    rubberBand: 0, collisions: true, aiCount: 6
  },
  {
    id: 'chill', name: 'Chill Cruise', laps: 2,
    boost: { airPerSec: 12, nearMiss: 5, startAmount: 100, drainPerSec: 12, speedMult: 1.2 },
    rubberBand: 0, collisions: false, aiCount: 0
  },
  {
    id: 'boost-brawl', name: 'Boost Brawl', laps: 3,
    boost: { airPerSec: 55, nearMiss: 35, startAmount: 100, drainPerSec: 15, speedMult: 1.7 },
    rubberBand: .95, collisions: true, aiCount: 6
  },
  {
    id: 'endurance', name: 'Endurance', laps: 8,
    boost: { airPerSec: 6, nearMiss: 3, startAmount: 10, drainPerSec: 38, speedMult: 1.4 },
    rubberBand: .1, collisions: true, aiCount: 4
  }
]
