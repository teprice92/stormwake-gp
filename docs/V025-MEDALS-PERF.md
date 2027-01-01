# v0.25 part 3: medals and performance

Branch `v025-medals`, on top of v0.24.0, integrated into `v025-integration` at 0.25.0. Not shipped.

## Medals

### Why

Medal times came from a formula: course length at 43, 35 and 28 m/s. That was far too slow for the sprints, where falls, boost and long straights carry a boat much faster. Driven by a script with easy-going habits, all ten boats beat the old gold on all eight sprints that have medals.

### Old and new

Times in seconds. The last five columns are measured: for each kind of driver, the middle boat of ten (mean of two sets of runs), and the quickest single run of any boat.

| Course | Old gold / silver / bronze | New | Gold, change | Casual | Regular | Clean | At its best | Quickest run |
|---|---|---|---:|---:|---:|---:|---:|---:|
| Mango Bay | 38 / 46 / 58 | **33** / 36 / 45 | -13% | 37.5 | 34.4 | 34.6 | 33.6 | 31.5 |
| Blue Rift | 47 / 58 / 73 | **44** / 48 / 59 | -6% | 50.5 | 48.3 | 48.3 | 43.8 | 42.3 |
| Ion Quay | 47 / 57 / 72 | **41** / 45 / 55 | -13% | 46.5 | 44.2 | 44.4 | 40.6 | 38.2 |
| Squall Line | 59 / 73 / 92 | **49** / 54 / 66 | -17% | 55.8 | 54.4 | 52.7 | 49.1 | 45.7 |
| Copper Cut | 52 / 64 / 80 | **43** / 47 / 58 | -17% | 47.8 | 46.5 | 44.4 | 42.8 | 40.7 |
| Tokyo Daybreak | 52 / 64 / 81 | **45** / 50 / 61 | -13% | 50.9 | 49.4 | 47.9 | 45.3 | 43.6 |
| Ember Falls | none | none |  | 54.8 | 49.4 | 50.4 | 46.3 | 43.0 |
| Polar Relay | none | none |  | 64.0 | 58.4 | 56.0 | 52.5 | 50.3 |
| Pearl Lagoon | 120 / 148 / 185 | **80** / 88 / 108 | -33% | 96.5 | 88.7 | 84.9 | 79.7 | 74.4 |
| Neon Strait | 150 / 184 / 230 | **95** / 105 / 128 | -37% | 116.3 | 107.3 | 101.3 | 95.3 | 90.2 |
| Ember Traverse | 182 / 223 / 279 | **114** / 125 / 154 | -37% | 139.4 | 130.0 | 123.7 | 115.4 | 107.3 |
| Polar Passage | 233 / 286 / 358 | **143** / 157 / 193 | -39% | 177.9 | 161.9 | 151.1 | 143.2 | 136.4 |
| Hoover Run | 146 / 179 / 224 | **92** / 101 / 124 | -37% | 114.8 | 109.6 | 99.1 | 92.2 | 84.8 |
| Glacier Bay | 160 / 197 / 246 | **95** / 105 / 128 | -41% | 120.2 | 112.2 | 105.5 | 95.4 | 88.6 |
| Fuji Bay | 133 / 163 / 204 | **86** / 95 / 116 | -35% | 104.3 | 96.3 | 89.5 | 85.6 | 82.0 |
| Dragon Wall | 171 / 210 / 262 | **105** / 116 / 142 | -39% | 131.7 | 120.8 | 111.2 | 105.6 | 98.8 |
| Seine Royale (new) | 141 / 173 / 216 | **85** / 94 / 115 | -40% | 104.3 | 97.9 | 89.4 | 85.3 | 82.8 |
| Canal Grande (new) | 132 / 162 / 202 | **84** / 92 / 113 | -36% | 99.5 | 91.3 | 87.0 | 83.9 | 79.8 |
| Niagara Plunge (new) | 161 / 198 / 247 | **96** / 106 / 130 | -40% | 119.1 | 108.6 | 103.9 | 96.3 | 90.8 |
| Grand Canyon (new) | 167 / 206 / 257 | **102** / 112 / 138 | -39% | 125.3 | 116.4 | 110.2 | 101.9 | 97.8 |

The rule:

- **Gold**: what half of the ten boats can do at their best.
- **Silver**: gold plus 10%.
- **Bronze**: gold plus 35%.

Out of 140 boat and course pairs in the second set of runs (medals won with the new times):

| Driver | Gold | Silver or better | Any medal |
|---|---:|---:|---:|
| Casual: wanders, late, brakes early | 0 | 12 | 140 |
| Regular: middle of the channel, boosts on straights | 1 | 57 | 140 |
| Clean: good line, rocket start, best pickups | 7 | 105 | 140 |
| At its best: the best of 12 tries with varied habits | 61 | 140 | 140 |

So finishing tidily earns bronze, driving well earns silver, and gold takes a good boat and several tries.

### How it was measured

`node tools/medal-sim.mjs` drives the real physics under the time trial rules: one boat, calm water, empty meter, no hazards. All 16 courses, all ten boats, twice with different random numbers. The drivers steer 0.1 s late, as a person would. Golds worked out from the second set alone differ by at most 2 s from those chosen.

- `--courses a,b` picks courses, `--suggest` prints lines to paste into `rules.js`.
- `tests/medals.test.mjs` replays one casual run per course (a medal, not gold) and one run that wins gold, so a physics change that breaks the medals fails the tests.

### Limits

- The drivers are scripts. They don't look for secret paths or plan a whole lap. A very good player may beat these golds, and a new player may be slower than "casual". Nobody has played against the new times yet.
- Mango Bay is the softest gold: one regular run also got under it (32.3 s against 33).
- The slowest boats can't win every gold.

### Medals already earned

A medal is worked out from the saved time whenever it is shown, so **earned medals are judged again by the new times and some will drop**. Best times and ghosts are untouched and nothing needs converting.

### Courses without medals

Ember Falls and Polar Relay have never had any, on purpose (a test says so), and that is unchanged. If they should: Ember Falls 46 / 51 / 62, Polar Relay 52 / 57 / 70.

### The four new courses

Done at integration: the Paris, Venice, Niagara and Grand Canyon courses from `v025-landmarks2` were measured the same way
(two seed sets, medians averaged; the rows marked "new" above, whose driver columns are the mean of the two sets) and their
formula times replaced. The formula assertion in `tests/landmarks2.test.mjs` was dropped, and `tests/medals.test.mjs` has a
gold run for each.

## Performance

### What was heavy

1. **The water grid**: 166k triangles in every view, every one through the wave shader, although more than half lie beside or behind the camera.
2. **Circuit islands and banks**: one mesh each for the whole course, drawn twice (view and sun shadow). On Blue Rift about 130k triangles each time.
3. **Pickups**: every one within range of a player, in view or not. About 125k triangles on Dragon Wall.

### What changed

| | |
|---|---|
| Water | Same points, same triangles, same shader. Sorted into tiles, and tiles outside the camera's view are skipped. 8 draw calls at most instead of 1 |
| Circuit land | Split into 600 m squares, so the existing culling works on it, for shadows too |
| Pickups | Only those in view are sent to the GPU, per player in split screen |
| Bushes and boulders on circuits | Bigger groups (400 m), for fewer draw calls |

Nothing was simplified, shortened in range or removed. Leaving out bushes in the far haze was tried and dropped: it saved 0 to 3%.

### Before and after

One player, medium quality, built-in models, four spots per course, shadows included.

| Course | Triangles before, mean (most) | After, mean (most) | Change | Draw calls before, mean (most) | After |
|---|---:|---:|---:|---:|---:|
| Mango Bay | 746k (828k) | 570k (699k) | -23% | 188 (231) | 200 (241) |
| Blue Rift | 714k (757k) | 531k (641k) | -26% | 170 (224) | 182 (237) |
| Ion Quay | 669k (691k) | 465k (532k) | -30% | 177 (241) | 194 (262) |
| Squall Line | 757k (791k) | 504k (579k) | -33% | 194 (228) | 204 (238) |
| Copper Cut | 788k (803k) | 613k (633k) | -22% | 186 (235) | 202 (253) |
| Tokyo Daybreak | 835k (901k) | 658k (753k) | -21% | 245 (310) | 258 (319) |
| Ember Falls | 1127k (1249k) | 1005k (1138k) | -11% | 216 (248) | 222 (255) |
| Polar Relay | 802k (843k) | 668k (740k) | -17% | 287 (408) | 291 (412) |
| Pearl Lagoon | 1071k (1351k) | 921k (1206k) | -14% | 246 (291) | 253 (298) |
| Neon Strait | 872k (996k) | 708k (881k) | -19% | 338 (443) | 344 (449) |
| Ember Traverse | 1011k (1145k) | 835k (990k) | -17% | 195 (202) | 202 (209) |
| Polar Passage | 939k (994k) | 699k (779k) | -26% | 213 (247) | 219 (251) |
| Hoover Run | 881k (982k) | 728k (858k) | -17% | 250 (282) | 254 (285) |
| Glacier Bay | 818k (888k) | 632k (742k) | -23% | 244 (298) | 251 (305) |
| Fuji Bay | 966k (1127k) | 811k (989k) | -16% | 233 (280) | 238 (286) |
| Dragon Wall | 909k (1015k) | 723k (912k) | -21% | 248 (317) | 254 (322) |

Four players, high quality, two spots each: Dragon Wall 3,525k to 2,655k triangles (-25%), draw calls 1,068 to 1,092. Blue Rift 2,920k to 2,083k (-29%), draw calls 665 to 717.

Fewer triangles, slightly more draw calls. The heaviest course is still Ember Falls. What is left there is mostly scenery that really is in view; going further would mean simpler distant models, which is a visual change.

### The picture

The same frozen moment was drawn with everything and with the culling, and compared: **0 pixels differ** in all 11 views (two spots each on Dragon Wall, Ion Quay, Blue Rift, Fuji Bay and Polar Passage, and a four-player Hoover Run), at 320 x 180 in a software renderer. `tests/view-culling.test.mjs` also checks the culling from 60 random cameras: no part of the water in view is ever skipped.

### Not verified

- **No frame rates.** This machine has no GPU. The counts are exact, but the gain in milliseconds is unknown. It should be largest where vertex work is the limit (phones, split screen) and small where pixel work is.
- **A real GPU and a phone**: not tried. Worth a look: the edges of the screen during fast turns, big jumps and falls (missing water would show as a hole), and split screen.
- The extra draw calls cost a little CPU time. On a phone with a slow CPU that could eat part of the gain.
- The downloaded boat models were not part of the counts; they are the same before and after.
