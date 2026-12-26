// Every sound that can be a recording: its slot name (the file name), how loud it sits in the mix, and how the build tool should treat it.
// No browser code here: tools/build-audio.mjs and the tests read it too. docs/AUDIO-ASSETS.md is the list of what to record.

/** One-shots. `play`: the name the game uses, with its stand-in in sfx.js. `gain`: matches a levelled clip to that stand-in, measured
 *  with tools/sound-levels.mjs (the faintest were lifted a little, the loudest capped at 1.6). `vary`: random pitch, so repeats don't sound stamped out. `by`: what the 0 to 1 strength does, see BY. */
export const SHOTS = {
  'menu-move': { play: 'move', gain: 0.08, vary: 0.03 },
  'menu-ok': { play: 'ok', gain: 0.1 },
  'menu-back': { play: 'back', gain: 0.08 },
  land: { play: 'land', gain: 0.89, vary: 0.08, by: 'force' },
  splashdown: { play: 'splashdown', gain: 1.6, vary: 0.05, by: 'force' },
  plunge: { play: 'plunge', gain: 0.34 },
  hit: { play: 'hit', gain: 1.4, vary: 0.08, by: 'force' },
  smash: { play: 'smash', gain: 1.6, vary: 0.06, by: 'force' },
  'boost-start': { play: 'boostStart', gain: 1.1, vary: 0.03 },
  jump: { play: 'jump', gain: 0.44, vary: 0.04 },
  draft: { play: 'draft', gain: 0.15 },
  launch: { play: 'launch', gain: 0.32 },
  pickup: { play: 'pickup', gain: 0.41, vary: 0.02 },
  'pickup-red': { play: 'pickupRed', gain: 0.9 },
  ring: { play: 'ring', gain: 0.26, by: 'scale' },
  'ring-miss': { play: 'ringMiss', gain: 0.19 },
  eye: { play: 'eye', gain: 0.82 },
  activate: { play: 'activate', gain: 0.52 },
  checkpoint: { play: 'checkpoint', gain: 0.33 },
  'checkpoint-missed': { play: 'cpMiss', gain: 0.46 },
  lap: { play: 'lap', gain: 0.39 },
  finish: { play: 'finish', gain: 0.39 },
  rival: { play: 'rival', gain: 0.76 },
  'rival-down': { play: 'rivalDown', gain: 0.49 },
  'pool-warn': { play: 'poolWarn', gain: 0.26 },
  'pool-caught': { play: 'whirl', gain: 0.46 },
  'pool-out': { play: 'whirlOut', gain: 0.25 },
  'pool-free': { play: 'whirlFree', gain: 0.15 },
  'wave-horn': { play: 'waveHorn', gain: 0.52, by: 'near' },
  'wave-slam': { play: 'waveSlam', gain: 1.1, by: 'near' },
  surf: { play: 'surf', gain: 0.17 },
  'hail-police': { play: 'hail-police', gain: 1.6 },
  'hail-tour': { play: 'hail-tour', gain: 0.36 },
  'hail-creature': { play: 'hail-creature', gain: 1.2 },
  'weather-foul': { play: 'foul', gain: 0.23 },
  'weather-fair': { play: 'fair', gain: 0.29 },
  gust: { play: 'gust', gain: 0.4, vary: 0.06, by: 'near' },
  thunder: { play: 'thunder', gain: 0.94, vary: 0.08, by: 'far' },
};
/** Transformations: a motor, a lock and an engine catching. The stand-ins have one per part; recordings are shared and tuned per part. */
export const MACHINE = {
  'machine-hydraulic': { gain: 1.1 }, 'machine-ratchet': { gain: 0.85 }, 'machine-vent': { gain: 0.86 },
  'machine-lock': { gain: 0.8 }, 'machine-turbine': { gain: 0.49 }, 'machine-diesel': { gain: 0.57 }, 'machine-back': { gain: 0.55 }, 'machine-shut': { gain: 0.59 },
};
/** Which motor moves which part, and how it is tuned. */
export const MOTOR = {
  foils: ['machine-hydraulic', 1.1], jets: ['machine-hydraulic', 0.85], wings: ['machine-hydraulic', 0.95], paddles: ['machine-ratchet', 0.75], tabs: ['machine-ratchet', 1.25],
  nozzle: ['machine-ratchet', 1.05], rails: ['machine-ratchet', 1.4], intakes: ['machine-vent', 1.05], vents: ['machine-vent', 1.2], stacks: ['machine-vent', 0.75], fins: ['machine-vent', 1.4],
};
/** Loops. `gain` works as above. `join`: seconds of crossfade baked over the seam. */
export const LOOPS = {
  'engine-low': { gain: 4.3, join: 0.12 }, 'engine-high': { gain: 5, join: 0.12 },
  'hull-water': { gain: 2.2, join: 0.4 }, 'boost-loop': { gain: 2.2, join: 0.3 }, 'draft-loop': { gain: 1.3, join: 0.4 },
  'traffic-police': { gain: 3, join: 0.2 }, 'traffic-tour': { gain: 2, join: 0.4 }, 'traffic-creature': { gain: 1.1, join: 0.5 }, 'traffic-pool': { gain: 1.5, join: 0.5 },
  rain: { gain: 6, join: 0.5 }, wind: { gain: 0.71, join: 0.8 },
};
const AMBIENCE_JOIN = 1.5;
export const SLOT_OF = Object.fromEntries(Object.entries(SHOTS).map(([slot, d]) => [d.play, slot]));

const LINES = ['title', 'three', 'two', 'one', '3', '2', '1', 'go', 'final-lap', 'final-stretch', 'finish', 'boost', 'big-air', 'wrong-way', 'rival-beaten', ...Array.from({ length: 10 }, (_, i) => `finish-${i + 1}`)];
const VOICE = new RegExp(`^voice-(${LINES.join('|')}|rival-[a-z0-9]+(-[a-z0-9]+)*-(intro|win|lose))$`);
const own = (o, k) => Object.hasOwn(o, k);

/** The slot a file name belongs to. Extra takes end in _2 to _9: `land_2` is another `land`. A hyphen won't do, `voice-finish-2` is second place. */
export const slotOf = (name) => name.replace(/_[2-9]$/, '');
/** 'shot', 'loop', 'ambience', 'voice', 'music', or null for a name the game never asks for. */
export function kindOf(name) {
  const slot = slotOf(name), more = slot !== name;
  if (own(SHOTS, slot) || own(MACHINE, slot)) return 'shot';
  if (VOICE.test(slot)) return 'voice';
  if (more) return null;                                          // the rest take one file each
  if (own(LOOPS, slot)) return 'loop';
  if (/^ambience-[a-z0-9]+(-[a-z0-9]+)*$/.test(slot)) return 'ambience';
  return /^(menu|results|race-[a-z0-9]+(-[a-z0-9]+)*)$/.test(slot) ? 'music' : null;
}
export const takesOf = (slot) => [slot, ...[2, 3, 4, 5, 6, 7, 8, 9].map((n) => `${slot}_${n}`)];
/** Is this one of the sounds that has (or could have) a stand-in in code? Music and speech don't. */
export const isEffect = (name) => ['shot', 'loop', 'ambience'].includes(kindOf(name));
export const joinOf = (name) => { const k = kindOf(name); return k === 'ambience' ? AMBIENCE_JOIN : k === 'loop' ? LOOPS[name].join : 0; };
export const gainOf = (name) => (SHOTS[slotOf(name)] || MACHINE[slotOf(name)] || LOOPS[name])?.gain ?? 1;

const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26];        // rings in a row climb this, in semitones
/** What strength does to a clip: { rate, gain, cut, delay }. */
export const BY = {
  force: (p) => ({ rate: 1.18 - 0.22 * p, gain: 0.3 + 0.7 * p, cut: 2600 + 15000 * p }),
  near: (p) => ({ gain: 0.2 + 0.8 * p, cut: 1800 + 16000 * p }),
  far: (p) => ({ delay: 0.35 + 1.5 * p, gain: 1 - 0.55 * p, cut: 700 + 9000 * (1 - p), rate: 1.05 - 0.15 * p }),
  scale: (p) => ({ rate: 2 ** (SCALE[Math.max(0, Math.min(11, Math.round(p * 12) - 1))] / 12) }),
};

/** Drop silence at both ends, such as the padding MP3 encoders add: in a loop it would be a hole. */
export function trimmed(channels, floor = 0.0008) {
  const n = channels[0].length, loud = (i) => channels.some((d) => Math.abs(d[i]) > floor); let a = 0, b = n;
  while (a < n && !loud(a)) a++; while (b > a && !loud(b - 1)) b--;
  return b - a < n / 4 ? channels : channels.map((d) => d.subarray(a, b));
}
/** Lay the end of a sound over its start, so that it runs into itself. Shorter by the length of the crossfade. */
export function seamless(channels, rate, seconds) {
  const n = channels[0].length, f = Math.min(Math.round(seconds * rate), Math.floor(n / 3)); if (f < 1) return channels;
  return channels.map((d) => { const o = d.slice(0, n - f); for (let i = 0; i < f; i++) { const k = (i / f) * (Math.PI / 2); o[i] = d[i] * Math.sin(k) + d[n - f + i] * Math.cos(k); } return o; });
}
