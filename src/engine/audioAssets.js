// Recorded sounds: fetched when first wanted, decoded once. Names are in soundSlots.js, making them in docs/AUDIO-ASSETS.md.
import { compose, scoreOf } from './score.js';
import { gainOf, isEffect, joinOf, kindOf, seamless, slotOf, takesOf, trimmed } from './soundSlots.js';

const DIR = 'assets/audio/';
const KEEP = { music: 4, ambience: 2 };      // decoded music is about 20 MB a minute: menu, race, its final lap and the results sting are enough

/** `ready` resolves to the AudioContext, which only exists after the first key or click. Downloads don't wait for it.
 *  `recorded`: false leaves the effects to their stand-ins (?sounds=synth). Music and speech have none, so they stay. */
export class AudioAssets {
  constructor(ready, { recorded = true } = {}) {
    this.ready = ready; this.recorded = recorded; this.items = new Map(); this.loops = 0;      // `loops` goes up whenever a loop comes in
    this.clips = null; this.index = this._index();
  }
  /** What there is, so nothing is asked for in vain. Without the list, music and speech are looked for by name and effects use their stand-ins. */
  async _index() {
    try {
      const r = await fetch(`${DIR}index.json`); if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const { clips } = await r.json(), ok = Object.entries(clips).filter(([name, c]) => kindOf(name) && typeof c?.file === 'string' && /^[\w.-]+$/.test(c.file));
      this.clips = Object.fromEntries(ok);
    } catch (e) { console.info(`[stormwake] no list of recorded sounds (${e.message})`); }
  }

  /** Resolves to an AudioBuffer, or null if there is no usable file. Never rejects. */
  get(name) {
    let it = this.items.get(name);
    if (it) { this.items.delete(name); this.items.set(name, it); return it.promise; }    // now the most recently used
    it = { done: false, buffer: null };
    it.promise = this._load(name).catch((e) => {
      console.info(`[stormwake] audio "${name}" not loaded (${e.message}), will retry`);
      if (this.items.get(name) === it) this.items.delete(name);
      return null;
    }).then((b) => { it.done = true; if (it.buffer) return it.buffer; it.buffer = b; if (b) this._came(name); return b; });      // a dropped file may have got there first
    this.items.set(name, it);
    return it.promise;
  }
  /** The buffer if it can play this instant. */
  peek(name) { return this.items.get(name)?.buffer || null; }
  settled(name) { return !!this.items.get(name)?.done; }

  /** Start loading every take of these slots. */
  async want(slots) { await this.index; for (const s of slots) for (const n of takesOf(s)) if (this.clips?.[n]) this.get(n); }
  /** One of the takes that can play this instant, as { buffer, gain }, or null: use the stand-in. */
  take(slot) {
    const list = this.clips ? takesOf(slot).filter((n) => this.clips[n] && this.peek(n)) : [];
    if (!list.length) return null;
    const name = list[Math.floor(Math.random() * list.length)];
    return { name, buffer: this.peek(name), gain: gainOf(name) * (this.clips[name].gain ?? 1) };
  }
  /** Try a file without shipping it: it has its slot until the page is reloaded. */
  async fill(name, bytes) {
    const ctx = await this.ready, buffer = this._finish(name, await ctx.decodeAudioData(bytes), ctx);
    this.items.set(name, { done: true, buffer, promise: Promise.resolve(buffer) }); (this.clips ||= {})[name] = { file: '' }; this._came(name);
  }

  _came(name) { if (kindOf(name) === 'loop') this.loops++; this._trim(); }
  _trim() {
    for (const [kind, keep] of Object.entries(KEEP)) for (const [n, it] of [...this.items].filter(([n, it]) => it.buffer && kindOf(n) === kind).slice(0, -keep)) if (this.clips?.[n]?.file !== '') this.items.delete(n);
  }
  _finish(name, buffer, ctx) {
    const join = joinOf(name); if (!join) return buffer;
    const list = seamless(trimmed(Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i))), buffer.sampleRate, join), b = ctx.createBuffer(list.length, list[0].length, buffer.sampleRate);
    list.forEach((d, i) => b.copyToChannel(d, i)); return b;
  }

  /** The recording, or for race music without one its written score (score.js). */
  async _load(name) { return (await this._file(name)) || (scoreOf(name) ? compose(name, await this.ready) : null); }

  // The repository push is text-only, so files ship as base64.
  async _file(name) {
    await this.index;
    const clip = this.clips?.[name]; if (isEffect(name) && !this.recorded) return null;
    if (this.clips ? !clip : isEffect(name) || slotOf(name) !== name) return null;
    const file = clip ? clip.file : `${name}.mp3.b64.txt`, res = await fetch(DIR + file + (clip?.v ? `?v=${clip.v}` : ''));      // throws only when the network is down
    if (!res.ok) { if (res.status >= 500) throw new Error(`HTTP ${res.status}`); return null; }
    try {
      const bytes = await fromBase64(res), ctx = await this.ready;
      return this._finish(name, await ctx.decodeAudioData(bytes), ctx);
    } catch (e) { console.warn(`[stormwake] ${DIR}${file} is not playable audio (${e.message || e.name})`); return null; }
  }
}

async function fromBase64(res) {
  const text = (await res.text()).replace(/\s+/g, '');
  if (!/^[A-Za-z0-9+/]+=*$/.test(text)) throw new Error('not base64');   // for example an HTML "not found" page sent as 200
  // The browser decodes a data: URL natively, which spares the game a hitch when megabytes arrive mid-race.
  return (await fetch(`data:audio/mpeg;base64,${text}`)).arrayBuffer();
}
