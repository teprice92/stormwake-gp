import * as THREE from 'three';
import { WAVE_GLSL } from './waves.js';
import { SKY_GLSL, FOG_GLSL, OUTPUT_GLSL } from './glsl.js';

// Camera-following grid: ~1.1 m cells near the middle, growing to the horizon.
const CORE = 48, OUTER = 60, CELL = 1.1, GROW = 1.075;
function gridAxis() {
  const pos = [0];
  for (let i = 1, step = CELL; i <= CORE + OUTER; i++) { if (i > CORE) step *= GROW; pos.push(pos[i - 1] + step); }
  return [...pos.slice(1).reverse().map((v) => -v), ...pos];
}

export function createWater(uniforms) {
  const ax = gridAxis(), n = ax.length;
  const pos = new Float32Array(n * n * 3), idx = new Uint32Array((n - 1) * (n - 1) * 6);
  let q = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { pos[q++] = ax[i]; pos[q++] = 0; pos[q++] = ax[j]; }
  q = 0;
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
    const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
    idx[q++] = a; idx[q++] = c; idx[q++] = b; idx[q++] = b; idx[q++] = c; idx[q++] = d;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      ${WAVE_GLSL}
      varying vec3 vW; varying vec2 vG;
      void main() {
        vec2 p = position.xz + uCenter;
        vec3 w = stormWave(p);
        vW = vec3(p.x, w.x, p.y); vG = w.yz;
        gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform float uAmp; uniform vec3 uDeep; uniform vec3 uCrest; uniform float uFresnelMax; uniform sampler2D uNoise;
      ${SKY_GLSL} ${FOG_GLSL}
      varying vec3 vW; varying vec2 vG;
      void main() {
        vec3 toEye = cameraPosition - vW; float dist = length(toEye); vec3 V = toEye / dist;
        vec4 n1 = texture2D(uNoise, vW.xz * 0.021 + uTime * vec2(0.011, 0.017));
        vec4 n2 = texture2D(uNoise, vW.zx * 0.074 + uTime * vec2(-0.021, 0.013));
        vec2 d = (n1.xy - 0.5) * 0.3 + (n2.xy - 0.5) * 0.34;
        d *= 1.0 / (1.0 + dist * 0.006);
        vec3 N = normalize(vec3(-vG.x * 1.2 + d.x, 1.0, -vG.y * 1.2 + d.y));
        float ndv = max(dot(N, V), 0.0);
        float fres = min(0.03 + 0.97 * pow(1.0 - ndv, 5.0), uFresnelMax);
        vec3 R = reflect(-V, N); R.y = abs(R.y) + 0.06; R = normalize(R);
        vec3 refl = skyGradient(R);
        float rs = max(dot(R, uSunDir), 0.0);
        refl += uSunColor * (pow(rs, 420.0) * 9.0 + pow(rs, 70.0) * 0.7);
        float hh = vW.y / uAmp;                                  // about -0.75 .. 1.25
        float lit = 0.55 + 0.45 * max(dot(N, uSunDir), 0.0);
        vec3 body = mix(uDeep, uCrest, clamp(0.28 + hh * 0.42 + (n1.a - 0.5) * 0.5, 0.0, 1.0)) * lit;
        // Light bleeding through crests when looking towards the sun.
        float thru = pow(max(dot(-V, normalize(uSunDir * vec3(1.0, 0.2, 1.0))), 0.0), 3.0);
        body += uCrest * thru * smoothstep(0.0, 1.0, hh) * 0.9;
        vec3 col = mix(body, refl, fres);
        // Whitecaps, broken up by noise; stronger in rough seas.
        float slope = length(vG);
        float cap = smoothstep(0.35, 1.05, hh + (n1.b - 0.5) * 1.6) * smoothstep(0.03, 0.2, slope + uAmp * 0.03);
        float lace = smoothstep(0.5, 0.72, n2.b * 0.6 + n1.b * 0.5);
        float foam = cap * lace * clamp(uAmp * 0.8, 0.12, 0.85) / (1.0 + dist * 0.004);
        col = mix(col, mix(vec3(0.95), uFogColor, 0.25) * mix(1.0, 0.5, uNight), foam);
        col = mix(col, uFogColor, fogAmount(dist));
        gl_FragColor = vec4(col, 1.0);
        ${OUTPUT_GLSL}
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 0;
  return mesh;
}

/** Material for flat geometry that hugs the waves (wakes, shadows, foam rings).
 *  Geometry supplies xz positions; `body` sets col/alpha from vUv, vA, noise. */
export function hugMaterial(uniforms, { body, lift = 0.07, extra = {}, head = '', vertex = '', blending = THREE.NormalBlending }) {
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
        w.y = stormWave(w.xz).x + ${lift.toFixed(3)} + d * 0.0025;
        vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform sampler2D uNoise;
      ${Object.entries(extra).map(([k, v]) => `uniform ${v?.isColor ? 'vec3' : 'float'} ${k};`).join('\n')}
      ${SKY_GLSL} ${FOG_GLSL}
      varying vec3 vW; varying vec2 vUv; varying float vA;
      void main() {
        vec3 col = vec3(1.0); float alpha = vA;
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
