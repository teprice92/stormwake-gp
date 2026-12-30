# v0.23.0: shores, secret paths, wrecks, music, patrol boats

Taylor's requests of 29 December 2026. This file is the audit of v0.22.0, the plan, and what came of it.

## Audit of v0.22.0

### Surroundings
Measured on the centreline every 10 m. "Bare" is the share of the course where `terrain.js` built no bank at all.

| Course | Length | Bare shore | Cones |
|---|---:|---:|---:|
| Mango Bay | 1,606 m | 30% | 188 |
| Blue Rift | 2,032 m | 21% | 238 |
| Ion Quay | 2,015 m | 25% | 236 |
| Squall Line | 2,572 m | 22% | 302 |
| Copper Cut | 2,245 m | 20% | 264 |
| Tokyo Daybreak | 2,258 m | 25% | 264 |
| Ember Falls | 2,861 m | 66% | 404 |
| Polar Relay | 3,268 m | 100% | 452 |
| Pearl Lagoon | 5,163 m | 100% | 674 |
| Neon Strait | 6,419 m | 100% | 822 |
| Ember Traverse | 7,786 m | 41% | 984 |
| Polar Passage | 10,000 m | 100% | 1,244 |

Cause: `buildBanks` only raised land where the water is above or below sea level, or beside a hidden path. Everywhere else the only things
near the course were a cone every 17 m on both sides, and islands dropped at random further out. Random courses had the same problem.

### Secret paths
The six circuits and Ember Falls had one. Polar Relay, Pearl Lagoon, Neon Strait, Ember Traverse and Polar Passage had none. The existing
mouths looked the same everywhere: boards between two lamp posts. Nothing in the tests drove a boat through one.

### Music
Recordings exist for the six circuits (with a final-lap version each), the menu and the results. All six sprints, random courses and
editor courses fell through to the **menu music**.

### Crashes
A hard hit bounced, whatever the speed. `Race._respawn` existed, but only for the reset button and for boats that were lost on a sprint.

### Support boats
The police boat was a racing hull with a white livery, scaled up, with four light boxes. The ferry had its own model.

## Plan
1. `shores.js`: a themed shoreline along sea-level stretches with coves left open, and a kit of set pieces per course standing on it.
   Cones go; navigation buoys stay only where they say something: bends, path mouths, open water.
2. A path for each of the five sprints without one, a themed portal at every mouth and exit, and a test that drives every path.
3. `crash.js` (rules, no Three.js) and `crashView.js` (fireball, smoke, wreckage). On and off in the menus.
4. `score.js`: a composed loop per sprint, and one for random courses, rendered in code. Nothing generated, nothing downloaded.
5. A patrol boat of its own, and a better ferry.
6. Water shaders are not touched.

# What came of it

## Per course

| Course | Surroundings | Secret path: where, gateway | Saves\* | Music |
|---|---|---|---:|---|
| Mango Bay | Sandy banks with beach huts, parasols, rowing boats, boulders | reef: natural arch with a waterfall you can see through | 1.4 s | recording |
| Blue Rift | Ice shelves with seracs, hummocks, weather masts | ice: ice tunnel with icicles and blue lamps | 1.2 s | recording |
| Ion Quay | Concrete quays, containers, gantry cranes, sheds, neon lamps | slip: neon dock frames | 0.8 s | recording |
| Squall Line | Dark reefs with sea stacks, tetrapods, snags and a stranded ship | eye: through the ribs of a wreck | 2.0 s | recording |
| Copper Cut | Red mesas with hoodoos, cacti, mine headframes; far fewer palms | flume: timber mine trestle | 2.1 s | recording |
| Tokyo Daybreak | Harbour walls with cherry trees, townhouses, paper lanterns | rail: a row of torii | 1.5 s | recording |
| Ember Falls | Lava banks with rock shards, snags, ferns | cinder: basalt gate with lava seams. **Moved to the other side** | 1.0 s | score, 136 BPM, A dorian |
| Polar Relay | Ice shelves, masts, supply crates | vault: ice tunnel. **New** | 1.7 s | score, 172 BPM, C# minor |
| Pearl Lagoon | Jungle banks with ferns, giant clams, boulders, rowing boats | grotto: waterfall arch. **New** | 1.3 s | score, 112 BPM, D major |
| Neon Strait | Container quays, cranes, sheds, lamps | drydock: neon dock frames. **New** | 1.1 s | score, 132 BPM, F minor |
| Ember Traverse | Lava banks, shards, snags, ferns | vent: basalt gate. **New** | 1.1 s | score, 124 BPM, G minor |
| Polar Passage | Ice shelves, stranded ships, supply crates, masts | hulk: wreck ribs in the ice. **New** | 0.9 s | score, 140 BPM, E minor |
| Random, editor | By biome: the same coasts and a shorter kit | by biome | | score, 128 BPM, C minor |

\* One AI boat, calm, no boost and no traffic, from 150 m before the mouth to 40 m after the end, against the same boat staying on the course.

Every path has: two floating lamps close together 46 and 22 m before the mouth, a gap in the coast, boards across the mouth (a green activator on the course opens them, or smash through), the gateway, fast water inside, a storm eye, and a smaller gateway where it comes out.

**What was broken.** Ember Falls' path ran round the *outside* of its bend and gained nothing (0.07 s). It is now on the inside, and the rock that stood there changed sides. The first draft of the Polar Relay path could not be driven at all; the new test found it. One rock on Polar Relay moved from t .21 to .155 to clear the new mouth.

## Cones and bare shore, before and after

| Course | Cones, v0.22 | Buoys, v0.23 | Bare, v0.22 | Bare, v0.23 |
|---|---:|---:|---:|---:|
| Mango Bay | 188 | 38 | 30% | 4% |
| Blue Rift | 238 | 58 | 21% | 2% |
| Ion Quay | 236 | 48 | 25% | 2% |
| Squall Line | 302 | 45 | 22% | 2% |
| Copper Cut | 264 | 59 | 20% | 2% |
| Tokyo Daybreak | 264 | 55 | 25% | 0% |
| Ember Falls | 404 | 61 | 66% | 8% |
| Polar Relay | 452 | 78 | 100% | 13% |
| Pearl Lagoon | 674 | 101 | 100% | 11% |
| Neon Strait | 822 | 112 | 100% | 7% |
| Ember Traverse | 984 | 128 | 41% | 5% |
| Polar Passage | 1244 | 195 | 100% | 13% |

What is still bare is on purpose: coves, and room for landmarks that stand in the water. The striped cones still on the water are the race's own buoy gates, which are obstacles.

## Cost

Same 24 views, MEDIUM, 640 x 360: triangles between 11% fewer and 23% more, on average the same (the largest rise is Ember Falls at t .75, 791k to 973k). Draw calls 31 more on average, 50 at most. All set pieces are instanced, and on sprints drawn only when near. Building a course takes about as long as before. A score takes 0.6 to 2.3 s of computing, in slices between frames, while the course loads. **Not measured on a phone or a real GPU.**

## Wrecks

Everything is in `CRASH` in `src/engine/crash.js`.

| | Value | Meaning |
|---|---|---|
| `speed` | 27 m/s (60 mph) | Speed *straight into* rock, wall or the side of a ramp |
| `boats` | 31 m/s | The same between two boats. Whoever drove into the other pays; head-on, both |
| `angle` | 27° | Shallower than this is a scrape, at any speed |
| `ai` | x1.22 | AI boats take this much more |
| `gone` | 1.9 s | Until the boat is back |
| `shield` | 2.6 s | No wrecks and no boat contact after that. The boat flickers |
| `pace`, `back` | 24 m/s, 14 m | Speed it comes back with, and how far behind the last clear spot at least |

- It comes back at the last clear spot, noted every 0.4 s only while on course, on the water, moving, not lost and not near a waterfall, in the lane with the most room ahead. Boost is kept.
- Race of six AI boats on every course (one seed, NORMAL): 6 wrecks in 12 races, every boat finished.
- The clock keeps running: a wreck costs about 2 s plus the way back up to speed. Same rules for players and AI, apart from the AI margin.
- **Time trials have no wrecks**, so times and ghosts from before stay comparable in that respect. The changed paths are another matter: on the six sprints a trial can now be faster than an old record through the new or moved path. The six circuits' geometry did not change.
- Patrol boats, ferries and creatures knock boats aside as before. They do not wreck them, and are not wrecked.
- Off: `CRASHES: OFF` on the title or pause screen (kept in `stormwake.crashes`), or `?crashes=off` for one visit.

## Patrol boat: getting a generated one

Nothing was generated. Quotes read on 29 December 2026: four pictures (`auto`, 4:3, 2k) 3 credits, one model (`meshy_multi_image_to_3d`, texture and PBR, 18,000 triangles) 30 credits. **33 credits** for one take, 63 with one retry of the model. Balance that day: 692.1. The ferry would cost the same again.

The patrol boat is not a fleet slot, so its model needs a small hook in `chaosView.js` (`boat-patrol` in the index) and its flashing lamps stay drawn in code. Attach renders of the new cutter from the front, side, back and top, as in batch 2.

1. *Front, with the front render:* Concept render of the powerboat in the reference image, redesigned as a premium arcade racing game support vehicle. Keep the same camera angle, deep-V patrol hull with black rubber collar, raked wheelhouse with dark glass all round, radar arch with white dome, bow rail and two navy outboard engines. White hull #f3f6fa with navy #123fb8 bands. Add crisp panel gaps, hatches, cleats, non-slip deck and machined fittings. The light bar on the roof is plain dark grey. No driver. No text, no numbers, no logos anywhere. Whole boat in frame, not cropped. Flat even studio light, no shadows, no reflections of a room, plain light grey background, no water.
2. *Side, with the side render and picture 1:* The exact same boat as in the second image, same design, colours and details, seen exactly from the side as in the first image, bow to the right, camera level with the hull. No perspective distortion. No text, no numbers, no logos. Whole boat in frame. Flat even studio light, no shadows, plain light grey background, no water.
3. *Back:* as 2, "seen exactly from behind as in the first image, camera level with the hull".
4. *Top:* as 2, "seen exactly from above as in the first image, bow to the right".
5. *Model:* symmetry on, remesh to triangles. Texture prompt: White and navy harbour patrol boat, glossy gelcoat, dark tinted glass, matte black rubber collar, grey non-slip deck, brushed steel rails. No text, no numbers, no logos.

## Music: getting recordings

No gap is left that needs filling: every course has a piece of its own. If recordings are wanted for the sprints, the 14 prompts are at the end of `docs/SOUNDTRACK.md`. Suno is not on the Higgsfield account, so it has no quote here. The music model that is (ElevenLabs Music v2.5) asks 17.44 credits for 120 s: about 244 for all 14, or 105 for the six sprints without final versions.

## Pictures

`v023-contact-sheet.jpg` (overview), `v023-tracks-before-after.jpg` (pairs, v0.22 left), `v023-secret-paths.jpg` (all twelve gateways), `v023-secret-path-entrance.jpg`, `v023-crash-sequence.jpg`, `v023-support-boats.jpg`, `v023-patrol-boat.jpg`, `v023-tracks/` (every course). All in `docs/`.
