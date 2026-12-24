import { clamp, num } from './util.js';

const STEP = 2; // metres between centreline samples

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
    out.yaw = Math.atan2(out.tx, out.tz);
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
  distance(x, z) {
    let bd = Infinity;
    for (let i = 0; i < this.n; i += 3) {
      const d = (this.x[i] - x) ** 2 + (this.z[i] - z) ** 2;
      if (d < bd) bd = d;
    }
    return Math.sqrt(bd);
  }

  _props(list) {
    this.buoys = []; this.rocks = []; this.ramps = []; this.arches = []; this.boosts = [];
    this.solids = []; // circles: {x, z, r, top, kind, s, lat}
    for (const p of list) {
      const s = (((num(p.t, 0) % 1) + 1) % 1) * this.length;
      const scale = clamp(num(p.scale, 1), 0.3, 4);
      const lat = clamp(num(p.offset, 0), -1, 1) * this.half;
      const w = this.at(s, lat);
      const base = { x: w.x, z: w.z, yaw: w.yaw, s, lat, scale };
      if (p.type === 'buoy') {
        const o = { ...base, kind: 'buoy', r: 0.9 * scale, top: 2.4 * scale, kick: 0, kickDir: 0 };
        this.buoys.push(o); this.solids.push(o);
      } else if (p.type === 'rock') {
        const o = { ...base, kind: 'rock', r: 2.6 * scale, top: 3 * scale };
        this.rocks.push(o); this.solids.push(o);
      } else if (p.type === 'ramp') {
        this.ramps.push({ ...base, w: 10 * scale, l: 15 * scale, h: 3.3 * scale,
          fx: w.tx, fz: w.tz });
      } else if (p.type === 'boost') {
        this.boosts.push({ ...base, tier: p.tier === 'red' ? 'red' : 'blue' });                // authored pickups; pickups.js adds the automatic ones per race
      } else if (p.type === 'arch') {
        const o = { ...base, span: Math.max(14, (this.width + 4) * scale), height: 9 + 3 * scale,
          start: Math.min(s, this.length - s) < 15 };
        this.arches.push(o);
        for (const side of [-1, 1]) {
          const q = this.at(s, lat + (side * o.span) / 2);
          this.solids.push({ x: q.x, z: q.z, r: 1.1, top: o.height, kind: 'pillar', s, lat: lat + (side * o.span) / 2 });
        }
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
      const f = u / r.l + 0.5;
      out.ramp = r; out.u = u; out.v = v; out.fx = r.fx; out.fz = r.fz;
      // Toe starts under water; the deck curls up slightly towards the lip.
      out.h = -0.9 + (r.h + 0.9) * (0.65 * f + 0.35 * f * f);
      out.slope = ((r.h + 0.9) * (0.65 + 0.7 * f)) / r.l;
      return out;
    }
    return null;
  }
}
