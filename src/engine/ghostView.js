import * as THREE from 'three';
import { createBoatModel } from './boatModel.js';
import { OUTPUT_GLSL } from './glsl.js';
import { clamp, smooth } from './util.js';

// The best run's boat as a hologram: its real shape and transformation, but lit from the rim, see-through, with no wake, spray,
// shadow or sound. It thins out near the player, so it never hides the water ahead and the two can share the starting grid.
const TINT = new THREE.Color(0.42, 0.86, 1.1);
const NEAR = [3, 11];                             // metres from the player: gone, and fully there
const VERTEX = /* glsl */ `
  #include <common>
  #include <skinning_pars_vertex>
  varying vec3 vN; varying vec3 vP; varying float vY;
  void main() {
    #include <beginnormal_vertex>
    #include <skinbase_vertex>
    #include <skinnormal_vertex>
    #include <begin_vertex>
    #include <skinning_vertex>
    vec4 mv = modelViewMatrix * vec4(transformed, 1.0);
    vN = normalMatrix * objectNormal; vP = mv.xyz; vY = transformed.y; gl_Position = projectionMatrix * mv;
  }`;
const FRAGMENT = /* glsl */ `
  uniform float uFade; uniform float uTime; uniform vec3 uTint; varying vec3 vN; varying vec3 vP; varying float vY;
  void main() {
    float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vP))), 1.5), bands = 0.86 + 0.14 * sin(vY * 22.0 - uTime * 5.0);
    gl_FragColor = vec4(uTint * (0.5 + 1.0 * rim) * bands, uFade * (0.26 + 0.6 * rim) * smoothstep(3.0, 8.0, length(vP)));
    ${OUTPUT_GLSL}
  }`;

function tag() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 80;
  const x = c.getContext('2d'); x.font = 'italic 800 58px "Barlow Condensed", "Arial Narrow", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.lineWidth = 10; x.lineJoin = 'round'; x.strokeStyle = 'rgba(3,10,28,.8)'; x.strokeText('GHOST', 128, 34); x.fillStyle = '#dff7ff'; x.fillText('GHOST', 128, 34);
  x.beginPath(); x.moveTo(116, 64); x.lineTo(140, 64); x.lineTo(128, 78); x.fill();
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, fog: false })); s.renderOrder = 8; s.center.set(0.5, 0);
  return s;
}

export class GhostView {
  constructor(world, ghost, def) {
    this.world = world; this.ghost = ghost; this.at = {}; this.fade = 0;
    this.model = createBoatModel(def, { number: '', label: 'GHOST', night: world.theme.night });
    const meshes = []; this.model.group.traverse((m) => { if (m.isMesh && !m.material.isShaderMaterial) meshes.push(m); else if (m.isMesh) this.flame = m; });
    this.uniforms = { uFade: { value: 0 }, uTime: { value: 0 }, uTint: { value: TINT } }; this.own = [];
    // One pass lays down depth and one draws, or the far side of the hull would show through the near one.
    // Skinned and plain meshes get their own materials, because sharing one makes three.js swap programs.
    const make = (depth) => { const m = new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: depth, colorWrite: !depth }); this.own.push(m); return m; };
    const kinds = { plain: [make(true), make(false)], skinned: [make(true), make(false)] };
    for (const m of meshes) {
      const [depth, paint] = m.isSkinnedMesh ? kinds.skinned : kinds.plain;
      m.material = paint; m.castShadow = m.receiveShadow = false; m.customDepthMaterial = undefined; m.renderOrder = 6.5; m.frustumCulled = false;
      const pre = m.isSkinnedMesh ? new THREE.SkinnedMesh(m.geometry, depth) : new THREE.Mesh(m.geometry, depth);
      if (m.isSkinnedMesh) { pre.bindMode = m.bindMode; pre.bind(m.skeleton, m.bindMatrix); }
      pre.renderOrder = 6; pre.frustumCulled = false; m.add(pre);                       // a child, so it hides when its mesh does
    }
    this.tag = tag(); world.scene.add(this.model.group, this.tag);
  }

  /** `clock`: the race clock. `boat`: the player's, to keep out of the way of. */
  update(dt, clock, time, boat) {
    const p = this.ghost.at(clock, this.at), g = this.model.group, d = Math.hypot(p.x - boat.x, p.y - boat.y, p.z - boat.z);
    const fade = (this.fade = p.on * smooth(NEAR[0], NEAR[1], d));
    g.visible = this.tag.visible = fade > 0.01 || (this.warm = (this.warm || 0) + 1) < 5;      // drawn blank at first, so the shaders compile on the grid
    this.uniforms.uFade.value = fade; this.uniforms.uTime.value = time;
    this.model.update(dt, p.rocket, false, time, p.speed);
    if (this.flame) this.flame.visible &&= fade > 0.5;
    g.position.set(p.x, p.y + 0.32 + this.model.lift, p.z); g.rotation.set(-p.pitch - this.model.trim, p.yaw, p.roll);
    const h = clamp(d * 0.022, 0.7, 5);                                                      // grows with distance, so it can be read from far off
    this.tag.position.set(p.x, p.y + 3.4 + this.model.lift, p.z); this.tag.scale.set(h * 3.2, h, 1); this.tag.material.opacity = 0.9 * fade;
  }

  dispose() {
    this.world.scene.remove(this.model.group, this.tag); this.model.dispose();
    for (const m of this.own) m.dispose(); this.tag.material.map.dispose(); this.tag.material.dispose();
  }
}
