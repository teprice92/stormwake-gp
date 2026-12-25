import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

/** What each graphics tier turns on. `shadow` is the map size for 1-2 and 3-4 players. */
export const TIERS = {
  high: { bloom: 0.5, bloomScale: 1, samples: 4, shadow: [2048, 1024], plants: true },
  medium: { bloom: 0.45, bloomScale: 0.5, samples: 2, shadow: [1024, 1024], plants: false },
  low: { bloom: 0, bloomScale: 0, samples: 0, shadow: [0, 0], plants: false },
};
export const TIER_ORDER = ['high', 'medium', 'low'];

const vertexShader = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';

// Soft-knee bright pass. Rejects NaN and caps fireflies, either of which would smear over the whole frame.
const BRIGHT = /* glsl */ `
  uniform sampler2D tDiffuse; uniform float luminosityThreshold; varying vec2 vUv;
  void main() {
    vec3 c = texture2D(tDiffuse, vUv).rgb;
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722)), peak = max(c.r, max(c.g, c.b));
    if (!(l >= 0.0 && l < 1.0e4)) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
    float b = mix(l, peak, 0.55);                  // saturated neon counts as bright too
    float k = smoothstep(luminosityThreshold, luminosityThreshold * 2.4, b);
    gl_FragColor = vec4(c * k * min(1.0, 7.0 / max(peak, 0.001)), 1.0);
  }`;

const FINISH = {
  name: 'StormwakeFinish',
  uniforms: { tDiffuse: { value: null }, uWet: { value: 0 }, uClock: { value: 0 }, uAspect: { value: 1 } },
  vertexShader,
  fragmentShader: /* glsl */ `
    #include <common>
    uniform sampler2D tDiffuse; uniform float uWet; uniform float uClock; uniform float uAspect; varying vec2 vUv;
    // Drops on the lens bend what is behind them. They keep to the rim: the water ahead is what the player steers by.
    vec2 drops(vec2 uv, float k, float seed) {
      vec2 p = vec2(uv.x * uAspect, uv.y) * k; float col = floor(p.x), sh = rand(vec2(col, seed));
      p.y += uClock * (0.1 + 0.25 * sh) + sh * 9.0;
      vec2 id = vec2(col, floor(p.y)), q = fract(p) - 0.5; float h = rand(id * 0.37 + seed), age = fract(uClock * 0.16 + h * 5.0);
      q -= (vec2(rand(id + 3.1), h) - 0.5) * 0.5; q.y *= 0.8;
      float r = 0.1 + 0.15 * rand(id + 7.7), on = step(h, uWet * 0.55) * smoothstep(0.0, 0.08, age) * (1.0 - smoothstep(0.7, 1.0, age));
      return -q * smoothstep(r, r * 0.55, length(q)) * on * 0.6 / k * 3.0;
    }
    void main() {
      vec2 uv = vUv;
      if (uWet > 0.02) uv = clamp(uv + (drops(uv, 9.0, 1.0) + drops(uv, 17.0, 5.0)) * smoothstep(0.22, 0.5, length((vUv - 0.5) * vec2(0.9, 1.0))), 0.0, 1.0);
      vec3 c = max(texture2D(tDiffuse, uv).rgb, 0.0);
      c = max(mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, 1.08), 0.0);
      gl_FragColor = vec4(c, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      gl_FragColor.rgb += (rand(gl_FragCoord.xy) - 0.5) / 255.0;   // dither the sky gradient
    }`,
};

/**
 * Draws one viewport at a time through its own HDR composer, so glow never
 * leaks across a split-screen seam. Viewports of equal size share a composer.
 */
export class Post {
  constructor(renderer) {
    this.renderer = renderer; this.pool = new Map(); this.frameNo = 0;
    this.size = new THREE.Vector2();
    this.supported = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
  }

  setTier(tier) {
    if (this.tier === tier) return;
    this.tier = tier; this.clear();
  }
  clear() { for (const c of this.pool.values()) this._drop(c); this.pool.clear(); }
  _drop(c) { for (const p of c.composer.passes) p.dispose?.(); c.composer.dispose(); }

  _get(w, h) {
    const key = `${w}x${h}`;
    let c = this.pool.get(key);
    if (!c) {
      const t = TIERS[this.tier];
      const composer = new EffectComposer(this.renderer, new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: t.samples }));
      composer.setPixelRatio(1);
      const scene = new RenderPass(null, null);
      const bloom = new UnrealBloomPass(new THREE.Vector2(w, h), t.bloom, 0.55, 1);
      bloom.materialHighPassFilter.fragmentShader = BRIGHT;
      composer.addPass(scene); composer.addPass(bloom); const finish = new ShaderPass(FINISH); composer.addPass(finish);
      // Five halvings must never reach a zero-sized target.
      bloom.setSize(Math.max(64, w * t.bloomScale), Math.max(64, h * t.bloomScale));
      this.pool.set(key, c = { composer, scene, bloom, finish });
    }
    c.used = this.frameNo;
    return c;
  }

  /** The caller has already set the renderer's viewport and scissor (CSS pixels, w x h). */
  render(scene, camera, w, h, look) {
    const r = this.renderer;
    if (!TIERS[this.tier].bloom || !this.supported) { r.render(scene, camera); return; }
    const pr = r.getPixelRatio(), c = this._get(Math.max(1, Math.round(w * pr)), Math.max(1, Math.round(h * pr)));
    c.scene.scene = scene; c.scene.camera = camera;
    c.bloom.strength = TIERS[this.tier].bloom * look.strength; c.bloom.threshold = look.threshold;
    const f = c.finish.uniforms; f.uWet.value = look.wet || 0; f.uClock.value = look.clock || 0; f.uAspect.value = w / h;
    c.composer.render(0);
  }

  /** Free composers for viewport sizes that are no longer on screen. */
  endFrame() {
    for (const [k, c] of this.pool) if (c.used < this.frameNo - 2) { this._drop(c); this.pool.delete(k); }
    this.frameNo++;
  }
}
