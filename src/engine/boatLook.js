// What a boat should look like, worked out from its def. The content's `visual` (docs/CONTENT.md) comes first, then what shipped boats
// were always known for, then the boat's stats, so generated boats get a body of their own too. Looks only. No Three.js in here.
import { clamp, hashString, num } from './util.js';

export const CANOPIES = ['bubble', 'wedge', 'cab'], DRIVES = ['single', 'twin', 'stacks'], TAILS = ['spoiler', 'hoop', 'duck'];
const HEX = /^#[0-9a-f]{6}$/i;

/** L: length. rake: metres the bow leans forward (or back, below 0) per metre up. tail: how the wing stands. gear: extras. */
const CAST = {
  skipper: { L: 1, rake: 0.25, tail: 'spoiler', gear: ['canards', 'mirrors'] },
  afterglow: { L: 1, rake: 0.7, tail: 'duck', gear: ['strips', 'canards'] },
  'salt-shaker': { L: 1.05, rake: 0, tail: 'hoop', gear: ['lights', 'rack'] },
  needle: { L: 1.08, rake: 0.9, tail: 'duck', gear: ['strakes'] },
  ballast: { L: 1.05, rake: -0.3, tail: 'hoop', gear: ['lights', 'rails', 'fenders'] },
  sidewinder: { L: 0.98, rake: 0.5, tail: 'spoiler', gear: ['fangs', 'strakes'] },
  'tug-life': { L: 0.95, rake: 0, cabin: 'house', design: 4 },
  halide: { L: 1.08, rake: 0.3, gear: ['strips'] },
  mayfly: { L: 0.95, rake: 0.2, gear: ['feelers'] },
  'pocket-comet': { L: 0.93, rake: 0.4, gear: ['strakes'] },
  'day-ticket': { L: 1.02, rake: 0.2, tail: 'hoop' }, 'deep-sample': { L: 1.06, rake: -0.35, tail: 'hoop', gear: ['lights'] },
  'rush-fee': { L: 1, rake: 0.4 }, lampwick: { L: 1.04, rake: 0.3, tail: 'spoiler', gear: ['rails'] },
  'hot-rivet': { L: 1.02, rake: -0.1, tail: 'spoiler' }, coda: { L: 1.07, rake: 0.5 },
};

/** The content's visual with anything missing or out of range put right. Null if there is none. */
export function visualOf(def) {
  const v = def?.visual; if (!v || typeof v !== 'object') return null;
  const one = (list, x, d) => (list.includes(x) ? x : d);
  return { beam: clamp(num(v.beam, 1), 0.75, 1.3), freeboard: clamp(num(v.freeboard, 1), 0.65, 1.45), canopy: one(CANOPIES, v.canopy, 'bubble'), drive: one(DRIVES, v.drive, 'single'),
    pattern: typeof v.pattern === 'string' ? v.pattern : null, rocketAccent: HEX.test(v.rocketAccent) ? v.rocketAccent : null };
}

/** Everything the shape builder goes by. */
export function styleOf(def) {
  const s = (k) => clamp(num(def.stats?.[k], 0.5), 0, 1), seed = hashString(String(def.id)), v = visualOf(def), own = Object.hasOwn(CAST, def.id) ? CAST[def.id] : {};
  const heavy = s('weight') > 0.75;
  return { L: 0.95 + 0.12 * s('topSpeed'), B: v ? v.beam : 0.9 + 0.18 * s('weight'), F: v ? v.freeboard : 0.88 + 0.26 * s('weight'), rake: 0.6 - 0.8 * s('weight'),
    canopy: v ? v.canopy : heavy ? 'cab' : seed % 3 ? 'bubble' : 'wedge', drive: v ? v.drive : s('weight') > 0.6 ? 'twin' : 'single',
    tail: TAILS[seed % 3], gear: seed % 2 ? ['strakes'] : ['canards'], design: seed % 4, cabin: null, ...own };
}
