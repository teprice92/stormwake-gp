# Stormwake GP engine notes

Covers `index.html`, `src/main.js` and `src/engine/`. No build step.

    python3 -m http.server 8000     # from the repo root, then open http://localhost:8000

Needs WebGL2. Three.js 0.170 and its addons are vendored in `vendor/`. Apart from its own files, the game only requests the Barlow Condensed font from Google Fonts, which is optional (offline, the browser logs one failed request and uses a fallback face).

Quick start for testing: `?race=2&track=mango-bay&rules=arcade&split=columns`, or `?race=1&track=random&seed=42`.
Time trial: `?trial&track=ion-quay&boat=needle` (`boat` works for P1 in a race too).
Add `&ai=easy|normal|hard` to set the difficulty and `&quality=high|medium|low|auto` to force a graphics tier, neither of them saved. `?editor` opens the track editor.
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

## New in v0.5

- Music system, announcer lines, separate music and effects volume, and new synthesised effects. See Audio and Audio assets below.
- Announcer extras: the game's name on the first start press, the finishing place, and remarks on boost, big air and wrong way.
- No audio files are in the repository yet. Without them the game plays effects only, as before, with synth horns and fanfares where the announcer and the results sting would be.
- New files: `audioAssets.js`, `music.js`, `sfx.js`, `engineSound.js`, all in the `sw.js` precache list.
- Touch controls for player 1, a rotate hint for phones held upright, and menus sized for thumbs. See Touch below. New file: `touch.js`, in the precache list.
- **Release step:** also bump `AUDIO_VERSION` in `sw.js` when a file in `assets/audio/` is replaced by hand. Adding a file, or replacing one with `tools/build-audio.mjs`, doesn't need it.

## New in v0.6

- Two tiers of pickup, blue and red, and denser placement. See Boost below.
- AI boats leave pickups for humans, and what they do take comes back sooner. See Fairness.
- Slipstream and boost jump. See their sections.
- No new files. The precache list is unchanged, `VERSION` is 0.6.0.

## New in v0.26, landmark courses

Tables, medals and what is unchecked: `docs/V026-LANDMARKS3.md`.

- **Four sprints**: `black-sand`, `kilauea-coast`, `sydney-harbour`, `geiranger-run`.
- **`places3.js`** (new, in the precache list): `PLACES3`, `FINALES3`, mixed into `Stages.prototype` after `places2.js`. `_portal3` for the gateways half way, `_erupt` for geysers and lava fountains.
- **Falls that lie on the rock**: put a wall up with `_wallOf` (it calls `_range` and remembers the wall), then `_thread(s, side, { wide })` lays water or lava on exactly that surface. It repeats the arithmetic of `_range`: change one and the other has to follow.
- **`_land(s, side, u)`** gives firm ground on the bank. `_spot` gives sea level, so anything within about 30 m of the water sinks into the bank with it.
- **`theme.grove`** in `shores.js`: share of the palms on the islands behind a tropical course. Each palm is 372 triangles.
- **`score.js`**: mode `lydian`, voices choir, steel, uke, didge and fiddle.

## New in v0.25, landmark courses

Tables, medals and what is unchecked: `docs/V025-LANDMARKS2.md`.

- **Four sprints**: `seine-royale`, `canal-grande`, `niagara-plunge`, `grand-canyon`.
- **`places2.js`** (new, in the precache list): `PLACES2`, `FINALES2`, mixed into `Stages.prototype` after `places.js`. `_portal2` for the gateways half way, `_flow` for what moves. In what `_stand` puts up, +x is to the left of the course.
- **`score.js`**: mode `harmonic`, five voices, scale steps up to `f`.
- A route that runs diagonally gets a coarser height map. Lay a long one along an axis: cells must stay under 2 m.

## For v0.25: rival models

- The six rivals have generated models. Cost, sizes, flaws: `docs/V025-RIVALS.md`.
- New optional field in `index.json`: `board`, `[width, y, z]` in metres on the boat as raced (`readIndex`). `namePlate` in `boatModel.js` hangs a plate with the livery's number and name there, facing astern.

## New in v0.25, medals and performance
- **Medal times** are measured, not worked out from the length: `tools/medal-sim.mjs`. Old and new times: `docs/V025-MEDALS-PERF.md`.
- **Culling**: just before each view is drawn, `world.clip(cam)` skips the water tiles and `pickupView.clip(cam)` the pickups that camera can't see. Circuit land is split into map squares (`inSquares` in `land.js`). Anything that raises water more than 25 m above or below the course's own heights must widen `world.depths`, or it can vanish at the edge of the screen.
- `VERSION` is 0.25.0 in `sw.js` and `version.js` (integration branch `v025-integration`; not shipped until Taylor says so).

## New in v0.24

Taylor's requests of 29 December 2026. Tuning tables, courses, patrol model and its cost: `docs/V024-LANDMARKS.md`.

- **Landmarks** (`places.js`, new, in the precache list): landscapes for legs (`PLACES`) and landmarks at the finish (`FINALES`), mixed into `Stages.prototype` at the end of `stages.js`. Purely visual: the banks of the course stand in front of everything. `_live` moves what moves. `clearer(material, k)` takes a share of the haze off.
- **Four sprints**: `hoover-run`, `glacier-bay`, `fuji-bay`, `dragon-wall`. Paris, Rio and a volcano stand at the end of Neon Strait, Pearl Lagoon and Ember Traverse.
- **`theme.biome`** (optional) goes before the guesswork on the description in `resolveTheme`. A word like "glacier" in a description would otherwise turn a course arctic.
- **Pickups** (`pickups.js`): 26% fewer, at the best place of each stretch (`keyness`, `straightAhead`).
- **Engines** (`boat.js`): `PULL`, `BOOST_PULL`. Top speeds and boosted starts as before. Old ghosts still replay but were driven with the old engines.
- **AI** (`ai.js`): `SPEND` says when boost is worth it on Normal and Hard. Drivers bound for a hidden path go round what stands in the straight line to its mouth.
- **Patrol boat**: the generated model `boat-patrol`, with the lamps still in code. The code cutter remains as fallback.
- `VERSION` is 0.24.0 in `sw.js` and `version.js`.

## New in v0.23

Taylor's requests of 29 December 2026. Audit, per-course table and tuning: `docs/V023-WORLD.md`.

- **Shores** (`shores.js`): every course has a coast at sea level too, not only on raised water. `Shore` says where (`cover`), how far back (`back`) and in what shape (`COAST`); `buildBanks` builds it and hands back `ground(s, side, u)`, on which `Dressing` stands the course's kit (`THEMES`, `PIECE`). Random and editor courses use `BIOME_THEMES`. No hitboxes: all of it is behind the wall.
- **Buoys, not cones** (`markSpots` in `world.js`): on the outside of bends, over open water, and otherwise every 150 m.
- **Hidden paths:** all twelve courses have one, each with a gateway in the course's theme at both ends, two unexplained lamps on the approach, and a storm eye. A test drives every one of them.
- **Wrecks** (`crash.js` rules, `crashView.js` looks): tuning in `CRASH`. `Boat.hit(power, hard)` notes the hardest thing a boat ran into this step (`boat.blow`), `Crashes.check` decides. Never in time trials. `CRASHES: ON/OFF` on the title and pause screens, `?crashes=off` for one visit. New events: `crash`, `reborn`.
- **Music** (`score.js`): courses without a recording play a written score, rendered in small slices on the main thread. A recording in the slot always wins. `-final` versions are the same length, so the switch is on the beat.
- **Patrol cutter** (`patrolShape` in `chaosView.js`) with its own hull, instead of a repainted racer. The ferry has more on it.
- Particle kinds `FIRE` 8 and `SMOKE` 9. `soften` (`land.js`) uses number keys. Water shaders are untouched.
- `VERSION` is 0.23.0 in `sw.js` and `version.js`; four new files in the precache list.

## New in v0.22

- Generated assets, batch 2 of `docs/GRAPHICS-ASSETS.md`: models for the other nine fleet boats, and grain for land (`tile-ground`) and foam (`tile-foam`). The six rivals are still drawn in code.
- All nine follow Skipper: base64 files in `assets/models/`, `turn` 90, no `size` or `lift`. In stock paint they show no race number, name or PLAYER board, in a bought paint they keep the hull drawn in code, and `?models=code` turns everything off.
- New optional field in `index.json`: `narrow` (0.5 to 1) multiplies a model's width before it is measured (`readIndex`, `models.js`). Halide 0.844, ballast 0.831, sidewinder 0.848. Without it they came out 18 to 20% too wide and `fitModel` would have drawn them 5 to 7% short.
- Needle has its width in the file (length/width 4.44), narrowed on the outside only. Method, sizes and known flags of every boat: "Batch 2 as built" in `docs/GRAPHICS-ASSETS.md`.
- `World.update` now picks up `tile-foam` when it arrives. Before, a course built before the file was in, always the one behind the title, would have kept the foam made in code for the whole session.
- Spray in the air no longer uses the foam slot (`uPuff` in `particles.js`). A grey picture has no billows in its blue channel, so the puffs turned into a lattice of bubbles.
- Looks only: no file of the simulation changed, so times and ghosts still compare.
- The eleven new files are 10.1 MB, 13.6 MB as base64 text, about 9.8 MB over the wire where the server compresses text. With Skipper and the rock: 15.5 MB of text. All of it is fetched when the game starts, whichever boats race, but nothing waits for it. They are not in the `sw.js` precache list.
- To take one out: `node tools/build-models.mjs --remove boat-needle`, then bump `VERSION`. The fleet test in `tests/graphics-engine.test.mjs` wants all ten and will say so. `VERSION` is 0.22.0 in `sw.js` and `version.js`.

## New in v0.21

- First generated assets, batch 1 of `docs/GRAPHICS-ASSETS.md`: a model for Skipper (`boat-skipper`) and grain for cliffs and boulders (`tile-rock`). Every other boat and tile is still drawn in code.
- `assets/models/index.json` turns the boat 90 degrees, because its bow pointed along -X. It needed no `size` or `lift`.
- Looks only: no file of the simulation changed, so times and ghosts still compare.
- Skipper in stock paint no longer shows the race number, its name or the PLAYER board. Skipper in a bought paint keeps the hull drawn in code, and `?models=code` turns off both files.
- The two files are not in the `sw.js` precache list, so a first visit does not wait for them. They are cached when the game fetches them through the worker, normally on the second visit. Until then an offline start draws both in code.
- To take one out: `node tools/build-models.mjs --remove boat-skipper` (or `tile-rock`), then bump `VERSION`. `VERSION` is 0.21.0 in `sw.js` and `version.js`.

| File | Raw | Shipped | As base64 |
|---|---|---|---|
| `boat-skipper` | 11.4 MB, three 2048 px maps | 1008 KB, 18,000 triangles, three 1024 px WebP maps | 1.39 MB |
| `tile-rock` | 3.3 MB PNG, brightness 138.8 | 361 KB JPG, 1024 px, brightness 124.8 | 0.50 MB |

## New in v0.19

- Six sprints instead of two, up to 10 km and 24 checkpoints. Ember Falls and Polar Relay are unchanged. The engine has no limit on the length of a sprint, its checkpoints or the number of sprints; tested at 25 km with 60 checkpoints.
- Track select has two tabs, CIRCUITS and SPRINTS, with the length on every sprint's card.
- Scenery legs come from the course (`legs`). Everything along a long course is drawn only near a player.
- The simulation is the same on every older course: a scripted time trial takes exactly as long as in v0.16 on all six circuits and both sprints, so records and ghosts still compare.
- No new shipped files. `VERSION` is 0.19.0 in `sw.js` and `version.js`. `tests/sprint-expansion-engine.test.mjs` covers the engine side, `tests/sprint-expansion-content.test.mjs` the courses.

| Sprint | Length | Checkpoints | Waterfalls | Hazards | Scripted trial | Gold |
|---|---|---|---|---|---|---|
| Ember Falls | 2861 m | 8 | 1 | none | 50.6 s | none |
| Polar Relay | 3268 m | 9 | 0 | wave machine, whirlpool | 56.9 s | none |
| Pearl Lagoon | 5163 m | 13 | 0 | none | 79.7 s | 120 s |
| Neon Strait | 6419 m | 16 | 0 | wave machine | 101.1 s | 150 s |
| Ember Traverse | 7786 m | 19 | 2 | none | 122.6 s | 182 s |
| Polar Passage | 10,000 m | 24 | 0 | wave machine, whirlpool | 154.2 s | 233 s |

What long courses changed:

- **Finding a boat** (`Track.locate`): a search of the whole course looks at every 8th sample, then closely around the best.
- **Checkpoints left to the engine**: one every 300 m or so. This used to stop at 12.
- **Height map** (`levelField`): cells stay under 2 m on long sprints, and the size stays within 4096 a side. Ember Falls keeps its 1.3 m cells.
- **Waterfalls**: a sprint descent of 34% or more counts (`CASCADE`), 45% on circuits as before.
- **Hazards**: up to 24 of each (`MOST` in `waterToys.js`). The boats feel all of them; the shaders hold four, so each view is drawn with the four nearest (`showToys`).
- **Scenery** (`world.js`, `stages.js`): amounts grow with the length. Buoys, islands, rocks, ramps and arches go into the 420 m stretches that are hidden beyond 1.5 km (`SIGHT`). Pickups, checkpoint boards and mist are skipped away from every viewer.
- **HUD**: kilometres from 1000 m up, smaller dots on a crowded progress bar, CP instead of CHECKPOINT from ten up. The map draws only the part of the course around the boat.

## New in v0.18

- New bodies for all sixteen boats, built from the content's `BOAT_VISUALS`: beam, freeboard, canopy, drive, pattern and rocket colour. Carbon, brushed metal and contact shade on every hull. See Boat models.
- Water has three layers of ripples and foam that thins to a web of bubbles. Wakes, surf, whitecaps and spray share it.
- Land has grain, rock strata, a wet foot at the waterline and soft edges. Each circuit has the landmark the content names (`TRACK_SCENERY`), and bushes and boulders along the shore.
- The title camera runs alongside a boat, in the clear water left of the menu. Phones held upright keep the old orbit.
- Slots for generated boat models and textures, all empty in that release. See Generated models below, and `docs/GRAPHICS-ASSETS.md` for what to make.
- Looks only: no file of the simulation changed since v0.17, so times and ghosts still compare.
- New files, all in the `sw.js` precache list: `boatLook.js`, `boatParts.js`, `land.js`, `landmarks.js`, `modelSlots.js`, `models.js`, `assets/models/index.json` and three.js's `GLTFLoader.js`. Also `tools/build-models.mjs` and `tests/graphics-engine.test.mjs`. `VERSION` is 0.18.0 in `sw.js` and `version.js`.

## New in v0.17

- Every effect, engine, water, rocket, traffic, weather and transformation sound now has a slot for a recording. An empty slot plays the sound made in code, as before. See Audio below, and `docs/AUDIO-ASSETS.md` for what to record.
- No new recordings yet, so the game sounds as in v0.16 apart from what is below.
- Ambience per course, "Final stretch!", "Rival beaten!" and three lines per rival have slots too. They are silent until recorded.
- SOUND screen, from the title and the pause menu: MUSIC, EFFECTS, VOICES, AMBIENCE (once there is any) and mute. The volumes used to be in the pause menu only, and the announcer went with EFFECTS. A saved effects volume carries over to VOICES.
- Sprints look for their own music (`race-<course id>`), else what they had.
- `assets/audio/index.json` lists the files, so missing ones are no longer asked for.
- New files: `soundSlots.js` and `assets/audio/index.json`, both in the `sw.js` precache list; `tools/build-audio.mjs`, `tools/sound-levels.mjs`, `tests/sound-engine.test.mjs`. `VERSION` is 0.17.0 in `sw.js` and `version.js`.

## New in v0.16

- Sprints: races from A to B, run once, on courses with `type: 'sprint'` (`SPRINTS` in `src/content/tracks.js`, checked by `validateSprint`). See below.
- New files, all in the `sw.js` precache list: `sprint.js` (checkpoint chain; no Three.js), `sprintView.js` (checkpoint towers, light curtain, fireworks) and `stages.js` (scenery that changes along the run). `VERSION` is 0.16.0 in `sw.js` and `version.js`.
- `tools/sprint-sim.mjs` races every sprint. `tests/sprint-engine.test.mjs` covers the engine side.

### Sprints

- **Course** (`Track`, `open`): the first spline point is the start line, the last the finish. The engine adds 150 m of straight water before the start for the grid, and 430 m after the finish to stop in; keep both clear when drawing a course. `s` runs from `first` (negative) through 0 and `length` to `last`. Compare places with `track.gap(a, b)` or `track.loop`, never with `% length`: `loop` is Infinity on a sprint. The water thickens and then stops boats at both ends. A sprint may finish higher or lower than it began.
- **Checkpoints** (`checkpoints`, as `t`): taken strictly in order; the finish is the last one. Up to 6 m outside the water's edge still counts, so sliding wide in a storm is forgiven.
  - **Missed**: CHECKPOINT MISSED and 4 seconds to go back through it, then the boat is put back at the last checkpoint it took. Until then it gains no place.
  - **Wrong way**: the usual warning, with a countdown, then the same.
  - **Reset button**: also goes to the last checkpoint, or to the start line. On circuits it still rights the boat where it is.
- **No laps**: `Race.laps` is 1 whatever the ruleset says. Results are by finishing order, with time and gap; boats still out show the metres they have to go. Once home, a boat is steered to a stop by the engine, players' boats too.
- **HUD**: checkpoints instead of laps, the distance to the finish, and a bar with every checkpoint and boat. The map shows the 640 m around the boat. After the last checkpoint it says FINAL STRETCH and the music goes to its last-lap version. The announcer stays silent there, since that line says "lap".
- **Weather, traffic, whirlpools, wave machines, storm eyes**: as on circuits.
- **Rivals**: none. Each lives on a home circuit, and track select says so. One with a sprint as `trackId` is dropped as an unknown track; to allow it, pass `content.sprints` to `rivalsFrom` and `Rivals.at` too. `Race` itself can already take a rival on a sprint.
- **Ring Master**: needs a circuit. On a sprint it is a plain race, and track select says so.
- **Time trials**: supported. One run is the time, in calm weather without hazards or traffic, as on circuits. Records and ghosts are kept under the course's id, so they never mix with another track's. Medal times are per course (`TIME_TARGETS`): the four sprints of v0.19 have them, Ember Falls and Polar Relay do not, and track select says so.
- **Track editor**: circuits only. The button reads EDITOR: CIRCUITS ONLY on a sprint.
- **AI**: the racing line stops at the ends instead of wrapping, and an AI boat that is sliding wide before a checkpoint lifts off.
- **Scenery** (the course's `legs`, see `docs/CONTENT.md`; `LEGS` in `stages.js` for the first two): Ember Falls goes from basalt columns through a caldera with lava to a river village; Polar Relay from lighthouses through a relay station to ice needles, under northern lights. Each leg has its own land colours and plants, and the arches on the way are built to match. A sprint without legs gets its biome's look, with the grandstands, flags and distance boards every sprint has. Scenery is split into 420 m stretches, and those more than 1.5 km away are not drawn.

## New in v0.15

- Rivals: six named bosses, one per shipped track. Finish ahead of one and its boat is unlocked. See below.
- New files, all in the `sw.js` precache list: `rivals.js` (roster, traits, unlock store; no Three.js), `rivalView.js` (emblems, intro card, name tag) and `boatBoss.js` (boss bodywork). `VERSION` is 0.15.0 in `sw.js` and `version.js`.
- `tools/rival-sim.mjs` races every rival at home. `tests/rivals-engine.test.mjs` covers the engine side, and checks that every script is precached.
- Fixed: track select crashed for a time trial (in v0.14 too), because the hazard labels read a list from `false`.

### Rivals

**The content half is not in yet.** The roster is a stand-in, `RIVALS` in `stubs.js`. When `src/content/rivals.js` exists and exports a `RIVALS` array, `content.js` uses that instead. Its format is described at `rivalsFrom` in `rivals.js`, the only place that knows the field names. An empty array means no rivals, and the game is then as in v0.14. **Add `src/content/rivals.js` to the precache list when it lands**: a test fails until that is done.

- **When**: a plain race (any ruleset with AI boats and no `mode`) on the shipped home track. Not in time trials, Ring Master, or on edited and generated tracks. The rival takes the first AI place.
- **Win**: a player finishes before the rival, whatever place that is. The first to do so gets the credit, and the boat opens for everybody on this browser. It is saved at the finish line, not at the results.
- **Store**: `stormwake.rivals`, `{version: 1, beaten: {rivalId: {trackId, difficulty, timeSec}}}`, best time kept. Damaged data counts as not beaten, unknown rivals are kept, and if saving fails the win lasts until the page closes.
- **Boats**: `Rivals.choice(trial)` is the list for boat select. Time trials offer the stock boats only, so ghosts and records stay comparable. Rival boats have no paint shop.
- **Driving** (`TRAITS`, `levelFor`): each rival is the chosen difficulty plus its own pace, cornering, line, boost, start, shortcuts, blocking, storm nerve and last-lap push. With a human within 45 m it covers their side, but a rival with low `nerve` starts braking early and running wide. It uses the same boat physics, starts with an empty meter and gets boost only from pickups. Its base share of top speed is capped at 1; the usual rubber band applies on top.
- **Shown**: badge and prize on track select, a card before the countdown (skippable, and left out on restart), a panel with the gap, a name over the boat, a diamond on the map, and a panel in the results. Two synthesised sounds: `rival`, `rivalDown`.
- **Models**: a def with `boss: {trim, paint}` gets extra parts from `TRIM` in `boatBoss.js`, one of five 2048 px paints (`BOSS_PAINTS`), always-lit tubes (`NEON`) and a stronger pearl. Stock boats got a light pearl as well. A locked boat is shown dark with only its tubes lit.

## New in v0.14

- Whirlpools and wave machines. See below. Time trials have neither, and drive exactly as in v0.12 and v0.13, so old times and ghosts still compare.
- New files, both in the `sw.js` precache list: `waterToys.js` (simulation, no Three.js) and `waterToysView.js` (signs, marker poles, driftwood, the machine, spray). `VERSION` is 0.14.0 in `sw.js` and `version.js`.
- `tools/toys-sim.mjs` races the tracks that have them, with and without. `tests/water-toys-engine.test.mjs` covers the engine side and is imported by `tests/index.js`.
- Fixed: rain streaks drew black specks where multisampling pushed their alpha below zero (in v0.13 too).

### Whirlpools and wave machines

The content half owns where they are and how strong: `docs/CONTENT.md`, "v0.14 whirlpools and wave machines". `content.js` hands over `content.toys` (`hazardsForTrack`), checked once per track with `validateHazardProfile`. An invalid profile means none, with a console warning. Missing content means none anywhere.

- **`Race.toys`** is a `WaterToys`, stepped once per physics step for everybody. The engine refuses toys in a time trial even if the content offers some.
- **The water** is real: `setToys` in `waves.js` adds the funnels and wave trains to `waveHeight`, `waveSample` and `stormWave` (GLSL), so hulls, wakes, floats and shaders share one surface. At most four of each at a time (`TOYS`), the nearest ones on a course with more. Inside a whirlpool the sea's own waves shrink by up to 55%, or a storm would hide it.
- **Whirlpool**: pulls inwards (`PULL`), carries round (`SWIRL`), turns the bow (`TWIST`) and slows the middle (`DRAG`). It only acts inside its radius and on a hull in the water, for `escapeSec` at most, and then not again until the boat has left. It never stops, sinks or respawns anyone. Through the middle at race speed costs 3 to 6 m/s; crawling through costs far more.
- **Ways out**: boost leaves 35% of the grip, steering outwards takes off up to 45%. It always turns so that its inner side, towards the middle of the course, flows forwards.
- **Wave machine**: from GO, `telegraphSec` of warning, one pulse, `escapeSec` of still water. A pulse is a train of two to three crests, 84 m long, running down the course at 40 m/s. Boats that stay on it are carried along (`CARRY`, `FACE`): at race pace about 5 m gained on Ion Quay and Squall Line and next to nothing on Tokyo Daybreak, 8 to 15 m for a slow boat. It fills no boost. The lane leaves the middle of the course clear.
- **Weather**: a whirlpool has 80% of its strength on a calm day and all of it in the worst weather, never more than the content says. Waves from a machine ride on top of the weather's sea.
- **Telegraphing**: two road signs with flashing lamps before each. Whirlpools have nine marker poles with chasing lamps, a foam ring and mist, and the HUD names the side to keep to from `telegraphM` out. Machines light three lamps one by one, raise their arms, sound a horn and paint running chevrons on their lane, and the HUD counts down. Both are on the map, and track select names them.
- **Poles are not solid**, like the course's edge floats. The machine stands on the bank, out of reach.
- **AI**: goes round whirlpools on the inner side, and boosts out if caught. On Normal and Hard it lines up for a wave that will be running when it gets there; Easy ignores them. Passing traffic steers round both.
- **Colours and foam** are in `water.js`. A whirlpool's noise is carried round in two layers that take turns starting over, or it would wind up without end.

## New in v0.13

- Dynamic weather during races. See below. Time trials are always calm, and drive exactly as in v0.12.
- New files, both in the `sw.js` precache list: `weather.js` (simulation, no Three.js) and `weatherView.js` (light, haze, rain, spray). `VERSION` is 0.13.0 in `sw.js` and `version.js`.
- `tools/weather-sim.mjs` races every track with the weather on and off, on the real waves. `tests/weather-engine.test.mjs` covers the engine side. `tests/index.js` now imports every test file, so `node --test tests/` runs the lot.

### Weather

The content half owns the phases, the timetable and which track gets what: `docs/CONTENT.md`, "v0.13 dynamic weather". `content.js` hands over `content.weather` (`weatherAt`) and `content.forecast` (`weatherForTrack`), or null if they are missing, and then it is always calm.

- **`Race.weather`** is a `Weather`. Each physics step it takes one sample for everybody. Without the `weather` option (menus, `balance-sim.mjs`) it stays calm. It has its own random stream, so weather never changes the grid or the AI's moods. A sample with a missing or non-numeric field counts as calm.
- **Sea**: `setSea(k)` in `waves.js` scales the track's own wave height, for physics and shaders at once, up to 3 m. The pace of the waves never changes, because their phase is time times speed and the whole sea would jump.
- **Wind**: a sideways push of up to `WIND` 7.2 m/s2 on a boat of average weight, less on heavy ones. 35% of it blows all the time, the rest comes in gusts. Weaker head-on, in the air and in hidden paths. None at a standstill, before GO, or down a waterfall. It swings slowly, by about 24 degrees at most.
- **Gusts** (`GUST`): 1.4 s of warning, 0.8 s to build, 1.1 s at full strength, 1.2 s to go, then 2.6 to 4.6 s of rest. Hands off the wheel, one gust moves a boat 1 m (chop), 2 to 3 m (squall) or 3 to 5 m (storm).
- **Lightning** is only light and sound. The content's rate is saved up, not rolled for, so flashes come about as often as it says. One smooth flash each, at least 2.5 s apart, a fifth as bright with reduced motion.
- **Telegraphing**: `STORM IN 5 S` in the middle of the screen with a horn, a countdown under the phase name on the right, then a 3 s blend. An arrow shows where the wind pushes you, up being straight ahead. `GUST COMING`, more spray off the crests and a rising whoosh announce a gust. Track select shows the worst to expect (`FORECAST STORM`).
- **Visibility**: haze is capped at `THICKEST` 0.0042, which hides about a third of the contrast at 150 m. Lens drops keep to the rim of the view.
- **AI**: in foul weather it steers against its drift, keeps up to 2.5 m further from the edges and allows itself up to 14% less grip in bends (`FOUL` in `ai.js`).
- **Drawing**: colours blend towards slate and back by one number, `gloom`. The rain is one instanced mesh that wraps round each viewport's camera, with 45% of the streaks on LOW. Lens drops are part of the final pass, so LOW has none. Fair weather restores every value it changed.

## New in v0.12

- Time trials with ghost boats. See below. Races, Ring Master and split-screen are unchanged.
- New files, both in the `sw.js` precache list: `trial.js` (recording, playback, records; no Three.js) and `ghostView.js` (drawing). `VERSION` is 0.12.0 in `sw.js` and `version.js`.
- `tests/ghosts.test.mjs` covers the engine side and is imported by `tests/index.js`. `tests/time-trials.test.mjs` covers the content side.

### Time trials

The content half owns the rules, medal times, ghost format and storage keys: `docs/CONTENT.md`, "v0.12 time trials". `content.js` hands them over as `content.trial`, or null if they are missing or invalid, and then the mode isn't offered.

- **Flow**: TIME TRIAL on the title screen sets `game.trial` and one player. Track select then shows the best time, its boat, the medal times and a medal on each card, in place of rules and rivals. Boat select shows the best in that boat. Choosing 1 to 4 players, or racing from the editor, leaves the mode.
- **`Race.trial`** is a `Trial`, or null in any other mode. It allows one human, and turns traffic off so every attempt meets the same course. Boost works as everywhere else: empty at the start, pickups only, rocket form while there is any. The rocket start still works.
- **The clock**: the moment the line is crossed is worked out inside the physics step, because steps are 8 ms apart. Final times show milliseconds, rounded up, so 38.0004 never looks like 38.000.
- **Recording**: 10 poses a second, on the tenth, about 16 kB for a 33 s lap. The last sample is exactly the finishing time. Over ten minutes there is no recording, but the time counts.
- **Playback**: smooth curves through the positions, the short way round for angles, the rocket flag held. A respawn is a cut, not a slide. The ghost is never in `race.entries`, so it can't touch, tow, collect or trigger anything.
- **On screen**: a see-through copy of the record's boat, with its own transformation, a GHOST tag and a ring on the map. It fades out between 11 and 3 m from the player. The big number top left is seconds behind (+) or ahead (-) of the ghost at the same spot on the course, not at the same moment.
- **Records** (`Trials`): `stormwake.tt.v1.best.<course>`, `.ghost.<course>`, and the engine's own `.boats.<course>`, `{ boatId: seconds }`. Only a strictly faster run replaces the best and its ghost. The medal is worked out from the time on every load. A ghost is skipped if it is invalid or doesn't match the best time, boat and course.
- **Course ids** (`courseId`): shipped tracks use their id. Editor tracks add a hash of the course, so editing one starts its records afresh and renaming doesn't. Old records of edited courses stay in the store. Random courses are kept only until the page closes, and the results say so.
- One ghost per course, shared by all boats, as the contract says. It is solo only: `docs/ROADMAP.md` also mentions split-screen ghosts, which the contract rules out.

## New in v0.11

- Paint shop: storm eyes buy paint for boats. See below. Cosmetic only: a painted boat has the same stats, boost and transformation.
- New file, in the `sw.js` precache list: `unlocks.js`. `VERSION` is 0.11.0 in `sw.js` and `version.js`.
- `/` is a menu key now, for P2 what R is for P1.

### Storm-eye unlocks

The content half owns the paint (`boat.skins`): `docs/CONTENT.md`. Stock always comes first, is free, and is what a boat wears until told otherwise.

- **Economy** (`unlocks.js`). Collected = eyes found on the shipped tracks (`finds.js`, 60 in all; eyes on editor tracks are kept but don't count, or anyone could mint them). Spent = the prices of all the paint that is owned, added up on demand and never stored. Balance = collected - spent, never below 0. Buying doesn't touch `stormwake.eyes`, so the counts on the track cards stay true.
- **Because spent is derived**, changing a price later also changes what earlier buyers have spent, and removing a skin refunds it.
- **Storage**: `localStorage` key `stormwake.unlocks`, `{ owned: { boatId: [skinId] }, equipped: { boatId: skinId } }`. Broken JSON, wrong types, unknown ids and paint that is equipped but not owned all fall back to stock. Unknown ids stay in the store. If storage is blocked the shop works until the page closes, and says so.
- **Opening it**: PAINT SHOP on the title screen, or in each player's panel on boat select (R for P1, `/` for P2, Y on a gamepad, a tap). One screen for everybody (`state` is `garage`), and any player can drive it. Leaving goes back where it came from. Boat select then shows the boat that was last on view for the player who opened it, and everybody readies up again.
- **In it**: up to the boat row, left and right to change boat; on the paint row, left and right preview. OK, or a second click or tap on the same paint, uses it: owned paint goes on at once, locked paint asks first. The question starts on NOT NOW, so a double press spends nothing. A yes buys and equips.
- **Paint is per boat**, not per player. Two players on the same boat wear the same paint and tell each other apart by number and name board, as before.
- `Unlocks.look(def)` returns a painted copy of the boat def (`colors` and `pattern` replaced), used for human boats in races and on boat select. The AI and the title screen's race use the stock defs.
- `boatLivery.js` maps `pattern` to a design: `wave`, `stripes`, `checker`, `flames`. Any other name keeps the boat's own design in the skin's colours. A new pattern is one entry in `PATTERNS`.
- Rocket glow and flame tint come from the skin's accent through `glowColor`, which forces full saturation, so dark or pale paint still lights up.
- Content without any skins has no shop, no buttons and no balance.

## New in v0.10

- Ring Master: a ruleset scored by rings. See Ring Master below. Every other ruleset plays exactly as in v0.9.
- New files, both in the `sw.js` precache list: `rings.js` (rings and score), `ringView.js` (drawing). `VERSION` is 0.10.0 in `sw.js` and `version.js`.
- `tools/ring-sim.mjs` races Ring Master without a browser: layouts, how many rings the AI takes, and stand-in players. `tests/rings.test.mjs` pins the scoring.

### Ring Master

The content half owns the layout (`track.rings`) and the points (`rules.scoring`): `docs/CONTENT.md` and the v0.10 part of `CONTENT-NOTES.md`. The engine adds no rings, moves none, and gives no points of its own.

- `Race.rings` is a `Rings`, or null when the ruleset has another mode or the track has no rings. Then it is a plain race, and track select says so.
- `Race.standings` and `entry.place` are the ranking by points: points, then finish time with unfinished boats behind, then running order. `Race.order` and `entry.position` still mean who is ahead on the water, which rubber band, slipstream and traffic use. Without rings `standings` is `order`.
- The rings of a lap are one sequence in `t` order. Each boat has its own next ring, so nobody can take one from anybody else, and going back over one does nothing. A hidden ring that was bypassed is a miss. A miss or a new lap ends the streak.
- **Opening** (the engine's choice): 5.2 m radius on the water, 3.5 m for raised ones, less on a narrow hidden path. `height` is where the centre is. A ring at 0 is a hoop half under water.
- **Through it**: the keel is within the radius, sideways with 1.2 m of slack for half a hull. **Centred**: within half the radius with no slack, height included. Clean ramp jumps pass a 4 m ring 0.7 to 3.5 m above its centre, so its centre bonus goes to slower take-offs. On the water the keel is 3.7 m or more below, so the ring is out of reach.
- Drawing is per viewport: each player sees their own next ring lit, with the centre zone marked, and the one after it half lit. Gold on the water, pink raised, green hidden. The map shows what is left of the lap.
- The finish announcer leaves out the place, because rivals may still be scoring. The results headline waits for the last boat for the same reason.
- AI: `ring` in `difficulty.js` sets how often it goes for a ring, how far off the middle, and how often it takes a hidden path. It lines up with the ramp for a raised one, takes the activator for a hidden one, and brakes to make this ring and the next. The constants in `RING` (`ai.js`) come from a sweep over the shipped tracks that raised Hard from 55% to 72% of the rings before the hull slack was added.
- The editor draws the rings and keeps them right when the start moves or the course is reversed (a raised one stays past its ramp). It has no tool to place them.

## New in v0.9

- AI difficulty: Easy, Normal (default) or Hard, on the track screen, remembered. See Difficulty.
- 37 to 41% fewer pickups on the map, and a full meter lasts about 30% longer. See the v0.9 table under Checked.
- `tools/balance-sim.mjs` races without a browser and prints finish gaps, boost use and pickup counts.
- New file, in the `sw.js` precache list: `difficulty.js`. `VERSION` is 0.9.0 in `sw.js` and `version.js`. `tests/balance.test.mjs` fails if the versions or the list drift apart.

## New in v0.8

- Every boat has its own transformation, in stages, with its own machinery and sounds. See Transformations.
- Traffic: police boats, tour boats and creatures come through during a race, announced, and leave swell you can ride. See Traffic.
- Both come from optional content fields, `boat.transform` and `track.chaos`. Older, saved and generated content works without them.
- New files, all in the `sw.js` precache list: `boatKit.js`, `chaos.js`, `chaosView.js`. `VERSION` is 0.8.0 in `sw.js` and `version.js`.

## New in v0.7

- Courses have height: waterfalls, raised water and gorges. Hidden paths with breakable barriers and green activators. Ten collectable storm eyes per track, saved in the browser. Moving hazards, as groundwork. See Dramatic maps below.
- All of it comes from optional track fields. A track without them builds, looks and races as it did in v0.6.
- New files, all in the `sw.js` precache list: `drama.js`, `dramaView.js`, `terrain.js`, `finds.js`. `VERSION` is 0.7.0 in `sw.js` and `version.js`.

## Controls

| | P1 | P2 | Gamepad |
|---|---|---|---|
| Throttle / brake, reverse | W / S | Up / Down | RT or A / LT or B |
| Steer | A D | Left Right | Left stick or d-pad |
| Boost | Left Shift or Space | Enter, Right Shift or Right Ctrl | X or RB |
| Boost jump | E | . (period) or Numpad 0 | LB |
| Respawn | R | Backspace | View |
| Look back | Q | / | Y |

With one player, both keyboard sets drive the same boat. Esc, P or Start pauses, V swaps the 2P split, M mutes, G cycles graphics (AUTO, HIGH, MEDIUM, LOW).
Gamepads go to the last players: one pad in a 2P race drives P2, two pads drive P1 and P2. The keyboard always works for P1 and P2. P3 and P4 need pads.

### Touch

`touch.js` owns the on-screen controls. `Input.read()` merges `touch.state` into player 1's input, next to the keyboard and pads, so the simulation doesn't know about it.

- Steering is an analog slider: 62 px from centre to full lock at 844x390, with a small dead zone and a gentle curve near the centre. A press on the pad reads the thumb's position, a press elsewhere in the lower left brings the pad to the thumb. Past full lock the pad is dragged along, so reversing needs no travel back.
- GAS, BRAKE, BOOST and JUMP belong to whichever pedal is nearest the thumb, so it can roll between them. BOOST and JUMP also hold the gas, so an empty meter doesn't stop the boat. Rolling from BOOST onto JUMP keeps boosting, which is what steers a hop. The ring around BOOST is the meter.
- Shown in a race when TOUCH CONTROLS (pause menu, stored in `stormwake.touch`) is ON, or is AUTO and all of these hold: the main pointer is a finger, or the last pointer used was one; and no gamepad assigned to player 1 is in use. Connecting or using such a pad hides them, disconnecting it or touching the screen mid-race brings them back. In 2P with one pad the pad is P2's, so P1 keeps the controls.
- OFF on a touch device leaves the pause button, or there would be no way back to the setting.
- While they are up, `.hud.touch` moves the map to the top left and speed and boost to the bottom centre. Sizes come from `--k`, set from player 1's viewport in `place()`, down to 0.58 in split views.
- `viewport-fit=cover` is on, so the page runs under notches. `--sl --st --sr --sb` on `:root` are the safe-area insets, `placeRect()` in `hud.js` gives each viewport `--il --it --ir --ib` for the screen edges it touches. New full-width UI must use them.
- The page never pans or zooms (`touch-action: none`). A new list that scrolls must be added to the `pan-y` rule at the top of `style.css`.
- Phones held upright get a full-screen rotate hint, and a race pauses. GO LANDSCAPE enters fullscreen and locks the orientation where the browser can (Android). iOS can't.
- Sound unlocks on `pointerup`, `touchend` and `click` as well as `pointerdown`: for a finger, browsers count the lift as the gesture, not the press.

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
- Tracks with v0.7 fields open, race, save and export with them intact, and MAKE START LINE and REVERSE DIRECTION carry them along. The map draws falls, hidden paths and storm eyes. A hidden path that would cross a new start line is removed with a notice. A reversed waterfall becomes a steep climb.
- There are no tools to add heights, hidden paths, barriers, activators or eyes. Write them in the JSON and import it.

## Dramatic maps

### Track fields the engine reads

All optional. The first five match `src/content/schema.js`. The last two are engine-only: the schema rejects them today, so no shipped or saved track can use them until it is extended.

| Field | Meaning in the engine |
|---|---|
| `elevation: [{t, height}]` | Height of the resting water in metres along the course, `t` 0 to 1 with equal ends. 0 is the open sea, negative is a gorge. Between keys the height never overshoots them. A descent steeper than 0.45 and at least 5 m tall becomes a waterfall with a sharp lip |
| `shortcuts: [{id, start, end, offset}]` | A hidden path leaving the course at `start` and rejoining at `end`. `offset` is how far out its middle lies, in half-widths, with the sign giving the side. The engine pulls the line taut and keeps rock between path and course, so the real apex can differ. It can't cross the start line |
| `collectables: [{t, offset, height?, shortcut?}]` | A storm eye. `height` is metres above the water, default 1.9. With `shortcut`, `offset` is across that path. **The index in this list is the save key: append new ones, never reorder** |
| prop `{type: 'barrier', shortcut, t, offset, scale}` | Closes that path. The engine puts it just inside the mouth, wall to wall, and ignores `t` and `offset`. `scale` sets its height |
| prop `{type: 'activator', shortcut, t, offset, scale}` | Opens that path's barrier for 14 s. Place it on the course ahead of the mouth |
| barrier without `shortcut` (engine-only) | Stands on the course at `t`, `offset`; 14 m wide at scale 1 |
| prop `{type: 'hazard', t, offset, scale, period?}` (engine-only) | A mine swinging across 45% of the half-width either side of `offset` every `period` seconds, default 6 |

A shortcut without a barrier is simply open. An activator or barrier naming an unknown shortcut does nothing.

### How it behaves

- Hidden paths live in the course's own coordinates, `s` along and `lat` across. Laps, checkpoints, ranking and wrong-way need no special case, and a path can't skip a checkpoint. The course widens by up to 11 m towards each mouth.
- Hidden paths are fast water, 1.45 times top speed. The risk is narrow water, rock on both sides, and the barrier: at 13 m/s or more it breaks and you keep 86% of your speed (94% boosting). Slower, you bounce, and the third knock breaks it. It mends after 30 s once nobody is near.
- A fall counts as a plunge once the water has dropped 6 m below where the boat left it. Gravity is 1.5 times stronger, steering is lighter, the camera hangs back and opens by up to 17 degrees (4 with reduced motion), and landing throws a crown of spray and adds a little speed.
- Respawning near a fall puts you 60 m before the lip. There are no pickups on falls.
- AI boats stay on the main line and try a hidden path with a 16% chance a lap each. Only humans collect storm eyes.
- The map shows falls as pale bars and activators in green. A hidden path appears on it once you have been down it.
- Eyes save the moment they are taken, on shipped and saved custom tracks only. Random tracks and unsaved drafts show them but don't keep them. Eyes found earlier turn a dim blue.

## Boost

Boost comes from pickups and nothing else. `Boat.collect()` is the only code that raises the meter. Air time, near misses and clean driving pay nothing, and that code is gone.

- Every boat starts at 0, in every ruleset. `startAmount` is still required by the content schema, but the engine ignores it. Rocket start (throttle within about half a second before GO) is a shove forward and leaves the meter alone.
- Any boost above 0 can be fired. The old 6% minimum is gone, so a boat in rocket form can always boost. AI boats burn down to 0 for the same reason.
- `boat.stats.boost` scales how much of `speedMult` a boat gets.
- Everyone shares the same pickups. A collected one vanishes for all boats and returns after `pickupRespawnSec`, or sooner if an AI boat took it (see Fairness). A boat with a full meter still takes it.

### Ruleset contract

`rules.boost`, read by `normalizeBoost` in `boat.js`:

| Field | Meaning | If absent |
|---|---|---|
| `startAmount` | ignored since v0.4: boats start empty | |
| `drainPerSec` | meter used per second of boost, out of 100 | 20 |
| `speedMult` | top speed multiplier while boosting | 1.45 |
| `pickupAmount` | meter per blue pickup, 0..1 | 0.45 |
| `redMultiplier` | a red pickup is worth this many blue ones (1 to 5, capped at a full meter). **Optional, and `validateRules` rejects it today**: add it to the schema before using it | 2 |
| `pickupSpacing` | metres between automatic clusters (25 at least) | 120 |
| `pickupRespawnSec` | seconds until a collected pickup returns | 2.2 |

`drainPerSec` and `pickupAmount` are read by size: above 1 is out of 100, 1 or below is a fraction. So `pickupAmount: 1` is a full meter, not 1%. Old `airPerSec` and `nearMiss` fields are ignored.

### Pickup placement (`pickups.js`)

| Tier | Worth | Where automatic ones go | Look |
|---|---|---|---|
| `blue` | `pickupAmount` | on the racing line, plus a second choice beside it | one small canister, round hoop, short beam |
| `red` | twice that | by the edge markers, past ramp lips, overhead | twin tanks, six-sided frame, tall beam |

- `placePickups(track, spacing)` runs once per race, since spacing belongs to the ruleset. It works from the spline, so shipped, generated and editor tracks all get pickups. The layout is fixed for a given track id and spacing.
- Clusters are spread evenly from 45 m after the line to 90 m before it, which keeps the grid clear. Each has a blue one where a boat cutting the bend will be (`racingLine`), and what goes with it cycles through `CLUSTERS`: another blue, a red at the edge, a red overhead, or, since v0.9, nothing (two clusters in five). Above 200 m of spacing (`SPARSE`, 110 before v0.9) the line gets two blue ones in a row.
- Overhead ones (`hover`) ride `HOVER` metres above the moving water, out of reach without a boost jump. They need a fairly straight run-up, so in a bend one waits for a later cluster. In big swell a boat now and then catches one off a crest.
- Every ramp gets a red one 13 m past the lip and a blue one on the water beside it.
- Automatic pickups keep clear of rocks, buoys, pillars, ramps and each other, and slide to a nearby spot if theirs is taken.
- Track props `{ type: 'boost', t, offset, scale, tier }` are added on top. `tier` is optional: `'red'`, or anything else (or nothing) for blue, so older tracks load unchanged. `scale` sizes the pickup and its reach. One placed on a ramp floats above the deck. There is no field for height.
- Reach is 4.2 m from the hull's centre line for blue, 4.6 m for red, 5.6 m overhead.
- The editor draws reds in red and keeps `tier` through save, export and import, but can't set it.

`pickupView.js` draws them in three instanced meshes per tier, however many there are. Lime now belongs to the meter alone; pickups, their pop-ups and map dots are blue or red. Green is kept free for v0.7's activators.

### Difficulty (`difficulty.js`)

`LEVELS` holds everything that differs, one commented field each. `Race` takes `difficulty` (an id, Normal if absent) and hands the level to every `Driver`. Saved under `stormwake.difficulty`. It applies from the next race, in every ruleset. The menu backdrop always uses Normal.

| | Easy | Normal | Hard | v0.8 |
|---|---|---|---|---|
| Top speed, share of the boat's own | 82 to 92% | 90 to 100% | 98 to 100% | 88 to 100% |
| Racing line (`line`), wander | none, 1.15 | 0.4, 0.8 | 0.75, 0.4 | none, 1 |
| Seconds before it lights the rockets on clear water | 0.6 | 0.2 | 0 | 0 |
| In the mood to boost | 40% | 65% | 95% | 55% |
| Picks the most useful pickup, not the nearest | no | yes | yes | no |
| Rocket start | never | 30% | 85% | never |
| Slows down when ahead of you (`ease`) | 1.4x | 0.85x | 0.2x | 1x |
| Leaves pickups for you when you are within | 200 m | 140 m | 60 m | 170 m |

- No level exceeds the boat's own top speed, except through the ruleset's rubber band when it is behind.
- The racing line (`lineOf`) is a string pulled tight round the course, worked out once per track. The blue pickups lie on the older, rougher line, so a boat follows the proper one only as far as its meter is full. Following it all the time was slower: 82.1 s against 79.9 s for two solo laps.
- What an AI boat takes in front of you still comes back in time for you, on every level.

### Fairness (`race.js`, `ai.js`)

The distances and strengths below are v0.8's. Difficulty now scales them.

Each step the race tells every AI boat how close the nearest human behind is, and how far it leads the best human (`_mood`).

- **Human within 170 m behind:** it steers round pickups it could reach, except for one about every 6 s when it is nearly empty. It never goes for red.
- **Anything an AI boat takes is back sooner:** after 60% of `pickupRespawnSec`, or with a human behind, in 60% of the time the human needs to get there, whichever is less (0.3 s at least). This is the part that guarantees boost to whoever trails.
- **In the lead:** blue only, and it lights the rockets less often and on a fuller meter, up to the full effect 160 m ahead of the best human.
- **Behind the humans:** it takes everything, and jumps for the overhead ones.
- **Rubber band:** easing off when ahead went from 16% to 24% of pace, catch-up from 22% to 20%, and 11% for the front two. All are still multiplied by the ruleset's `rubberBand`.
- The pickup rules and the boost restraint apply in every ruleset, including those with `rubberBand: 0`.

### Slipstream (`Race._draft`)

- Every boat remembers its lateral position for the last 50 m, so the lane is the whitewater you see, not a line behind the rival's present position.
- Full strength 9 to 28 m back and within 2.2 m of the wake's centre, fading out at 46 m and 4.4 m. Both boats must do 18 m/s. It takes about 0.6 s to build and lingers for a second or so after leaving: that is the slingshot.
- A full slipstream adds 15% top speed and 60% thrust, on top of boost. It never touches the meter. AI boats get half.
- Feedback: the wake lane glows cyan, SLIPSTREAM bar, spray torn past the hull, wider view, wind in the engine sound, a whoosh and a light rumble when it locks.

### Boost jump (`Boat.step`)

- A press, not a hold. Works on water, on a ramp, or up to 0.12 s after leaving either, whenever the meter is above 0. It costs 18% of the meter. With less than that left it takes everything and jumps lower, down to 55% of the launch speed.
- About 3.4 to 4 m high and 1.35 s long. On a ramp it adds about a third of that to the launch.
- Boosting in the air pushes the boat sideways with the stick, up to 9 m/s, and turns it faster. Without boost the air handling is as before.
- "Big air" from the announcer needs 1.6 s for a boost jump, 0.9 s otherwise.

### Tuning knobs

| What | Where |
|---|---|
| Strength of the wind, shape and spacing of gusts | `WIND`, `STEADY`, `GUST` in `weather.js`; `WIND_ALONG`, `WIND_AIR`, `WIND_LEE` in `boat.js` |
| Haze, rain, darkness | `HAZE`, `THICKEST`, `DROPS`, `gloom` in `weatherView.js` |
| How careful the AI is in bad weather | `FOUL` in `ai.js` |
| Speed of hidden paths | `CURRENT` 1.45 (top speed), `CURRENT_PUSH` 2.2 (thrust) in `boat.js` |
| Feel of a plunge | `PLUNGE`, `FALL_PULL`, `FALL_STEER`, `FALL_TURN`, `SURGE` in `boat.js`; `this.fall` in `view.js` |
| What counts as a waterfall | `FALL_SLOPE` 0.45 (sprints: `CASCADE` 0.34), `FALL_MIN` 5 in `track.js` |
| Barriers and activators | `SMASH` 13, `HOLD` 14, `MEND` 30, speed kept, in `drama.js` |
| Reach of eyes and activators | `EYE_REACH` 4.4, `KEY_REACH` 5 in `drama.js` |
| Everything about how well the AI drives | `LEVELS` in `difficulty.js` |
| How often AI boats use hidden paths | `dare` in `difficulty.js` |
| Width of the mouths | `FLARE` 11, `FLARE_IN` 85 in `track.js` |
| Height and roughness of canyon banks | `buildBanks` in `terrain.js` |
| Worth, reach, height and mix of pickups | `TIERS`, `HIGH_REACH`, `HOVER`, `CLUSTERS` in `pickups.js` |
| How polite AI boats are | `CHASE`, `AI_RESPAWN`, `AHEAD` in `race.js`, `chase`, `manners`, `restraint` in `difficulty.js` |
| Rubber band | `Race.step`, times `ease` and `chaseUp` in `difficulty.js` |
| Slipstream lane, build-up and AI share | `WAKE`, `DRAFT_IN`, `DRAFT_OUT`, `AI_DRAFT` in `race.js` |
| Slipstream strength | `DRAFT_SPEED`, `DRAFT_ACCEL` in `boat.js` |
| Jump cost and height, air steering | `JUMP_COST`, `JUMP_SPEED`, `JUMP_ON_RAMP`, `AIR_PUSH`, `AIR_PUSH_MAX` in `boat.js` |
| Colours and beam height | `LOOK` in `pickupView.js` |

### Transformations (`boatKit.js`)

Rocket form still means the meter is above 0. The HUD says GRAB A PICKUP, ROCKETS READY, then BOOSTING while the button is held. Looks and sound only: the physics never sees any of it.

Fields read from a boat:

| Field | Meaning | If absent |
|---|---|---|
| `transform.stages[]` | played one after another | a sequence for the hull type (`FALLBACK`) |
| `stages[].part` | `foils`, `intakes`, `jets`, `tabs`, `nozzle`, `vents`, `wings`, `stacks`, `rails`, `fins`, `paddles` | unknown parts are skipped |
| `stages[].duration` | seconds. Only the proportions are kept exactly: the total becomes 0.28 + 0.36 x the sum, held between 0.5 and 1.1 s | |
| `transform.character` | not read by the engine | |

| Boat | Stages |
|---|---|
| Skipper | foils, intakes, jets |
| Needle | tabs, spike nozzle, vents |
| Halide | intakes, foils, wings (the only boat with wings) |
| Ballast | vents, tabs, a 2x3 row of stacks |
| Afterglow | vents, telescoping ring burners, light rails |
| Mayfly | six water-strider legs, tabs, slim tail boosters |
| Salt Shaker | superchargers, fanned pipes, tabs |
| Sidewinder | fins, tabs, a nozzle that swings in from the side |
| Pocket Comet | vents, intakes, five-petal star nozzle |
| Tug Life | crowned funnels, cowl ventilators, side paddle wheels |

- `CUT` in `boatKit.js` holds the per-boat variants. `MOUNTS` in `boatShapes.js` says where parts sit on each hull. A new part needs an entry in `PART_NAMES`, a builder, and a motor and lock in `Sfx.machine`.
- Emptying the meter plays it backwards from wherever it is.
- One skinned mesh per boat, posed by hand, hidden while folded. `createBoatModel(def, { kit: false })` gives a boat without one.
- `model.cues`, refreshed by every `update`, lists what happened this frame: `{ do: 'move'|'lock'|'ready'|'back'|'shut', part, stage, of, seconds }`. `Game._machine` turns them into sound, a camera nudge and rumble for human players, and steam for everyone.
- Boat select replays the transformation every 6.5 s, with sound the first time only.

## Traffic

`chaos.js` is the simulation, `chaosView.js` the drawing. Fields read from `track.chaos[]`:

| Field | Meaning | If absent |
|---|---|---|
| `type` | `police`, `tour` or `creature` | `tour` |
| `name` | shown in the warning. For creatures it picks the shape: ray, manta or skate; eel, serpent, snake, worm, dragon or kraken; anything else is a whale | Traffic |
| `behavior` | `pursue`, `cross` or `breach` | by type |
| `firstSec`, `intervalSec` | race clock of the first pass, and the time between passes (at least 9 and 5) | 15, 40 |
| `speed` | 1 is 46 m/s, 0.1 to 2 | 1 |

`[]` means none. With no field, `chaosForTrack(track)` from the content module decides, and without that `DEFAULT_CHAOS`. At most six entries are used.

- **Spawning.** A pass that is due waits up to 9 s for a fair moment, then is skipped. At most two at once, one with 3 or 4 players or on the LOW tier (`chaos.cap`), and never two of the same behavior. Nothing starts within 420 m of the flag for the player it would target.
- **pursue** starts at least 155 m behind a player, picks a lane away from players and rock, overtakes and leaves.
- **cross** starts at least 290 m ahead and wanders from bank to bank. Not near a waterfall.
- **breach** is on a clear stretch about 3 s ahead. The water erupts for 1.7 s first. Whales and rays leap up to twice with room underneath; serpents cross as arches you can drive through.
- **Warnings**, once per player and pass: siren, ship's horn or roar, a banner with name, distance and side, a blinking diamond on the map, and arrows on the water along the coming path (`NOTICE` has the distances).
- **Collisions** push a boat sideways and keep at least 62% of its speed (`KEEP`), at most once per 0.9 s. No respawn, no spin.
- **Swell** (`SWELL`) is real height: buoyancy adds `track.traffic.lift()`, and the view draws the same numbers. Visitors can also be drafted.
- AI boats steer round traffic. In attract mode it follows one boat of the field.

## Audio

- `audio.js` is the only part the game talks to. It owns the volumes, the announcer and the mixing. The bus layout is at the top of the class.
- `music.js` decides what plays. Crossfades take 0.35 to 1.4 s, and the old music carries on until the new file is ready, so a slow download is never a gap.
- `soundSlots.js` is the list of slots: name, level, and what strength, distance or a streak does to a clip. No browser code, because the build tool and the tests read it too.
- Each part of a sound is recorded or not on its own. A recorded `engine-low` without `engine-high` does the whole range, so a synthetic scream never sits on a real engine. A loop that arrives mid-race restarts the running voices with it.
- Levels: the build tool gives every clip of a kind the same loudness, and `gain` in `soundSlots.js` puts it where its stand-in was. `tools/sound-levels.mjs` measures the stand-ins and prints those gains.
- `?sounds=synth` plays the stand-ins even where there are recordings. A file dropped on the window plays in the slot it is named after until the next reload.
- `audioAssets.js` fetches and decodes what `index.json` lists. A network failure is tried again next time. The four most recently used pieces of music stay decoded (about 20 MB per minute of stereo).
- `sfx.js` holds the one-shot effects, `engineSound.js` the engine, water and rocket sound for each human player, and traffic, weather and ambience. Heavy boats rumble and light ones buzz. Revs run away when the propeller leaves the water.
- Transformations (`Sfx.machine`): a motor and a lock per part, each stage's lock higher than the last, heavy boats lower, then an engine spool. The reverse is quieter. Recorded, all parts share a few clips, tuned by part, stage and weight (`MOTOR`). Music dips to 55% during each move, on its own gain (`musicDip`), so it can overlap the announcer. All of it follows EFFECTS.
- Traffic: `hail-*` effects for the warnings and a `TrafficVoice` per kind (`engineSound.js`) that follows distance to the nearest player.
- Final lap: starts when the first human player begins it. If the final-lap file is exactly as long as the race file it takes over at the same moment in the music, otherwise it starts from its beginning. With no file, the race music speeds up by 6%.
- Announcer: speaks for the first human player to reach the final lap or the flag, everyone after that gets the synth jingle. Music drops to 35% and effects to 60% under a line. The countdown is either all voice or all horn if the lines are still downloading at "3".
- Title call: `voice-title` plays when a player count is chosen on the title screen, and carries on over the next menus. A race cuts it off. Once per page load, not on later returns to the title: it is an opening moment, and players come back through the title often. TRACK EDITOR doesn't count as a start press, because the editor is silent. If the file takes over 2.5 s to be ready the call is skipped, and the next start press from the title tries again.
- Priority: the title, countdown, final lap and finish lines always speak, and cut off whatever is being said. The remarks (`voice-boost`, `voice-big-air`, `voice-wrong-way`) speak only when nobody else is, are dropped rather than queued, and stay out for 1.5 to 2 s after a main moment even when that was a synth sound. An interrupted line fades out in 40 ms before the next starts, so two never overlap.
- Remark limits, shared by all players: boost and big air every 20 s at most, wrong way every 12 s, and 5 s between any two except the warning. They reset each race. Numbers are at the top of `audio.js`; what counts as big air (0.9 s) and wrong way (2 s) is at the top of `game.js`.
- Queued lines (`_queue`): "Rival beaten!" waits for the finishing place, a rival's intro for the drums, a rival's last word for the results sting. One at a time, dropped by the countdown or a new scene.
- The content's `SOUND_MIX` sets ambience against music and rivals against the announcer. Only those ratios are used: music, effects and announcer keep the balance they had.
- Pausing muffles the music. The editor is silent, because M is not available there. A hidden tab suspends all sound.
- Volume: the SOUND screen, 0 to 10, left and right to change. M still mutes everything. Stored in `stormwake.volume` and `stormwake.muted`.
- Browsers block sound until the first key, click or tap. A gamepad button only counts in some browsers, so a pad-only player may need one key press.

## Audio assets

Effects, loops, ambience and new speech: see `docs/AUDIO-ASSETS.md`. This section is about music and the announcer lines of v0.5.

Files ship as base64 text, `assets/audio/<name>.mp3.b64.txt`, listed in `assets/audio/index.json`. `tools/build-audio.mjs` writes both. After putting a file there by hand, run it with `--scan`; a file that isn't listed isn't played. Every file is optional.

| Name | Plays | If missing |
|---|---|---|
| `menu` | title, track select, boat select, after the results sting | silence |
| `race-mango-bay` | Mango Bay | `race-default`, then `menu` |
| `race-blue-rift` | Blue Rift | same |
| `race-ion-quay` | Ion Quay | same |
| `race-squall-line` | Squall Line | same |
| `race-copper-cut` | Copper Cut | same |
| `race-tokyo-daybreak` | Tokyo Daybreak | same |
| `race-default` | generated and editor tracks | `menu` |
| `race-<track id>-final`, for example `race-mango-bay-final` | that track's final lap | its race music, 6% faster |
| `race-default-final` | final lap when `race-default` is playing | same |
| `results` | results screen, once, then `menu` | synth fanfare over `menu` |
| `voice-title` | first start press on the title screen, once per page load | silence (the menu blip still plays) |
| `voice-three`, `voice-two`, `voice-one` (or `voice-3`, `voice-2`, `voice-1`) | countdown, one second apart | synth horn |
| `voice-go` | GO | synth horn chord |
| `voice-final-lap` | first player starts the final lap | synth jingle |
| `voice-finish-1` to `voice-finish-10` | first player crosses the line, by place among all boats | `voice-finish` |
| `voice-finish` | same, for a place with no file of its own (11th, 12th) | synth fanfare |
| `voice-boost` | a player's empty meter gets its first pickup, so the rockets come out | silence (the pickup chime still plays) |
| `voice-big-air` | a player has been in the air for 0.9 s | silence |
| `voice-wrong-way` | a player has faced the wrong way for 2 s | silence (the HUD still warns) |

If you can't do them all, start with `menu`, `race-default` and the countdown, `voice-go`, `voice-final-lap` and `voice-finish`. That covers every screen.

| | Music | `results` | `voice-*` |
|---|---|---|---|
| Format | MP3, 44.1 kHz stereo, 128 kbps constant | same | MP3, 44.1 kHz mono, 96 kbps |
| Length | 75 to 120 s, loops | 4 to 10 s, plays once | 3, 2, 1: under 0.9 s. go: under 1.2 s. The others: under 2.5 s |
| Loudness | -14 LUFS integrated, peaks under -1 dBTP | same | -16 LUFS, peaks under -1 dBTP |
| Size as base64 | about 1.3 MB per minute | under 0.25 MB | under 50 KB |

- **Loops:** cut from the first beat of a bar to the first beat of a later bar, with no fade in or out. The length is bars x 4 x 60 / BPM seconds in 4/4. Suno songs usually have an intro and an ending, so cut a loop from the middle. Padding that MP3 encoders add at the ends is skipped automatically.
- **Keeping an intro:** leave the file uncut and give its loop points in `clips.json` beside it when building, for example `{ "race-mango-bay": { "loop": [8.0, 104.0] } }`. The intro plays once, then that section repeats.
- **Final-lap variants:** best is the same music with more on top, cut to the same start and length as the race file. Lengths must match within 0.1 s for the swap to stay on the beat.
- **Style:** instrumental. Vocals fight with the announcer. Engines fill the range below about 250 Hz, so let drums and leads carry the track.
- **Voice lines:** no silence before the word, or the count lags behind the numbers on screen.
- **Download:** a player gets `menu`, the voice lines, and the race and final-lap music of tracks they actually play. Nothing is precached, so a track's music works offline only after it has been played online once.

`node tools/build-audio.mjs <folder>` does the level, the MP3 and the text. Cut loops and trim the ends of voice lines first. By hand (ffmpeg):

    # measure: prints integrated loudness (I) and true peak
    ffmpeg -hide_banner -i in.wav -af ebur128=peak=true -f null -
    # music: cut the loop and set the level (here 2 dB down)
    ffmpeg -ss 8.0 -to 104.0 -i in.wav -af volume=-2dB -ar 44100 -ac 2 -b:a 128k race-mango-bay.mp3
    # voice: trim silence at both ends
    ffmpeg -i in.wav -af "silenceremove=1:0:-45dB,areverse,silenceremove=1:0:-45dB,areverse" -ar 44100 -ac 1 -b:a 96k voice-go.mp3
    # to text
    base64 -w 0 race-mango-bay.mp3 > assets/audio/race-mango-bay.mp3.b64.txt && node tools/build-audio.mjs --scan

A file that can't be decoded logs a warning and counts as missing. `STORMWAKE.audio.music.now` in the console names what is playing.

## Boat models

- `boatGeo.js`: the toolkit. `skin()` lofts a surface over cross-sections, smooth both ways, creased only where told (chines, sheer). `foil()` makes wings, fins and struts, `lathe()` nacelles and nozzles.
- `boatLook.js`: what a boat should look like. The content's `visual` comes first, then `CAST` (what shipped boats were always known for), then the stats, so generated boats get a body of their own too. Broken values are clamped or ignored.
- `boatShapes.js`: the `mono`, `catamaran` and `hydro` hulls. `boatParts.js`: the engines, cockpits, wings and deck gear they are fitted with.
- `boatLivery.js`: paints a 1024 px texture per boat in the visual's pattern, or one of five designs, in hull and accent colours, name, number, panel lines and the wing's name board. Coordinates are centimetres on the hull.
- Colour, metalness, roughness, clearcoat, glow, weave and contact shade are vertex attributes, so a whole boat is one mesh. A racing boat is 2 to 4 draws (body, glass, kit, flame). The body has about 10,000 to 13,500 triangles.
- `bakeShade` works out the contact shade once per shape. `far` swaps in a lighter cut of every mesh for boats that are small on screen, chosen per view in `game.js`.
- Geometry is cached per boat and shared between races. Textures are repainted per race and disposed with the model.

### Generated models

- `modelSlots.js` has the slot names, limits, fitting and file checks. No Three.js, because `tools/build-models.mjs` and the tests use it too. `models.js` loads what `assets/models/index.json` lists. Nothing waits for it, and a broken or missing file leaves that slot to the code.
- A boat model hides the hull, glass and livery, and with them the race number and the PLAYER board, unless its entry has a `board` (the rivals). The kit, flames, spray and hitbox stay ours. It is made slimmer if its entry says so (`narrow`), then scaled evenly to the hull's box (`fitModel`), and has no lighter cut for the distance.
- A boat in a skin from the paint shop keeps the hull drawn in code (`boatSlot`), because a model could not show the paint. So does the dark shape of a rival not yet beaten.
- Tiles are read as brightness around mid grey, so an empty slot, a grey pixel, changes nothing. `tile-foam` replaces the foam texture made in code on the water, not in the spray.
- `?models=code` ignores every model and tile.

## Track select

- Two tabs, CIRCUITS and SPRINTS. Click one, or move up to it and press left or right. Each remembers its last course. Random and custom tracks are with the circuits.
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
- `boat.js`: four-point buoyancy, thrust, grip, ramps, air, boost, plunges.
- `drama.js`: barriers, activators, storm eyes and hazards for one race.
- `chaos.js`: traffic and its swell, for one race.
- `sprint.js`: checkpoints in order, distance to the finish, and where a boat is put back, for sprints.
- `rivals.js`: the roster, how rivals drive, and who has been beaten.
- `trial.js`: time trial recording, ghost playback and records.
- `pickups.js`: boost pickup placement, collection and respawn.
- `ai.js`: racing line, braking for bends, avoidance, ramps, pickups, boost.
- `race.js`: collisions, laps, ranking, rubber band. Boats push events (`land`, `hit`, `pickup`, `lap`...) that the presentation layer drains.

Presentation:
- `world.js` builds everything for a track. `resolveTheme` in `content.js` picks tropical, arctic, neon or storm scenery from the track's text and colours.
- `land.js`: the material and smoothing for everything made of ground or rock. `landmarks.js`: the sight each circuit is known by.
- `terrain.js`: canyon banks, the rock beside hidden paths, and waterfalls. `dramaView.js`: barriers, activators, storm eyes, hazards.
- `stages.js`: scenery by legs, grandstands and boards on sprints. `sprintView.js`: checkpoint towers and fireworks.
- `finds.js`: which storm eyes have been collected. `unlocks.js`: what they were spent on, and which paint each boat wears.
- `water.js`, `sky.js`, `particles.js`, `boatModel.js` (with `boatLook.js`, `boatGeo.js`, `boatParts.js`, `boatShapes.js`, `boatKit.js`, `boatLivery.js`, `models.js`), `chaosView.js`, `pickupView.js`, `boatView.js` (wake, hull foam, landing ring, contact shadow, spray), `glsl.js`.
- `post.js`: graphics tiers and bloom.
- `editor.js` (editor screen), `customTracks.js` (themes, checks beyond the schema, storage, JSON import and export).
- `view.js` (split layouts, chase camera), `hud.js`, `menu.js`, `input.js`, `touch.js`, `audio.js` (with `audioAssets.js`, `music.js`, `sfx.js`, `engineSound.js`), `game.js` (screens, race lifecycle, render loop).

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
- Course heights are baked into one grid (`Track.levelField`), which JS reads directly and the shaders read as a float texture (`uLevel`), so boats sit on the water you see. A flat course skips it. Baking took 55 to 135 ms here.
- Away from the course the water returns to sea level, hidden under the banks. Falls also get their own sheet of white water, because the moving water grid is too coarse for a cliff edge at a distance.
- Water, wakes and foam are custom shaders. They read the same shadow map through `SHADOW_GLSL`.
- Shore foam and shallows come from a distance-to-land texture baked per track (`bakeShore`).
- Shadow casters use a depth material that ignores colour maps (`plainDepth` in `glsl.js`). Three's shared one leaked a texture per track change.

### Custom track storage

`localStorage` keys: `stormwake.tracks` (saved list), `stormwake.draft` (last valid editor state), `stormwake.quality`, `stormwake.volume`, `stormwake.muted`, `stormwake.touch`, `stormwake.difficulty`, `stormwake.crashes` (`on` or `off`), `stormwake.rivals` (see Rivals), `stormwake.eyes` (`{trackId: [indexes into collectables]}`), `stormwake.unlocks` (see Storm-eye unlocks), `stormwake.tt.v1.*` (see Time trials). If storage is blocked, saves last until the tab closes and the editor says so.
Editor track ids look like `custom-<biome>-<key>`. The schema has no scenery field, so `resolveTheme` reads the biome from the id.

## Checked

v0.24, in headless Chromium with software GL, no page errors apart from the web font this machine can't fetch. Frames were stepped by hand:

- The four new courses at the start, in every leg, at the hidden path and through the finale; the three stronger finales; the patrol boat by day and night, and with `?models=code`; the sprint tab of the menu.
- MEDIUM draws 0.60 to 1.11 million triangles in 140 to 307 draw calls (1P), the most on Dragon Wall and Fuji Bay. v0.22 had 0.78 to 0.81 on Mango Bay. LOW: 0.46 to 0.81.
- Without a browser: every hidden path, six AI boats home on all ten sprints on Normal and Hard without a respawn or a missed gate, solo trials with three boats on every course that has medals.
- Tests: 189 before, 216 now, 19 of the new ones in `tests/landmarks.test.mjs`. Pictures: `docs/v024-contact-sheet.jpg`, `docs/v024-tracks/`.

v0.23, in headless Chromium with software GL, no page errors. Frames were stepped by hand:

- All twelve courses in two places each against v0.22 from the same camera, all twelve gateways, both support boats, and a player's wreck from impact to return. Three random courses build.
- 2P: only the wrecked player's half fades out, and both race on.
- The crash setting changes its label and is saved. A sprint, a random course and a circuit each get their own music buffer; the scores were checked by numbers (level, peak, seam), **not by ear**.
- Without a browser: every hidden path driven end to end and quicker than the course, a boat wrecked every 8 s on every course that always got going again, six AI boats home on all twelve courses, no respawns or missed checkpoints on the sprints.
- All 189 tests pass (178 before, 11 new in `tests/world.test.mjs`). Pictures: `docs/v023-*.jpg`.

v0.22, in headless Chromium with software GL, no page errors. Frames were stepped by hand and the AI steered for the players:

- All nine boats in boat select, in rocket form and in a race on Mango Bay: bow forwards, on the waterline, rocket parts unfolding from the boat. Sizes measured in the game are in `docs/GRAPHICS-ASSETS.md`.
- Every fleet boat wears its model in stock paint and the hull drawn in code in another paint. With `?models=code` all boats and tiles are drawn in code.
- Ground and foam tile, same frame with and without: no change in brightness to the eye, no seams seen on Mango Bay. The other courses were not looked at.
- 2P and 4P on Mango Bay draw. A race with the models drew 0.78 to 0.81 million triangles in 151 to 155 draw calls (1P MEDIUM).
- All 178 tests pass. Screenshots: `docs/fleet-*.jpg`.

v0.21, in headless Chromium with software GL, no page errors, Skipper as a model against `?models=code`. The frames were stepped by hand and the boat was placed on the course, then drove itself:

- Mango Bay: bow forwards, moving the way it points, and the waterline and scale match the hull drawn in code at rest and at 94 MPH.
- Rocket form: folded with an empty meter, unfolds after driving through a real canister, folds away again once the meter is empty. Engines, foils and pods sit on the model as they do on the code hull. Same frame counts in both modes (52 to the canister, 164 to empty and folded).
- Rock tile, same frame with and without it on Blue Rift: fine cracks up close, hard to see at race distance, no change in brightness (132.7 against 133.2). No seams or repeats seen in three places each on Copper Cut and Blue Rift.
- 2P on Mango Bay: it draws, and player 1 has no PLAYER board while player 2 does.
- The model adds 36,000 triangles and 2 draw calls to a frame, shadows included. The code hull it replaces has 13,270 triangles, drawn for the shadow as well.
- The title screen shows v0.21.0. All 176 tests pass.
- Screenshots: `docs/skipper-model-*.png`, with `-code` for the same view drawn in code.

v0.19, in headless Chromium with software GL, no page errors: every leg of the four new sprints, track select at 1280 x 720 and 844 x 390 with mouse and keyboard, Polar Passage from start to results in 4P, the same course as a time trial (record and medal saved, ghost there on the next run, gap shown). Screenshots: `docs/stormwake-v19-*.png`.

`node tools/sprint-sim.mjs --seeds 1 --levels normal`: six AI boats finish every sprint with no checkpoint missed and nobody put back.

Building a long course's world takes 1.3 to 2 s here, against 0.8 s for Ember Falls. Most drawn in one frame of a race at three places along the course, HIGH: Polar Relay 0.87 million triangles in 301 draw calls (4P: 3.63 million, 1320), Polar Passage 1.16 million in 337 (4P: 4.69 million, 1414), Ember Traverse 1.48 million in 211 (4P: 5.98 million, 933). Ember Falls reaches 1.30 million in 1P.

v0.18, in headless Chromium with software GL, no page errors: the title screen at desktop and phone size, all ten boats, races on all six circuits and both sprints, 1P to 4P.

Drawn in one frame, 10 s into the same kind of race, v0.17 against v0.18:

| Race | Triangles | Draw calls |
|---|---|---|
| Mango Bay 1P HIGH | 827,000 → 783,000 | 105 → 126 |
| Mango Bay 2P HIGH | 1,588,000 → 1,635,000 | 202 → 259 |
| Mango Bay 3P HIGH | 2,503,000 → 2,410,000 | 332 → 395 |
| Mango Bay 4P HIGH | 3,275,000 → 3,203,000 | 434 → 563 |
| Polar Relay 4P HIGH | 3,341,000 → 4,050,000 | 1543 → 1614 |
| Mango Bay 1P MEDIUM | 649,000 → 669,000 | 97 → 114 |
| Mango Bay 1P LOW | 525,000 → 525,000 | 64 → 80 |

- The simulation and game loop took 0.4 to 2.2 ms per frame in both versions, without drawing.
- Model slot, with a made-up 28 MB GLB (30,000 triangles, three 2048 px maps): shrunk to 0.6 MB, built, loaded, turned, scaled and seated on the water, with the rocket engines unfolding over it.
- Screenshots: `docs/stormwake-v18-*.png`. `docs/skipper-ref-*.png` are reference pictures for the generator, not screenshots.

v0.16, in Node and headless Chromium with software GL, no page errors. The AI drove for the players:

- Polar Relay from start to results in 1P, Ember Falls at eight places up to the finish, 2P and 4P on both, a time trial, a missed checkpoint, track select for races and time trials, the race behind the title screen starting again after its finish. Changing between a sprint and a circuit leaves no geometry or textures behind.
- Against v0.15, 75 s of racing on five of the six circuits, Ring Master included, with weather and hazards: every boat ends in exactly the same place.
- A sprint draws 0.7 to 1.05 million triangles in 1P, a circuit about 0.6 million (Blue Rift). 4P on Polar Relay: 3.5 million in 1650 draw calls.
- Screenshots: `docs/stormwake-v16-*.png`.

`node tools/sprint-sim.mjs --seeds 8 --trace`, Arcade, six AI boats, weather, traffic and hazards on. Every boat finished; 3 of 288 missed a checkpoint, all on Polar Relay, and were put back:

```
ember-falls    easy    win 56.3  last 65.5  home 48/48  respawns 0  missed 0  hits/min 5.1  fuelled 67%  spread 253 m  whirlpools 0  waves 0  at rest 0.2 m/s, 374 m past
ember-falls    hard    win 47.1  last 53.9  home 48/48  respawns 0  missed 0  hits/min 8.4  fuelled 62%  spread 305 m  whirlpools 0  waves 0  at rest 0.2 m/s, 374 m past
ember-falls    normal  win 50.2  last 57.2  home 48/48  respawns 0  missed 0  hits/min 7.0  fuelled 68%  spread 222 m  whirlpools 0  waves 0  at rest 0.3 m/s, 374 m past
polar-relay    easy    win 67.0  last 74.6  home 48/48  respawns 0  missed 0  hits/min 8.7  fuelled 74%  spread 178 m  whirlpools 0  waves 4  at rest 7.5 m/s, 374 m past
polar-relay    hard    win 56.0  last 63.1  home 48/48  respawns 1  missed 1  hits/min 8.1  fuelled 71%  spread 231 m  whirlpools 0  waves 0  at rest 0.5 m/s, 374 m past  cpMiss@3137 respawn@2878
polar-relay    normal  win 58.4  last 67.7  home 48/48  respawns 2  missed 2  hits/min 8.3  fuelled 75%  spread 342 m  whirlpools 0  waves 2  at rest 0.2 m/s, 374 m past  cpMiss@1274 respawn@917 cpMiss@1274 respawn@917
```

v0.15, in Node and headless Chromium with software GL, no page errors. The AI drove for the players:

- 1P win and unlock on Tokyo Daybreak, then driving the won boat in boat select. 2P loss on Mango Bay. 4P boat select and race on Squall Line with won, locked and stock boats. Touch layout at 844x390. Time trial track select.
- Against v0.14, first 45 s on all six tracks: a race without a rival and a time trial both give the same boat states.
- Screenshots: `docs/stormwake-v15-*.png`.

`node tools/rival-sim.mjs --seeds 4`, Arcade, a scripted stand-in player in a stock boat, weather, traffic and hazards on:

```
Mako Sol       easy    beaten 3/4  gap 0.9 s  place among AI 1.0  lead changes 4.8  respawns 0  home 4/4
Mako Sol       normal  beaten 1/4  gap -1.6 s  place among AI 1.8  lead changes 6.8  respawns 0  home 4/4
Mako Sol       hard    beaten 1/4  gap -2.7 s  place among AI 2.3  lead changes 2.5  respawns 0  home 4/4
Isolde Frost   easy    beaten 4/4  gap 4.5 s  place among AI 1.3  lead changes 2.0  respawns 0  home 4/4
Isolde Frost   normal  beaten 3/4  gap 2.2 s  place among AI 2.8  lead changes 4.3  respawns 0  home 4/4
Isolde Frost   hard    beaten 2/4  gap -4.5 s  place among AI 2.0  lead changes 9.8  respawns 0  home 4/4
Volt Vesper    easy    beaten 4/4  gap 7.4 s  place among AI 1.3  lead changes 4.5  respawns 0  home 4/4
Volt Vesper    normal  beaten 4/4  gap 3.0 s  place among AI 1.8  lead changes 4.5  respawns 0  home 4/4
Volt Vesper    hard    beaten 2/4  gap 1.1 s  place among AI 2.8  lead changes 6.0  respawns 0  home 4/4
Gale Harrow    easy    beaten 2/4  gap 1.5 s  place among AI 1.0  lead changes 3.0  respawns 0  home 4/4
Gale Harrow    normal  beaten 3/4  gap 3.1 s  place among AI 1.5  lead changes 5.8  respawns 0  home 4/4
Gale Harrow    hard    beaten 2/4  gap -2.6 s  place among AI 1.5  lead changes 4.0  respawns 0  home 4/4
Rusty Maddox   easy    beaten 4/4  gap 5.5 s  place among AI 1.0  lead changes 3.3  respawns 0  home 4/4
Rusty Maddox   normal  beaten 3/4  gap 1.2 s  place among AI 1.0  lead changes 4.8  respawns 0  home 4/4
Rusty Maddox   hard    beaten 2/4  gap -0.7 s  place among AI 3.0  lead changes 2.5  respawns 0  home 4/4
Kage           easy    beaten 4/4  gap 6.2 s  place among AI 1.0  lead changes 1.5  respawns 0  home 4/4
Kage           normal  beaten 4/4  gap 2.6 s  place among AI 1.0  lead changes 5.5  respawns 0  home 4/4
Kage           hard    beaten 3/4  gap 2.0 s  place among AI 2.3  lead changes 3.3  respawns 0  home 4/4
ALL            easy    beaten 21/24  gap 4.3 s  place among AI 1.1  lead changes 3.2  respawns 0  home 24/24
ALL            normal  beaten 18/24  gap 1.7 s  place among AI 1.6  lead changes 5.3  respawns 0  home 24/24
ALL            hard    beaten 12/24  gap -1.2 s  place among AI 2.3  lead changes 4.7  respawns 0  home 24/24
```

v0.13, in Node and headless Chromium with software GL, no page errors. The AI drove for the players, with frames stepped by hand:

- 1P on MEDIUM and HIGH, 2P and 4P on LOW, touch layout at 844x390, and a time trial on Squall Line.
- Storm, pause, boat select, track select, trial: sea, fog, light and rain all return to the track's own. Three restarts in a storm: no growth in geometries, textures or programs.
- Time trials: the AI's lap on all six tracks is identical to v0.12's, recording included, so old ghosts and records stay fair. A race without weather ends its first 30 s in the same state too.
- The simulation takes as long as in v0.12.
- Tests: 71 of 71. Screenshots: `docs/stormwake-v13-*.png`.

`node tools/weather-sim.mjs`, Arcade, 6 AI boats on Normal, 2 seeds. Everybody finished and nobody needed a respawn:

| Track | Winner, calm | Winner, weather | Last, calm | Last, weather | Hits a boat a minute, calm / weather |
|---|---|---|---|---|---|
| Mango Bay | 97.8 s | 100.2 | 106.6 | 111.2 | 7.6 / 7.4 |
| Blue Rift | 126.6 | 135.2 | 149.7 | 151.4 | 6.4 / 6.7 |
| Ion Quay | 121.4 | 121.7 | 131.4 | 133.9 | 10.0 / 7.4 |
| Squall Line | 147.4 | 167.3 | 170.0 | 181.0 | 4.5 / 3.3 |
| Copper Cut | 128.2 | 129.1 | 138.3 | 139.8 | 7.9 / 8.7 |
| Tokyo Daybreak | 132.0 | 135.1 | 150.5 | 155.2 | 6.1 / 6.4 |

On Squall Line most of that is the waves: with the wind or the AI's caution switched off it is just as slow.

v0.12, in Node and headless Chromium with software GL, no page errors. Laps were driven by the AI in the player's seat, with frames stepped by hand unless noted:

- Whole laps: first time, then a slower one in another boat against the ghost, results, records and medals back on track and boat select.
- Playback stays within 1.5 m of the drive it recorded, and the gap within 0.15 s (tests).
- Random course: not stored, but its ghost is there for the next attempt. Editor course: stored, and no old ghost after an edit.
- Broken, foreign and blocked storage (tests). Six restarts with a ghost: no growth in geometries, textures or programs.
- Real keys from the title to a run and the pause menu, in the live loop with drawing stubbed out. Touch layout at 844x390, title also at 667x375.
- Service worker 0.12.0 installs, and time trial opens offline as far as boat select.
- A 4P Arcade race after a trial: eight boats, no ghost, the usual HUD.
- Tests: 57 of 57. Screenshots: `docs/stormwake-v12-*.png`.

The medal times are too easy. The AI's lap in each of the ten boats, with a rocket start, waves and course heights on:

| Track | Gold | AI best | AI median | AI slowest | Golds of 10 |
|---|---|---|---|---|---|
| Mango Bay | 38 s | 28.98 | 34.20 | 35.55 | 10 |
| Blue Rift | 47 | 42.53 | 44.60 | 54.76 | 8 |
| Ion Quay | 47 | 39.06 | 42.26 | 44.16 | 10 |
| Squall Line | 59 | 48.26 | 50.07 | 52.56 | 10 |
| Copper Cut | 52 | 39.36 | 41.34 | 44.38 | 10 |
| Tokyo Daybreak | 52 | 43.70 | 45.28 | 50.58 | 10 |

v0.11, in Node and headless Chromium with software GL, no page errors. Frames were stepped by hand; key, tap and click events were real, gamepads were simulated. Content was the content half's uncommitted v0.11 files, as they stood on 2026-12-24:

- Buying: 12 eyes, a 9-eye paint, 3 left, equipped, `stormwake.eyes` unchanged, all still there after a reload. A double press on a locked paint and Esc both spend nothing. Stock goes back on for free.
- Too few eyes: no question, and `buy` and `equip` refuse when called directly.
- Storage: broken JSON, arrays, strings, null, wrong types, repeated and out-of-range eyes, unknown skin ids, paint equipped but not owned, eyes cleared after buying, storage that throws on every access, and content without skins.
- An eye event during a race raised the balance by one, and it held after a reload. The event was injected, not driven through.
- 2P race: both players painted, all rivals in stock. 1P in rocket form. Both players on one boat.
- Racing 15 s in each of the 20 paints ends in exactly the same state as in stock.
- All 20 paints looked at folded and in rocket form with the rockets firing.
- Tapping through the shop at 844x390 with nothing off screen, boat select with 4 players, two simulated gamepads.
- Going through all 20 paints leaves 94 more geometries in memory, and a second time through adds none. Switching paint takes about 50 ms here.
- Service worker 0.11.0 installs, and the shop opens offline.
- Tests: 40 of 40, plus 3 of 3 in `tests/skins.test.mjs`, which `tests/index.js` did not import yet. Screenshots: `docs/stormwake-v11-*.png`.

v0.10, in Node and headless Chromium with software GL, no page errors. Content was the content half's uncommitted v0.10 files, as they stood on 2026-12-24. Waves and course heights on, as in the browser:

| Ring Master, six AI boats, 6 shipped and 4 generated tracks | Easy | Normal | Hard |
|---|---|---|---|
| Rings on the water taken | 71% | 78% | 82% |
| Raised | 46% | 40% | 40% |
| Hidden | 19% | 26% | 35% |
| Winner's points, mean | 5653 | 6403 | 6688 |
| Finish time, mean | 154.6 s | 144.1 s | 139.5 s |

| Stand-in player's wins, 6 shipped tracks, 2 seeds | Easy | Normal | Hard |
|---|---|---|---|
| Sharp: rarely misses | 10 of 12 | 7 of 12 | 4 of 12 |
| Casual | 3 | 1 | 0 |
| Racer: ignores the rings | 0 | 0 | 0 |
| Crawler: 62% speed, through the middle of every one | 12 | 12 | 11 |

- All 180 AI boats finish, with one respawn. Nothing solid stands in an opening.
- Every ring near a waterfall can be reached, but some only by braking hard at the lip: Copper Cut t 0.815 and Ion Quay t 0.345 at about 15 m/s, Tokyo Daybreak t 0.275 at 20, Squall Line t 0.41 at 25. At race speed a boat flies 15 to 60 m over them.
- In the browser: a whole race to final results, a raised and a hidden ring scored, 2P with a different next ring in each half, touch at 844x390, no rings on the track, the editor (draw, reverse, move the start, still valid), real key events in the live loop, eight restarts without lasting GPU memory growth.
- Service worker 0.10.0 installs, and Ring Master starts offline.
- AI races on Arcade at each difficulty finish at the same times as v0.9 to 0.1 ms.
- Tests: 40 of 40. Screenshots: `docs/stormwake-v10-*.png`.


v0.9, in Node and headless Chromium with software GL. The browser logged only the blocked web font and the announcer's usual second file names.

Pickups and drain, v0.8 to v0.9. Meter time is timed by holding boost on a full meter in a race. The stand-in player always drives the same way (the v0.8 AI's habits at full pace) against Normal in v0.9:

| Ruleset | `drainPerSec` | Full meter | Spacing | Respawn | Pickups per track | Stand-in: pickups/min | Has boost |
|---|---|---|---|---|---|---|---|
| Arcade | 26 to 20 | 3.85 to 5.00 s (+30%) | 75 to 120 m | 1.2 to 2.2 s | 60.7 to 36.0 | 16.4 to 9.7 | 86 to 82% |
| Hurricane | 42 to 32 | 2.38 to 3.12 s (+31%) | 60 to 85 | 0.8 to 1.5 | 73.8 to 46.7 | 19.0 to 12.2 | 80 to 78% |
| Chill Cruise | 12 to 9 | 8.33 to 11.12 s (+33%) | 115 to 125 | 2 to 2.5 | 58.0 to 34.8 | no AI | no AI |
| Boost Brawl | 15 to 11.5 | 6.68 to 8.70 s (+30%) | 55 to 85 | 0.6 to 1.2 | 78.8 to 46.7 | 20.8 to 11.4 | 95 to 93% |
| Endurance | 38 to 29 | 2.63 to 3.45 s (+31%) | 90 to 140 | 1.5 to 2.6 | 52.3 to 31.2 | 14.6 to 8.6 | 72 to 63% |

Rocket form is still on for most of a race, since each pickup now lasts longer. If boost should run dry more often, lower `pickupAmount` next.

AI only, 6 boats, 6 shipped and 4 generated tracks. Mean finish of winner / whole field, seconds:

| Ruleset | Seeds | Easy | Normal | Hard |
|---|---|---|---|---|
| Arcade | 3 | 131.8 / 139.2 | 119.4 / 126.3 | 113.9 / 119.1 |
| Hurricane | 1 | 211.2 / 223.8 | 188.3 / 201.0 | 179.9 / 190.0 |
| Boost Brawl | 1 | 125.4 / 133.8 | 108.1 / 115.8 | 101.8 / 108.0 |
| Endurance | 1 | 355.4 / 372.4 | 324.5 / 342.3 | 320.9 / 331.8 |

v0.8 on Arcade: 121.2 / 127.5. Every boat finishes everywhere, Chill Cruise with AI added included, with 3 respawns in all.

Stand-in player against the best AI, 6 shipped tracks, seconds ahead (minus: behind) and wins:

| Ruleset | Seeds | v0.8 | Easy | Normal | Hard |
|---|---|---|---|---|---|
| Arcade | 3 | +2.0, 13 of 18 | +8.4, 18 of 18 | -0.3, 8 of 18 | -7.7, 4 of 18 |
| Hurricane | 3 | +0.9, 9 of 18 | +13.7, 16 of 18 | -2.9, 7 of 18 | -15.7, 3 of 18 |
| Boost Brawl | 3 | +0.6, 11 of 18 | +6.6, 17 of 18 | -1.3, 8 of 18 | -11.5, 0 of 18 |
| Endurance | 2 | +5.0, 9 of 12 | +19.9, 12 of 12 | -1.5, 7 of 12 | -12.3, 5 of 12 |

- Use at least 3 seeds for this one. The seed also picks the player's boat, and with seed 1 alone Hard on Hurricane looked like +0.9.
- Difficulty by mouse and keyboard, saved over a reload, `&ai=` not saved. Track select fits without page scrolling at 1920x1080, 1280x720, 1024x768, 844x390, 640x360 and 390x844; the cards scroll in the last two.
- Service worker 0.9.0 installs, and the game reloads offline.
- Tests: 27 of 27. Screenshots: `docs/stormwake-v09-title.png`, `-difficulty.png`, `-race.png`.

v0.8, in Node and headless Chromium with software GL, no page errors. Content was the content half's uncommitted v0.8 files, as they stood on 2026-12-23:
- AI races, 6 boats, traffic on: 6 shipped tracks on Arcade (two seeds) and Hurricane, 6 generated tracks on Arcade and Hurricane, and the shipped tracks with an AI driving a player's boat. Everyone finishes, no respawns, winners within a few seconds of a run without traffic.
- Races with 1, 2 and 4 players, touch, a random track, an editor draft with `chaos: []`, and v0.7 content.
- One visitor in 4P: 44 of 620 draws and 2% of the triangles in one frame. Geometry count levels off over 24 restarts.
- Sound levels, rendered offline: moves and locks between -11 and -20 dB against music at -15 dB before its dip.
- A 2P race with a live audio context: siren, traffic and every transform sound event fire, and simulation plus view updates take about 2 ms of CPU per frame.
- Service worker installs and the game starts offline as v0.8.0.


v0.7, in Node and headless Chromium with software GL, no page errors. The tracks, schema and generator were the content half's uncommitted v0.7 files, as they stood on 2026-12-23:
- AI-only races, 6 boats, on the 6 shipped and 6 generated tracks: all 144 finish on Arcade and Hurricane, no respawns. Another 72 on v0.6 content, which has none of the new fields, all finish too.
- Time from 100 m before a hidden path to 60 m after it, same boats and AI steering, 6 runs each. A smash is with the activator removed.

| Track | Main line | Smash | Activator |
|---|---|---|---|
| Mango Bay | 8.09 s | 7.96 s | 9.18 s |
| Blue Rift | 8.11 | 7.61 | 7.61 |
| Ion Quay | 8.87 | 8.35 | 8.10 |
| Squall Line | 8.84 | 7.82 | 7.51 |
| Copper Cut | 9.77 | 9.63 | 9.09 |
| Tokyo Daybreak | 9.11 | 9.06 | 8.69 |

- The AI takes hidden paths clumsily and hits their walls more than the main line's, so these gains are probably low for a good driver. Mango Bay's activator costs it more than the smash.
- In the browser: activator opens the gate, smash, an eye taken and saved, results, track select and title counts, 1P, 4P, touch at 844x390, a random track, v0.6 content, and the editor with a v0.7 track. Switching tracks and restarting doesn't grow GPU memory. Service worker 0.7.0 installs and reloads offline.
- Start-line and reverse edits of all 6 tracks still validate. Three reversed ones were raced by AI and finish.
- A track with two hazards and a barrier on the course: 6 of 6 finish.

v0.6, in Node and headless Chromium with software GL, no page errors. The rules and tracks were the content half's v0.6 files:
- A stand-in human (the AI's own steering at full skill, boosting whenever it can) against the AI field, 3 laps, 6 tracks, 3 seeds. "Available" is the share of water-level pickups near its line that were there when it arrived with an AI boat less than 170 m ahead.

| Ruleset | Has boost, v0.5 | v0.6 | Available, v0.5 | v0.6 | Finish against the best AI, v0.5 | v0.6 |
|---|---|---|---|---|---|---|
| Arcade | 12% of the time | 86% | 49% | 86% | 2.7 s behind | 2.3 s ahead |
| Hurricane | 10% | 84% | 36% | 87% | 7.1 s behind | 0.6 s ahead |
| Boost Brawl | 52% | 95% | 49% | 82% | 2.3 s behind | 0.8 s behind |
| Endurance | 5% | 71% | 42% | 85% | 2.5 s behind | 1.7 s ahead |

- A sloppier one (80% throttle, boosts half the time) wins 10 of 18 Arcade races and 8 of 18 on Hurricane. One that never leaves the racing line wins all 18 on Arcade, so a strong driver may find Arcade too easy.
- AI-only races on the 6 shipped and 4 generated tracks: all finish. Arcade winning times are 97 to 153 s, 4 to 16% quicker than v0.5.
- Jumps from 12 to 15 run-ups per track: 62 of 87 took the overhead pickup with a crude bot, 7 of 87 touched one without jumping (all in big swell). Every ramp jump at 48 m/s took the one past the lip.
- Real key events for both players, a simulated pad and touch events: jump, no jump on an empty meter, no repeat while held, rolling from BOOST to JUMP to GAS.
- 1P, 4P, touch at 844x390, the editor with a red pickup, restarts without GPU memory growth, service worker 0.6.0 with an offline reload, new sounds rendered offline for level, and the content tests.

Touch controls, in headless Chromium with touch emulation and software GL, no page errors. Input came from simulated touch events, not real fingers:
- Gas, brake to reverse, half and full steering both ways, steering with gas and boost at once, three fingers, look back, respawn, pause with the gas held.
- AUTO, ON and OFF, saved. A simulated pad connecting, driving and disconnecting, in 1P and 2P. Desktop with a mouse: hidden by default.
- By taps alone: title (with the announcer's title call), track, rules, boats, race, pause, results, and in the editor adding, deleting, saving and racing.
- No control overlaps the HUD or is under 44 px at 844x390 with and without a notch, 640x360, 2P both ways and 4P.

v0.5, in headless Chromium with software GL, no page errors:
- The whole game with test tones as base64 MP3s, one pitch per file, identified by analysing the output: menu, race, final lap, results sting, back to menu, all six voice lines, ducking and its release. A loop seam showed no dip in level.
- The same run with no audio files: horn countdown, engines and podium fanfare all sound, music stays silent.
- Fallbacks: a missing file, an HTML page in place of a file, corrupt base64, a plain `.mp3`, a generated track, a voice line and race music still downloading at the countdown.
- Volume by keyboard, mouse and a simulated pad press, saved settings, mute, pause, and quick switching between screens.
- Service worker 0.5.0 under `/stormwake-gp/`: installs, plays music offline, and a new release keeps the downloaded music.
- Title call and remarks, with the real voice files (a stand-in clip for `voice-wrong-way`): title by key and by mouse, on into the next menu, no repeat, missing file. Spoken countdown, remark limits, main lines cutting in, finish by place, and no two lines overlapping by their scheduled start and stop times.
- Cost of sound for four boosting boats: about 2.4% of one core, against 2.0% in v0.4. Effect levels were measured, not judged by ear.
- `tests/content.test.mjs`.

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

- v0.24 needs Taylor: how the new engines and the scarcer boost feel with a person at the helm, how the four new scores sound (checked by numbers, not by ear), and frame rate on a phone and in 4P on the new courses.
- v0.24: gold on sprints is far too easy, on the old ones as well. See "Records" in `docs/V024-LANDMARKS.md`.
- v0.24 was not tried with the service worker on.
- v0.23 needs Taylor: how the seven scores sound, how often wrecks happen with a person at the helm (`CRASH.speed`), and frame rate on a phone and in 4P, with about 31 more draw calls per view.
- v0.23: sprint records set before it can now be beaten through the new paths (Ember Falls' path moved, the other five are new). They were kept, not reset.
- v0.23 was not tried with the service worker on.
- v0.22 needs Taylor, on real devices: loading and memory on a phone (15.5 MB of model text to fetch and ten boats' textures, against 1.9 MB in v0.21), frame rate in 4P, and whether players find their boat now that no stock boat has a PLAYER board. If loading is too slow, fetching only the boats in the race is the next step.
- v0.22 was not tried with the service worker on.
- v0.21 needs Taylor, on real devices: frame rate on a real GPU, loading time and smoothness on a phone (1.9 MB more to fetch), and whether you still find your boat in split-screen without the PLAYER board. 3P and 4P were not tried with the model. If the board is missed, a name plate over the model is a small job.
- Also for Taylor's eye: whether one detailed boat makes the other nine look plain. The model's paint is smudged on the engine cowls, transom and rear spine, which the chase camera looks at.
- v0.21 was not tried as an installed offline app, nor with the service worker on: the headless runs block it.

- v0.19 needs a person and a real GPU: whether 80 to 150 seconds of one course stays fun, and frame rate, 4P on the long sprints first. Not tried: a gamepad on the tabs, a real phone, the installed offline app.
- Medals on the four new sprints look too easy. The scripted driver, without a rival or a mistake to its name but no expert, beats gold by a third; on circuits it beats gold by 6 to 16%. The same margin would put gold near 88, 111, 135 and 170 s. The numbers are the content half's (`TIME_TARGETS` in `rules.js`).
- The four new sprints have ambience and music slots but no recordings. They play the default race track.
- v0.18 needs a person and a real GPU: frame rate, 4P on Polar Relay first (a fifth more triangles than v0.17), and on a real phone, where the new water, land and paint shaders cost more per pixel than the table under Checked shows.
- On a phone's title screen RIVALS BEATEN touches the BOOST hint (seen at 844 x 390). v0.17 has the same overlap, so it is not new. It comes from `.rivals-total` in `style.css`, under `max-height: 480px`, and is not fixed.
- `BOAT_VISUALS` and `TRACK_SCENERY` have no section in `docs/CONTENT.md` and no validator in `schema.js`. The engine clamps or ignores bad boat values itself. Both are the content half's to add.

- v0.17 has not been heard by anyone, and no clip has been generated. It was tried with noise in the slots: they load, take over, loop, stop and sit at the level of their stand-ins by measurement. Whether real recordings sound right pitched, layered and in 4P needs ears, batch 1 first.

- v0.16 needs a person and a real GPU: whether sprints are fun and fairly timed, frame rate (above all 4P), how strict checkpoints feel, and the new missed-checkpoint sound, which nobody has heard. Not tried: a gamepad, a real phone, touch layout on a sprint, the installed offline app.
- Ember Falls and Polar Relay have no medal times, and no sprint has rivals. Both are content decisions.
- v0.15 needs a person and a real GPU: whether the rivals are fun and fairly hard (the numbers above come from a scripted driver and four races each), the two new sounds, which nobody has heard, and frame rate in 4P. Not tried: a physical gamepad, a real phone, the installed offline app, and upright phones.
- The stand-in roster's names, lines and boat stats are the engine half's guesses, for the content half to replace.

- v0.13 needs a person and a real GPU: whether gusts feel fair or too weak, how readable a storm is at boost speed and in 4P, frame rate with rain on HIGH, and the rain, wind, thunder and warning sounds, which nobody has heard.
- On tracks with small waves the weather is mostly wind, rain and light: 1.28 times Ion Quay's 0.35 m is still a flat sea. The multipliers are the content half's, and its validator stops at 1.5.
- There is no switch to turn weather off, and no stormy time trial. Trials have one kind of weather, calm, because records are kept per course.
- There is no announcer line for weather.

- v0.12 needs a person and a real GPU: how readable the ghost is at speed on bright water, whether it distracts, and new medal times (`TIME_TARGETS`, the content half's), which are far too generous now.
- There is no switch to hide the ghost, no quick-restart key (it is in the pause menu), and no button to clear records.
- Not tried in a trial: a gamepad, and a real phone.

- v0.11 needs a person, a real GPU, a real gamepad and a real phone: how the paints look at speed and in 3P and 4P split-screen, whether switching paint stutters, thumb reach in the shop, Y on a physical pad, and the unlock sound (the storm eye one). Whether 3 to 10 eyes feels like a fair price is also open.
- The shop has only been seen in the fallback font, because the web font was not reachable. Barlow Condensed is narrower, so there should be more room, not less.
- There is no refund or reset button, and paint can't be changed from the pause menu.

- v0.10 needs a person: whether raised rings are fair, whether the pops in the middle of the screen are too much, the two new sounds, which nobody has heard, and the waterfall rings above.
- Creeping through every ring at 62% speed beats the AI almost every time, because the scoring has no reward for speed beyond the tie-break. That is the content half's call.
- `tools/balance-sim.mjs` never sets the waves, so it races on flat water with the ramps at their real height. Its numbers compare with each other, not with the browser. `ring-sim.mjs` does set them.
- 3P and 4P Ring Master were not run.

- v0.9 needs a person: whether Normal is a fair fight and Hard is hard but not hopeless, whether Easy is too easy, whether boost feels earned with fewer pickups, and whether red ones are still worth the detour. The stand-in is an AI and boosts only on straights.
- Difficulty can't be changed from the pause menu, only on the track screen.

- v0.8 needs a person and a real GPU: 4P HIGH frame rate with traffic, whether warnings come early enough at boost speed, how the swell feels to ride, how readable each transformation is from the chase camera, and all the new sounds, which nobody has heard.
- There is no announcer line for traffic, only the horn, siren and roar. The editor has no tool for `chaos`; it keeps the field if a track's JSON has it.
- v0.7 needs a person and a real GPU: frame rate at the top of a fall, 4P HIGH first (559 draws and 3.6 million triangles in one test frame), how a plunge feels and whether its camera is comfortable, how easy hidden paths and storm eyes are to spot, whether hidden paths are worth their risk to a human, and the new sounds, which nobody has heard.
- No activator raises a ramp; activators only open barriers. No shipped track has a hazard.
- Storm eyes and paint are kept per browser, not per player.
- v0.6 needs a person and a real GPU: how hard the AI should be now, how strong the slipstream feels, jump timing, LB and E as jump buttons, the size and brightness of the canisters at speed, 4P frame rate with twice the pickups, and whether the draft wind and jump sounds sit right in the mix.
- v0.5 has not been heard by anyone. The character of the new effects, the balance of music, engines and announcer, and how tiring the engine gets over a long race need real speakers. Levels are in `LEVEL` (`sfx.js`) and `MUSIC`, `SFX`, `VOICE` (`audio.js`).
- Sound on iPhone and Safari, and starting sound with only a gamepad, are untested.
- v0.4 has not been run on a real GPU. Look first at a high jump on the track where the glitch was seen, 4P frame rate on HIGH with every boat in rocket form, paint and bloom brightness, and how readable the rocket form is in split-screen.
- Not tested here with physical gamepads or a person driving. Frame rate, handling feel, AI difficulty and audio mix all need a playtest. Resolution drops automatically if a race runs slow.
- Some keyboards block certain key combinations when two people share them. A pad for P2 avoids it.
- Bloom strength, the tier settings and the AUTO thresholds were tuned on software rendering. They need a look on real hardware, 4P HIGH first.
- Touch controls have not been on a real phone. Check thumb reach and steering feel, notch and home-bar clearance, frame rate, iPhone sound on the first tap, iOS edge swipes, and Android fullscreen with GO LANDSCAPE.
- The editor works by tap, with buttons for zoom (no pinch) and little room on a phone. A gamepad can only back out of it.
- `vendor/addons/postprocessing/OutputPass.js` can't be imported because its `OutputShader.js` was never vendored. Nothing uses it.
- Pickup spacing and amounts, and how strong the transformation looks, need a playtest on a real GPU.
- The editor draws `boost` props but has no tool to place them.
- No online play or shared records.
- Tuning lives in the `Boat` constructor (speed, grip, turn), the ramp launch line in `Boat.step`, and `Race.step` (rubber band).
