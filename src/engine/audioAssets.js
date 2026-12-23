// Audio files: fetched when first wanted, decoded once. Names and formats are in ENGINE-NOTES.md, "Audio assets".
const DIR = 'assets/audio/';
const KEEP = 4;      // decoded music is about 20 MB a minute: menu, race, its final lap and the results sting are enough

/** `ready` resolves to the AudioContext, which only exists after the first key or click. Downloads don't wait for it. */
export class AudioAssets {
  constructor(ready) { this.ready = ready; this.items = new Map(); }

  /** Resolves to an AudioBuffer, or null if there is no usable file. Never rejects. */
  get(name) {
    let it = this.items.get(name);
    if (it) { this.items.delete(name); this.items.set(name, it); return it.promise; }    // now the most recently used
    it = { done: false, buffer: null };
    it.promise = this._load(name).catch((e) => {
      console.info(`[stormwake] audio "${name}" not loaded (${e.message}), will retry`);
      this.items.delete(name); return null;
    }).then((b) => { it.buffer = b; it.done = true; this._trim(); return b; });
    this.items.set(name, it);
    return it.promise;
  }
  /** The buffer if it can play this instant. */
  peek(name) { return this.items.get(name)?.buffer || null; }
  settled(name) { return !!this.items.get(name)?.done; }

  _trim() {
    const music = [...this.items].filter(([n, it]) => it.buffer && !n.startsWith('voice-'));
    for (const [n] of music.slice(0, -KEEP)) this.items.delete(n);
  }

  // The repository push is text-only, so files ship as base64. A plain .mp3 works too, for trying things locally.
  async _load(name) {
    for (const [file, read] of [[`${name}.mp3.b64.txt`, fromBase64], [`${name}.mp3`, (r) => r.arrayBuffer()]]) {
      const res = await fetch(DIR + file);           // throws only when the network is down
      if (!res.ok) { if (res.status >= 500) throw new Error(`HTTP ${res.status}`); continue; }
      try {
        const bytes = await read(res), ctx = await this.ready;
        return await ctx.decodeAudioData(bytes);
      } catch (e) { console.warn(`[stormwake] ${DIR}${file} is not playable audio (${e.message || e.name})`); }
    }
    return null;
  }
}

async function fromBase64(res) {
  const text = (await res.text()).replace(/\s+/g, '');
  if (!/^[A-Za-z0-9+/]+=*$/.test(text)) throw new Error('not base64');   // for example an HTML "not found" page sent as 200
  // The browser decodes a data: URL natively, which spares the game a hitch when megabytes arrive mid-race.
  return (await fetch(`data:audio/mpeg;base64,${text}`)).arrayBuffer();
}
