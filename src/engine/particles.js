import * as THREE from 'three';
import { FOG_GLSL, OUTPUT_GLSL } from './glsl.js';
import { WAVE_GLSL } from './waves.js';

export const SPRAY = 0, MIST = 1, FLAME = 2, DROP = 3, SPARK = 4, SPARK_RED = 5, SPARK_GREEN = 6, SPARK_GOLD = 7, FIRE = 8, SMOKE = 9;

/** One GPU point cloud for all spray. The CPU only writes spawn state into a ring. */
export class Particles {
  constructor(uniforms, max = 14000) {
    this.max = max; this.head = 0; this.from = -1; this.count = 0;
    const g = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(max * 3), 3);
    this.vel = new THREE.BufferAttribute(new Float32Array(max * 3), 3);
    this.dat = new THREE.BufferAttribute(new Float32Array(max * 4).fill(-100), 4); // birth, life, size, kind
    for (const a of [this.pos, this.vel, this.dat]) a.setUsage(THREE.DynamicDrawUsage);
    this.dat.onUpload(() => { this.count = 0; });
    g.setAttribute('position', this.pos); g.setAttribute('aVel', this.vel); g.setAttribute('aDat', this.dat);
    this.uniforms = { ...uniforms, uScale: { value: 500 }, uFlame: { value: new THREE.Color('#58c8ff') } };
    const m = new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false,
      vertexShader: /* glsl */ `
        ${WAVE_GLSL}
        uniform float uScale; uniform vec3 uSunDir; varying float vBack; varying vec2 vRise;
        attribute vec3 aVel; attribute vec4 aDat;
        varying float vLife; varying float vKind; varying float vDist; varying float vSeed;
        void main() {
          float age = uTime - aDat.x; float f = age / aDat.y;
          vLife = f; vKind = aDat.w; vSeed = fract(aDat.x * 91.7 + aVel.x * 3.1);
          if (f < 0.0 || f >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return; }
          bool drop = vKind > 2.5 && vKind < 3.5;
          bool blast = vKind > 7.5, smoke = vKind > 8.5;
          float drag = blast ? (smoke ? 1.5 : 2.6) : vKind < 0.5 ? 0.9 : drop ? 0.25 : 2.4;
          vec3 p = position + aVel * (1.0 - exp(-drag * age)) / drag;
          p.y -= (blast ? (smoke ? -1.5 : -1.1) : vKind < 0.5 ? 6.5 : drop ? 7.2 : vKind < 1.5 ? 0.8 : -0.5) * age * age;
          vec4 mv = viewMatrix * vec4(p, 1.0);
          vDist = -mv.z;
          float grow = blast ? (smoke ? 1.0 + f * 2.4 : 0.55 + 1.1 * sqrt(f)) : vKind < 0.5 ? 1.0 + f * 1.6 : drop ? 1.0 : vKind < 1.5 ? 1.0 + f * 3.5 : 1.0 - f * 0.7;
          gl_PointSize = min(aDat.z * grow * uScale / max(vDist, 0.5), drop ? uScale * 0.013 : blast ? 420.0 : 160.0);
          vRise = vec2(p.y - stormWave(p.xz).x, gl_PointSize * vDist / uScale);   // height over the water, world size
          gl_Position = projectionMatrix * mv;
          // Test depth as if half a sprite nearer, so billboards don't get sliced off by the water.
          vec4 near = projectionMatrix * vec4(mv.xy, mv.z + min(aDat.z * grow * 0.6 + 0.1, vDist * 0.4), 1.0);
          gl_Position.z = near.z / near.w * gl_Position.w;
          // Backlit spray glows when the camera looks towards the sun.
          vBack = pow(max(dot(normalize(p - cameraPosition), uSunDir), 0.0), 4.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uFogColor; uniform vec3 uSunColor; uniform vec3 uFlame; uniform float uNight; uniform sampler2D uPuff; varying float vBack; varying vec2 vRise;
        ${FOG_GLSL}
        varying float vLife; varying float vKind; varying float vDist; varying float vSeed;
        void main() {
          vec2 c = gl_PointCoord - 0.5; float r = length(c) * 2.0;
          if (r > 1.0) discard;
          vec3 col; float a;
          if (vKind > 7.5) {
            // Fire and its smoke: one cloud eaten away by noise, white hot at first, then orange, red, and soot.
            bool soot = vKind > 8.5; float n = texture2D(uPuff, gl_PointCoord * 0.4 + vSeed).b, ball = 1.0 - r, lump = ball * 1.2 + (n - 0.55) * 1.2, gone = vLife * (soot ? 0.8 : 0.9);
            float heat = clamp(1.25 - vLife * 1.5 + (n - 0.5) * 0.9 - r * 0.35, 0.0, 1.0);
            col = soot ? mix(vec3(0.055, 0.05, 0.05), uFogColor * 0.42, 0.25 + 0.55 * vLife) * (0.75 + 0.6 * n) + vec3(1.6, 0.45, 0.08) * pow(max(0.0, 1.0 - vLife * 4.0), 2.0) * n
              : mix(vec3(0.5, 0.05, 0.01), mix(vec3(2.3, 0.62, 0.06), vec3(3.0, 2.3, 1.1), smoothstep(0.62, 1.0, heat)), smoothstep(0.08, 0.6, heat));
            a = smoothstep(gone, gone + 0.35, lump) * smoothstep(0.0, 0.25, ball) * (1.0 - vLife * vLife) * (soot ? 0.62 : 0.9);
          }
          else if (vKind > 3.5) { col = mix(vec3(2.2, 2.4, 2.6), vKind > 6.5 ? vec3(2.4, 1.3, 0.1) : vKind > 5.5 ? vec3(0.1, 2.0, 0.4) : vKind > 4.5 ? vec3(2.3, 0.2, 0.08) : vec3(0.08, 0.6, 2.3), smoothstep(0.0, 0.4, vLife + r * 0.4)); a = (1.0 - r) * (1.0 - vLife); }
          else if (vKind > 2.5) {
            col = (mix(vec3(1.0), uFogColor, 0.25) + uSunColor * vBack * 2.2) * mix(1.0, 0.6, uNight);
            a = smoothstep(1.0, 0.3, r) * (1.0 - vLife * vLife) * 0.95;
          } else if (vKind > 1.5) { col = mix(vec3(2.0), uFlame * 1.7, smoothstep(0.0, 0.5, vLife + r * 0.4)); a = (1.0 - r) * (1.0 - vLife) * 0.5; }
          else {
            // Eaten away from thin spots as it ages, so a cloud breaks into rags instead of just fading.
            float n = texture2D(uPuff, gl_PointCoord * 0.34 + vSeed).b, ball = 1.0 - r, lump = ball * 1.15 + (n - 0.55) * 1.1, gone = vLife * 0.75;
            col = mix(vec3(0.97), uFogColor, 0.3) + uSunColor * (0.08 + vBack * 0.55); col *= mix(1.0, 0.62, uNight);
            col *= 0.8 + 0.28 * smoothstep(-0.3, 0.5, 0.5 - gl_PointCoord.y + (n - 0.5));
            a = smoothstep(gone, gone + 0.42, lump) * smoothstep(0.0, 0.2, ball) * (1.0 - vLife * vLife) * (vKind < 0.5 ? 0.62 : 0.15);
          }
          // Melt into the surface instead of being cut off by it.
          if (vKind < 1.5 || (vKind > 2.5 && vKind < 3.5)) a *= smoothstep(-0.05, 0.4, vRise.x + (0.5 - gl_PointCoord.y) * vRise.y);
          a *= smoothstep(1.5, 12.0, vDist) * (1.0 - fogAmount(vDist));
          gl_FragColor = vec4(col, a);
          ${OUTPUT_GLSL}
        }`,
    });
    this.mesh = new THREE.Points(g, m);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 6;
  }

  emit(t, x, y, z, vx, vy, vz, life, size, kind) {
    const i = this.head;
    this.pos.setXYZ(i, x, y, z); this.vel.setXYZ(i, vx, vy, vz); this.dat.setXYZW(i, t, life, size, kind);
    this.head = (i + 1) % this.max; this.count++;
  }

  /** Queue everything written since the last GPU upload. */
  flush() {
    if (!this.count) return;
    const n = Math.min(this.count, this.max), start = (this.head - n + this.max) % this.max;
    for (const a of [this.pos, this.vel, this.dat]) {
      a.clearUpdateRanges();
      const k = a.itemSize, first = Math.min(n, this.max - start);
      a.addUpdateRange(start * k, first * k);
      if (first < n) a.addUpdateRange(0, (n - first) * k);
      a.needsUpdate = true;
    }
  }
}
