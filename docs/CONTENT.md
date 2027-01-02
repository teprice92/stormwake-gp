# Authoring Stormwake GP content

Use one plain JSON object per entry. The drama fields below and boost tiers are optional. Extra keys fail validation. Use nonblank text, unique IDs within each collection, finite numbers and six-digit hex colors including the leading #. Prefer short lowercase IDs with hyphens.

## Import and check

Parse untrusted text as JSON. In a module at the repository root, check a track like this.

```js
import { validateTrack } from './src/content/schema.js'

export function readTrack(text) {
  const track = JSON.parse(text)
  const { ok, errors } = validateTrack(track)
  if (!ok) throw new Error(errors.join('\n'))
  return track
}
```

Use validateBoat or validateRules for the other kinds. Fix each reported path, then add the validated object to TRACKS in tracks.js, BOATS in boats.js or RULESETS in rules.js under src/content/. Run `node --test tests/` from the root. Play a lap to check sight lines, course crossings and ramp landings. The validators check data shape and ranges. They cannot establish driveability or balance.

## Storm-eye boat skins

Keep stock colors on the boat as the free default. Omit `skins` for legacy boats or provide an array of cosmetic unlocks, cheapest first. For example, one entry looks like this.

```json
{
  "id": "dockside-dash",
  "name": "Dockside Dash",
  "cost": 3,
  "colors": { "hull": "#153880", "accent": "#70ffef" },
  "pattern": "stripes"
}
```

Use a lowercase kebab-case ID unique within the boat. Saves depend on the pair of boat and skin IDs. Never rename or reuse either after release. Give each paint a nonblank display name and a positive integer cost in storm eyes. Only the fields shown are allowed. Skins never change stats or transformations.

Choose a distinct #RRGGBB hull and a contrasting #RRGGBB accent. Check both at speed in split-screen. Use broad accent marks that survive at small sizes.

| Pattern | Accent design |
| --- | --- |
| `stripes` | Two parallel bands running bow to stern |
| `wave` | A sweeping crest along each flank |
| `checker` | A band of large alternating hull and accent squares |
| `flames` | Tapered tongues trailing from the bow toward the stern |

Validation requires a listed pattern. Renderers can fall back to the existing livery in the skin colors for missing or unfamiliar patterns.

Each shipped boat offers a 3–5 eye paint for partial exploration and a 7–10 eye paint for players saving most of a track’s ten eyes. The 20 paints cost 125 eyes against 60 available, so players choose favorites. Spending leaves the collection record intact. Generated boats offer a 4-eye wave and a 9-eye checker.

Run `node --test tests/skins.test.mjs` to check the catalog and validation.

## Track design

Each [x,z] pair is in meters on the water plane. The engine closes the loop and derives checkpoints. Leave a straight near the start and give turns room for a 6 m boat. Width is positive in meters. Use 36–55 for racing. A prop's t follows the spline, with 0 and 1 at the same seam. Offset 0 is centered and ±1 are opposite edges. Scale 1 is normal size. Try paired buoys at ±0.9 and keep rocks near the edges.

> Since v0.23 the gateway at each end of a shortcut, the coast and what stands on it come from the course's entry in `THEMES` (`src/engine/shores.js`). Put a shortcut on the inside of a bend, or it takes longer than the course; `tests/world.test.mjs` checks that it pays.

## Dramatic maps

Omit any unused layer. Older flat tracks need no changes. All progress values use the main lap distance fraction, including on alternate paths. Positive offsets go right. Keep the main spline and its derived checkpoints continuous.

The following JSON fragment shows a complete route and one icon. Merge props with the existing list.

```json
{
  "elevation": [{"t":0,"height":0},{"t":0.4,"height":42},{"t":0.44,"height":-10},{"t":1,"height":0}],
  "shortcuts": [{"id":"cove","start":0.2,"end":0.32,"offset":1.5}],
  "props": [
    {"type":"activator","shortcut":"cove","t":0.165,"offset":0.52,"scale":1},
    {"type":"barrier","shortcut":"cove","t":0.2,"offset":0.84,"scale":1}
  ],
  "collectables": [{"t":0.26,"offset":0,"shortcut":"cove"}]
}
```

- **Elevation** uses ordered keys with strictly increasing t from 0 to 1 and equal endpoint heights in meters. Rise gradually, hold a short crest, then drop 40–70 m over about 3–4% of the lap. Allow room to land before a tight turn.
- **Shortcuts** have unique local IDs and 0 ≤ start < end ≤ 1. Branch from the bank and rejoin on the same lap. Offset gives the signed apex displacement in main course half-widths, with magnitude above 1. Aim inside a bend. Check both lines through each checkpoint.
- **Entrance props** use normal t, offset and scale plus a shortcut ID. A green activator upstream signals the gate to open. The breakable barrier at the mouth offers a smash-through entry. Leave the main line clear.
- **Collectables** use t in [0,1] and lateral offset in [-1,1]. Optional height is nonnegative meters above local water. Omit it for surface icons. Optional shortcut selects the branch centerline for lateral placement and requires t strictly between its ends. Keep array order stable for index-based saves. Ship ten distinct placements per course. Try 0.7–0.82 toward either bank, 4 m high about 24 m past a ramp in its lane, and a secret at the branch apex. Playtest reach at race speed.

## Ring Master

Add an optional `rings` array to the track. Keep it separate from persistent collectables. Each ring requires finite `t` in [0,1] and `offset` in [-1,1] half-widths, positive right. Optional `height` is finite metres above local water, zero or greater, default 0. Optional `shortcut` names an existing route. Its offset uses that route’s centreline and its main-lap t must fall strictly between start and end.

For a track with a reef shortcut spanning 0.20–0.32 and a ramp at 0.075, a short sequence could be

```json
{"rings":[{"t":0.06,"offset":0.24},{"t":0.087,"offset":0.24,"height":4},{"t":0.165,"offset":0.52},{"t":0.26,"offset":0,"shortcut":"reef"}]}
```

Order rings by increasing t. Lead into a jump on the ramp offset and try 4 m at 0.010–0.012 lap after launch. Guide racers toward the activator before a hidden ring. Leave room to merge and check both routes at speed. Aim for 18 rings per shipped lap. Generated laps use 16, including four jumps.

For points racing add both fields below to a standard ruleset. Omit both for classic races. Use a positive safe integer for base points and nonnegative safe integers for bonuses. The only supported tie-break value is `finish-time`.

```json
{"mode":"ring-master","scoring":{"pointsPerRing":100,"centerBonus":50,"streakBonus":25,"raisedRingBonus":75,"tieBreak":"finish-time"}}
```

## Boost pickups

Since v0.4 all boats start at 0 boost. The ruleset field `boost.startAmount` is inert. Only pickups fill the meter. Air time, near misses and clean driving grant nothing. Remove `airPerSec` and `nearMiss` from older rules before importing.

Automatic clusters use positive `pickupSpacing` in meters and return after positive `pickupRespawnSec` in seconds. Generated tracks rely on these clusters. Set `pickupAmount` as the base fraction of a full meter (0.50 gives 50 points).

Only boost props accept an optional `tier` of `"blue"` or `"red"`. Existing props can omit it. Keep scale at 1 for normal collection reach.

- Place small blue pickups on the racing line. Give drivers fuel before a ramp, for example `{"type":"boost","t":0.055,"offset":0.24,"scale":1}`.
- Reward a deliberate detour with a larger red pickup. Try `{"type":"boost","t":0.43,"offset":0.76,"scale":1,"tier":"red"}` near an edge. Leave space to steer back before the next obstacle. For airborne rewards past ramps, rely on automatic jump placement. Authored props have no height field.

## Boost transformations

Optional `boat.transform` has a nonblank `character` describing the machine and a nonempty `stages` array. Each stage deploys one unique `part` over `duration` seconds (0.1–3 inclusive). Start at zero, then start each stage when the previous one finishes. Reverse from current progress when boost empties. Without a profile, retain the engine's fallback. These are presentation cues and leave stats unchanged.

| Part | Motion |
| --- | --- |
| foils | Swing lifting blades down beneath the hull |
| intakes | Open deck scoops |
| jets | Slide paired drives aft |
| tabs | Angle stern trim plates down |
| nozzle | Extend a single central jet aft |
| vents | Fan engine louvers open |
| wings | Sweep side panels out |
| stacks | Telescope vertical exhausts up |
| rails | Raise illuminated strips along the hulls |
| fins | Drop steering blades below the keel |
| paddles | Lower paddle wheels beside the hull |

Aim for three beats. Echo the two hulls of a catamaran with paired drives. Keep a mono narrow with trim tabs or a central nozzle. Reserve broad wings for a straight-line hydro. Give heavy hardware longer travel times. Read the sequence from the chase camera.

## Chaos passes

Use `chaosForTrack(track)` from tracks.js on the raw content. Omitting `chaos` uses DEFAULT_CHAOS for legacy and generated tracks. A supplied array replaces the schedule, including `[]` for quiet water. Treat returned data as read-only.

Each entry needs a nonblank `name`, a `type` (police, tour, creature) and a `behavior` (pursue follows racers, cross traverses the course, breach surfaces then dives). These hints are independent. Set `speed` to 0.1–2 times normal race pace. Schedule each entry at `firstSec + n * intervalSec` from race start for integers n ≥ 0. First delay is nonnegative and interval at least 5 seconds. Stagger passes using multiples of one common interval and check repeat cycles for overlaps. Leave launch and landing zones clear during playtesting.

## Seeded content

Import generateTrack, generateBoat and generateRuleset from src/content/generate.js. Seeds are converted to text, so 42 and "42" replay the same stream.

```js
generateTrack('ice-7', { theme: 'blue-rift', width: 42, lapsDefault: 2 })
generateBoat('ice-7')
generateRuleset('ice-7')
```

Generated tracks include a seeded plunge, six edge icons and four aerial icons. All options are optional. Theme accepts a shipped track ID (mango-bay, blue-rift, ion-quay, squall-line, copper-cut or tokyo-daybreak). Unknown themes use a seeded selection. Finite widths clamp to 36–55. Invalid lap counts use the selected track default. Save options alongside the seed for replay. Generated IDs depend on seed alone, so rename variants before shipping them together.

## Copy-paste AI prompts

### Track

```text
Design a coastal powerboat race through volcanic islands. Return one strict JSON object only, no Markdown or extra fields. Use this base shape, replace sample values and add the drama fields specified below.
{"id":"example","name":"Example","description":"One sentence.","theme":{"sky":"#ff9345","water":"#006578","fog":"#ffc799","sun":"#fffedd","waveAmp":0.7,"waveSpeed":1},"spline":[[0,-200],[180,-160],[260,0],[170,140],[0,200],[-150,160],[-240,0],[-170,-190]],"width":44,"lapsDefault":3,"props":[{"type":"arch","t":0,"offset":0,"scale":1}]}
Use 12–18 distinct [x,z] points in meters around a smooth loop without crossings. Minimum 8. Never repeat the start. Include a fast straight and a sweeping S bend. Width 36–55, positive integer lapsDefault, nonnegative waveAmp and waveSpeed, #RRGGBB colors. Place 12–20 props of type buoy, arch, ramp, rock or boost. Use boost props only for fuel. Place one on a ramp approach. Each has t in [0,1] around the loop, offset in [-1,1] across it and positive scale. Center arches, keep rocks at edges and leave clear water after ramps.
Add a chaos array with two local passes like {"type":"tour","name":"Crater Cruise","firstSec":12,"intervalSec":36,"speed":0.5,"behavior":"cross"}. Choose police/pursue, tour/cross or creature/breach. Use distinct names, stagger firstSec by 12 seconds, repeat every 36 seconds and use speed 0.4–1.3 relative to race pace.
Add elevation as an array of {t,height} keys ordered strictly from t=0 to t=1 with matching endpoint heights. Include a 50 m plunge over 0.035 lap. Add shortcuts as an array with one {id,start,end,offset} inside a bend, 0 < start < end < 1, offset +1.5 right or -1.5 left. Add an activator prop before entry and a barrier prop at entry, both with shortcut set to that id and normal t, offset and scale. Add collectables as ten distinct {t,offset} objects. Place seven near clear banks, two with height 4 just beyond aligned ramps, and one with shortcut set to the id, offset 0 and t midway between start and end.
```

### Rings

```text
Read the supplied track JSON. Return only a JSON object with a rings array of 18 entries in strictly increasing main-lap t order. Require t in [0,1] and offset in [-1,1] half-widths, positive right. Start near the racing line, sweep to a clear bank, then recover. For a jump use height 4 metres at ramp.t + 0.012 with the ramp offset. Omit height for surface rings. For each existing shortcut place a ring at its midpoint with shortcut set to its id and offset 0 relative to that path. Lead into it on the activator side. Avoid rocks and leave room to land. Use only t, offset, optional height and optional shortcut. Do not invent ramps or routes.
```

### Boat

```text
Design a powerboat for tight fjord races with one clear weakness. Return only one JSON object with these exact keys, replacing the sample values.
{"id":"example","name":"Example","description":"One sentence.","colors":{"hull":"#0044cc","accent":"#ffdd11"},"hull":"mono","transform":{"character":"Compact river jet","stages":[{"part":"tabs","duration":0.3},{"part":"vents","duration":0.2},{"part":"nozzle","duration":0.4}]},"stats":{"topSpeed":0.6,"accel":0.8,"handling":0.9,"boost":0.5,"weight":0.4}}
Give transform a short character phrase and three ordered stages with distinct parts. Pick from foils, intakes, jets, tabs, nozzle, vents, wings, stacks, rails, fins, paddles. Keep monos narrow, pair catamaran drives and reserve wings for fast hydros. Use duration in seconds from 0.1 to 3 per stage, slower for heavier machinery.
Choose mono, catamaran or hydro for hull. Use contrasting #RRGGBB colors. Each stat is a number in [0,1]. Higher weight means heavier. Describe the driving tradeoff.
```

### Rules

```text
Design a short race with collectible boost pickups spaced so that boost feels earned. Return only one JSON object using these exact keys, replacing the sample values.
{"id":"example","name":"Example","laps":3,"boost":{"startAmount":0,"drainPerSec":20,"speedMult":1.45,"pickupAmount":0.50,"pickupSpacing":120,"pickupRespawnSec":2.2},"rubberBand":0.45,"collisions":true,"aiCount":4}
Use positive integer laps, nonnegative integer aiCount, boolean collisions and rubberBand in [0,1] where 0 disables catch-up. Assume a 100-point boost meter. Only pickups refill boost. Keep startAmount at 0 for compatibility. It has no effect since v0.4. Use nonnegative drainPerSec in points per second. Choose pickupAmount in [0,1] as a fraction of the full meter, positive pickupSpacing in meters between automatic clusters and positive pickupRespawnSec in seconds. Set speedMult at least 1, where 1.5 means 50% faster.
```

## v0.2 design briefs

Swap the first sentence of the track prompt for one of these briefs to explore variations.

| Theme ID | Prompt |
| --- | --- |
| `squall-line` | Design a wide open-ocean storm circuit with big waves, sweeping turns and twin ramps on the return. |
| `copper-cut` | Wind a narrow desert river between alternating rock outcrops and leave a clear final sprint. |
| `tokyo-daybreak` | Run under three arches at dawn on Tokyo Bay, then turn from a long straight into stepped harbor bends. |

Try Salt Shaker on the open ocean, Sidewinder in the canyon and Pocket Comet on the bay. Tug Life favors short bursts out of turns.

Boost Brawl starts six opponents with collisions enabled and strong catch-up. Endurance runs eight laps with 45 base points per pickup. For a custom race, `generateRuleset(seed)` rolls 2–8 laps, 1–6 AI boats, collisions, catch-up and pickup settings of 20–50% per pickup, 95–280 m between clusters and 2–9 s to respawn.

The generator copies the selected theme and default lap count while building its own spline and props. Expanding the theme pool can change automatic selections for older seeds. Save the full JSON for exact replay across versions.
## v0.12 time trials

Import `TIME_TRIAL`, `TIME_TARGETS` and `medalForTime(trackId, timeSec)` from src/content/rules.js. Add TIME_TRIAL separately at mode selection to preserve the six existing RULESETS. Its id and mode are `time-trial`. Force one local racer, one standing-start lap, no AI, collisions or catch-up. Start empty, refill only from pickups and show rocket form whenever boost > 0. TIME_TARGETS[trackId] gives { gold, silver, bronze } in seconds. Medal returns lowercase or null.

Use `validateGhost(value)` from src/content/schema.js before saving or playing. Record { version: 1, trackId, boatId, timeSec, samples } with [elapsedSec,x,y,z,yaw,pitch,roll,rocket] tuples (metres, radians, rocket 0/1). Start at 0, sample at 10 Hz and end exactly at timeSec. Cap at 6001 samples and 600 seconds. Keep the time even if recording fails.

Use localStorage keys per course are `stormwake.tt.v1.best.<trackId>` for { timeSec, medal, boatId } and `stormwake.tt.v1.ghost.<trackId>` for the ghost.

For a new course, measure the targets instead of estimating them from its length: `node tools/medal-sim.mjs --courses <id> --suggest` prints a line to paste (the rule since v0.25, see `docs/V025-MEDALS-PERF.md`). Gold is what half of the ten boats can do when driven well, silver 10% more, bronze 35% more. Add a run that wins gold to `tests/medals.test.mjs`. Playtest before adjusting. Compare positive finite elapsed seconds before display rounding. Ties earn the medal. Courses without targets can still record personal bests.

Pass parsed JSON to validateGhost and check its { ok, errors } result. Use only the listed fields, nonblank IDs up to 128 UTF-16 code units, positive finite timeSec ≤ 600 and 2–6001 dense eight-number tuples. All values must be finite. Timestamps increase strictly from zero, excluding countdown and pauses. Replace a duplicate finish sample. Interpolate world positions and use shortest-angle interpolation for rotations. Hold the preceding rocket flag until the next sample. Ghosts are visual only and cannot trigger pickups or gates.

Share one best across boats per stable course ID. On a strictly faster valid finish, write the best record, then replace or clear the old ghost. Recompute the medal from timeSec on load. Ignore corrupt or unavailable storage and skip ghosts whose track, boat or finish time differs from the best or whose boat is unavailable. Give distinct course IDs to generated variants before saving.

## v0.13 dynamic weather

Import `weatherAt(track, elapsedSec, mode)` and `weatherForTrack(track)` from src/content/tracks.js. Pass raw track data, finite shared race seconds from GO excluding pauses, and the ruleset mode string. Reset on restart. Sample once per simulation step for every human, AI and camera. Keep gusts and flashes synchronized by race time. Weather never fills boost. Start at zero, collect fuel only from track pickups and use rocket form whenever the meter is positive.

The sample includes `phase`, `nextPhase`, `remainingSec`, `warning` and the following values from `WEATHER_PHASES`.

| Field | Meaning |
| --- | --- |
| waveAmpMult | Multiply the original theme.waveAmp by 1–1.5. Keep wave speed unchanged. |
| windStrength | Sustained wind, 0–1 |
| gustiness | Wind variation, 0–1 |
| rainIntensity | Rain amount, 0–1 |
| fogDensity | Extra haze over the track theme, 0–1 |
| lightningHz | Average flashes per second, 0–0.2 |

Start calm, climb through chop and squall up to the selected peak, then spend 12 seconds clearing before repeating. Each intermediate phase lasts 10 seconds. Durations include the outgoing transition. Announce the next phase when warning becomes true with 5 seconds left (`WEATHER_WARNING_SEC`). The sampler blends linearly over the last 3 seconds (`WEATHER_BLEND_SEC`). For example, Squall Line warns of storm at 27 s, starts blending at 29 s and reaches storm at 32 s.

Add a separate entry to `WEATHER_PROFILES` by stable track ID. Leave track JSON unchanged. Use `validateWeatherProfile` and `validateWeatherPhase` from schema.js. Both return { ok, errors }. Profiles accept only peak (chop, squall or storm), calmSec (12–30) and peakSec (8–16). Treat catalog entries as read-only.

| Track | calmSec | peak | peakSec |
| --- | ---: | --- | ---: |
| Squall Line | 12 | storm | 16 |
| Blue Rift | 16 | storm | 10 |
| Ion Quay | 16 | squall | 14 |
| Mango Bay | 20 | squall | 10 |
| Tokyo Daybreak | 18 | chop | 16 |
| Copper Cut | 24 | chop | 12 |
| Generated or unknown ID (DEFAULT_WEATHER) | 20 | chop | 12 |

For `time-trial` the sample stays calm with waveAmpMult 1, all other effects zero, warning false and null nextPhase and remainingSec. Preserve the v0.12 wave timing and original theme for attempts, restarts and ghost playback. Keep this baseline stable for v1 records.

## v0.14 whirlpools and wave machines

Add a profile to `HAZARD_PROFILES` in tracks.js by stable ID. Keep track JSON unchanged. Check it with `validateHazardProfile(profile)` from schema.js. Both arrays are required and may be empty. Use only the fields shown, with finite numbers. For example, Squall Line has one of each.

```json
{
  "whirlpools": [
    {"t":0.175,"offset":0.6,"radius":13,"strength":0.65,"telegraphM":130,"escapeSec":1.25}
  ],
  "waveMachines": [
    {"t":0.855,"offset":-0.55,"periodSec":6,"amplitude":2.5,"telegraphSec":2,"escapeSec":2.5}
  ]
}
```

Read `hazardsForTrack(track, rules.mode)` from tracks.js with raw data. Treat results as read-only. Blue Rift has a whirlpool. Tokyo Daybreak introduces a smaller wave than Ion Quay. Squall Line combines both hazards on separate stretches. Mango Bay, Copper Cut, generated and unknown courses and all time trials return two empty arrays.

Use main-lap fraction t from 0.1 to 0.9 and offset from −1 to 1 in half-widths, positive right. Keep a clear line down the middle. Leave room around ramps, landings, plunges, shortcuts and rewards. Check visibility in storm conditions and test escape with an empty meter.

- Give a whirlpool a radius of 6–14 m and normalized peak strength of 0.1–0.75. Show foam continuously and warn telegraphM (100–200 m) before entering its radius. Cap continuous pull at escapeSec (0.5–1.5 s), then release until the boat exits.
- Give a machine a periodSec of 5–12 s and amplitude of 0.5–3 m above local water. Repeat from GO using shared unpaused race time. Signal for telegraphSec (1.5–3 s), pulse once, then leave the final escapeSec (2–6 s) quiet. The pulse must last 0.5–2 s. Squall Line warns for two seconds, pulses for 1.5 and rests for 2.5.

Start with zero boost. Only track pickups fill the meter. Show rocket form whenever the meter is positive.

## v0.15 rival boats

`src/content/rivals.js` exports the `RIVALS` array. Each shipped track has one home rival who takes the first AI slot in a plain race (AI enabled, no `mode`). Finish ahead of that rival to unlock their boat, even if another racer wins. In 1–4P local racing with split-screen for multiplayer, the first player across ahead of the rival gets credit. The boat opens for everyone on that browser at the finish line.

Time trials, Ring Master, generated tracks and edited tracks have no rival encounter or unlock. Time trials offer only stock boats, even after an unlock. Rival boats have fixed paint.

| Rival | Home track ID | Prize boat | Balance |
| --- | --- | --- | --- |
| Nia Bell, Ferry Skipper | `mango-bay` | Day Ticket | Nimble through bends, modest top speed |
| Oren Pike, Core Driller | `blue-rift` | Deep Sample | Slow to accelerate, guards the channel at speed |
| Kit Tran, Night Courier | `ion-quay` | Rush Fee | Fast launch and strong jets, shaky under pressure |
| Alma Reyes, Buoy Tender | `squall-line` | Lampwick | Steady in storms, brakes early when chased |
| Bram Holt, Bridge Welder | `copper-cut` | Hot Rivet | Heavy, quick off the line and eager to block, low top speed |
| Emi Mori, First Chair | `tokyo-daybreak` | Coda | Light, fast and precise with a last-lap push |

### Authoring a rival

Call `validateRival(rival)` from `src/content/schema.js` for each entry. It returns `{ ok, errors }` and rejects missing or unknown rival fields. Keep IDs stable for saves. The roster tests in `tests/rivals.test.mjs` check track coverage, unique rival IDs and unique boat IDs across stock and prizes.

- `id`, `name`, `title`, `bio` and `trackId` are nonblank strings. Match `trackId` to the shipped course ID.
- `lines` holds nonblank strings `intro`, `win` and `lose` spoken from the rival's perspective.
- `look.paint` accepts `scales`, `claws`, `circuit`, `storm` or `hazard`. Choose `look.emblem` from `fang`, `hex`, `bolt`, `storm`, `gear` or `eye`. Supply a nonempty `look.trim` array of distinct parts from `edge`, `tusks`, `lance`, `crest`, `blades`, `pods`, `arch`, `armour` and `jaws`.
- `driver` modifies the selected difficulty. Use finite numbers with inclusive limits. Set `pace` to 0.85–1.05, `corner` to −0.1–0.1 and `finale` (last-lap push) to 0–0.05. Set each of `line`, `boost`, `start`, `dare` (shortcuts), `block`, `storm` and `nerve` (pressure from nearby players) to 0–1.
- `boat` is the full prize definition checked by `validateBoat`. All six use `id`, `name`, `description`, `hull`, `colors` (hull and accent), `stats` (topSpeed, accel, handling, boost, weight) and `transform`. The local `stages(character, ...pairs)` helper turns each `[part, duration]` pair into a stage as described under Boost transformations.

Tune driver behavior separately from boat stats. Rivals use the same physics as players. All boats start at zero boost. Only track pickups fill the meter. Driving never earns boost. Show rocket form whenever the meter is above zero.

## v0.19 point-to-point sprints

`SPRINTS` in `src/content/tracks.js` holds eighteen open courses separate from `TRACKS`. Run each once through the ordered checkpoints to the finish. Race with 1–4 local players. Sprints have no rivals or Ring Master. The two original courses retain their geometry, IDs and unmedalled trial records.

| Course | Length (m) | Gates before finish | Gold / silver / bronze (s) | Calm → peak (s) | Race hazards at route fraction |
| --- | ---: | ---: | --- | --- | --- |
| Ember Falls (`ember-falls`) | 2,861 | 8 | — | 24 → 14 chop | None |
| Polar Relay (`polar-relay`) | 3,268 | 9 | — | 14 → 12 squall | Wave .46, whirlpool .71 |
| Pearl Lagoon (`pearl-lagoon`) | 5,163 | 13 | 80 / 88 / 108 | 30 → 12 chop | None |
| Neon Strait (`neon-strait`) | 6,419 | 16 | 95 / 105 / 128 | 22 → 16 chop | Wave .345 |
| Ember Traverse (`ember-traverse`) | 7,786 | 19 | 114 / 125 / 154 | 28 → 16 chop | None |
| Polar Passage (`polar-passage`) | 10,000 | 24 | 143 / 157 / 193 | 26 → 14 squall | Wave .597, whirlpool .785 |
| Hoover Run (`hoover-run`) | 6,272 | 14 | 92 / 101 / 124 | 28 → 12 chop | None |
| Glacier Bay (`glacier-bay`) | 6,880 | 16 | 95 / 105 / 128 | 26 → 14 chop | Whirlpool .69 |
| Fuji Bay (`fuji-bay`) | 5,709 | 14 | 86 / 95 / 116 | 30 → 12 chop | None |
| Dragon Wall (`dragon-wall`) | 7,337 | 16 | 105 / 116 / 142 | 26 → 14 chop | Whirlpool .385 |
| Seine Royale (`seine-royale`) | 6,045 | 14 | 85 / 94 / 115 | 28 → 12 chop | None |
| Canal Grande (`canal-grande`) | 5,662 | 14 | 84 / 92 / 113 | 30 → 10 chop | None |
| Niagara Plunge (`niagara-plunge`) | 6,922 | 16 | 96 / 106 / 130 | 24 → 14 squall | Whirlpool .7 |
| Grand Canyon (`grand-canyon`) | 7,194 | 16 | 102 / 112 / 138 | 28 → 10 squall | Whirlpool .655 |
| Black Sand Run (`black-sand`) | 7,223 | 16 | 103 / 113 / 139 | 26 → 12 squall | Whirlpool .625 |
| Kilauea Coast (`kilauea-coast`) | 6,646 | 16 | 96 / 106 / 130 | 28 → 12 chop | Wave machine .15 |
| Sydney Harbour (`sydney-harbour`) | 6,432 | 15 | 95 / 105 / 128 | 30 → 12 chop | None |
| Geiranger Run (`geiranger-run`) | 7,484 | 16 | 106 / 117 / 143 | 28 → 12 squall | Whirlpool .575 |

Since v0.24 a sprint may name a landmark to end at, `finale` (dam, icefall, fuji, greatwall, paris, rio, volcano), and any course may say what grows on it with `theme.biome` (tropical, arctic, neon, storm). See `docs/V024-LANDMARKS.md`. v0.25 adds the landmarks trocadero, sanmarco, niagara and skywalk: `docs/V025-LANDMARKS2.md`. v0.26 adds kirkjufell, kilauea, sydney and sevensisters: `docs/V026-LANDMARKS3.md`.

Lengths use the engine's open spline rounded to metres. Set `TIME_TARGETS` in `rules.js` with `tools/medal-sim.mjs` (see v0.12 time trials above). Use the same standing start, solo boat and pickup layout on every trial attempt. Pass `'time-trial'` to both `weatherAt` and `hazardsForTrack` for calm water and empty hazard arrays throughout. Races use `SPRINT_WEATHER_PROFILES` and `HAZARD_PROFILES` by ID.

### Authoring a sprint

Use the local `sprint(course)` helper. It sets `type: 'sprint'`, adds start and finish arches at `t = 0` and `t = 1`, places a pair of buoys at each checkpoint and sorts the props by `t`.

Call `validateSprint(course)` from `src/content/schema.js` on the assembled course. It returns `{ ok, errors }` and applies the shared track checks with these sprint rules.

- Set `type` to `'sprint'` and omit `lapsDefault` entirely.
- Supply at least eight spline points. The first and last points mark distinct start and finish lines. Leave 150 m clear before the start for the grid and 430 m beyond the finish for stopping.
- Give `checkpoints` a nonempty array of finite, strictly increasing course fractions between 0 and 1, excluding both endpoints. The engine counts the finish separately.
- Include at least one `boost` prop with `0 < t < 1`. Place the first pickup before the first checkpoint and spread the rest along the route. `tests/sprints.test.mjs` checks the early pickup, both arches and buoys on opposite sides of each checkpoint.

- Give new routes entries in `TRACK_SOUND` and `TRACK_SCENERY`. For changing scenery, supply `course.legs` with increasing end fractions `to` through 1. Each leg names a `set` (basalt, caldera, delta, beacons, station, needles, mesas, fjord, glacier, harbour, sakura, karst, rampart, quais, butte, canals, lagoon, maples, locks, gorge, temples, blacksand, skogar, waikiki, napali, lavafield, heads, bondi, harbourside, bryggen, geiranger or rorbuer), a boolean `plants` and four `land` colors (low, mid, high, rock). Use the local `leg` helper. The original two courses use engine-defined legs.
- Run `node --test tests/sprint-expansion-content.test.mjs` to check lengths, scenery, pickup spacing, profiles and trial targets.

All boats start at zero boost. Only track pickups fill the meter. Driving never earns boost. Show rocket form whenever the meter is above zero.

## Sound direction and ElevenLabs copy

Edit the named exports in `src/content/tracks.js`. The `SOUND` object groups the six data exports for validation. Pass trusted catalog arrays separately so missing and obsolete IDs both fail.

```js
import { TRACKS, SPRINTS, SOUND } from './src/content/tracks.js'
import { RIVALS } from './src/content/rivals.js'
import { validateSound } from './src/content/schema.js'

const { errors } = validateSound(SOUND, [...TRACKS, ...SPRINTS], RIVALS)
if (errors.length) throw new Error(errors.join('\n'))
```

Give each circuit and sprint ID a `TRACK_SOUND` entry with distinct `ambience` and instrumental `music` loop directions. Use `soundForTrack(track)` for playback selection. Unknown IDs use `DEFAULT_SOUND`. Treat returned profiles as read-only.

Use `ANNOUNCER_VOICE` and `RIVAL_VOICES[rival.id]` as performance notes. Record each string in `ANNOUNCER_LINES` separately. For rivals use the existing `rival.lines.intro`, `win` and `lose` from the driver's perspective.

| Key | When to play |
| --- | --- |
| countdown | Play all four in order, one per cue from three through go |
| boost | On boost activation |
| bigAir | Once per qualifying jump |
| rivalBeaten | When a player finishes ahead of the rival, regardless of overall place |
| finalLap | Entering the last circuit lap |
| finalStretch | Approaching the sprint finish |
| win | Finishing first |

Outside the countdown, choose one variant per event. Avoid overlapping speech. Big air never awards boost. Start at zero, refill only from pickups and show rocket form whenever the meter is positive.

Each `SOUND_MIX` category carries a suggested linear `gain` from 0 (silent) to 1 (unity) and nonblank `guidance`. Match source loudness before applying gains. Check speech and warning clarity in split-screen. Run `node --test tests/sound-content.test.mjs` after changes.
