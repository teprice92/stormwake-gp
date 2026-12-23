import * as THREE from 'three';
import { liveryTexture } from './boatLivery.js';
import { boatShape, upright, sides } from './boatShapes.js';
import { foil, lathe, skin, oval, finish, LAMP } from './boatGeo.js';
import { OUTPUT_GLSL, plainDepth } from './glsl.js';
import { clamp, smooth } from './util.js';

// ---- boost form: hydrofoils, swept wings, raised spoiler and two rocket pods ----
// Each part is modelled deployed, plus a folded pose tucked inside the hull. All of it is baked into one mesh with a
// morph target per stage, so a boat transforming costs one draw call and no per-part nodes.
const FOILS = 0, WINGS = 1, REAR = 2;

function kit({ mount: c, m, fit }) {
  const list = [], glow = finish('#000000', 0, 1, 0, LAMP), metal = finish('#39434f', 0.85, 0.3, 0.5), dark = finish('#0a0d12', 0.2, 0.7);
  // Part, stage, then the folded pose: a turn about Z and a squash around a pivot.
  const add = (stage, geo, pivot, turn = 0, squash = [0.1, 0.1, 0.1]) => list.push({ geo: geo.applyMatrix4(fit), stage, pivot: new THREE.Vector3(...pivot).applyMatrix4(fit), turn, squash });
  const [rx, ry, rz] = c.rocket, jets = [];
  sides((s) => {
    // Foils: struts swing down from the keel with a swept blade reaching outboard.
    const p = [s * c.foil, c.keel + 0.25, 0.9], x0 = s * (c.foil - 0.3), x1 = s * (c.foil + 1.4), y0 = c.keel - 1.05;
    add(FOILS, upright(s * (c.foil + 0.16), c.keel - 1.05, c.keel + 0.3, 1.2, 0.42, 0.62, -0.15, 0.17, metal, -s * 0.2), p, -s * 1.5);
    add(FOILS, foil([{ x: x0, y: y0, z: 1.3, chord: 0.66 }, { x: (x0 + x1) / 2, y: y0 + 0.06, z: 1.08, chord: 0.52 }, { x: x1, y: y0 + 0.26, z: 0.7, chord: 0.24 }], 0.13, m.accent), p, -s * 1.5);
    add(FOILS, foil([{ x: x0, y: y0, z: 0.66, chord: 0.07 }, { x: x1, y: y0 + 0.26, z: 0.48, chord: 0.06 }], 0.9, glow), p, -s * 1.5);
    add(FOILS, upright(s * c.foil * 0.8, c.keel - 1.03, c.keel + 0.25, -2.3, 0.34, 0.5, -0.12, 0.17, metal), [s * c.foil * 0.8, c.keel + 0.25, -2.5], -s * 1.2);
    // Wings: swept deltas off the hull sides with upright tips, wide enough to change the outline from behind.
    const r = [s * c.x, c.y, -0.8], tip = 1.7, up = 0.3, tx = c.x + tip * Math.cos(up), ty = c.y + tip * Math.sin(up), fold = -s * 1.7;
    const st = (k, z, chord) => ({ x: s * (c.x - 0.15 + (tx - c.x + 0.15) * k), y: c.y + (ty - c.y) * k, z, chord });
    add(WINGS, foil([st(0, 1.0, 2.7), st(0.35, 0.1, 1.95), st(1, -1.4, 0.95)], 0.055, m.accent), r, fold);
    add(WINGS, foil([st(0.02, 1.07, 0.13), st(0.35, 0.18, 0.12), st(1, -1.33, 0.1)], 0.5, glow), r, fold);
    add(WINGS, foil([st(0.1, -1.62, 0.1), st(1, -2.32, 0.08)], 0.45, glow), r, fold);
    add(WINGS, upright(s * tx, ty - 0.22, ty + 0.78, -1.35, 1.05, 0.6, 0.42, 0.075, m.hull, s * 0.1), r, fold);
    add(WINGS, upright(s * tx, ty - 0.2, ty + 0.76, -2.4, 0.09, 0.07, 0, 0.5, glow, s * 0.1), r, fold);
    // Rocket pods swing up out of the engine deck on pylons.
    const x = s * rx, at = [s * rx * 0.55, 0.5, rz], small = [0.35, 0.3, 0.45], turn = s * 1.1, R = 0.25;
    add(REAR, lathe([[R * 0.86, -1.02], [R, -0.94], [R * 1.04, -0.2], [R, 0.5], [R * 0.78, 0.86], [R * 0.42, 1.1], [0, 1.2]], m.hull, x, ry, rz, 18), at, turn, small);
    for (const q of [-0.62, 0.36]) add(REAR, lathe([[R * 1.02, q - 0.11], [R * 1.1, q - 0.09], [R * 1.1, q + 0.09], [R * 1.02, q + 0.11]], q > 0 ? m.accent : metal, x, ry, rz, 18), at, turn, small);
    add(REAR, lathe([[R * 1.1, -0.38], [R * 1.13, -0.36], [R * 1.13, -0.31], [R * 1.1, -0.29]], glow, x, ry, rz, 18), at, turn, small);
    add(REAR, lathe([[R * 1.36, -1.6], [R * 1.3, -1.56], [R * 1.05, -1.36], [R * 0.72, -1.12], [R * 0.8, -1.0]], m.chrome, x, ry, rz, 20), at, turn, small);
    add(REAR, lathe([[R * 0.7, -1.12], [R * 0.95, -1.36], [R * 1.28, -1.58]], m.burnt, x, ry, rz, 18), at, turn, small);
    add(REAR, lathe([[R * 1.28, -1.6], [R * 1.38, -1.62], [R * 1.4, -1.57], [R * 1.34, -1.55]], glow, x, ry, rz, 20), at, turn, small);
    add(REAR, lathe([[0, -1.1], [R * 0.72, -1.1]], glow, x, ry, rz, 12), at, turn, small);
    add(REAR, skin([oval(rz - 0.7, 0.1, 0.62, x * 0.86, ry - 0.42, 0.7, 8), oval(rz + 0.45, 0.13, 0.62, x * 0.86, ry - 0.42, 0.7, 8)], dark, { along: 1, around: 1 }), at, turn, small);
    for (const a of [0.5, 2.1]) add(REAR, upright(x + s * Math.sin(a) * R, ry + Math.cos(a) * R, ry + Math.cos(a) * R * 2.2, rz - 0.55, 0.5, 0.26, 0.26, 0.08, m.accent, s * Math.sin(a) * R * 1.2), at, turn, small);
    jets.push(new THREE.Vector3(x, ry, rz - 1.45).applyMatrix4(fit).toArray());
  });
  add(FOILS, foil([{ x: -c.foil * 0.8 - 0.65, y: c.keel - 1.0, z: -2.42, chord: 0.36 }, { x: 0, y: c.keel - 1.04, z: -2.3, chord: 0.5 }, { x: c.foil * 0.8 + 0.65, y: c.keel - 1.0, z: -2.42, chord: 0.36 }], 0.13, metal), [0, c.keel + 0.25, -2.5]);
  // Upper spoiler: rises off the stock wing on two struts.
  const [wy, wz, span] = c.wing, w = span * 0.62, pivot = [0, wy, wz], flat = [0.72, 0.04, 0.7], q = (x, d = 0, chord = 0.68) => ({ x, y: wy + 0.84 + 0.05 * (x / w) ** 2, z: wz + 0.24 + d - 0.12 * Math.abs(x / w), chord });
  add(REAR, foil([q(-w), q(0), q(w)], 0.1, m.accent), pivot, 0, flat);
  add(REAR, foil([q(-w, -0.66, 0.09), q(0, -0.66, 0.09), q(w, -0.66, 0.09)], 0.6, glow), pivot, 0, flat);
  sides((s) => {
    add(REAR, upright(s * span * 0.27, wy, wy + 0.84, wz + 0.22, 0.44, 0.32, 0.14, 0.12, metal), pivot, 0, flat);
    add(REAR, upright(s * (w + 0.02), wy + 0.56, wy + 1.22, wz + 0.3, 0.95, 0.6, 0.3, 0.05, m.hull), pivot, 0, flat);
  });
  return { geo: morph(list), jets };
}

/** Bake parts into one geometry: base positions folded, one relative morph target per stage that deploys them. */
function morph(list) {
  const count = list.reduce((n, p) => n + p.geo.attributes.position.count, 0), blank = () => new Float32Array(count * 3);
  const pos = blank(), nor = blank(), col = blank(), mat = new Float32Array(count * 4), uv = new Float32Array(count * 2), dp = [blank(), blank(), blank()], dn = [blank(), blank(), blank()], idx = [];
  const v = new THREE.Vector3(), n = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1);
  let at = 0;
  for (const { geo, stage, pivot: c, turn, squash } of list) {
    const P = geo.attributes.position, N = geo.attributes.normal, k = new THREE.Vector3(...squash);
    col.set(geo.attributes.color.array, at * 3); mat.set(geo.attributes.aMat.array, at * 4); uv.set(geo.attributes.uv.array, at * 2);
    for (const i of geo.index.array) idx.push(at + i);
    for (let i = 0; i < P.count; i++, at++) {
      v.fromBufferAttribute(P, i).sub(c).multiply(k).applyAxisAngle(Z, turn).add(c); n.fromBufferAttribute(N, i).applyAxisAngle(Z, turn);
      v.toArray(pos, at * 3); n.toArray(nor, at * 3);
      dp[stage].set([P.getX(i) - v.x, P.getY(i) - v.y, P.getZ(i) - v.z], at * 3);
      dn[stage].set([N.getX(i) - n.x, N.getY(i) - n.y, N.getZ(i) - n.z], at * 3);
    }
    geo.dispose();
  }
  const g = new THREE.BufferGeometry(), attr = (a, s = 3) => new THREE.BufferAttribute(a, s);
  g.setAttribute('position', attr(pos)); g.setAttribute('normal', attr(nor)); g.setAttribute('uv', attr(uv, 2)); g.setAttribute('color', attr(col)); g.setAttribute('aMat', attr(mat, 4)); g.setIndex(idx);
  g.morphAttributes.position = dp.map((a) => attr(a)); g.morphAttributes.normal = dn.map((a) => attr(a)); g.morphTargetsRelative = true;
  return g;
}

/** The boat's accent as light. Dark or grey accents borrow the hull colour, then plain ice blue. */
export function glowColor(def) {
  const c = new THREE.Color(), h = {};
  for (const src of [def.colors.accent, def.colors.hull, '#38c8ff']) {
    c.set(src).getHSL(h);
    if (h.s > 0.45 && h.l > 0.3) break;
  }
  return c.setHSL(h.h, 1, 0.55);
}

/** Clearcoat paint whose finish comes from the aMat vertex attribute (see boatGeo.js). */
function bodyMaterial(map, light, board) {
  const u = { uLamp: { value: new THREE.Color() }, uBoost: { value: light.clone() }, uGlow: { value: 0 }, uBoard: { value: board } };
  const m = new THREE.MeshPhysicalMaterial({ map, vertexColors: true, clearcoat: 1, clearcoatRoughness: 0.07, envMapIntensity: 1.25 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aMat; varying vec4 vMat;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMat = aMat;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vMat; uniform vec3 uLamp; uniform vec3 uBoost; uniform float uGlow; uniform float uBoard;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vMat.y;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vMat.x;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = vMat.w < -0.5 ? uLamp : vMat.w > 1.5 ? diffuseColor.rgb * uBoard : uBoost * uGlow * vMat.w;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat *= vMat.z;');
  };
  m.customProgramCacheKey = () => 'stormwake-body';
  m.uniforms = u; return m;
}

// ---- rocket flames ----
const RINGS = 14, SEG = 12;
let flameMat;
/** All of a boat's exhausts in one mesh: `aFlame` is the nozzle it leaves from, `position` is (angle x, angle y, 0 nozzle .. 1 tip). */
function flameGeometry(jets) {
  const pos = [], from = [], kind = [], idx = [];
  for (const j of jets) for (const core of [0, 1]) {
    const base = pos.length / 3;
    for (let r = 0; r <= RINGS; r++) for (let i = 0; i <= SEG; i++) { const a = (i / SEG) * Math.PI * 2; pos.push(Math.cos(a), Math.sin(a), r / RINGS); from.push(...j); kind.push(core); }
    for (let r = 0; r < RINGS; r++) for (let i = 0; i < SEG; i++) { const a = base + r * (SEG + 1) + i, b = a + SEG + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aFlame', new THREE.Float32BufferAttribute(from, 3)); g.setAttribute('aCore', new THREE.Float32BufferAttribute(kind, 1)); g.setIndex(idx);
  return g;
}
function flameMaterial(light) {
  flameMat ||= new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uBurn: { value: 0 }, uTime: { value: 0 }, uTint: { value: new THREE.Color() } },
    vertexShader: /* glsl */ `
      attribute vec3 aFlame; attribute float aCore; uniform float uBurn; uniform float uTime;
      varying float vT; varying float vCore; varying vec3 vN; varying vec3 vP; varying vec3 vAxis;
      void main() {
        float t = position.z, core = aCore; vT = t; vCore = core;
        float len = (0.5 + 5.2 * uBurn) * mix(1.0, 0.5, core) * (1.0 + 0.09 * sin(uTime * 61.0 + aFlame.x * 9.0) + 0.06 * sin(uTime * 97.0));
        // Swells out of the bell, then necks down to a point.
        float w = mix(0.27, 0.15, core) * (0.62 + 0.38 * uBurn) * (1.0 + 0.35 * sin(min(t * 4.0, 1.0) * 3.14159)) * pow(max(1.0 - t, 0.0), 0.75);
        w *= 1.0 + 0.1 * uBurn * sin(t * 30.0 - uTime * 80.0) * (1.0 - t);
        vec4 mv = modelViewMatrix * vec4(aFlame + vec3(position.xy * w, -len * t), 1.0);
        vN = normalMatrix * vec3(position.xy, 0.0); vAxis = normalMatrix * vec3(0.0, 0.0, 1.0); vP = mv.xyz;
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

const BODY_DEPTH = plainDepth(), KIT_DEPTH = plainDepth(THREE.DoubleSide);   // apart, because sharing one between morphing and plain meshes makes three.js swap programs
const kits = new WeakMap();

export function createBoatModel(def, { number = 1, label = def.name, night = false } = {}) {
  const shape = boatShape(def), group = new THREE.Group();
  if (!kits.has(shape)) { const k = kit(shape); kits.set(shape, { ...k, flames: flameGeometry(k.jets) }); }
  const boost = kits.get(shape), jets = boost.jets, light = glowColor(def);
  group.rotation.order = 'YXZ';
  const map = liveryTexture(def, shape.style.design, String(number), label), board = night ? 0.7 : 0.25;
  const paint = bodyMaterial(map, light, board), moving = bodyMaterial(map, light, board);
  const body = new THREE.Mesh(shape.body, paint); body.castShadow = body.receiveShadow = true; body.customDepthMaterial = BODY_DEPTH;
  const parts = new THREE.Mesh(boost.geo, moving); parts.castShadow = parts.receiveShadow = true; parts.customDepthMaterial = KIT_DEPTH;
  parts.frustumCulled = false;                   // its bounds are those of the folded pose
  const flame = new THREE.Mesh(boost.flames, flameMaterial(light)); flame.frustumCulled = false; flame.renderOrder = 7;
  group.add(body, parts, flame);
  const glass = shape.glass && new THREE.MeshPhysicalMaterial({ color: '#071019', metalness: 0.3, roughness: 0.06, clearcoat: 1, envMapIntensity: 1.1, transparent: true, opacity: 0.8 });
  if (glass) group.add(new THREE.Mesh(shape.glass, glass));
  const idle = new THREE.Color('#ff2010').multiplyScalar(night ? 2.4 : 1.1), hot = new THREE.Color('#ff8a3c').multiplyScalar(5);
  const stage = (a, b) => { const x = Math.min(1, Math.max(0, (t - a) / (b - a))) - 1; return 1 + 2.4 * x * x * x + 1.4 * x * x; };   // eases out with a small overshoot
  let burn = 0, t = 0, flash = 0, was = false, lit = false, frames = 0, ride = 0;
  return {
    group, jets, light, lift: 0, deploy: 0, burn: 0,
    /** `armed`: there is boost in the meter, so wear the rocket form. `boosting`: the rockets are firing. */
    update(dt, armed, boosting, time, speed = 0) {
      burn += ((boosting ? 1 : 0) - burn) * Math.min(1, dt * 10);
      paint.uniforms.uLamp.value.copy(idle).lerp(hot, burn);
      // Deploy in 0.4 s, fold away in 0.5. `t` only ever slides, so a change of mind reverses mid-move without a jump.
      if ((armed && !was) || (boosting && !lit)) flash = 1;
      was = armed; lit = boosting; flash = Math.max(0, flash - dt * 2.6);
      t = Math.min(1, Math.max(0, t + (armed ? dt / 0.4 : -dt / 0.5)));
      const down = stage(0, 0.65), out = stage(0.15, 0.85), rear = stage(0.35, 1);
      const glow = t * (0.3 + burn * (0.6 + 0.15 * Math.sin(time * 23))) + flash * 0.8;
      ride += (smooth(4, 22, Math.abs(speed)) - ride) * Math.min(1, dt * 3);      // foils only carry the hull at speed
      this.deploy = t; this.burn = burn * t; this.lift = down * (0.2 + 0.52 * ride);
      group.scale.set(1 + 0.05 * out, 1, 1 + 0.02 * out);
      // Drawn for the first few frames even when folded, so the shaders compile on the grid and not on the first pickup.
      parts.visible = flame.visible = t > 0 || frames < 4;
      parts.morphTargetInfluences[FOILS] = down; parts.morphTargetInfluences[WINGS] = out; parts.morphTargetInfluences[REAR] = rear;
      paint.uniforms.uGlow.value = moving.uniforms.uGlow.value = glow * 0.35;
      moving.uniforms.uLamp.value.copy(light).multiplyScalar(0.5 + glow * 2.2);
      // A pilot flame shows the rockets are ready; the button opens them up.
      const f = flame.material.uniforms; f.uTime.value = time; f.uBurn.value = clamp(rear, 0, 1) * (burn * (1 + flash * 0.35)); f.uTint.value.copy(light).multiplyScalar(clamp(rear, 0, 1) * (0.5 + 0.5 * burn));
      frames++;
    },
    dispose() { for (const m of [paint, moving, glass, flame.material]) m?.dispose(); map.dispose(); },
  };
}
