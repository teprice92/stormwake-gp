# v0.26: Iceland, Hawaii, Sydney and the fjords of Norway

Four more sprints that end at a real place, after the pattern of `docs/V024-LANDMARKS.md` and `docs/V025-LANDMARKS2.md`. Taylor approved the batch on
1 January 2027. Built on branch `v026-landmarks3` from v0.25.0 (`579535f`). Version 0.26.0. Not merged, not pushed, not shipped.
No credits spent. All scenery and music is code.

## The courses

| Course | Id | Length | Gates | Gold / silver / bronze | Winner, Normal / Hard AI | Pickups | Hidden path (AI saves) | Music |
|---|---|---:|---:|---|---|---:|---|---|
| Black Sand Run, Iceland | `black-sand` | 7,223 m | 16 | 103 / 113 / 139 s | 113.7 / 109.2 s | 84 | Whale ribs (1.2 s) | 160 bpm, E flat minor, wordless choir over toms |
| Kilauea Coast, Hawaii | `kilauea-coast` | 6,646 m | 16 | 96 / 106 / 130 s | 103.4 / 98.7 s | 78 | Lava tube (1.4 s) | 116 bpm swing, G major, steel guitar and ukulele |
| Sydney Harbour | `sydney-harbour` | 6,432 m | 15 | 95 / 105 / 128 s | 99.9 / 96.3 s | 79 | Finger wharf (1.7 s) | 156 bpm, C sharp dorian, surf guitar over a drone pipe |
| Geiranger Run, Norway | `geiranger-run` | 7,484 m | 16 | 106 / 117 / 143 s | 116.5 / 112.3 s | 87 | Troll gate (1.5 s) | 130 bpm, C lydian, droning fiddle and stamping |

Winner: mean of three seeds with six AI boats.

- **Black Sand Run.** Twilight with the aurora. Black beaches, basalt columns and sea stacks, cliffs with long falls and turf houses, the ice lagoon.
  Finale: through an arch of stepped columns, 58 m down past geysers that go off every nine seconds, and the finish in front of a broad waterfall with the
  arrowhead mountain behind it.
- **Kilauea Coast.** Sunset. Hotels and Diamond Head at Waikiki, the folded green cliffs of Na Pali, new black land where lava runs into the sea.
  Finale: through a lava arch, 50 m down, lava falls on both sides and across the end, and the volcano with fire on its rim.
- **Sydney Harbour.** Sandstone heads with a lighthouse, a surf beach with its pavilion, terraces and towers. Finale: through the laughing face of the
  funfair, 36 m down, and the finish in front of the Harbour Bridge. The run-out goes under it to the Opera House, with fireworks.
- **Geiranger Run.** Painted wharves, green walls up to 285 m, red cabins on stilts under sharp peaks. Finale: between two stave
  churches, 66 m down, the Seven Sisters falls on the left and the Suitor on the right, Pulpit Rock, a cruise ship, and a glacier between three peaks.

Each has its own coast, kit and gateway (`THEMES` in `shores.js`), eleven storm eyes (one in the hidden path), two pieces of traffic, sound copy and
scenery colours, and shows up under SPRINTS by itself (18 there now). Weather builds to a squall in Iceland and Norway, which also have a whirlpool each, and to chop in
Hawaii and Sydney. Waikiki has a wave machine as its surf.

Boost comes from pickups only, rocket form shows whenever the meter is above zero, and the water was not touched.

## Medals

Measured with `tools/medal-sim.mjs` by the rule of `docs/V025-MEDALS-PERF.md`: gold is the median of each boat's best run, averaged over two seed
sets (`--seed 1` and `--seed 1001`, 120 tries a course each), silver gold +10%, bronze gold +35%.

| Course | Casual | Regular | Skilled | Best, set 1 / set 2 | Gold |
|---|---:|---:|---:|---:|---:|
| Black Sand Run | 130.0 | 119.3 | 109.8 | 102.5 / 103.3 | 103 |
| Kilauea Coast | 116.2 | 107.8 | 104.0 | 97.3 / 95.7 | 96 |
| Sydney Harbour | 115.5 | 104.6 | 99.2 | 94.4 / 95.2 | 95 |
| Geiranger Run | 132.7 | 121.5 | 115.0 | 105.9 / 105.7 | 106 |

Medians over the ten boats, in seconds. The two sets agree within 1.6 s (Hawaii) and 0.8 s (the others). `tests/medals.test.mjs` replays a casual and a gold run on each.

## How it is made

- `src/engine/places3.js` (new, in the `sw.js` list): eleven landscapes (`PLACES3`: blacksand, skogar, waikiki, napali, lavafield, heads, bondi, harbourside,
  bryggen, geiranger, rorbuer) and four landmarks (`FINALES3`: kirkjufell, kilauea, sydney, sevensisters), mixed into `Stages`. `_portal3` draws the
  mid-course gateways, `_erupt` the geysers and lava fountains. Only pictures: nothing there can be driven into.
- Falls of water and lava are laid on the rock itself (`_wallOf`, `_thread`) instead of hanging in front of it.
- `places2.js`: `_sheet` takes an optional picture (`map`) and brightness, for lava. Its old callers are unchanged.
- `score.js`: four scores, the mode `lydian`, and the voices choir, steel, uke, didge and fiddle.
- `shores.js`: eleven new pieces (cairn, horse, floe, surfboards, tiki, outrigger, gum, yacht, birch, faering, boathouse) and four gateways (whalebone,
  lavatube, wharf, troll).
- `world.js`: a theme may thin the palms on far islands (`grove`). Only Hawaii does. Without it the start there drew 1.55 million triangles.

## Checked

- Full test suite: 307 pass, 0 fail (270 before; 25 new ones in `tests/landmarks3.test.mjs`, 12 from tests that run for every course or sprint).
- Six AI boats on each course, Normal and Hard, three seeds: all home in the 24 races, no respawn and no missed gate. On Hard there were four crashes (one in Iceland,
  one in Hawaii, two in Sydney), two of them beside a rock at the edge, two near a pair of buoys or a rock a little way on; each boat carried on. v0.25 had none.
- Every hidden path is driven from mouth to exit without a crash and is quicker than the river.
- Headless Chromium with software GL, frames stepped by hand: each course from start to past the finish, and the SPRINTS menu. No page errors apart
  from the web font this machine can't fetch. On MEDIUM 0.33 to 1.08 million triangles in 124 to 356 draw calls (1P), against up to 1.16 million and 325 in v0.25.
- Pictures: `docs/v026-contact-sheet.jpg` (start, mid, hidden path, brink, finale, finish), `docs/v026-tracks/`, `docs/v026-menu-sprints.jpg`.

## Not checked

- How the courses feel with a person at the helm, and how the four scores sound: checked by numbers, not by ear.
- Frame rate on a real graphics chip or a phone, and in split screen.
- Playing offline with the service worker on.
