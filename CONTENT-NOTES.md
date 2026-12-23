# Content handoff for v0.3

Taylor wants drivers to choose a line to collect boost. Only pickups refill the starting charge. The schema rejects airPerSec and nearMiss. Starting points, drain and speed stay unchanged.

| Ruleset | Points | Spacing (m) | Respawn (s) | Reason |
| --- | ---: | ---: | ---: | --- |
| Arcade | 30 | 180 | 5 | Give regular bursts while leaving room to miss a cluster. |
| Hurricane | 40 | 145 | 4 | Offset the empty start and high drain. |
| Chill Cruise | 25 | 200 | 5 | A full start and slow drain already allow long bursts. |
| Boost Brawl | 50 | 95 | 2 | Keep pickups available in a crowded race. |
| Endurance | 20 | 280 | 9 | Encourage saving short bursts across eight laps. |

Mango Bay teaches pickup placement on the first ramp approach. Squall Line favors one of the paired ramps. Copper Cut invites a detour toward the edge before a rock. Generated tracks use automatic clusters alone.

The catalog now contains six courses, ten boats and five rulesets. All original IDs remain in place. See docs/CONTENT.md for design briefs and seeded replay guidance.

Track generation draws from all six shipped themes. generateRuleset(seed) returns a standalone rules object. The engine uses a 100-point boost scale and boats use stats.boost.

Run `node --test tests/` via tests/index.js to check counts, uniqueness, JSON round trips, validation paths, theme selection and 50 seeds per generator. Playtesting remains open, especially Squall Line landings and boost availability over eight laps.
