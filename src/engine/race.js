import { Boat, normalizeBoost } from './boat.js';
import { Driver } from './ai.js';
import { Pickups } from './pickups.js';
import { levelOf } from './difficulty.js';
import { Drama } from './drama.js';
import { Rings, hasRings, ringMode } from './rings.js';
import { Trial, trialMode } from './trial.js';
import { Chaos, DEFAULT_CHAOS } from './chaos.js';
import { Weather } from './weather.js';
import { WaterToys } from './waterToys.js';
import { levelFor, paceFor } from './rivals.js';
import { Sprint } from './sprint.js';
import { Crashes } from './crash.js';
import { clamp, damp, num, rng, smooth, wrapAngle } from './util.js';

const IDLE = { throttle: 0, brake: 0, steer: 0, boost: false, jump: false, reset: false };
const AI_NAMES = ['Riptide', 'Marlin', 'Vex', 'Coral', 'Bishop', 'Tempest', 'Juno', 'Kestrel', 'Otto', 'Nix'];
export const COUNTDOWN = 3.6;

// Fairness. AI boats share the pickups with the humans, so they are made to leave some.
const CHASE = 170;             // metres: what an AI boat takes with a human this close behind is back in time for them, at every difficulty
const AI_RESPAWN = 0.6;        // what an AI boat takes is back sooner, as a share of the ruleset's respawn time
const AHEAD = 160;             // metres in front of the best human at which an AI boat is as careful with boost as it gets

// Slipstream: the band of whitewater behind a boat, in metres from it.
const WAKE = { from: 5, full: 9, fade: 28, to: 46, core: 2.2, edge: 4.4 }, WAKE_SPEED = 18;
const DRAFT_IN = 1.7, DRAFT_OUT = 0.8;       // how fast it builds and lingers, per second. Lingering is the slingshot
const AI_DRAFT = 0.5;
const TRAIL = 26, CELL = 2;                  // where a boat has been lately: a lateral position every 2 m
const HULL_R = 1.55, HULL_OFF = 1.7;

/** Pure race simulation: boats, collisions, boost pickups, laps, order. */
export class Race {
  /** humans: array of boat defs (one per player); pool: boat defs for AI; found: collectables already in the player's collection, by index;
   *  chaos: timetable of passing traffic, [] for none; difficulty: how well the AI drives, an id from difficulty.js;
   *  weather: (track def, seconds since GO, rules.mode) => sample, from the content. Left out, it stays calm;
   *  toys: (track def, rules.mode) => { whirlpools, waveMachines }, from the content. Left out, there are none;
   *  rival: a named boss (rivals.js) that takes the front AI place on the grid, or null;
   *  crashes: do hard hits blow boats up? Never in a time trial: a ghost from before must stay a fair one. */
  constructor({ track, rules, humans, pool, seed = 1, laps, countdown = COUNTDOWN, found = [], chaos = track.def.chaos ?? DEFAULT_CHAOS, difficulty, weather = null, toys = null, rival = null, crashes = true }) {
    this.track = track;
    this.rules = rules;
    /** Time trial: the recording, and what there is to beat. Else null. */
    this.trial = trialMode(rules) ? new Trial(track.def.id) : null;
    if (this.trial) { humans = humans.slice(0, 1); chaos = []; }     // alone on the water, so every attempt meets the same course
    this.level = levelOf(difficulty);
    this.laps = track.open ? 1 : Math.max(1, Math.round(num(laps, num(rules.laps, num(track.def.lapsDefault, 3)))));       // nobody laps a sprint, whatever the rules say
    this.time = 0;               // drives the water
    this.clock = -countdown;     // race clock, negative during the countdown
    this.random = rng(seed);
    this.weather = new Weather(weather && ((sec) => weather(track.def, sec, rules.mode)), seed);     // before the boats, which are put on its water
    /** Whirlpools and wave machines. Never in a time trial, whatever the content says: old ghosts and times must stay comparable. */
    this.toys = new WaterToys(track, !this.trial && toys ? toys(track.def, rules.mode) : null);
    this.collisions = rules.collisions !== false;
    this.rubber = clamp(num(rules.rubberBand, 0.4), 0, 1);
    const boost = normalizeBoost(rules.boost);
    this.pickups = new Pickups(track, boost);
    this.drama = new Drama(track, found);
    this.chaos = new Chaos(track, chaos, seed); this.chaos.laps = this.laps; this.chaos.blocks.push(...this.toys.blocks);
    const aiCount = clamp(Math.round(num(rules.aiCount, 5)), 0, 12 - humans.length);
    this.entries = [];
    const first = Math.floor(this.random() * pool.length);
    for (let i = 0; i < aiCount; i++) {
      if (rival && !i && !this.trial) { this._add(new Boat(rival.boat, boost, rival.name), -1, rival); continue; }
      const def = pool[(first + i) % pool.length];
      this._add(new Boat(def, boost, AI_NAMES[i % AI_NAMES.length]), -1);
    }
    humans.forEach((def, p) => this._add(new Boat(def, boost, `Player ${p + 1}`), p));
    this.entries.forEach((e, i) => {
      const back = 14 + i * 7;
      const lane = [-0.45, 0.45, -0.15, 0.15][i % 4] * track.half;
      e.boat.place(track, track.open ? -back : track.length - back, lane, 0);
      e.progress = -back; e.lastS = e.boat.loc.s;
    });
    /** On a course from A to B: every boat's checkpoints (sprint.js). Null on a circuit. */
    this.sprint = track.open ? new Sprint(track, this.entries) : null;
    /** The boss, as an entry, and who beat it: { player, ahead: seconds or null while it is still out there }. */
    this.rival = this.entries.find((e) => e.rival) || null; this.beaten = null;
    this.humans = this.entries.filter((e) => e.player >= 0).sort((a, b) => a.player - b.player);
    this.order = [...this.entries].reverse();
    this.boats = this.entries.map((e) => e.boat);
    this.finished = 0;
    /** Ring Master on a course that has rings, else null and the first over the line wins. `standings` is who is winning, `place` each one's rank in it. */
    const rings = ringMode(rules) && hasRings(track.def) ? new Rings(track, this.laps, this.entries, rules.scoring) : null;
    this.rings = rings?.list.length ? rings : null;
    this.standings = this.rings ? [...this.order] : this.order;
    /** Boats blown up and put back (crash.js). */
    this.crashes = new Crashes(this, crashes && !this.trial);
    this._rank();
  }

  _add(boat, player, rival = null) {
    const level = rival ? levelFor(this.level, rival.driver) : this.level, { pace } = level, drawn = pace[0] + pace[1] * this.random(), skill = rival ? paceFor(level, rival.driver) : drawn;
    this.entries.push({
      boat, player, id: this.entries.length, driver: new Driver(this.random, skill, level, rival?.driver), skill, level, rival,
      progress: 0, lastS: 0, nextCp: 1, lap: 1, position: 1, wrongWay: 0,
      finishTime: null, lapStart: 0, bestLap: Infinity, launch: 0, resetCool: 0,
      mood: { chased: false, ahead: 0, gap: Infinity, closing: 1, by: null }, wake: { lat: new Float32Array(TRAIL), at: new Int32Array(TRAIL).fill(-1e6) }, draftOf: null, drafting: false,
    });
  }

  /** inputs: array of player inputs, indexed by player number. */
  step(dt, inputs) {
    this.time += dt;
    this.clock += dt;
    const live = this.clock >= 0;
    const { track, boats } = this;
    let lead = -Infinity;
    for (const h of this.humans) lead = Math.max(lead, h.progress);
    this._draft(dt);
    this.weather.step(dt, this.clock);
    const { wind, rough } = this.weather, toys = this.toys.active ? this.toys : null;
    this.toys.step(dt, this.clock, rough);

    const afloat = this.entries.some((e) => e.wreck) ? this.entries.filter((e) => !e.wreck).map((e) => e.boat) : boats;
    for (const e of this.entries) {
      const b = e.boat;
      if (this.crashes.step(e, dt)) { e.launch = -1; continue; }
      let inp;
      if (e.player >= 0 && e.finishTime === null) {
        inp = inputs[e.player] || IDLE;
        this._launch(e, inp, dt, live);
      } else {
        if (e.player < 0) { this._mood(e); if (live && e.launch >= 0) { if (this.random() < e.level.start) this._rocket(b); e.launch = -1; } }
        inp = this.sprint && e.finishTime !== null ? e.driver.park(dt, b, track, e.finishRank, this.entries.length) : e.driver.update(dt, b, track, afloat, this.pickups, e.player < 0 ? e.mood : undefined, e.player < 0 && live ? this.rings?.goal(e) : null, rough, toys, this.clock);
        if (e.player >= 0) { b.pace = 0.8; }
        else {
          // Rubber band: chase when behind the best human, ease off when ahead. The front two chase with less help.
          const gap = this.humans.length ? clamp((lead - e.progress) / 220, -1, 1) : 0;
          b.pace = Math.min(1, e.skill + (e.rival && (this.sprint ? this.sprint.closing(e) : e.lap === this.laps) ? e.rival.driver.finale : 0)) * (1 + this.rubber * (gap < 0 ? 0.24 * this.level.ease : (e.position < 3 ? 0.11 : 0.2) * this.level.chaseUp) * gap);
        }
      }
      if (!live) inp = IDLE;
      e.resetCool -= dt;
      if (inp.reset && e.resetCool <= 0) this._respawn(e);
      b.step(dt, this.time, inp, track, wind, live ? toys : null);
    }
    this.drama.step(dt, this.time, this.entries, live);
    if (live) this.chaos.step(dt, this.clock, this.time, this.entries);
    this._solids();
    this._boats();
    this.crashes.check();
    // Nothing is up for grabs before GO, or for boats coasting round after the flag.
    if (live) this.pickups.step(this.time, this.entries.filter((e) => e.finishTime === null && !e.wreck).map((e) => e.boat), (b) => this._respawnTime(b));
    for (const e of this.entries) if (!e.wreck) this._progress(e, dt);
    if (this.trial && this.humans[0]?.finishTime === null) this.trial.recorder.step(this.clock, this.humans[0].boat);
    this.rings?.step(this.time, this.entries);
    this._rank();
  }

  /** What an AI boat should know about the humans: who is right behind, and how far it leads them all. */
  _mood(e) {
    const m = e.mood; let best = -Infinity;
    m.gap = Infinity;
    for (const h of this.humans) {
      if (h.finishTime !== null) continue;
      best = Math.max(best, h.progress);
      const gap = e.progress - h.progress;
      if (gap > 0 && gap < m.gap) { m.gap = gap; m.by = h.boat; m.closing = Math.max(20, h.boat.speed); }
    }
    m.chased = m.gap < this.level.chase;
    m.ahead = best === -Infinity ? 0 : clamp((e.progress - best) / AHEAD, 0, 1);
  }

  /** Whatever an AI boat takes in front of a human is back by the time the human gets there. */
  _respawnTime(boat) {
    const e = this.entries[this.boats.indexOf(boat)], usual = this.pickups.respawn;
    if (e.player >= 0) return usual;
    const early = usual * AI_RESPAWN;
    return e.mood.gap < CHASE ? Math.min(early, Math.max(0.3, (0.6 * e.mood.gap) / e.mood.closing)) : early;
  }

  /** Slipstream: sitting in the whitewater a rival has left, close behind, builds up extra speed. */
  _draft(dt) {
    const { entries, track } = this, L = track.loop, others = this.chaos.live.length ? [...entries, ...this.chaos.live] : entries;     // traffic tows too
    for (const e of entries) {
      const c = Math.floor(e.progress / CELL), i = ((c % TRAIL) + TRAIL) % TRAIL;
      e.wake.lat[i] = e.boat.loc.lat; e.wake.at[i] = e.boat.contact > 0.2 ? c : -1e6;
    }
    for (const e of entries) {
      const b = e.boat; let best = 0, of = null;
      if (this.clock > 0 && b.speed > WAKE_SPEED && b.contact > 0.02) for (const o of others) {
        if (o === e || o.boat.speed < WAKE_SPEED) continue;
        let d = o.boat.loc.s - b.loc.s; if (d < -L / 2) d += L; else if (d > L / 2) d -= L;     // lapped boats count too
        if (d < WAKE.from || d > WAKE.to || Math.abs(wrapAngle(o.boat.yaw - b.yaw)) > 1) continue;
        const c = Math.floor((o.progress - d) / CELL), i = ((c % TRAIL) + TRAIL) % TRAIL;
        if (o.wake.at[i] !== c) continue;
        const q = smooth(WAKE.from, WAKE.full, d) * (1 - smooth(WAKE.fade, WAKE.to, d)) * (1 - smooth(WAKE.core, WAKE.edge, Math.abs(o.wake.lat[i] - b.loc.lat)));
        if (q > best) { best = q; of = o; }
      }
      const want = best * (e.player >= 0 ? 1 : AI_DRAFT);
      b.draft = want > b.draft ? Math.min(want, b.draft + DRAFT_IN * dt * want) : damp(b.draft, want, b.speed > WAKE_SPEED ? DRAFT_OUT : 6, dt);
      if (b.draft < 0.005) b.draft = 0;
      e.draftOf = best > 0.15 ? of : null;
      if (!e.drafting && e.draftOf && b.draft > 0.4) { e.drafting = true; b.events.push({ type: 'draft' }); }
      else if (e.drafting && b.draft < 0.15) e.drafting = false;
    }
  }

  // Rocket start: hit the throttle within half a second of GO.
  _launch(e, inp, dt, live) {
    if (!live) { e.launch = inp.throttle > 0.5 ? e.launch + dt : 0; return; }
    if (e.launch >= 0) {
      if (e.launch > 0 && e.launch < 0.55) {
        this._rocket(e.boat);
      }
      e.launch = -1;
    }
  }

  /** A shove, not a refill: the meter is pickups only. */
  _rocket(b) {
    b.vx += Math.sin(b.yaw) * 16; b.vz += Math.cos(b.yaw) * 16;
    b.events.push({ type: 'launch' });
  }

  _respawn(e) {
    e.resetCool = 2;
    // On a sprint back to the last checkpoint, on a circuit just back onto the water.
    const b = e.boat, at = this.sprint ? this.sprint.home(e) : b.loc.s, fall = this.track.fallAt(at, 45, 12);
    // On or near a waterfall, go back far enough to take it at speed.
    b.place(this.track, fall ? fall.s0 - 60 : at, this.sprint ? this.sprint.lane(e) : clamp(b.loc.lat, -this.track.half * 0.4, this.track.half * 0.4), this.time);
    // Don't drop the boat inside a rock.
    for (const o of this.track.solids) {
      if (Math.hypot(o.x - b.x, o.z - b.z) < o.r + 4) { b.place(this.track, b.loc.s - o.r - 12, b.loc.lat, this.time); break; }
    }
    // Nor back into the whirlpool it asked to be taken out of: past it, on the far side of the course.
    const pool = this.toys.poolAt(b.x, b.z, 4); if (pool) b.place(this.track, b.loc.s, -(Math.sign(pool.lat) || 1) * this.track.half * 0.4, this.time);
    b.vx = Math.sin(b.yaw) * 12; b.vz = Math.cos(b.yaw) * 12;
    b.events.push({ type: 'respawn' });
  }

  _solids() {
    for (const e of this.entries) {
      if (e.wreck) continue;
      const b = e.boat;
      const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw);
      this.track.solids.forEach((o) => {
        const cx = o.x - b.x, cz = o.z - b.z, reach = o.r + 9;
        if (Math.abs(cx) > reach || Math.abs(cz) > reach) return;
        // Closest point on the hull's centre segment.
        const a = clamp(cx * fx + cz * fz, -HULL_OFF, HULL_OFF);
        const dx = b.x + fx * a - o.x, dz = b.z + fz * a - o.z;
        const d = Math.hypot(dx, dz) || 0.01, gap = d - o.r - HULL_R;
        const over = b.y > o.top;
        if (gap < 0 && !over) {
          const nx = dx / d, nz = dz / d, vn = b.vx * nx + b.vz * nz;
          if (o.kind === 'buoy') {
            if (vn < 0) {
              b.vx -= nx * vn * 0.35; b.vz -= nz * vn * 0.35;
              if (!(o.kick > 0.4)) b.hit(-vn * 0.5);
              o.kick = 1; o.kickDir = Math.atan2(-nx, -nz);
            }
          } else {
            b.x -= nx * gap; b.z -= nz * gap;
            if (vn < 0) {
              b.vx -= nx * vn * 1.45; b.vz -= nz * vn * 1.45;
              if (vn < -3) b.hit(-vn, true);
            }
          }
        }
      });
    }
  }

  _boats() {
    const n = this.entries.length;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const A = this.entries[i], B = this.entries[j], a = A.boat, b = B.boat;
      if (A.wreck || B.wreck || A.shield > 0 || B.shield > 0) continue;           // not there, or not quite yet
      if (Math.abs(a.x - b.x) > 13 || Math.abs(a.z - b.z) > 13) continue;
      let best = Infinity, nx = 0, nz = 0;
      for (const p of [-1, 1]) for (const q of [-1, 1]) {
        const dx = a.x + Math.sin(a.yaw) * p * HULL_OFF - b.x - Math.sin(b.yaw) * q * HULL_OFF;
        const dz = a.z + Math.cos(a.yaw) * p * HULL_OFF - b.z - Math.cos(b.yaw) * q * HULL_OFF;
        const d = Math.hypot(dx, dz) || 0.01;
        if (d < best) { best = d; nx = dx / d; nz = dz / d; }
      }
      const gap = best - HULL_R * 2, touching = gap < 0 && Math.abs(a.y - b.y) < 1.8;
      if (touching && this.collisions) {
        const m = a.mass + b.mass, wa = b.mass / m, wb = a.mass / m;
        a.x -= nx * gap * wa; a.z -= nz * gap * wa;
        b.x += nx * gap * wb; b.z += nz * gap * wb;
        const vn = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
        if (vn < 0) {
          // Whoever drove into the other pays for it. Head on, both do.
          const J = -vn * 1.4, mine = -(a.vx * nx + a.vz * nz) / -vn, yours = (b.vx * nx + b.vz * nz) / -vn;
          a.vx += nx * J * wa; a.vz += nz * J * wa;
          b.vx -= nx * J * wb; b.vz -= nz * J * wb;
          if (vn < -3) { a.hit(-vn, mine > 0.45 && b); b.hit(-vn, yours > 0.45 && a); }
        }
      }
    }
  }

  _progress(e, dt) {
    const b = e.boat, L = this.track.loop;
    let d = b.loc.s - e.lastS;
    if (d > L / 2) d -= L; else if (d < -L / 2) d += L;
    e.lastS = b.loc.s;
    e.progress += d;
    const along = Math.sin(b.yaw) * b.loc.tx + Math.cos(b.yaw) * b.loc.tz;
    e.wrongWay = along < -0.3 && this.clock > 0 && e.finishTime === null ? e.wrongWay + dt : 0;
    if (this.sprint) {
      if (this.sprint.step(e, dt, (i, at) => {
        if (i < this.sprint.count) { b.events.push({ type: 'checkpoint', cp: i + 1, of: this.sprint.count, last: i + 1 === this.sprint.count, split: this._split(i + 1) }); return; }
        e.bestLap = this._crossed(e, at, d, dt); this._home(e, e.bestLap);
      })) { this._respawn(e); e.wrongWay = 0; }
      return;
    }
    if (e.finishTime !== null) return;
    const N = this.track.checkpointCount;
    while (e.finishTime === null && e.progress >= e.nextCp * this.track.checkpointLength) {
      const cp = e.nextCp++;
      if (cp % N) {
        b.events.push({ type: 'checkpoint', cp, split: this._split(cp) });
        continue;
      }
      const now = this._crossed(e, cp * this.track.checkpointLength, d, dt);
      const lapTime = now - e.lapStart;
      e.lapStart = now;
      const best = lapTime < e.bestLap;
      e.bestLap = Math.min(e.bestLap, lapTime);
      if (cp / N >= this.laps) {
        this._home(e, now);
      } else {
        e.lap = cp / N + 1;
        b.events.push({ type: 'lap', lap: e.lap, last: e.lap === this.laps, time: lapTime, best });
      }
    }
  }

  /** The time at which a line `at` metres along was crossed in this step. Against the clock, steps are too coarse, so it is worked out. */
  _crossed(e, at, d, dt) { return this.trial ? this.clock - dt * clamp(((this.sprint ? e.boat.loc.s : e.progress) - at) / (d || 1), 0, 1) : this.clock; }
  _home(e, now) {
    const b = e.boat; e.finishTime = now;
    if (this.trial) this.trial.run = this.trial.recorder.finish(now, b, this.trial.course, b.def.id);
    e.finishRank = ++this.finished;
    b.events.push({ type: 'finish', rank: e.finishRank });
    this._duel(e);
  }

  /** Home before the rival is a win over it, whatever place that is. The first player to do it gets the credit. */
  _duel(e) {
    const r = this.rival; if (!r || this.rings) return;
    if (e === r) { if (this.beaten) this.beaten.ahead = r.finishTime - this.entries[this.beaten.id].finishTime; return; }
    if (e.player < 0 || r.finishTime !== null || this.beaten) return;
    this.beaten = { id: e.id, player: e.player, ahead: null };
    for (const h of this.humans) h.boat.events.push({ type: 'rivalBeaten', by: e.player });
  }

  // Gap to whoever reached this checkpoint first.
  _split(cp) {
    this.splits ||= new Map();
    if (!this.splits.has(cp)) { this.splits.set(cp, this.clock); return 0; }
    return this.clock - this.splits.get(cp);
  }

  _rank() {
    this.order.sort((a, b) => {
      if (a.finishTime !== null || b.finishTime !== null) {
        return (a.finishRank ?? Infinity) - (b.finishRank ?? Infinity) || 0;
      }
      return b.progress - a.progress;
    });
    this.order.forEach((e, i) => { e.position = i + 1; });
    if (this.rings) this.standings.sort(Rings.compare).forEach((e, i) => { e.place = i + 1; });
  }

  /** Nobody left on the water, so the standings are final. */
  get settled() { return this.finished === this.entries.length; }
  get humansDone() { return this.humans.length > 0 && this.humans.every((e) => e.finishTime !== null); }
}
