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

// Standing-start seconds, rounded from Track.length / pace + 3.
export const TIME_TARGETS = {
  // Standing-start sprints at roughly 43, 35 and 28 m/s.
  'hoover-run': { gold: 146, silver: 179, bronze: 224 },
  'glacier-bay': { gold: 160, silver: 197, bronze: 246 },
  'fuji-bay': { gold: 133, silver: 163, bronze: 204 },
  'dragon-wall': { gold: 171, silver: 210, bronze: 262 },
  'pearl-lagoon': { gold: 120, silver: 148, bronze: 185 },
  'neon-strait': { gold: 150, silver: 184, bronze: 230 },
  'ember-traverse': { gold: 182, silver: 223, bronze: 279 },
  'polar-passage': { gold: 233, silver: 286, bronze: 358 },
  'mango-bay': { gold: 38, silver: 46, bronze: 58 },
  'blue-rift': { gold: 47, silver: 58, bronze: 73 },
  'ion-quay': { gold: 47, silver: 57, bronze: 72 },
  'squall-line': { gold: 59, silver: 73, bronze: 92 },
  'copper-cut': { gold: 52, silver: 64, bronze: 80 },
  'tokyo-daybreak': { gold: 52, silver: 64, bronze: 81 }
}

export function medalForTime(trackId, timeSec) {
  if (!Object.hasOwn(TIME_TARGETS, trackId) || !Number.isFinite(timeSec) || timeSec <= 0) return null
  return ['gold', 'silver', 'bronze'].find(m => timeSec <= TIME_TARGETS[trackId][m]) ?? null
}
