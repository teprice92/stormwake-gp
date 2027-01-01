// Scripted drivers for time trials, for tools/medal-sim.mjs and the medal tests. What each kind stands for is explained there.
import { Track } from '../src/engine/track.js';
import { Race } from '../src/engine/race.js';
import { Driver } from '../src/engine/ai.js';
import { rng } from '../src/engine/util.js';
import { configureWaves } from '../src/engine/waves.js';
import { resolveTheme } from '../src/engine/content.js';

const DT = 1 / 120, LAG = 0.1, CRAWL = 20;       // physics step; seconds from seeing to steering; m/s: a run slower than this is given up

const BASE = { id: 'trial', pace: [1, 0], react: 0, slew: 16, restraint: 0, manners: 0, chase: 0, ease: 0, chaseUp: 0, dare: 0, start: 0 };
// `smart` picks the best pickup; `keen`: it boosts on every straight instead of saving up for rivals who aren't there.
export const KINDS = {
  casual: { ...BASE, hold: -0.06, line: 0, wander: 1.15, slew: 13, react: 0.5, boost: 0.4, smart: false, keen: false, lag: LAG },
  regular: { ...BASE, hold: 0, line: 0, wander: 1, boost: 0.55, smart: false, keen: true, lag: LAG },
  skilled: { ...BASE, hold: 0.03, line: 0.75, wander: 0.3, boost: 1, smart: true, keen: true, rocket: true, lag: LAG },
};
/** Habits of one try of the best driver. */
export function habits(seed) {
  const r = rng(seed * 7919 + 13);
  return { ...BASE, hold: -0.02 + r() * 0.3, line: r(), wander: r() * 0.7, slew: 14 + r() * 22, boost: 1, smart: r() < 0.7, keen: true, rocket: true, dare: r() < 0.5 ? 1 : 0, bend: 0.2 + r() * 0.5, lag: LAG };
}

const tracks = new Map();
/** One run of `def` under the trial rules: { time: seconds, or null if it crawled, respawns }. `boat`: an index into the stock boats. */
export function drive(content, { def, boat, kind, seed }) {
  if (!tracks.has(def)) tracks.set(def, new Track(def)); const track = tracks.get(def), th = resolveTheme(def), { rules } = content.trial;
  configureWaves(th.waveAmp, th.waveSpeed, track.levelField());
  const level = kind === 'best' ? habits(seed) : KINDS[kind];
  const race = new Race({ track, rules, humans: [content.boats[boat]], pool: content.boats, seed, weather: content.weather, toys: content.toys });
  const me = race.humans[0], b = me.boat, pilot = new Driver(rng(seed * 31 + 7), 1, level), late = [], idle = { throttle: 0, brake: 0, steer: 0, boost: false, jump: false, reset: false }, n = Math.round(level.lag / DT);
  let respawns = 0;
  while (me.finishTime === null && race.clock < track.length / CRAWL) {
    const i = { ...pilot.update(DT, b, track, race.boats, race.pickups) };
    if (level.keen && b.boost > 0 && !i.brake && i.throttle > 0.5 && Math.abs(i.steer) < (level.bend ?? 0.35) && !b.plunge && !track.fallAt(b.loc.s, 90, 0)) i.boost = true;
    if (race.clock < 0) i.throttle = level.rocket && race.clock > -0.3 ? 1 : 0;
    late.push(i); race.step(DT, [late.length > n ? late.shift() : idle]);
    for (const e of b.events) respawns += e.type === 'respawn'; b.events.length = 0;
  }
  return { time: me.finishTime, respawns };
}
