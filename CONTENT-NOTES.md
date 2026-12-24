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
