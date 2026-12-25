// Rivals: one named boss per home track. Beat it in a race there and its boat is yours, on this browser, for every player.
// The roster comes from the content (see `rivalsFrom`); who may be challenged when, what counts as a win and what is kept is decided here.
// No Three.js in here.
import { readStore, writeStore } from './customTracks.js';
import { clamp, num } from './util.js';

const KEY = 'stormwake.rivals', VERSION = 1;
const text = (v, d = '') => (typeof v === 'string' && v.trim() ? v.trim() : d);
const plain = (o) => (o && typeof o === 'object' && !Array.isArray(o) ? o : {});

/** How a rival drives, on top of the chosen difficulty: what the content may set, its range, and what it is when left out.
 *
 *  pace     share of its boat's top speed, times the best the difficulty allows. Never above 1 in total
 *  corner   added to the share of the boat's grip it dares to use in bends
 *  line     how closely it keeps to the racing line, 0 to 1. Null: as the difficulty has it
 *  boost    chance that it is in the mood to boost. Null: likewise
 *  start    chance of a rocket start. Null: likewise
 *  dare     chance per lap that it takes the hidden path
 *  block    how much it moves over to cover a human close behind
 *  storm    share of the caution other boats show in bad weather that it does without
 *  nerve    1 keeps its cool with a human on its tail. Lower, it runs wide the longer it is hounded: the way past
 *  finale   share of its boat's top speed it adds on the last lap */
const TRAITS = { pace: [0.85, 1.05, 1], corner: [-0.1, 0.1, 0], line: [0, 1, null], boost: [0, 1, null], start: [0, 1, null], dare: [0, 1, null], block: [0, 1, 0], storm: [0, 1, 0], nerve: [0, 1, 0.8], finale: [0, 0.05, 0] };
export function traitsOf(driver) {
  const d = plain(driver);
  return Object.fromEntries(Object.entries(TRAITS).map(([k, [lo, hi, none]]) => [k, Number.isFinite(d[k]) ? clamp(d[k], lo, hi) : none]));
}

/** The difficulty as this rival drives it. It always knows its pickups and its water, even on Easy. */
export function levelFor(level, t) {
  const or = (v, d) => v ?? d;
  return { ...level, smart: true, hold: level.hold + t.corner, line: or(t.line, Math.max(level.line, 0.3)), wander: level.wander * 0.6,
    boost: or(t.boost, level.boost), start: or(t.start, level.start), dare: or(t.dare, level.dare) };
}
/** Its own share of the boat's top speed. The fleet's fastest at this difficulty, give or take. */
export const paceFor = (level, t) => Math.min(1, (level.pace[0] + level.pace[1]) * t.pace);

/** The one place that knows what the content calls things. `list`: RIVALS, [{ id, name, title, bio, trackId, lines: { intro, win, lose },
 *  look: { paint, trim, emblem }, driver, boat }], with `boat` a def as in BOATS. Whatever can't be raced is left out, with a warning. */
export function rivalsFrom(list, { boats, tracks, validateBoat }) {
  const ids = new Set(), taken = new Set(boats.map((b) => b.id)), homes = new Set(), out = [];
  for (const r of Array.isArray(list) ? list : []) {
    const { id, boat, trackId } = plain(r), errors = [];
    if (!text(id) || ids.has(id)) errors.push('id: missing or repeated');
    if (!text(r?.name)) errors.push('name: missing');
    if (!tracks.some((t) => t.id === trackId) || homes.has(trackId)) errors.push('trackId: no such track, or it has a rival already');
    if (!text(boat?.id) || taken.has(boat.id)) errors.push('boat.id: missing or in use');
    else { const v = validateBoat?.(boat) ?? { ok: !!boat.colors }; if (!v.ok) errors.push(...(v.errors || ['boat: invalid'])); }
    if (errors.length) { console.warn(`[stormwake] rival "${id}" left out:`, errors); continue; }
    ids.add(id); taken.add(boat.id); homes.add(trackId);
    const look = plain(r.look), lines = plain(r.lines);
    out.push({ id, name: text(r.name), title: text(r.title), bio: text(r.bio), trackId, lines: { intro: text(lines.intro), win: text(lines.win), lose: text(lines.lose) }, emblem: text(look.emblem), driver: traitsOf(r.driver),
      // `boss` marks the def for the model, the livery and the menus. It changes nothing about how the boat drives.
      boat: { ...boat, boss: { rival: id, paint: text(look.paint) || null, trim: Array.isArray(look.trim) ? look.trim.filter((n) => typeof n === 'string') : null } } });
  }
  return out;
}

/** Only plain races count: not time trials, not Ring Master (points decide there), and not without AI boats. */
export const countsFor = (rules) => !rules?.mode && Math.round(num(rules?.aiCount, 0)) > 0;

/** Who has been beaten. Kept in the browser, shared by everybody who plays on it. */
export class Rivals {
  constructor({ rivals = [], boats }) {
    this.list = rivals; this.stock = boats; this.boats = [...boats, ...rivals.map((r) => r.boat)]; this.saved = true;
    // { version, beaten: { rival id: { trackId, difficulty, timeSec } } }. Rivals this version doesn't know stay in the store.
    const raw = plain(readStore(KEY)); this.beaten = {};
    for (const [id, v] of Object.entries(plain(raw.beaten))) if (v && typeof v === 'object' && !Array.isArray(v)) this.beaten[id] = v;
  }
  get any() { return this.list.length > 0; }
  get won() { return this.list.filter((r) => this.has(r)).length; }
  has(rival) { return Object.hasOwn(this.beaten, rival.id); }
  /** The rival waiting on this track under these rules, or null. By the shipped def itself, so an edited copy has none. */
  at(def, rules, tracks) { return (countsFor(rules) && tracks.includes(def) && this.home(def)) || null; }
  home(def) { return this.list.find((r) => r.trackId === def?.id) || null; }
  /** Whose boat this is. Null for the ones everybody has. */
  owner(boat) { return (boat?.boss && this.list.find((r) => r.boat.id === boat.id)) || null; }
  /** May a player drive it? */
  open(boat) { const r = this.owner(boat); return !r || this.has(r); }
  /** What a player can choose from. Time trials keep to the stock boats, so records and ghosts stay comparable. */
  choice(trial) { return trial ? this.stock : this.boats; }

  /** True the first time. A better time later is kept too. */
  beat(rival, { trackId, difficulty, timeSec }) {
    const was = this.has(rival) ? this.beaten[rival.id] : null;
    if (was && !(timeSec < num(was.timeSec, Infinity))) return false;
    this.beaten[rival.id] = { trackId, difficulty, timeSec };
    this.saved = writeStore(KEY, { version: VERSION, beaten: this.beaten });
    return !was;
  }
}
