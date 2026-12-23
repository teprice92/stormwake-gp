import * as THREE from 'three';
import { FOG_GLSL, OUTPUT_GLSL } from './glsl.js';

export const SPRAY = 0, MIST = 1, FLAME = 2;

/** One GPU point cloud for all spray. The CPU only writes spawn state into a ring. */
export class Particles {
  constructor(uniforms, max = 9000) {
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
        uniform float uTime; uniform float uScale;
        attribute vec3 aVel; attribute vec4 aDat;
        varying float vLife; varying float vKind; varying float vDist; varying float vSeed;
        void main() {
          float age = uTime - aDat.x; float f = age / aDat.y;
          vLife = f; vKind = aDat.w; vSeed = fract(aDat.x * 91.7 + aVel.x * 3.1);
          if (f < 0.0 || f >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return; }
          float drag = vKind < 0.5 ? 0.9 : 2.4;
          vec3 p = position + aVel * (1.0 - exp(-drag * age)) / drag;
          p.y -= (vKind < 0.5 ? 6.5 : vKind < 1.5 ? 0.8 : -0.5) * age * age;
          vec4 mv = viewMatrix * vec4(p, 1.0);
          vDist = -mv.z;
          float grow = vKind < 0.5 ? 1.0 + f * 1.6 : vKind < 1.5 ? 1.0 + f * 3.5 : 1.0 - f * 0.7;
          gl_PointSize = min(aDat.z * grow * uScale / max(vDist, 0.5), 160.0);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uFogColor; uniform vec3 uSunColor; uniform vec3 uFlame; uniform float uNight; uniform sampler2D uNoise;
        ${FOG_GLSL}
        varying float vLife; varying float vKind; varying float vDist; varying float vSeed;
        void main() {
          vec2 c = gl_PointCoord - 0.5; float r = length(c) * 2.0;
          if (r > 1.0) discard;
          vec3 col; float a;
          if (vKind > 1.5) { col = mix(vec3(2.4), uFlame * 2.0, smoothstep(0.0, 0.5, vLife + r * 0.4)); a = (1.0 - r) * (1.0 - vLife) * 0.9; }
          else {
            float n = texture2D(uNoise, gl_PointCoord * 0.22 + vSeed).b;
            col = mix(vec3(0.97), uFogColor, 0.3) + uSunColor * 0.08; col *= mix(1.0, 0.62, uNight);
            a = smoothstep(1.0, 0.25, r + (n - 0.5) * 1.1) * (1.0 - vLife) * (vKind < 0.5 ? 0.75 : 0.2);
          }
          a *= smoothstep(1.0, 5.0, vDist) * (1.0 - fogAmount(vDist));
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
