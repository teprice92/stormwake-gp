# v0.19 sprint expansion

Four new IDs keep the original ghosts separate. Pearl Lagoon (5,163 m, 13 gates) leads from sandbars into a palm delta. Neon Strait (6,419 m, 16) links two ports through a breakwater. Ember Traverse (7,786 m, 19) climbs to two drops. Polar Passage (10,000 m, 24) crosses two outposts and ice fields. Each adds ten Storm Eyes.

Engine handoff — read `track.def.legs` before the legacy ID lookup in Stages. Each leg uses the existing set names and land palette shape. Register ambience and race music slots for `pearl-lagoon`, `neon-strait`, `ember-traverse` and `polar-passage` using TRACK_SOUND. See docs/CONTENT.md for race hazards and target seconds. TIME_TARGETS and medalForTime now cover the four new IDs. Medal pacing is provisional pending human playtesting.

Keep 1–4P races and solo calm, hazard-free trials. Start empty, fill only from track pickups and show rocket form whenever boost > 0. Run `node --test tests/sprint-expansion-content.test.mjs` separately from the legacy index.

# v0.17 ElevenLabs sound content

Import from `src/content/tracks.js`. Use `soundForTrack(track)` for ambience and music directions across all circuits and sprints, with a generic fallback. Read `ANNOUNCER_LINES.countdown` in order (3, 2, 1, go). Choose one line for boost, bigAir, rivalBeaten, finalLap, finalStretch or win. Use finalStretch for sprints. Pair `ANNOUNCER_VOICE` and `RIVAL_VOICES[rival.id]` with the announcer copy and existing rival lines respectively.

`SOUND_MIX` suggests linear gains and playback guidance for ambience, music, engine, sfx, announcer and rival. This catalog supplies direction and copy only. See docs/CONTENT.md for validation and cue timing. Start empty, refill only via pickups and show rocket form whenever boost > 0.

# v0.16 point-to-point sprints

Import `SPRINTS` from `src/content/tracks.js` and check each course with `validateSprint` from `src/content/schema.js`. Keep Ember Falls and Polar Relay separate from `TRACKS`. Both use `type: 'sprint'` and omit `lapsDefault`. Run once from the start arch through the ordered checkpoints to the finish arch. Skip rivals, Ring Master and medal times.

Use `weatherForTrack(course)` and `hazardsForTrack(course, rules.mode)`. Ember Falls peaks at chop with no water hazards. Polar Relay peaks at squall with a wave machine at `t = .46` and a whirlpool at `t = .71`. Keep time trials calm and hazard-free. See docs/CONTENT.md for timings and authoring rules.

Start every boat at zero boost. Only track pickups fill the meter. Driving never earns boost. Show rocket form whenever boost > 0. Run `node --test tests/sprints.test.mjs` for sprint content coverage.

# v0.15 rival boats

Import `RIVALS` from `src/content/rivals.js` and check each entry with `validateRival` from `src/content/schema.js`. The six authored rivals each have a shipped home track and a unique prize boat. Keep rival and boat IDs stable. See docs/CONTENT.md for the roster, trait ranges and balance notes.

In a plain home race with AI and no `mode`, put the rival in the first AI slot. Support 1–4P local racing with split-screen for multiplayer. The first player to finish ahead of the rival unlocks the boat for everyone on this browser at the line. No overall win required. Skip encounters on generated and edited tracks, in Ring Master and in time trials. Keep time trials stock-only.

Start every boat at zero boost. Only track pickups refill it. Driving never earns boost. Show rocket form whenever boost > 0. Run `node --test tests/*.test.mjs` for roster and engine coverage.

# v0.14 whirlpools and wave machines

Import `hazardsForTrack` from `src/content/tracks.js` and call `hazardsForTrack(track, rules.mode)` with raw track data. Returns read-only `{ whirlpools, waveMachines }`. Both arrays are empty for time-trial, unknown/generated IDs, Mango Bay and Copper Cut.

- Whirlpool `{ t, offset, radius, strength, telegraphM, escapeSec }` uses main lap fraction, signed half-width, metres, normalized pull, warning distance before entry and maximum continuous pull seconds. Release until clear. Always show foam.
- Wave machine `{ t, offset, periodSec, amplitude, telegraphSec, escapeSec }` uses the same coordinates and crest height in metres. Each cycle from GO starts with warning, then one pulse, then quiet water for the final escapeSec. Use shared unpaused race seconds.

Blue Rift has a whirlpool, Ion Quay and Tokyo Daybreak have machines, Squall Line has both. Keep steering effective without fuel. Start empty, fill only via track pickups and show rocket form whenever boost > 0.

# v0.13 dynamic weather

Import `weatherAt` from `src/content/tracks.js`. Call `weatherAt(track, elapsedSec, rules.mode)` with the raw track and shared simulation seconds since GO, excluding pauses. Use one sample for all boats, physics and views. Apply `waveAmpMult` to the original theme amplitude once. Wind strength, gustiness, rain intensity and fog density are normalized. Lightning frequency is in Hz. Show `nextPhase` and the rounded-up `remainingSec` while `warning` is true. The sampler already blends all six fields.

Pass the string `time-trial` for trials and ghost playback. Preserve the original wave clock and theme, with no additional effects. Squall Line has the longest storm, followed by Blue Rift. See docs/CONTENT.md for timing and exact fields. Run `node --test tests/*.test.mjs` to include weather.

# v0.12 time trials

Import `TIME_TRIAL`, `TIME_TARGETS` and `medalForTime(trackId, timeSec)` from src/content/rules.js. Add TIME_TRIAL separately at mode selection to preserve the six existing RULESETS. Its id and mode are `time-trial`. Force one local racer, one standing-start lap, no AI, collisions or catch-up. Start empty, refill only from pickups and show rocket form whenever boost > 0. TIME_TARGETS[trackId] gives { gold, silver, bronze } in seconds. Medal returns lowercase or null.

Use `validateGhost(value)` from src/content/schema.js before saving or playing. Record { version: 1, trackId, boatId, timeSec, samples } with [elapsedSec,x,y,z,yaw,pitch,roll,rocket] tuples (metres, radians, rocket 0/1). Start at 0, sample at 10 Hz and end exactly at timeSec. Cap at 6001 samples and 600 seconds. Keep the time even if recording fails.

Proposed localStorage keys per course are `stormwake.tt.v1.best.<trackId>` for { timeSec, medal, boatId } and `stormwake.tt.v1.ghost.<trackId>` for the ghost. See docs/CONTENT.md for playback and save checks.

# Content handoff for v0.11 storm-eye unlocks

Read `boat.skins ?? []` in display order. Each entry has `{ id, name, cost, colors: { hull, accent }, pattern }`. Persist ownership and selection by boat ID and skin ID together. Keep both IDs stable. Use free stock paint for no selection or a stale ID. Apply paint per racer without mutating shared boat data, stats or boost stages. Use the existing livery in the selected colors for unknown or missing patterns. See docs/CONTENT.md for the four designs.

| Boat | First paint (eyes) | Premium paint (eyes) |
| --- | --- | --- |
| Skipper | Dockside Dash (3) | Pink Squall (8) |
| Needle | Lemon Stitch (4) | Hot Hem (9) |
| Halide | Arc Flash (5) | Ember Glass (10) |
| Ballast | Foam Freight (4) | Kiln Run (8) |
| Afterglow | First Light (3) | Midnight Surge (10) |
| Mayfly | Pond Skater (4) | Match Wing (7) |
| Salt Shaker | Brine Line (5) | Pepper Mill (9) |
| Sidewinder | Dune Dice (3) | Violet Venom (8) |
| Pocket Comet | Frost Tail (4) | Cherry Orbit (9) |
| Tug Life | Wharf Wager (5) | Boiler Bloom (7) |

The first tier costs 40 eyes in total and the second costs 85. At 3–5 eyes, a first purchase takes only part of a ten-eye track. At 7–10, a premium paint rewards a thorough sweep or saving across courses. Even the cheapest pair costs 11, so a player who clears one track still has a reason to explore another. The 125-eye catalog exceeds the six tracks’ 60 eyes. Subtract spending from the balance and preserve the collection record.

# Content handoff for v0.10 Ring Master

Select `rules.mode === 'ring-master'` (shipped id `ring-master`). Missing mode and scoring preserve race order. Use the existing lap finish and boost systems. The preset uses 3 laps, 4 AI, collisions, rubberBand 0.45 and Arcade boost tuning with startAmount 0.

- Read `track.rings ?? []` separately from collectables. For an empty layout fall back to race order. Use main lap fraction `t` [0,1], signed `offset` [-1,1] in half-widths (+right), and `height ?? 0` metres above local water. If `shortcut` is present, resolve that route by ID, use its local offset and require that route for credit. Its t is strictly inside the route interval.
- Score each forward crossing once per boat, lap and ring index. Track misses in t order, including bypassed shortcut rings. Reset streak on a miss or new lap. Apply the same rules to AI. Aim AI at the preceding ramp for positive heights and at the activator for hidden targets.
- Add `rules.scoring.pointsPerRing` (100) for a hit. Stack `centerBonus` (50) for passing within half the opening radius of centre, `streakBonus` (25) on each consecutive hit after the first, and `raisedRingBonus` (75) when height > 0. The streak award stays flat. A centred raised hit during a streak earns 250. Opening radius and crossing detection belong to the engine.
- Rank by total points descending. For `tieBreak: 'finish-time'` use lower elapsed finish time first, with unfinished boats behind finishers on equal points. Keep existing race order for remaining ties.

These are integration semantics for the engine author. Playtest jump clearance and shortcut timing, especially the Blue Rift approach and Tokyo Daybreak landing before the rail bypass.

# Content handoff for v0.9

Taylor's playtest: too many pickups, and the meter drains too fast. Drain falls by about a quarter so a full meter lasts 30–33% longer. Clusters sit further apart and come back later. `pickupAmount` and `speedMult` are unchanged. This replaces the v0.6 table below.

| Ruleset | Base points | Drain/s | Gap (m) | Respawn (s) | Boost / travel at 50 m/s (s) |
| --- | ---: | ---: | ---: | ---: | --- |
| Arcade | 50 | 20 | 120 | 2.2 | 2.50 / 2.40 |
| Hurricane | 55 | 32 | 85 | 1.5 | 1.72 / 1.70 |
| Chill Cruise | 35 | 9 | 125 | 2.5 | 3.89 / 2.50 |
| Boost Brawl | 60 | 11.5 | 85 | 1.2 | 5.22 / 1.70 |
| Endurance | 45 | 29 | 140 | 2.6 | 1.55 / 2.80 |

`generateRuleset` now rolls drain from 12–32 (was 15–42). Other rolls for a seed are unchanged. AI difficulty belongs to the engine and applies to every ruleset. Measured results are in ENGINE-NOTES.md.

# Content handoff for v0.7

| Course | Drop in meters | Lap interval | Hidden line | Edge / air / secret |
| --- | ---: | --- | --- | --- |
| Mango Bay | 52 | 48–51.5% | Right reef cut, 20–32% | 7 / 2 / 1 |
| Blue Rift | 63 | 57–60% | Left ice channel, 22–34% | 7 / 2 / 1 |
| Ion Quay | 45 | 33–36% | Left ferry slip, 40.5–50.5% | 7 / 2 / 1 |
| Squall Line | 70 | 38.5–41% | Right through the eye, 49–61% | 7 / 2 / 1 |
| Copper Cut | 59 | 80–83.5% | Right flume, 24–36% | 8 / 1 / 1 |
| Tokyo Daybreak | 50 | 26–29% | Right rail bypass, 54–66% | 7 / 2 / 1 |

Integration should verify the docs/CONTENT.md contract against engine consumption. Elevation keys use t and height. Shortcut offset is a signed apex in half-widths. Both entrance props refer to shortcut by ID. Icon t stays on the main lap clock even when offset is relative to a shortcut. Preserve track IDs and icon indices across saves.

Playtest both entry methods, checkpoint credit, camera clearance at plunge bottoms and the 4 m aerial pickups. Check the split launch on Squall Line in particular. Its aerial target is on the main left ramp while the secret runs right. Copper Cut has one ramp so its tenth challenge is an extra bank pickup.

# Content handoff for v0.6

Every boat starts empty. Legacy startAmount values remain inert. Only pickups refill the meter. Drain, speed and field sizes stay unchanged.

At a reference 50 m/s, a base pickup lasts 100 × pickupAmount / drainPerSec seconds. Compare that with spacing / 50 for the time to the next cluster. These estimates assume one hit per cluster and exclude turns, misses, the grid gap and red bonuses.

| Ruleset | Base points | Gap (m) | Respawn (s) | Boost / travel (s) | Reason |
| --- | ---: | ---: | ---: | ---: | --- |
| Arcade | 50 | 75 | 1.2 | 1.92 / 1.50 | Bank 0.42 s per clean hit to cover occasional misses. |
| Hurricane | 55 | 60 | 0.8 | 1.31 / 1.20 | Cover the 42-point drain and refresh quickly behind six rivals. |
| Chill Cruise | 35 | 115 | 2 | 2.92 / 2.30 | Slow drain allows longer sightseeing stretches with fewer targets. |
| Boost Brawl | 60 | 55 | 0.6 | 4.00 / 1.10 | Rapid refills let drivers recover after collisions in the tightest pack. |
| Endurance | 45 | 90 | 1.5 | 1.18 / 1.80 | Cover two thirds of cruising time. At 70 m/s coverage rises to 92%, rewarding sustained speed. |

All respawns fit within one reference interval. Closely spaced rivals still need engine pickup fairness. Verify actual boost uptime in traffic during playtesting.

Engine handoff: propagate optional boost prop tier ("blue" or "red") through Track.boosts to pickup placement and payout. Legacy props omit it. Mango Bay, Blue Rift and Ion Quay add edge reds. Copper Cut promotes its existing detour before the rock. All four centers sit 4.4–5.72 m inside the boundary. Mango Bay and Squall Line retain their ramp approach pickups.

The catalog now contains six courses, ten boats and five rulesets. All original IDs remain in place. See docs/CONTENT.md for design briefs and seeded replay guidance.

Track generation draws from all six shipped themes. generateRuleset(seed) returns a standalone rules object. The engine uses a 100-point boost scale and boats use stats.boost.

Run `node --test tests/` via tests/index.js to check counts, uniqueness, JSON round trips, validation paths, theme selection and 50 seeds per generator. Playtesting remains open, especially Squall Line landings and boost availability over eight laps.

## v0.8 engine handoff

Read optional `boat.transform = { character, stages: [{ part, duration }] }`. Run stages in order, duration in seconds, reverse on depletion. Keep the legacy fallback for missing profiles. Part vocabulary is in docs/CONTENT.md.

Import `chaosForTrack(track)` from src/content/tracks.js with the raw track. Each entry is `{ type, name, firstSec, intervalSec, speed, behavior }`. Schedule independently from race start, speed relative to normal racing pace. Omission uses defaults, [] disables. Keep live timers and positions separate from content. Rendering, sounds, spawning and collision tuning belong to engine.
