// Boat paint bought with storm eyes. Paint is per boat and shared by all players on this browser. It never changes how a boat drives.
// Nothing is ever taken from the collection (finds.js): what was spent is the price of the paint that is owned, added up,
// so the balance can't drift from what the player has.
import { readStore, writeStore } from './customTracks.js';
import { eyeCount } from './finds.js';

const KEY = 'stormwake.unlocks';
const HEX = /^#[0-9a-f]{6}$/i;
const plain = (o) => (o && typeof o === 'object' && !Array.isArray(o) ? o : {});
const own = (o, k) => (Object.hasOwn(o, k) ? o[k] : undefined);

/** A boat's paint for sale, in the order the content lists it. Entries that can't be sold are left out. */
export function skinsOf(def) {
  const seen = new Set();
  return (Array.isArray(def.skins) ? def.skins : []).filter((s) => {
    const ok = typeof s?.id === 'string' && s.id && !seen.has(s.id) && Number.isInteger(s.cost) && s.cost > 0;
    if (ok) seen.add(s.id);
    return ok;
  });
}

/** The boat wearing `skin`, as a new def. Null is stock: the def itself. */
export function painted(def, skin) {
  if (!skin) return def;
  const hex = (k) => (HEX.test(skin.colors?.[k]) ? skin.colors[k] : def.colors[k]);
  return { ...def, colors: { ...def.colors, hull: hex('hull'), accent: hex('accent') }, pattern: skin.pattern, skin: skin.id };
}

export class Unlocks {
  /** `tracks`, `sprints`: the shipped ones. Only their eyes count, so nobody can mint eyes in the track editor. */
  constructor({ boats, tracks, sprints = [] }, finds) {
    this.boats = boats; this.tracks = [...tracks, ...sprints]; this.finds = finds;
    // Ids this version doesn't know stay in the store but cost nothing and are never worn.
    const raw = plain(readStore(KEY)), owned = plain(raw.owned), worn = plain(raw.equipped);
    this.owned = {}; this.worn = {}; this.saved = true;
    for (const [id, list] of Object.entries(owned)) if (Array.isArray(list)) this.owned[id] = [...new Set(list.filter((s) => typeof s === 'string'))];
    for (const [id, skin] of Object.entries(worn)) if (typeof skin === 'string') this.worn[id] = skin;
  }

  /** False when the content has no paint at all: then the game shows no shop. */
  get any() { return this.boats.some((b) => skinsOf(b).length); }
  get total() { return this.tracks.reduce((n, t) => n + eyeCount(t), 0); }
  get collected() { return this.tracks.reduce((n, t) => n + this.finds.of(t).length, 0); }
  get spent() { return this.boats.reduce((n, b) => n + skinsOf(b).reduce((m, s) => m + (this.has(b, s) ? s.cost : 0), 0), 0); }
  /** Never below zero, even if the collection was cleared after the paint was bought. */
  get balance() { return Math.max(0, this.collected - this.spent); }

  /** Stock (null) is everybody's. */
  has(def, skin) { return !skin || !!own(this.owned, def.id)?.includes(skin.id); }
  /** The paint this boat wears, or null for stock. */
  wearing(def) { return skinsOf(def).find((s) => s.id === own(this.worn, def.id) && this.has(def, s)) || null; }
  /** The boat as its owner painted it. */
  look(def) { return painted(def, this.wearing(def)); }

  /** Pays for a paint. False if it is owned already or costs more than there is. */
  buy(def, skin) {
    if (this.has(def, skin) || skin.cost > this.balance) return false;
    this.owned[def.id] = [...(own(this.owned, def.id) || []), skin.id];
    this._write(); return true;
  }
  equip(def, skin) {
    if (!this.has(def, skin)) return false;
    if (skin) this.worn[def.id] = skin.id; else delete this.worn[def.id];
    this._write(); return true;
  }
  _write() { this.saved = writeStore(KEY, { owned: this.owned, equipped: this.worn }); }
}
