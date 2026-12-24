# STORMWAKE GP Roadmap — from Taylor's Dec 22, 2026 playtest

Playtest verdict (v0.2, real GPU): likes it a lot for a first iteration. Physics good, boat does what he expects, triggers all work.

## Feedback to fix (spread across v0.3 / v0.4 / v0.5)
1. **Boat graphics still a little lacking** — improve boat models/detail.
2. **Boost should transform the boat** — like Hydro Thunder Hurricane: visible transformation while boosting (hull/foil/flame/shape change), not just a speed effect.
3. **Boost as pickups, NOT earned by score/talent** — Taylor explicitly does NOT want the Burnout-style earn-by-driving system. Boost = collectible pickups placed around the track in different places. Remove/replace the air-time / near-miss / clean-driving boost earning.
4. **Soundtrack** — none currently; add music.
5. **Sound effects a little generic** — replace/improve SFX with less generic, more characterful ones.

## Shipped Dec 22, 2026
- v0.2.1: fullscreen toggle (button + F key, in-race/pause) and PWA install/offline, pushed to GitHub main.
- v0.3: boost pickups only (no earn-by-driving), visible boost transformation, base64 PWA icons; tests 13/13; pushed to GitHub main (079cfc2) at Taylor's word.

## Pending
- GitHub Pages enablement (Taylor's switch, Settings -> Pages -> deploy from main).
- v0.3 real-GPU playtest: pickup economy feel, transformation readability in split-screen, 4P frame rate on HIGH.
- Real-GPU editor canvas check (looked dark headless in v0.2).
- v0.5 soundtrack + SFX — Taylor has a Suno subscription for in-game music and an ElevenLabs account (Dec 23, 2026); Suno via browser sign-in, ElevenLabs not yet connected on Lando's machine.

## Icon shipping (Taylor's pick, Dec 22, 2026)
- Ship PWA icons as base64 text + service-worker shim (logo-style trick) so install works on GitHub Pages, since PNGs cannot go through the text-only snapshot push. Done during v0.3 integration Dec 22, 2026: icons ship as assets/*.png.b64.txt, sw.js decodes and serves them as image/png (verified headless: 200, PNG magic bytes).

## v0.4 (Taylor, Dec 22, 2026, after v0.3 shipped 079cfc2)
- BUG: rendering messes up a little when jumping high on a map.
- Boost transformation semantics change: boat is in boost/rocket form whenever boost is AVAILABLE (meter > 0), reverts to non-boost form when meter is empty. Boats start at 0 boost.
- BUG: map/track selection screen goes off screen, selection gets messed up.
- Boat models still look like rough polygons — improve to good-looking boats (this was the planned v0.4).

Shipped Dec 23, 2026 at Taylor's word: v0.4 — smooth hulls/canopies/engines/liveries for all 10 boats, rocket form whenever meter > 0 (start at 0), track-select fits screen (hover no longer changes selection), high-jump fixes (checkpoint light-shaft washout, water popping, blocky shadows, mid-race shader stutter); tests 13/13. Real-GPU checks left: high jump, 4P HIGH frame rate in rocket form, paint/glow readability, physical gamepads. Note: ruleset startAmount is now inert (content docs may want updating).

Shipped Dec 23, 2026 at Taylor's word: v0.5 — Suno soundtrack (menu + 6 tracks + final-lap variants + results sting, trimmed to matched ~58-70s loops, 80kbps, base64 in repo; originals backed up outside repo), ElevenLabs announcer (Unstoppable John voice; title call on first start press, countdown, final lap, finish 1-10, boost/big-air/wrong-way), redone SFX + volume sliders, phone touch controls (analog steer slider, GAS/BRAKE/BOOST pedals, AUTO/ON/OFF, portrait rotate screen). Tests 13/13. Real-device checks left: touch feel/frame rate, iPhone first-tap audio, notch clearance, 4P HIGH frame rate.

## v0.6+ (Taylor playtest Dec 23, 2026 — see docs/HURRICANE-DESIGN-BRIEF.md)
- Boosts regenerate faster; AI hog pickups and run away — player starved of boost.
- Maps more dramatic: big drops, hidden paths, collectables, NPC chaos boats.
- Transformations too plane-like for some boats; per-boat transformation sequences + machine sounds.
- Incremental: v0.6 boost economy/fairness/drafting/boost-jump, v0.7 dramatic maps, v0.8 chaos + per-boat transformations.

- v0.6 shipped Dec 23, 2026: blue/red tiered pickups, fast respawn, AI fairness, drafting, boost jump; rulesets retuned plentiful.

- v0.7 shipped Dec 23, 2026: dramatic maps — elevation/waterfall plunges, hidden paths, breakable barriers, green activators, 10 storm eyes per track persisted, hazards groundwork.

- v0.8 shipped Dec 24, 2026: chaos boats (police pursuit, tour crossings, creature breaches, per-track schedules) + per-boat transformation sequences with mechanical sounds; tests 23/23. Real-GPU frame rate / transform audio feel need Taylor's playtest.

## v0.9 (Taylor feedback Dec 23, 2026 — after v0.6/v0.7 playtest)
- AI difficulty settings: make AI harder (difficulty select).
- Too many boost pickups on the map now — tone density back a little.
- Boost usage/drain too high — eats through the meter too fast; tone drain down.

- v0.9 shipped Dec 24, 2026: AI difficulty select (Easy / Normal / Hard, remembered, default Normal), pickup spacing widened, boost drain down ~25-35% (full meter lasts longer). Tests 29/29. To judge on a real GPU: is Normal a fair fight, is Hard beatable, does boost feel earned.

## v0.10 (Taylor pick Dec 24, 2026)
- Ring Master mode: rings on the course, race through them for points (Hurricane-style), new ruleset + ring placement/AI.

## Later increments (Taylor, Dec 24, 2026 — one per release)
- v0.11: storm-eye unlocks — spend collected eyes on boat skins/liveries/paint.
- v0.12: time trials + ghost boats (best-lap ghost, split-screen too).
- v0.13: dynamic weather — mid-race storms, bigger waves, wind gusts, rain on camera.
- v0.14: whirlpools + wave machines (last big Hurricane track toys).
- v0.15: boss/rival boats — named rival racers with events; beat them to unlock their boat.
