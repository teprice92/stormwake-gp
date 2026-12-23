# STORMWAKE GP — build spec (v0.1, Dec 22 2026)

Arcade powerboat racer in the spirit of Hydro Thunder Hurricane, rebuilt modern:
browser-first so AI tools (Claude/Codex/any LLM) can generate tracks, boats and
rules as plain JSON, and so it deploys anywhere (GitHub Pages) with no install.
Unreal was considered and deferred: browser + Three.js gives instant iteration,
split-screen, gamepads, and shareable AI-generated content today. Engine code is
kept renderer-agnostic enough to port later.

## Non-negotiables (Taylor)
1. **Local split-screen multiplayer** (2P minimum, design for 4P).
2. **Boost system** — earn boost (air time, near-miss, clean lines), spend for speed. Hurricane-style.
3. **AI-generatable content** — tracks, boats, rules as validated JSON with a
   documented schema + prompt pack so any AI can author new content.
4. Modern look: dynamic water/waves, spray, wake, post-processing feel, day/sunset/storm moods.

## Architecture / file ownership (parallel build, no collisions)

### Claude Opus 5.6 — ENGINE (`src/engine/`, `index.html`, `src/main.js`)
- Three.js scene (CDN ES modules + importmap, no build step), renderer, split-screen viewports/cameras.
- Water: animated wave field (Gerstner-ish), `waveHeight(x,z,t)` shared by rendering + physics.
- Boat physics: buoyancy sampling, throttle/steer, air time, landing, wake/spray particles.
- Boost meter logic, race logic (checkpoints, laps, position), AI opponent boats (spline following).
- Input: keyboard P1 (WASD+Shift boost) / P2 (arrows + Enter or similar), gamepads (standard mapping).
- HUD per viewport (speed, boost bar, position, lap), menus minimal but polished, logo on title.
- Consumes content ONLY through `src/content/` exports below. Must run with zero console errors.

### Codex Astra 6.3 — CONTENT SYSTEM (`src/content/`, `docs/CONTENT.md`, `tests/`)
- `src/content/schema.js` — validators `validateTrack/validateBoat/validateRules(obj) -> {ok, errors[]}` (no deps).
- `src/content/tracks.js` — `TRACKS`: array of track JSON (see schema). 3 tracks: tropical bay (sunset),
  arctic fjord, neon night harbor. Track = closed spline control points, width, checkpoints derived,
  theme (sky/water/fog colors, wave amplitude), props list (buoys, ramps, arches) placed by spline t.
- `src/content/boats.js` — `BOATS`: 6 boats, stats {topSpeed, accel, handling, boostPower, weight}, colors, hull style.
- `src/content/rules.js` — `RULESETS`: laps, boost earn rates, catch-up/rubber-band, collisions on/off, etc.
- `src/content/generate.js` — seeded procedural track generator `generateTrack(seed, opts)` + `generateBoat(seed)`,
  deterministic, output passes validators. This is the in-game "AI/random track" button backend.
- `docs/CONTENT.md` — authoring guide + copy-paste AI prompt pack for generating new tracks/boats/rules.
- `tests/content.test.mjs` — node:test suite: all shipped content validates, generator deterministic + valid for 50 seeds.

### Shared contract (both sides code to this)
```js
// track
{ id, name, description, theme:{sky, water, fog, sun, waveAmp, waveSpeed},
  spline: [[x,z],...] /* closed loop, >=8 pts */, width, lapsDefault,
  props: [{type:'buoy'|'ramp'|'arch'|'rock', t:0..1, offset:-1..1, scale}] }
// boat
{ id, name, description, colors:{hull, accent}, hull:'catamaran'|'mono'|'hydro',
  stats:{topSpeed:0..1, accel:0..1, handling:0..1, boost:0..1, weight:0..1} }
// rules
{ id, name, laps, boost:{airPerSec, nearMiss, startAmount, drainPerSec, speedMult},
  rubberBand:0..1, collisions:bool, aiCount }
```
Engine imports: `import {TRACKS} from './content/tracks.js'` etc. relative to src/.
Coordinate system: meters, Y up, spline points on XZ plane, boats ~6m long, track width ~40m default.

## Integration (Lando)
Merge both halves, serve locally, headless-browser smoke test + screenshots,
fix seams, create GitHub repo `stormwake-gp`, push, enable Pages if possible.
