// Which music plays when, and the crossfades between.

/** Loop points in seconds, for files that are not cut as clean loops: { 'race-mango-bay': [8.0, 104.0] }.
 *  Playback starts at 0, so anything before the first number is an intro heard once. */
export const LOOPS = {};

const FADE = { menu: 1.4, race: 0.9, final: 0.5, results: 0.35, off: 0.8 };
const FINAL_RATE = 1.06;     // final lap without its own file: the same music, about a semitone up

export class Music {
  constructor(assets) { this.assets = assets; this.token = 0; this.cur = null; this.final = false; this.base = null; }
  connect(ctx, out) { this.ctx = ctx; this.out = out; }

  /** Name of the file playing now, or null. */
  get now() { return this.cur?.name ?? null; }

  /** First name in the list that has a file. */
  async _first(names) {
    for (const name of names) { const buffer = await this.assets.get(name); if (buffer) return { name, buffer }; }
    return null;
  }

  // Whatever is playing carries on until its replacement is ready, so a slow download is never a gap.
  async menu() {
    const token = ++this.token, hit = await this._first(['menu']);
    if (token !== this.token) return;
    if (!hit) this._fade(FADE.menu);
    else if (this.now !== 'menu' || this.cur.rate !== 1 || !this.cur.loop) this._play(hit, FADE.menu);
  }

  /** `id` is a shipped track's id, or null for generated and editor tracks. */
  raceNames(id) { return [...(id ? [`race-${id}`] : []), 'race-default', 'menu']; }
  prepare(id) { return this._first(this.raceNames(id)); }

  async race(id) {
    const token = ++this.token; this.final = false; this.base = null;
    const hit = await this._first(this.raceNames(id));
    if (token !== this.token) return;
    if (!hit) { this._fade(FADE.race); return; }
    // With only menu music to go on, let it run on instead of starting it over.
    if (hit.name !== 'menu' || this.now !== 'menu' || this.cur.rate !== 1) this._play(hit, FADE.race);
    this.base = hit.name;
    if (this.final) this.finalLap();                             // it arrived late
    else if (hit.name !== 'menu') await this.assets.get(`${hit.name}-final`);
    if (token === this.token) this.assets.get('results');
  }

  async finalLap() {
    this.final = true;
    if (!this.base) return;
    const { token, base } = this, buffer = base === 'menu' ? null : await this.assets.get(`${base}-final`);
    if (token !== this.token) return;
    if (!buffer) { const t = this.ctx.currentTime; this.cur.rate = FINAL_RATE; this.cur.src.playbackRate.setTargetAtTime(FINAL_RATE, t, 0.4); return; }
    // The same length means the same arrangement with more on top: swap at the same beat. Otherwise start it from the top.
    const same = Math.abs(buffer.duration - this.cur.src.buffer.duration) < 0.1;
    this._play({ name: `${base}-final`, buffer }, FADE.final, { at: same ? this._position() : 0 });
  }

  /** The sting, then menu music. Resolves false if there is no sting, so the caller can play a synth one. */
  async results() {
    const token = ++this.token, buffer = await this.assets.get('results');
    if (token !== this.token) return true;
    if (!buffer) { this.menu(); return false; }
    this._play({ name: 'results', buffer }, FADE.results, { loop: false });
    this.cur.src.onended = () => { if (token === this.token) this.menu(); };
    return true;
  }

  stop() { this.token++; this._fade(FADE.off); }

  _play({ name, buffer }, fade, { loop = true, at = 0 } = {}) {
    this._fade(fade);
    const c = this.ctx, t = c.currentTime, src = c.createBufferSource(), gain = c.createGain();
    const [a, b] = LOOPS[name] || edges(buffer);
    src.buffer = buffer;
    if (loop) { src.loop = true; src.loopStart = a; src.loopEnd = b; }
    const from = at || (LOOPS[name] ? 0 : a);
    gain.gain.value = 0; gain.gain.setTargetAtTime(1, t, fade / 4);
    src.connect(gain); gain.connect(this.out); src.start(t, from);
    this.cur = { name, src, gain, loop, rate: 1, t, from, a, b };
  }
  _fade(fade) {
    const o = this.cur; if (!o) return;
    this.cur = null; const t = this.ctx.currentTime;
    o.src.onended = () => o.gain.disconnect();
    o.gain.gain.setTargetAtTime(0, t, fade / 3); o.src.stop(t + fade * 2.5);
  }
  _position() {
    const { t, from, a, b } = this.cur, p = from + this.ctx.currentTime - t;
    return p < b ? p : a + ((p - a) % (b - a));
  }
}

/** MP3 encoders pad both ends with a few hundredths of a second of silence, heard as a gap on every loop. Skip it. */
export function edges(buffer) {
  const n = buffer.length, most = Math.min(n >> 2, Math.floor(buffer.sampleRate * 0.08)), ch = [];
  for (let i = 0; i < buffer.numberOfChannels; i++) ch.push(buffer.getChannelData(i));
  const loud = (i) => ch.some((d) => Math.abs(d[i]) > 0.002);
  let a = 0, b = n;
  while (a < most && !loud(a)) a++;
  while (n - b < most && !loud(b - 1)) b--;
  // Silence for the whole stretch is part of the music, not padding.
  if (a === most) a = 0;
  if (n - b === most) b = n;
  return [a / buffer.sampleRate, b / buffer.sampleRate];
}
