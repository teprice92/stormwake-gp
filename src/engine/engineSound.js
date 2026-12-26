// Continuous sound: a human player's boat (engine, water along the hull, rockets), traffic, weather, and the place.
// Every part plays its recording if there is one (soundSlots.js, LOOPS), else a stand-in made here.
import { clamp, smooth } from './util.js';
import { bake, ring } from './sfx.js';

// Uneven cylinders make the burble. Two baked loops, one lazy and one screaming, are mixed by revs and sped up or slowed
// down, so a boat costs three looping samples and one oscillator.
const BEAT = [1, 0.62, 0.86, 0.5, 0.94, 0.7, 0.8, 0.56], SWING = [0, 0.1, -0.05, 0.08, 0.02, -0.08, 0.06, -0.04];
function engineLoop(c, firing, count, rings, hiss) {
  return bake(c, count / firing, (d, sr) => {
    const n = d.length, len = Math.floor(sr * 0.05);
    for (let k = 0; k < count; k++) {
      const at = Math.floor(((k + SWING[k % 8] + 1) / count) * n), amp = BEAT[k % 8] * (0.92 + 0.16 * Math.random());
      // Everything wraps, so the loop has no seam.
      for (let i = 0, e = hiss * amp, fall = Math.exp(-260 / sr); i < len; i++, e *= fall) d[(at + i) % n] += (Math.random() * 2 - 1) * e;
      for (const [f, decay, a] of rings) ring(d, sr, at, len, f, decay, a * amp, true);
    }
    for (let i = 0; i < n; i++) d[i] = Math.tanh(d[i] * 1.5);
  });
}
export const engineLoops = (c) => ({
  low: engineLoop(c, 48, 24, [[62, 26, 1], [118, 38, 0.7], [231, 60, 0.4], [437, 95, 0.22]], 0.3),
  high: engineLoop(c, 120, 32, [[126, 45, 0.8], [262, 60, 0.8], [545, 90, 0.55], [1120, 130, 0.35], [2100, 190, 0.18]], 0.45),
});

export class EngineVoice {
  /** `take(slot)`: a recorded loop as { buffer, gain }, or null. Each part of the sound is recorded or not on its own. */
  constructor(c, out, loops, noise, take = () => null) {
    this.c = c;
    this.bus = c.createGain(); this.bus.connect(out);
    const gain = (to) => { const g = c.createGain(); g.gain.value = 0; g.connect(to); return g; };
    const filter = (type, q, to) => { const f = c.createBiquadFilter(); f.type = type; f.Q.value = q; f.connect(to); return f; };
    const loop = (buffer, ...to) => { const s = c.createBufferSource(); s.buffer = buffer; s.loop = true; to.forEach((n) => s.connect(n)); s.start(0, Math.random() * buffer.duration); return s; };
    const rec = (this.rec = Object.fromEntries(['engine-low', 'engine-high', 'hull-water', 'boost-loop', 'draft-loop'].map((s) => [s, take(s)])));
    this.tone = filter('lowpass', 0.8, this.bus);
    this.lowG = gain(this.tone); this.highG = gain(this.tone);
    this.low = loop((rec['engine-low'] || { buffer: loops.low }).buffer, this.lowG);
    // One recorded engine on its own goes all the way up. A synthetic scream on top would give the game away.
    this.solo = !!rec['engine-low'] && !rec['engine-high'];
    this.high = this.solo ? null : loop((rec['engine-high'] || { buffer: loops.high }).buffer, this.highG);
    this.waterG = gain(this.bus); this.water = rec['hull-water'] ? filter('lowpass', 0.5, this.waterG) : filter('bandpass', 0.5, this.waterG);
    this.jetG = gain(this.bus); this.jet = filter('lowpass', rec['boost-loop'] ? 0.5 : 1.2, this.jetG);
    this.windG = gain(this.bus); this.wind = rec['draft-loop'] ? filter('lowpass', 0.5, this.windG) : filter('bandpass', 3, this.windG);
    const parts = [['hull-water', this.water], ['boost-loop', this.jet], ['draft-loop', this.wind]], made = parts.filter(([s]) => !rec[s]).map(([, f]) => f);
    [this.hullSrc, this.jetSrc, this.windSrc] = parts.map(([s, f]) => rec[s] && loop(rec[s].buffer, f));
    this.hiss = made.length ? loop(noise, ...made) : null;
    if (!rec['boost-loop']) { this.whineG = gain(this.bus); this.whine = c.createOscillator(); this.whine.type = 'triangle'; this.whine.connect(this.whineG); this.whine.start(); }
  }

  update(b, share, detune) {
    const t = this.c.currentTime, set = (p, v, k = 0.07) => p.setTargetAtTime(v, t, k), { rec } = this;
    const armed = b.boost > 0, boost = b.boosting;
    const k = clamp(Math.abs(b.speed) / 60, 0, 1.4), wet = clamp(b.contact, 0, 1), air = b.contact < 0.02;
    // Out of the water the propeller has nothing to push, so the revs run away.
    const rev = 0.22 + 0.5 * k + 0.22 * b.throttle + (1 - wet) * (0.08 + 0.26 * b.throttle) + (boost ? 0.22 : 0);
    const tune = (1.22 - 0.44 * (b.def?.stats?.weight ?? 0.5)) * detune;     // light boats buzz, heavy ones rumble
    const scream = smooth(0.4, 1.05, rev), load = 0.55 + 0.45 * b.throttle;
    // A recording holds more of the real engine's character, and loses it if stretched as far as the stand-in.
    const real = tune ** 0.6, L = rec['engine-low'], H = rec['engine-high'];
    set(this.low.playbackRate, L ? real * (0.5 + 0.85 * rev) : tune * (0.62 + 1.05 * rev));
    set(this.lowG.gain, 0.17 * (L?.gain ?? 1) * load * (this.solo ? 0.8 + 0.25 * scream : 1 - 0.65 * scream) * share);
    if (this.high) { set(this.high.playbackRate, H ? real * (0.55 + 0.5 * rev) : tune * (0.42 + 0.68 * rev)); set(this.highG.gain, 0.15 * (H?.gain ?? 1) * load * scream * share); }
    set(this.tone.frequency, L || H ? 1500 + 6000 * scream + 3000 * b.throttle + (air ? 2000 : 0) : 500 + 2600 * scream + 1100 * b.throttle + (air ? 900 : 0));
    set(this.water.frequency, this.hullSrc ? 900 + 7000 * k : 480 + 1000 * k); if (this.hullSrc) set(this.hullSrc.playbackRate, 0.82 + 0.28 * k);
    set(this.waterG.gain, (air ? 0.008 : 0.13 * k * (0.5 + 0.5 * wet)) * (rec['hull-water']?.gain ?? 1) * share, 0.05);
    set(this.jet.frequency, this.jetSrc ? (boost ? 7000 + 5000 * k : 420) : boost ? 1500 + 900 * k : 300, 0.12); if (this.jetSrc) set(this.jetSrc.playbackRate, (boost ? 0.94 : 0.75) + 0.12 * k, 0.15);
    set(this.jetG.gain, (boost ? 0.24 : armed ? 0.02 : 0) * (rec['boost-loop']?.gain ?? 1) * share, boost ? 0.04 : 0.14);
    // Slipstream: a hollow rush that climbs in pitch as the pull builds.
    const draft = b.draft || 0; set(this.wind.frequency, this.windSrc ? 1200 + 8000 * draft : 700 + 1500 * draft, 0.1); if (this.windSrc) set(this.windSrc.playbackRate, 0.85 + 0.3 * draft, 0.1);
    set(this.windG.gain, 0.42 * draft * (rec['draft-loop']?.gain ?? 1) * share, 0.08);
    if (this.whine) { set(this.whine.frequency, armed ? (boost ? 1650 : 760) + 240 * k : 320, 0.22); set(this.whineG.gain, (boost ? 0.014 : armed ? 0.005 : 0) * share, 0.12); }
  }

  stop() {
    const t = this.c.currentTime;
    this.bus.gain.setTargetAtTime(0, t, 0.06);
    for (const s of [this.low, this.high, this.hiss, this.whine, this.hullSrc, this.jetSrc, this.windSrc]) s?.stop(t + 0.5);
    this.low.onended = () => this.bus.disconnect();
  }
}

/** The sound of one kind of traffic, louder as it gets closer: a wailing siren, a slow diesel, something breathing, or a whirlpool. */
export class TrafficVoice {
  constructor(c, out, loops, noise, type, take = () => null) {
    this.c = c; this.type = type; this.bus = c.createGain(); this.bus.gain.value = 0; this.bus.connect(out);
    const loop = (buffer, rate, gain, cut) => { const s = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter(); s.buffer = buffer; s.loop = true; s.playbackRate.value = rate; g.gain.value = gain; f.type = 'lowpass'; f.frequency.value = cut; s.connect(f); f.connect(g); g.connect(this.bus); s.start(0, Math.random() * buffer.duration); return s; };
    const rec = take(`traffic-${type}`);
    this.parts = rec ? [loop(rec.buffer, 1, rec.gain, 12000)] : type === 'police' ? [loop(loops.high, 0.95, 0.5, 2600)] : type === 'tour' ? [loop(loops.low, 0.75, 0.8, 1100)] : type === 'pool' ? [loop(noise, 0.5, 1.1, 520), loop(noise, 0.22, 1, 190)] : [loop(noise, 0.35, 0.9, 260), loop(loops.low, 0.2, 0.8, 240)];
    if (type === 'police' && !rec) {
      // The wail: one oscillator swept by another.
      const o = c.createOscillator(), lfo = c.createOscillator(), deep = c.createGain(), g = c.createGain(), f = c.createBiquadFilter();
      o.type = 'square'; o.frequency.value = 900; lfo.type = 'triangle'; lfo.frequency.value = 0.62; deep.gain.value = 330; lfo.connect(deep); deep.connect(o.frequency);
      f.type = 'bandpass'; f.frequency.value = 1150; f.Q.value = 0.9; g.gain.value = 0.34; o.connect(f); f.connect(g); g.connect(this.bus); o.start(); lfo.start(); this.parts.push(o, lfo);
    }
  }
  update(near, on) { this.bus.gain.setTargetAtTime(on ? 0.5 / (1 + (near / 28) ** 2) : 0, this.c.currentTime, 0.08); }
  stop() {
    const t = this.c.currentTime; this.bus.gain.setTargetAtTime(0, t, 0.15);
    for (const s of this.parts) s.stop(t + 1);
    this.parts[0].onended = () => this.bus.disconnect();
  }
}

/** Rain on the water and the wind over it, for everybody at once. */
export class WeatherVoice {
  constructor(c, out, noise, take = () => null) {
    this.c = c; this.bus = c.createGain(); this.bus.connect(out); this.srcs = [];
    const source = (buffer) => { const s = c.createBufferSource(); s.buffer = buffer; s.loop = true; s.start(0, Math.random() * buffer.duration); this.srcs.push(s); return s; };
    const path = (rec, type, f, q) => { const flt = c.createBiquadFilter(), g = c.createGain(); flt.type = rec ? 'lowpass' : type; flt.frequency.value = rec ? 14000 : f; flt.Q.value = rec ? 0.5 : q; g.gain.value = 0; source(rec?.buffer || noise).connect(flt); flt.connect(g); g.connect(this.bus); return [flt, g]; };
    this.recR = take('rain'); this.recW = take('wind');
    [this.hiss, this.rain] = path(this.recR, 'highpass', 2600, 0.5); [this.howl, this.wind] = path(this.recW, 'bandpass', 420, 2.6);
  }
  update({ rain, wind }) {
    const t = this.c.currentTime, set = (p, v) => p.setTargetAtTime(v, t, 0.18);
    set(this.rain.gain, 0.055 * (this.recR?.gain ?? 1) * rain); set(this.wind.gain, 0.34 * (this.recW?.gain ?? 1) * wind); set(this.howl.frequency, this.recW ? 1500 + 8000 * wind : 300 + 620 * wind);
  }
  stop() { const t = this.c.currentTime; this.bus.gain.setTargetAtTime(0, t, 0.2); for (const s of this.srcs) s.stop(t + 1.2); this.srcs[0].onended = () => this.bus.disconnect(); }
}

/** The place itself: surf, ice, cranes, trains. Recorded or silent: a stand-in would be one more hiss. */
export class AmbienceVoice {
  constructor(c, out, { buffer, gain }) {
    this.c = c; this.level = gain; this.g = c.createGain(); this.g.gain.value = 0; this.g.connect(out);
    this.src = c.createBufferSource(); this.src.buffer = buffer; this.src.loop = true; this.src.connect(this.g); this.src.start(0, Math.random() * buffer.duration); this.set(1);
  }
  set(k) { this.g.gain.setTargetAtTime(this.level * k, this.c.currentTime, 0.5); }
  stop() { const t = this.c.currentTime; this.g.gain.setTargetAtTime(0, t, 0.35); this.src.stop(t + 2); this.src.onended = () => this.g.disconnect(); }
}
