// The only gateway to src/content/. Falls back to stubs.js per module.
import { hashString } from './util.js';
import { rivalsFrom } from './rivals.js';

/** What the engine itself can't do without, whatever the schema says. */
function sprintFaults(d) {
  if (!d || typeof d !== 'object' || d.type !== 'sprint') return ['type: expected "sprint"'];
  const pts = d.spline; if (!Array.isArray(pts) || pts.length < 4 || !pts.every((p) => Array.isArray(p) && p.length >= 2 && p.every(Number.isFinite))) return ['spline: expected at least 4 [x, z] points'];
  return typeof d.id === 'string' && typeof d.name === 'string' ? [] : ['id, name: expected text'];
}

async function load(name) {
  try { return await import(`../content/${name}.js`); } catch (e) {
    console.warn(`[stormwake] src/content/${name}.js unavailable (${e.message})`);
    return null;
  }
}

export async function loadContent() {
  const [schema, tracks, boats, rules, gen, rivals] = await Promise.all(['schema', 'tracks', 'boats', 'rules', 'generate', 'rivals'].map(load));
  let stubs = null;
  const pick = async (mod, key, check) => {
    let list = Array.isArray(mod?.[key]) ? mod[key] : [];
    if (typeof check === 'function') list = list.filter((o) => {
      const r = check(o);
      if (!r.ok) console.warn(`[stormwake] skipping invalid ${key} entry "${o?.id}":`, r.errors);
      return r.ok;
    });
    if (list.length) return list;
    stubs ||= await import('./stubs.js');
    return stubs[key];
  };
  const content = {
    tracks: await pick(tracks, 'TRACKS', schema?.validateTrack),
    boats: await pick(boats, 'BOATS', schema?.validateBoat),
    rules: await pick(rules, 'RULESETS', schema?.validateRules),
    randomTrack: null,
    // Timetable of passing traffic for a track. Null: the engine's own default (chaos.js).
    chaosFor: typeof tracks?.chaosForTrack === 'function' ? tracks.chaosForTrack : null,
    // Weather over a race: (track def, seconds since GO, rules.mode) => sample. Null: always calm.
    weather: typeof tracks?.weatherAt === 'function' ? tracks.weatherAt : null,
    forecast: typeof tracks?.weatherForTrack === 'function' ? tracks.weatherForTrack : null,
    // Whirlpools and wave machines: (track def, rules.mode) => { whirlpools, waveMachines }. Null: none anywhere.
    toys: null,
    trial: null,
    validateTrack: typeof schema?.validateTrack === 'function' ? schema.validateTrack : null,
  };
  // What each boat looks like beyond its hull and colours (boatLook.js). Copies, so the content's own objects stay as they are.
  const dressed = (b) => { const v = boats?.visualForBoat?.(b); return v ? { ...b, visual: v } : b; };
  content.boats = content.boats.map(dressed);
  /** Scenery direction for a track (world.js): (def) => { landmark, shore, shadow, highlight, waterGlint }. Null: the biome's own look. */
  content.scenery = typeof tracks?.sceneryForTrack === 'function' ? tracks.sceneryForTrack : null;
  // Sprints: courses from A to B, apart from the circuits because rivals, themes and medal times go by those. None in the content: none on offer.
  const checkSprint = schema?.validateSprint;
  content.sprints = (Array.isArray(tracks?.SPRINTS) ? tracks.SPRINTS : []).filter((d) => {
    const errors = sprintFaults(d); if (!errors.length && checkSprint) { const r = checkSprint(d); if (!r.ok) errors.push(...r.errors); }
    if (errors.length) console.warn(`[stormwake] skipping invalid SPRINTS entry "${d?.id}":`, errors);
    return !errors.length;
  });
  // Named bosses, one per home track. A roster whose tracks don't exist here comes out empty: then there are none.
  const roster = Array.isArray(rivals?.RIVALS) ? rivals : await import('./stubs.js');
  content.rivals = rivalsFrom(roster.RIVALS, { boats: content.boats, tracks: content.tracks, validateBoat: schema?.validateBoat });
  content.rivals = content.rivals.map((r) => ({ ...r, boat: dressed(r.boat) }));
  // Time trials: the ruleset, target times, and the checks a time and a ghost go through. Null: the mode isn't offered.
  if (rules?.TIME_TRIAL && typeof rules.medalForTime === 'function' && typeof schema?.validateGhost === 'function') {
    const r = schema.validateRules(rules.TIME_TRIAL);
    if (r.ok) content.trial = { rules: rules.TIME_TRIAL, targets: rules.TIME_TARGETS || {}, medal: rules.medalForTime, checkGhost: schema.validateGhost };
    else console.warn('[stormwake] time trial rules are invalid:', r.errors);
  }
  if (typeof tracks?.hazardsForTrack === 'function') {
    const known = new Map();             // checked once per track, not once per race
    content.toys = (def, mode) => {
      const p = tracks.hazardsForTrack(def, mode); if (known.has(p)) return known.get(p);
      const r = schema?.validateHazardProfile?.(p) ?? { ok: true };
      if (!r.ok) console.warn(`[stormwake] whirlpools and wave machines of "${def?.id}" left out:`, r.errors);
      known.set(p, r.ok ? p : null); return known.get(p);
    };
  }
  if (typeof gen?.generateTrack === 'function') {
    content.randomTrack = (seed) => {
      const t = gen.generateTrack(seed);
      const r = schema?.validateTrack?.(t);
      if (r && !r.ok) throw new Error(`generated track invalid: ${r.errors.join('; ')}`);
      return t;
    };
  }
  // Sound direction: the engine uses the mix; the rest is for whoever records (docs/AUDIO-ASSETS.md).
  const heard = tracks?.SOUND && (schema?.validateSound?.(tracks.SOUND, [...(tracks.TRACKS || []), ...(tracks.SPRINTS || [])], rivals?.RIVALS || []) ?? { ok: true });
  if (heard && !heard.ok) console.warn('[stormwake] sound directions left out:', heard.errors);
  content.sound = heard?.ok ? tracks.SOUND : null;
  content.usingStubs = !!stubs;
  return content;
}

// ---- theme helpers: themes may be plain colour strings or small objects ----
const colorOf = (v, d) => {
  if (typeof v === 'string' || typeof v === 'number') return v;
  if (Array.isArray(v)) return colorOf(v[0], d);
  if (v && typeof v === 'object') return v.color ?? v.top ?? v.deep ?? v.horizon ?? Object.values(v).find((x) => typeof x === 'string') ?? d;
  return d;
};
export function resolveTheme(track) {
  const th = track.theme || {};
  const text = `${track.id} ${track.name} ${track.description}`.toLowerCase();
  const sky = colorOf(th.sky, '#4a86c8'), fog = colorOf(th.fog, '#bcd6e6');
  const lum = (c) => {
    const m = /^#?([0-9a-f]{6})$/i.exec(c); if (!m) return 0.5;
    const n = parseInt(m[1], 16); return (0.3 * (n >> 16) + 0.59 * ((n >> 8) & 255) + 0.11 * (n & 255)) / 255;
  };
  const warm = (c) => { const m = /^#?([0-9a-f]{6})$/i.exec(c); if (!m) return false; const n = parseInt(m[1], 16); return (n >> 16) > (n & 255) + 30; };
  const night = lum(sky) < 0.2 && lum(fog) < 0.36;
  // Editor courses carry their scenery in the id, so any name works with any theme.
  const tagged = /^custom-(tropical|arctic|neon|storm)-/.exec(track.id || '')?.[1];
  const finish = (biome) => ({ sky, fog, night, biome, sunset: warm(fog) && !night,
    water: colorOf(th.water, '#0e6c86'), sun: colorOf(th.sun, '#fff0cc'),
    waveAmp: th.waveAmp, waveSpeed: th.waveSpeed, seed: hashString(track.id) });
  let biome = night ? 'neon' : 'tropical';
  if (['tropical', 'arctic', 'neon', 'storm'].includes(th.biome)) return finish(th.biome);        // the course says so itself
  if (/arctic|fjord|ice|glaci|snow|frost|polar/.test(text)) biome = 'arctic';
  else if (/neon|harbor|harbour|city|cyber|night/.test(text)) biome = 'neon';
  else if (/storm|squall|tempest|volcan/.test(text)) biome = 'storm';
  else if (!night && !warm(fog) && !/tropic|palm|bay|lagoon|reef/.test(text) && lum(fog) > 0.72) biome = 'arctic';
  return finish(tagged || biome);
}
