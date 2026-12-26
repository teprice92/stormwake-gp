// One-shot effects: a recording where there is one (soundSlots.js), otherwise a stand-in made here. The complex stand-ins are baked into
// short buffers once, so playing them is cheap.
import { BY, MOTOR, SHOTS, SLOT_OF } from './soundSlots.js';

/** Build a buffer by filling each channel with fn(samples, sampleRate), then scale the peak to 0.9. */
export function bake(c, seconds, fn, channels = 1) {
  const buf = c.createBuffer(channels, Math.max(1, Math.round(c.sampleRate * seconds)), c.sampleRate);
  for (let ch = 0; ch < channels; ch++) {
    const d = buf.getChannelData(ch); fn(d, c.sampleRate);
    let m = 1e-6; for (const v of d) m = Math.max(m, Math.abs(v));
    for (let i = 0; i < d.length; i++) d[i] *= 0.9 / m;
  }
  return buf;
}
/** Add a decaying sine to `d` from sample `at`, wrapping at the end if asked. A two-term recurrence, far cheaper than sin and exp. */
export function ring(d, sr, at, len, f, decay, amp, wrap = false) {
  const r = Math.exp(-decay / sr), w = (2 * Math.PI * f) / sr, k = 2 * r * Math.cos(w), rr = r * r, n = d.length;
  let y1 = 0, y0 = amp * r * Math.sin(w);
  for (let i = 1; i < len; i++) {
    const j = at + i; if (j >= n && !wrap) return;
    d[j % n] += y0; const y = k * y0 - rr * y1; y1 = y0; y0 = y;
  }
}
const rnd = () => Math.random() * 2 - 1;
export const whiteNoise = (c) => bake(c, 2, (d) => { for (let i = 0; i < d.length; i++) d[i] = rnd(); });

/** Water thrown up and falling back: a hiss that breaks into separate drops. */
function splashBuffer(c) {
  return bake(c, 1.3, (d, sr) => {
    let lp = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / sr;
      lp += (rnd() - lp) * (0.75 - 0.45 * Math.min(1, t));
      d[i] = lp * (Math.exp(-t * 9) + 0.42 * Math.exp(-(((t - 0.3) / 0.2) ** 2)) + 0.12 * Math.exp(-t * 2.5));
    }
    for (let k = 0; k < 46; k++) {
      const at = Math.floor((0.12 + 1.05 * Math.random() ** 1.4) * sr), f = 700 + 2300 * Math.random(), len = Math.floor(sr * (0.008 + 0.02 * Math.random()));
      const amp = 0.22 * Math.random() * (1.2 - at / d.length);
      for (let i = 0, ph = 0; i < len && at + i < d.length; i++) { ph += (2 * Math.PI * f * (1 + 0.7 * i / len)) / sr; d[at + i] += Math.sin(ph) * amp * Math.sin((Math.PI * i) / len); }
    }
    for (let i = 1, n = sr * 0.08; i <= n; i++) d[d.length - i] *= i / n;
  }, 2);
}

/** Hull on something hard: a crack, a few inharmonic rings, bits rattling. */
function crashBuffer(c) {
  const rings = [[196, 11, 0.8], [313, 14, 0.6], [487, 17, 0.5], [741, 22, 0.35], [1187, 30, 0.25], [1930, 40, 0.15]];
  return bake(c, 0.6, (d, sr) => {
    let grit = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / sr;
      if (i % 9 === 0) grit = rnd();                                                // coarse steps sound like splintering
      d[i] = (0.9 * grit + 0.5 * rnd()) * Math.exp(-t * 38);
    }
    for (const [f, k, a] of rings) ring(d, sr, 0, d.length, f, k, a);
    for (let i = 0; i < d.length; i++) d[i] = Math.tanh(d[i] * 1.6);
    for (let k = 0; k < 9; k++) {
      const at = Math.floor((0.07 + 0.4 * Math.random()) * sr), amp = 0.35 * Math.random();
      for (let i = 0; i < sr * 0.012 && at + i < d.length; i++) d[at + i] += rnd() * amp * Math.exp(-i / (sr * 0.003));
    }
    for (let i = 1, n = sr * 0.05; i <= n; i++) d[d.length - i] *= i / n;
  });
}

const GAP = { plunge: 1, splashdown: 0.3, smash: 0.2, hit: 0.07, draft: 1.2, land: 0.06, move: 0.03 };      // scraping a wall reports a hit on every physics step

// Measured against an engine at full throttle, so the cues that matter stay above it.
const LEVEL = { count: 3.8, go: 1.9, land: 0.72, plunge: 1.3, splashdown: 1.1, smash: 1.2, activate: 1.6, eye: 1.6, pickup: 1.3, pickupRed: 1.5, ring: 1.6, ringMiss: 1.1, jump: 1.25, draft: 1.6, 'hail-police': 1.5, 'hail-tour': 1.7, 'hail-creature': 1.5, foul: 1.4, fair: 1.5, gust: 1.2, thunder: 1.5, boostStart: 1.7, checkpoint: 1.8, launch: 1.8, lap: 1.8, finish: 1.4, rival: 1.5, rivalDown: 1.6 };

export class Sfx {
  /** `take(slot)`: a recording as { buffer, gain }, or null. */
  constructor(ctx, out, take = () => null) {
    this.c = ctx; this.out = out; this.take = take; this.last = {}; this.level = 1;
    this.noise = whiteNoise(ctx); this.splash = splashBuffer(ctx); this.crash = crashBuffer(ctx);
  }

  /** Struck: up, then dying away. With `hold` it runs steadily for that share of its length first, like a motor. */
  _env(gain, dur, delay, attack, hold = 0) {
    const g = this.c.createGain(), t = this.c.currentTime + delay;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain * this.level, t + attack); if (hold) g.gain.setValueAtTime(gain * this.level, Math.max(t + attack, t + dur * hold)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(this.out);
    return [g, t];
  }
  _filter(type, from, to, q, t, dur) {
    const f = this.c.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur);
    return f;
  }
  /** An oscillator sliding from `f` to `to`. `cut` adds a lowpass. */
  _tone(f, to, dur, gain, { type = 'sine', delay = 0, attack = 0.004, cut = 0, cutTo = cut, hold = 0 } = {}) {
    const [g, t] = this._env(gain, dur, delay, attack, hold), o = this.c.createOscillator();
    o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + dur);
    if (cut) { const lp = this._filter('lowpass', cut, cutTo, 1, t, dur); o.connect(lp); lp.connect(g); } else o.connect(g);
    o.start(t); o.stop(t + dur + 0.02);
  }
  /** Filtered noise sweeping from `f` to `to`. */
  _air(type, f, to, dur, gain, { q = 0.8, delay = 0, attack = 0.005, hold = 0 } = {}) {
    const [g, t] = this._env(gain, dur, delay, attack, hold), n = this.c.createBufferSource(), flt = this._filter(type, f, to, q, t, dur);
    n.buffer = this.noise; n.loop = true; n.connect(flt); flt.connect(g); n.start(t, Math.random()); n.stop(t + dur + 0.02);
  }
  /** Struck glass: one sine bending another, brightest at the start. */
  _bell(f, dur, gain, { delay = 0, ratio = 3.01, bright = 2 } = {}) {
    const [g, t] = this._env(gain, dur, delay, 0.003), o = this.c.createOscillator(), m = this.c.createOscillator(), depth = this.c.createGain();
    o.frequency.value = f; m.frequency.value = f * ratio;
    depth.gain.setValueAtTime(f * bright, t); depth.gain.exponentialRampToValueAtTime(f * 0.02, t + dur * 0.6);
    m.connect(depth); depth.connect(o.frequency); o.connect(g);
    o.start(t); m.start(t); o.stop(t + dur + 0.02); m.stop(t + dur + 0.02);
  }
  /** Two saws a hair apart behind an opening filter: air horns and brass. */
  _brass(f, dur, gain, delay = 0, cut = 2600) {
    for (const d of [0.996, 1.004]) this._tone(f * d, f * d, dur, gain, { type: 'sawtooth', delay, attack: 0.025, cut, cutTo: cut * 0.45 });
  }
  _sample(buffer, rate, gain, cut) {
    const c = this.c, s = c.createBufferSource(), g = c.createGain(), lp = c.createBiquadFilter();
    s.buffer = buffer; s.playbackRate.value = rate; g.gain.value = gain * this.level; lp.frequency.value = cut;
    s.connect(lp); lp.connect(g); g.connect(this.out); s.start();
  }

  /** Play a recording. False if there is none. `length` cuts it short with a fade. */
  _clip(slot, { rate = 1, gain = 1, cut = 0, delay = 0, length = 0 } = {}) {
    const hit = this.take(slot); if (!hit) return false;
    const c = this.c, s = c.createBufferSource(), g = c.createGain(), t = c.currentTime + delay;
    s.buffer = hit.buffer; s.playbackRate.value = rate; g.gain.value = hit.gain * gain;
    if (cut && cut < 16000) { const lp = c.createBiquadFilter(); lp.frequency.value = cut; s.connect(lp); lp.connect(g); } else s.connect(g);
    g.connect(this.out); s.start(t);
    if (length && length < hit.buffer.duration / rate) { g.gain.setTargetAtTime(0, t + length, 0.03); s.stop(t + length + 0.2); }
    return true;
  }

  /** A row of clicks: a pawl on a ratchet, a chain, slats. `bend` below 1 speeds up. */
  _ticks(n, dur, gain, f, { bend = 1, len = 0.022, q = 3, ringing = 0 } = {}) {
    for (let i = 0; i < n; i++) { const delay = dur * ((i + 0.3) / n) ** bend; this._air('bandpass', f, f * 0.8, len, gain, { q, delay, attack: 0.001 }); if (ringing) this._bell(ringing * (1 + 0.04 * (i % 3)), 0.07, gain * 0.4, { delay, ratio: 2.76, bright: 3 }); }
  }

  /** Transformation machinery. Every part has its own motor and its own lock, heavy boats sound lower, and each stage locks higher
   *  than the one before, so the sequence can be followed by ear. */
  machine(cue, weight, hull, share) { if (!this._machineClip(cue, weight, share)) this._machineSynth(cue, weight, hull, share); }
  /** The recorded version: a few shared clips, tuned by part, stage and weight like the stand-ins. */
  _machineClip({ do: what, part, stage, seconds }, weight, gain) {
    const p = (1.32 - 0.62 * weight) ** 0.6;
    if (what === 'move') { const [slot, tune] = MOTOR[part] || MOTOR.foils; return this._clip(slot, { rate: p * tune, gain, length: Math.max(0.12, seconds) }); }
    if (what === 'lock') return this._clip('machine-lock', { rate: p * (1 + 0.1 * stage), gain });
    if (what === 'ready') return this._clip(weight > 0.8 ? 'machine-diesel' : 'machine-turbine', { rate: p, gain });
    if (what === 'back') return this._clip('machine-back', { rate: p, gain, length: Math.max(0.12, seconds) });
    return what === 'shut' && this._clip('machine-shut', { rate: p, gain });
  }
  _machineSynth({ do: what, part, stage, seconds: d }, weight, hull, share) {
    const p = 1.32 - 0.62 * weight, motor = { attack: Math.min(0.05, d * 0.2), hold: 0.75 }; this.level = 1.9 * share; d = Math.max(0.12, d);
    if (what === 'move') switch (part) {
      case 'foils': this._tone(88 * p, 190 * p, d, 0.2, { ...motor, type: 'sawtooth', cut: 500, cutTo: 1300 }); return this._air('bandpass', 700, 1700, d, 0.3, { q: 2.5, ...motor });
      case 'intakes': this._tone(330 * p, 820 * p, d, 0.08, { ...motor, type: 'square', cut: 1500, cutTo: 3200 }); return this._air('bandpass', 500, 2600, d, 0.22, { q: 1.2, attack: d * 0.6, hold: 0.8 });
      case 'jets': this._air('lowpass', 420, 900, d, 0.42, motor); this._tone(62 * p, 108 * p, d, 0.26, { ...motor, type: 'sawtooth', cut: 420, cutTo: 800 }); return this._ticks(5, d, 0.2, 900 * p, { len: 0.03 });
      case 'tabs': this._tone(260 * p, 340 * p, d, 0.1, { ...motor, type: 'triangle' }); return this._ticks(Math.max(4, Math.round(d / 0.042)), d, 1.1, 2500 * p, { len: 0.03, q: 1.5 });
      case 'nozzle': this._tone(120 * p, 520 * p, d, 0.13, { ...motor, type: 'sawtooth', cut: 900, cutTo: 2800 }); return this._ticks(Math.max(5, Math.round(d / 0.05)), d, 0.24, 1500 * p, { bend: 0.6 });
      case 'vents': this._ticks(4, d, 0.5, 1700 * p, { len: 0.035, q: 1.4, ringing: 620 * p }); return this._air('highpass', 2500, 4200, d, 0.09, motor);
      case 'wings': this._tone(74 * p, 150 * p, d, 0.26, { ...motor, type: 'sawtooth', cut: 420, cutTo: 1100 }); this._tone(410, 290, d, 0.06, { type: 'triangle', attack: d * 0.4, hold: 0.8 }); return this._air('bandpass', 480, 1500, d, 0.32, { q: 1.6, ...motor });
      case 'stacks': this._air('highpass', 2600, 5200, d, 0.2, { attack: 0.02, hold: 0.4 }); this._tone(52 * p, 96 * p, d, 0.34, { ...motor, type: 'sawtooth', cut: 330, cutTo: 620 }); return this._ticks(4, d, 0.24, 520 * p, { len: 0.05, ringing: 240 * p });
      case 'rails': this._tone(110, 660, d, 0.1, { ...motor, type: 'square', cut: 800, cutTo: 5200 }); return this._tone(220, 1320, d, 0.09, motor);
      case 'fins': this._bell(2350 * p, d + 0.25, 0.16, { ratio: 1.41, bright: 1.2 }); return this._air('highpass', 3200, 7000, d, 0.2, { attack: 0.01 });
      case 'paddles': this._ticks(Math.max(5, Math.round(d / 0.065)), d, 0.4, 700 * p, { len: 0.04, ringing: 430 * p }); return this._tone(58 * p, 44 * p, d, 0.3, { ...motor, type: 'sawtooth', cut: 380 });
      default: return;
    }
    if (what === 'lock') {
      const k = p * (1 + 0.13 * stage), [f, ratio, len] = { foils: [240, 2.76, 0.2], intakes: [520, 2.1, 0.14], jets: [170, 2.76, 0.3], tabs: [390, 3.4, 0.12], nozzle: [300, 1.51, 0.4], vents: [660, 2.76, 0.12], wings: [205, 2.76, 0.3], stacks: [150, 1.83, 0.55], rails: [980, 2, 0.4], fins: [1250, 1.41, 0.25], paddles: [125, 2.4, 0.35] }[part] || [300, 2.76, 0.2];
      this._tone(165 * k, 46, 0.15, 0.62); this._bell(f * k, len, 0.34, { ratio, bright: 4 }); this._air('bandpass', 2300 * k, 900, 0.045, 0.5, { q: 1, attack: 0.001 });
      if (part === 'wings') this._bell(f * k * 1.2, len, 0.3, { delay: 0.07, ratio, bright: 4 });
      if (part === 'paddles') this._sample(this.splash, 0.8, 0.5, 4200);
      return;
    }
    // All out: the engines catch.
    if (what === 'ready') {
      if (weight > 0.8) { for (let i = 0; i < 3; i++) this._tone(74 + 9 * i, 40, 0.16, 0.5, { type: 'sawtooth', delay: 0.05 + 0.13 * i, attack: 0.01, cut: 480 }); return this._tone(48, 86, 0.9, 0.3, { type: 'sawtooth', delay: 0.42, attack: 0.15, cut: 300, cutTo: 800 }); }
      const top = hull === 'hydro' ? 2100 : hull === 'catamaran' ? 1300 : 1650;
      this._tone(top * 0.14 * p, top * p, 0.95, 0.1, { type: 'sawtooth', delay: 0.05, attack: 0.35, hold: 0.5, cut: 900, cutTo: 5200 }); if (hull === 'catamaran') this._tone(top * 0.17 * p, top * 1.19 * p, 0.95, 0.08, { type: 'sawtooth', delay: 0.13, attack: 0.35, hold: 0.5, cut: 900, cutTo: 4800 });
      return this._air('bandpass', 500, 3600, 0.95, 0.26, { q: 1.3, delay: 0.05, attack: 0.4, hold: 0.5 });
    }
    // Folding away: the same machinery let go, quieter and downhill.
    if (what === 'back') { this._tone(320 * p, 105 * p, d, 0.1, { type: 'sawtooth', attack: 0.03, hold: 0.6, cut: 1600, cutTo: 450 }); this._air('lowpass', 1700, 300, d, 0.18); return this._ticks(3, d, 0.22, (part === 'stacks' || part === 'paddles' ? 600 : 1500) * p); }
    if (what === 'shut') { this._tone(120 * p, 40, 0.18, 0.5); this._bell(196 * p, 0.16, 0.22, { ratio: 2.76, bright: 4 }); }
  }

  /** `p` is how hard, 0 to 1. */
  play(name, p = 1) {
    const now = this.c.currentTime;
    if (now - (this.last[name] ?? -9) < (GAP[name] || 0)) return;
    this.last[name] = now;
    const slot = SLOT_OF[name], def = SHOTS[slot];
    if (def) { const how = BY[def.by]?.(p) || {}; if (this._clip(slot, { ...how, rate: (how.rate || 1) * (1 + (def.vary || 0) * (2 * Math.random() - 1)) })) return; }
    this.level = LEVEL[name] ?? 1;
    const vary = 0.92 + 0.16 * Math.random();
    switch (name) {
      // Menus: drops of water.
      case 'move': return this._tone(620, 980, 0.055, 0.1);
      case 'ok': this._tone(520, 800, 0.07, 0.14); return this._bell(1175, 0.22, 0.08, { delay: 0.05, bright: 1 });
      case 'back': return this._tone(640, 300, 0.12, 0.14);

      // Start lights: a harbour horn, then the full chord.
      case 'count': this._brass(220, 0.34, 0.1, 0, 2400); return this._tone(110, 104, 0.3, 0.22);
      case 'go': [440, 554, 659].forEach((f) => this._brass(f, 0.95, 0.055, 0, 3800)); this._tone(160, 45, 0.5, 0.4); return this._air('highpass', 2500, 6000, 0.5, 0.08);

      case 'land':
        this._sample(this.splash, vary * (1.3 - 0.45 * p), 0.2 + 0.6 * p, 2600 + 7000 * p);
        this._tone((170 - 40 * p) * vary, 42, 0.13 + 0.2 * p, 0.25 + 0.5 * p);                      // the hull taking it
        return this._air('bandpass', 1500, 500, 0.07, 0.2 + 0.3 * p, { q: 0.7 });
      case 'hit':
        this._sample(this.crash, vary * (1.4 - 0.55 * p), 0.16 + 0.6 * p, 1800 + 8000 * p);
        return this._tone(130 * vary, 38, 0.16 + 0.14 * p, 0.15 + 0.5 * p);

      // Over the edge: the stomach drops, then the wind comes up. And the bottom of it.
      case 'plunge':
        this._tone(420, 90, 1.5, 0.16, { type: 'triangle', attack: 0.15 });
        return this._air('bandpass', 380, 3000, 2, 0.34, { q: 1.3, attack: 1.1 });
      case 'splashdown':
        this._tone(72, 24, 0.9, 0.75 * p); this._tone(120, 36, 0.35, 0.5 * p);
        this._sample(this.splash, 0.55, 0.85 * p, 5200);
        return this._air('lowpass', 1500, 220, 1.6, 0.4 * p, { delay: 0.08, attack: 0.05 });
      // Boards giving way.
      case 'smash':
        this._sample(this.crash, 0.72 * vary, 0.8 * p, 7000); this._sample(this.crash, 1.35 * vary, 0.45 * p, 9000);
        return this._tone(110, 32, 0.35, 0.55 * p);
      // Green: two notes and heavy machinery letting go.
      case 'activate':
        this._bell(659, 0.3, 0.14, { bright: 1.4 }); this._bell(988, 0.5, 0.14, { delay: 0.1, bright: 1.4 });
        this._tone(70, 48, 0.8, 0.28, { type: 'sawtooth', delay: 0.12, attack: 0.05, cut: 420, cutTo: 160 });
        return this._air('lowpass', 900, 260, 0.8, 0.22, { delay: 0.12, attack: 0.08 });
      // A storm eye: a rising run that hangs in the air.
      case 'eye':
        [880, 1109, 1319, 1760, 2217].forEach((f, i) => this._bell(f, 0.5 + 0.16 * i, 0.12, { delay: 0.065 * i, ratio: 2, bright: 1.2 }));
        return this._air('highpass', 3500, 8000, 0.7, 0.06, { attack: 0.3 });

      // Sucked in, then three rising chimes.
      case 'pickup':
        this._air('bandpass', 700, 5200, 0.16, 0.22, { q: 2.5, attack: 0.1 });
        this._tone(90, 180, 0.16, 0.25);
        return [784, 1175, 1568].forEach((f, i) => this._bell(f, 0.28 + 0.1 * i, 0.13, { delay: 0.06 + 0.055 * i }));

      // The big one: the same idea an octave down, with a kick and a fuller chord on top.
      case 'pickupRed':
        this._air('bandpass', 400, 4200, 0.24, 0.3, { q: 2, attack: 0.14 });
        this._tone(130, 40, 0.4, 0.5); this._brass(294, 0.4, 0.04, 0.1);
        return [587, 880, 1175, 1760].forEach((f, i) => this._bell(f, 0.4 + 0.12 * i, 0.13, { delay: 0.08 + 0.05 * i }));

      // Through a ring: a chime that climbs a scale as the streak grows. A miss: a hollow knock.
      case 'ring': { const f = 659 * 2 ** ([0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26][Math.min(11, Math.round(p * 12) - 1)] / 12 || 0); this._bell(f, 0.4, 0.15, { ratio: 2, bright: 1.6 }); return this._bell(f * 1.5, 0.5, 0.09, { delay: 0.06, ratio: 2, bright: 1.2 }); }
      case 'ringMiss': this._tone(210, 120, 0.2, 0.2, { type: 'triangle' }); return this._tone(140, 80, 0.26, 0.2, { delay: 0.09, type: 'triangle' });

      // Boost jump: a pneumatic kick, then air rushing under the hull.
      case 'jump':
        this._tone(95, 330, 0.2, 0.5, { attack: 0.006 }); this._air('lowpass', 5200, 500, 0.22, 0.4, { attack: 0.003 });
        return this._air('bandpass', 700, 2600, 0.45, 0.16, { q: 1.4, delay: 0.08, attack: 0.14 });
      // Locked into a slipstream. EngineVoice carries the rush while it lasts.
      case 'draft':
        this._air('bandpass', 500, 2400, 0.4, 0.26, { q: 2.2, attack: 0.22 });
        return this._tone(330, 660, 0.3, 0.07, { type: 'triangle', attack: 0.12 });

      // Whirlpools: a gurgle ahead, the drag of being caught, and the pop of getting out. Wave machines: a klaxon, a slam, and the lift of a wave.
      case 'poolWarn': for (let i = 0; i < 5; i++) this._tone(170 - 14 * i, 250 - 10 * i, 0.13, 0.26, { delay: 0.13 * i, attack: 0.03 }); return this._air('bandpass', 700, 220, 0.9, 0.3, { q: 2.4, attack: 0.25 });
      case 'whirl': this._tone(190, 52, 0.9, 0.34, { type: 'triangle', attack: 0.06 }); return this._air('bandpass', 1300, 240, 1, 0.42, { q: 1.8, attack: 0.12, hold: 0.3 });
      case 'whirlOut': this._tone(110, 420, 0.24, 0.3, { attack: 0.02 }); this._bell(1046, 0.4, 0.1, { delay: 0.1, ratio: 2, bright: 1.2 }); return this._air('bandpass', 500, 3200, 0.4, 0.28, { q: 1.3, attack: 0.12 });
      case 'whirlFree': return this._air('bandpass', 400, 1400, 0.5, 0.2, { q: 1.3, attack: 0.2 });
      case 'waveHorn': for (const at of [0, 0.42]) for (const f of [220, 277]) this._brass(f, 0.28, 0.03 + 0.06 * p, at, 1900); return this._tone(60, 130, 1.6, 0.05 + 0.15 * p, { type: 'sawtooth', attack: 0.5, cut: 300, cutTo: 900, hold: 0.6 });
      case 'waveSlam': this._tone(82, 30, 0.7, 0.15 + 0.5 * p); return this._sample(this.splash, 0.62, 0.15 + 0.6 * p, 3200);
      case 'surf': this._air('bandpass', 420, 2600, 0.8, 0.32, { q: 1.3, attack: 0.3 }); return [587, 784, 988].forEach((f, i) => this._bell(f, 0.35, 0.08, { delay: 0.07 * i, ratio: 2, bright: 1 }));

      // Rivals. The card: a slow heartbeat under a rising minor chord. Beaten: the same chord, turned major and let loose.
      case 'rival': for (const at of [0, 0.62, 1.24]) { this._tone(74, 36, 0.4, 0.55, { delay: at }); this._tone(68, 34, 0.3, 0.32, { delay: at + 0.17 }); }
        [110, 131, 165].forEach((f, i) => this._brass(f, 1.7 - 0.3 * i, 0.06, 0.62 + 0.3 * i, 1500)); return this._air('bandpass', 260, 2200, 1.9, 0.22, { q: 1.4, attack: 1.5 });
      case 'rivalDown': [220, 277, 330, 440].forEach((f, i) => this._brass(f, i === 3 ? 1.3 : 0.24, 0.075, 0.15 * i, 3200)); return [880, 1109, 1319, 1760].forEach((f, i) => this._bell(f, 0.9, 0.08, { delay: 0.5 + 0.09 * i, ratio: 2, bright: 1.4 }));

      // Traffic announcing itself: two whoops, a ship's horn, a roar from below.
      case 'hail-police': for (const at of [0, 0.34]) this._tone(520, 1500, 0.3, 0.24, { type: 'square', delay: at, attack: 0.02, cut: 3000, hold: 0.7 }); return;
      case 'hail-tour': for (const [at, len] of [[0, 0.38], [0.5, 0.95]]) for (const f of [147, 185, 220]) this._brass(f, len, 0.06, at, 1500); return;
      case 'hail-creature':
        this._tone(95, 38, 1.5, 0.5, { type: 'sawtooth', attack: 0.25, cut: 700, cutTo: 160 }); this._tone(142, 61, 1.3, 0.25, { type: 'square', delay: 0.06, attack: 0.3, cut: 520, cutTo: 140 });
        return this._air('bandpass', 260, 620, 1.4, 0.35, { q: 1.6, attack: 0.4 });

      // Weather. Foul: a low horn and a far rumble. Fair: two soft rising notes. A gust: air rising before it arrives.
      case 'foul': this._brass(147, 0.7, 0.07, 0, 1300); this._brass(139, 0.9, 0.07, 0.42, 1100); return this._air('lowpass', 240, 90, 1.8, 0.5, { delay: 0.2, attack: 0.3 });
      case 'fair': this._bell(587, 0.6, 0.09, { ratio: 2, bright: 0.8 }); return this._bell(880, 0.9, 0.09, { delay: 0.16, ratio: 2, bright: 0.8 });
      case 'gust': return this._air('bandpass', 320, 1100, 2.6, 0.2 + 0.4 * p, { q: 1.4, attack: 0.6, hold: 0.5 });
      // Thunder comes after its flash, later and duller the further off it struck.
      case 'thunder': { const delay = 0.35 + 1.5 * p, near = 1 - p; if (near > 0.4) this._air('bandpass', 1800, 500, 0.35, 0.4 * near, { delay, q: 0.6, attack: 0.004 });
        this._air('lowpass', 420 - 200 * p, 60, 2.6, 0.75 - 0.3 * p, { delay, attack: 0.05 + 0.2 * p }); return this._tone(62, 28, 1.8, 0.4 - 0.2 * p, { delay, attack: 0.08 }); }

      // Ignition: a punch, fuel catching, then the climb. EngineVoice carries the burn itself.
      case 'boostStart':
        this._tone(150, 34, 0.55, 0.6);
        this._air('lowpass', 500, 6500, 0.4, 0.4, { q: 2, attack: 0.05 });
        this._tone(180, 1250, 0.6, 0.07, { type: 'sawtooth', attack: 0.12, cut: 900, cutTo: 5000 });
        for (let i = 0; i < 4; i++) this._air('bandpass', 2600, 1400, 0.03, 0.3, { delay: 0.05 + 0.06 * i + 0.04 * Math.random(), q: 1.5, attack: 0.002 });
        return;

      // Through the gate: a rush of air and two notes.
      case 'checkpoint':
        this._air('bandpass', 900, 2600, 0.3, 0.12, { q: 1.2, attack: 0.1 });
        this._bell(880, 0.3, 0.13, { ratio: 2, bright: 1.4 }); return this._bell(1319, 0.5, 0.13, { delay: 0.09, ratio: 2, bright: 1.4 });
      case 'launch':
        this._air('lowpass', 400, 4200, 0.5, 0.35, { q: 1.5, attack: 0.08 });
        this._tone(75, 210, 0.5, 0.16, { type: 'sawtooth', attack: 0.05, cut: 700, cutTo: 2600 });
        return this._bell(1175, 0.35, 0.1, { delay: 0.12 });
      case 'lap': return [587, 880, 1175].forEach((f, i) => { this._bell(f, 0.4, 0.13, { delay: i * 0.09, ratio: 2, bright: 1.6 }); this._brass(f / 2, 0.18, 0.035, i * 0.09); });
      case 'cpMiss': for (const at of [0, 0.24]) this._tone(330, 196, 0.2, 0.3, { type: 'square', delay: at, cut: 1500 }); return this._tone(98, 62, 0.5, 0.3, { type: 'triangle' });
      case 'finish':
        [[392, 0, 0.16], [523, 0.14, 0.16], [659, 0.28, 0.16], [784, 0.42, 0.8]].forEach(([f, at, len]) => this._brass(f, len, 0.075, at, 3600));
        this._brass(523, 0.8, 0.045, 0.42); this._bell(1568, 0.9, 0.08, { delay: 0.42 });
        return this._air('highpass', 3000, 7000, 0.9, 0.07, { delay: 0.42 });
      // Results screen, when there is no sting file.
      case 'podium':
        [[[262, 392, 523], 0, 0.3], [[262, 392, 523], 0.36, 0.14], [[294, 440, 587], 0.54, 0.3], [[330, 494, 659, 988], 0.9, 1.5]]
          .forEach(([chord, at, len]) => { chord.forEach((f) => this._brass(f, len, 0.045, at, 3200)); this._tone(chord[0] / 2, chord[0] / 4, 0.3, 0.3, { delay: at }); });
        return this._air('highpass', 4000, 8000, 1.4, 0.07, { delay: 0.9 });
    }
  }
}
