import * as THREE from 'three';
import { SKY_GLSL, OUTPUT_GLSL } from './glsl.js';

export function createSky(uniforms) {
  const mat = new THREE.ShaderMaterial({
    uniforms, side: THREE.BackSide, depthWrite: false, depthTest: false,
    vertexShader: /* glsl */ `
      varying vec3 vD;
      void main() {
        vD = position;
        vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform sampler2D uNoise; uniform float uClouds; uniform float uRain;
      ${SKY_GLSL}
      varying vec3 vD;
      float hash(vec3 p) { p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float jag(float y) { float i = floor(y), f = fract(y); return mix(hash(vec3(i, uBolt.y * 90.0, 1.0)), hash(vec3(i + 1.0, uBolt.y * 90.0, 1.0)), f) - 0.5; }
      void main() {
        vec3 d = normalize(vD);
        vec3 c = skyGradient(d);
        float s = max(dot(d, uSunDir), 0.0);
        // Stars.
        if (uNight > 0.5 && d.y > 0.02) {
          vec3 q = d * 160.0; vec3 id = floor(q);
          float st = step(0.9965, hash(id)) * smoothstep(0.5, 0.1, length(fract(q) - 0.5));
          c += st * smoothstep(0.02, 0.35, d.y) * (0.6 + 0.4 * sin(uTime * 2.0 + hash(id + 3.0) * 40.0));
        }
        // Sun or moon disc.
        c += uSunColor * smoothstep(0.99935, 0.9997, s) * mix(5.0, 2.2, uNight) * (1.0 - smoothstep(0.05, 0.6, uRain));      // rain clouds cover it
        // Two layers of drifting cloud projected on a plane.
        if (d.y > 0.0) {
          vec2 p = d.xz / (d.y + 0.12);
          float a = texture2D(uNoise, p * 0.055 + uTime * 0.0011).a;
          float b = texture2D(uNoise, p * vec2(0.13, 0.21) - uTime * 0.0017).b;
          float cl = smoothstep(0.62 - uClouds * 0.25, 0.86, a * 0.78 + b * 0.36) * smoothstep(0.02, 0.2, d.y);
          vec3 lit = mix(uSkyMid * 0.55 + uFogColor * 0.35, uFogColor + uSunColor * 0.5, 0.35 + 0.65 * pow(s, 3.0));
          c = mix(c, lit, cl * mix(0.75, 0.3, uNight));
        }
        // A bolt from the clouds to the horizon, over the top of everything else up there.
        if (uFlash > 0.01 && d.y > 0.0 && d.y < 0.5) {
          float az = mod(atan(d.x, d.z) - uBolt.x + 3.14159, 6.28318) - 3.14159, off = abs(az - 0.16 * jag(d.y * 13.0) - 0.05 * jag(d.y * 61.0 + 7.0));
          c += vec3(0.8, 0.88, 1.0) * uFlash * (smoothstep(0.005, 0.0015, off) * 5.0 + 0.0004 / (off * off + 0.0008)) * smoothstep(0.5, 0.4, d.y);
        }
        gl_FragColor = vec4(c, 1.0);
        ${OUTPUT_GLSL}
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 20), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return mesh;
}
