# Stormwake GP engine notes

Covers `index.html`, `src/main.js` and `src/engine/`. No build step.

    python3 -m http.server 8000     # from the repo root, then open http://localhost:8000

Needs WebGL2 and network access (Three.js 0.170 from jsDelivr, Barlow Condensed from Google Fonts; the font is optional).

Quick start for testing: `?race=2&track=mango-bay&rules=arcade&split=columns`, or `?race=1&track=random&seed=42`.
`window.STORMWAKE` is the live `Game` object.

## Controls

| | P1 | P2 | Gamepad |
|---|---|---|---|
| Throttle / brake, reverse | W / S | Up / Down | RT or A / LT or B |
| Steer | A D | Left Right | Left stick or d-pad |
| Boost | Left Shift or Space | Enter, Right Shift or Right Ctrl | X or RB |
| Respawn | R | Backspace | View |
| Look back | Q | / | Y |

With one player, both keyboard sets drive the same boat. Esc, P or Start pauses, V swaps the 2P split, M mutes.
Gamepads go to the last players: one pad in a 2P race drives P2, two pads drive P1 and P2. The keyboard always works for P1 and P2. P3 and P4 need pads.

## Boost

The ruleset's 0..100 values map to a 0..1 meter.
- Air time pays `airPerSec` after the first 0.3 s.
- Passing within 3.4 m of a buoy, rock, arch pillar or boat without touching pays `nearMiss`. It needs speed, and boats must be passing each other rather than cruising alongside.
- Every 6 s of fast, on-course, contact-free driving pays 60% of `nearMiss`. The rules schema has no field for this, so it is derived.
- Rocket start: press the throttle within about half a second before GO.
- `boat.stats.boost` scales how much of `speedMult` a boat gets.

## Architecture

Simulation, no Three.js, runs in plain Node:
- `waves.js`: one wave table generates both `waveHeight(x,z,t)` and the GLSL, so physics and rendering match.
- `track.js`: arc-length sampled spline, curvature, checkpoints, props as colliders, ramp surface.
- `boat.js`: four-point buoyancy, thrust, grip, ramps, air, boost.
- `ai.js`: racing line, braking for bends, avoidance, ramps, boost.
- `race.js`: collisions, near misses, laps, ranking, rubber band. Boats push events (`land`, `hit`, `nearMiss`, `lap`...) that the presentation layer drains.

Presentation:
- `world.js` builds everything for a track. `resolveTheme` in `content.js` picks tropical, arctic, neon or storm scenery from the track's text and colours.
- `water.js`, `sky.js`, `particles.js`, `boatModel.js`, `boatView.js` (wake, shadow, spray), `glsl.js`.
- `view.js` (split layouts, chase camera), `hud.js`, `menu.js`, `input.js`, `audio.js` (synthesised), `game.js` (screens, race lifecycle, render loop).

Content loads only through `content.js`. It drops entries that fail `schema.js`, with a console warning, and falls back to `stubs.js` for any list that is missing. Delete `stubs.js` and its import once content is permanent.

Conventions: prop `t` is a fraction of course length. `offset` +1 is the right edge in the direction of travel. An arch at `scale` 1 spans the course. A start gantry is added if there is no arch near `t` 0. The first control point is the start line.

Lap count comes from the ruleset. `track.lapsDefault` is only used if a ruleset has no `laps`, which the current schema does not allow, so it has no effect today.

## Checked

- `node --check` on every JS file.
- Node simulation: the full AI field finished on the 3 shipped tracks and 50 generated ones with Arcade rules; Hurricane rules on the 3 shipped tracks and one generated.
- Headless Chromium (software GL), no console errors: menus, both keyboard players driving, steering and boosting independently, respawn, pause, results, restart, 1P to 4P views, and simulated gamepads.
- Repeated restarts and track swaps do not grow GPU memory.
- With content blocked, the stubs load and race. The browser logs 404s in that case.

## Not done, or not checked

- Never run on a real GPU, with physical gamepads or with a person driving. Frame rate, handling feel, AI difficulty and audio mix all need a playtest. Resolution drops automatically if a race runs slow.
- Some keyboards block certain key combinations when two people share them. A pad for P2 avoids it.
- No real bloom or other post-processing pass; the look comes from shaders, FOV, speed lines and a vignette. No shadow maps, only contact shadows.
- No touch controls, music, online play or saved records.
- Tuning lives in the `Boat` constructor (speed, grip, turn), the ramp launch line in `Boat.step`, and `Race.step` (rubber band).
