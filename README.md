# STORMWAKE GP 🌊⚡

![STORMWAKE GP](assets/logo.b64.txt)

Arcade powerboat racing in the browser — a modern, AI-extensible take on the
Hydro Thunder Hurricane formula. No install, no build step.

**Play:** open `index.html` via any static server (`python3 -m http.server`) or GitHub Pages.

## Features
- **Local split-screen 1–4P** (2P on one keyboard, 3–4P with gamepads; pads supported for all)
- **Hurricane-style boost** — blue canisters sit on the racing line, big red ones off it, over ramps and overhead. While you have boost your boat runs in rocket form, and folds back when the meter is empty (boats start at 0 boost)
- **Sixteen boats with bodies of their own** — slender needles, flat hydroplanes, twin hulls and a harbour tug, in carbon, metal and glossy paint, over water that foams and past a landmark on every circuit
- **Ten transformations** — every boat unfolds in its own stages with its own machinery and sounds: Mayfly stands up on legs, Tug Life raises its funnels and swings out paddle wheels
- **Traffic** — police boats, tour boats and sea creatures come through mid-race. Watch for the warning, dodge them, or ride their wake
- **Boost jump** — spend a chunk of the meter to hop: reach the red canisters overhead, or leap a rival. Keep boosting in the air to steer
- **Slipstream** — sit in a rival's whitewater to build up speed, then swing out and pass
- **Dynamic weather** — races build from calm to chop, squall or full storm, then clear: bigger waves, gusts that push you, rain, haze and lightning. Every change is announced, an arrow shows where the wind pushes, and time trials stay calm so ghosts compare
- **Whirlpools and wave machines** — whirlpools drag boats in until they boost or steer out, and machines send trains of waves down a lane that carry you along if you time them. Both are signposted well ahead, never end a race, and stay out of time trials
- **Dramatic maps** — plunge down 45 to 70 m waterfalls, race through canyons, and look for the hidden path on every track: smash its barrier, or hit the green activator to open the gate
- **Point-to-point sprints** — eighteen one-way runs from 2.9 to 10 km, twelve of them to a famous place such as Hoover Dam, the Eiffel Tower or the Sydney Opera House, through changing scenery and up to 24 checkpoints, for 1–4 players or against your own ghost
- **Storm eyes** — ten hidden collectables per track, saved in your browser
- **Paint shop** — spend storm eyes on two new paint jobs per boat, 20 in all. Open it from the title screen or boat select (R, P2 / , or Y on a gamepad). Looks only: every boat drives the same in any paint, and rivals stay in stock colours
- **Ring Master** — race for points: through the rings on the course, high ones past the ramps and a hidden one on every secret path. Dead centre and unbroken streaks pay extra, and points beat finishing order
- **Rivals** — a named boss waits on each of the six tracks, with its own driving style and its own boat. Finish ahead of it and the boat is unlocked for every player on your browser
- **Time trials** — one boat, one lap, and your own best run as a ghost to chase. Gold, silver and bronze times on every circuit and sixteen of the sprints, with records kept in your browser
- **AI difficulty** — Easy, Normal or Hard on the track screen, remembered. Hard rivals take the racing line, choose their pickups and rocket off the start
- AI rivals leave pickups for a human close behind them (less so on Hard)
- Animated wave water with real buoyancy physics, spray/wake particles, AI fleet, rubber-banding
- **AI-generatable content**: tracks, boats and rulesets are plain validated JSON/JS —
  see [docs/CONTENT.md](docs/CONTENT.md) for the schema + copy-paste AI prompt pack
- Seeded procedural track generator (in-game "random track"), deterministic per seed
- 6 circuits, 18 sprints, 10 boats plus 6 to win from rivals, 6 rulesets, plus an in-game track editor
- **Fullscreen (F) and installable PWA** — works offline once loaded
- **Touch controls** — race on a phone or tablet in landscape, no gamepad needed

## Controls
| | P1 | P2 | Gamepad |
|---|---|---|---|
| Throttle / brake | W / S | ↑ / ↓ | RT / LT |
| Steer | A D | ← → | Left stick |
| Boost | Shift / Space | Enter | X / RB |
| Boost jump (needs boost) | E | . (period) or Numpad 0 | LB |
| Respawn | R | Backspace | View |

**Touch (P1)** — hold the phone sideways. They appear on phones and tablets and hide while a gamepad drives P1.

| Thumb | Control |
|---|---|
| Left | Slide to steer, further is sharper. Starts wherever you press in the lower left |
| Right | GAS, BRAKE (hold to reverse), BOOST, JUMP. BOOST and JUMP also hold the gas; roll between them without lifting. From BOOST onto JUMP keeps the rockets lit |
| Top buttons | LOOK (hold to look back), pause, RESET (respawn) |

Pause menu → TOUCH CONTROLS: AUTO / ON / OFF, remembered on the device.

Esc/P pause · V swap split layout · M mute · volumes under SOUND on the title screen and in the pause menu. Rocket start: throttle just before GO.

## Build credits
Orchestrated by Lando (Muse) with Claude Opus 5.6 (engine) and Codex Astra 6.3
(content system) building in parallel against [docs/SPEC.md](docs/SPEC.md).
Engine notes: [ENGINE-NOTES.md](ENGINE-NOTES.md) · Content notes: [CONTENT-NOTES.md](CONTENT-NOTES.md)

Tests: `node --test tests/` · Balance report: `node tools/balance-sim.mjs` · Ring Master report: `node tools/ring-sim.mjs` · Weather report: `node tools/weather-sim.mjs` · Rival report: `node tools/rival-sim.mjs` · Medal report: `node tools/medal-sim.mjs` · Whirlpool and wave report: `node tools/toys-sim.mjs` · Add recorded sounds: `node tools/build-audio.mjs <folder>` ([docs/AUDIO-ASSETS.md](docs/AUDIO-ASSETS.md)) · Add generated boats and textures: `node tools/build-models.mjs <folder>` ([docs/GRAPHICS-ASSETS.md](docs/GRAPHICS-ASSETS.md))
