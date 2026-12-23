# Stormwake GP engine notes

Covers `index.html`, `src/main.js` and `src/engine/`. No build step.

    python3 -m http.server 8000     # from the repo root, then open http://localhost:8000

Needs WebGL2. Three.js 0.170 and its addons are vendored in `vendor/`. The only network request is the Barlow Condensed font from Google Fonts, which is optional (offline, the browser logs one failed request and uses a fallback face).

Quick start for testing: `?race=2&track=mango-bay&rules=arcade&split=columns`, or `?race=1&track=random&seed=42`.
Add `&quality=high|medium|low|auto` to force a graphics tier without saving it. `?editor` opens the track editor.
`window.STORMWAKE` is the live `Game` object.

## New in v0.2

- Bloom, sun shadows, reworked water, wakes, spray and boats, with four graphics settings.
- In-game track editor. Saved tracks appear in track select with a CUSTOM badge.

## New in v0.2.1

- Fullscreen: FULLSCREEN (F) chip on the title screen, same button in the pause menu, F key anywhere outside the editor. Hidden where the browser has no page fullscreen (iPhone Safari). Esc out of fullscreen mid-race pauses. Resize is deferred to the next frame so entering/leaving never stretches split-screen.
- PWA install + offline: `manifest.webmanifest` (relative start_url/scope, so it works at a server root and under the GitHub Pages `/stormwake-gp/` subpath), real PNG icons in `assets/` (192/512, maskable variants, apple-touch-icon), and `sw.js` precaching the game for offline launch after the first visit. Title screen shows INSTALL APP when the browser fires `beforeinstallprompt`, or a dismissible Share → Add to Home Screen hint on iOS.
- **Release step:** bump `VERSION` in `sw.js` on every release, and keep its `FILES` precache list in sync with shipped JS — `addAll` is all-or-nothing, one wrong path and the worker never installs. A new worker waits; `src/engine/pwa.js` applies it on the next page start so a running game never mixes versions. On localhost the worker is network-first so dev edits show on reload.

## New in v0.3

- Boost comes only from pickups placed around the course. See Boost below.
- Boats transform while boosting: foils, wings, spoiler, burner bells, glow.
- New files: `pickups.js` (simulation), `pickupView.js` (drawing). Both are in the `sw.js` precache list.

## New in v0.4

- New boats: smooth lofted hulls, painted liveries, canopies, outboards and turbines, and a different body for each of the ten. See Boat models below.
- Rocket form follows the meter: on whenever there is any boost, off at zero. Everyone starts a race at zero.
- Track select fits the window. Hovering no longer changes the track or the rules.
- High jumps: four rendering faults fixed. See High jumps below.
- New files: `boatGeo.js`, `boatShapes.js`, `boatLivery.js`, all in the `sw.js` precache list.

## Controls

| | P1 | P2 | Gamepad |
|---|---|---|---|
| Throttle / brake, reverse | W / S | Up / Down | RT or A / LT or B |
| Steer | A D | Left Right | Left stick or d-pad |
| Boost | Left Shift or Space | Enter, Right Shift or Right Ctrl | X or RB |
| Respawn | R | Backspace | View |
| Look back | Q | / | Y |

With one player, both keyboard sets drive the same boat. Esc, P or Start pauses, V swaps the 2P split, M mutes, G cycles graphics (AUTO, HIGH, MEDIUM, LOW).
Gamepads go to the last players: one pad in a 2P race drives P2, two pads drive P1 and P2. The keyboard always works for P1 and P2. P3 and P4 need pads.

### Track editor

Open it from the title screen or track select. EDIT THIS TRACK opens a saved track in place, or a copy of a shipped or random one.

| Action | Mouse | Keyboard (map focused) |
|---|---|---|
| Pick a tool | Toolbar | 1 points, 2 buoy, 3 ramp, 4 arch, 5 rock |
| Add | Click water (point) or the course (prop) | Insert |
| Move | Drag | Arrows, Shift+arrows for bigger steps |
| Step through points or props | | N / B |
| Delete | Right-click | Delete or Backspace |
| Pan, zoom, fit | Drag empty water, wheel, FIT | + / -, F |
| Undo, redo, save | Buttons | Ctrl+Z, Ctrl+Shift+Z or Ctrl+Y, Ctrl+S |
| Deselect, then leave | BACK | Esc |

- RACE IT starts the current draft at once, saved or not. Pause and results then offer BACK TO EDITOR.
- Export copies or downloads the track JSON. Import takes a paste or a file, strips a Markdown code fence, and explains why a track is rejected.
- Errors block saving and racing. Warnings (tight corner, overlap, rock on the grid) do not.
- Point 1 is the start line. Props are stored by fraction of course length, so they slide a little when the course is reshaped. MAKE START LINE and REVERSE DIRECTION keep them in place.

## Boost

Boost comes from pickups and nothing else. `Boat.collect()` is the only code that raises the meter. Air time, near misses and clean driving pay nothing, and that code is gone.

- Every boat starts at 0, in every ruleset. `startAmount` is still required by the content schema, but the engine ignores it. Rocket start (throttle within about half a second before GO) is a shove forward and leaves the meter alone.
- Any boost above 0 can be fired. The old 6% minimum is gone, so a boat in rocket form can always boost. AI boats burn down to 0 for the same reason.
- `boat.stats.boost` scales how much of `speedMult` a boat gets.
- Everyone shares the same pickups. A collected one vanishes for all boats and returns after `pickupRespawnSec`. A boat with a full meter still takes it.

### Ruleset contract

`rules.boost`, read by `normalizeBoost` in `boat.js`:

| Field | Meaning | If absent |
|---|---|---|
| `startAmount` | ignored since v0.4: boats start empty | |
| `drainPerSec` | meter used per second of boost, out of 100 | 26 |
| `speedMult` | top speed multiplier while boosting | 1.45 |
| `pickupAmount` | meter per pickup, 0..1 | 0.3 |
| `pickupSpacing` | metres between automatic clusters (25 at least) | 130 |
| `pickupRespawnSec` | seconds until a collected pickup returns | 6 |

`drainPerSec` and `pickupAmount` are read by size: above 1 is out of 100, 1 or below is a fraction. So `pickupAmount: 1` is a full meter, not 1%. Old `airPerSec` and `nearMiss` fields are ignored.

### Pickup placement (`pickups.js`)

- `placePickups(track, spacing)` runs once per race, since spacing belongs to the ruleset. It works from the spline, so shipped, generated and editor tracks all get pickups. The layout is fixed for a given track id and spacing.
- Clusters are spread evenly from 45 m after the line to 90 m before it, which keeps the grid clear. Each has one or two pickups on different lines, some at 80% of the half width near the edge markers, mirrored on alternate clusters.
- A ramp near a cluster takes it over: one pickup hangs 13 m past the lip for whoever jumps, one sits on the water beside the ramp.
- Automatic pickups keep clear of rocks, buoys, pillars, ramps and each other, and slide to a nearby spot if theirs is taken.
- Track props `{ type: 'boost', t, offset, scale }` are added on top. `scale` sizes the pickup and its reach. One placed on a ramp floats above the deck.
- Reach is 4.2 m from the hull's centre line.
- AI drifts towards the nearest pickup ahead that it can reach without a hard turn. Ramps, solids and traffic take priority. It starts a boost above 28% meter, about one pickup.

`pickupView.js` draws them in three instanced meshes, however many there are. Lime is reserved for boost: pickups, meter, minimap dots and pop-ups.

### Rocket form (`boatModel.js`)

| Meter | Look | HUD label |
|---|---|---|
| 0 | stock boat | GRAB A PICKUP |
| above 0 | foils, wings, raised spoiler, two rocket pods with a pilot flame | ROCKETS READY |
| above 0, button held | full flame and glow | BOOSTING |

- `model.update(dt, armed, boosting, time, speed)`: `armed` is `boat.boost > 0`. One value slides from 0 to 1 in 0.4 s and back in 0.5 s, so a change of mind reverses mid-move.
- `kit()` builds the parts from the hull's entry in `MOUNTS` (`boatShapes.js`). A new hull type needs an entry there.
- Every part has a deployed and a folded pose, baked into one mesh with three morph targets: foils, wings, rear. It is drawn only while deployed.
- The hull rises on its foils with speed, 0.14 m at rest up to 0.72 m. Looks only: `BoatView` adds the lift and `Boat` never sees it.
- Kit, flames and landing ring are drawn for the first few frames while hidden, so their shaders compile on the grid.

## Boat models

- `boatGeo.js`: the toolkit. `skin()` lofts a surface over cross-sections, smooth both ways, creased only where told (chines, sheer). `foil()` makes wings, fins and struts, `lathe()` nacelles and nozzles.
- `boatShapes.js`: `mono`, `catamaran` and `hydro` hulls plus engines, canopies, wings and Tug Life's wheelhouse. `CAST` sets each shipped boat's proportions, engine count, cabin and livery. A boat not listed (generated content) gets a body from its stats.
- `boatLivery.js`: paints a 1024 px texture per boat with one of five designs in hull and accent colours, name, number, panel lines and the wing's name board. Coordinates are centimetres on the hull.
- Colour, metalness, roughness, clearcoat and glow are vertex attributes, so a whole boat is one mesh. A racing boat is 2 to 4 draws (body, glass, kit, flame) where v0.3 used up to 14. About 9,000 to 12,000 triangles each, plus 3,000 to 4,500 in rocket form.
- Geometry is cached per boat and shared between races. Textures are repainted per race and disposed with the model.

## Track select

- `fit()` in `menu.js` picks the column count that shows every track as large as possible in the space between title and footer. If cards would get too small to read, the card grid alone scrolls. Rules and footer stay put.
- The orange name bar is the chosen track, the white border is the cursor. Up and down follow the rows on screen.
- Mouse: click chooses, a second click goes to the boats. Keyboard and gamepad choose as they move.

## High jumps

The jump glitch was reported from real hardware without details. Four faults show up in captured jumps, and all are fixed:

- Cutting a corner in the air flew the camera through a checkpoint light shaft, washing out half the screen. Shafts now fade near the lens (`softNear`), and buoys, pylons and pickups shrink away before the near plane slices them (`shyInstances`), both in `glsl.js`.
- The distant water popped each time its grid moved with the camera, visible mostly from above. The grid now grows more gently and short waves fade out before the cells get too coarse for them. Change per step at 14 m is a third of what it was.
- Boat shadows on the water had blocky, striped edges, obvious once the boat left them behind. `SHADOW_GLSL` now weights its nine taps smoothly.
- The first landing of a race compiled the splash ring's shader, a likely stall.

## Architecture

Simulation, no Three.js, runs in plain Node:
- `waves.js`: one wave table generates both `waveHeight(x,z,t)` and the GLSL, so physics and rendering match.
- `track.js`: arc-length sampled spline, curvature, checkpoints, props as colliders, ramp surface.
- `boat.js`: four-point buoyancy, thrust, grip, ramps, air, boost.
- `pickups.js`: boost pickup placement, collection and respawn.
- `ai.js`: racing line, braking for bends, avoidance, ramps, pickups, boost.
- `race.js`: collisions, laps, ranking, rubber band. Boats push events (`land`, `hit`, `pickup`, `lap`...) that the presentation layer drains.

Presentation:
- `world.js` builds everything for a track. `resolveTheme` in `content.js` picks tropical, arctic, neon or storm scenery from the track's text and colours.
- `water.js`, `sky.js`, `particles.js`, `boatModel.js` (with `boatGeo.js`, `boatShapes.js`, `boatLivery.js`), `pickupView.js`, `boatView.js` (wake, hull foam, landing ring, contact shadow, spray), `glsl.js`.
- `post.js`: graphics tiers and bloom.
- `editor.js` (editor screen), `customTracks.js` (themes, checks beyond the schema, storage, JSON import and export).
- `view.js` (split layouts, chase camera), `hud.js`, `menu.js`, `input.js`, `audio.js` (synthesised), `game.js` (screens, race lifecycle, render loop).

Content loads only through `content.js`. It drops entries that fail `schema.js`, with a console warning, and falls back to `stubs.js` for any list that is missing. Delete `stubs.js` and its import once content is permanent.

Conventions: prop `t` is a fraction of course length. `offset` +1 is the right edge in the direction of travel. An arch at `scale` 1 spans the course. A start gantry is added if there is no arch near `t` 0. The first control point is the start line.

Lap count comes from the ruleset. `track.lapsDefault` is only used if a ruleset has no `laps`, which the current schema does not allow, so it has no effect today.

### Rendering

- Each viewport renders through its own HDR `EffectComposer`: scene, `UnrealBloomPass`, then a tone-mapping pass. Glow can't cross a split-screen seam. Equal-sized viewports share a composer. HUD and menus are DOM, so bloom never touches them.
- `post.js` replaces the bloom pass's bright filter with one that has a soft knee and rejects NaN. LOW skips the composer and draws straight to the canvas.

| Tier | Bloom | MSAA | Shadow map, 1-2P / 3-4P | Trees cast shadows |
|---|---|---|---|---|
| HIGH | full | 4x | 2048 / 1024 | yes |
| MEDIUM | half resolution | 2x | 1024 / 1024 | no |
| LOW | off | canvas | off | no |

- AUTO starts at HIGH. When frames run over 21 ms it lowers resolution, then the tier, then resolution again, down to LOW at 50%. A fixed tier only lowers resolution. Neither climbs back by itself: press G to reset.
- `World.aim()` recentres the shadow camera on the water ahead of each viewport's boat before it draws, so shadows render once per viewport. The light sits at least 25 degrees up, higher than the visible sunset sun, or whole bays would be in shade.
- Water, wakes and foam are custom shaders. They read the same shadow map through `SHADOW_GLSL`.
- Shore foam and shallows come from a distance-to-land texture baked per track (`bakeShore`).
- Shadow casters use a depth material that ignores colour maps (`plainDepth` in `glsl.js`). Three's shared one leaked a texture per track change.

### Custom track storage

`localStorage` keys: `stormwake.tracks` (saved list), `stormwake.draft` (last valid editor state), `stormwake.quality`. If storage is blocked, saves last until the tab closes and the editor says so.
Editor track ids look like `custom-<biome>-<key>`. The schema has no scenery field, so `resolveTheme` reads the biome from the id.

## Checked

v0.4, in Node and headless Chromium with software GL, no page errors:
- All 10 boats, stock and in rocket form. 1P in all three meter states, and a 4P split.
- Every ruleset starts every boat at 0. Rocket start leaves the meter at 0. One pickup deploys the kit, 3% left keeps it out, 0 folds it.
- AI races on the 6 shipped and 6 generated tracks: all finish, winning times from 2 s faster to 9 s slower than v0.3.
- Track select at 8 window sizes from 640x360 to 1920x1080 with 0, 3 and 14 custom tracks, driven with real mouse and keyboard events. All 7 stock cards show without scrolling from 844x390 up; 390x844 and 640x360 scroll the grid.
- 4P draw calls against v0.3: 555 instead of 809, or 705 instead of 1025 with every boat boosting. Triangles rose from 1.5 to 2.2 and 2.4 million, shadow passes included.
- Editor race and return, service worker 0.4.0 with an offline reload, fullscreen, stable GPU memory over restarts, and `tests/content.test.mjs`.

v0.3, in Node and headless Chromium with software GL, no page errors:
- AI races on the 6 shipped and 6 generated tracks: all finish, winning times within 7 s of v0.2.1 using the v0.3 rulesets, pickups collected on the water and in the air, none overlapping a solid.
- With pickups removed, no meter ever rises on any shipped track. Old, new and missing boost fields all load.
- A player boat collecting, boosting, folding away, and the pickup returning. All 10 boats transformed. 4P split with three boats boosting.
- An editor track raced with explicit `boost` props, and back to the editor. The service worker at 0.3.0, with an offline reload. Fullscreen.
- Restarts do not grow GPU memory.

v0.1 checks are below. For v0.2, in headless Chromium with software GL and no console errors:
- 1P to 4P on each tier, 2P keyboard driving with separate boost, split swap, resizing, random track, and an editor track raced to the results screen with AI.
- AUTO stepping down under simulated slow frames, and stable GPU memory over repeated track changes.
- The editor end to end with real mouse and keyboard events: placing, dragging, deleting, undo, themes, export, download, import errors, save, reload, delete, race and return.
- `tests/content.test.mjs` passes.

v0.1:

- `node --check` on every JS file.
- Node simulation: the full AI field finished on the 3 shipped tracks and 50 generated ones with Arcade rules; Hurricane rules on the 3 shipped tracks and one generated.
- Headless Chromium (software GL), no console errors: menus, both keyboard players driving, steering and boosting independently, respawn, pause, results, restart, 1P to 4P views, and simulated gamepads.
- Repeated restarts and track swaps do not grow GPU memory.
- With content blocked, the stubs load and race. The browser logs 404s in that case.

## Not done, or not checked

- v0.4 has not been run on a real GPU. Look first at a high jump on the track where the glitch was seen, 4P frame rate on HIGH with every boat in rocket form, paint and bloom brightness, and how readable the rocket form is in split-screen.
- Not tested here with physical gamepads or a person driving. Frame rate, handling feel, AI difficulty and audio mix all need a playtest. Resolution drops automatically if a race runs slow.
- Some keyboards block certain key combinations when two people share them. A pad for P2 avoids it.
- Bloom strength, the tier settings and the AUTO thresholds were tuned on software rendering. They need a look on real hardware, 4P HIGH first.
- The editor was not tested with touch, and it needs a mouse or keyboard: a gamepad can only back out of it.
- `vendor/addons/postprocessing/OutputPass.js` can't be imported because its `OutputShader.js` was never vendored. Nothing uses it.
- Pickup spacing and amounts, and how strong the transformation looks, need a playtest on a real GPU.
- The editor draws `boost` props but has no tool to place them.
- No touch controls, music, online play or saved records.
- Tuning lives in the `Boat` constructor (speed, grip, turn), the ramp launch line in `Boat.step`, and `Race.step` (rubber band).
