// Player-made tracks: starting points, checks beyond the schema, and browser storage.
import { Track } from './track.js';
import { resolveTheme } from './content.js';

export const readStore = (key) => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
export const writeStore = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; } };
export const clone = (o) => JSON.parse(JSON.stringify(o));

/** Editor themes. `biome` picks the scenery and is stored in the track id. */
export const THEMES = [
  { name: 'Lagoon', biome: 'tropical', theme: { sky: '#4aa3e8', water: '#0a8fa6', fog: '#c9e8ef', sun: '#fff4d2', waveAmp: 0.5, waveSpeed: 1 } },
  { name: 'Sunset', biome: 'tropical', theme: { sky: '#ff916e', water: '#087e86', fog: '#ffc495', sun: '#fff2aa', waveAmp: 0.62, waveSpeed: 1 } },
  { name: 'Arctic', biome: 'arctic', theme: { sky: '#9bc6ec', water: '#154966', fog: '#d5edff', sun: '#f4ffff', waveAmp: 1.1, waveSpeed: 1.3 } },
  { name: 'Neon', biome: 'neon', theme: { sky: '#100e35', water: '#142253', fog: '#573581', sun: '#ff56ce', waveAmp: 0.35, waveSpeed: 0.85 } },
  { name: 'Storm', biome: 'storm', theme: { sky: '#56677a', water: '#1c4148', fog: '#8d9ca6', sun: '#dfe6e4', waveAmp: 1.7, waveSpeed: 1.35 } },
];

const uid = () => Math.random().toString(36).slice(2, 8).padEnd(6, '0');
const ID = /^custom-(tropical|arctic|neon|storm)-(.+)$/;
export const biomeOf = (def) => ID.exec(def.id)?.[1] || resolveTheme(def).biome;
/** The part of the id that stays the same when the theme changes. */
const keyOf = (def) => ID.exec(def.id)?.[2] || def.id;
export const newId = (biome) => `custom-${biome}-${uid()}`;
export const withBiome = (def, biome) => { def.id = `custom-${biome}-${keyOf(def)}`; };
/** An independent, editable copy of any track. */
export const copyOf = (def, name = def.name) => ({ ...clone(def), id: newId(biomeOf(def)), name });

export function blankTrack() {
  const t = THEMES[0], n = 10;
  return {
    id: newId(t.biome), name: 'My Track', description: 'Built in the track editor.', theme: { ...t.theme }, width: 44, lapsDefault: 3,
    spline: Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return [Math.round(260 * Math.sin(a)) || 0, Math.round(-170 * Math.cos(a)) || 0]; }),
    props: [{ type: 'arch', t: 0, offset: 0, scale: 1 }],
  };
}

const LIMIT = 4000; // metres from the origin; keeps a typo from building a million samples
/** Used only if src/content/schema.js is missing. */
function basicCheck(d) {
  const errors = [], pt = (p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite);
  if (!d || typeof d !== 'object' || Array.isArray(d)) return { ok: false, errors: ['track: expected object'] };
  if (typeof d.id !== 'string' || typeof d.name !== 'string' || !d.name.trim()) errors.push('track.name: expected nonempty string');
  if (!(d.width > 0)) errors.push('track.width: expected positive number');
  if (!d.theme || typeof d.theme !== 'object') errors.push('track.theme: required');
  if (!Array.isArray(d.spline) || d.spline.length < 8 || !d.spline.every(pt)) errors.push('track.spline: expected at least 8 [x, z] points');
  if (!Array.isArray(d.props) || !d.props.every((p) => p && Number.isFinite(p.t))) errors.push('track.props: expected array');
  return { ok: !errors.length, errors };
}

/** Schema check plus what the engine needs. Errors block racing; warnings don't.
 *  Returns the built Track when there is one, so callers needn't make it twice. */
export function inspect(def, validate) {
  const errors = [...(validate || basicCheck)(def).errors], warnings = [];
  if (def?.type === 'sprint') return { errors: ['Sprints can’t be edited here yet. The editor draws circuits.'], warnings, track: null, tight: null };
  if (errors.length) return { errors, warnings, track: null, tight: null };
  if (def.spline.length > 200) errors.push('Too many control points (200 at most).');
  if (def.props.length > 250) errors.push('Too many props (250 at most).');
  if (def.spline.some((p) => p.some((v) => Math.abs(v) > LIMIT))) errors.push(`Control points must stay within ${LIMIT} m of the centre.`);
  if (errors.length) return { errors, warnings, track: null, tight: null };
  const track = new Track(def), L = track.length;
  if (L < 400) errors.push(`The course is ${Math.round(L)} m long. It needs at least 400 m to fit the starting grid.`);
  if (L > 12000) errors.push(`The course is ${Math.round(L)} m long. Keep it under 12,000 m.`);
  if (def.width < 16 || def.width > 120) warnings.push('Width is limited to 16-120 m in game.');
  const tight = new Uint8Array(track.n); let sharp = Infinity;
  for (let i = 0; i < track.n; i++) { const r = 1 / Math.max(1e-6, Math.abs(track.k[i])); if (r < 20) { tight[i] = 1; sharp = Math.min(sharp, r); } }
  if (sharp < 20) warnings.push('Very tight corner (marked red). Boats will have to brake hard.');
  const step = Math.max(2, Math.ceil(track.n / 400)); let touch = false;
  for (let i = 0; i < track.n && !touch; i += step) for (let j = i + step; j < track.n; j += step) {
    const along = Math.min(j - i, track.n - j + i) * track.ds;
    if (along > track.width * 1.6 + 20 && Math.hypot(track.x[i] - track.x[j], track.z[i] - track.z[j]) < track.width) { touch = true; break; }
  }
  if (touch) warnings.push('The course overlaps itself. It still races, but the lanes will share water.');
  if (track.rocks.some((o) => L - o.s < 95 && Math.abs(o.lat) < track.half * 0.75)) warnings.push('A rock is sitting on the starting grid.');
  return { errors, warnings, track, tight };
}

/** The saved list. Lives in memory too, so it works for the session if storage is blocked. */
export class CustomTracks {
  constructor(validate) {
    this.validate = validate;
    const raw = readStore('stormwake.tracks');
    this.rejected = [];             // written back untouched, so a schema change never eats someone's work
    this.list = (Array.isArray(raw) ? raw : []).filter((def) => {
      const { errors } = inspect(def, validate);
      if (errors.length) { this.rejected.push(def); console.info(`[stormwake] ignoring saved track "${def?.name}":`, errors); }
      return !errors.length;
    });
  }
  find(def) { return this.list.findIndex((d) => keyOf(d) === keyOf(def)); }
  /** Returns false if it could only be kept in memory. */
  save(def) {
    const i = this.find(def), copy = clone(def);
    if (i < 0) this.list.push(copy); else this.list[i] = copy;
    return this._write();
  }
  remove(def) { const i = this.find(def); if (i >= 0) this.list.splice(i, 1); return this._write(); }
  _write() { return writeStore('stormwake.tracks', [...this.list, ...this.rejected]); }
}

/** Readable JSON: one line per control point and prop. */
export function toJson(def) {
  const rows = (list) => `[\n${list.map((o) => `    ${JSON.stringify(o)}`).join(',\n')}\n  ]`;
  return `{\n${Object.entries(def).map(([k, v]) => `  ${JSON.stringify(k)}: ${Array.isArray(v) && v.length ? rows(v) : JSON.stringify(v)}`).join(',\n')}\n}\n`;
}

/** Parse pasted text (AI answers often wrap JSON in a code fence). Throws with a readable message. */
export function fromJson(text) {
  const body = /```(?:json)?\s*([\s\S]*?)```/i.exec(text)?.[1] ?? text;
  try { return JSON.parse(body); } catch (e) { throw new Error(`That isn't valid JSON: ${e.message}`); }
}
