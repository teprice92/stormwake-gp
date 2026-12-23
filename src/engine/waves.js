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

export const waveState = { amp: 1, speed: 1 };

export function configureWaves(amp, speed) {
  waveState.amp = Math.min(3, Math.max(0.05, Number.isFinite(amp) ? amp : 1));
  waveState.speed = Math.min(4, Math.max(0, Number.isFinite(speed) ? speed : 1));
}

/** Water surface height in metres at world (x, z) and time t (seconds). */
export function waveHeight(x, z, t) {
  let h = 0;
  const ts = t * waveState.speed;
  for (let i = 0; i < WAVES.length; i++) {
    const w = WAVES[i];
    const s = 0.5 + 0.5 * Math.sin(w.kx * x + w.kz * z - w.w * ts + w.p);
    h += w.a * (2 * s * s - 0.75);
  }
  return h * waveState.amp;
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
  return out;
}

const f = (n) => { const s = n.toFixed(7); return s.includes('.') ? s : s + '.0'; };

// vec3 stormWave(p) -> (height, dh/dx, dh/dz). Short waves fade out far from the
// view centre, before the water mesh gets too coarse to carry them.
export const WAVE_GLSL = /* glsl */ `
uniform float uTime;
uniform float uAmp;
uniform float uWaveSpeed;
uniform vec2 uCenter;
vec3 stormWave(vec2 p) {
  vec3 r = vec3(0.0);
  float ts = uTime * uWaveSpeed;
  float dist = length(p - uCenter);
  float ph, s, g, a;
${WAVES.map((w) => `  a = ${f(w.a)} * (1.0 - smoothstep(${f(30 + w.l * 3)}, ${f(60 + w.l * 6)}, dist));
  ph = ${f(w.kx)} * p.x + ${f(w.kz)} * p.y - ${f(w.w)} * ts + ${f(w.p)};
  s = 0.5 + 0.5 * sin(ph); g = 2.0 * a * s * cos(ph);
  r += vec3(a * (2.0 * s * s - 0.75), g * ${f(w.kx)}, g * ${f(w.kz)});`).join('\n')}
  return r * uAmp;
}
`;
