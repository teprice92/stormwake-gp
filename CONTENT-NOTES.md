# Content handoff for v0.2

The catalog now contains six courses, ten boats and five rulesets. All original IDs remain in place. See docs/CONTENT.md for design briefs and seeded replay guidance.

Track generation draws from all six shipped themes. generateRuleset(seed) returns a standalone rules object. The engine uses a 100-point boost scale and boats use stats.boost.

Run `node --test tests/` via tests/index.js to check counts, uniqueness, JSON round trips, validation paths, theme selection and 50 seeds per generator. Playtesting remains open, especially Squall Line landings and boost availability over eight laps.
