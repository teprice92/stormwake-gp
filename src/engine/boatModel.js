import { modelFor } from './models.js';
import { boatSlot } from './modelSlots.js';
import * as THREE from 'three';
import { liveryTexture } from './boatLivery.js';
import { FAR, boatShape } from './boatShapes.js';
import { atDetail, finish, merge, nameBoard, CARBON, SELF } from './boatGeo.js';
import { box } from './boatParts.js';
import { visualOf } from './boatLook.js';
import { buildKit, pose } from './boatKit.js';
import { OUTPUT_GLSL, plainDepth } from './glsl.js';
import { clamp, smooth } from './util.js';

/** The boat's light: its rocket accent, or else its accent. Dark or grey accents borrow the hull colour, then plain ice blue. */
export function glowColor(def) {
  const c = new THREE.Color(), h = {};
  for (const src of [visualOf(def)?.rocketAccent || def.colors.accent, def.colors.hull, '#38c8ff']) {
    c.set(src).getHSL(h);
    if (h.s > 0.45 && h.l > 0.3) break;
  }
  return c.setHSL(h.h, 1, 0.55);
}

/** Clearcoat paint whose finish comes from the aMat vertex attribute (see boatGeo.js). `pearl`: 0 to 1, how much of the boat's
 *  light shows where the paint turns away from the eye. */
export function bodyMaterial(map, light, board, pearl = 0) {
  const u = { uLamp: { value: new THREE.Color() }, uBoost: { value: light.clone() }, uGlow: { value: 0 }, uBoard: { value: board }, uNeon: { value: 1.6 }, uPearl: { value: pearl }, uShade: { value: 0 } };
  const m = new THREE.MeshPhysicalMaterial({ map, vertexColors: true, clearcoat: 1, clearcoatRoughness: 0.045, envMapIntensity: 1.35 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aMat; attribute vec2 aFx; varying vec4 vMat; varying vec2 vFx; varying vec3 vObj;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMat = aMat; vFx = aFx; vObj = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vMat; varying vec2 vFx; varying vec3 vObj; uniform vec3 uLamp; uniform vec3 uBoost; uniform float uGlow; uniform float uBoard; uniform float uNeon; uniform float uPearl; uniform float uShade;
      float grain(vec2 p) { return fract(sin(dot(floor(p), vec2(12.9898, 78.233))) * 43758.5453); }`)
      // Weaves: carbon twill, brushed metal and grit, worked out from the place on the boat. They melt to their average with distance.
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = vMat.y, weave = 0.0;
        if (vFx.y > 0.5) {
          vec2 q = vec2(vObj.x + vObj.y * 0.83, vObj.z + vObj.y * 0.41) * (vFx.y < 1.5 ? 52.0 : vFx.y < 2.5 ? 9.0 : 70.0);
          float near = 1.0 - smoothstep(0.25, 0.9, max(length(dFdx(q)), length(dFdy(q))));
          if (vFx.y < 1.5) { weave = (step(2.0, mod(floor(q.x) - floor(q.y), 4.0)) - 0.5) * near; roughnessFactor += weave * 0.22; diffuseColor.rgb *= 1.0 + weave * 0.9; }
          else if (vFx.y < 2.5) roughnessFactor += (grain(vec2(q.x * 14.0, q.y * 0.6)) - 0.5) * 0.3 * near;
          else diffuseColor.rgb *= 1.0 + (grain(q) - 0.5) * 0.9 * near;
        }
        // Salt water drying on the topsides leaves the paint duller near the waterline.
        roughnessFactor = clamp(roughnessFactor + 0.16 * vMat.z * smoothstep(0.32, 0.0, vObj.y), 0.03, 1.0);`).replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vMat.x;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\ndiffuseColor.rgb = mix(diffuseColor.rgb, uBoost * 0.6, uPearl * vMat.z * pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0));')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = vMat.w > 2.5 ? uBoost * uNeon : vMat.w < -0.5 ? uLamp : vMat.w > 1.5 ? diffuseColor.rgb * uBoard : uBoost * uGlow * vMat.w;')
      .replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, outgoingLight * vec3(0.05, 0.06, 0.09) + totalEmissiveRadiance, uShade);\n#include <opaque_fragment>')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat *= vMat.z;')
      // Baked contact shade (boatGeo.js) dims light from the sky, and what a corner could reflect.
      .replace('#include <aomap_fragment>', `float shade = mix(vFx.x, 1.0, 0.08), sheen = saturate(shade * 1.5 - 0.35);
        reflectedLight.indirectDiffuse *= shade; reflectedLight.indirectSpecular *= sheen; clearcoatSpecularIndirect *= sheen; reflectedLight.directDiffuse *= mix(1.0, shade, 0.35); reflectedLight.directSpecular *= sheen;`);
  };
  m.customProgramCacheKey = () => 'stormwake-body';
  m.uniforms = u; return m;
}

// ---- rocket flames ----
const RINGS = 14, SEG = 12;
let flameMat;
/** All of a boat's exhausts in one mesh: `aFlame` is the nozzle it leaves from, `aDir` which way, times its size;
 *  `position` is (angle x, angle y, 0 nozzle .. 1 tip). */
function flameGeometry(jets) {
  const pos = [], from = [], dir = [], kind = [], idx = [];
  for (const { p, d, k } of jets) for (const core of [0, 1]) {
    const base = pos.length / 3, l = Math.hypot(...d) / k, D = d.map((v) => v / l);
    for (let r = 0; r <= RINGS; r++) for (let i = 0; i <= SEG; i++) { const a = (i / SEG) * Math.PI * 2; pos.push(Math.cos(a), Math.sin(a), r / RINGS); from.push(...p); dir.push(...D); kind.push(core); }
    for (let r = 0; r < RINGS; r++) for (let i = 0; i < SEG; i++) { const a = base + r * (SEG + 1) + i, b = a + SEG + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  }
  const g = new THREE.BufferGeometry(), attr = (a, n) => new THREE.Float32BufferAttribute(a, n);
  g.setAttribute('position', attr(pos, 3)); g.setAttribute('aFlame', attr(from, 3)); g.setAttribute('aDir', attr(dir, 3)); g.setAttribute('aCore', attr(kind, 1)); g.setIndex(idx);
  return g;
}
function flameMaterial(light) {
  flameMat ||= new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uBurn: { value: 0 }, uTime: { value: 0 }, uTint: { value: new THREE.Color() } },
    vertexShader: /* glsl */ `
      attribute vec3 aFlame; attribute vec3 aDir; attribute float aCore; uniform float uBurn; uniform float uTime;
      varying float vT; varying float vCore; varying vec3 vN; varying vec3 vP; varying vec3 vAxis;
      void main() {
        float t = position.z, core = aCore; vT = t; vCore = core;
        float len = (0.5 + 5.2 * uBurn) * mix(1.0, 0.5, core) * (1.0 + 0.09 * sin(uTime * 61.0 + aFlame.x * 9.0) + 0.06 * sin(uTime * 97.0));
        // Swells out of the bell, then necks down to a point.
        float w = mix(0.27, 0.15, core) * (0.62 + 0.38 * uBurn) * (1.0 + 0.35 * sin(min(t * 4.0, 1.0) * 3.14159)) * pow(max(1.0 - t, 0.0), 0.75);
        w *= 1.0 + 0.1 * uBurn * sin(t * 30.0 - uTime * 80.0) * (1.0 - t);
        float size = length(aDir); vec3 d = aDir / size, right = normalize(cross(vec3(0.0, 1.0, 0.013), d)), n = right * position.x + cross(d, right) * position.y;
        vec4 mv = modelViewMatrix * vec4(aFlame + size * (n * w + d * len * t), 1.0);
        vN = normalMatrix * n; vAxis = normalMatrix * d; vP = mv.xyz;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uBurn; uniform float uTime; uniform vec3 uTint; varying float vT; varying float vCore; varying vec3 vN; varying vec3 vP; varying vec3 vAxis;
      void main() {
        // Dense where you look through the middle, nothing at the rim: no hard cone edges.
        // Measured across the flame, so it stays as bright from the chase camera, which looks almost along it.
        vec3 ax = normalize(vAxis), across = normalize(vP - ax * dot(vP, ax));
        float body = pow(abs(dot(normalize(vN), across)), mix(1.6, 1.1, vCore));
        float diamonds = 0.75 + 0.45 * uBurn * pow(0.5 + 0.5 * cos(vT * 26.0 - 1.0), 3.0);
        vec3 c = mix(mix(vec3(0.16, 0.5, 1.6), uTint * 1.1, smoothstep(0.15, 0.9, vT)), vec3(1.7, 1.85, 2.1) * diamonds, vCore);
        // Thin out next to the lens, so a flame can never fill the screen.
        float a = body * pow(1.0 - vT, 1.3) * mix(0.75, 1.0, vCore) * smoothstep(1.0, 5.0, length(vP));
        gl_FragColor = vec4(c * a * (0.5 + 1.0 * uBurn), a);
        ${OUTPUT_GLSL}
      }`,
  });
  const m = flameMat.clone(); m.uniforms.uTint.value.copy(light); return m;
}

const BODY_DEPTH = plainDepth(), KIT_DEPTH = plainDepth(THREE.DoubleSide);   // apart, because sharing one between skinned and plain meshes makes three.js swap programs
const kits = new WeakMap(), STILL = new THREE.Matrix4();
const STOW = 0.75;              // folding away takes this share of the time it took to unfold

/** The racer's name for the wing of a generated model: a lettered plate facing astern and its carbon back. Wears the livery, like the one on the hull drawn in code. */
function namePlate([w, y, z], paint) {
  const g = merge([nameBoard(w, 0.27, 0, y, z, 0.12, finish('#ffffff', 0, 0.5, 0, SELF)), box(w + 0.04, 0.31, 0.03, finish('#1b2029', 0.35, 0.36, 0.9, 0, CARBON), 0, y, z + 0.022, 0.12)]);
  return new THREE.Mesh(g, paint);
}

/** `kit: false` leaves out the transformation, for boats that never race. */
export function createBoatModel(def, { number = 1, label = def.name, night = false, kit = true } = {}) {
  const shape = boatShape(def), group = new THREE.Group(), light = glowColor(def), own = [];
  group.rotation.order = 'YXZ';
  const map = liveryTexture(def, def.boss?.paint || shape.style.design, String(number), label), board = night ? 0.7 : 0.25, pearl = def.boss ? 0.42 : 0.18;
  const paint = bodyMaterial(map, light, board, pearl); own.push(paint);
  const body = new THREE.Mesh(shape.body, paint); let glass = null; body.castShadow = body.receiveShadow = true; body.customDepthMaterial = BODY_DEPTH;
  group.add(body);
  if (shape.glass) { const pane = new THREE.MeshPhysicalMaterial({ color: '#0a1a28', metalness: 0.6, roughness: 0.03, envMapIntensity: 1.7, transparent: true, opacity: 0.62 }); own.push(pane); group.add(glass = new THREE.Mesh(shape.glass, pane)); }
  const idle = new THREE.Color('#ff2010').multiplyScalar(night ? 2.4 : 1.1), dispose = () => { for (const m of own) m.dispose(); map.dispose(); };
  paint.uniforms.uLamp.value.copy(idle);
  /** A boat nobody has won yet: its shape in black, with only its lights on. */
  const silhouette = () => { if (hero) { hero.visible = false; body.visible = true; } if (plate) plate.visible = false; for (const m of own) if (m.uniforms?.uShade) { m.uniforms.uShade.value = 1; m.uniforms.uBoard.value = 0; } };
  // A generated model, where there is one, stands in for the hull. The transformation, lights and flames stay ours.
  shape.box ||= new THREE.Box3().setFromBufferAttribute(shape.body.attributes.position); const hero = modelFor(boatSlot(def), shape.box);
  if (hero) { body.visible = false; if (glass) glass.visible = false; group.add(hero); }
  const plate = hero?.userData.board ? namePlate(hero.userData.board, paint) : null; if (plate) { own.push(plate.geometry); group.add(plate); }
  let K = null, parts = null;
  /** The lighter cut of every mesh for boats that are small on screen. Set before each view. */
  const far = (on) => { body.geometry = on ? shape.far.body : shape.body; if (glass) glass.geometry = on ? shape.far.glass : shape.glass; if (parts) parts.geometry = on ? K.far : K.geo; };
  if (!kit) return { group, far, beam: shape.style.B, jets: [], light, lift: 0, trim: 0, deploy: 0, burn: 0, cues: [], stages: [], update() {}, silhouette, dispose };

  if (!kits.has(shape)) kits.set(shape, new Map());
  const cache = kits.get(shape), key = JSON.stringify(def.transform || 0);
  if (!cache.has(key)) { const k = buildKit(def, shape); cache.set(key, { ...k, far: atDetail(FAR, () => buildKit(def, shape)).geo, flames: flameGeometry(k.jets) }); }
  K = cache.get(key); const moving = bodyMaterial(map, light, board, pearl); own.push(moving);
  // Bones are posed in the boat's own space, by hand: plain matrices, no scene nodes.
  const bones = K.bones.map(() => ({ matrixWorld: new THREE.Matrix4() })); parts = new THREE.SkinnedMesh(K.geo, moving);
  parts.bindMode = THREE.DetachedBindMode; parts.bind(new THREE.Skeleton(bones, K.bones.map(() => STILL)), STILL);
  parts.castShadow = parts.receiveShadow = true; parts.customDepthMaterial = KIT_DEPTH; parts.frustumCulled = false;
  const flame = new THREE.Mesh(K.flames, flameMaterial(light)); flame.frustumCulled = false; flame.renderOrder = 7; own.push(flame.material);
  group.add(parts, flame);
  const hot = new THREE.Color('#ff8a3c').multiplyScalar(5), N = K.stages.length, spun = { turn: 0, road: 0, fire: 0 }, part = (i, at) => clamp((at - K.stages[i].from) / (K.stages[i].to - K.stages[i].from), 0, 1);
  let burn = 0, t = 0, flash = 0, lit = false, frames = 0, ride = 0, jolt = 0, joltV = 0, dir = 0;
  return {
    group, far, light, beam: shape.style.B, jets: K.jets, stages: K.stages, seconds: K.seconds, tips: K.tips, wet: K.wet, lift: 0, trim: 0, deploy: 0, burn: 0,
    /** What the machinery did this frame, for sound, camera and rumble: { do: 'move' | 'lock' | 'ready' | 'back' | 'shut', part, stage, of, seconds }. */
    cues: [],
    silhouette,
    /** `armed`: there is boost in the meter, so wear the rocket form. `boosting`: the rockets are firing. */
    update(dt, armed, boosting, time, speed = 0) {
      const cues = this.cues, cue = (what, i, seconds = 0) => cues.push({ do: what, part: K.stages[i].part, stage: i, of: N, seconds });
      cues.length = 0;
      burn += ((boosting ? 1 : 0) - burn) * Math.min(1, dt * 10);
      paint.uniforms.uLamp.value.copy(idle).lerp(hot, burn);
      // One stage after the other. `t` only ever slides, so a change of mind reverses mid-move without a jump.
      const was = t, way = armed ? 1 : -1;
      t = clamp(t + (way * dt) / (K.seconds * (armed ? 1 : STOW)), 0, 1);
      if (t !== was) for (let i = 0; i < N; i++) {
        const { from, to } = K.stages[i], turned = way !== dir && was > from && was < to;
        if (armed) {
          if ((was <= from && t > from) || turned) cue('move', i, (to - Math.max(from, was)) * K.seconds);
          if (was < to && t >= to) { cue('lock', i); joltV += 1.1; flash = Math.max(flash, 0.55); if (i === N - 1) { cue('ready', i); flash = 1; } }
        } else {
          if ((was >= to && t < to) || turned) cue('back', i, (Math.min(to, was) - from) * K.seconds * STOW);
          if (was > 0 && t === 0 && !i) { cue('shut', 0); joltV -= 0.8; }
        }
      }
      dir = t !== was ? way : 0;
      if (boosting && !lit) flash = 1;
      lit = boosting; flash = Math.max(0, flash - dt * 2.6);
      joltV += (-jolt * 420 - joltV * 16) * Math.min(dt, 0.03); jolt += joltV * Math.min(dt, 0.03);           // the hull takes each lock like a dropped toolbox
      spun.turn += dt * (1 + burn * 1.5) * t; spun.road += speed * dt; spun.fire = 0.25 + burn;
      const fire = K.fire < 0 ? t : part(K.fire, t), glow = t * (0.3 + burn * (0.6 + 0.15 * Math.sin(time * 23))) + flash * 0.8;
      ride += (smooth(4, 22, Math.abs(speed)) - ride) * Math.min(1, dt * 3);      // it only rises at speed
      this.deploy = t; this.burn = burn * fire; this.lift = smooth(0, 1, t) * (K.ride[0] + K.ride[1] * ride) + jolt; this.trim = K.trim * t * ride + jolt * 0.12;
      // Drawn for the first few frames even when folded, so the shaders compile on the grid and not on the first pickup.
      parts.visible = t > 0 || frames < 4; flame.visible = fire * t > 0.02 || frames < 4;
      if (t > 0 || frames < 1) for (let i = 0; i < bones.length; i++) pose(K.bones[i], part(K.bones[i].stage, t), spun, time, bones[i].matrixWorld);
      paint.uniforms.uNeon.value = moving.uniforms.uNeon.value = 1.35 + 0.25 * Math.sin(time * 2.6) + 1.1 * burn + 0.8 * flash;
      paint.uniforms.uGlow.value = moving.uniforms.uGlow.value = glow * 0.35;
      moving.uniforms.uLamp.value.copy(light).multiplyScalar(0.5 + glow * 2.2);
      // A pilot flame shows the engines are ready; the button opens them up.
      const f = flame.material.uniforms; f.uTime.value = time; f.uBurn.value = fire * (burn * (1 + flash * 0.35)); f.uTint.value.copy(light).multiplyScalar(fire * (0.5 + 0.5 * burn));
      frames++;
    },
    dispose() { parts.skeleton.dispose(); dispose(); },
  };
}
