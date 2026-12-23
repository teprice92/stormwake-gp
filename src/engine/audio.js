import { clamp } from './util.js';

/** Small WebAudio synth: engines, water rush, boost and UI blips. No samples. */
export class Audio {
  constructor() {
    this.muted = false; this.voices = [];
    try { this.muted = localStorage.getItem('stormwake.muted') === '1'; } catch { /* storage blocked */ }
    const start = () => this._start();
    addEventListener('pointerdown', start); addEventListener('keydown', start);
  }

  _start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = (this.ctx = new AC());
    this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : 0.5;
    const comp = c.createDynamicsCompressor(); this.master.connect(comp); comp.connect(c.destination);
    const buf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.noise = buf;
  }

  toggle() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    try { localStorage.setItem('stormwake.muted', this.muted ? '1' : '0'); } catch { /* storage blocked */ }
    return this.muted;
  }

  _voice() {
    const c = this.ctx, out = c.createGain(), lp = c.createBiquadFilter(), a = c.createOscillator(), b = c.createOscillator();
    out.gain.value = 0; lp.type = 'lowpass'; a.type = 'sawtooth'; b.type = 'square';
    a.connect(lp); b.connect(lp); lp.connect(out); out.connect(this.master); a.start(); b.start();
    const n = c.createBufferSource(), bp = c.createBiquadFilter(), ng = c.createGain();
    n.buffer = this.noise; n.loop = true; bp.type = 'bandpass'; bp.Q.value = 0.6; ng.gain.value = 0;
    n.connect(bp); bp.connect(ng); ng.connect(this.master); n.start();
    return { out, lp, a, b, bp, ng };
  }

  /** Continuous sound for the human boats; pass [] to go quiet. */
  engines(boats) {
    if (!this.ctx) return;
    while (this.voices.length < boats.length) this.voices.push(this._voice());
    const t = this.ctx.currentTime;
    this.voices.forEach((v, i) => {
      const b = boats[i], set = (p, x) => p.setTargetAtTime(x, t, 0.06);
      if (!b) { set(v.out.gain, 0); set(v.ng.gain, 0); return; }
      const k = clamp(Math.abs(b.speed) / 60, 0, 1.4), air = b.contact < 0.02 ? 1 : 0, share = 1 / Math.sqrt(boats.length);
      const f = 42 + 78 * k + 22 * b.throttle + air * 30 + (b.boosting ? 26 : 0) + i * 5;
      set(v.a.frequency, f); set(v.b.frequency, f * 0.502);
      set(v.lp.frequency, 260 + 900 * k + (b.boosting ? 900 : 0));
      set(v.out.gain, (0.05 + 0.07 * b.throttle + 0.03 * k) * share);
      set(v.bp.frequency, b.boosting ? 1500 : 500 + 700 * k);
      set(v.ng.gain, ((air ? 0.02 : 0.11 * k) + (b.boosting ? 0.16 : 0)) * share);
    });
  }

  _blip(freq, dur, type = 'square', gain = 0.12, to = freq, delay = 0) {
    if (!this.ctx || this.muted) return;
    const c = this.ctx, t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.02);
  }
  _burst(dur, freq, gain) {
    if (!this.ctx || this.muted) return;
    const c = this.ctx, t = c.currentTime, n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    n.buffer = this.noise; f.type = 'lowpass'; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(120, t + dur);
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    n.connect(f); f.connect(g); g.connect(this.master); n.start(t, Math.random()); n.stop(t + dur);
  }

  play(name, p = 1) {
    switch (name) {
      case 'move': return this._blip(520, 0.05, 'square', 0.05);
      case 'ok': this._blip(520, 0.08, 'square', 0.08); return this._blip(780, 0.12, 'square', 0.08, 780, 0.06);
      case 'back': return this._blip(420, 0.1, 'square', 0.07, 260);
      case 'count': return this._blip(440, 0.22, 'square', 0.14);
      case 'go': return this._blip(880, 0.55, 'square', 0.16);
      case 'land': return this._burst(0.35 + 0.35 * p, 1800, 0.25 + 0.4 * p);
      case 'hit': this._burst(0.2, 900, 0.5 * p + 0.15); return this._blip(110, 0.18, 'triangle', 0.3 * p, 45);
      case 'boostStart': this._blip(90, 0.4, 'sawtooth', 0.14, 420); return this._burst(0.6, 5200, 0.4);      // the hull unfolding, then the burn
      case 'pickup': this._blip(620, 0.09, 'square', 0.07, 930); return this._blip(1240, 0.24, 'triangle', 0.2, 1860, 0.06);
      case 'checkpoint': this._blip(740, 0.08, 'triangle', 0.14); return this._blip(1110, 0.14, 'triangle', 0.14, 1110, 0.07);
      case 'lap': case 'launch': [660, 830, 990].forEach((f, i) => this._blip(f, 0.14, 'triangle', 0.15, f, i * 0.08)); return;
      case 'finish': [523, 659, 784, 1046].forEach((f, i) => this._blip(f, 0.3, 'triangle', 0.18, f, i * 0.12)); return;
    }
  }
}
