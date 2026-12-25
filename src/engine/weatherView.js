// What the weather looks like: light, haze, cloud, rain, spray off the crests. The simulation is in weather.js.
import * as THREE from 'three';
import { OUTPUT_GLSL } from './glsl.js';
import { MIST } from './particles.js';
import { setSea, waveSample } from './waves.js';
import { clamp, damp } from './util.js';

const BOX = [54, 30, 54], DROPS = 5200, FALL = 24;         // metres of rain around the camera, how many streaks in it, m/s
const HAZE = 2.2, THICKEST = 0.0042;                      // fog at its worst: added, as a multiple of the track's own, and the limit. 150 m ahead stays readable
const SLATE = new THREE.Color('#5d6b78');
const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const lum = (c) => 0.3 * c.r + 0.59 * c.g + 0.11 * c.b;

export class WeatherView {
  constructor(world) {
    this.world = world; this.time = 0;
    const { uniforms: u, theme } = world, keep = (c) => ({ c, fair: c.clone(), foul: null });
    // Every colour of the day, and what a storm makes of it: slate, darker than it was, with a little of its own hue left.
    this.tints = [keep(u.uSkyTop.value), keep(u.uSkyMid.value), keep(u.uFogColor.value)];
    this.tints.forEach((t, i) => {
      const l = lum(t.fair), to = SLATE.clone().multiplyScalar(clamp((l / lum(SLATE)) * [0.8, 0.75, 0.7][i], theme.night ? 0.1 : 0.22, 1.15));
      t.foul = t.fair.clone().multiplyScalar(0.7).lerp(to, 0.75);
    });
    // The water loses its glow too, but stays the track's own colour.
    for (const [c, dark] of [[u.uDeep.value, 0.75], [u.uCrest.value, 0.62]]) { const l = lum(c); this.tints.push({ c, fair: c.clone(), foul: c.clone().lerp(new THREE.Color(l * 0.85, l, l * 1.08), 0.62).multiplyScalar(dark) }); }
    this.fair = { sun: u.uSunColor.value.clone(), clouds: u.uClouds.value, fog: world.fogDensity, key: world.sun.intensity, sky: world.hemi.intensity, env: world.scene.environmentIntensity, shadow: world.sun.shadow.intensity };
    this.gloom = -1; this._rain(u);
  }

  _rain(u) {
    const g = new THREE.InstancedBufferGeometry(), seed = new Float32Array(DROPS * 4);
    for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0]), 3)); g.setIndex([0, 1, 2, 2, 1, 3]);
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4)); g.instanceCount = DROPS;
    this.move = new THREE.Vector3(); this.fall = new THREE.Vector3(0, -FALL, 0); this.camera = new THREE.Vector3();
    const m = new THREE.ShaderMaterial({
      uniforms: { ...u, uMove: { value: this.move }, uFall: { value: this.fall }, uCam: { value: this.camera } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        attribute vec4 aSeed; uniform float uRain; uniform vec3 uMove; uniform vec3 uFall; uniform vec3 uCam; varying float vA; varying float vX;
        void main() {
          vec3 box = vec3(${BOX.map((v) => v.toFixed(1)).join(', ')}), look = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
          vec3 c = cameraPosition + look * 15.0;
          vec3 p = mod(aSeed.xyz * box + uMove - c + box * 0.5, box) - box * 0.5 + c;
          // Streaks lie along the rain's path as the moving camera sees it, so at speed it drives into your face.
          vec3 v = uFall - uCam, dir = normalize(v), to = p - cameraPosition; float d = length(to);
          vec3 side = cross(dir, to); side /= max(length(side), 0.001);
          p += side * position.x * (0.006 + d * 0.0007) - dir * position.y * clamp(length(v) * 0.02, 0.4, 1.3);
          vX = position.x;
          vA = step(aSeed.w, uRain) * smoothstep(2.5, 7.0, d) * (1.0 - smoothstep(20.0, 29.0, d));
          gl_Position = vA > 0.0 ? projectionMatrix * viewMatrix * vec4(p, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uFogColor; uniform float uFlash; uniform float uNight; varying float vA; varying float vX;
        void main() {
          // max: at the rim of a hair-thin streak vX overshoots 1, and negative alpha draws black.
          gl_FragColor = vec4(mix(uFogColor, vec3(0.9, 0.95, 1.0), mix(0.7, 0.6, uNight)) * (1.0 + uFlash), vA * max(1.0 - vX * vX, 0.0) * 0.46);
          ${OUTPUT_GLSL}
        }`,
    });
    this.rain = new THREE.Mesh(g, m); this.rain.frustumCulled = false; this.rain.renderOrder = 7; this.rain.visible = false;
    this.world.scene.add(this.rain);
  }

  /** Fewer streaks on the lowest graphics tier. */
  set detail(k) { this.rain.geometry.instanceCount = Math.round(DROPS * k); }
  /** The boat this viewport follows. Call before drawing it. */
  aim(focus) { this.camera.set(focus.vx || 0, 0, focus.vz || 0); }

  /** `w`: a race's Weather, or null where there is none: menus, boat select. `boats`: the players', who get spray blown around them. */
  update(w, dt, time, boats = []) {
    const { world, fair } = this, u = world.uniforms, now = w?.now;
    if (!w) setSea(1);
    const rain = now ? clamp(now.rainIntensity, 0, 1) : 0, fog = now ? clamp(now.fogDensity, 0, 1) : 0, flash = w ? w.flash * (calm ? 0.2 : 1) : 0;
    const gloom = now ? clamp(Math.max(rain * 0.9, fog * 1.3, now.windStrength * 0.35), 0, 0.88) : 0;
    u.uRain.value = rain; u.uFlash.value = flash; if (w) u.uBolt.value.set(w.bolt.yaw, w.bolt.seed);
    this.rain.visible = rain > 0.01;
    if (gloom !== this.gloom) {
      this.gloom = gloom;
      for (const { c, fair: a, foul } of this.tints) c.copy(a).lerp(foul, gloom);
      world.scene.fog.color.copy(u.uFogColor.value);
      u.uSunColor.value.copy(fair.sun).multiplyScalar(1 - 0.85 * gloom);
      u.uClouds.value = fair.clouds + (1.25 - fair.clouds) * gloom;
      world.sun.intensity = fair.key * (1 - 0.62 * gloom); world.sun.shadow.intensity = fair.shadow * (1 - 0.6 * gloom);
      world.scene.environmentIntensity = fair.env * (1 - 0.4 * gloom);
    }
    u.uFogDensity.value = world.scene.fog.density = Math.max(fair.fog, Math.min(THICKEST, fair.fog * (1 + HAZE * fog)));
    world.hemi.intensity = fair.sky * (1 - 0.2 * gloom) + flash * 2.2;
    if (!w || dt <= 0) return;
    const { wind } = w, lean = 13 * wind.level;
    this.fall.set(damp(this.fall.x, Math.sin(wind.yaw) * lean, 3, dt), -FALL, damp(this.fall.z, Math.cos(wind.yaw) * lean, 3, dt));
    this.move.addScaledVector(this.fall, dt);
    BOX.forEach((n, i) => { const k = 'xyz'[i]; this.move[k] %= n; });      // small numbers keep the shader exact
    if (wind.level > 0.12) this._spindrift(w, dt, time, boats);
  }

  /** Foam torn off the crests, downwind: a gust can be seen coming and which way it blows. */
  _spindrift({ wind, gust }, dt, time, boats) {
    const P = this.world.particles, s = this.drift ||= {}, rate = (18 * wind.level + (gust.coming ? 26 : 0)) / Math.sqrt(boats.length || 1);
    for (const b of boats) {
      for (let n = rate * dt * 4 + Math.random(); n >= 1; n--) {
        const a = b.yaw + (Math.random() - 0.5) * 1.7, d = 10 + Math.random() * 42, x = b.x + Math.sin(a) * d, z = b.z + Math.cos(a) * d;
        if (this.world.track.distance(x, z) > this.world.track.half + 6) continue;
        waveSample(x, z, time, s); if (Math.hypot(s.dx, s.dz) < 0.02) continue;
        const v = 7 + 16 * wind.level;
        P.emit(time, x, s.h + 0.25, z, Math.sin(wind.yaw) * v, 0.8 + Math.random(), Math.cos(wind.yaw) * v, 0.7 + Math.random() * 0.7, 1.1 + Math.random() * 1.6, MIST);
      }
    }
  }
}
