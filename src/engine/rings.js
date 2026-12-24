// Ring Master: rings along the course, taken one after another for points. Where they stand, who has taken what, and the score.
// Layout and scoring come from the content (docs/CONTENT.md, "Ring Master"); how wide a ring is and what counts as through it is
// decided here. Every boat has its own next ring, so nobody can take one away from anybody else. No Three.js in here.
import { waveHeight } from './waves.js';
import { num } from './util.js';

/** Radius of the opening. A ring on the water is a hoop half under it. One at the usual 4 m can't be reached by a hull that stays on
 *  the water (its keel passes 3.7 m or more under the middle), and a clean ramp jump goes through its upper half. */
export const OPENING = { surface: 5.2, raised: 3.5 };
const BEAM = 1.2;                     // half a hull's width: part of it through the opening is through
const CENTRE = 0.5;                   // through the middle: within this share of the radius
const RAMP_REACH = 40;                // a ring this many metres past a ramp's lip, in its lane, belongs to that ramp

/** By where it stands: on the water, in the air, on a hidden path. For the map; ringView.js has the same three in 3D. */
export const RING_COLOR = { surface: '#ffd23c', raised: '#ff7ae0', hidden: '#4dffa0' };

/** Is this ruleset scored by rings? */
export const ringMode = (rules) => rules?.mode === 'ring-master';
export const hasRings = (def) => Array.isArray(def?.rings) && def.rings.length > 0;

/** The rings of one lap in world space, in driving order. */
export function placeRings(track) {
  return (Array.isArray(track.def.rings) ? track.def.rings : []).flatMap((o) => {
    if (!Number.isFinite(o?.t)) return [];
    const path = o.shortcut === undefined ? null : track.shortcuts.find((c) => c.id === o.shortcut);
    if (path === undefined) return [];                      // its hidden path could not be built, so nobody could take it
    const s = o.t * track.length, off = num(o.offset, 0), height = Math.max(0, num(o.height, 0)), raised = height > 0;
    const lane = (q) => (path ? path.side * path.centre(q) + off * path.hw : off * track.half), lat = lane(s), w = track.at(s, lat);
    // Square to the way through: on a hidden path that is not the course's own direction.
    const a = track.at(s - 2, lane(s - 2)), b = track.at(s + 2, lane(s + 2)), yaw = path ? Math.atan2(b.x - a.x, b.z - a.z) : w.yaw;
    const ramp = raised && !path ? track.ramps.find((q) => s > q.s && s - q.s < q.l / 2 + RAMP_REACH && Math.abs(q.lat - lat) < q.w / 2) : null;
    const r = raised ? OPENING.raised : OPENING.surface;
    return [{ s, lat, x: w.x, z: w.z, yaw, height, raised, kind: path ? 'hidden' : raised ? 'raised' : 'surface', path, ramp: ramp || null, r: path ? Math.min(r, path.hw - 1.2) : r }];
  }).sort((a, b) => a.s - b.s);
}

/** The rings and the score of one race. */
export class Rings {
  constructor(track, laps, entries, scoring) {
    this.track = track; this.laps = laps; this.scoring = scoring; this.list = placeRings(track);
    this.routes = new Set(this.list.map((o) => o.path).filter(Boolean));       // hidden paths with a ring on them
    for (const e of entries) e.ring = { points: 0, streak: 0, best: 0, hit: 0, centred: 0, next: 0, last: null, goal: { key: -1, ring: null, after: null, routes: this.routes } };
  }

  /** How many there are in the whole race. */
  get total() { return this.list.length * this.laps; }
  /** Metres from the start line to ring `i`, counting on through the laps. */
  _at(i) { const n = this.list.length; return Math.floor(i / n) * this.track.length + this.list[i % n].s; }

  /** A boat's next ring, or the one `skip` further on. Null after its last. */
  next(e, skip = 0) { const i = e.ring.next + skip; return e.finishTime === null && i < this.total ? this.list[i % this.list.length] : null; }
  /** What is left of a boat's lap, its next ring first. */
  ahead(e) { const n = this.list.length, i = e.ring.next; return e.finishTime === null && i < this.total ? this.list.slice(i % n) : []; }
  /** What an AI boat steers for, and the one after. `key` changes with every ring. */
  goal(e) {
    const g = e.ring.goal; g.ring = this.next(e); g.after = this.next(e, 1); g.key = e.ring.next;
    return g.ring && g;
  }

  /** Height of a ring's centre: it rides the swell like the pickups do. */
  static height(o, time) { return waveHeight(o.x, o.z, time) + o.height; }

  /** After everyone's progress is up to date. A ring on the line still counts in the step that finishes the race. */
  step(time, entries) {
    const n = this.list.length, L = this.track.length;
    for (const e of entries) {
      const g = e.ring;
      while (g.next < this.total && e.progress >= this._at(g.next)) {
        if (g.next && g.next % n === 0) g.streak = 0;                            // a streak lasts one lap
        this._cross(e, this.list[g.next++ % n], time);
      }
      if (g.next && g.next % n === 0 && e.progress >= (g.next / n) * L) g.streak = 0;
    }
  }

  _cross(e, o, time) {
    const b = e.boat, g = e.ring, P = this.scoring;
    const across = Math.abs(b.loc.lat - o.lat), up = b.y - Rings.height(o, time);      // b.y is the keel
    if (Math.hypot(Math.max(0, across - BEAM), up) > o.r || (o.path && b.path !== o.path)) {
      b.events.push({ type: 'ringMiss', lost: g.streak, raised: o.raised, hidden: !!o.path });
      g.streak = 0; g.last = { ring: o, at: time, hit: false };
      return;
    }
    const centred = Math.hypot(across, up) <= o.r * CENTRE;
    const gained = P.pointsPerRing + (centred ? P.centerBonus : 0) + (g.streak ? P.streakBonus : 0) + (o.raised ? P.raisedRingBonus : 0);
    g.points += gained; g.hit++; g.streak++; g.best = Math.max(g.best, g.streak); if (centred) g.centred++;
    g.last = { ring: o, at: time, hit: true };
    b.events.push({ type: 'ring', gained, streak: g.streak, centred, raised: o.raised, hidden: !!o.path, power: Math.min(1, g.streak / 12) });
  }

  /** Points first. Then the shorter time over the whole race, with whoever is still racing behind, then the running order. */
  static compare(a, b) {
    return b.ring.points - a.ring.points || (a.finishTime ?? 1e9) - (b.finishTime ?? 1e9) || a.position - b.position;
  }
}
