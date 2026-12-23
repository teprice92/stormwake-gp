# STORMWAKE GP Roadmap — from Taylor's Dec 22, 2026 playtest

Playtest verdict (v0.2, real GPU): likes it a lot for a first iteration. Physics good, boat does what he expects, triggers all work.

## Feedback to fix (spread across v0.3 / v0.4 / v0.5)
1. **Boat graphics still a little lacking** — improve boat models/detail.
2. **Boost should transform the boat** — like Hydro Thunder Hurricane: visible transformation while boosting (hull/foil/flame/shape change), not just a speed effect.
3. **Boost as pickups, NOT earned by score/talent** — Taylor explicitly does NOT want the Burnout-style earn-by-driving system. Boost = collectible pickups placed around the track in different places. Remove/replace the air-time / near-miss / clean-driving boost earning.
4. **Soundtrack** — none currently; add music.
5. **Sound effects a little generic** — replace/improve SFX with less generic, more characterful ones.

## In progress (v0.2.1, uncommitted Dec 22, 2026)
- Fullscreen toggle (button + F key, in-race/pause) and PWA install/offline — Claude session stormwake-fullscreen-pwa finished; files in working tree, NOT committed/pushed at last check. Taylor Dec 22, 2026: finish the fullscreen/PWA integration first, then roll into v0.3.

## Pending
- GitHub Pages enablement (Taylor's switch, Settings -> Pages -> deploy from main).
- Real-GPU editor canvas check (looked dark headless in v0.2).

## Icon shipping (Taylor's pick, Dec 22, 2026)
- Ship PWA icons as base64 text + service-worker shim (logo-style trick) so install works on GitHub Pages, since PNGs cannot go through the text-only snapshot push. Done during v0.3 integration Dec 22, 2026: icons ship as assets/*.png.b64.txt, sw.js decodes and serves them as image/png (verified headless: 200, PNG magic bytes).
