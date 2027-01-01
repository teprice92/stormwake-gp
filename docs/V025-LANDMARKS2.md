# v0.25, part 1 of 3: Paris, Venice, Niagara and the Grand Canyon

Four more sprints that end at a real place, after the pattern of `docs/V024-LANDMARKS.md`. Taylor approved the batch on 31 December 2026. Built on
branch `v025-landmarks2` from v0.24.0 (`2ad1ac0`), integrated into `v025-integration` at 0.25.0. Not shipped.
No credits spent. All scenery and music is code.

## The courses

| Course | Id | Length | Gates | Gold / silver / bronze | Winner, Normal / Hard AI | Pickups | Hidden path (AI saves) | Music |
|---|---|---:|---:|---|---|---:|---|---|
| Seine Royale, Paris | `seine-royale` | 6,045 m | 14 | 85 / 94 / 115 s | 95.7 / 89.0 s | 73 | Catacombs (1.1 s) | 120 bpm swing, A flat harmonic minor, musette |
| Canal Grande, Venice | `canal-grande` | 5,662 m | 14 | 84 / 92 / 113 s | 93.5 / 87.0 s | 68 | Bridge of Sighs (1.5 s) | 138 bpm, E flat harmonic minor, harpsichord and strings |
| Niagara Plunge | `niagara-plunge` | 6,923 m | 16 | 96 / 106 / 130 s | 109.0 / 101.7 s | 82 | Cave of the Winds (1.9 s) | 152 bpm, B flat major, brass and banjo |
| Grand Canyon | `grand-canyon` | 7,194 m | 16 | 102 / 112 / 138 s | 114.3 / 107.1 s | 87 | Slot canyon (1.5 s) | 108 bpm, F sharp minor, wooden flute and hand drums |

Winner: mean of three seeds with six AI boats.

- **Seine Royale.** Haussmann blocks under zinc roofs, Notre-Dame, stone bridges, then Montmartre with its windmills and Sacré-Cœur, the Louvre
  pyramid. Finale: 36 m down the Trocadéro cascade between its water cannons, a ramp, and the finish in front of the Eiffel Tower. The
  run-out goes between its feet, under fireworks.
- **Canal Grande.** Palaces, gondolas and striped poles along a canal that bends, the painted houses of the lagoon, a campanile. Finale: under the
  Rialto, 32 m down, and out past the Doge's Palace, St Mark's and the Salute, with San Giorgio ahead. Confetti.
- **Niagara Plunge.** Maples in October, a ship canal with locks, a lift bridge and a freighter, a covered bridge. Finale: over the brink, 57 m down
  into the gorge, the finish, and the Horseshoe Falls across the whole view behind it with a rainbow and the American Falls on the left.
- **Grand Canyon.** Walls in the canyon's own layers, side streams off the first ledge, stone temples, 28 m down Lava Falls half way, black basalt.
  Finale: through a natural arch, 62 m down, and the finish just before the glass Skywalk, with the big temples ahead.

Each has its own coast, kit and gateway (`THEMES` in `shores.js`), eleven storm eyes (one in the hidden path), weather, two pieces of traffic, sound copy
and scenery colours, and shows up under SPRINTS by itself. Weather builds to chop in Paris and Venice and to a squall at Niagara and in the Canyon, which also have a whirlpool each.

Boost comes from pickups only, rocket form shows whenever the meter is above zero, and the water's shader was not touched.

## Medals

Set at integration by the same measured rule as the rest of v0.25 (`docs/V025-MEDALS-PERF.md`): gold is what half the fleet
does at its best in `tools/medal-sim.mjs` (two seed sets agreed within 1 s on each course), silver gold +10%, bronze gold +35%.
That is 33 to 40% tighter than the old length formula these courses were first built with. Solo AI times under trial rules, from the build:

| Course | Skipper | Halide | Pocket Comet |
|---|---:|---:|---:|
| Seine Royale | 87.7 s | 84.1 s | 86.1 s |
| Canal Grande | 84.6 s | 83.4 s | 81.8 s |
| Niagara Plunge | 100.3 s | 97.7 s | 96.1 s |
| Grand Canyon | 106.3 s | 101.1 s | 99.6 s |

## How it is made

- `src/engine/places2.js` (new, in the `sw.js` list): eight landscapes (`PLACES2`: quais, butte, canals, lagoon, maples, locks, gorge, temples) and four
  landmarks (`FINALES2`: trocadero, sanmarco, niagara, skywalk), mixed into `Stages` like `places.js`. `_portal2` draws the mid-course gateways, `_flow`
  moves water, mills, fireworks, confetti and mist. Only pictures: nothing there can be driven into.
- `places.js` exports its small helpers. `_range` takes an optional cross-section (`cross`) and colour by layer (`tint`), `_stand` a warm shade (`warm`).
- `score.js`: four scores, the mode `harmonic`, and the voices musette, harpsi, strings, banjo and flute. Steps go up to `f`.
- `shores.js`: twelve new pieces (plane, streetlamp, bookstall, cafe, barge, moorings, gondola, maple, barrel, juniper, ocotillo, raft) and three gateways
  (catacomb, sighs, slot). Niagara's hidden path uses the gateway with falling water that was there.
- Niagara's route lies along the z axis because its water height map would otherwise need cells of more than 2 m.

## Checked

- Full test suite: 248 pass, 0 fail (216 before; 24 new ones in `tests/landmarks2.test.mjs`, 8 from tests that run for every sprint).
- Six AI boats on each course, Normal and Hard, three seeds: all home, no crash, respawn or missed gate in the 24 races.
- Every hidden path is driven from mouth to exit without a crash and is quicker than the river.
- Headless Chromium with software GL, frames stepped by hand: each course from start to past the finish, and the SPRINTS menu. No page errors apart
  from the web font this machine can't fetch. On MEDIUM 0.56 to 1.16 million triangles in
  122 to 325 draw calls (1P), against up to 1.11 million and 307 in v0.24.
- Pictures: `docs/v025-landmarks-contact-sheet.jpg`, `docs/v025-tracks/`, `docs/v025-menu-sprints.jpg`.

## Not checked

- How the courses feel with a person at the helm, and how the four scores sound: checked by numbers, not by ear.
- Frame rate on a real graphics chip or a phone, and in split screen.
- Playing offline with the service worker on.

## For the integration

`tests/index.js`, `sw.js`, `rules.js` (`TIME_TARGETS`) and the top of `SPRINT_WEATHER_PROFILES`, `HAZARD_PROFILES`, `TRACK_SOUND` and `TRACK_SCENERY` in `tracks.js`
are where a conflict with the other two parts is likeliest. All entries here are additions. `VERSION` in `sw.js` has to go up so that players get `places2.js`.
