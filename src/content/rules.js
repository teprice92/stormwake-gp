export const RULESETS = [
  {
    id: 'arcade', name: 'Arcade', laps: 3,
    boost: { startAmount: 40, drainPerSec: 20, speedMult: 1.45,
      pickupAmount: 0.50, pickupSpacing: 120, pickupRespawnSec: 2.2 },
    rubberBand: 0.45, collisions: true, aiCount: 4
  },
  {
    id: 'hurricane', name: 'Hurricane', laps: 5,
    boost: { startAmount: 0, drainPerSec: 32, speedMult: 1.85,
      pickupAmount: 0.55, pickupSpacing: 85, pickupRespawnSec: 1.5 },
    rubberBand: 0, collisions: true, aiCount: 6
  },
  {
    id: 'chill', name: 'Chill Cruise', laps: 2,
    boost: { startAmount: 100, drainPerSec: 9, speedMult: 1.2,
      pickupAmount: 0.35, pickupSpacing: 125, pickupRespawnSec: 2.5 },
    rubberBand: 0, collisions: false, aiCount: 0
  },
  {
    id: 'boost-brawl', name: 'Boost Brawl', laps: 3,
    boost: { startAmount: 100, drainPerSec: 11.5, speedMult: 1.7,
      pickupAmount: 0.60, pickupSpacing: 85, pickupRespawnSec: 1.2 },
    rubberBand: .95, collisions: true, aiCount: 6
  },
  {
    id: 'endurance', name: 'Endurance', laps: 8,
    boost: { startAmount: 10, drainPerSec: 29, speedMult: 1.4,
      pickupAmount: 0.45, pickupSpacing: 140, pickupRespawnSec: 2.6 },
    rubberBand: .1, collisions: true, aiCount: 4
  },
  {
    id: 'ring-master', name: 'Ring Master', mode: 'ring-master', laps: 3,
    scoring: { pointsPerRing: 100, centerBonus: 50, streakBonus: 25,
      raisedRingBonus: 75, tieBreak: 'finish-time' },
    boost: { startAmount: 0, drainPerSec: 20, speedMult: 1.45,
      pickupAmount: .50, pickupSpacing: 120, pickupRespawnSec: 2.2 },
    rubberBand: .45, collisions: true, aiCount: 4
  }
]

/** AI difficulty multipliers, keyed by difficulty id. Normal = 1 across the board. */
export const AI_DIFFICULTIES = {
  easy: { reaction: 1.4, lineAccuracy: 0.8, pickupAggression: 0.7, rubberBand: 1.3 },
  normal: { reaction: 1, lineAccuracy: 1, pickupAggression: 1, rubberBand: 1 },
  hard: { reaction: 0.6, lineAccuracy: 1.15, pickupAggression: 1.3, rubberBand: 0.6 },
}
export const aiDifficulty = (rules) => AI_DIFFICULTIES[rules?.difficulty] || { reaction: 1, lineAccuracy: 1, pickupAggression: 1, rubberBand: 1 }

// Standalone solo mode, outside the multiplayer rules menu.
export const TIME_TRIAL = {
  id: 'time-trial', mode: 'time-trial', name: 'Time Trial', laps: 1,
  boost: { startAmount: 0, drainPerSec: 20, speedMult: 1.45,
    pickupAmount: .50, pickupSpacing: 120, pickupRespawnSec: 2.2 },
  rubberBand: 0, collisions: false, aiCount: 0
}

// Seconds from a standing start, measured with tools/medal-sim.mjs since v0.25, not worked out from the length: a course's falls, bends and hidden
// path count for more. Gold: what half of the ten boats can do when driven as well as the script knows how. Silver: 10% more, about a clean
// run on the main course. Bronze: 35% more, for getting round. Old, new and why: docs/V025-MEDALS-PERF.md.
export const TIME_TARGETS = {
  'black-sand': { gold: 103, silver: 113, bronze: 139 },
  'kilauea-coast': { gold: 96, silver: 106, bronze: 130 },
  'sydney-harbour': { gold: 95, silver: 105, bronze: 128 },
  'geiranger-run': { gold: 106, silver: 117, bronze: 143 },
  'seine-royale': { gold: 85, silver: 94, bronze: 115 },
  'canal-grande': { gold: 84, silver: 92, bronze: 113 },
  'niagara-plunge': { gold: 96, silver: 106, bronze: 130 },
  'grand-canyon': { gold: 102, silver: 112, bronze: 138 },
  'hoover-run': { gold: 92, silver: 101, bronze: 124 },
  'glacier-bay': { gold: 95, silver: 105, bronze: 128 },
  'fuji-bay': { gold: 86, silver: 95, bronze: 116 },
  'dragon-wall': { gold: 105, silver: 116, bronze: 142 },
  'pearl-lagoon': { gold: 80, silver: 88, bronze: 108 },
  'neon-strait': { gold: 95, silver: 105, bronze: 128 },
  'ember-traverse': { gold: 114, silver: 125, bronze: 154 },
  'polar-passage': { gold: 143, silver: 157, bronze: 193 },
  'mango-bay': { gold: 33, silver: 36, bronze: 45 },
  'blue-rift': { gold: 44, silver: 48, bronze: 59 },
  'ion-quay': { gold: 41, silver: 45, bronze: 55 },
  'squall-line': { gold: 49, silver: 54, bronze: 66 },
  'copper-cut': { gold: 43, silver: 47, bronze: 58 },
  'tokyo-daybreak': { gold: 45, silver: 50, bronze: 61 }
}

export function medalForTime(trackId, timeSec) {
  if (!Object.hasOwn(TIME_TARGETS, trackId) || !Number.isFinite(timeSec) || timeSec <= 0) return null
  return ['gold', 'silver', 'bronze'].find(m => timeSec <= TIME_TARGETS[trackId][m]) ?? null
}
