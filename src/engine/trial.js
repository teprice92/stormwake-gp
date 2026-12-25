// Time trial: one boat against the clock. Records the run as a thin stream of poses, plays the best one back as a ghost, and keeps
// the times. Rules, medal targets, ghost format and storage keys come from the content (docs/CONTENT.md, "v0.12 time trials").
// No Three.js in here, and nothing here touches a boat: a ghost is only ever looked at.
import { readStore, writeStore } from './customTracks.js';
import { clamp, hashString, wrapAngle } from './util.js';

const RATE = 10, MOST = 600 * RATE;              // samples a second, and the last one a recording may hold (the format's ten minutes)
const TOP = 160, JOLT = 60;                      // m/s: faster than this between two samples, or this much unlike the samples around it, was a respawn
const FADE = 1.2;                                // seconds a ghost takes to go once it is home
export const MEDALS = ['gold', 'silver', 'bronze'];
export const MEDAL_COLOR = { gold: '#ffd257', silver: '#d9e6f2', bronze: '#ea9c5c' };

/** Is this ruleset run solo against the clock? */
export const trialMode = (rules) => rules?.mode === 'time-trial';

/** A final time to the millisecond, rounded up, so 38.0004 never reads as a met target of 38. */
export function fmtMs(s) {
  if (!Number.isFinite(s)) return '--:--.---';
  const ms = Math.ceil(s * 1000 - 1e-6);
  return `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}.${String(ms % 1000).padStart(3, '0')}`;
}
/** The id a course's times are kept under. A player's own track gets a new one whenever its course changes, so old times and ghosts never belong to a different lap. */
export const courseId = (def, custom) => (custom ? `${def.id.slice(0, 100)}~${hashString(JSON.stringify({ ...def, name: 0, description: 0 })).toString(36)}` : def.id);
export const fmtGap = (d, digits = 2) => `${d < 0 ? '-' : '+'}${Math.abs(d).toFixed(digits)}`;

const cut = (v, k) => Math.round(v * k) / k;     // centimetres and milliradians keep a one minute run at about 25 kB
const pose = (b) => [b.x, b.y, b.z, b.yaw, b.pitch, b.roll];

/** Samples a boat ten times a second, on the tenth: poses in between two physics steps are interpolated. */
export class Recorder {
  constructor() { this.samples = []; this.full = false; this.was = null; this.at = 0; }

  _put(t, p, rocket) { this.samples.push([t, cut(p[0], 100), cut(p[1], 100), cut(p[2], 100), cut(wrapAngle(p[3]), 1000), cut(p[4], 1000), cut(p[5], 1000), rocket ? 1 : 0]); }

  /** After every physics step from GO on. */
  step(clock, b) {
    if (clock < 0 || this.full) return;
    const now = pose(b), { was, samples } = this;
    if (!was) this._put(0, now, b.boost > 0);
    else for (let t = samples.length / RATE; t <= clock; t = samples.length / RATE) {
      if (samples.length > MOST) { this.full = true; this.samples = []; return; }       // too long for the format. The time still counts
      const f = clamp((t - this.at) / (clock - this.at || 1), 0, 1);
      this._put(t, now.map((v, i) => was[i] + (i > 2 ? wrapAngle(v - was[i]) : v - was[i]) * f), b.boost > 0);
    }
    this.was = now; this.at = clock;
  }

  /** The recording, ending exactly on the finishing time. Null if there is none worth keeping. */
  finish(timeSec, b, trackId, boatId) {
    if (this.full || !this.was || timeSec > MOST / RATE) return null;
    while (this.samples.length > 1 && this.samples.at(-1)[0] >= timeSec) this.samples.pop();
    this._put(timeSec, pose(b), b.boost > 0);
    return { version: 1, trackId, boatId, timeSec, samples: this.samples };
  }
}

/** Plays a recording back between its samples: a smooth curve through the positions, the short way round for the angles. */
export class Ghost {
  /** `data` has passed the content's validateGhost. */
  constructor(data, track) {
    this.boatId = data.boatId; this.timeSec = data.timeSec;
    const S = (this.s = data.samples), n = S.length;
    const speed = (i, k) => (S[i + 1][k] - S[i][k]) / (S[i + 1][0] - S[i][0]);
    const v = Array.from({ length: n - 1 }, (_, i) => [speed(i, 1), speed(i, 2), speed(i, 3)]);
    const unlike = (a, b) => !b || Math.hypot(a[0] - b[0], a[2] - b[2]) > JOLT;
    this.jump = v.map((q, i) => Math.hypot(q[0], q[2]) > TOP || (n > 3 && unlike(q, v[i - 1] || v[i + 2]) && unlike(q, v[i + 1] || v[i - 2])));
    // Velocity at each sample, from the stretches on either side of it, but never across a respawn.
    this.v = S.map((_, i) => {
      const a = i > 0 && !this.jump[i - 1] ? v[i - 1] : null, b = i < n - 1 && !this.jump[i] ? v[i] : null;
      if (!a || !b) return a || b || [0, 0, 0];
      const p = S[i][0] - S[i - 1][0], q = S[i + 1][0] - S[i][0];
      return a.map((x, k) => (x * q + b[k] * p) / (p + q));
    });
    // How far round it was at each sample, counted as the race counts it, so a player can be timed against it anywhere.
    const L = track.length, loc = { i: -1, s: 0 }; let last = null, far = 0, most = -Infinity;
    this.far = Float64Array.from(S, (q, i) => {
      track.locate(q[1], q[3], i && !this.jump[i - 1] ? loc.i : -1, loc);
      let d = last === null ? (loc.s > L / 2 ? loc.s - L : loc.s) : loc.s - last;
      if (last !== null) { if (d > L / 2) d -= L; else if (d < -L / 2) d += L; }
      last = loc.s; far += d;
      return (most = Math.max(most, far));
    });
  }

  /** The pose at `clock` seconds into the run. `on`: 1 on the water, down to 0 when it is home and gone. */
  at(clock, out = {}) {
    const S = this.s, V = this.v, n = S.length, t = clamp(clock, 0, this.timeSec);
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (S[m][0] <= t) lo = m; else hi = m; }
    const a = S[lo], b = S[hi], h = b[0] - a[0], u = clamp((t - a[0]) / h, 0, 1), p = V[lo], q = V[hi];
    if (this.jump[lo]) {                                       // it was put back on the course: there one moment, here the next
      const w = u < 0.5 ? a : b; out.x = w[1]; out.y = w[2]; out.z = w[3]; out.yaw = w[4]; out.pitch = w[5]; out.roll = w[6]; out.speed = 0;
    } else {
      const uu = u * u, uuu = uu * u, A = 2 * uuu - 3 * uu + 1, B = (uuu - 2 * uu + u) * h, C = 3 * uu - 2 * uuu, D = (uuu - uu) * h;
      const pos = (k) => A * a[k + 1] + B * p[k] + C * b[k + 1] + D * q[k], turn = (k) => wrapAngle(a[k] + wrapAngle(b[k] - a[k]) * u);
      out.x = pos(0); out.y = pos(1); out.z = pos(2); out.yaw = turn(4); out.pitch = turn(5); out.roll = turn(6);
      out.speed = Math.hypot(p[0] + (q[0] - p[0]) * u, p[2] + (q[2] - p[2]) * u);
    }
    out.rocket = (u >= 1 ? b : a)[7] === 1;
    const over = clock - this.timeSec; out.on = clamp(1 - over / FADE, 0, 1);
    if (over > 0) { out.x += V[n - 1][0] * Math.min(over, FADE); out.z += V[n - 1][2] * Math.min(over, FADE); }     // it carries on past the line as it goes
    return out;
  }

  /** Seconds into the run when it was first `far` metres round. Null outside what it drove. */
  timeAt(far) {
    const F = this.far, S = this.s; let lo = 0, hi = F.length - 1;
    if (!(far >= F[0]) || far > F[hi]) return null;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (F[m] < far) lo = m; else hi = m; }
    return S[lo][0] + (S[hi][0] - S[lo][0]) * clamp((far - F[lo]) / (F[hi] - F[lo] || 1), 0, 1);
  }
}

/** One attempt, as `Race.trial`. `run` is its recording, once home. The game adds what there is to beat: `ghost`, `best`, `targets`; and `result` at the flag. */
export class Trial {
  /** `course`: the id its times are kept under. */
  constructor(course) { this.course = course; this.recorder = new Recorder(); this.run = this.ghost = this.best = this.targets = this.result = null; }
  /** Seconds behind the ghost at this spot on the course, negative when ahead. Null when there is nothing to compare. */
  gap(e, clock) { const t = clock > 0 ? this.ghost?.timeAt(e.progress) : null; return t === null || t === undefined ? null : clock - t; }
}

const KEY = 'stormwake.tt.v1.';                  // + best.<track>, ghost.<track> (the content's), boats.<track> (ours: every boat's own best)
const good = (t) => Number.isFinite(t) && t > 0;

/** Best times and ghosts, per course. What can't be stored is kept until the page closes. */
export class Trials {
  /** `trial`: { targets, medal, checkGhost } from content.js. */
  constructor({ boats, trial }) { this.boats = boats; this.trial = trial; this.kept = new Map(); this.saved = true; }

  _read(key) { return this.kept.has(key) ? this.kept.get(key) : readStore(KEY + key); }
  _write(key, value, keep = true) {
    const ok = keep && writeStore(KEY + key, value);
    if (ok) this.kept.delete(key); else this.kept.set(key, value);
    return ok;
  }

  targets(trackId) { const T = this.trial?.targets; return T && Object.hasOwn(T, trackId) ? T[trackId] : null; }
  /** The course's best over all boats: { timeSec, medal, boatId }, or null. */
  best(trackId) {
    const b = this._read(`best.${trackId}`);
    return good(b?.timeSec) && typeof b.boatId === 'string' ? { timeSec: b.timeSec, medal: this.trial.medal(trackId, b.timeSec), boatId: b.boatId } : null;
  }
  _boats(trackId) { const o = this._read(`boats.${trackId}`); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; }
  /** One boat's best on a course, in seconds, or null. */
  boatBest(trackId, boatId) {
    const all = this._boats(trackId), b = this.best(trackId), own = Object.hasOwn(all, boatId) && good(all[boatId]) ? all[boatId] : Infinity;
    const t = Math.min(own, b?.boatId === boatId ? b.timeSec : Infinity);
    return t < Infinity ? t : null;
  }
  /** The recording of the course's best run, if it is whole and really is that run. */
  ghost(trackId) {
    const best = this.best(trackId), g = best && this._read(`ghost.${trackId}`);
    if (!g || !this.trial.checkGhost(g).ok) return null;
    return g.trackId === trackId && g.boatId === best.boatId && g.timeSec === best.timeSec && this.boats.some((b) => b.id === g.boatId) ? g : null;
  }

  /** A run is home. Keeps what is worth keeping and says how it compares. `run`: its recording, or null. `keep`: false holds it only until the page closes. */
  finish(trackId, boatId, timeSec, run, keep = true) {
    const was = this.best(trackId), own = this.boatBest(trackId, boatId), medal = this.trial.medal(trackId, timeSec), targets = this.targets(trackId);
    const result = { timeSec, medal, was, own, record: !was || timeSec < was.timeSec, boatRecord: own === null || timeSec < own, next: null, saved: true, ghost: false };
    const up = targets && (medal ? MEDALS[MEDALS.indexOf(medal) - 1] : 'bronze');
    if (up) result.next = { medal: up, timeSec: targets[up] };
    if (result.boatRecord) result.saved = this._write(`boats.${trackId}`, { ...this._boats(trackId), [boatId]: timeSec }, keep);
    if (result.record) {
      result.saved = this._write(`best.${trackId}`, { timeSec, medal, boatId }, keep) && result.saved;
      // The old ghost goes either way: it is no longer the best run.
      const key = `ghost.${trackId}`; result.ghost = !!run && this.trial.checkGhost(run).ok;
      try { localStorage.removeItem(KEY + key); } catch { /* blocked: there was nothing in it */ }
      this.kept.delete(key);
      if (result.ghost) result.saved = this._write(key, run, keep) && result.saved;
    }
    return result;
  }
}
