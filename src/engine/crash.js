// Wrecks: a boat that hits something hard enough blows up, is gone for a moment, and comes back on clear water a little way behind.
// The rules only, no Three.js. What it looks like is crashView.js.
import { readStore, writeStore } from './customTracks.js';
import { clamp } from './util.js';

/** Tuning. Speeds are metres a second straight into the obstacle, so a glancing blow at full speed is still only a bump. */
export const CRASH = {
  speed: 27,           // into rock, a wall, an arch or the side of a ramp: about 60 mph
  boats: 31,           // into another boat, measured between the two
  angle: 27,           // degrees off a scrape: shallower than this never counts
  ai: 1.22,            // AI boats take this much more, or a field of them would thin itself out
  gone: 1.9,           // seconds until the boat is back
  shield: 2.6,         // seconds after that in which nothing can wreck it and boats pass through it
  pace: 24,            // m/s it comes back with
  back: 14,            // metres behind the last clear spot
};
const EVERY = 0.4, KEEP = 14;                 // seconds between clear spots noted down, and how many are kept
const LANES = [0, -0.3, 0.3, -0.55, 0.55];    // where it may come back, in half widths, after the lane it was in
const KEY = 'stormwake.crashes';

/** The setting in the menus. On unless somebody turned it off. */
export const savedCrashes = () => readStore(KEY) !== 'off';
export const saveCrashes = (on) => writeStore(KEY, on ? 'on' : 'off');

/** Would this blow wreck a boat? `into`: speed straight into it, `speed`: how fast the boat was going in all, `limit`: from CRASH. */
export const isWreck = (into, speed, limit) => into >= limit && into >= speed * Math.sin((CRASH.angle * Math.PI) / 180);

/** Keeps the wrecks of one race. Every entry gets `wreck` (null, or { left, x, y, z }) and `shield` (seconds). */
export class Crashes {
  constructor(race, on = true) {
    this.race = race; this.on = on; this.total = 0;
    for (const e of race.entries) { e.wreck = null; e.shield = 0; e.wrecks = 0; e.clear = []; e.noted = 0; }
  }

  /** What the last step ran into, from the notes boats keep (`boat.blow`). After everything that can hit has had its say. */
  check() {
    const { race } = this;
    for (const e of race.entries) {
      const b = e.boat, { into, with: other, speed } = b.blow; b.blow.into = 0; b.blow.with = null;
      if (!into || !this.on || race.clock < 0 || e.finishTime !== null || e.wreck || e.shield > 0) continue;
      const limit = (other ? CRASH.boats : CRASH.speed) * (e.player < 0 ? CRASH.ai : 1);
      if (isWreck(into, other ? into : speed, limit)) this.wreck(e, into);
    }
  }

  wreck(e, into = CRASH.speed) {
    const b = e.boat; this.total++; e.wrecks++;
    e.wreck = { left: CRASH.gone, x: b.x, y: b.y, z: b.z };
    // The engine is gone and so is the way on her. The boost meter is not: losing the time is enough.
    b.events.push({ type: 'crash', power: clamp(into / 45, 0.6, 1), vx: b.vx, vz: b.vz });
    b.vx = b.vy = b.vz = b.speed = b.yawRate = b.pitchRate = b.rollRate = b.steer = b.draft = b.contact = b.airTime = 0; b.boosting = b.plunge = b.hop = false; b.gone = true; b.whirl = null; b.surfing = false; b.surf = 0;
    e.draftOf = null; e.drafting = false; e.wrongWay = 0; e.driver.path = null;
  }

  /** Is this boat out of the race for the moment? Counts down, and puts it back when it is time. */
  step(e, dt) {
    if (e.shield > 0) e.shield = Math.max(0, e.shield - dt);
    if (e.wreck) { if ((e.wreck.left -= dt) <= 0) this._back(e); else return true; }
    else this._note(e, dt);
    return false;
  }

  /** Remember clear water as it goes by. */
  _note(e, dt) {
    if ((e.noted -= dt) > 0) return; e.noted = EVERY;
    const { track } = this.race, b = e.boat, { s, lat } = b.loc, path = b.path || null;
    if (e.finishTime !== null || e.shield > 0 || b.offCourse || b.contact < 0.2 || b.speed < 9 || e.wrongWay > 0 || e.leg?.missed || b.whirl) return;
    if (track.fallAt(s, 60, 14) || (!path && Math.abs(lat) > track.half - 2)) return;
    e.clear.push({ s, lat, path }); if (e.clear.length > KEEP) e.clear.shift();
  }

  /** The last clear spot that is far enough back, and the lane there with the most room ahead. */
  _back(e) {
    const { race } = this, { track } = race, b = e.boat; e.wreck = null; b.gone = false; e.shield = CRASH.shield; e.resetCool = 2; e.noted = 1;
    const here = b.loc.s, spot = [...e.clear].reverse().find((o) => { const d = track.gap(here, o.s); return d >= CRASH.back && d < 400; });
    let s = spot ? spot.s : here - CRASH.back * 2, lat = spot ? spot.lat : 0;
    const fall = track.fallAt(s, 45, 12); if (fall) s = fall.s0 - 60;
    if (track.open) s = clamp(s, track.first + 30, track.length - 4);
    const path = spot?.path && !fall ? spot.path : null;
    if (path) lat = path.side * path.centre(s);
    else { const h = track.half, own = clamp(lat, -h * 0.6, h * 0.6); lat = [own, ...LANES.map((l) => l * h)].map((q, i) => ({ q, room: this._room(s, q) - i * 0.4 })).reduce((a, o) => (o.room > a.room + 0.01 ? o : a)).q; }
    b.place(track, s, lat, race.time);
    if (path) { const a = track.at(s + 5, path.side * path.centre(s + 5), {}); b.yaw = Math.atan2(a.x - b.x, a.z - b.z); }
    b.vx = Math.sin(b.yaw) * CRASH.pace; b.vz = Math.cos(b.yaw) * CRASH.pace; b.speed = CRASH.pace; b.contact = 1;
    b.events.push({ type: 'reborn' });
  }
  /** Metres of clear water beside whatever stands in the next stretch of this lane, capped where more makes no difference. */
  _room(s, lat) {
    const { track, toys } = this.race; let room = 9;
    const see = (o, r) => { const d = track.gap(o.s, s); if (d > -8 - r && d < 85) room = Math.min(room, Math.abs(o.lat - lat) - r + Math.max(0, d) * 0.05); };
    for (const o of track.solids) see(o, o.r + 1.6); for (const r of track.ramps) see(r, r.w / 2 + 1.6); for (const p of toys.pools) see(p, p.r + 2);
    return room;
  }
  /** 0 to 1: how solid a boat that has just come back looks. */
  static fade(e) { return e.shield > 0 ? clamp((CRASH.shield - e.shield) / 0.9, 0, 1) : 1; }
}
