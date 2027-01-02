// Race music written down instead of recorded, for the courses nobody has recorded any for yet: a tempo, a key, chords and a hook, played by a
// few small instruments and mixed into one loop. Plain arithmetic: no Web Audio, so it runs in tests too. A recording in assets/audio always
// goes first (audioAssets.js).
//
// Hooks: sixteenths, sixteen to a bar. A digit is a step of the scale (1 the key note, 8 an octave up, a = 10, b = 11 and so on to f = 15), '-' holds, '.' rests.
// Drums: 'x' a hit, 'o' a soft one. Everything that rings past the end of the loop rings on at its beginning, so there is no seam.
import { rng } from './util.js';

export const RATE = 32000;
const PART = 24000;                       // samples worked on before a breather
const BARS = 16, LEVEL = 0.137;             // LEVEL: loudness the mix is brought to (RMS), that of the recorded tracks
const MODES = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], harmonic: [0, 2, 3, 5, 7, 8, 11], lydian: [0, 2, 4, 6, 7, 9, 11] };

export const SCORES = {
  'black-sand': {
    bpm: 160, key: 51, mode: 'minor', chords: [1, 1, 6, 6, 3, 3, 7, 7],
    hook: ['8-------a-------', 'c-----b-a-------', 'a-------9---8---', '7-----8-9-------'], reply: ['c-------e-------', 'd-----c-a-------', 'b---a---9---a---', '9-------5-------'],
    lead: 'choir', second: 'bell', arp: { voice: 'bell', steps: '1.5.8.5.a.8.5.8.' }, bass: { voice: 'bow', at: 'x.......x.......', steps: '1-------5-------' }, pad: 0.5,
    drums: { kick: 'x.........x.....', tomLow: 'x..x..x...x..x..', tomHigh: '............x.xx', shaker: '..o...o...o...o.', crash: 'x...............' },
  },
  'kilauea-coast': {
    bpm: 116, key: 67, mode: 'major', chords: [1, 1, 4, 1, 5, 4, 1, 5], swing: 0.24,
    hook: ['5---6-5-3-------', '5---8-6-5-------', '6---8-a-8---6---', '5-----3-2-------'], reply: ['a---b-a-8-------', 'a---c-b-a-------', 'b---a-8-6---8---', '9-----8-7-------'],
    lead: 'steel', second: 'steel', comp: { voice: 'uke', at: 'x..xx.x.x..xx.x.' }, bass: { voice: 'round', at: 'x.....x.x.....x.', steps: '1-----5-3-----5-' }, pad: 0.26,
    drums: { kick: 'x.......x.......', conga: '...x..x....x..xx', rim: '....x.......x...', shaker: 'xoxoxoxoxoxoxoxo' },
  },
  'sydney-harbour': {
    bpm: 156, key: 49, mode: 'dorian', chords: [1, 1, 4, 1, 7, 4, 1, 5],
    hook: ['8.8.8.9.a.9.8.7.', '5.5.7.8.-...5...', 'b.b.b.a.8.a.b.-.', 'a.9.8.7.8.......'], reply: ['c.c.c.b.a.b.c.-.', 'e...c.b.a.-.....', 'd.d.c.b.a.9.8.9.', '9.a.9.7.5.......'],
    lead: 'twang', second: 'brass', comp: { voice: 'mute', at: '..x...x...x...x.' }, bass: { voice: 'didge', at: 'x...x.x.x...x.x.', steps: '1---1.1.1---5.1.' }, pad: 0.24,
    drums: { kick: 'x...x...x...x...', snare: '....x..x....x...', tomHigh: '............xx..', tomLow: '..............xx', hat: 'x.x.x.x.x.x.x.x.', crash: 'x...............' },
  },
  'geiranger-run': {
    bpm: 130, key: 48, mode: 'lydian', chords: [1, 1, 2, 1, 1, 5, 2, 1], swing: 0.16,
    hook: ['8.9.a.b.c.-.a.8.', '9.a.b.9.8.-.5...', 'a.b.c.d.e.-.c.a.', 'b.a.9.7.8.-.....'], reply: ['f.-.e.c.d.-.b...', 'c.-.b.a.9.-.a...', 'c.e.d.c.b.a.9.b.', 'a.9.7.9.8.-.....'],
    lead: 'fiddle', second: 'fiddle', arp: { voice: 'koto', steps: '1.5.8.5.1.5.9.5.' }, bass: { voice: 'bow', at: 'x.......x.......', steps: '1-------5-------' }, pad: 0.34,
    drums: { kick: 'x.....x.x.......', clap: '....x.......x.x.', tomLow: 'x.......x.....x.', shaker: 'x.oxx.oxx.oxx.ox' },
  },
  'seine-royale': {
    bpm: 120, key: 56, mode: 'harmonic', chords: [1, 1, 4, 5, 1, 6, 4, 5], swing: 0.3,
    hook: ['5.-.8.9.a.-.9.8.', '7.8.9.-.5...-...', 'a.b.a.8.6.-.8.a.', '9.8.7.9.5.......'], reply: ['c.-.b.a.9.8.a...', 'd.-.c.a.8.-.....', 'b.a.8.6.4.6.8.b.', '9.-.7.-.8.......'],
    lead: 'musette', second: 'twang', comp: { voice: 'mute', at: '....x.......x.x.' }, bass: { voice: 'round', at: 'x...x...x...x...', steps: '1...5...3...5...' }, pad: 0.22,
    drums: { kick: 'x.......x.......', rim: '....x.......x...', shaker: 'x..ox..ox..ox..o', hat: '....x..x....x..x' },
  },
  'canal-grande': {
    bpm: 138, key: 63, mode: 'harmonic', chords: [1, 4, 5, 1, 6, 4, 5, 5],
    hook: ['8.9.a.8.9.7.5...', 'b.a.9.8.9.a.8...', '9.a.b.9.a.8.7...', '8.7.6.5.7.8.-...'], reply: ['f---e---d---c---', 'b---a---9---8---', 'c---b---a---9---', '9-------7-------'],
    lead: 'harpsi', second: 'strings', arp: { voice: 'harpsi', steps: '1.3.5.8.5.3.5.3.' }, bass: { voice: 'bow', at: 'x...x...x...x...', steps: '1---5---8---5---' }, pad: 0.4,
    drums: { kick: 'x...x...x...x...', clap: '....x.......x...', shaker: 'xoxoxoxoxoxoxoxo', tomHigh: '..............xx' },
  },
  'niagara-plunge': {
    bpm: 152, key: 58, mode: 'major', chords: [1, 1, 4, 4, 6, 4, 1, 5],
    hook: ['5---8---9-a-----', '9-8-5---6---5---', '6---8---a-b-----', 'a-9-8---9-------'], reply: ['c---a---8---a---', 'b---a---8-------', 'c---d---c---a---', '9-------b-------'],
    lead: 'brass', second: 'strings', arp: { voice: 'banjo', steps: '1.5.8.a.5.8.a.5.' }, bass: { voice: 'growl', at: 'x.x.x.x.x.x.x.x.', steps: '1.1.1.5.1.1.5.7.' }, pad: 0.34,
    drums: { kick: 'x.....x.x.x.....', snare: '....x..o....x.oo', tomLow: '..........x....x', hat: 'x.x.x.x.x.x.x.x.', crash: 'x...............' },
  },
  'grand-canyon': {
    bpm: 108, key: 54, mode: 'minor', chords: [1, 1, 6, 7, 1, 3, 4, 7],
    hook: ['8-----7-5-------', '4---5---3-------', '8-----a-b-------', 'a---8---7-------'], reply: ['5-7-8---a---8---', 'b-----a-8-------', '5-4-3---4---5---', '4-------5-------'],
    lead: 'flute', second: 'flute', comp: { voice: 'twang', at: '......x.......x.' }, bass: { voice: 'sub', at: 'x.....x...x.....', steps: '1-----1---5-----' }, pad: 0.5,
    drums: { tomLow: 'x..x..x.x..x.xx.', conga: '..x..x....x..x.x', kick: 'x.......x.......', clap: '............x...', shaker: 'x.ox.ox.x.ox.oxo' },
  },
  'hoover-run': {
    bpm: 118, key: 52, mode: 'dorian', chords: [1, 1, 4, 1, 1, 7, 4, 5], swing: 0.14,
    hook: ['5.8.-.7.8...5...', '5.8.-.a.8.7.5...', '8.a.-.b.a...8...', '7.5.4.5.-.......'], reply: ['1...3.4.5.-.....', '1...3.4.7.-.5...', '4...6.8.a.-.8...', '7.-.5.4.5.-.....'],
    lead: 'twang', second: 'brass', comp: { voice: 'mute', at: '..x.x...x.x...x.' }, bass: { voice: 'growl', at: 'x..x....x..x..x.', steps: '1..1....5..1..7.' }, pad: 0.28,
    drums: { kick: 'x.....x.x.......', snare: '....x.......x..o', tomLow: '..........x...x.', shaker: 'x.xox.xox.xox.xo' },
  },
  'glacier-bay': {
    bpm: 148, key: 59, mode: 'major', chords: [1, 5, 6, 3, 4, 1, 4, 5],
    hook: ['8...9...a.......', '9...7...5.......', '8...a...c.......', 'b...a...7.......'], reply: ['c-----b-a-------', '8-----9-a-------', 'a-----8-6-------', '9-----8-7-------'],
    lead: 'bell', second: 'glide', arp: { voice: 'climb', steps: '1.5.8.5.a.8.5.3.' }, bass: { voice: 'bow', at: 'x.......x.......', steps: '1-------1-------' }, pad: 0.6,
    drums: { kick: 'x...x...x...x...', snare: '....x..o....x.oo', hat: '..x...x...x...x.', crash: 'x...............' },
  },
  'fuji-bay': {
    bpm: 126, key: 65, mode: 'major', chords: [6, 6, 4, 5, 6, 3, 4, 5],
    hook: ['6.8.9.-.8.6.5...', '6.8.9.b.-.9.8...', '6.8.b.d.b.9.8.6.', '5.6.8.6.-.......'], reply: ['d-----b.9.8.b...', '9-----8.6.5.6...', 'b-----d.b.9.8...', '9---8---6-......'],
    lead: 'koto', second: 'reed', arp: { voice: 'glass', steps: '6..8..9..b..9.8.' }, bass: { voice: 'round', at: 'x..x..x...x.x...', steps: '1..1..5...1.8...' }, pad: 0.32,
    drums: { kick: 'x..x....x..x....', clap: '....x.......x...', rim: '..x...x...x...xx', hat: 'xoxxxoxxxoxxxoxx' },
  },
  'dragon-wall': {
    bpm: 144, key: 50, mode: 'dorian', chords: [1, 1, 7, 7, 4, 4, 5, 1],
    hook: ['1.4.5.-.4.5.8.-.', '7.5.4.-.5.4.1...', '1.4.5.-.7.8.b.-.', '8.7.5.-.4.5.-...'], reply: ['8---b---c-b.8...', '7---8---5-......', 'b---c---e-c.b...', '8---7.5.8-......'],
    lead: 'reed', second: 'koto', arp: { voice: 'marimba', steps: '1.1.5.1.8.1.5.4.' }, bass: { voice: 'growl', at: 'x...x.x.x...x.x.', steps: '1...1.1.5...4.5.' }, pad: 0.26,
    drums: { kick: 'x.......x.......', tomLow: 'x.xx.xx.x.xx.xxx', tomHigh: '...x..x...x..x..', rim: '....x.......x...', crash: 'x...............' },
  },
  'pearl-lagoon': {
    bpm: 112, key: 62, mode: 'major', chords: [1, 5, 6, 4, 1, 5, 4, 4], swing: 0.12,
    hook: ['5.-6..8.-.6.5...', '5.3..2.3-...5...', '6.-8..a.-.8.6...', '6.5..3.2-.......'], reply: ['....a.8.6.8.-...', '9.8..5.-....6.5.', '8...a.-.c.a.8...', '6.-.5.6.8...-...'],
    lead: 'pan', second: 'mute', comp: { voice: 'mute', at: '..x...x...x..xx.' }, bass: { voice: 'round', at: 'x..x..x.....x.x.', steps: '1..1..5.....1.5.' }, pad: 0.35,
    drums: { kick: 'x.......x.......', rim: '....x..x....x...', shaker: 'x.ox.ox.x.ox.oxo', hat: '..x...x...x...x.' },
  },
  'neon-strait': {
    bpm: 132, key: 53, mode: 'minor', chords: [1, 1, 6, 7, 1, 1, 4, 5],
    hook: ['8.8.b.8.7.5.7...', '8.8.b.c.b.8.7...', 'a.a.c.a.8.6.8...', '9.9.b.9.7...5...'], reply: ['5-------7---8---', 'b---a---8-------', '8-------a---c---', 'b-------9---7---'],
    lead: 'pulse', second: 'glide', arp: { voice: 'spark', steps: '1358531535818535' }, bass: { voice: 'square', at: 'x.xxx.xxx.xxx.xx', steps: '1.11 8.11 1.11 8.51'.replace(/ /g, '') }, pad: 0.4,
    drums: { kick: 'x..x..x...x.....', snare: '....x.......x...', clap: '............x..o', hat: 'xoxoxoxoxoxoxxxo' },
  },
  'ember-traverse': {
    bpm: 124, key: 55, mode: 'minor', chords: [1, 1, 6, 7, 1, 3, 4, 5],
    hook: ['1..1..3.4...3.1.', '1..1..3.5...4.3.', '1..1..3.6...5.4.', '2..2..4.7...5.4.'], reply: ['8..a..b.a...8...', '8..7..5.-...7.8.', 'a..b..c.b...a...', '9..8..7.-...5...'],
    lead: 'brass', second: 'marimba', arp: { voice: 'marimba', steps: '1..5..8...5..3..' }, bass: { voice: 'growl', at: 'x..x..x.x..x..x.', steps: '1..1..1.1..1..5.' }, pad: 0.3,
    drums: { kick: 'x.......x..x....', tomLow: 'x..x..x...x..x..', tomHigh: '....x..x.......x', snare: '............x...', shaker: 'o.o.o.o.o.o.o.o.' },
  },
  'polar-passage': {
    bpm: 140, key: 64, mode: 'minor', chords: [1, 6, 3, 7, 4, 6, 1, 5],
    hook: ['5.....8...7.....', '5.....3...-.....', '7.....a...9.....', '7.....5...4.....'], reply: ['c...b...8...9...', 'a...8...6.......', 'b...a...7...8...', '9...7...5.......'],
    lead: 'bell', second: 'bell', arp: { voice: 'glass', steps: '1.5.8.5.3.5.8.3.' }, bass: { voice: 'bow', at: 'x...............', steps: '1---------------' }, pad: 0.55,
    drums: { kick: 'x.....x...x.....', snare: '....x..o.o..x...', hat: 'x.xxx.x.x.xxx.xx', rim: '.......x.......o' },
  },
  'ember-falls': {
    bpm: 136, key: 57, mode: 'dorian', chords: [1, 4, 1, 4, 3, 7, 4, 5],
    hook: ['1.5.3.5.8.5.3.5.', '4.6.4.8.6.4.6.8.', '1.5.3.5.8.a.8.5.', '6.4.8.6.a.8.6.4.'], reply: ['8--.7--.5--.4--.', '6--.5--.4--.6--.', '8--.a--.b--.a--.', 'a--.9--.8--.6--.'],
    lead: 'marimba', second: 'reed', arp: { voice: 'climb', steps: '1.3.5.8.3.5.8.a.' }, bass: { voice: 'round', at: 'x.....x.x.....x.', steps: '1.....1.5.....8.' }, pad: 0.35,
    drums: { kick: 'x.....x.........', conga: 'o.xo.ox.o.xoxox.', tomHigh: '...x......x..x..', clap: '....x.......x...', shaker: 'xoxoxoxoxoxoxoxo' },
  },
  'polar-relay': {
    bpm: 172, key: 61, mode: 'minor', chords: [1, 1, 6, 6, 4, 4, 7, 5],
    hook: ['8.........5.....', '....7.......3...', 'a.........8.....', '....6...5.......'], reply: ['5-------3-------', '4-------5-------', '8-------6-------', '7-------------..'],
    lead: 'radio', second: 'glide', bass: { voice: 'sub', at: 'x.........x.....', steps: '1---------1-----' }, pad: 0.6,
    drums: { kick: 'x.........x.....', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', rim: '.......o.o.....o' },
  },
  default: {
    bpm: 128, key: 60, mode: 'minor', chords: [1, 7, 6, 7, 1, 3, 6, 5],
    hook: ['5---8---7-5-4-5-', '4---7---5-4-2-4-', '3---8---7-5-3-5-', '4---5---7-------'], reply: ['8.8...8.7...5...', '7.7...7.5...4...', '8.8...8.a...8...', '7.7...9.7.......'],
    lead: 'glide', second: 'pulse', comp: { voice: 'stab', at: '..x..x....x..x..' }, bass: { voice: 'square', at: '..xx..xx..xx..xx', steps: '..11..18..11..51' }, pad: 0.55,
    drums: { kick: 'x...x...x...x...', clap: '....x.......x...', hat: '..x...x...x...x.', shaker: 'oooooooooooooooo' },
  },
};
/** The score behind a file name like race-pearl-lagoon or race-pearl-lagoon-final: { id, final }, or null. */
export function scoreOf(name) {
  const m = /^race-(.+?)(-final)?$/.exec(name); return m && Object.hasOwn(SCORES, m[1]) ? { id: m[1], final: !!m[2] } : null;
}

// ---- instruments: each gives a sample for a phase and a time, between about -1 and 1 ----
const TAU = Math.PI * 2, sin = (p) => Math.sin(TAU * p), saw = (p) => 2 * (p - Math.floor(p)) - 1, sq = (p, w = 0.5) => (p - Math.floor(p) < w ? 1 : -1);
/** f(p: turns of the note's pitch, t: seconds, d: seconds held) → sample. `ring`: seconds it sounds after being let go. `cut`: low-pass in Hz. */
const VOICES = {
  choir: { gain: 0.26, ring: 0.5, attack: 0.09, echo: 0.6, cut: 2100, vib: 0.007, f: (p) => 0.5 * saw(p) + 0.45 * saw(p * 1.006 + 0.3) + 0.5 * sin(p) + 0.35 * sin(3 * p + 0.2) },
  steel: { gain: 0.32, ring: 0.5, attack: 0.03, echo: 0.45, cut: 3800, vib: 0.013, f: (p, t) => Math.exp(-t * 1.6) * (sin(p) + 0.45 * sin(2 * p) + 0.22 * sin(3 * p) + 0.2 * saw(p) * Math.exp(-t * 8)) },
  uke: { gain: 0.2, ring: 0.12, echo: 0.15, cut: 4600, f: (p, t) => Math.exp(-t * 13) * (sin(p) + 0.7 * sin(2 * p) + 0.35 * sin(3 * p) + 0.3 * saw(p) * Math.exp(-t * 30)) },
  didge: { gain: 0.3, ring: 0.06, attack: 0.02, cut: 900, f: (p, t) => (0.7 * saw(p) + 0.5 * sq(p, 0.3)) * (0.65 + 0.35 * sin(t * 6.5)) + 0.5 * sin(p) },
  fiddle: { gain: 0.17, ring: 0.1, attack: 0.025, echo: 0.3, cut: 3600, vib: 0.004, f: (p) => 0.7 * saw(p) + 0.35 * saw(p * 1.004 + 0.3) + 0.22 * saw(1.5 * p) + 0.18 * saw(2 * p) },
  musette: { gain: 0.17, ring: 0.07, attack: 0.02, echo: 0.2, cut: 3400, vib: 0.005, f: (p) => 0.5 * sq(p, 0.42) + 0.5 * sq(p * 1.008, 0.42) + 0.4 * saw(p * 0.994) },
  harpsi: { gain: 0.2, ring: 0.25, echo: 0.3, cut: 6500, f: (p, t) => Math.exp(-t * 7) * (0.7 * sq(p, 0.14) + 0.5 * saw(2 * p) * Math.exp(-t * 5)) },
  strings: { gain: 0.16, ring: 0.2, attack: 0.05, echo: 0.3, cut: 2600, vib: 0.006, f: (p) => 0.6 * saw(p) + 0.5 * saw(p * 1.007 + 0.4) + 0.4 * saw(p * 0.995 + 0.7) },
  banjo: { gain: 0.16, ring: 0.1, echo: 0.15, cut: 4200, f: (p, t) => Math.exp(-t * 16) * (saw(p) + 0.6 * sin(3 * p) + 0.3 * sq(2 * p, 0.3)) },
  flute: { gain: 0.34, ring: 0.3, attack: 0.05, echo: 0.55, vib: 0.008, f: (p, t) => sin(p) + 0.28 * sin(2 * p) + 0.08 * sin(3 * p) + 0.12 * Math.exp(-t * 20) * sq(p * 1.5) },
  twang: { gain: 0.24, ring: 0.35, echo: 0.3, cut: 3000, vib: 0.004, f: (p, t) => Math.exp(-t * 4.5) * (saw(p) * (0.35 + 0.65 * Math.exp(-t * 14)) + 0.55 * sq(p, 0.3)) },
  koto: { gain: 0.3, ring: 0.5, echo: 0.3, cut: 5200, f: (p, t) => Math.exp(-t * 6.5) * (sin(p) + 0.6 * sin(2 * p) * Math.exp(-t * 6) + 0.4 * sin(3.01 * p) * Math.exp(-t * 16) + 0.22 * saw(p) * Math.exp(-t * 30)) },
  pan: { gain: 0.34, ring: 0.5, echo: 0.3, f: (p, t) => Math.exp(-t * 5) * (sin(p) + 0.55 * sin(2 * p) * Math.exp(-t * 3) + 0.32 * sin(3.01 * p) * Math.exp(-t * 9) + 0.14 * sin(4.2 * p) * Math.exp(-t * 20)) },
  mute: { gain: 0.24, ring: 0.05, cut: 2200, f: (p, t) => Math.exp(-t * 22) * (saw(p) + 0.5 * sq(p, 0.3)) },
  round: { gain: 0.5, ring: 0.06, cut: 900, f: (p, t) => Math.exp(-t * 2.4) * (sin(p) + 0.35 * sin(2 * p) + 0.12 * saw(p)) },
  square: { gain: 0.34, ring: 0.03, cut: 1100, f: (p, t) => Math.exp(-t * 4) * (sq(p) + 0.5 * sin(p)) },
  growl: { gain: 0.36, ring: 0.05, cut: 700, f: (p, t) => Math.exp(-t * 3) * (saw(p) + saw(p * 1.007) * 0.7) },
  bow: { gain: 0.42, ring: 0.3, attack: 0.18, cut: 420, f: (p, t) => 0.6 * saw(p) + 0.6 * saw(p * 1.004) + 0.5 * sin(p) },
  sub: { gain: 0.6, ring: 0.1, attack: 0.012, f: (p, t) => sin(p) + 0.14 * sin(2 * p) + 0.05 * sin(3 * p) },
  pulse: { gain: 0.2, ring: 0.06, echo: 0.35, cut: 3600, f: (p, t) => Math.exp(-t * 5) * sq(p, 0.25 + 0.1 * Math.sin(t * 9)) },
  glide: { gain: 0.17, ring: 0.22, attack: 0.025, echo: 0.3, cut: 3000, vib: 0.004, f: (p) => 0.6 * saw(p) + 0.6 * saw(p * 1.006 + 0.3) },
  spark: { gain: 0.1, ring: 0.05, echo: 0.4, cut: 5200, f: (p, t) => Math.exp(-t * 14) * sq(p, 0.5) },
  brass: { gain: 0.3, ring: 0.09, attack: 0.02, cut: 1900, f: (p, t, d) => (0.7 + 0.3 * Math.exp(-t * 9)) * (saw(p) + 0.6 * saw(p * 1.005) + 0.4 * saw(p * 0.5)) * 0.6 },
  marimba: { gain: 0.34, ring: 0.3, echo: 0.18, f: (p, t) => Math.exp(-t * 9) * (sin(p) + 0.42 * sin(3.93 * p) * Math.exp(-t * 26) + 0.12 * sin(9.2 * p) * Math.exp(-t * 60)) },
  bell: { gain: 0.24, ring: 1.6, echo: 0.45, f: (p, t) => Math.exp(-t * 2.2) * sin(p + 0.42 * Math.exp(-t * 3.5) * sin(3.51 * p)) },
  glass: { gain: 0.12, ring: 0.6, echo: 0.4, f: (p, t) => Math.exp(-t * 6) * (sin(2 * p) + 0.4 * sin(5.4 * p) * Math.exp(-t * 12)) },
  reed: { gain: 0.22, ring: 0.08, attack: 0.03, echo: 0.25, cut: 2400, vib: 0.006, f: (p) => sin(p) + 0.45 * sin(3 * p) + 0.2 * sin(5 * p) },
  climb: { gain: 0.12, ring: 0.05, echo: 0.3, cut: 2000, f: (p, t) => Math.exp(-t * 8) * saw(p) },
  radio: { gain: 0.24, ring: 0.2, echo: 0.6, cut: 2600, f: (p, t) => Math.exp(-t * 7) * (sq(p, 0.18) * 0.7 + sin(2 * p + 0.2 * sin(7 * p))) },
  stab: { gain: 0.12, ring: 0.09, echo: 0.2, cut: 2600, f: (p, t) => Math.exp(-t * 7) * (saw(p) + saw(p * 1.008)) },
  pad: { gain: 0.085, ring: 0.5, attack: 0.25, cut: 1300, f: (p) => saw(p) + saw(p * 1.005 + 0.2) + 0.8 * saw(p * 0.996 + 0.6) },
};
/** Drums: seconds long, and a sample for a time and a bit of noise. */
const KIT = {
  kick: { len: 0.32, gain: 0.95, f: (t) => Math.sin(TAU * (46 * t + 8.5 * (1 - Math.exp(-t * 30)) / 3)) * Math.exp(-t * 9) },
  snare: { len: 0.24, gain: 0.5, f: (t, n) => n * Math.exp(-t * 19) + 0.6 * Math.sin(TAU * 188 * t) * Math.exp(-t * 26) },
  clap: { len: 0.22, gain: 0.36, pan: 0.2, f: (t, n) => n * (t < 0.024 ? Math.exp(-((t * 1000) % 8) * 0.35) : Math.exp(-(t - 0.024) * 21)) },
  rim: { len: 0.06, gain: 0.34, pan: -0.25, f: (t, n) => (Math.sin(TAU * 1700 * t) + 0.4 * Math.sin(TAU * 820 * t) + 0.2 * n) * Math.exp(-t * 80) },
  hat: { len: 0.06, gain: 0.2, pan: 0.3, high: true, f: (t, n) => n * Math.exp(-t * 75) },
  shaker: { len: 0.07, gain: 0.12, pan: -0.35, high: true, f: (t, n) => n * Math.min(1, t * 90) * Math.exp(-t * 48) },
  tomLow: { len: 0.36, gain: 0.55, pan: -0.2, f: (t, n) => (Math.sin(TAU * (84 * t + 2.2 * (1 - Math.exp(-t * 16)))) + 0.1 * n * Math.exp(-t * 60)) * Math.exp(-t * 9) },
  tomHigh: { len: 0.26, gain: 0.46, pan: 0.28, f: (t, n) => (Math.sin(TAU * (146 * t + 2.4 * (1 - Math.exp(-t * 18)))) + 0.1 * n * Math.exp(-t * 70)) * Math.exp(-t * 13) },
  conga: { len: 0.16, gain: 0.4, pan: -0.15, f: (t, n) => (Math.sin(TAU * (262 * t + 1.2 * (1 - Math.exp(-t * 40)))) + 0.15 * n * Math.exp(-t * 120)) * Math.exp(-t * 21) },
  crash: { len: 1.5, gain: 0.2, pan: 0.15, high: true, f: (t, n) => n * Math.exp(-t * 3) },
};

const step = (c) => (/[1-9]/.test(c) ? Number(c) : /[a-f]/.test(c) ? c.charCodeAt(0) - 87 : 0);

/** Everything there is to play, in order: { at (seconds), voice, midi, len, vel, pan } and { at, drum, vel }. */
export function arrange(id, final = false) {
  const S = SCORES[id], beat = 60 / S.bpm / 4, scale = MODES[S.mode], out = [];
  const pitch = (d) => S.key + scale[(d - 1) % 7] + 12 * Math.floor((d - 1) / 7), when = (bar, i) => (bar * 16 + i + (i % 2 ? S.swing || 0 : 0)) * beat;
  const line = (text, bar, voice, o = {}) => { for (let i = 0; i < 16; i++) { const d = step(text[i]); if (!d) continue; let n = 1; while (i + n < 16 && text[i + n] === '-') n++; out.push({ at: when(bar, i), voice, midi: (o.of ? pitch(o.of + d - 1) : pitch(d)) + (o.up || 0), len: n * beat * (n > 1 ? 0.96 : 0.85), vel: (o.vel ?? 1) * (i % 4 ? 0.88 : 1), pan: o.pan || 0 }); } };
  for (let bar = 0; bar < BARS; bar++) {
    const root = S.chords[bar % 8], late = bar >= 8, hook = bar % 8 < 4 ? S.hook : S.reply, voice = bar % 8 < 4 ? S.lead : S.second, low = root > 4 ? -12 : 0;
    line(hook[bar % 4], bar, voice, { up: 12 }); if (late && bar % 8 < 4) line(S.reply[bar % 4], bar, S.second, { vel: 0.42, pan: 0.3 });
    if (final) { line(hook[bar % 4], bar, voice, { up: 24, vel: 0.4, pan: -0.3 }); }
    for (let i = 0; i < 16; i++) { if (S.bass.at[i] !== 'x') continue; const d = step(S.bass.steps[i]) || 1; let n = 1; while (S.bass.steps[i + n] === '-') n++; while (n === 1 && i + n < 16 && S.bass.at[i + n] !== 'x' && n < 3) n++; out.push({ at: when(bar, i), voice: S.bass.voice, midi: bassNote(pitch(root + d - 1)), len: n * beat * 0.9, vel: i % 8 ? 0.86 : 1, pan: 0 }); }
    if (S.arp && (late || final || bar % 4 > 1)) for (let i = 0; i < 16; i++) { const d = step(S.arp.steps[i]); if (d) out.push({ at: when(bar, i), voice: S.arp.voice, midi: pitch(root + d - 1) + 12 + low, len: beat * 0.8, vel: 0.75 + 0.25 * ((i * 5) % 4 === 0), pan: i % 2 ? 0.45 : -0.45 }); }
    if (S.comp) for (let i = 0; i < 16; i++) if (S.comp.at[i] === 'x') [0, 2, 4].forEach((d, k) => out.push({ at: when(bar, i) + k * 0.006, voice: S.comp.voice, midi: pitch(root + d) + low, len: beat * 0.9, vel: 0.7, pan: -0.35 }));
    [0, 2, 4].forEach((d, k) => out.push({ at: when(bar, 0), voice: 'pad', midi: pitch(root + d) + low, len: 16 * beat, vel: S.pad * 2, pan: (k - 1) * 0.5 }));
    const fill = bar % 8 === 7;
    for (const [drum, pat] of Object.entries(S.drums)) for (let i = 0; i < 16; i++) if (pat[i] !== '.' && !(fill && i > 11 && drum === 'kick')) out.push({ at: when(bar, i), drum, vel: pat[i] === 'x' ? 1 : 0.45 });
    if (fill) for (let i = 10; i < 16; i++) out.push({ at: when(bar, i), drum: S.drums.tomHigh || S.drums.conga ? (i < 13 ? 'tomHigh' : 'tomLow') : 'snare', vel: 0.3 + 0.1 * (i - 9) });
    if (final) for (let i = 0; i < 16; i += 1) out.push({ at: when(bar, i), drum: 'hat', vel: i % 4 === 2 ? 0.9 : 0.4 });
    if (bar % 8 === 0) out.push({ at: when(bar, 0), drum: 'crash', vel: 1 });
  }
  return { notes: out.sort((a, b) => a.at - b.at), seconds: BARS * 16 * beat, beat };
}
const bassNote = (m) => { while (m > 47) m -= 12; while (m < 33) m += 12; return m; };

/** Plays a score into [left, right]. A generator, so that a game in progress can have it done a few milliseconds at a time. */
export function* playing(id, final = false, rate = RATE) {
  const { notes, seconds, beat } = arrange(id, final), n = Math.round(seconds * rate), L = new Float32Array(n), Rr = new Float32Array(n), send = new Float32Array(n), duck = new Float32Array(n).fill(1), rand = rng(77);
  const noise = new Float32Array(65536); for (let i = 0; i < noise.length; i++) noise[i] = rand() * 2 - 1;
  let work = 0; yield;
  for (const k of notes) if (k.drum === 'kick') { const a = Math.round(k.at * rate); for (let i = 0, m = rate * 0.2; i < m; i++) { const j = (a + i) % n; duck[j] = Math.min(duck[j], 0.45 + 0.55 * (i / m)); } if ((work += rate * 0.2) > PART) { work = 0; yield; } }
  for (const k of notes) {
    const a = Math.round(k.at * rate), right = Math.sqrt(0.5 + 0.5 * (k.pan ?? KIT[k.drum]?.pan ?? 0)), left = Math.sqrt(0.5 - 0.5 * (k.pan ?? KIT[k.drum]?.pan ?? 0));
    if (k.drum) {
      const D = KIT[k.drum], m = Math.round(D.len * rate), from = Math.floor(rand() * 60000); let was = 0;
      for (let i = 0; i < m; i++) { let q = noise[(from + i) & 65535]; if (D.high) { const x = q; q = (q - was) * 0.7; was = x; } const v = D.f(i / rate, q) * D.gain * k.vel * Math.min(1, (m - i) / 60), j = (a + i) % n; L[j] += v * left; Rr[j] += v * right; }
      work += m;
    } else {
      const V = VOICES[k.voice], hz = 440 * 2 ** ((k.midi - 69) / 12), up = V.attack || 0.004, m = Math.round((k.len + V.ring) * rate), cut = V.cut ? 1 - Math.exp((-TAU * V.cut) / rate) : 1, pad = k.voice === 'pad' || k.voice === 'bow'; let y = 0, z = 0;
      for (let i = 0; i < m; i++) {
        if (i % PART === PART - 1) yield;
        const t = i / rate, p = hz * (t + (V.vib && t > 0.2 ? (V.vib / 34) * Math.sin(t * 34) * Math.min(1, t - 0.2) : 0)), env = Math.min(1, t / up) * (t > k.len ? Math.max(0, 1 - (t - k.len) / V.ring) ** 2 : 1);
        y += (V.f(p, t, k.len) - y) * cut; z += (y - z) * cut; const j = (a + i) % n, v = z * env * V.gain * k.vel * (pad ? duck[j] : 1); L[j] += v * left; Rr[j] += v * right; if (V.echo) send[j] += v * V.echo;
      }
      work += m * 2;
    }
    if (work > PART) { work = 0; yield; }
  }
  // Echo of a dotted eighth, from side to side. Twice round, so that the loop's end echoes into its beginning.
  const d = Math.round(beat * 3 * rate), e = new Float32Array(n);
  for (let turn = 0; turn < 2; turn++) for (let i = 0; i < n; i++) { e[i] = send[(i - d + n) % n] + 0.42 * e[(i - d + n) % n]; if (i % PART === 0) yield; }
  for (let i = 0; i < n; i++) { L[i] += e[i] * 0.8; Rr[i] += e[(i - d + n) % n] * 0.65; if (i % PART === 0) yield; }
  let sum = 0; for (let i = 0; i < n; i += 7) sum += L[i] ** 2 + Rr[i] ** 2; const g = (LEVEL * 1.12) / Math.sqrt(sum / (2 * Math.ceil(n / 7)));
  yield;
  for (const c of [L, Rr]) for (let i = 0; i < n; i++) { c[i] = 0.92 * Math.tanh((c[i] * g) / 0.92); if (i % PART === 0) yield; }
  return [L, Rr];
}
/** All of it at once. */
export function play(id, final = false, rate = RATE) { const g = playing(id, final, rate); for (;;) { const { done, value } = g.next(); if (done) return value; } }

/** In the game: a slice at a time between frames, resolved with an AudioBuffer. */
export async function compose(name, ctx) {
  const { id, final } = scoreOf(name), g = playing(id, final);
  for (;;) {
    const until = performance.now() + 4; let r; do r = g.next(); while (!r.done && performance.now() < until);
    if (r.done) { const b = ctx.createBuffer(2, r.value[0].length, RATE); r.value.forEach((d, i) => b.copyToChannel(d, i)); return b; }
    await new Promise((go) => setTimeout(go, 6));
  }
}
