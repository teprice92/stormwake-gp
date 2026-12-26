import * as THREE from 'three';
import { rng } from './util.js';

// Sky colour as a function of direction. Used by the dome and by water reflections.
export const SKY_GLSL = /* glsl */ `
uniform vec3 uSkyTop;
uniform vec3 uSkyMid;
uniform vec3 uFogColor;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform float uNight;
uniform float uFlash;              // lightning, 0..1
uniform vec2 uBolt;                // which way it struck, and its shape
vec3 skyGradient(vec3 d) {
  float h = max(d.y, 0.0);
  vec3 c = mix(uFogColor, uSkyMid, smoothstep(0.0, 0.28, h));
  c = mix(c, uSkyTop, smoothstep(0.18, 0.95, h));
  float s = max(dot(d, uSunDir), 0.0);
  c += uSunColor * (0.22 * pow(s, 6.0) + 0.35 * pow(s, 48.0)) * mix(1.0, 0.45, uNight);
  if (uFlash > 0.0) c += vec3(0.5, 0.6, 0.85) * uFlash * (0.35 + 0.65 * pow(max(dot(d.xz, vec2(sin(uBolt.x), cos(uBolt.x))), 0.0), 3.0)) * mix(1.0, 0.6, uNight);
  return c;
}
`;
export const FOG_GLSL = /* glsl */ `
uniform float uFogDensity;
float fogAmount(float d) { return 1.0 - exp(-uFogDensity * uFogDensity * d * d); }
`;
// Sun shadows for our own shaders. World.aim() keeps the uniforms in step with the
// DirectionalLight; three's built-in materials read the same map.
export const SHADOW_GLSL = /* glsl */ `
#include <packing>
uniform sampler2D uShadowMap;
uniform mat4 uShadowMat;
uniform float uShadowOn;
uniform float uShadowTexel;
float stormShadow(vec3 p) {
  if (uShadowOn < 0.5) return 1.0;
  vec3 c = (uShadowMat * vec4(p, 1.0)).xyz;
  vec2 e = abs(c.xy - 0.5) * 2.0;
  float edge = 1.0 - smoothstep(0.8, 0.98, max(e.x, e.y));
  if (edge <= 0.0 || c.z >= 1.0) return 1.0;
  // Nine taps with smooth (quadratic) weights. Equal weights leave texel-sized steps, plain to see
  // when a boat is in the air and its shadow lies alone on the water.
  vec2 uv = c.xy / uShadowTexel, cell = floor(uv), f = uv - cell - 0.5;
  vec2 wa = 0.5 * (0.5 - f) * (0.5 - f), wb = 0.75 - f * f, wc = 0.5 * (0.5 + f) * (0.5 + f);
  float z = c.z - 0.0012, s = 0.0;
  for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) {
    vec2 w = vec2(i < 0 ? wa.x : i > 0 ? wc.x : wb.x, j < 0 ? wa.y : j > 0 ? wc.y : wb.y);
    s += w.x * w.y * step(z, unpackRGBAToDepth(texture2D(uShadowMap, (cell + 0.5 + vec2(float(i), float(j))) * uShadowTexel)));
  }
  return mix(1.0, s, edge);
}
`;
export const OUTPUT_GLSL = '#include <tonemapping_fragment>\n#include <colorspace_fragment>';

/** Foam that dissolves the way foam does: solid where there is plenty, thinning to a web of bubbles, then gone. `cover` 0..1. */
export const FOAM_GLSL = /* glsl */ `
uniform sampler2D uFoam;
float lather(vec2 p, float cover) {
  float t = texture2D(uFoam, p * 0.085).r * 0.6 + texture2D(uFoam, p.yx * 0.27 + 0.37).g * 0.4;
  return smoothstep(1.0 - cover, 1.32 - cover, t + 0.06) * smoothstep(0.0, 0.12, cover);
}
`;
/** Tileable foam: r = a web of cell walls, g = the same at half the size with grain, b = billows. */
export function makeFoamTexture(size = 256) {
  const r = rng(41), data = new Uint8Array(size * size * 4);
  const web = (cells) => {
    const px = Float32Array.from({ length: cells * cells }, r), py = Float32Array.from({ length: cells * cells }, r), k = cells / size;
    return (x, y) => {
      const u = x * k, v = y * k, i = Math.floor(u), j = Math.floor(v); let a = 9, b = 9;
      for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) {
        const c = ((j + q + cells) % cells) * cells + ((i + p + cells) % cells), dx = i + p + px[c] - u, dy = j + q + py[c] - v, d = Math.sqrt(dx * dx + dy * dy);
        if (d < a) { b = a; a = d; } else if (d < b) b = d;
      }
      return [b - a, a];
    };
  };
  const big = web(9), small = web(21), tiny = web(44);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = (y * size + x) * 4, [w1, c1] = big(x, y), [w2, c2] = small(x, y), [w3] = tiny(x, y), wall = (w, s) => Math.max(0, 1 - w / s);
    data[i] = 255 * Math.min(1, 0.55 * wall(w1, 0.5) + 0.35 * wall(w2, 0.55) + 0.18 * wall(w3, 0.6));
    data[i + 1] = 255 * Math.min(1, 0.6 * wall(w2, 0.5) + 0.42 * wall(w3, 0.55));
    data[i + 2] = 255 * Math.min(1, 0.6 * (1 - c1) + 0.4 * (1 - c2)); data[i + 3] = 255;
  }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

/** Tileable texture: rg = slope of wind ripples, b = fine foam noise, a = soft noise. */
export function makeNoiseTexture(size = 256) {
  const r = rng(77);
  const octave = (cells) => {
    const g = Float32Array.from({ length: cells * cells }, r);
    const s = (t) => t * t * (3 - 2 * t);
    return (u, v) => {
      const x = u * cells, y = v * cells, xi = Math.floor(x), yi = Math.floor(y), fx = s(x - xi), fy = s(y - yi);
      const q = (a, b) => g[(((b % cells) + cells) % cells) * cells + (((a % cells) + cells) % cells)];
      return (q(xi, yi) * (1 - fx) + q(xi + 1, yi) * fx) * (1 - fy) + (q(xi, yi + 1) * (1 - fx) + q(xi + 1, yi + 1) * fx) * fy;
    };
  };
  const mk = (list) => { const o = list.map(([c, a]) => [octave(c), a]); return (u, v) => o.reduce((q, [f, a]) => q + f(u, v) * a, 0); };
  // Ripples: a few dozen sine waves, most of them running with the wind, as slopes. Whole waves per tile, so that it repeats.
  const N = size, wave = Float32Array.from({ length: 1024 }, (_, i) => Math.cos((i / 1024) * Math.PI * 2)), sx = new Float32Array(N * N), sy = new Float32Array(N * N);
  let power = 0;
  for (let w = 0; w < 56; w++) {
    const k = 2.2 * 19 ** (w / 55), a = (r() + r() + r() - 1.5) * 1.5, kx = Math.round(k * Math.cos(a)) || 1, ky = Math.round(k * Math.sin(a)), l = Math.hypot(kx, ky), amp = l ** -0.3, ph = Math.floor(r() * 1024), step = 1024 / N;
    power += amp * amp;
    for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) { const c = wave[((kx * x + ky * y) * step + ph) & 1023] * amp; sx[i] += (c * kx) / l; sy[i] += (c * ky) / l; }
  }
  const gain = 0.2 / Math.sqrt(power / 2);
  const foam = mk([[16, 0.4], [32, 0.3], [64, 0.2], [128, 0.1]]);
  const soft = mk([[4, 0.5], [8, 0.27], [16, 0.14], [32, 0.09]]);
  const data = new Uint8Array(size * size * 4);
  const e = 1 / size;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x * e, v = y * e, i = (y * size + x) * 4;
    data[i] = Math.max(0, Math.min(255, 127.5 + sx[y * size + x] * gain * 255));
    data[i + 1] = Math.max(0, Math.min(255, 127.5 + sy[y * size + x] * gain * 255));
    data[i + 2] = foam(u, v) * 255;
    data[i + 3] = soft(u, v) * 255;
  }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

export function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

/** Shadow-pass material that never takes a colour map. Three's shared one remembers the last caster's map and re-uploads it
 *  after that map was disposed, leaking a texture per track change. None of our casters are cut-outs, so none needs it. */
export function plainDepth(side = THREE.FrontSide) {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side });
  Object.defineProperty(m, 'map', { get: () => null, set: () => {} });
  return m;
}
/** Fades light shafts out next to the lens. A camera flying through one would otherwise have it fill the screen. */
export const softNear = (near, far) => (m) => {
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vEye;').replace('#include <project_vertex>', '#include <project_vertex>\nvEye = mvPosition.xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vEye;')
      .replace('#include <opaque_fragment>', `diffuseColor.a *= smoothstep(${near.toFixed(1)}, ${far.toFixed(1)}, length(vEye));\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `soft-near-${near}-${far}`;
  return m;
};
/** Shrinks instanced props away as the lens reaches them, instead of slicing them open on the near plane. */
export const shyInstances = (near, far) => (m) => {
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      transformed *= smoothstep(${near.toFixed(1)}, ${far.toFixed(1)}, distance(cameraPosition, (modelMatrix * instanceMatrix[3]).xyz));`);
  };
  m.customProgramCacheKey = () => `shy-${near}-${far}`;
  return m;
};
