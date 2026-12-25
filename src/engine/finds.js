// The storm eyes a player has collected, per track, kept in the browser. Written to both the store and memory, so it holds for the
// session if storage is blocked.
import { readStore, writeStore } from './customTracks.js';

const KEY = 'stormwake.eyes';
export const eyeCount = (def) => (Array.isArray(def.collectables) ? def.collectables.length : 0);

export class Finds {
  constructor() {
    const raw = readStore(KEY); this.all = {};
    if (raw && typeof raw === 'object') for (const [id, list] of Object.entries(raw)) if (Array.isArray(list)) this.all[id] = [...new Set(list.filter(Number.isInteger))];
  }
  /** Indexes into the track's `collectables`. */
  of(def) { const n = eyeCount(def); return (this.all[def.id] || []).filter((i) => i >= 0 && i < n); }
  add(def, index) {
    const list = (this.all[def.id] ||= []);
    if (list.includes(index)) return;
    list.push(index); writeStore(KEY, this.all);
  }
}
