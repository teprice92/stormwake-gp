// The continuous sound of a human player's boat: engine, water along the hull, rockets.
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
  constructor(c, out, loops, noise) {
    this.c = c; this.armed = null; this.boosting = false;
    this.bus = c.createGain(); this.bus.connect(out);
    const gain = (to) => { const g = c.createGain(); g.gain.value = 0; g.connect(to); return g; };
    const filter = (type, q, to) => { const f = c.createBiquadFilter(); f.type = type; f.Q.value = q; f.connect(to); return f; };
    const loop = (buffer, ...to) => { const s = c.createBufferSource(); s.buffer = buffer; s.loop = true; to.forEach((n) => s.connect(n)); s.start(0, Math.random() * buffer.duration); return s; };
    this.tone = filter('lowpass', 0.8, this.bus);
    this.lowG = gain(this.tone); this.highG = gain(this.tone);
    this.low = loop(loops.low, this.lowG); this.high = loop(loops.high, this.highG);
    this.waterG = gain(this.bus); this.water = filter('bandpass', 0.5, this.waterG);
    this.jetG = gain(this.bus); this.jet = filter('lowpass', 1.2, this.jetG);
    this.windG = gain(this.bus); this.wind = filter('bandpass', 3, this.windG);
    this.hiss = loop(noise, this.water, this.jet, this.wind);
    this.whineG = gain(this.bus); this.whine = c.createOscillator(); this.whine.type = 'triangle'; this.whine.connect(this.whineG); this.whine.start();
  }

  /** Returns 'deploy' or 'stow' when rocket form changes. */
  update(b, share, detune) {
    const t = this.c.currentTime, set = (p, v, k = 0.07) => p.setTargetAtTime(v, t, k);
    const armed = b.boost > 0, boost = b.boosting, change = this.armed !== null && armed !== this.armed ? (armed ? 'deploy' : 'stow') : null;
    this.armed = armed;
    const k = clamp(Math.abs(b.speed) / 60, 0, 1.4), wet = clamp(b.contact, 0, 1), air = b.contact < 0.02;
    // Out of the water the propeller has nothing to push, so the revs run away.
    const rev = 0.22 + 0.5 * k + 0.22 * b.throttle + (1 - wet) * (0.08 + 0.26 * b.throttle) + (boost ? 0.22 : 0);
    const tune = (1.22 - 0.44 * (b.def?.stats?.weight ?? 0.5)) * detune;     // light boats buzz, heavy ones rumble
    const scream = smooth(0.4, 1.05, rev), load = 0.55 + 0.45 * b.throttle;
    set(this.low.playbackRate, tune * (0.62 + 1.05 * rev)); set(this.high.playbackRate, tune * (0.42 + 0.68 * rev));
    set(this.lowG.gain, 0.17 * load * (1 - 0.65 * scream) * share); set(this.highG.gain, 0.15 * load * scream * share);
    set(this.tone.frequency, 500 + 2600 * scream + 1100 * b.throttle + (air ? 900 : 0));
    set(this.water.frequency, 480 + 1000 * k); set(this.waterG.gain, (air ? 0.008 : 0.13 * k * (0.5 + 0.5 * wet)) * share, 0.05);
    set(this.jet.frequency, boost ? 1500 + 900 * k : 300, 0.12); set(this.jetG.gain, (boost ? 0.24 : armed ? 0.02 : 0) * share, boost ? 0.04 : 0.14);
    // Slipstream: a hollow rush that climbs in pitch as the pull builds.
    const draft = b.draft || 0; set(this.wind.frequency, 700 + 1500 * draft, 0.1); set(this.windG.gain, 0.42 * draft * share, 0.08);
    set(this.whine.frequency, armed ? (boost ? 1650 : 760) + 240 * k : 320, 0.22); set(this.whineG.gain, (boost ? 0.014 : armed ? 0.005 : 0) * share, 0.12);
    return change;
  }

  stop() {
    const t = this.c.currentTime;
    this.bus.gain.setTargetAtTime(0, t, 0.06);
    for (const s of [this.low, this.high, this.hiss, this.whine]) s.stop(t + 0.5);
    this.whine.onended = () => this.bus.disconnect();
  }
}
