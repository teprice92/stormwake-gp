import * as THREE from 'three';
import { TILE } from './models.js';

// Ground cover and rock for everything the courses are made of: colours come from the vertices, detail from the shared noise texture.

/** Average normals and colours where corners meet, but keep edges sharper than `sharp` (a cosine). Works on loose triangles. */
export function soften(geo, sharp = 0.35) {
  const p = geo.attributes.position.array, c = geo.attributes.color?.array, n = new Float32Array(p.length), at = new Map(), own = new Float32Array(p.length / 3);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), f = new THREE.Vector3();
  for (let i = 0; i < p.length; i += 9) {
    f.crossVectors(a.set(p[i + 3] - p[i], p[i + 4] - p[i + 1], p[i + 5] - p[i + 2]), b.set(p[i + 6] - p[i], p[i + 7] - p[i + 1], p[i + 8] - p[i + 2])); const l = f.length() || 1;
    for (let k = 0; k < 3; k++) {
      const v = i + k * 3, key = ((Math.round(p[v] * 20) + 262144) * 8192 + Math.round(p[v + 1] * 20) + 4096) * 524288 + Math.round(p[v + 2] * 20) + 262144;      // as one number: 13 km and 200 m either way, and far quicker than a string
      n[v] = f.x / l; n[v + 1] = f.y / l; n[v + 2] = f.z / l; own[v / 3] = l; if (!at.has(key)) at.set(key, []); at.get(key).push(v);
    }
  }
  const N = new Float32Array(p.length), K = c && new Float32Array(p.length);
  for (const list of at.values()) for (const v of list) {
    let x = 0, y = 0, z = 0, r = 0, g = 0, q = 0, w = 0;
    for (const u of list) {
      if (n[u] * n[v] + n[u + 1] * n[v + 1] + n[u + 2] * n[v + 2] < sharp) continue; const s = own[u / 3];
      x += n[u] * s; y += n[u + 1] * s; z += n[u + 2] * s; if (c) { r += c[u] * s; g += c[u + 1] * s; q += c[u + 2] * s; } w += s;
    }
    const l = Math.hypot(x, y, z) || 1; N[v] = x / l; N[v + 1] = y / l; N[v + 2] = z / l; if (K) { K[v] = r / w; K[v + 1] = g / w; K[v + 2] = q / w; }
  }
  geo.setAttribute('normal', new THREE.BufferAttribute(N, 3)); if (K) geo.setAttribute('color', new THREE.BufferAttribute(K, 3));
  return geo;
}

/** Loose triangles, sorted into squares of the map `size` metres wide, one geometry each, so that what is out of sight can be left out. */
export function inSquares(geo, size) {
  const names = Object.keys(geo.attributes), p = geo.attributes.position.array, by = new Map();
  for (let i = 0; i < p.length; i += 9) { const k = `${Math.floor(p[i] / size)},${Math.floor(p[i + 2] / size)}`; if (!by.has(k)) by.set(k, []); by.get(k).push(i); }
  return [...by.values()].map((list) => {
    const part = new THREE.BufferGeometry();
    for (const n of names) { const from = geo.attributes[n].array, to = new Float32Array(list.length * 9); list.forEach((at, i) => to.set(from.subarray(at, at + 9), i * 9)); part.setAttribute(n, new THREE.BufferAttribute(to, 3)); }
    part.computeBoundingSphere(); return part;
  });
}

/** Rock, sand and grass with grain, strata on the steep parts, a wet band at the waterline and the last light on the heights.
 *  `strata` 0..1: how strongly the rock is banded. */
export function landMaterial(world, { strata = 0.6, grain = 1, roughness = 0.95 } = {}) {
  const u = world.uniforms, d = world.direction, own = { uLit: { value: new THREE.Color(d?.highlight || '#ffffff') }, uDusk: { value: new THREE.Color(d?.shadow || '#30404c') }, uStrata: { value: strata }, uGrain: { value: grain }, uToned: { value: d ? 1 : 0 } };
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, own, { uRock: TILE.rock, uGround: TILE.ground, uNoise: u.uNoise, uSunDir: u.uSunDir, uNight: u.uNight });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLand; varying vec3 vUpN;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 lw = vec4(position, 1.0); vec3 ln = normal;
        #ifdef USE_INSTANCING
          lw = instanceMatrix * lw; ln = mat3(instanceMatrix) * ln;
        #endif
        vLand = (modelMatrix * lw).xyz; vUpN = mat3(modelMatrix) * ln;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLand; varying vec3 vUpN; uniform sampler2D uNoise; uniform sampler2D uRock; uniform sampler2D uGround; uniform vec3 uLit; uniform vec3 uDusk; uniform vec3 uSunDir; uniform float uNight; uniform float uStrata; uniform float uGrain; uniform float uToned;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 wn = normalize(vUpN); float steep = smoothstep(0.35, 0.75, 1.0 - abs(wn.y)), far = smoothstep(60.0, 320.0, length(cameraPosition - vLand));
        vec2 wall = vec2((vLand.x + vLand.z) * 0.7 + (vLand.x - vLand.z) * 0.2, vLand.y);
        float big = texture2D(uNoise, vLand.xz * 0.012).a, mid = texture2D(uNoise, vLand.xz * 0.07).b, fine = texture2D(uNoise, vLand.xz * 0.33).b;
        float bands = texture2D(uNoise, vec2(wall.x * 0.004, wall.y * 0.055 + big * 0.12)).b, cracks = texture2D(uNoise, vec2(wall.x * 0.09, wall.y * 0.022)).b;
        float ground = 1.0 + ((big - 0.5) * 0.9 + (mid - 0.5) * 0.8 + (fine - 0.5) * 1.1 * (1.0 - far)) * uGrain;
        float rock = 1.0 + ((bands - 0.5) * 3.0 * uStrata + (cracks - 0.5) * 1.3 + (texture2D(uNoise, wall * 0.21).b - 0.5) * 0.7 * (1.0 - far)) * uGrain;
        diffuseColor.rgb *= clamp(mix(ground, rock, steep), 0.35, 1.7);
        // Slots: plain grey until a generated texture is in, which changes nothing.
        diffuseColor.rgb *= 0.5 + mix(texture2D(uGround, vLand.xz * 0.09).g, texture2D(uRock, wall * 0.07).g, steep) * 0.996;
        // Growth thins out in patches, and the tide leaves a dark, wet foot.
        float wet = smoothstep(1.5 + mid * 1.2, 0.1, vLand.y);
        diffuseColor.rgb *= mix(1.0, 0.5, wet * 0.85);
        float up = smoothstep(4.0, 34.0, vLand.y) * uToned;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * uDusk * 2.6, 0.32 * uToned * smoothstep(0.2, -0.5, dot(wn, uSunDir)));`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.32, wet);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec3 bump = vec3(texture2D(uNoise, vLand.xz * 0.045).x - 0.5, (cracks - 0.5) * 0.6, texture2D(uNoise, vLand.zx * 0.045 + 0.3).y - 0.5) * 1.5 * uGrain * (1.0 - 0.6 * far);
        bump += (vec3(fine, mid, bands) - 0.5) * 0.7 * uGrain * (1.0 - far);
        normal = normalize(normal + (viewMatrix * vec4(bump, 0.0)).xyz);`)
      .replace('#include <opaque_fragment>', `outgoingLight += uLit * diffuseColor.rgb * up * pow(saturate(dot(wn, uSunDir) * 0.6 + 0.4), 3.0) * mix(0.75, 0.3, uNight);
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'stormwake-land';
  return m;
}
