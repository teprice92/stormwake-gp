import { Boat, normalizeBoost } from './boat.js';
import { Driver } from './ai.js';
import { clamp, num, rng } from './util.js';

const IDLE = { throttle: 0, brake: 0, steer: 0, boost: false, reset: false };
const AI_NAMES = ['Riptide', 'Marlin', 'Vex', 'Coral', 'Bishop', 'Tempest', 'Juno', 'Kestrel', 'Otto', 'Nix'];
export const COUNTDOWN = 3.6;
const HULL_R = 1.55, HULL_OFF = 1.7, NEAR = 3.4;

/** Pure race simulation: boats, collisions, near misses, laps, order. */
export class Race {
  /** humans: array of boat defs (one per player); pool: boat defs for AI. */
  constructor({ track, rules, humans, pool, seed = 1, laps, countdown = COUNTDOWN }) {
    this.track = track;
    this.rules = rules;
    this.laps = Math.max(1, Math.round(num(laps, num(rules.laps, num(track.def.lapsDefault, 3)))));
    this.time = 0;               // drives the water
    this.clock = -countdown;     // race clock, negative during the countdown
    this.random = rng(seed);
    this.collisions = rules.collisions !== false;
    this.rubber = clamp(num(rules.rubberBand, 0.4), 0, 1);
    const boost = normalizeBoost(rules.boost);
    const aiCount = clamp(Math.round(num(rules.aiCount, 5)), 0, 12 - humans.length);
    this.entries = [];
    const first = Math.floor(this.random() * pool.length);
    for (let i = 0; i < aiCount; i++) {
      const def = pool[(first + i) % pool.length];
      this._add(new Boat(def, boost, AI_NAMES[i % AI_NAMES.length]), -1);
    }
    humans.forEach((def, p) => this._add(new Boat(def, boost, `Player ${p + 1}`), p));
    this.entries.forEach((e, i) => {
      const back = 14 + i * 7;
      const lane = [-0.45, 0.45, -0.15, 0.15][i % 4] * track.half;
      e.boat.place(track, track.length - back, lane, 0);
      e.progress = -back; e.lastS = e.boat.loc.s;
    });
    this.humans = this.entries.filter((e) => e.player >= 0).sort((a, b) => a.player - b.player);
    this.order = [...this.entries].reverse();
    this.boats = this.entries.map((e) => e.boat);
    this.near = new Map();
    this.finished = 0;
    this._rank();
  }

  _add(boat, player) {
    const skill = 0.88 + 0.12 * this.random();
    this.entries.push({
      boat, player, id: this.entries.length, driver: new Driver(this.random, skill), skill,
      progress: 0, lastS: 0, nextCp: 1, lap: 1, position: 1, wrongWay: 0,
      finishTime: null, lapStart: 0, bestLap: Infinity, launch: 0, resetCool: 0,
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

    for (const e of this.entries) {
      const b = e.boat;
      let inp;
      if (e.player >= 0 && e.finishTime === null) {
        inp = inputs[e.player] || IDLE;
        this._launch(e, inp, dt, live);
      } else {
        inp = e.driver.update(dt, b, track, boats);
        if (e.player >= 0) { b.pace = 0.8; }
        else {
          // Rubber band: chase when behind the best human, ease off when ahead.
          const gap = this.humans.length ? clamp((lead - e.progress) / 220, -1, 1) : 0;
          b.pace = e.skill * (1 + this.rubber * (gap > 0 ? 0.22 : 0.16) * gap);
        }
      }
      if (!live) inp = IDLE;
      e.resetCool -= dt;
      if (inp.reset && e.resetCool <= 0) this._respawn(e);
      b.step(dt, this.time, inp, track);
    }
    this._solids();
    this._boats();
    for (const e of this.entries) this._progress(e, dt);
    this._rank();
  }

  // Rocket start: hit the throttle within half a second of GO.
  _launch(e, inp, dt, live) {
    if (!live) { e.launch = inp.throttle > 0.5 ? e.launch + dt : 0; return; }
    if (e.launch >= 0) {
      if (e.launch > 0 && e.launch < 0.55) {
        const b = e.boat;
        b.vx += Math.sin(b.yaw) * 16; b.vz += Math.cos(b.yaw) * 16;
        b.earn(0.15, 'launch');
      }
      e.launch = -1;
    }
  }

  _respawn(e) {
    e.resetCool = 2;
    const b = e.boat;
    b.place(this.track, b.loc.s, clamp(b.loc.lat, -this.track.half * 0.4, this.track.half * 0.4), this.time);
    // Don't drop the boat inside a rock.
    for (const o of this.track.solids) {
      if (Math.hypot(o.x - b.x, o.z - b.z) < o.r + 4) { b.place(this.track, b.loc.s - o.r - 12, b.loc.lat, this.time); break; }
    }
    b.vx = Math.sin(b.yaw) * 12; b.vz = Math.cos(b.yaw) * 12;
    b.events.push({ type: 'respawn' });
  }

  _solids() {
    for (const e of this.entries) {
      const b = e.boat;
      const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw);
      this.track.solids.forEach((o, oi) => {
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
              if (vn < -3) b.hit(-vn);
            }
          }
        }
        this._near(e, `s${oi}`, gap, gap < 0 && !over, Math.abs(b.speed));
      });
    }
  }

  _boats() {
    const n = this.entries.length;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const A = this.entries[i], B = this.entries[j], a = A.boat, b = B.boat;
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
          const J = -vn * 1.4;
          a.vx += nx * J * wa; a.vz += nz * J * wa;
          b.vx -= nx * J * wb; b.vz -= nz * J * wb;
          if (vn < -3) { a.hit(-vn); b.hit(-vn); }
        }
      }
      const rel = Math.hypot(a.vx - b.vx, a.vz - b.vz);
      // Boats must actually be passing each other, not cruising alongside.
      this._near(A, `b${B.id}`, gap, touching, rel > 7 ? Math.abs(a.speed) : 0);
      this._near(B, `b${A.id}`, gap, touching, rel > 7 ? Math.abs(b.speed) : 0);
    }
  }

  // A near miss pays out on the way out of the danger zone, if nothing was touched.
  _near(e, key, gap, touched, speed) {
    const id = `${e.id}:${key}`;
    let n = this.near.get(id);
    if (gap < NEAR) {
      if (!n) this.near.set(id, n = { in: false, bad: false, v: 0, until: -1 });
      if (!n.in) { n.in = true; n.bad = this.time < n.until; n.v = 0; }
      n.bad ||= touched;
      n.v = Math.max(n.v, speed);
    } else if (n?.in) {
      n.in = false;
      if (!n.bad && n.v > 24 && this.clock > 0) e.boat.earn(e.boat.boostRules.miss, 'nearMiss');
      n.until = this.time + 2.5;
    }
  }

  _progress(e, dt) {
    const b = e.boat, L = this.track.length;
    let d = b.loc.s - e.lastS;
    if (d > L / 2) d -= L; else if (d < -L / 2) d += L;
    e.lastS = b.loc.s;
    e.progress += d;
    const along = Math.sin(b.yaw) * b.loc.tx + Math.cos(b.yaw) * b.loc.tz;
    e.wrongWay = along < -0.3 && this.clock > 0 && e.finishTime === null ? e.wrongWay + dt : 0;
    if (e.finishTime !== null) return;
    const N = this.track.checkpointCount;
    while (e.finishTime === null && e.progress >= e.nextCp * this.track.checkpointLength) {
      const cp = e.nextCp++;
      if (cp % N) {
        b.events.push({ type: 'checkpoint', cp, split: this._split(cp) });
        continue;
      }
      const lapTime = this.clock - e.lapStart;
      e.lapStart = this.clock;
      const best = lapTime < e.bestLap;
      e.bestLap = Math.min(e.bestLap, lapTime);
      if (cp / N >= this.laps) {
        e.finishTime = this.clock;
        e.finishRank = ++this.finished;
        b.events.push({ type: 'finish', rank: e.finishRank });
      } else {
        e.lap = cp / N + 1;
        b.events.push({ type: 'lap', lap: e.lap, last: e.lap === this.laps, time: lapTime, best });
      }
    }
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
  }

  get humansDone() { return this.humans.length > 0 && this.humans.every((e) => e.finishTime !== null); }
}
