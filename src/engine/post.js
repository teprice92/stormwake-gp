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
  uniforms: { tDiffuse: { value: null } },
  vertexShader,
  fragmentShader: /* glsl */ `
    #include <common>
    uniform sampler2D tDiffuse; varying vec2 vUv;
    void main() {
      vec3 c = max(texture2D(tDiffuse, vUv).rgb, 0.0);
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
      composer.addPass(scene); composer.addPass(bloom); composer.addPass(new ShaderPass(FINISH));
      // Five halvings must never reach a zero-sized target.
      bloom.setSize(Math.max(64, w * t.bloomScale), Math.max(64, h * t.bloomScale));
      this.pool.set(key, c = { composer, scene, bloom });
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
    c.composer.render(0);
  }

  /** Free composers for viewport sizes that are no longer on screen. */
  endFrame() {
    for (const [k, c] of this.pool) if (c.used < this.frameNo - 2) { this._drop(c); this.pool.delete(k); }
    this.frameNo++;
  }
}
