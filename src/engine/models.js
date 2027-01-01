// Loads what assets/models/ has for the slots in modelSlots.js. Nothing waits for it: until a file is here, and where there is none, the code draws its own.
import * as THREE from 'three';
import { fitModel, readIndex, slotKind } from './modelSlots.js';

const DIR = 'assets/models/', boats = new Map(), tiles = new Map(), grey = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1); grey.needsUpdate = true;
let started = null;
/** Shared by every material: a tile that arrives late shows up everywhere at once. */
export const TILE = { rock: { value: grey }, ground: { value: grey } };

/** Start loading. Resolves when everything there is has come in or failed. `off` leaves every slot to the code (?models=code). */
export function loadModels({ off = false } = {}) { return (started ||= off ? Promise.resolve() : load()); }
/** A copy of the model for this slot, fitted over `hull` (a Box3), or null. The geometry and textures are shared: don't dispose of them. */
export function modelFor(slot, hull) {
  const b = slot && boats.get(slot); if (!b) return null;
  const at = fitModel(b.box, { min: hull.min.toArray(), max: hull.max.toArray() }, b.entry); if (!at) return null;
  const g = b.root.clone(true); g.scale.multiplyScalar(at.scale); g.position.set(at.x, at.y, at.z); g.userData.board = b.entry.board;
  g.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; }); return g;
}
export const tileFor = (name) => tiles.get(name) || null;

async function load() {
  let list = {}; try { const r = await fetch(`${DIR}index.json`); if (!r.ok) throw new Error(`HTTP ${r.status}`); list = readIndex(await r.json()); } catch (e) { console.info(`[stormwake] no list of models (${e.message})`); }
  await Promise.all(Object.entries(list).map(async ([name, e]) => {
    try { const bytes = await get(e); if (slotKind(name) === 'boat') await boat(name, e, bytes); else await tile(name.slice(5), bytes); } catch (err) { console.warn(`[stormwake] ${DIR}${e.file} left out (${err.message || err})`); }
  }));
}
// The repository push is text-only, so files ship as base64.
async function get(e) {
  const r = await fetch(DIR + e.file + (e.v ? `?v=${e.v}` : '')); if (!r.ok) throw new Error(`HTTP ${r.status}`);
  if (!e.file.endsWith('.b64.txt')) return new Uint8Array(await r.arrayBuffer());
  const s = atob((await r.text()).replace(/\s+/g, '')), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b;
}
async function boat(name, entry, bytes) {
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js'), { scene } = await new GLTFLoader().parseAsync(bytes.buffer, ''), inner = new THREE.Group(), root = new THREE.Group();
  for (const o of [...scene.children]) inner.add(o); inner.rotation.y = THREE.MathUtils.degToRad(entry.turn); root.add(inner); root.scale.x = entry.narrow;  // width only, once the bow points along +Z
  root.updateMatrixWorld(true);
  root.traverse((o) => { if (o.isMesh) { o.material.envMapIntensity = 1.2; if (o.material.map) o.material.map.anisotropy = 4; } });
  const box = new THREE.Box3().setFromObject(root, true); if (box.isEmpty()) throw new Error('nothing in it to draw');
  boats.set(name, { root, entry, box: { min: box.min.toArray(), max: box.max.toArray() } });
}
async function tile(name, bytes) {
  const t = new THREE.Texture(await createImageBitmap(new Blob([bytes]), { imageOrientation: 'flipY' })); t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.needsUpdate = true;
  tiles.set(name, t); if (TILE[name]) TILE[name].value = t;
}
