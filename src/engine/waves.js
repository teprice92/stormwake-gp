// Shared wave field. The JS functions (physics) and the GLSL chunk (rendering)
// are both derived from WAVES, so boats always sit on the water you can see.
//
// Each component is a directional sine with sharpened crests:
//   s = 0.5 + 0.5*sin(phase);  h = A * (2*s*s - 0.75)      (zero mean)

const G = 9.81;
const DEFS = [
  // a: share of theme.waveAmp, l: wavelength (m), d: direction (rad), p: phase
  { a: 0.42, l: 95, d: 0.35, p: 0.0 },
  { a: 0.28, l: 58, d: 1.45, p: 1.7 },
  { a: 0.16, l: 33, d: -0.6, p: 4.1 },
  { a: 0.09, l: 19, d: 2.5, p: 2.6 },
  { a: 0.05, l: 13, d: 0.9, p: 5.3 },
];

export const WAVES = DEFS.map(({ a, l, d, p }) => {
  const k = (Math.PI * 2) / l;
  return { a, l, p, kx: Math.cos(d) * k, kz: Math.sin(d) * k, w: Math.sqrt(G * k) };
});

/** `amp` is what everything reads: the track's own height (`base`) times what the weather makes of it. */
export const waveState = { amp: 1, speed: 1, base: 1 };
const HIGHEST = 3;             // metres of amplitude, whatever track and weather add up to

// Rest height of the water, for courses with drops and climbs: a square grid of heights baked by Track.levelField().
// Null on flat courses. Physics and shaders read the same grid the same way.
let field = null;
const LV = { h: 0, dx: 0, dz: 0 };
function level(x, z) {
  const { data, n, m, x0, z0, k } = field;
  const u = Math.min(n - 1.001, Math.max(0, (x - x0) * k)), v = Math.min(m - 1.001, Math.max(0, (z - z0) * k));
  const i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, o = j * n + i;
  const a = data[o], b = data[o + 1], c = data[o + n], d = data[o + n + 1];
  LV.h = (a + (b - a) * f) * (1 - g) + (c + (d - c) * f) * g;
  LV.dx = ((b - a) * (1 - g) + (d - c) * g) * k; LV.dz = ((c - a) * (1 - f) + (d - b) * f) * k;
  return LV;
}
/** Water height at rest, without waves. */
export const waterLevel = (x, z) => (field ? level(x, z).h : 0);

/** `levels`: from Track.levelField(), or null for flat water. */
export function configureWaves(amp, speed, levels = null) {
  field = levels; setToys();
  waveState.amp = waveState.base = Math.min(HIGHEST, Math.max(0.05, Number.isFinite(amp) ? amp : 1));
  waveState.speed = Math.min(4, Math.max(0, Number.isFinite(speed) ? speed : 1));
}

/** Weather: the same waves, `k` times as high. Their pace never changes with it, because the phase is time times speed and
 *  the whole sea would jump. Every step of a race calls this, so physics and shaders stay on one surface. */
export function setSea(k) { waveState.amp = Math.min(HIGHEST, Math.max(0.05, waveState.base * k)); }

// Whirlpools and wave trains (waterToys.js), on top of the open sea. Both lists belong to the race that stepped last.
export const TOYS = 4;                 // the most of each that the shaders have room for. A course may have more: showToys picks the nearest
const STILL = 0.55;                    // share of the sea's own waves that a whirlpool swallows at its middle
/** What the shaders are given: filled by setToys, uploaded as uniforms (world.js). `pools`: x, z, radius, depth. `turn`: spin times power.
 *  `lanes`: x, z, tx, tz. `size`: half length, half width, bend, wave number. `wave`: height now, phase, warning 0..1, height of a full wave. */
export const toyState = { pools: new Float32Array(TOYS * 4), turn: new Float32Array(TOYS), lanes: new Float32Array(TOYS * 4), size: new Float32Array(TOYS * 4), wave: new Float32Array(TOYS * 4), count: [0, 0] };
let pools = [], trains = [];
export function setToys(p = [], m = []) { pools = p; trains = m; upload(p, m); }
/** Just before a view round (x, z) is drawn. The physics above always counts them all. */
export function showToys(x, z) {
  if (pools.length <= TOYS && trains.length <= TOYS) return;
  const near = (list) => (list.length <= TOYS ? list : list.map((o) => [(o.x - x) ** 2 + (o.z - z) ** 2, o]).sort((a, b) => a[0] - b[0]).slice(0, TOYS).map((q) => q[1]));
  upload(near(pools), near(trains));
}
function upload(p, m) {
  const t = toyState; p = p.slice(0, TOYS); m = m.slice(0, TOYS); t.count[0] = p.length; t.count[1] = m.length;
  for (let i = 0; i < p.length; i++) { const o = p[i]; t.pools.set([o.x, o.z, o.r, o.depth], i * 4); t.turn[i] = o.spin * o.power; }
  for (let i = 0; i < m.length; i++) { const o = m[i]; t.lanes.set([o.x, o.z, o.tx, o.tz], i * 4); t.size.set([o.long, o.wide, o.bend, o.wave], i * 4); t.wave.set([o.amp * o.env, o.run % (Math.PI * 2), o.phase === 'tell' ? o.on : 0, o.amp], i * 4); }
}
/** One wave train at (x, z): adds nothing, writes { h, dx, dz, dt, cover, front } into `out`. stormWave() below draws the same formula. */
export function trainShape(m, x, z, out) {
  out.h = out.dx = out.dz = out.dt = out.cover = out.front = 0;
  const rx = x - m.x, rz = z - m.z, u = rx * m.tx + rz * m.tz, p = u / m.long; if (p <= -1 || p >= 1) return out;
  const v = -rx * m.tz + rz * m.tx - 0.5 * m.bend * u * u, q = v / m.wide; if (q <= -1 || q >= 1) return out;
  // Flat in the middle, smooth at every edge.
  const a = 1 - p ** 4, b = 1 - q ** 4, A = a * a, B = b * b, ph = m.wave * u - m.run, s = 0.5 + 0.5 * Math.cos(ph), sn = Math.sin(ph), H = m.amp * m.env;
  out.cover = A * B; out.front = Math.max(0, s * sn) / 0.65;        // how much of a lane this is, and 1 where a crest falls away steepest ahead of it
  const du = H * B * ((-8 * a * p ** 3 / m.long) * s * s - A * s * sn * m.wave), dv = (H * A * s * s * -8 * b * q ** 3) / m.wide, along = du - dv * m.bend * u;
  out.h = H * A * B * s * s; out.dx = along * m.tx - dv * m.tz; out.dz = along * m.tz + dv * m.tx;
  out.dt = A * B * (m.amp * m.denv * s * s + H * s * sn * m.rush);
  return out;
}
const Z = {};
const Y = {};
/** Adds them to a finished sample. */
function toys(x, z, out) {
  for (const p of pools) {
    const dx = x - p.x, dz = z - p.z, d2 = dx * dx + dz * dz, R2 = p.r * p.r; if (d2 >= R2) continue;
    const g = 1 - d2 / R2, m = 1 - STILL * g * g, gm = (4 * STILL * g) / R2, gf = (6 * p.depth * g * g) / R2;
    out.dx = out.dx * m + out.h * gm * dx + gf * dx; out.dz = out.dz * m + out.h * gm * dz + gf * dz;
    out.h = out.h * m - p.depth * g * g * g; out.dt *= m;
  }
  for (const o of trains) if (o.env > 0) { trainShape(o, x, z, Z); out.h += Z.h; out.dx += Z.dx; out.dz += Z.dz; out.dt += Z.dt; }
}

/** Water surface height in metres at world (x, z) and time t (seconds). */
export function waveHeight(x, z, t) {
  if (pools.length || trains.length) return waveSample(x, z, t, Y).h;
  let h = 0;
  const ts = t * waveState.speed;
  for (let i = 0; i < WAVES.length; i++) {
    const w = WAVES[i];
    const s = 0.5 + 0.5 * Math.sin(w.kx * x + w.kz * z - w.w * ts + w.p);
    h += w.a * (2 * s * s - 0.75);
  }
  return h * waveState.amp + (field ? level(x, z).h : 0);
}

/** Height plus partial derivatives (d/dx, d/dz, d/dt), written into `out`. */
export function waveSample(x, z, t, out = {}) {
  let h = 0, dx = 0, dz = 0, dt = 0;
  const { amp, speed } = waveState;
  const ts = t * speed;
  for (let i = 0; i < WAVES.length; i++) {
    const w = WAVES[i];
    const ph = w.kx * x + w.kz * z - w.w * ts + w.p;
    const s = 0.5 + 0.5 * Math.sin(ph);
    h += w.a * (2 * s * s - 0.75);
    const g = 2 * w.a * s * Math.cos(ph);
    dx += g * w.kx;
    dz += g * w.kz;
    dt -= g * w.w * speed;
  }
  out.h = h * amp; out.dx = dx * amp; out.dz = dz * amp; out.dt = dt * amp;
  if (pools.length || trains.length) toys(x, z, out);
  if (field) { const l = level(x, z); out.h += l.h; out.dx += l.dx; out.dz += l.dz; }
  return out;
}

const f = (n) => { const s = n.toFixed(7); return s.includes('.') ? s : s + '.0'; };

// Declarations for shaders that only need to know where the toys are (water.js paints foam by them).
export const TOYS_GLSL = /* glsl */ `
uniform vec4 uPools[${TOYS}];           // see toyState above
uniform float uTurn[${TOYS}];
uniform vec4 uLanes[${TOYS}];
uniform vec4 uLaneSize[${TOYS}];
uniform vec4 uLaneWave[${TOYS}];
uniform ivec2 uToys;
// Where p lies in lane i: metres along and across it, as shares of its half length and half width.
vec2 laneAt(int i, vec2 p) {
  vec2 r = p - uLanes[i].xy, t = uLanes[i].zw; float u = dot(r, t);
  return vec2(u / uLaneSize[i].x, (r.y * t.x - r.x * t.y - 0.5 * uLaneSize[i].z * u * u) / uLaneSize[i].y);
}
`;

// vec3 stormWave(p) -> (height, dh/dx, dh/dz). Short waves fade out far from the
// view centre, before the water mesh gets too coarse to carry them. It leaves the rest height of the water in gLevel and
// that surface's gradient in gFall.
export const WAVE_GLSL = /* glsl */ `
uniform float uTime;
uniform float uAmp;
uniform float uWaveSpeed;
${TOYS_GLSL}
uniform vec2 uCenter;
uniform highp sampler2D uLevel;
uniform vec4 uLevelBox;            // x, z of the first height, 1 / cell size, 0 for flat water
float gLevel;
vec2 gFall;
void stormLevel(vec2 p) {
  gLevel = 0.0; gFall = vec2(0.0);
  if (uLevelBox.w < 0.5) return;
  vec2 u = clamp((p - uLevelBox.xy) * uLevelBox.z, vec2(0.0), vec2(textureSize(uLevel, 0)) - 1.001), f = fract(u);
  ivec2 c = ivec2(floor(u));
  float a = texelFetch(uLevel, c, 0).r, b = texelFetch(uLevel, c + ivec2(1, 0), 0).r;
  float d = texelFetch(uLevel, c + ivec2(0, 1), 0).r, e = texelFetch(uLevel, c + ivec2(1, 1), 0).r;
  gLevel = mix(mix(a, b, f.x), mix(d, e, f.x), f.y);
  gFall = vec2(mix(b - a, e - d, f.y), mix(d - a, e - b, f.x)) * uLevelBox.z;
}
vec3 stormWave(vec2 p) {
  vec3 r = vec3(0.0);
  float ts = uTime * uWaveSpeed;
  float dist = length(p - uCenter);
  float ph, s, g, a;
${WAVES.map((w) => `  a = ${f(w.a)} * (1.0 - smoothstep(${f(30 + w.l * 3)}, ${f(60 + w.l * 6)}, dist));
  ph = ${f(w.kx)} * p.x + ${f(w.kz)} * p.y - ${f(w.w)} * ts + ${f(w.p)};
  s = 0.5 + 0.5 * sin(ph); g = 2.0 * a * s * cos(ph);
  r += vec3(a * (2.0 * s * s - 0.75), g * ${f(w.kx)}, g * ${f(w.kz)});`).join('\n')}
  r *= uAmp;
  for (int i = 0; i < ${TOYS}; i++) {
    if (i >= uToys.x) break;
    vec2 q = p - uPools[i].xy; float R2 = uPools[i].z * uPools[i].z, g2 = 1.0 - dot(q, q) / R2;
    if (g2 <= 0.0) continue;
    float m = 1.0 - ${STILL.toFixed(3)} * g2 * g2;
    r.yz = r.yz * m + q * ((r.x * ${(4 * STILL).toFixed(3)} * g2 + 6.0 * uPools[i].w * g2 * g2) / R2);
    r.x = r.x * m - uPools[i].w * g2 * g2 * g2;
  }
  for (int i = 0; i < ${TOYS}; i++) {
    if (i >= uToys.y) break;
    if (uLaneWave[i].x <= 0.0) continue;
    vec2 n = laneAt(i, p); if (abs(n.x) >= 1.0 || abs(n.y) >= 1.0) continue;
    vec4 z = uLaneSize[i]; vec2 t = uLanes[i].zw, c = 1.0 - n * n * n * n, C = c * c, e = -8.0 * c * n * n * n / z.xy;
    float ph2 = z.w * n.x * z.x - uLaneWave[i].y, s2 = 0.5 + 0.5 * cos(ph2), H = uLaneWave[i].x, dv = H * C.x * s2 * s2 * e.y;
    float du = H * C.y * (e.x * s2 * s2 - C.x * s2 * sin(ph2) * z.w) - dv * z.z * n.x * z.x;
    r += vec3(H * C.x * C.y * s2 * s2, du * t.x - dv * t.y, du * t.y + dv * t.x);
  }
  stormLevel(p);
  return r + vec3(gLevel, gFall);
}
`;
