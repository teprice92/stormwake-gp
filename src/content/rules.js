export const RULESETS = [
  {
    id: 'arcade', name: 'Arcade', laps: 3,
    boost: { startAmount: 40, drainPerSec: 26, speedMult: 1.45,
      pickupAmount: 0.50, pickupSpacing: 75, pickupRespawnSec: 1.2 },
    rubberBand: 0.45, collisions: true, aiCount: 4
  },
  {
    id: 'hurricane', name: 'Hurricane', laps: 5,
    boost: { startAmount: 0, drainPerSec: 42, speedMult: 1.85,
      pickupAmount: 0.55, pickupSpacing: 60, pickupRespawnSec: 0.8 },
    rubberBand: 0, collisions: true, aiCount: 6
  },
  {
    id: 'chill', name: 'Chill Cruise', laps: 2,
    boost: { startAmount: 100, drainPerSec: 12, speedMult: 1.2,
      pickupAmount: 0.35, pickupSpacing: 115, pickupRespawnSec: 2 },
    rubberBand: 0, collisions: false, aiCount: 0
  },
  {
    id: 'boost-brawl', name: 'Boost Brawl', laps: 3,
    boost: { startAmount: 100, drainPerSec: 15, speedMult: 1.7,
      pickupAmount: 0.60, pickupSpacing: 55, pickupRespawnSec: 0.6 },
    rubberBand: .95, collisions: true, aiCount: 6
  },
  {
    id: 'endurance', name: 'Endurance', laps: 8,
    boost: { startAmount: 10, drainPerSec: 38, speedMult: 1.4,
      pickupAmount: 0.45, pickupSpacing: 90, pickupRespawnSec: 1.5 },
    rubberBand: .1, collisions: true, aiCount: 4
  }
]
