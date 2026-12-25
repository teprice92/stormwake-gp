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
  const { data, n, x0, z0, k } = field;
  const u = Math.min(n - 1.001, Math.max(0, (x - x0) * k)), v = Math.min(n - 1.001, Math.max(0, (z - z0) * k));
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
  field = levels;
  waveState.amp = waveState.base = Math.min(HIGHEST, Math.max(0.05, Number.isFinite(amp) ? amp : 1));
  waveState.speed = Math.min(4, Math.max(0, Number.isFinite(speed) ? speed : 1));
}

/** Weather: the same waves, `k` times as high. Their pace never changes with it, because the phase is time times speed and
 *  the whole sea would jump. Every step of a race calls this, so physics and shaders stay on one surface. */
export function setSea(k) { waveState.amp = Math.min(HIGHEST, Math.max(0.05, waveState.base * k)); }

/** Water surface height in metres at world (x, z) and time t (seconds). */
export function waveHeight(x, z, t) {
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
  if (field) { const l = level(x, z); out.h += l.h; out.dx += l.dx; out.dz += l.dz; }
  return out;
}

const f = (n) => { const s = n.toFixed(7); return s.includes('.') ? s : s + '.0'; };

// vec3 stormWave(p) -> (height, dh/dx, dh/dz). Short waves fade out far from the
// view centre, before the water mesh gets too coarse to carry them. It leaves the rest height of the water in gLevel and
// that surface's gradient in gFall.
export const WAVE_GLSL = /* glsl */ `
uniform float uTime;
uniform float uAmp;
uniform float uWaveSpeed;
uniform vec2 uCenter;
uniform highp sampler2D uLevel;
uniform vec4 uLevelBox;            // x, z of the first height, 1 / cell size, heights per side (0: flat water)
float gLevel;
vec2 gFall;
void stormLevel(vec2 p) {
  gLevel = 0.0; gFall = vec2(0.0);
  if (uLevelBox.w < 0.5) return;
  vec2 u = clamp((p - uLevelBox.xy) * uLevelBox.z, 0.0, uLevelBox.w - 1.001), f = fract(u);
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
  stormLevel(p);
  return r * uAmp + vec3(gLevel, gFall);
}
`;
