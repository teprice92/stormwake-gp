import { readStore, writeStore } from './customTracks.js';

/** How the AI drives at each difficulty. Everything here is read by ai.js and race.js, nothing else depends on the level.
 *
 *  pace       top speed as a share of the boat's own: [slowest rival, spread across the field]. Never above 1 in total
 *  hold       added to the share of the boat's grip it dares to use in bends
 *  line       0 drifts towards the inside of the next bend, 1 follows the worked-out racing line whenever its meter is full
 *  wander     how far it strays from that line, as a share of its own lane
 *  react      seconds from seeing clear water to lighting the rockets
 *  slew       how fast it changes its mind sideways, m/s
 *  boost      chance that it is in the mood to boost, redrawn every few seconds
 *  smart      picks the pickup worth most to it instead of the nearest, and leaves what it has no room for
 *  dare       chance per lap of a hidden path
 *  start      chance of a rocket start
 *  restraint  how much it holds back on boost when it leads the players
 *  chase      metres: with a human this close behind it leaves most pickups alone
 *  manners    seconds between the ones it takes anyway
 *  ease       rubber band: how much it slows down when ahead of the players, times the ruleset's own
 *  chaseUp    rubber band: how much it speeds up when behind them, likewise
 *  ring       Ring Master only. go: chance that it goes for a ring at all; aim: how far off the middle it may steer, in radii;
 *             hop: chance that it jumps for a raised one with no ramp; path: chance that it takes a hidden path with a ring on it */
export const LEVELS = [
  { id: 'easy', name: 'Easy', blurb: 'Relaxed rivals who brake early and leave you the boost.',
    pace: [0.82, 0.1], hold: -0.06, line: 0, wander: 1.15, react: 0.6, slew: 13, boost: 0.4, smart: false, dare: 0.08, start: 0, restraint: 1.2, chase: 200, manners: 8, ease: 1.4, chaseUp: 0.7, ring: { go: 0.65, aim: 1.1, hop: 0.3, path: 0.25 } },
  { id: 'normal', name: 'Normal', blurb: 'A fair fight. Clean lines, and boost when it suits them.',
    pace: [0.9, 0.1], hold: 0.02, line: 0.4, wander: 0.8, react: 0.2, slew: 16, boost: 0.65, smart: true, dare: 0.16, start: 0.3, restraint: 0.8, chase: 140, manners: 5, ease: 0.85, chaseUp: 1, ring: { go: 0.85, aim: 0.8, hop: 0.6, path: 0.5 } },
  { id: 'hard', name: 'Hard', blurb: 'Racing line, rocket starts, and no waiting for you.',
    pace: [0.98, 0.02], hold: 0.04, line: 0.75, wander: 0.4, react: 0, slew: 16, boost: 0.95, smart: true, dare: 0.16, start: 0.85, restraint: 0.25, chase: 60, manners: 1.5, ease: 0.2, chaseUp: 1.1, ring: { go: 0.98, aim: 0.45, hop: 0.92, path: 0.85 } },
];
export const NORMAL = LEVELS[1];

/** A level by id, or Normal for anything else. */
export const levelOf = (id) => LEVELS.find((l) => l.id === id) || NORMAL;

const KEY = 'stormwake.difficulty';
export const savedLevel = () => levelOf(readStore(KEY)).id;
export const saveLevel = (id) => writeStore(KEY, id);
