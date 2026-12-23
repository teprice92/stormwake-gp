# STORMWAKE GP 🌊⚡

![STORMWAKE GP](assets/logo.b64.txt)

Arcade powerboat racing in the browser — a modern, AI-extensible take on the
Hydro Thunder Hurricane formula. No install, no build step.

**Play:** open `index.html` via any static server (`python3 -m http.server`) or GitHub Pages.

## Features
- **Local split-screen 1–4P** (2P on one keyboard, 3–4P with gamepads; pads supported for all)
- **Hurricane-style boost** — earn it from air time, near misses and clean lines; spend it for speed
- Animated wave water with real buoyancy physics, spray/wake particles, AI fleet, rubber-banding
- **AI-generatable content**: tracks, boats and rulesets are plain validated JSON/JS —
  see [docs/CONTENT.md](docs/CONTENT.md) for the schema + copy-paste AI prompt pack
- Seeded procedural track generator (in-game "random track"), deterministic per seed
- 3 tracks (tropical sunset bay, arctic fjord, neon night harbor), 6 boats, 3 rulesets

## Controls
| | P1 | P2 | Gamepad |
|---|---|---|---|
| Throttle / brake | W / S | ↑ / ↓ | RT / LT |
| Steer | A D | ← → | Left stick |
| Boost | Shift / Space | Enter | X / RB |
| Respawn | R | Backspace | View |

Esc/P pause · V swap split layout · M mute. Rocket start: throttle just before GO.

## Build credits
Orchestrated by Lando (Muse) with Claude Opus 5.6 (engine) and Codex Astra 6.3
(content system) building in parallel against [docs/SPEC.md](docs/SPEC.md).
Engine notes: [ENGINE-NOTES.md](ENGINE-NOTES.md) · Content notes: [CONTENT-NOTES.md](CONTENT-NOTES.md)

Tests: `node --test tests/`
