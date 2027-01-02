import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { configureWaves, showToys, toyState, waterLevel, waveHeight, waveSample, waveState } from './waves.js';
import { makeFoamTexture, makeNoiseTexture, canvasTexture, plainDepth, softNear, shyInstances } from './glsl.js';
import { createWater, bakeShore } from './water.js';
import { createSky } from './sky.js';
import { WeatherView } from './weatherView.js';
import { Particles } from './particles.js';
import { buildBanks, Falls } from './terrain.js';
import { SIGHT, Stages } from './stages.js';
import { CLEAR } from './places.js';
import { Landmarks } from './landmarks.js';
import { Dressing, Shore, themeOf } from './shores.js';
import { inSquares, landMaterial, soften } from './land.js';
import { tileFor } from './models.js';
import { resolveTheme } from './content.js';
import { clamp, rng } from './util.js';

const C = (c) => new THREE.Color(c);
const BIOMES = {
  tropical: { low: '#e9d3a0', mid: '#4c9a3c', high: '#2f6f37', rock: '#8b7760', plants: 'palm', elev: 0.42 },
  arctic: { low: '#66727e', mid: '#8b98a3', high: '#f4faff', rock: '#4f5a66', plants: 'pine', elev: 0.36 },
  neon: { low: '#1b1d2e', mid: '#23263b', high: '#2c3050', rock: '#161826', plants: 'city', elev: 0.4 },
  storm: { low: '#4d4a47', mid: '#4e5a46', high: '#394636', rock: '#3c3b3d', plants: 'pine', elev: 0.45 },
};
const DEPTH = plainDepth();
let noiseTex, foamTex;
const SQUARE = 600; // a circuit's land is drawn in squares this wide, metres
const SPAN = 78; // half-width of the area covered by sun shadows, metres
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Euler();
const mat4 = (x, y, z, ry = 0, sx = 1, sy = sx, sz = sx, rx = 0, rz = 0) =>
  M.compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz, 'YXZ')), S.set(sx, sy, sz));

function tint(geo, color, fn) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const p = g.attributes.position, c = new Float32Array(p.count * 3), k = C(color), t = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    t.copy(k); if (fn) fn(t, p.getX(i), p.getY(i), p.getZ(i));
    c.set([t.r, t.g, t.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.deleteAttribute('uv');
  return g;
}

/** Where channel buoys belong: down the outside of bends, both sides of a hidden mouth's approach, and wherever the sea is open and nothing
 *  else shows the edge. Nowhere else: the coast does that. */
export function markSpots(track, shore) {
  const out = [], last = { '-1': -1e9, 1: -1e9 }, sea = (s, side) => (track.h && Math.abs(track.heightAt(s)) > 2 ? 1 : shore ? shore.cover(s, side) : 0);
  for (let s = track.first + 6; s < track.last - 6; s += 3) for (const side of [-1, 1]) {
    const k = track.k[track.index(s)], bend = Math.abs(k) > 0.0055 && Math.sign(k) === -side, open = sea(s, side) < 0.5;
    if (s - last[side] < (bend ? 34 : open ? 42 : 150)) continue;
    last[side] = s; out.push({ s, side });
  }
  return out;
}

/** Everything visible for one track except the boats. */
export class World {
  /** `scenery`: the content's direction for this track, or null. */
  constructor(renderer, track, scenery = null) {
    this.track = track; this.direction = scenery;
    const th = (this.theme = resolveTheme(track.def));
    configureWaves(th.waveAmp, th.waveSpeed, (this.levels = track.levelField()));
    noiseTex ||= makeNoiseTexture(); foamTex ||= makeFoamTexture();
    this.rand = rng(th.seed);
    this.scene = new THREE.Scene();
    this.bob = []; this.plantMeshes = []; this.edges = [];
    /** Who is being looked at, as of the last frame: only what is near them has to move. Empty means everything does. */
    this.eyes = new Set(); this.seen = new Set();
    /** How much more scenery a long sprint needs to be as full as a short one. */
    this.stretch = track.open ? Math.max(1, (track.last - track.first) / 3850) : 1;
    /** What changes along a sprint. Null on a circuit. */
    this.stages = track.open ? new Stages(this) : null;
    this._uniforms(th);
    this._lights(renderer, th);
    this.sky = createSky(this.uniforms);
    this.water = createWater(this.uniforms);
    this.particles = new Particles(this.uniforms);
    this.scene.add(this.sky, this.water, this.particles.mesh);
    this.falls = new Falls(track, this.uniforms, this.scene);
    let low = 0, high = 0; for (const y of this.levels?.data || []) { if (y < low) low = y; if (y > high) high = y; }
    /** No water above or below these: the course's heights, with room for storm waves, whirlpools and the grid tucked under a fall. */
    this.depths = [low - 25, high + 25];
    this._scenery(th);
    this._markers(th);
    this._props(th);
    this.stages?.build();
    this.dressing = new Dressing(this, this.shore);
    this._shore(th);
    this._casters();
    this.weather = new WeatherView(this);
  }

  /** The course heights as a texture, read texel by texel in the shaders so that they agree with the physics to the millimetre. */
  _levelTexture() {
    const f = this.levels, t = new THREE.DataTexture(f ? f.data : new Float32Array(1), f ? f.n : 1, f ? f.m : 1, THREE.RedFormat, THREE.FloatType);
    t.internalFormat = 'R32F'; t.magFilter = t.minFilter = THREE.NearestFilter; t.needsUpdate = true;
    return t;
  }

  _uniforms(th) {
    const sky = C(th.sky), fog = C(th.fog), water = C(th.water), sun = C(th.sun);
    const top = th.night ? sky.clone().multiplyScalar(0.45)
      : th.sunset ? sky.clone().lerp(C('#2c3f86'), 0.72) : sky.clone().multiplyScalar(0.55).lerp(C('#1c4f9c'), 0.25);
    const deep = water.clone().multiplyScalar(th.night ? 0.35 : 0.55);
    const crest = water.clone().lerp(th.biome === 'arctic' ? C('#6fc3cf') : C('#3fe0cf'), th.night ? 0.12 : 0.5);
    const az = this.track.at(0).yaw + 0.55, el = th.sunset ? 0.17 : BIOMES[th.biome].elev;
    this.sunDir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).normalize();
    this.fogDensity = th.night ? 0.0021 : th.biome === 'arctic' ? 0.0019 : 0.0015;
    this.uniforms = {
      uTime: { value: 0 }, uAmp: { value: waveState.amp }, uWaveSpeed: { value: waveState.speed }, uCenter: { value: new THREE.Vector2() },
      uLevel: { value: this._levelTexture() }, uLevelBox: { value: this.levels ? new THREE.Vector4(this.levels.x0, this.levels.z0, this.levels.k, this.levels.n) : new THREE.Vector4() },
      uNoise: { value: noiseTex }, uFoam: { value: tileFor('foam') || foamTex }, uPuff: { value: foamTex }, uFresnelMax: { value: th.sunset ? 0.42 : 0.55 }, uDeep: { value: deep }, uCrest: { value: crest },
      uSkyTop: { value: top }, uSkyMid: { value: sky }, uFogColor: { value: fog }, uSunDir: { value: this.sunDir }, uSunColor: { value: sun },
      uNight: { value: th.night ? 1 : 0 }, uClouds: { value: clamp(waveState.amp * 0.6, 0.35, 1) }, uFogDensity: { value: this.fogDensity },
      uShadowMap: { value: null }, uShadowMat: { value: new THREE.Matrix4() }, uShadowOn: { value: 0 }, uShadowTexel: { value: 1 / 2048 },
      uRain: { value: 0 }, uFlash: { value: 0 }, uBolt: { value: new THREE.Vector2() },
      uPools: { value: toyState.pools }, uTurn: { value: toyState.turn }, uLanes: { value: toyState.lanes }, uLaneSize: { value: toyState.size }, uLaneWave: { value: toyState.wave }, uToys: { value: toyState.count },
      uShore: { value: null }, uShoreBox: { value: new THREE.Vector4() },
    };
    this.scene.fog = new THREE.FogExp2(fog, this.fogDensity);
  }

  _lights(renderer, th) {
    const hemi = new THREE.HemisphereLight(C(th.sky).lerp(C('#ffffff'), 0.45), C(th.water), th.night ? 1.3 : 1.25);
    const sun = new THREE.DirectionalLight(C(th.sun), th.night ? 1.6 : 2.9);
    // Light from a little higher than the visible sun: at sunset, true shadows would black out whole bays.
    const flat = Math.hypot(this.sunDir.x, this.sunDir.z), el = Math.max(Math.asin(this.sunDir.y), 0.44);
    this.lightDir = new THREE.Vector3((this.sunDir.x / flat) * Math.cos(el), Math.sin(el), (this.sunDir.z / flat) * Math.cos(el));
    sun.position.copy(this.lightDir).multiplyScalar(100);
    Object.assign(sun.shadow.camera, { left: -SPAN, right: SPAN, top: SPAN, bottom: -SPAN, near: 1, far: 480 });
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.12;
    sun.shadow.intensity = th.night ? 0.75 : 0.88;
    this.uniforms.uShadowMat.value = sun.shadow.matrix;
    this.sun = sun; this.hemi = hemi;
    this.lightX = new THREE.Vector3(0, 1, 0).cross(this.lightDir).normalize();
    this.lightY = this.lightDir.clone().cross(this.lightX);
    // Weak fill from behind the camera keeps boats readable against the sun.
    const fill = new THREE.DirectionalLight(C(th.fog), 0.7);
    fill.position.copy(this.sunDir).multiplyScalar(-60).setY(50);
    this.scene.add(hemi, sun, sun.target, fill);
    const envScene = new THREE.Scene(); const dome = createSky(this.uniforms, true); envScene.add(dome);
    const pm = new THREE.PMREMGenerator(renderer);
    this.env = pm.fromScene(envScene, 0, 0.1, 100);
    this.scene.environment = this.env.texture;
    this.scene.environmentIntensity = th.night ? 0.9 : 0.65;
    pm.dispose(); dome.geometry.dispose(); dome.material.dispose();
  }

  /** `size` is the shadow map resolution, 0 for no shadows. `plants` lets trees cast too. */
  setShadows(size, plants) {
    const { sun, uniforms: u } = this;
    for (const m of this.plantMeshes) m.castShadow = plants;
    if (sun.shadow.mapSize.x !== size || !size) { sun.shadow.map?.dispose(); sun.shadow.map = null; u.uShadowMap.value = null; }
    if (size) sun.shadow.mapSize.set(size, size);
    sun.castShadow = size > 0; u.uShadowOn.value = 0; u.uShadowTexel.value = 1 / (size || 1);
  }

  /** Centre the shadow map on the water this camera is looking at. Call before every viewport. */
  aim(cam, focus) {
    const { sun, uniforms: u } = this;
    if (!sun.castShadow) return;
    const e = cam.matrixWorld.elements, l = Math.hypot(e[8], e[10]) || 1, ahead = SPAN * 0.62;
    const c = P.set(focus.x - (e[8] / l) * ahead, waterLevel(focus.x, focus.z), focus.z - (e[10] / l) * ahead);
    // Snap to whole texels so shadow edges don't crawl as the boat moves.
    const step = (SPAN * 2) / sun.shadow.mapSize.x, a = c.dot(this.lightX), b = c.dot(this.lightY);
    c.addScaledVector(this.lightX, Math.round(a / step) * step - a).addScaledVector(this.lightY, Math.round(b / step) * step - b);
    sun.target.position.copy(c); sun.position.copy(c).addScaledVector(this.lightDir, 300);
    // The map is created during the first shadow pass, so our own shaders join in a frame later.
    const map = sun.shadow.map;
    u.uShadowMap.value = map ? map.texture : null; u.uShadowOn.value = map ? 1 : 0;
  }

  _casters() {
    this.scene.traverse((o) => {
      if (!o.isMesh || [].concat(o.material).some((m) => m.isShaderMaterial || m.transparent)) return;
      const lit = [].concat(o.material).some((m) => m.isMeshStandardMaterial);
      o.receiveShadow = lit; o.castShadow = lit && !o.userData.quiet; o.customDepthMaterial = DEPTH;
    });
    for (const { mesh } of this.edges) mesh.castShadow = false;
  }

  _shore() {
    const { track } = this, blobs = [];
    for (const o of [...(this.banks?.feet || []), ...(this.stages?.feet || []), ...(this.landmarks?.feet || [])]) blobs.push({ x: o.x, z: o.z, r: o.r, edge: () => o.r });
    for (const o of this.islands) {
      // Radius at which the average slope crosses the waterline.
      const q = Math.min(0.95, 2.6 / ((o.H + 4.2) * (this.theme.biome === 'neon' ? 1 : 0.8)));
      const k = this.theme.biome === 'neon' ? (1 - q) ** 0.125 : Math.sqrt(1 - q ** (1 / 1.15));
      blobs.push({ x: o.x, z: o.z, r: o.R * 1.32, edge: (a) => o.edge(a) * k });
    }
    for (const o of track.rocks) blobs.push({ x: o.x, z: o.z, r: o.r, edge: () => o.r * 0.95 });
    for (const o of this.bergs || []) blobs.push({ x: o.x, z: o.z, r: o.s, edge: () => o.s * 0.9 });
    const { texture, box } = bakeShore(track.bounds, blobs, track.open);
    this.uniforms.uShore.value = texture; this.uniforms.uShoreBox.value.copy(box);
  }

  _scenery(th) {
    const { rand, track } = this, B = BIOMES[th.biome], b = track.bounds;
    const islands = [], end = track.def.finale && track.open ? track.at(track.length, 0, {}) : null;
    const attempt = (n, rMin, rMax, near, far, hk) => {
      for (let i = 0; i < n; i++) {
        const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * (b.r + far), R = rMin + rand() * (rMax - rMin);
        let x = b.cx + Math.cos(a) * d, z = b.cz + Math.sin(a) * d;
        // Round a circuit, but along a sprint, where a circle would leave most of them out of sight.
        if (track.open) { const p = track.at(track.first - far + rand() * (track.last - track.first + far * 2), (rand() < 0.5 ? -1 : 1) * (track.half + near + R * 1.3 + rand() ** 1.4 * far), {}); x = p.x; z = p.z; if (rand() < 0.15) { x += (rand() - 0.5) * far; z += (rand() - 0.5) * far; } }
        if (track.distance(x, z, true) < track.half + near + R * 1.25) continue;
        if (islands.some((o) => Math.hypot(o.x - x, o.z - z) < (o.R + R) * 0.8)) continue;
        if (end) { const along = (x - end.x) * end.tx + (z - end.z) * end.tz, off = Math.abs((z - end.z) * end.tx - (x - end.x) * end.tz); if (along > CLEAR.from && along < CLEAR.to && off < CLEAR.wide + R) continue; }      // the landmark at the end has the view to itself
        islands.push({ x, z, R, H: R * (hk + rand() * hk) });
      }
    };
    const { stretch } = this, more = track.open ? 2 * stretch : 1;
    attempt(60 * stretch, 110, 190, 90, 700, th.biome === 'arctic' ? 0.55 : th.biome === 'neon' ? 0.05 : 0.32);
    attempt(260 * more, 26, 60, 14, 220, th.biome === 'neon' ? 0.05 : th.biome === 'arctic' ? 0.5 : 0.26);
    attempt(260 * more, 9, 20, 11, 60, th.biome === 'neon' ? 0.12 : 0.35);

    let low = C(B.low), mid = C(B.mid), high = C(B.high), rock = C(B.rock), t = new THREE.Color();
    // The content's palette pulls the shore and the rock towards the course's own colours.
    if (this.direction && !this.stages) { const k = th.biome === 'tropical' ? 0.35 : 0.5; low.lerp(C(this.direction.shore), k); rock.lerp(C(this.direction.shadow), 0.3).lerp(C(this.direction.shore), 0.2); if (this.direction.landmark === 'mesas') { mid.lerp(C(this.direction.shore), 0.6); high.lerp(C(this.direction.shore), 0.75); } if (this.direction.landmark === 'viaduct') { mid.lerp(C('#6f8f6a'), 0.5); } }
    const geos = [];
    const RINGS = 10, SEG = 32, hash = (x, z) => { const q = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return q - Math.floor(q); };
    const fair = { low, mid, high, rock };
    for (const o of islands) {
      if (this.stages) ({ low, mid, high, rock } = this.stages.look(track.locate(o.x, o.z, -1).s) || fair);
      const ph = [rand() * 6, rand() * 6, rand() * 6];
      o.edge = (a) => o.R * (1 + 0.16 * Math.sin(a * 2 + ph[0]) + 0.1 * Math.sin(a * 3 + ph[1]) + 0.05 * Math.sin(a * 7 + ph[2]));
      o.height = (a, r) => {
        const lump = 0.72 + 0.28 * Math.sin(a * 3 + r * 5 + ph[1]) * Math.sin(a * 2 - r * 7 + ph[2]) + 0.1 * (1 - Math.abs(Math.sin(a * 4.5 + r * 3 + ph[0]))) * Math.sin(r * 3.14);
        const prof = th.biome === 'neon' ? 1 - r ** 8 : (1 - r * r) ** 1.15;
        return -2.6 + (o.H + 4.2) * prof * (th.biome === 'neon' ? 1 : lump);
      };
      const pos = [], col = [];
      const vtx = (i, j) => {
        const r = i / RINGS, a = (j / SEG) * Math.PI * 2, e = o.edge(a) * r;
        return [o.x + Math.cos(a) * e, o.height(a, r), o.z + Math.sin(a) * e];
      };
      const tri = (p, q, s) => {
        pos.push(...p, ...q, ...s);
        const y = (p[1] + q[1] + s[1]) / 3, n = new THREE.Vector3().crossVectors(new THREE.Vector3(q[0] - p[0], q[1] - p[1], q[2] - p[2]), new THREE.Vector3(s[0] - p[0], s[1] - p[1], s[2] - p[2])).normalize();
        const h = clamp((y - 1.8) / (o.H * 0.75 + 0.1), 0, 1);
        if (y < 2.2) t.copy(low); else t.copy(mid).lerp(high, h);
        if (n.y < 0.72) t.lerp(rock, clamp((0.72 - n.y) * 4, 0, 0.85));
        t.multiplyScalar(0.92 + 0.16 * hash(p[0], p[2]));
        for (let k = 0; k < 3; k++) col.push(t.r, t.g, t.b);
      };
      const net = []; for (let i = 0; i <= RINGS; i++) for (let j = 0; j <= SEG; j++) net.push(vtx(i, j));       // each point is shared by up to six triangles
      for (let i = 0; i < RINGS; i++) for (let j = 0; j < SEG; j++) {
        const o0 = i * (SEG + 1) + j, p = net[o0], q = net[o0 + 1], r = net[o0 + SEG + 1], s = net[o0 + SEG + 2];
        if (i) tri(p, q, r);
        tri(q, s, r);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      geos.push(soften(g));
    }
    if (geos.length) {
      const mat = landMaterial(this, { grain: th.biome === 'neon' ? 0.4 : 1 }), parts = new Map();
      // A sprint is cut into stretches, so that the far end isn't drawn from the start. A circuit goes by squares of the map, so that neither
      // what is behind a camera nor what is outside the sun's shadow box is drawn. Whole islands either way.
      geos.forEach((g, i) => { const k = this.stages ? Math.floor(track.locate(islands[i].x, islands[i].z, -1).s / 500) : `${Math.floor(islands[i].x / SQUARE)},${Math.floor(islands[i].z / SQUARE)}`; if (!parts.has(k)) parts.set(k, []); parts.get(k).push(g); });
      for (const part of parts.values()) { const land = new THREE.Mesh(mergeGeometries(part), mat); this.scene.add(land); if (this.stages) { land.geometry.computeBoundingSphere(); this.stages.keep(land, land.geometry.boundingSphere); } }
      geos.forEach((g) => g.dispose());
    }
    this.islands = islands;
    if (themeOf(track.def.id, th.biome).coast === 'quay') for (const [k, c] of [[low, '#6a6f86'], [mid, '#7d8296'], [high, '#8b90a2'], [rock, '#5c6178']]) k.lerp(C(c), th.night ? 0.42 : 0.62);      // built of concrete
    this.tones = fair; this.shore = new Shore(track, th.biome, this.stages && ((s) => this.stages.leg(s).set));
    this.banks = buildBanks(track, { ...fair, shore: this.shore, at: this.stages && ((s) => this.stages.look(s) || fair) }, th.night);
    const { wild = 1 } = this.shore.theme; if (this.banks && wild < 1) this.banks.spots = this.banks.spots.filter(() => rand() < wild);
    if (this.banks) { const { mesh } = this.banks; mesh.geometry = soften(mesh.geometry); mesh.material.dispose(); mesh.material = landMaterial(this, { strata: 0.9, grain: th.biome === 'neon' ? 0.4 : 1 }); if (this.stages) this.stages.cut(mesh); else { for (const part of inSquares(mesh.geometry, SQUARE)) this.scene.add(new THREE.Mesh(part, mesh.material)); mesh.geometry.dispose(); } if (this.banks.strips) this.scene.add(this.banks.strips); }
    this.landmarks = this.direction && !this.stages ? new Landmarks(this, this.direction) : null;
    this._plants(B.plants, islands);
    if (th.biome !== 'neon') this._undergrowth(th, islands);
    if (th.biome === 'arctic') this._icebergs();
  }

  _instances(geo, mat, list, plant = false, quiet = false) {
    if (!list.length) return null;
    // Along a sprint everything comes in stretches, so that length costs nothing but memory.
    if (this.stages) {
      const from = this.stages.blocks.length; this.stages.add(geo, mat, plant ? list.filter((o) => this.stages.green({ x: o.m.elements[12], z: o.m.elements[14] })) : list);
      for (const { mesh } of this.stages.blocks.slice(from)) { if (plant) this.plantMeshes.push(mesh); mesh.userData.quiet = quiet; } return null;
    }
    const m = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((o, i) => { m.setMatrixAt(i, o.m); if (o.c) m.setColorAt(i, o.c); });
    m.frustumCulled = false;
    this.scene.add(m); if (plant) this.plantMeshes.push(m);
    return m;
  }

  /** The same, cut into squares of the map so that what is out of sight costs nothing. `quiet`: too small to be worth a shadow. */
  _scatter(geo, mat, list, { plant = false, quiet = false, cell = 260 } = {}) {
    if (this.stages) { this._instances(geo, mat, list, plant, quiet); return; }
    const cells = new Map(); for (const o of list) { const k = `${Math.floor(o.m.elements[12] / cell)},${Math.floor(o.m.elements[14] / cell)}`; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(o); }
    for (const part of cells.values()) { const m = this._instances(geo, mat, part, plant); m.computeBoundingSphere(); m.frustumCulled = true; m.userData.quiet = quiet; }
  }

  /** The ground's own material, for boulders that lie on it. */
  stone() { return (this.boulder ||= landMaterial(this)); }

  _spots(islands, per, rLo, rHi, max, yMin = 1.6) {
    const out = [], { rand } = this;
    for (const o of [...islands].reverse()) {   // small, near islands first
      const n = Math.min(40, Math.round(o.R * per));
      for (let i = 0; i < n && out.length < max; i++) {
        const a = rand() * Math.PI * 2, r = rLo + Math.sqrt(rand()) * (rHi - rLo), y = o.height(a, r);
        if (y > yMin) out.push({ x: o.x + Math.cos(a) * o.edge(a) * r, y, z: o.z + Math.sin(a) * o.edge(a) * r, o });
      }
    }
    return out;
  }

  _plants(kind, islands) {
    const { rand, track, stretch } = this;
    // On a sprint each leg may grow its own kind.
    if (this.stages && !this.kinds) { this.kinds = true; for (const k of new Set([kind, ...this.stages.legs.map((l) => this.stages.kind(l, kind))])) this._plants(k, islands); return; }
    const here = (list) => (this.stages ? list.filter((s) => this.stages.kind(this.stages.legAt(s), BIOMES[this.theme.biome].plants) === kind) : list);
    if (kind === 'palm') {
      const bits = [];
      for (let i = 0; i < 5; i++) {              // gently curved trunk
        const g = new THREE.CylinderGeometry(0.16 - i * 0.015, 0.2 - i * 0.015, 1.7, 6);
        g.rotateZ(-0.05 - i * 0.05); g.translate(0.03 + i * i * 0.075, 0.7 + i * 1.6, 0); bits.push(tint(g, '#8a6b4a'));
      }
      // Two tiers of fronds, V-shaped, the upper ones reaching and the lower ones hanging, dark at the root and pale at the tip.
      for (let i = 0; i < 12; i++) {
        const top = i < 7, a = (i / (top ? 7 : 5)) * Math.PI * 2 + (top ? 0 : 0.5), len = top ? 3.7 : 3.9, rise = top ? 0.62 : 0.1, drop = top ? 0.2 : 0.23, g = new THREE.PlaneGeometry(1.15, len, 2, 4); g.rotateX(-Math.PI / 2); g.translate(0, 0, len / 2);
        const p = g.attributes.position;
        for (let k = 0; k < p.count; k++) {
          const z = p.getZ(k), w = Math.sin(clamp(z / len, 0.05, 0.97) * Math.PI) ** 0.7 + 0.1;
          p.setX(k, p.getX(k) * w); p.setY(k, rise * z - drop * z * z - Math.abs(p.getX(k)) * 0.55);
        }
        const o = tint(g, top ? '#4f9d3a' : '#2f7a34', (c, x, y, z) => { c.multiplyScalar(0.5 + 0.62 * clamp(z / len, 0, 1)); if (z > len * 0.72) c.lerp(C('#c3b54a'), 0.28); });
        o.rotateY(a); o.translate(1.25, 7.9, 0); bits.push(o);
      }
      for (const a of [0.4, 2.5, 4.4]) bits.push(tint(new THREE.IcosahedronGeometry(0.2, 0).translate(1.25 + Math.cos(a) * 0.28, 7.72, Math.sin(a) * 0.28), '#6b4a2a'));
      const geo = mergeGeometries(bits); geo.computeVertexNormals();
      const list = here([...(this.banks?.spots || []), ...this._spots(islands, 0.6, 0.3, 0.93, track.open ? 1500 * stretch * (this.shore.theme.grove ?? 1) : 460, 0.7)]).map((s) => ({ m: mat4(s.x, s.y - 0.3, s.z, rand() * 6.3, 1.1 + rand() * 0.8).clone() }));
      for (const q of this.leaning || []) list.push({ m: mat4(q.x, q.y, q.z, q.ry, q.k, q.k, q.k, 0, q.tilt).clone() });
      this._scatter(geo, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.8 }), list, { plant: true });
    } else if (kind === 'pine') {
      const bits = [tint(new THREE.CylinderGeometry(0.2, 0.28, 1.6, 6).translate(0, 0.8, 0), '#4b3a2c')];
      for (let i = 0; i < 3; i++) bits.push(tint(new THREE.ConeGeometry(1.7 - i * 0.42, 2.7, 7).translate(0, 2.3 + i * 1.5, 0), '#24473b',
        (c, x, y) => { if (this.theme.biome === 'arctic') c.lerp(C('#e6f1f6'), clamp((y - 1 - i * 1.5) * 0.34, 0, 0.75)); }));
      const list = here([...(this.banks?.spots || []), ...this._spots(islands, 0.55, 0.2, 0.85, track.open ? 1100 * stretch : 420, 2)]).map((s) => ({ m: mat4(s.x, s.y - 0.4, s.z, rand() * 6.3, 0.9 + rand() * 1.1).clone() }));
      this._scatter(mergeGeometries(bits), new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9 }), list, { plant: true });
    } else this._city(this.stages ? here(islands) : islands);
  }

  /** Bushes and boulders along the shores: small, cheap, and what makes a bank look like a place. */
  _undergrowth(th, islands) {
    const { rand } = this, dir = this.direction, bushes = [], stones = [], dry = th.biome === 'arctic' || dir?.landmark === 'mesas', tropic = th.biome === 'tropical';
    const spots = [...(this.banks?.spots || []).flatMap((s) => [0, 1].map(() => ({ x: s.x + (rand() - 0.5) * 5, y: s.y - 0.5, z: s.z + (rand() - 0.5) * 5 }))), ...this._spots(islands, 0.55, 0.45, 0.93, this.track.open ? 700 * this.stretch : 520, 0.9)];
    for (const s of spots) { if (this.stages && !this.stages.green(s)) continue; const k = 0.7 + rand() * 1.1; if (!dry && rand() < 0.75) bushes.push({ m: mat4(s.x, s.y + 0.1, s.z, rand() * 6, k * 1.25, k * 0.85, k * 1.25).clone(), c: C(tropic ? ['#3f8a35', '#5b9c3a', '#2f6f3a', '#c8574a'][Math.floor(rand() ** 1.3 * 4)] : ['#33503d', '#46604a'][Math.floor(rand() * 2)]).multiplyScalar(0.8 + rand() * 0.4) }); else stones.push(s); }
    const rim = []; for (const o of islands) { if (o.R > 70) continue; for (let i = 0, n = Math.min(9, Math.round(o.R * 0.2)); i < n && rim.length < 420 * this.stretch; i++) { const a = rand() * 6.283, r = 0.9 + rand() * 0.07; rim.push({ x: o.x + Math.cos(a) * o.edge(a) * r, y: Math.max(-0.4, o.height(a, r)), z: o.z + Math.sin(a) * o.edge(a) * r }); } }
    const grey = C(BIOMES[th.biome].rock).lerp(C(dir?.shore || '#888888'), 0.25), rocks = [...stones, ...rim].map((s) => { const k = 0.5 + rand() ** 2 * 1.9; return { m: mat4(s.x, s.y + k * 0.1, s.z, rand() * 6, k * 1.2, k * 0.8, k).clone(), c: grey.clone().multiplyScalar(0.75 + rand() * 0.5) }; });
    const leaf = mergeGeometries([[0, 0.45, 0, 0.8], [0.62, 0.3, 0.2, 0.55], [-0.5, 0.32, 0.38, 0.55], [0.05, 0.28, -0.62, 0.55]].map(([x, y, z, r], i) => tint(new THREE.IcosahedronGeometry(r, i ? 0 : 1).scale(1, 0.85, 1).translate(x, y, z), '#ffffff', (c, X, Y) => c.multiplyScalar(0.45 + 0.6 * clamp(Y / 1.1, 0, 1)))));
    const white = this._rockGeo(5, 0.26, 1); white.setAttribute('color', new THREE.BufferAttribute(new Float32Array(white.attributes.position.count * 3).fill(1), 3));
    this._scatter(leaf, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true }), bushes, { quiet: true, cell: 400 }); this._scatter(white, landMaterial(this), rocks, { quiet: true, cell: 400 });
  }

  _city(islands) {
    const { rand } = this;
    const geo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    for (let i = 8; i < 16; i++) geo.attributes.uv.setXY(i, 0.001, 0.001); // no windows on roofs
    const glow = ['#ffd9a0', '#7fd9ff', '#ff8adf'];
    const lists = [[], [], []], strips = [];
    for (const o of islands) {
      const n = Math.round(clamp(o.R * o.R * 0.006, 1, 26));
      const placed = [];
      for (let i = 0; i < n * 3 && placed.length < n; i++) {
        const a = rand() * 6.283, r = Math.sqrt(rand()) * 0.72, w = 5 + rand() * Math.min(16, o.R * 0.35);
        const x = o.x + Math.cos(a) * o.R * r, z = o.z + Math.sin(a) * o.R * r;
        if (placed.some((p) => Math.hypot(p.x - x, p.z - z) < (p.w + w) * 0.62)) continue;
        placed.push({ x, z, w });
        const h = (10 + rand() ** 2 * 62) * (o.R > 60 ? 1.7 : o.R < 20 ? 0.6 : 1), d = w * (0.7 + rand() * 0.6), k = Math.floor(rand() * 3), ry = Math.floor(rand() * 4) * 0.4;
        lists[k].push({ m: mat4(x, 0.6, z, ry, w, h, d).clone() });
        if (rand() < 0.6) strips.push({ m: mat4(x, 0.6 + h, z, ry, w * 1.03, 0.7, d * 1.03).clone(), c: C(['#ff2fa8', '#22d8ff', '#ffb01f', '#8a5bff'][Math.floor(rand() * 4)]).multiplyScalar(1.7) });
      }
    }
    lists.forEach((list, k) => {
      const map = canvasTexture(128, 256, (c, W, H) => {
        c.fillStyle = '#000'; c.fillRect(0, 0, W, H);
        for (let y = 6; y < H - 8; y += 10) for (let x = 6; x < W - 8; x += 12) {
          if (rand() < 0.46) { c.globalAlpha = 0.25 + rand() * 0.75; c.fillStyle = glow[k]; c.fillRect(x, y, 7, 5); }
        }
      });
      this._instances(geo, new THREE.MeshStandardMaterial({ color: '#1d2036', roughness: 0.55, metalness: 0.3, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: this.theme.night ? 1.5 : 0.5 }), list);
    });
    this._instances(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), strips);
  }

  _icebergs() {
    const { rand, track } = this, b = track.bounds, list = [];
    for (let i = 0; i < 400 * this.stretch && list.length < (track.open ? 110 * this.stretch : 60); i++) {
      let x = b.cx + (rand() * 2 - 1) * (b.r + 120), z = b.cz + (rand() * 2 - 1) * (b.r + 120); const s = 2.5 + rand() * 6;
      if (track.open) { const p = track.at(track.first + rand() * (track.last - track.first), (rand() < 0.5 ? -1 : 1) * (track.half + 24 + rand() * 150)); x = p.x; z = p.z; }
      if (track.distance(x, z, true) < track.half + 11 + s * 1.3 || this.islands.some((o) => Math.hypot(o.x - x, o.z - z) < o.R + s)) continue;
      (this.bergs ||= []).push({ x, z, s });
      list.push({ m: mat4(x, -s * 0.15, z, rand() * 6, s, s * (0.5 + rand() * 0.8), s).clone(), c: C('#dff3ff').lerp(C('#8fd0ea'), rand() * 0.6) });
    }
    this._instances(this._rockGeo(11, 0.42), new THREE.MeshStandardMaterial({ roughness: 0.25, flatShading: true, metalness: 0.05 }), list);
  }

  _rockGeo(seed, rough, detail = 2) {
    const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const n = Math.sin(v.x * 3.1 + seed) * Math.sin(v.y * 4.3 + seed * 2) * Math.sin(v.z * 3.7 - seed) + 0.5 * Math.sin(v.x * 7 + v.z * 6 + seed);
      v.multiplyScalar(1 + n * rough); p.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals();
    return g;
  }

  // Floating marks where they say something, chevrons on tight bends, checkpoint pylons.
  _markers(th) {
    const { track } = this, tmp = {};
    const clear = (x, z) => track.distance(x, z) > track.half - 2.5;
    const spots = [], cols = [C(th.night ? '#ff2f7d' : '#ff4a1c'), C(th.night ? '#19e3ff' : '#ffffff')];
    for (const { s, side } of markSpots(track, this.shore)) {
      const i = side > 0 ? 0 : 1;
      track.at(s, side * track.half, tmp);
      if (track.fallAt(s, 4, 0) || track.bank(s, side) > track.half + 4) continue;      // none down a fall, or across the mouth of a hidden path
      if (clear(tmp.x, tmp.z)) spots.push({ s, x: tmp.x, z: tmp.z, m: M.identity().clone(), c: cols[i].clone().multiplyScalar(th.night ? 1.6 : 1) });
    }
    // A channel buoy: float, tapered tower, day mark and lamp. One colour to a side, like in any harbour.
    const g = mergeGeometries([new THREE.CylinderGeometry(0.95, 0.75, 0.7, 12).translate(0, 0.1, 0), new THREE.CylinderGeometry(0.22, 0.62, 1.7, 8).translate(0, 1.25, 0), new THREE.CylinderGeometry(0.46, 0.46, 0.8, 10).translate(0, 2.35, 0), new THREE.SphereGeometry(0.24, 8, 6).translate(0, 3, 0)].map((q) => q.toNonIndexed()));
    const m = shyInstances(1.8, 5)(th.night ? new THREE.MeshBasicMaterial() : new THREE.MeshStandardMaterial({ roughness: 0.4 }));
    // They ride the waves, so they are kept apart from the scenery that never moves, and by stretch on a sprint.
    const parts = new Map(), each = track.open ? 500 : Infinity; spots.forEach((o) => { const k = Math.floor(o.s / each) || 0; if (!parts.has(k)) parts.set(k, []); parts.get(k).push(o); });
    for (const part of parts.values()) {
      const mesh = new THREE.InstancedMesh(g, m, part.length), x = part.reduce((a, o) => a + o.x, 0) / part.length, z = part.reduce((a, o) => a + o.z, 0) / part.length, r = Math.max(...part.map((o) => Math.hypot(o.x - x, o.z - z)));
      part.forEach((o, i) => { mesh.setMatrixAt(i, o.m); mesh.setColorAt(i, o.c); }); mesh.frustumCulled = false; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.scene.add(mesh);
      this.stages?.keep(mesh, { center: { x, z }, radius: r }); this.edges.push({ mesh, spots: part, x, z, r });
    }

    // Checkpoint pylons.
    const py = [], N = track.open ? 0 : track.checkpointCount;       // on a sprint sprintView.js sets up its own
    for (let i = 1; i < N; i++) for (const side of [-1, 1]) {
      track.at(i * track.checkpointLength, side * (track.bank(i * track.checkpointLength, side) + 1.5), tmp);
      if (clear(tmp.x, tmp.z)) py.push({ m: mat4(tmp.x, tmp.y + 3.6, tmp.z, 0, 1).clone(), c: C('#28f0c0').multiplyScalar(1.5) });
    }
    this._instances(new THREE.CylinderGeometry(0.28, 0.45, 9, 8), shyInstances(2.5, 7)(new THREE.MeshBasicMaterial()), py);
    // Jumps that cut a corner put the camera right through these, so they melt away as it gets close.
    this._instances(new THREE.CylinderGeometry(1.1, 1.1, 46, 12, 1, true).translate(0, 20, 0),
      softNear(5, 26)(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.2, map: canvasTexture(4, 128, (c, W, H) => {
        const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#000'); g.addColorStop(1, '#fff'); c.fillStyle = g; c.fillRect(0, 0, W, H);
      }), blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })), py);

    // Chevron boards facing oncoming boats on the outside of bends.
    const board = (dir) => canvasTexture(256, 96, (c, W, H) => {
      c.fillStyle = th.night ? '#12061f' : '#10151d'; c.fillRect(0, 0, W, H);
      c.strokeStyle = th.night ? '#ff43c0' : '#ffc61a'; c.lineWidth = 20; c.lineJoin = 'miter';
      for (let i = 0; i < 3; i++) { const x = 45 + i * 72; c.beginPath(); c.moveTo(x - 15 * dir, 14); c.lineTo(x + 20 * dir, H / 2); c.lineTo(x - 15 * dir, H - 14); c.stroke(); }
    });
    const lists = { 1: [], '-1': [] };
    for (let s = 20; s < track.length - 20; s += 26) {
      const k = track.k[track.index(s)];
      if (Math.abs(k) < 0.011) continue;
      const side = -Math.sign(k);
      track.at(s, side * (track.bank(s, side) + 5), tmp);
      if (track.distance(tmp.x, tmp.z) < track.half + 2) continue;
      lists[Math.sign(k)].push({ m: mat4(tmp.x, tmp.y + 3.3, tmp.z, tmp.yaw + Math.PI + side * 0.5, 1).clone() });
    }
    for (const d of [1, -1]) if (lists[d].length) {
      const map = board(d);
      this._instances(new THREE.BoxGeometry(6.4, 2.4, 0.2), new THREE.MeshStandardMaterial({ map, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: th.night ? 1.3 : 0.25, roughness: 0.6 }), lists[d]);
      this._instances(new THREE.CylinderGeometry(0.12, 0.12, 4, 6).translate(0, -2.5, 0), new THREE.MeshStandardMaterial({ color: '#39424d' }), lists[d]);
    }
  }

  _props(th) {
    const { track, scene } = this;
    const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, ...o });
    const glow = (c, k = 1.6) => new THREE.MeshBasicMaterial({ color: C(c).multiplyScalar(k) });

    // Big slalom buoys.
    if (track.buoys.length) {
      const pts = [[0, -0.7], [0.85, -0.6], [1, 0], [0.8, 0.45], [0.42, 0.8], [0.3, 2.1], [0, 2.2]].map(([x, y]) => new THREE.Vector2(x, y));
      const body = new THREE.LatheGeometry(pts, 14), band = new THREE.CylinderGeometry(0.4, 0.62, 0.5, 14, 1, true).translate(0, 1.1, 0), lamp = new THREE.SphereGeometry(0.3, 10, 8).translate(0, 2.4, 0);
      const mb = std(th.night ? '#ff7a18' : '#ff3d14', { emissive: '#ff3d14', emissiveIntensity: th.night ? 0.7 : 0.08 }), mw = std('#ffffff', { emissive: '#ffffff', emissiveIntensity: th.night ? 0.6 : 0 }), ml = glow('#ffe35c', 2);
      for (const o of track.buoys) {
        const g = new THREE.Group(); g.rotation.order = 'YXZ';
        g.add(new THREE.Mesh(body, mb), new THREE.Mesh(band, mw), new THREE.Mesh(lamp, ml));
        g.scale.setScalar(o.scale); scene.add(g); this.bob.push({ g, o }); this.stages?.keep(g, { center: o, radius: 4 });
      }
    }
    // Rocks.
    track.rocks.forEach((o, i) => {
      const m = new THREE.Mesh(this._rockGeo(i * 1.7 + 1, 0.24), std(th.biome === 'arctic' ? '#7c8b99' : th.night ? '#3b3f5c' : '#6d6156', { flatShading: true, roughness: 0.95 }));
      m.position.set(o.x, o.y + 0.1 * o.scale, o.z); m.scale.set(o.r * 1.02, (o.top - o.y) * 0.95, o.r * 1.02); m.rotation.y = i * 2; scene.add(m); this.stages?.keep(m, { center: o, radius: o.r * 2 });
    });
    // Ramps: curved deck with arrows, plus side skirts and a back.
    if (track.ramps.length) {
      const a = th.night ? '#ff2fa8' : '#ffb400', b = th.night ? '#190a33' : '#16222e';
      const map = canvasTexture(256, 512, (c, W, H) => {
        c.fillStyle = b; c.fillRect(0, 0, W, H); c.fillStyle = a; c.fillRect(0, 0, 16, H); c.fillRect(W - 16, 0, 16, H); c.fillRect(0, 0, W, 26);
        for (let i = 0; i < 4; i++) { const y = 60 + i * 115; c.beginPath(); c.moveTo(W / 2, y); c.lineTo(W - 50, y + 60); c.lineTo(W - 50, y + 96); c.lineTo(W / 2, y + 40); c.lineTo(50, y + 96); c.lineTo(50, y + 60); c.fill(); }
      });
      const deck = new THREE.MeshStandardMaterial({ map, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: th.night ? 0.95 : 0.25, roughness: 0.45, side: THREE.DoubleSide });
      const skirt = std(th.night ? '#2a1450' : '#dfe6ea', { side: THREE.DoubleSide, flatShading: true });
      const f = (t, h) => -0.9 + (h + 0.9) * (0.65 * t + 0.35 * t * t);
      for (const r of track.ramps) {
        const top = new THREE.PlaneGeometry(r.w, r.l, 1, 10), p = top.attributes.position;
        for (let i = 0; i < p.count; i++) { const v = p.getY(i); p.setXYZ(i, -p.getX(i), f(v / r.l + 0.5, r.h) + 0.02 + v * r.grade, v); }
        top.computeVertexNormals();
        const pos = [];
        const quad = (A, B, D, F) => pos.push(...A, ...B, ...D, ...B, ...F, ...D);
        for (let i = 0; i < 10; i++) for (const sx of [-r.w / 2, r.w / 2]) {
          const z0 = (i / 10 - 0.5) * r.l, z1 = ((i + 1) / 10 - 0.5) * r.l;
          quad([sx, f(i / 10, r.h) + z0 * r.grade, z0], [sx, f((i + 1) / 10, r.h) + z1 * r.grade, z1], [sx, -3, z0], [sx, -3, z1]);
        }
        const lip = r.h + r.grade * (r.l / 2); quad([-r.w / 2, lip, r.l / 2], [r.w / 2, lip, r.l / 2], [-r.w / 2, -3, r.l / 2], [r.w / 2, -3, r.l / 2]);
        const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); sg.computeVertexNormals();
        const g = new THREE.Group(); g.add(new THREE.Mesh(top, deck), new THREE.Mesh(sg, skirt));
        g.position.set(r.x, r.y, r.z); g.rotation.y = r.yaw; scene.add(g); this.stages?.keep(g, { center: r, radius: r.l });
      }
    }
    // Arches.
    for (const o of track.arches) {
      if (this.stages && !o.start && !o.finish) { const g = new THREE.Group(); if (this.stages.arch(o, g)) { g.position.set(o.x, o.y, o.z); g.rotation.y = o.yaw; scene.add(g); this.stages.keep(g, { center: o, radius: o.span }); continue; } }
      const g = new THREE.Group(), w = o.span, h = o.height, line = o.start || o.finish, accent = line ? '#ff6a1a' : th.night ? '#22d8ff' : '#16b8d8';
      const map = canvasTexture(1024, 96, (c, W, H) => {
        c.fillStyle = '#0a1526'; c.fillRect(0, 0, W, H);
        if (line) for (let y = 0; y < 3; y++) for (let x = 0; x < 32; x++) if (x < 7 || x > 24) { c.fillStyle = (x + y) % 2 ? '#fff' : '#0a0f18'; c.fillRect(x * 32, y * 32, 32, 32); }
        c.fillStyle = '#fff'; c.font = 'italic 800 66px "Barlow Condensed", Impact, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillText(o.finish ? 'FINISH' : track.open && o.start ? `${track.def.name.toUpperCase()}, START` : o.start ? 'STORMWAKE GP' : track.def.name.toUpperCase(), W / 2, H / 2 + 4);
        c.fillStyle = accent; c.fillRect(0, H - 6, W, 6); c.fillRect(0, 0, W, 6);
      });
      const ban = new THREE.MeshStandardMaterial({ map, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: th.night ? 0.65 : 0.25, roughness: 0.6 });
      const dark = std('#2b3440', { metalness: 0.5, roughness: 0.4 });
      const beam = new THREE.Mesh(new THREE.BoxGeometry(w, w * 0.075, 0.6), [dark, dark, dark, dark, ban, ban]); beam.position.y = h;
      g.add(beam);
      for (const s of [-1, 1]) {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 1.1, h + 5, 10), dark); p.position.set((s * w) / 2, h / 2 - 1.6, 0);
        const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.95, 0.5, 12), glow(accent)); ring.position.set((s * w) / 2, 3, 0);
        const fl = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 2.1, 1.2, 12), std(accent)); fl.position.set((s * w) / 2, 0.2, 0);
        g.add(p, ring, fl);
      }
      g.position.set(o.x, o.y, o.z); g.rotation.y = o.yaw; scene.add(g); this.stages?.keep(g, { center: o, radius: o.span });
    }
  }

  /** `weather`: the race's, or null for fair weather. `boats`: the players'. */
  update(time, dt, weather = null, boats = []) {
    this.uniforms.uFoam.value = tileFor('foam') || foamTex;      // the picture may arrive after the world was built
    [this.eyes, this.seen] = [this.seen, this.eyes]; this.seen.clear();
    this.weather.update(weather, dt, time, boats);          // first: it may set the sea
    this.uniforms.uTime.value = time; this.uniforms.uAmp.value = waveState.amp;
    this.falls.update(time, dt, this.particles, (p) => this.near(p.x, p.z)); this.stages?.update(time, dt, boats); this.landmarks?.update(time, dt); this.dressing.update(time, dt, boats, this.particles);
    const w = {};
    for (const { g, o } of this.bob) {
      if (!this.near(o.x, o.z)) continue;
      waveSample(o.x, o.z, time, w);
      o.kick = Math.max(0, o.kick - dt * 0.8);
      g.position.set(o.x, w.h, o.z);
      g.rotation.set(o.kick * 1.1 * Math.cos(o.kick * 9), o.kickDir, -w.dx * 0.7);
    }
    for (const { mesh, spots, x, z, r } of this.edges) {
      if (!this.near(x, z, r)) continue; const a = mesh.instanceMatrix.array;
      for (let i = 0; i < spots.length; i++) a[i * 16 + 12] = spots[i].x, a[i * 16 + 13] = waveHeight(spots[i].x, spots[i].z, time), a[i * 16 + 14] = spots[i].z;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  /** Can anybody see something of radius `r` here? Always true round a circuit, where most of it is in sight anyway. */
  near(x, z, r = 0) {
    if (!this.stages || !this.eyes.size) return true;
    for (const e of this.eyes) if (Math.hypot(e.x - x, e.z - z) < SIGHT + r + 30) return true;
    return false;
  }

  /** Just before drawing from `cam`, with the water grid in place: the part of it that this camera can see. */
  clip(cam) { const { x, y } = this.uniforms.uCenter.value; this.water.clip(cam, x, y, ...this.depths); }

  /** Before drawing one player's view: only what is near enough to be seen. */
  travel(focus) { this.seen.add(focus); this.stages?.aim(focus); showToys(focus.x, focus.z); }

  dispose() {
    this.scene.traverse((o) => {
      o.geometry?.dispose();
      for (const m of [].concat(o.material || [])) { m.map?.dispose(); m.emissiveMap?.dispose(); m.dispose(); }
      if (o.isInstancedMesh) o.dispose();
    });
    this.sun.dispose(); this.uniforms.uShore.value.dispose(); this.uniforms.uLevel.value.dispose();
    this.env.dispose();
  }
}
