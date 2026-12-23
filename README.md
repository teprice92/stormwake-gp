# STORMWAKE GP 🌊⚡

![STORMWAKE GP](assets/logo.b64.txt)

Arcade powerboat racing in the browser — a modern, AI-extensible take on the
Hydro Thunder Hurricane formula. No install, no build step.

**Play:** open `index.html` via any static server (`python3 -m http.server`) or GitHub Pages.

## Features
- **Local split-screen 1–4P** (2P on one keyboard, 3–4P with gamepads; pads supported for all)
- **Hurricane-style boost** — grab glowing boost pickups scattered around the track; while you have boost your boat runs in rocket form, foils and wings out, and folds back when the meter is empty (boats start at 0 boost)
- Animated wave water with real buoyancy physics, spray/wake particles, AI fleet, rubber-banding
- **AI-generatable content**: tracks, boats and rulesets are plain validated JSON/JS —
  see [docs/CONTENT.md](docs/CONTENT.md) for the schema + copy-paste AI prompt pack
- Seeded procedural track generator (in-game "random track"), deterministic per seed
- 6 tracks, 10 boats, 5 rulesets, plus an in-game track editor
- **Fullscreen (F) and installable PWA** — works offline once loaded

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
