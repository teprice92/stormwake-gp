export const RULESETS = [
  {
    id: 'arcade', name: 'Arcade', laps: 3,
    boost: { startAmount: 40, drainPerSec: 26, speedMult: 1.45,
      pickupAmount: 0.30, pickupSpacing: 180, pickupRespawnSec: 5 },
    rubberBand: 0.45, collisions: true, aiCount: 4
  },
  {
    id: 'hurricane', name: 'Hurricane', laps: 5,
    boost: { startAmount: 0, drainPerSec: 42, speedMult: 1.85,
      pickupAmount: 0.40, pickupSpacing: 145, pickupRespawnSec: 4 },
    rubberBand: 0, collisions: true, aiCount: 6
  },
  {
    id: 'chill', name: 'Chill Cruise', laps: 2,
    boost: { startAmount: 100, drainPerSec: 12, speedMult: 1.2,
      pickupAmount: 0.25, pickupSpacing: 200, pickupRespawnSec: 5 },
    rubberBand: 0, collisions: false, aiCount: 0
  },
  {
    id: 'boost-brawl', name: 'Boost Brawl', laps: 3,
    boost: { startAmount: 100, drainPerSec: 15, speedMult: 1.7,
      pickupAmount: 0.50, pickupSpacing: 95, pickupRespawnSec: 2 },
    rubberBand: .95, collisions: true, aiCount: 6
  },
  {
    id: 'endurance', name: 'Endurance', laps: 8,
    boost: { startAmount: 10, drainPerSec: 38, speedMult: 1.4,
      pickupAmount: 0.20, pickupSpacing: 280, pickupRespawnSec: 9 },
    rubberBand: .1, collisions: true, aiCount: 4
  }
]
