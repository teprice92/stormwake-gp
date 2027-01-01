import * as THREE from 'three';
import { TOYS, TOYS_GLSL, WAVE_GLSL } from './waves.js';
import { SKY_GLSL, FOAM_GLSL, FOG_GLSL, SHADOW_GLSL, OUTPUT_GLSL } from './glsl.js';

// Camera-following grid: ~1.1 m cells near the middle, growing to the horizon. Growth is gentle because the grid slides
// with the camera: where cells are coarse next to the waves the surface pops at every step, and from a high jump
// that part of the water is in plain view.
const CORE = 48, OUTER = 96, CELL = 1.1, GROW = 1.04;
// For leaving out what a camera can't see: bands across the grid, one draw call each, and tiles along a band. Both divide its 288 cells.
const BANDS = 8, TILES = 24, SEEN = new THREE.Frustum(), VIEW = new THREE.Matrix4(), BOX = new THREE.Box3();
function gridAxis() {
  const pos = [0];
  for (let i = 1, step = CELL; i <= CORE + OUTER; i++) { if (i > CORE) step *= GROW; pos.push(pos[i - 1] + step); }
  return [...pos.slice(1).reverse().map((v) => -v), ...pos];
}

/** Shore foam reaches this many metres out from the land. */
export const SHORE_REACH = 18;
const SHORE_RES = 512;
/** Bake 1 at the waterline .. 0 at SHORE_REACH from a list of blobs: {x, z, r, edge(angle)}. */
export function bakeShore(bounds, blobs, long = false) {
  // A square round a circuit. A sprint gets a box of its own shape, about 3 m to a cell.
  const half = bounds.r + 260, wide = long ? bounds.maxX - bounds.minX + 520 : half * 2, deep = long ? bounds.maxZ - bounds.minZ + 520 : half * 2, cell = long ? Math.max(3, wide / 4090, deep / 4090) : (half * 2) / SHORE_RES;
  const N = long ? Math.ceil(wide / cell) : SHORE_RES, K = long ? Math.ceil(deep / cell) : SHORE_RES, x0 = bounds.cx - (N * cell) / 2, z0 = bounds.cz - (K * cell) / 2;
  const data = new Uint8Array(N * K);
  for (const o of blobs) {
    const R = o.r + SHORE_REACH, lo = (v, a) => Math.max(0, Math.floor((v - R - a) / cell)), hi = (v, a, n) => Math.min(n - 1, Math.ceil((v + R - a) / cell));
    for (let j = lo(o.z, z0); j <= hi(o.z, z0, K); j++) for (let i = lo(o.x, x0); i <= hi(o.x, x0, N); i++) {
      const dx = x0 + (i + 0.5) * cell - o.x, dz = z0 + (j + 0.5) * cell - o.z, d = Math.hypot(dx, dz);
      if (d > R) continue;
      const v = 255 * (1 - Math.max(0, d - o.edge(Math.atan2(dz, dx))) / SHORE_REACH), k = j * N + i;
      if (v > data[k]) data[k] = Math.min(255, v);
    }
  }
  const t = new THREE.DataTexture(data, N, K, THREE.RedFormat); t.unpackAlignment = 1;
  t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return { texture: t, box: new THREE.Vector4(bounds.cx, bounds.cz, 1 / (N * cell), 1 / (K * cell)) };
}

export function createWater(uniforms) {
  const ax = gridAxis(), n = ax.length;
  const pos = new Float32Array(n * n * 3), idx = new Uint32Array((n - 1) * (n - 1) * 6);
  let q = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { pos[q++] = ax[i]; pos[q++] = 0; pos[q++] = ax[j]; }
  // Tile by tile, so that the tiles of one band which a camera can see are one run of the index: see WaterGrid.
  q = 0;
  const bw = (n - 1) / BANDS, tw = (n - 1) / TILES;
  for (let band = 0; band < BANDS; band++) for (let tile = 0; tile < TILES; tile++) for (let j = band * bw; j < (band + 1) * bw; j++) for (let i = tile * tw; i < (tile + 1) * tw; i++) {
    const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
    idx[q++] = a; idx[q++] = c; idx[q++] = b; idx[q++] = b; idx[q++] = c; idx[q++] = d;
  }
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      ${WAVE_GLSL}
      varying vec3 vW; varying vec2 vG; varying float vH;
      void main() {
        vec2 p = position.xz + uCenter;
        vec3 w = stormWave(p);
        vH = w.x - gLevel;
        // Far off, the cells are too big for a waterfall's edge. Tuck the grid under the sheet that terrain.js hangs there.
        w.x -= smoothstep(0.25, 0.6, length(gFall)) * clamp(length(p - uCenter) * 0.05 - 2.0, 0.0, 7.0);
        vW = vec3(p.x, w.x, p.y); vG = w.yz;
        gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform float uAmp; uniform vec3 uDeep; uniform vec3 uCrest; uniform float uFresnelMax; uniform sampler2D uNoise; uniform float uRain;
      uniform sampler2D uShore; uniform vec4 uShoreBox; // centre x, z and 1 / size either way
      ${SKY_GLSL} ${FOAM_GLSL} ${FOG_GLSL} ${SHADOW_GLSL} ${TOYS_GLSL}
      varying vec3 vW; varying vec2 vG; varying float vH;
      // Noise carried round by a whirlpool. The middle turns faster than the edge, so it would wind up without end: two layers take turns starting over.
      float whirl(vec2 q, float d, float turn, float phase) {
        float a = turn * phase * 5.5 / (0.35 + d), c = cos(a), s = sin(a); vec2 r = vec2(q.x * c + q.y * s, q.y * c - q.x * s);
        return texture2D(uNoise, r * 0.055 + phase * 0.13).b;
      }
      void main() {
        vec3 toEye = cameraPosition - vW; float dist = length(toEye); vec3 V = toEye / dist;
        vec4 n1 = texture2D(uNoise, vW.xz * 0.021 + uTime * vec2(0.011, 0.017));
        vec4 n2 = texture2D(uNoise, vW.zx * 0.074 + uTime * vec2(-0.021, 0.013));
        // Three layers of ripples, each turned another way, the finest only close by.
        vec2 g = vW.xz; float close = 1.0 - smoothstep(6.0, 34.0, dist), near = 1.0 - smoothstep(30.0, 150.0, dist);
        vec2 r1 = texture2D(uNoise, vec2(g.x * 0.8 + g.y * 0.6, g.y * 0.8 - g.x * 0.6) * 0.047 + uTime * vec2(-0.03, 0.008)).xy - 0.5;
        vec2 r2 = texture2D(uNoise, vec2(g.x * 0.94 - g.y * 0.34, g.y * 0.94 + g.x * 0.34) * 0.15 + uTime * vec2(-0.075, -0.02)).xy - 0.5;
        vec4 n3 = texture2D(uNoise, vec2(g.x * 0.36 + g.y * 0.93, g.y * 0.36 - g.x * 0.93) * 0.37 + uTime * vec2(-0.16, 0.05)); vec2 r3 = n3.xy - 0.5;
        vec2 d = (r1 * 0.46 + r2 * 0.36 * (0.35 + 0.65 * near) + r3 * 0.3 * close) * (0.5 + 0.8 * n1.a);
        d *= 1.0 / (1.0 + dist * 0.008);
        // Rain: the surface goes dull and rough, and close by every drop leaves a ring.
        float pock = 0.0;
        if (uRain > 0.01) {
          d *= 1.0 + 0.5 * uRain;
          if (dist < 55.0) {
            vec2 q = vW.xz * 2.1, id = floor(q); float h = fract(sin(dot(id, vec2(12.9898, 78.233))) * 43758.5453), age = fract(uTime * 1.6 + h * 7.0);
            vec2 o = fract(q) - 0.5 - (vec2(h, fract(h * 17.0)) - 0.5) * 0.5; float r = length(o), at = r - age * 0.42;
            pock = smoothstep(0.07, 0.0, abs(at)) * (1.0 - age) * step(fract(h * 31.0), uRain) * (1.0 - dist / 55.0);
            d += o / (r + 0.01) * pock * sign(at) * 0.55;
          }
        }
        // Whirlpools: how much of this spot is foam, and how deep into the throat it lies. Wave machines: warning paint and breaking crests.
        float froth = 0.0, throat = 0.0, paint = 0.0, face = 0.0;
        for (int i = 0; i < ${TOYS}; i++) {
          if (i >= uToys.x) break;
          vec2 q = vW.xz - uPools[i].xy; float r = uPools[i].z, e = length(q) / r; if (e > 1.12) continue;
          float turn = uTurn[i], way = sign(turn), p1 = fract(uTime * 0.22), p2 = fract(p1 + 0.5);
          float n = mix(whirl(q, e, way * 1.4, p1), whirl(q, e, way * 1.4, p2), abs(p1 * 2.0 - 1.0));
          float a = atan(q.y, q.x) - way * uTime * (0.9 + abs(turn)), inside = 1.0 - smoothstep(0.9, 1.08, e + (n - 0.5) * 0.25);
          float arm = 0.5 + 0.5 * sin(3.0 * a + way * 7.0 * log(e + 0.1) + (n - 0.5) * 2.6), thin = 0.5 + 0.5 * sin(8.0 * a + way * 15.0 * log(e + 0.1) + n * 5.0);
          float f = smoothstep(0.62, 0.98, arm * 0.72 + n * 0.42) * mix(0.55, 1.0, smoothstep(0.1, 0.55, e)) + 0.4 * smoothstep(0.75, 1.0, thin) * smoothstep(0.4, 0.62, n);
          f = max(f, smoothstep(0.14, 0.05, abs(e - 0.95 + (n - 0.5) * 0.12)) * smoothstep(0.36, 0.56, n));          // a broken ring marks the edge
          f = max(f * smoothstep(0.08, 0.3, e), smoothstep(0.07, 0.01, e) * 0.6);
          froth = max(froth, f * inside); throat = max(throat, inside * smoothstep(0.72, 0.12, e));
          vec2 along = vec2(-q.y, q.x) / (e * r + 0.5) * way; d += (along * cos(3.0 * a + way * 7.0 * log(e + 0.1)) * 0.3 + along * (n - 0.5) * 0.5) * inside;
        }
        for (int i = 0; i < ${TOYS}; i++) {
          if (i >= uToys.y) break;
          vec2 q = laneAt(i, vW.xz); float x = abs(q.x), y = abs(q.y); if (x > 1.0 || y > 1.06) continue;
          vec4 w = uLaneWave[i]; float u = q.x * uLaneSize[i].x, ends = 1.0 - smoothstep(0.86, 1.0, x);
          // Always a faint dashed edge. With the warning, chevrons run up the lane, faster and brighter towards the wave.
          float rail = smoothstep(0.075, 0.03, abs(y - 0.96)) * step(0.45, fract(u * 0.14 - uTime * 0.4 * step(0.001, w.z))), run = fract((u - y * uLaneSize[i].y * 0.75) / 11.0 - uTime * 2.2);
          paint = max(paint, ends * max(rail * (0.16 + 0.84 * max(w.z, w.x / max(w.w, 0.01))), w.z * smoothstep(0.0, 0.12, run) * smoothstep(0.42, 0.3, run) * smoothstep(0.92, 0.84, y) * 0.8));
          float crest = 0.5 + 0.5 * cos(uLaneSize[i].w * u - w.y), up = w.x / 3.0 * ends * (1.0 - smoothstep(0.8, 1.0, y));
          float ahead = 0.5 + 0.5 * sin(uLaneSize[i].w * u - w.y);
          froth = max(froth, smoothstep(0.0, 0.5, up) * (smoothstep(0.86, 0.99, crest + (n2.b - 0.5) * 0.16) + 0.75 * smoothstep(0.5, 0.74, n2.b * 0.5 + n1.b * 0.5) * smoothstep(0.35, 0.9, crest) * (1.0 - 0.6 * ahead)));
          face = max(face, up * smoothstep(0.25, 0.8, crest) * ahead);
        }
        vec3 N = normalize(vec3(-vG.x * 1.2 + d.x, 1.0, -vG.y * 1.2 + d.y));
        float ndv = max(dot(N, V), 0.0);
        float fres = min(0.03 + 0.97 * pow(1.0 - ndv, 5.0), uFresnelMax);
        vec3 R = reflect(-V, N); R.y = abs(R.y) + 0.05 + 0.1 * smoothstep(40.0, 400.0, dist); R = normalize(R);
        vec3 refl = skyGradient(R);
        float rs = max(dot(R, uSunDir), 0.0);
        float sun = stormShadow(vW);
        refl += uSunColor * sun * (pow(rs, 420.0) * 7.0 + pow(rs, 70.0) * 0.6);
        // Glitter: tiny facets that catch the sun for an instant, inside a wide cone around its reflection.
        vec3 Ng = normalize(N + vec3(r3.x + r2.y, 0.0, r3.y + r2.x) * 1.1);
        float rg = max(dot(reflect(-V, Ng), uSunDir), 0.0);
        float px = max(length(dFdx(vW.xz)), length(dFdy(vW.xz)));   // fade before facets shrink below a pixel
        float glint = pow(rg, 600.0) / (1.0 + px * px * 6.0) * smoothstep(0.5, 0.64, n3.b * 0.5 + n2.b * 0.5) * pow(rs, 5.0) * sun / (1.0 + dist * 0.004);
        float hh = min(vH / uAmp, 1.35);                              // about -0.75 .. 1.25
        float lit = 0.55 + 0.45 * max(dot(N, uSunDir), 0.0) * sun; lit *= mix(0.62, 1.0, sun);
        // Distance to the nearest shoreline in metres, baked per track.
        vec2 suv = (vW.xz - uShoreBox.xy) * uShoreBox.zw + 0.5;
        float shoreIn = step(0.0, min(min(suv.x, suv.y), min(1.0 - suv.x, 1.0 - suv.y)));
        float shore = (1.0 - texture2D(uShore, suv).r * shoreIn) * SHORE_REACH;
        vec3 body = mix(uDeep, uCrest, clamp(0.28 + hh * 0.42 + (n1.a - 0.5) * 0.5, 0.0, 1.0)) * lit;
        // Light bleeding through crests when looking towards the sun.
        float thru = pow(max(dot(-V, normalize(uSunDir * vec3(1.0, 0.2, 1.0))), 0.0), 3.0);
        body += uCrest * thru * smoothstep(0.0, 1.0, hh) * 1.1 * sun;
        body *= 1.0 + dot(d, vec2(0.5, 0.35)) * 0.9;                                  // ripples shade the water under them too
        body = mix(body, uCrest * lit * 1.05, 0.6 * smoothstep(14.0, 0.0, shore));   // shallows
        body = mix(body, uDeep * lit * 0.32, throat * 0.94);                         // the throat swallows the light
        body = mix(body, uCrest * 1.25 * lit + uSunColor * thru * 0.35 * sun, clamp(face * 1.5, 0.0, 0.8));          // light through the face of a machine's wave
        vec3 col = mix(body, refl, fres * (1.0 - 0.7 * throat));
        col += uSunColor * glint * 16.0 * mix(1.0, 0.5, uNight);
        // Whitecaps: a dense lip at the crest and a web of bubbles trailing behind it; stronger in rough seas.
        float slope = length(vG), sea = clamp(uAmp * 0.8, 0.12, 0.9);
        float cap = smoothstep(0.5, 1.2, hh + (n1.b - 0.5) * 1.5) * smoothstep(0.03, 0.2, slope + uAmp * 0.03);
        float foam = lather(g + d * 2.0, cap * (0.35 + 0.6 * sea)) * sea / (1.0 + dist * 0.004);
        // Surf: a churning edge on the land plus sets of ragged lines rolling in towards it.
        float ragged = shore + (n2.b - 0.5) * 5.0 + (n1.b - 0.5) * 5.0;
        float sets = pow(0.5 + 0.5 * sin(ragged * 1.05 + uTime * 1.15), 5.0) * smoothstep(11.0, 2.0, shore);
        float wash = smoothstep(3.4, 0.4, ragged + sin(uTime * 0.8 + vW.x * 0.07) * 0.9);
        float surf = lather(g, max(wash, sets * 0.75)) / (1.0 + dist * 0.003);
        foam = max(max(foam, surf * 0.9), pock * 0.18);
        foam = max(foam, froth * 0.92 / (1.0 + dist * 0.0016));
        vec3 foamCol = mix(vec3(0.92), uFogColor, 0.25) * mix(1.0, 0.4, uNight) * mix(0.62, 1.0, sun);
        col = mix(col, foamCol, foam);
        col = mix(col, vec3(1.0, 0.56, 0.06) * mix(1.15, 1.9, uNight), paint * 0.72);
        col = mix(col, uFogColor, fogAmount(dist));
        gl_FragColor = vec4(col, 1.0);
        ${OUTPUT_GLSL}
      }`,
  });
  mat.defines = { SHORE_REACH: SHORE_REACH.toFixed(1) };
  return new WaterGrid(new THREE.BufferAttribute(pos, 3), new THREE.BufferAttribute(idx, 1), mat, ax);
}

/** The grid as a few bands that share its points. Before each view `clip` leaves out the tiles that camera can't see, which are never rasterised
 *  but would still go through the wave shader: more than half of the grid lies beside and behind the camera. What is on screen stays the same to the pixel. */
class WaterGrid extends THREE.Group {
  constructor(points, index, material, axis) {
    super(); this.axis = axis; this.cells = index.count / (BANDS * TILES);
    for (let b = 0; b < BANDS; b++) {
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', points); geo.setIndex(index); geo.setDrawRange(b * TILES * this.cells, TILES * this.cells);
      const mesh = new THREE.Mesh(geo, material); mesh.frustumCulled = false; mesh.renderOrder = 0; this.add(mesh);
    }
  }

  /** `cx`, `cz`: where the middle of the grid is (uCenter). `low`, `high`: nothing of the water is outside these heights. */
  clip(cam, cx, cz, low, high) {
    const { axis, cells } = this, bw = (axis.length - 1) / BANDS, tw = (axis.length - 1) / TILES;
    SEEN.setFromProjectionMatrix(VIEW.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    this.children.forEach((mesh, b) => {
      let from = TILES, to = -1; BOX.min.y = low; BOX.max.y = high; BOX.min.z = cz + axis[b * bw]; BOX.max.z = cz + axis[(b + 1) * bw];
      for (let t = 0; t < TILES; t++) { BOX.min.x = cx + axis[t * tw]; BOX.max.x = cx + axis[(t + 1) * tw]; if (SEEN.intersectsBox(BOX)) { from = Math.min(from, t); to = t; } }
      mesh.visible = to >= 0; if (to >= 0) mesh.geometry.setDrawRange((b * TILES + from) * cells, (to - from + 1) * cells);
    });
  }
}

/** Material for flat geometry that hugs the waves (wakes, shadows, foam rings).
 *  `raise` is extra height, for swell. Geometry supplies xz positions; `body` sets col/alpha from vUv, vA, noise. */
export function hugMaterial(uniforms, { body, lift = 0.07, extra = {}, head = '', vertex = '', raise = '0.0', blending = THREE.NormalBlending }) {
  const u = { ...uniforms };
  for (const k in extra) u[k] = { value: extra[k] };
  return new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending,
    polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6,
    vertexShader: /* glsl */ `
      ${WAVE_GLSL}
      attribute float aAlpha;
      ${head}
      varying vec3 vW; varying vec2 vUv; varying float vA;
      void main() {
        vUv = uv; vA = aAlpha;
        vec4 w = modelMatrix * vec4(position, 1.0);
        ${vertex}
        float d = length(cameraPosition.xz - w.xz);
        w.y = stormWave(w.xz).x + ${lift.toFixed(3)} + d * 0.0025 + ${raise};
        vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform sampler2D uNoise; uniform vec3 uCrest;
      ${Object.entries(extra).map(([k, v]) => `uniform ${v?.isColor ? 'vec3' : 'float'} ${k};`).join('\n')}
      ${SKY_GLSL} ${FOAM_GLSL} ${FOG_GLSL} ${SHADOW_GLSL}
      varying vec3 vW; varying vec2 vUv; varying float vA;
      void main() {
        vec3 col = vec3(1.0); float alpha = vA, sun = stormShadow(vW);
        vec4 noise = texture2D(uNoise, vW.xz * 0.11);
        vec4 noise2 = texture2D(uNoise, vW.xz * 0.037 + uTime * 0.01);
        ${body}
        alpha *= 1.0 - fogAmount(length(cameraPosition - vW));
        if (alpha < 0.004) discard;
        gl_FragColor = vec4(col, alpha);
        ${OUTPUT_GLSL}
      }`,
  });
}
