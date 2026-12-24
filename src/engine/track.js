import { clamp, lerp, num, smooth } from './util.js';

const STEP = 2; // metres between centreline samples
const FALL_SLOPE = 0.45, FALL_MIN = 5;     // a descent steeper than this, and at least this many metres, is a waterfall
const SHOULDER = 9;                        // metres of shallows past the edge markers before the hard wall
const RAMP_IN = 75;                        // metres a hidden path takes to swing away from the course, and back
const ROCK = 8.5;                          // thickness of the rock between a hidden path and the course
const THIN = 5;                            // and at its thinnest, where the path cuts a tight bend
const FLARE = 11, FLARE_IN = 85;            // the course widens this much towards a mouth, over this many metres
const OPEN = 2.5;                          // less rock than this between the two is no wall at all

/** Past the bank, the water's height fades to sea level between these distances. The banks in terrain.js cover the slope. */
export const FADE_FROM = 14, FADE_TO = 24;
const D = {};
const pathLat = (c, s) => c.side * c.centre(s);        // signed lateral position of a hidden path's middle line

// Runtime view of a track JSON: arc-length sampled centreline, curvature,
// checkpoints and world-space props. No Three.js in here.
// Conventions: tangent T=(tx,tz); right = (-tz, tx); lateral > 0 is to the right.
export class Track {
  constructor(def) {
    this.def = def;
    this.width = clamp(num(def.width, 40), 16, 120);
    this.half = this.width / 2;
    this._sample(def.spline);
    this._curvature();
    this._elevation(def.elevation);
    this._shortcuts(def.shortcuts);
    this.checkpointCount = clamp(Math.round(this.length / 220), 4, 12);
    this.checkpointLength = this.length / this.checkpointCount;
    const props = [...(def.props || [])];
    // Every course gets a start gantry, even if the author forgot one.
    const nearStart = (p) => p.type === 'arch' && Math.min(p.t, 1 - p.t) * this.length < 15;
    if (!props.some(nearStart)) props.push({ type: 'arch', t: 0, offset: 0, scale: 1 });
    this._props(props);
  }

  _sample(raw) {
    let pts = raw.map((p) => (Array.isArray(p) ? [p[0], p[p.length - 1]] : [p.x, p.z]));
    // Tolerate a repeated closing point.
    const a = pts[0], b = pts[pts.length - 1];
    if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.5) pts = pts.slice(0, -1);
    const n = pts.length;
    const dense = [];
    for (let i = 0; i < n; i++) {
      const p = [pts[(i + n - 1) % n], pts[i], pts[(i + 1) % n], pts[(i + 2) % n]];
      // Centripetal Catmull-Rom: no cusps or self-loops on uneven spacing.
      const k = [0];
      for (let j = 1; j < 4; j++) {
        k[j] = k[j - 1] + Math.max(1e-3, Math.sqrt(Math.hypot(p[j][0] - p[j - 1][0], p[j][1] - p[j - 1][1])));
      }
      for (let j = 0; j < 40; j++) {
        const u = k[1] + ((k[2] - k[1]) * j) / 40;
        const mix = (q, r, ka, kb) => [
          (q[0] * (kb - u) + r[0] * (u - ka)) / (kb - ka),
          (q[1] * (kb - u) + r[1] * (u - ka)) / (kb - ka)];
        const a1 = mix(p[0], p[1], k[0], k[1]), a2 = mix(p[1], p[2], k[1], k[2]), a3 = mix(p[2], p[3], k[2], k[3]);
        dense.push(mix(mix(a1, a2, k[0], k[2]), mix(a2, a3, k[1], k[3]), k[1], k[2]));
      }
    }
    dense.push(dense[0]);
    const cum = [0];
    for (let i = 1; i < dense.length; i++) {
      cum[i] = cum[i - 1] + Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]);
    }
    this.length = cum[cum.length - 1];
    this.n = Math.max(32, Math.round(this.length / STEP));
    this.ds = this.length / this.n;
    const N = this.n;
    this.x = new Float32Array(N); this.z = new Float32Array(N);
    this.tx = new Float32Array(N); this.tz = new Float32Array(N);
    for (let i = 0, j = 0; i < N; i++) {
      const s = i * this.ds;
      while (cum[j + 1] < s) j++;
      const f = (s - cum[j]) / (cum[j + 1] - cum[j] || 1);
      this.x[i] = dense[j][0] + (dense[j + 1][0] - dense[j][0]) * f;
      this.z[i] = dense[j][1] + (dense[j + 1][1] - dense[j][1]) * f;
    }
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (let i = 0; i < N; i++) {
      const p = (i + N - 1) % N, q = (i + 1) % N;
      const dx = this.x[q] - this.x[p], dz = this.z[q] - this.z[p], l = Math.hypot(dx, dz) || 1;
      this.tx[i] = dx / l; this.tz[i] = dz / l;
      minX = Math.min(minX, this.x[i]); maxX = Math.max(maxX, this.x[i]);
      minZ = Math.min(minZ, this.z[i]); maxZ = Math.max(maxZ, this.z[i]);
    }
    this.bounds = { minX, maxX, minZ, maxZ, cx: (minX + maxX) / 2, cz: (minZ + maxZ) / 2,
      r: Math.hypot(maxX - minX, maxZ - minZ) / 2 };
  }

  _curvature() {
    // Signed curvature (1/m, + = turning right), averaged over ~16 m.
    const N = this.n, W = Math.max(1, Math.round(8 / this.ds));
    this.k = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const a = (i + N - W) % N, b = (i + W) % N;
      const cross = this.tx[a] * this.tz[b] - this.tz[a] * this.tx[b];
      const dot = this.tx[a] * this.tx[b] + this.tz[a] * this.tz[b];
      this.k[i] = Math.atan2(cross, dot) / (2 * W * this.ds);
    }
  }

  /** Height of the water along the course. `this.h` stays null on flat courses, so older tracks cost nothing. */
  _elevation(list) {
    this.h = null; this.falls = [];           // {s0, s1, top, foot, drop}: lip and foot of every waterfall
    let keys = (Array.isArray(list) ? list : []).map((k) => ({ t: num(k?.t, NaN), h: clamp(num(k?.height, NaN), -150, 150) }))
      .filter((k) => k.t >= 0 && k.t <= 1 && Number.isFinite(k.h)).sort((a, b) => a.t - b.t);
    keys = keys.filter((k, i) => !i || k.t - keys[i - 1].t > 1e-5);
    if (keys.length < 2 || keys.every((k) => Math.abs(k.h) < 0.05)) return;
    // Close the loop: the same height on both sides of the line, whatever the author wrote.
    const first = keys[0], last = keys[keys.length - 1];
    if (first.t > 0) keys.unshift({ t: 0, h: last.t === 1 ? last.h : lerp(first.h, last.h, first.t / (first.t + 1 - last.t)) });
    if (last.t < 1) keys.push({ t: 1, h: keys[0].h }); else last.h = keys[0].h;
    const n = keys.length - 1, L = this.length, rate = [];
    for (let i = 0; i < n; i++) rate[i] = (keys[i + 1].h - keys[i].h) / ((keys[i + 1].t - keys[i].t) * L);
    const fall = rate.map((r, i) => r < -FALL_SLOPE && keys[i].h - keys[i + 1].h >= FALL_MIN);
    // Monotone cubic between keys: no overshoot, so a crest never rises above the height it was given.
    const grade = keys.map((_, i) => {
      const a = i ? i - 1 : n - 1, b = i < n ? i : 0;
      return rate[a] * rate[b] <= 0 || fall[a] || fall[b] ? 0 : (2 * rate[a] * rate[b]) / (rate[a] + rate[b]);
    });
    this.h = new Float32Array(this.n);
    for (let i = 0, j = 0; i < this.n; i++) {
      const s = i * this.ds;
      while (j < n - 1 && keys[j + 1].t * L <= s) j++;
      const a = keys[j], b = keys[j + 1], w = (b.t - a.t) * L, x = clamp((s - a.t * L) / w, 0, 1);
      // A waterfall breaks hard at the lip, falls steeply, and runs out into the pool.
      this.h[i] = fall[j] ? b.h + (a.h - b.h) * (1 - x) ** 2.4
        : a.h * (1 + 2 * x) * (1 - x) ** 2 + b.h * x * x * (3 - 2 * x) + w * x * (1 - x) * (grade[j] * (1 - x) - grade[j + 1] * x);
    }
    fall.forEach((f, i) => { if (f) this.falls.push({ s0: keys[i].t * L, s1: keys[i + 1].t * L, top: keys[i].h, foot: keys[i + 1].h, drop: keys[i].h - keys[i + 1].h }); });
  }

  /** Water height at rest at arc length s. */
  heightAt(s) {
    if (!this.h) return 0;
    const u = (((s / this.ds) % this.n) + this.n) % this.n, i = Math.floor(u) % this.n, j = (i + 1) % this.n;
    return this.h[i] + (this.h[j] - this.h[i]) * (u - Math.floor(u));
  }
  slopeAt(s) { return this.h ? (this.heightAt(s + 3) - this.heightAt(s - 3)) / 6 : 0; }
  /** The waterfall that s is on, or within `before` metres of its lip or `after` of its foot. */
  fallAt(s, before = 0, after = before) {
    const L = this.length, w = ((s % L) + L) % L;
    return this.falls.find((f) => w > f.s0 - before && w < f.s1 + after) || null;
  }

  /** Hidden paths. Each is a narrow second channel beside the course, measured in the course's own s and lat, so progress,
   *  checkpoints and laps need no special case. It leaves through the bank at `start` and comes back at `end`. */
  _shortcuts(list) {
    this.shortcuts = [];
    for (const d of Array.isArray(list) ? list : []) {
      const s0 = clamp(num(d?.start, NaN), 0, 1) * this.length, s1 = clamp(num(d?.end, NaN), 0, 1) * this.length, len = s1 - s0;
      if (!(len >= 90) || !Number.isFinite(d.offset) || !d.offset) { console.info(`[stormwake] hidden path "${d?.id}" left out: it needs an offset and at least 90 m`); continue; }
      const side = Math.sign(d.offset), hw = clamp(this.half * 0.34, 6.5, 9), ramp = Math.min(RAMP_IN, len * 0.36);
      const reach = Math.max(Math.abs(d.offset) * this.half, this.half + hw + ROCK);
      const c = { id: String(d.id), s0, s1, len, side, hw, reach, mouth: s0, exit: s1, barrier: null };
      const n = Math.max(8, Math.round(len / STEP)), gap = len / n, at = (i) => s0 + i * gap, lat = [], lo = [], hi = [], fr = [];
      for (let i = 0; i <= n; i++) {
        const out = smooth(0, ramp, i * gap) * smooth(0, ramp, len - i * gap), k = this.k[this.index(at(i))] * side;
        // The course frame folds up at the centre of a bend, so on the inside stay well short of it.
        const fold = k > 0.002 ? 0.72 / k - hw * 0.3 : Infinity, least = this.half + hw + THIN;
        fr[i] = this.at(at(i), 0); lo[i] = lerp(this.half - hw, least, out);
        hi[i] = Math.max(lo[i], lerp(this.half - hw, Math.min(fold, reach + this.half * 0.8), smooth(0, ramp * 0.6, Math.min(i, n - i) * gap)));
        lat[i] = clamp(lerp(this.half - hw, reach, out), lo[i], hi[i]);
      }
      // Pull it tight like a string between the two mouths. That takes out the kinks and makes it a real short cut.
      const px = (i) => fr[i].x - fr[i].tz * side * lat[i], pz = (i) => fr[i].z + fr[i].tx * side * lat[i];
      for (let pass = 0; pass < 900; pass++) for (let i = 1; i < n; i++) {
        const g = Math.min(i, n - i, pass < 500 ? 5 : 2), mx = (px(i - g) + px(i + g)) / 2, mz = (pz(i - g) + pz(i + g)) / 2;
        const want = (-(mx - fr[i].x) * fr[i].tz + (mz - fr[i].z) * fr[i].tx) * side;
        lat[i] = clamp(lat[i] + (want - lat[i]) * 0.6, lo[i], hi[i]);
      }
      for (let pass = 0; pass < 200; pass++) for (let i = 1; i < n; i++) lat[i] += ((lat[i - 1] + lat[i + 1]) / 2 - lat[i]) * 0.7;    // round off what is left
      /** Distance of its middle line from the course's, always positive. */
      c.centre = (s) => { const u = clamp((s - s0) / gap, 0, n), i = Math.min(n - 1, Math.floor(u)); return lat[i] + (lat[i + 1] - lat[i]) * (u - i); };
      // Metres along the path itself. On the inside of a bend they are far shorter than the course's.
      const cum = [0]; for (let i = 1; i <= n; i++) cum[i] = cum[i - 1] + Math.hypot(px(i) - px(i - 1), pz(i) - pz(i - 1));
      c.path = cum[n];
      /** The s that lies `d` metres further along the path. Before and after it, course metres count. */
      c.ahead = (s, d) => {
        if (s < s0) { if (s + d <= s0) return s + d; d -= s0 - s; s = s0; }
        if (s >= s1) return s + d;
        const u = (s - s0) / gap; let i = Math.min(n - 1, Math.floor(u));
        const to = cum[i] + (cum[i + 1] - cum[i]) * (u - i) + d;
        if (to >= cum[n]) return s1 + to - cum[n];
        while (cum[i + 1] < to) i++;
        return s0 + (i + (to - cum[i]) / (cum[i + 1] - cum[i])) * gap;
      };
      const walled = (s) => c.centre(s) - hw - this.half > OPEN;
      while (c.mouth < s1 && !walled(c.mouth)) c.mouth += 1;
      while (c.exit > s0 && !walled(c.exit)) c.exit -= 1;
      // Curvature of the path itself, for whoever has to brake for it.
      const pts = [], p = {};
      for (let s = s0; s <= s1; s += STEP) { this.at(s, side * c.centre(s), p); pts.push([p.x, p.z]); }
      const dir = (i) => { const a = pts[clamp(i - 2, 0, pts.length - 1)], b = pts[clamp(i + 2, 0, pts.length - 1)]; return Math.atan2(b[0] - a[0], b[1] - a[1]); };
      const bend = pts.map((_, i) => { if (i < 5 || i > pts.length - 6) return 0; let a = dir(i + 3) - dir(i - 3); a = Math.atan2(Math.sin(a), Math.cos(a)); return a / Math.max(4, Math.hypot(pts[Math.min(i + 3, pts.length - 1)][0] - pts[Math.max(i - 3, 0)][0], pts[Math.min(i + 3, pts.length - 1)][1] - pts[Math.max(i - 3, 0)][1])); });
      c.bend = (s) => bend[clamp(Math.round((s - s0) / STEP), 0, bend.length - 1)];
      this.shortcuts.push(c);
    }
  }
  /** The hidden path on this side at s, its flared approaches included. `this._at` is then s in the path's own terms. */
  shortcutAt(s, side) {
    const L = this.length;
    for (const c of this.shortcuts) {
      if (c.side !== side) continue;
      const w = ((((s - c.s0 + FLARE_IN) % L) + L) % L) + c.s0 - FLARE_IN;
      if (w <= c.s1 + FLARE_IN) { this._at = w; return c; }
    }
    return null;
  }
  /** Where the water ends on one side: metres from the centreline to the outermost edge there, hidden path included. */
  bank(s, side) { const c = this.shortcutAt(s, side); return c ? this._edge(c, this._at) : this.half; }
  /** Outer edge beside or along a hidden path. The course widens towards both mouths, or there would be no room to turn in. */
  _edge(c, w) {
    const wide = this.half + FLARE * Math.min(smooth(c.s0 - FLARE_IN, c.s0, w), 1 - smooth(c.s1, c.s1 + FLARE_IN, w));
    return w <= c.s0 || w >= c.s1 ? wide : w < c.mouth || w > c.exit ? Math.max(wide, c.centre(w) + c.hw) : c.centre(w) + c.hw;
  }

  /** Is (s, lat) in open water? out.over: metres outside it. out.side: which way is out (+1 right). out.hard: metres of
   *  give before the wall. out.path: the hidden path it is in or beside, if any. */
  limit(s, lat, out) {
    const side = lat < 0 ? -1 : 1, q = Math.abs(lat), { half } = this;
    out.over = 0; out.side = side; out.hard = SHOULDER; out.path = null;
    if (q <= half) return out;
    const c = this.shortcutAt(s, side);
    if (!c) { out.over = q - half; return out; }
    const w = this._at, hi = this._edge(c, w), mid = c.centre(w), lo = mid - c.hw, gap = lo - half, walled = w > c.mouth && w < c.exit;
    if (q > hi) { out.path = walled ? c : null; out.over = q - hi; if (walled) out.hard = 1.5; return out; }
    if (!walled || gap <= OPEN) return out;            // still, or again, one piece of water
    if (q >= lo) { out.path = c; return out; }
    out.hard = Math.min(1.5, gap * 0.4);
    if (q - half < gap / 2) out.over = q - half; else { out.path = c; out.over = lo - q; out.side = -side; }
    return out;
  }

  /** The course heights spread over the map, for configureWaves(). Full height across the water and its shoulders, then
   *  down (or up) to sea level under the banks that terrain.js builds. Null on flat courses. */
  levelField() {
    if (!this.h) return null;
    if (this._field) return this._field;
    const b = this.bounds, reach = this.half + 60, size = Math.max(b.maxX - b.minX, b.maxZ - b.minZ) + reach * 2;
    const cell = Math.max(1.2, size / 1000), n = Math.ceil(size / cell) + 1, x0 = b.cx - size / 2, z0 = b.cz - size / 2;
    const data = new Float32Array(n * n), near = new Float32Array(n * n).fill(Infinity);
    for (let i = 0; i < this.n; i += 2) {
      const cx = this.x[i], cz = this.z[i], tx = this.tx[i], tz = this.tz[i], s = i * this.ds;
      const wide = [this.bank(s, -1), this.bank(s, 1)], R = Math.max(...wide) + FADE_TO;
      const i0 = Math.max(0, Math.floor((cx - R - x0) / cell)), i1 = Math.min(n - 1, Math.ceil((cx + R - x0) / cell));
      const j0 = Math.max(0, Math.floor((cz - R - z0) / cell)), j1 = Math.min(n - 1, Math.ceil((cz + R - z0) / cell));
      for (let j = j0; j <= j1; j++) for (let q = i0; q <= i1; q++) {
        const dx = x0 + q * cell - cx, dz = z0 + j * cell - cz, d = dx * dx + dz * dz, o = j * n + q;
        if (d >= near[o]) continue;
        near[o] = d;
        const along = clamp(dx * tx + dz * tz, -2 * this.ds, 2 * this.ds), right = -dx * tz + dz * tx > 0 ? 1 : 0;
        const out = Math.sqrt(d) - wide[right];
        data[o] = this.heightAt(s + along) * (1 - smooth(FADE_FROM, FADE_TO, out));
      }
    }
    return (this._field = { data, n, x0, z0, k: 1 / cell });
  }

  index(s) { return ((Math.floor(s / this.ds) % this.n) + this.n) % this.n; }

  /** World point at arc length s, `lat` metres right of the centreline. */
  at(s, lat = 0, out = {}) {
    const L = this.length;
    s = ((s % L) + L) % L;
    const i = Math.floor(s / this.ds) % this.n, j = (i + 1) % this.n, f = s / this.ds - Math.floor(s / this.ds);
    out.tx = this.tx[i] + (this.tx[j] - this.tx[i]) * f;
    out.tz = this.tz[i] + (this.tz[j] - this.tz[i]) * f;
    out.x = this.x[i] + (this.x[j] - this.x[i]) * f - out.tz * lat;
    out.z = this.z[i] + (this.z[j] - this.z[i]) * f + out.tx * lat;
    out.yaw = Math.atan2(out.tx, out.tz); out.y = this.heightAt(s);
    return out;
  }

  /** Nearest centreline position. With `hint` (index) only a local window is
   *  searched, so close-by sections of the course can't steal a boat. */
  locate(x, z, hint = -1, out = {}) {
    const N = this.n;
    let best = -1, bd = Infinity;
    const from = hint < 0 ? 0 : hint - 14, to = hint < 0 ? N : hint + 15;
    for (let q = from; q < to; q++) {
      const i = ((q % N) + N) % N;
      const d = (this.x[i] - x) ** 2 + (this.z[i] - z) ** 2;
      if (d < bd) { bd = d; best = i; }
    }
    const dx = x - this.x[best], dz = z - this.z[best], tx = this.tx[best], tz = this.tz[best];
    out.i = best;
    out.s = best * this.ds + clamp(dx * tx + dz * tz, -this.ds, this.ds);
    out.lat = -dx * tz + dz * tx;
    out.tx = tx; out.tz = tz;
    return out;
  }

  /** Distance from a point to the closest bit of centreline (coarse, global). */
  distance(x, z, paths = false) {
    let bd = Infinity;
    for (let i = 0; i < this.n; i += 3) {
      const d = (this.x[i] - x) ** 2 + (this.z[i] - z) ** 2;
      if (d < bd) bd = d;
    }
    bd = Math.sqrt(bd);
    // `paths`: hidden paths count as course, measured as if they were as wide.
    if (paths) for (const c of this.shortcuts) for (let s = c.s0; s < c.s1; s += 6) {
      const q = this.at(s, c.side * c.centre(s), D); bd = Math.min(bd, Math.hypot(q.x - x, q.z - z) + this.half - c.hw - 12);
    }
    return bd;
  }

  _props(list) {
    this.buoys = []; this.rocks = []; this.ramps = []; this.arches = []; this.boosts = [];
    this.solids = []; // circles: {x, z, r, top, kind, s, lat}. `top` is an absolute height, `y` the water's at rest
    this.barriers = []; this.activators = []; this.hazards = [];
    for (const p of list) {
      const s = (((num(p.t, 0) % 1) + 1) % 1) * this.length;
      const scale = clamp(num(p.scale, 1), 0.3, 4);
      const lat = clamp(num(p.offset, 0), -1, 1) * this.half;
      const w = this.at(s, lat);
      const base = { x: w.x, y: w.y, z: w.z, yaw: w.yaw, s, lat, scale };
      if (p.type === 'buoy') {
        const o = { ...base, kind: 'buoy', r: 0.9 * scale, top: w.y + 2.4 * scale, kick: 0, kickDir: 0 };
        this.buoys.push(o); this.solids.push(o);
      } else if (p.type === 'rock') {
        const o = { ...base, kind: 'rock', r: 2.6 * scale, top: w.y + 3 * scale };
        this.rocks.push(o); this.solids.push(o);
      } else if (p.type === 'ramp') {
        this.ramps.push({ ...base, w: 10 * scale, l: 15 * scale, h: 3.3 * scale,
          fx: w.tx, fz: w.tz, grade: clamp(this.slopeAt(s), -0.2, 0.2) });
      } else if (p.type === 'boost') {
        this.boosts.push({ ...base, tier: p.tier === 'red' ? 'red' : 'blue' });                // authored pickups; pickups.js adds the automatic ones per race
      } else if (p.type === 'arch') {
        const o = { ...base, span: Math.max(14, (this.width + 4) * scale), height: 9 + 3 * scale,
          start: Math.min(s, this.length - s) < 15 };
        // A leg that would stand in a hidden path steps over it.
        for (const side of [-1, 1]) {
          const leg = side * lat + o.span / 2, c = this.shortcutAt(s, side);
          const wet = c ? this.limit(s, side * leg, {}) : null;
          if (!wet || (wet.over > 2 && wet.hard >= SHOULDER) || leg < this.half) continue;
          const more = Math.max(0, this.bank(s, side) + 3 - leg); o.span += more; o.lat += (side * more) / 2;
        }
        if (o.lat !== lat) { const q = this.at(s, o.lat); o.x = q.x; o.z = q.z; }
        this.arches.push(o);
        for (const side of [-1, 1]) {
          const q = this.at(s, o.lat + (side * o.span) / 2);
          this.solids.push({ x: q.x, y: q.y, z: q.z, r: 1.1, top: q.y + o.height, kind: 'pillar', s, lat: o.lat + (side * o.span) / 2 });
        }
      } else if (p.type === 'barrier') {
        // With a `shortcut` it closes that path's mouth from wall to wall, wherever t and offset put it. Without one it stands where it is.
        const c = this.shortcuts.find((q) => q.id === p.shortcut), o = { ...base, h: 4.6 * scale, w: 7 * scale, path: null, fx: w.tx, fz: w.tz };
        if (p.shortcut !== undefined && !c) continue;
        if (c) {
          const at = Math.min(c.mouth + 5, c.s0 + c.len * 0.4), a = this.at(at, pathLat(c, at)), b = this.at(at + 2, pathLat(c, at + 2)), d = Math.hypot(b.x - a.x, b.z - a.z);
          Object.assign(o, { x: a.x, y: a.y, z: a.z, s: at, lat: pathLat(c, at), fx: (b.x - a.x) / d, fz: (b.z - a.z) / d, w: c.hw + 2, path: c });
          o.yaw = Math.atan2(o.fx, o.fz);
        }
        this.barriers.push(o);
      } else if (p.type === 'activator') {
        this.activators.push({ ...base, target: p.shortcut });
      } else if (p.type === 'hazard') {
        // A mine swinging across the racing line. Drama.step moves it.
        const o = { ...base, kind: 'hazard', r: 2 * scale, top: w.y + 3 * scale, home: lat, span: this.half * 0.45, period: clamp(num(p.period, 6), 2, 30) };
        this.hazards.push(o); this.solids.push(o);
      }
    }
  }

  /** Ramp deck under (x, z): writes {h, slope, fx, fz, u, v, ramp}, or returns null. */
  rampAt(x, z, out) {
    for (const r of this.ramps) {
      const dx = x - r.x, dz = z - r.z;
      const u = dx * r.fx + dz * r.fz;       // along travel
      const v = -dx * r.fz + dz * r.fx;      // to the right
      if (Math.abs(u) > r.l / 2 || Math.abs(v) > r.w / 2) continue;
      const f = u / r.l + 0.5, tilt = r.grade;
      out.ramp = r; out.u = u; out.v = v; out.fx = r.fx; out.fz = r.fz;
      // Toe starts under water; the deck curls up slightly towards the lip.
      out.h = r.y + tilt * u - 0.9 + (r.h + 0.9) * (0.65 * f + 0.35 * f * f);
      out.slope = tilt + ((r.h + 0.9) * (0.65 + 0.7 * f)) / r.l;
      return out;
    }
    return null;
  }
}
