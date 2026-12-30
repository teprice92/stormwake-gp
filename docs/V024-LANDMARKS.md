# v0.24.0: landmark courses, boost that matters, the patrol boat's model

Taylor's requests of 29 December 2026: the patrol boat model, a little less boost on the water but livelier engines, bigger finales in the
Hydro Thunder manner, and courses built around Arizona, Alaska, Japan and China. Built on branch `v024-landmarks`. Not merged, not shipped.

## Boost and acceleration

Boost still comes from pickups only, the meter still starts empty, and rocket form still shows whenever there is boost in it.

### Pickups on the water (Arcade)

| Course | v0.23 | v0.24 | Change | per km |
|---|---:|---:|---:|---:|
| Mango Bay | 31 | 25 | -19% | 15.6 |
| Blue Rift | 33 | 25 | -24% | 12.3 |
| Ion Quay | 36 | 29 | -19% | 14.4 |
| Squall Line | 43 | 32 | -26% | 12.4 |
| Copper Cut | 35 | 27 | -23% | 12.0 |
| Tokyo Daybreak | 38 | 29 | -24% | 12.8 |
| Ember Falls | 46 | 35 | -24% | 12.2 |
| Polar Relay | 55 | 41 | -25% | 12.5 |
| Pearl Lagoon | 83 | 60 | -28% | 11.6 |
| Neon Strait | 99 | 72 | -27% | 11.2 |
| Ember Traverse | 117 | 87 | -26% | 11.2 |
| Polar Passage | 152 | 109 | -28% | 10.9 |
| **All twelve** | **768** | **571** | **-26%** | |

- `pickups.js`: automatic clusters stand 1.4 times as far apart (`THIN`). Each looks through its stretch for the place where boost does most for a
  pass (`keyness`): where a bend opens onto a straight, the run-up to a ramp, the water below a fall, 520 to 230 m before a sprint's finish.
- The worst fifth of them (`POOR`) give one blue pickup. The reds and the high ones go to the good places.
- Pickups placed by hand, the pair in a hidden path and those over ramps are as they were. A full meter is still 5.0 s, a blue 2.5 s.

### Engines

| | v0.23 | v0.24 |
|---|---:|---:|
| Pull at rest, by the boat's accel rating | 12 to 23 m/s2 | 16.5 to 30 m/s2 |
| Skipper to 90% of top speed | 3.97 s | 3.02 s |
| Needle | 3.46 s | 2.65 s |
| Halide | 4.81 s | 3.63 s |
| Pocket Comet | 5.16 s | 3.86 s |
| Skipper 0 to 40 m/s (89 mph) | 2.67 s | 2.04 s |
| The same on boost | 1.21 s | 1.25 s |
| Top speeds, with and without boost | | unchanged |

Boost's own multiplier on pull went from 2.1 to 1.55 (`BOOST_PULL`), so that it is no stronger than before off the line.

### Opponents

On Normal and Hard they now spend boost where it wins places (`SPEND` in `ai.js`): with a boat within 75 m ahead, on a straight of 190 m or
more, in the last 620 m of a sprint, or with the meter 72% full. Easy ones use it as it comes. Going into a hidden path they now pass the foot of an
arch or a rock in the way; at the higher speeds one of them ran into it on Squall Line.

Stand-in player against four opponents on the six circuits, two seeds. Gap: seconds ahead of the best opponent.

| | gap v0.23 | gap v0.24 | wins v0.23 | wins v0.24 |
|---|---:|---:|---:|---:|
| Easy | 8.5 | 6.9 | 12/12 | 11/12 |
| Normal | -1.0 | 0.9 | 6/12 | 8/12 |
| Hard | -7.0 | -3.4 | 2/12 | 3/12 |

On Normal that player has boost in the meter 72% of the time (83% before) and takes 8.0 pickups a minute (10.1).

## The four new courses

| Course | Id | Length | Gates | Gold / silver / bronze | Winner, Normal / Hard AI | Pickups | Hidden path (AI saves) | Music |
|---|---|---:|---:|---|---|---:|---|---|
| Hoover Run, Arizona | `hoover-run` | 6,272 m | 14 | 146 / 179 / 224 s | 101.7 / 92.8 s | 75 | Silver mine (0.6 s) | 118 bpm, E dorian, twang guitar |
| Glacier Bay, Alaska | `glacier-bay` | 6,880 m | 16 | 160 / 197 / 246 s | 107.8 / 96.7 s | 81 | Blue ice cave (1.4 s) | 148 bpm, B major, bells |
| Fuji Bay, Japan | `fuji-bay` | 5,709 m | 14 | 133 / 163 / 204 s | 92.9 / 83.8 s | 69 | Shrine torii (1.6 s) | 126 bpm, F major, koto |
| Dragon Wall, China | `dragon-wall` | 7,337 m | 16 | 171 / 210 / 262 s | 115.2 / 109.4 s | 87 | Moon gate (1.6 s) | 144 bpm, D dorian, reed and war drums |

- **Hoover Run.** Up the Colorado between banded canyon walls, buttes, cacti and Joshua trees to Lake Mead at 66 m. Finale: intake towers, under the
  road on the crest of the dam, 66 m down the spillway past the power houses, a big ramp, and the finish under the arch bridge.
- **Glacier Bay.** Spruce fjord with waterfalls and totem poles under a midnight sun (no northern lights, those belong to Polar Passage). Finale:
  46 m down an ice chute between glacier walls, the biggest ramp, and a wall of ice about 100 m high across the bay that drops slabs into the sea.
- **Fuji Bay.** Glass towers, a red lattice tower and a white suspension bridge, then hills of cherry blossom with pagodas. By daylight and in
  spring, unlike Tokyo Daybreak. Finale: 34 m of rapids, Fuji growing ahead, the finish in front of a giant torii.
- **Dragon Wall.** Limestone towers of the Li River in haze, bamboo and sampans, then the Great Wall along the ridges. Finale: through the gate
  where the Wall crosses the river, 58 m down behind it, with more Wall over the mountains ahead.

Each has its own coast and kit (`THEMES` in `shores.js`), 11 storm eyes, weather, sound copy, scenery colours, and shows up under SPRINTS by itself.
Storm eyes, unlocks and ghosts treat them like every other sprint. Copper Cut, Tokyo Daybreak and Polar Passage are unchanged.

## Stronger finales on old courses

Scenery only. Lengths, falls, gates, ramps and banks are as they were.

| Course | Now ends at |
|---|---|
| Neon Strait | Paris at night: lit quays, a stone bridge, the Eiffel Tower glittering with its beam turning |
| Pearl Lagoon | Rio: Sugarloaf, and the statue on its peak |
| Ember Traverse | A volcano with lava down its sides and a plume |

## Records

The engines, the pickup layout and the opponents changed, so **times set before v0.24 are not quite comparable on any course**. Best times and ghosts
were kept, not reset. One solo driver (AI, trial rules, three boats) against v0.23: from 3 s quicker to 6 s slower, depending on course and boat,
because quicker starts and fewer pickups pull in opposite directions.

**Sprint medals are too easy, and were before.** The targets come from a pace set in v0.19 (43 m/s for gold). An AI boat alone beats gold on these sprints by 36 to
39%, on the circuits by 1 to 20%. The new courses follow the same formula, so that a gold means the same on all sprints.
Tightening all eight is one table (`TIME_TARGETS` in `rules.js`) and a decision for Taylor, because medals already won would be judged again.

## The patrol boat

Slot `boat-patrol`, 933 KB, 18,000 triangles, three 1024 px textures. Four pictures and one Meshy model by the recipe in `docs/V023-WORLD.md`, one take.

- Gate: passed. One mesh, bow where it should be, proportions 2.69 : 1 against 2.59 for the cutter drawn in code, two outboards, no lettering.
- Small flaws, left alone: the life ring came out grey, and the light bar painted on the roof is smeared. The code's lamps cover most of that.
- `police()` in `chaosView.js` lays the model over the code cutter's box and puts the flashing red and blue lamps on it in code. Without the file, before it has
  loaded, or with `?models=code`, the code cutter is drawn as before. That one carries its name on the side, the model does not.

| | Credits |
|---|---:|
| Four pictures, Nano Banana 3, 0.75 each | 3 |
| Model, Multi-Image to 3D | 30 |
| **Spent on this, of 40 allowed** | **33** |

Balance: 692.1 before, 640.1 on 30 December at 00:11 MST. The other 19 credits of that difference were **not** spent here: 4 Nano Banana 3 at 0.5, Tripo H3.1
Multiview 9, Hyper3D Rodin 3 and 3D Rigging 5, between 06:49 and 07:05 UTC on 30 December. Some other work uses the same account.
Files, prompts and job ids: `~/workspace/stormwake-higgsfield/patrol/NOTES.md`.

## How it is made

- `src/engine/places.js` (new): seven landscapes a leg can name as its `set` (mesas, fjord, glacier, harbour, sakura, karst, rampart) and seven landmarks a
  course can name as `finale` (dam, icefall, fuji, greatwall, paris, rio, volcano). They are methods of `Stages`, so they are cut up and hidden like the rest.
- Landmarks take a smaller share of the haze (`clearer`), so they show from far off and grow. Islands keep out of the last stretch (`CLEAR`).
- `theme.biome` (optional: tropical, arctic, neon, storm) says what grows there. Without it the words of the description decide, as before.
- New pieces: joshua, spruce, totem, bamboo, sampan. New gateway: moon. New instruments: twang, koto.

## Next, approved by Taylor for later batches

Not in v0.24: Paris (a course of its own), Venice, Niagara, Grand Canyon, Iceland, Hawaii, Sydney, Norway's fjords, Egypt, Rio (likewise), the Mississippi River, a Louisiana
bayou. Paris, Rio, the canyon walls and the fjords can start from pieces in `places.js`.
