# Audio assets to generate

For Lando. The v0.17 sound engine is finished and every slot below is wired up. Until a slot has a clip the game plays a stand-in made in code. The exceptions are ambience and new speech, which stay silent until recorded.

**Nothing here has been generated and no credits have been spent.** Order of work: check the cost of batch 1, get Taylor's OK, generate batch 1 only, put it in the game, let Taylor listen, and only then do batch 2.

Already recorded and kept: the Suno music and results sting, and 20 announcer lines (ElevenLabs, voice "Unstoppable John"). They are not on this list. Everything else in the game was synthesised before v0.17: engines, water, rockets, crashes, pickups, warnings, weather, traffic, transformations and menus. That is the part that sounds artificial.

## Batch 1: the test batch (9 clips)

One race on Mango Bay (rules that keep the rival in) can show all of it: engine and water from the start, boost at the first canister, landings off the ramp and the fall, "Rival beaten!" if Nia Bell loses.

ElevenLabs sound effects. Set the duration and the loop switch as shown, prompt influence 0.5 as in Fare Frenzy batch 1:

| Slot = file name | Length | Loop | Prompt |
|---|---|---|---|
| `engine-low` | 8 s | on | Big offshore powerboat V8 inboard engine holding one steady speed at 3000 rpm, deep throaty exhaust burble, dry close recording from the stern, constant pitch and volume, no revving, no water. No music, no speech. |
| `hull-water` | 8 s | on | Water rushing fast along the hull of a planing speedboat, steady wash with fine spray and soft irregular slaps, recorded at the waterline, constant volume, no engine, no wind. No music, no speech. |
| `boost-start` | 1.5 s | off | Rocket booster igniting on a speedboat: a hard punch, fuel catching with a crackle, then a fast rising whoosh of flame. Starts instantly. No music, no speech. |
| `boost-loop` | 5 s | on | Rocket motor burning steadily, roaring jet of flame with a deep chest rumble and light crackle, constant volume, no ignition, no fade. No music, no speech. |
| `land` | 1.2 s | off | Speedboat hull slapping down hard on water after a jump, solid fibreglass thud and a sharp burst of spray falling back. Starts instantly. No music, no speech. |
| `splashdown` | 2.5 s | off | Heavy powerboat plunging into the pool below a waterfall, huge deep impact, a wall of water thrown up and raining back down. Starts instantly. No music, no speech. |
| `ambience-mango-bay` | 20 s | on | Reef fizz close by, palm leaves rustling and gulls far across the lagoon. Natural outdoor recording, constant volume, no boats, no engines. No music, no speech. |

ElevenLabs speech, voice **Unstoppable John** (`lXyLz3Gu0YqdG8RfvIyZ`), the voice of the lines already in the game. Same model and settings as those, if they are still in the history:

| Slot = file name | Line | Direction |
|---|---|---|
| `voice-boost_2` | "Light it up!" | Quick and bright, under 1.5 s. A second take beside "Boost ready!", picked at random. |
| `voice-rival-beaten` | "Rival beaten!" | Big and delighted, under 2 s. New: nothing was said here before. |

For the cost: 7 sound effects, 46.2 s in all, and 25 characters of speech. One sound effect request returned four versions in Fare Frenzy, so check how the plan counts that before asking Taylor.

What to listen for:
- Is it still one engine from idle to full boost? The game plays `engine-low` at about 0.6 to 1.9 times its speed, and it does all the work until `engine-high` exists.
- Do water and rocket sit under the engine, and voices and pickups above all three? With 2 to 4 players too.
- Is any of it tiring after three races?

## How to add clips

1. Save each clip under its slot name, in one folder outside the repo: `engine-low.mp3`, `land.wav`. MP3, WAV, OGG, FLAC and M4A all work; take WAV if offered.
2. Run `node tools/build-audio.mjs <folder>`. It sets the loudness, trims silence off the front of short sounds and speech, and writes base64 text files plus `index.json` into `assets/audio/`. It refuses names that are not slots. `--dry` only shows the sizes.
3. Reload the game. To go back to the stand-in: `node tools/build-audio.mjs --remove land`.
4. On release, bump `VERSION` as always. Clips made with the tool carry their own version, so installed copies fetch a new take without `AUDIO_VERSION`.

To try a clip without building anything, drop the file on the game window. It plays in its slot until you reload. Dropped files are not levelled, so judge the sound there and the volume after a build. To compare with the stand-ins, open the game with `?sounds=synth`.

Good to know:
- Another take of a short sound or a spoken line: add `_2` to `_9` to the name (`land_2.wav`). The game picks one at random. Loops and ambience take one file each. The underscore matters: `voice-finish-2` is second place.
- Loops: the game crossfades the join itself, so a loop only has to be steady from start to end, with no fade in or out.
- The levels are set so that a clip lands as loud as the stand-in it replaces. Too loud or quiet anyway: put `clips.json` in the folder, `{ "land": { "gain": 0.8 } }`, and build again.
- Size: about 16 KB of text per second of effects and speech, 11 KB per second of ambience.
- Public repo: no brand names, no imitation of real people or recordings. Check that the plan the clips are made on allows use in a published game.

## Batch 2: everything else

Only after Taylor has approved batch 1.

### Loops (ElevenLabs sound effects, loop on)

| Slot = file name | Length | Prompt |
|---|---|---|
| `engine-high` | 8 s | Racing powerboat engine at full throttle holding one steady speed at 7000 rpm, hard bright howl with a metallic edge, dry close recording, constant pitch and volume, no gear changes, no water. No music, no speech. |
| `draft-loop` | 5 s | Fast air rushing through a narrow gap, hollow steady slipstream roar, smooth and constant, no whistle, no gusts. No music, no speech. |
| `rain` | 10 s | Heavy rain falling on open water, dense even patter, constant volume, no thunder, no wind. No music, no speech. |
| `wind` | 10 s | Strong storm wind over open sea, low steady howl, no whistling, no rain, no waves. No music, no speech. |
| `traffic-police` | 8 s | Police patrol boat with a wailing siren over a racing outboard engine, wail repeating evenly, close, constant volume. No music, no speech. |
| `traffic-tour` | 8 s | Old harbour tour boat diesel engine chugging slowly, heavy low thump with water churning at the propeller, constant pace. No music, no speech. |
| `traffic-creature` | 8 s | Giant sea creature breathing slowly underwater, deep wet rumbling breaths with bubbles, dark and huge. No music, no speech. |
| `traffic-pool` | 8 s | Huge whirlpool turning, deep sucking water roar with a slow swirl, constant volume. No music, no speech. |

Engines must hold **one steady speed**. The game does the revving.

### Ambience (ElevenLabs sound effects, loop on)

The first sentence is the content's own direction (`TRACK_SOUND` in `src/content/tracks.js`). `ambience-default` is for random and editor tracks.

| Slot = file name | Length | Prompt |
|---|---|---|
| `ambience-blue-rift` | 20 s | Low ice groans roll down the fjord over a steady wash of cold surf. Natural outdoor recording, constant volume, no boats, no engines. No music, no speech. |
| `ambience-ion-quay` | 20 s | Electric crane motors, chain chatter and water slapping hollow ferry ramps. Natural outdoor recording, constant volume, no boats, no engines. No music, no speech. |
| `ambience-squall-line` | 20 s | Wide ocean roar with gusts of fine spray and distant rolling thunder. Natural outdoor recording, constant volume, no boats, no engines. No music, no speech. |
| `ambience-copper-cut` | 20 s | Dry wind whistles over sandstone as spillway hiss echoes off the walls. Natural outdoor recording, constant volume, no boats, no engines. No music, no speech. |
| `ambience-tokyo-daybreak` | 20 s | Early trains clack across the arches above gentle harbor ripples. Natural outdoor recording, constant volume, no boats, no engines. No music, no speech. |
| `ambience-ember-falls` | 20 s | Twin cascades rumble through basalt with a fine crackle of drifting mist. Natural outdoor recording, constant volume, no boats, no engines. No music, no speech. |
| `ambience-polar-relay` | 20 s | Thin wind sings between ice spires above a faint relay transformer hum. Natural outdoor recording, constant volume, no boats, no engines. No music, no speech. |
| `ambience-pearl-lagoon` | 20 s | Reef surf rolls under the dry rustle of palm fans and distant tern calls. Natural outdoor recording, constant volume, no boats, no engines. No music, no speech. |
| `ambience-neon-strait` | 20 s | Container chains clink against a low wash of midnight ferry engines. Natural outdoor recording, constant volume, no boats, no engines. No music, no speech. |
| `ambience-ember-traverse` | 20 s | Steam hisses in pulses over the deep roar of two distant falls. Natural outdoor recording, constant volume, no boats, no engines. No music, no speech. |
| `ambience-polar-passage` | 20 s | Long ice cracks echo across the channel above the churn of an icebreaker. Natural outdoor recording, constant volume, no boats, no engines. No music, no speech. |
| `ambience-hoover-run` | 20 s | Hot wind hums along canyon walls over the far thunder of a spillway. Natural outdoor recording, constant volume, no boats, no engines. No music, no speech. |
| `ambience-glacier-bay` | 20 s | Ice cracks and booms across still water while gulls circle a cold inlet. Natural outdoor recording, constant volume, no boats, no engines. No music, no speech. |
| `ambience-fuji-bay` | 20 s | Harbour bells fade into a light breeze through cherry trees and small waves. Natural outdoor recording, constant volume, no boats, no engines. No music, no speech. |
| `ambience-dragon-wall` | 20 s | River mist drips from stone while bamboo creaks and a distant gong settles. Natural outdoor recording, constant volume, no boats, no engines. No music, no speech. |
| `ambience-seine-royale` | 20 s | Quay water laps old stone under faint cafe chatter and one far church bell. Natural outdoor recording, constant volume, no boats, no engines. No music, no speech. |
| `ambience-canal-grande` | 20 s | Ripples slap mooring poles in a narrow canal as pigeons flutter overhead. Natural outdoor recording, constant volume, no boats, no engines. No music, no speech. |
| `ambience-niagara-plunge` | 20 s | A vast waterfall roars behind dry leaves and the groan of steel lock gates. Natural outdoor recording, constant volume, no boats, no engines. No music, no speech. |
| `ambience-grand-canyon` | 20 s | Canyon wrens call down tall stone walls above a muffled stretch of rapids. Natural outdoor recording, constant volume, no boats, no engines. No music, no speech. |
| `ambience-black-sand` | 20 s | Cold surf drags over black pebbles below a tall waterfall and a few terns. Natural outdoor recording, constant volume, no boats, no engines. No music, no speech. |
| `ambience-kilauea-coast` | 20 s | Long surf breaks on a beach while palms rustle and lava hisses far along the shore. Natural outdoor recording, constant volume, no boats, no engines. No music, no speech. |
| `ambience-sydney-harbour` | 20 s | Harbour ripples slap a timber wharf as halyards clink and magpies warble. Natural outdoor recording, constant volume, no boats, no engines. No music, no speech. |
| `ambience-geiranger-run` | 20 s | Thin waterfalls hiss down a deep valley behind creaking boats and distant goat bells. Natural outdoor recording, constant volume, no boats, no engines. No music, no speech. |
| `ambience-default` | 20 s | Open water lapping in a soft breeze. Natural outdoor recording, constant volume, no boats, no engines. No music, no speech. |

### Short sounds (ElevenLabs sound effects, loop off)

ElevenLabs makes nothing under 0.5 s.

| Slot = file name | Length | Prompt |
|---|---|---|
| `plunge` | 2 s | Boat tipping over the edge of a tall waterfall, sudden drop, air rushing past faster and faster, no splash at the end. No music, no speech. |
| `hit` | 0.8 s | Fibreglass boat hull knocking hard against a rock wall, sharp crack and short rattle. Starts instantly. No music, no speech. |
| `smash` | 1.5 s | Speedboat bursting through a wooden barrier, thick planks snapping and splinters scattering onto water. Starts instantly. No music, no speech. |
| `jump` | 0.8 s | Pneumatic piston kick launching a boat upwards, tight thump and a short upward rush of air. Starts instantly. No music, no speech. |
| `draft` | 0.8 s | Short smooth whoosh of air pulling in and locking on, rising, soft. No music, no speech. |
| `launch` | 1.2 s | Perfect race start: powerboat engine surging, burst of water from the propeller, quick bright accent at the front. Starts instantly. No music, no speech. |
| `pickup` | 0.6 s | Glassy energy canister collected in an arcade game, quick suck of air then a bright rising chime, clean and short. No music, no speech. |
| `pickup-red` | 1 s | Large power canister collected in an arcade game, deep thump, suck of air, then a rich rising shimmer, bigger and heavier than a normal pickup. No music, no speech. |
| `ring` | 0.8 s | One single clear glass chime note, E5, bright attack, short clean ring, no melody. No music, no speech. |
| `ring-miss` | 0.5 s | Dull hollow wooden double knock, low, short, dry. No music, no speech. |
| `eye` | 1.5 s | Magical discovery sound, airy sparkling run of small bells rising into a held shimmer. No music, no speech. |
| `activate` | 1.5 s | Two-note electronic confirm, then a heavy steel sluice gate unlocking and starting to grind open. No music, no speech. |
| `checkpoint` | 0.7 s | Clean arcade checkpoint sound, quick rush of air and two rising bell notes. No music, no speech. |
| `checkpoint-missed` | 0.7 s | Arcade failure buzz, two short falling low notes, firm but not harsh. No music, no speech. |
| `lap` | 1 s | Short race lap signal, three quick rising bright brass and bell notes. No music, no speech. |
| `finish` | 2 s | Triumphant race finish hit, short brass fanfare of four rising notes with a cymbal swell, ends cleanly. No drums loop. No music, no speech. |
| `rival` | 3 s | Boss challenger reveal, three slow deep heartbeat drums under a rising dark brass swell, ends on a hit. No music, no speech. |
| `rival-down` | 2 s | Boss defeated flourish, four quick rising heroic brass notes with a glittering tail. No music, no speech. |
| `pool-warn` | 1.2 s | Ominous underwater gurgle, big bubbles rising in deep water, a warning. No music, no speech. |
| `pool-caught` | 1.3 s | Boat dragged into a whirlpool, strong sucking water pull going down in pitch, hull groaning. No music, no speech. |
| `pool-out` | 0.8 s | Boat popping free of a whirlpool, wet pop and an upward rush of water and air. No music, no speech. |
| `pool-free` | 0.8 s | Swirling water letting go, soft falling wash, short. No music, no speech. |
| `wave-horn` | 1.5 s | Industrial warning klaxon on a dock machine, two short blasts, then hydraulics winding up. No music, no speech. |
| `wave-slam` | 1.5 s | Giant steel paddle slamming into the sea and pushing up a wave, deep boom and heavy water surge. Starts instantly. No music, no speech. |
| `surf` | 1 s | Boat lifted by a fast wave, smooth upward surge of water with a light bright shimmer. No music, no speech. |
| `hail-police` | 1 s | Two short police siren whoops, close and urgent. No music, no speech. |
| `hail-tour` | 1.8 s | Large ship horn, one short blast then one long blast, deep and warm. No music, no speech. |
| `hail-creature` | 2 s | Enormous sea monster roar rising from under the water, deep guttural and wet, distant echo. No music, no speech. |
| `weather-foul` | 2 s | Storm warning, low distant foghorn falling in pitch with a far rumble of thunder. No music, no speech. |
| `weather-fair` | 1.5 s | Weather clearing, two soft warm rising bell notes, calm. No music, no speech. |
| `gust` | 2.5 s | One strong gust of sea wind rising, passing and fading. No music, no speech. |
| `thunder` | 3.5 s | Single close thunder crack followed by a long deep rolling rumble, no rain. Starts instantly. No music, no speech. |
| `machine-hydraulic` | 1.5 s | Strong hydraulic arm extending on a machine, smooth powerful servo whine rising slightly, dry and close, no clunk at the end. No music, no speech. |
| `machine-ratchet` | 1.5 s | Fast metal ratchet and gear teeth clicking evenly, driven by a small motor, dry and close, no clunk at the end. No music, no speech. |
| `machine-vent` | 1.5 s | Steel vents sliding open with a pressurised steam hiss, dry and close, no clunk at the end. No music, no speech. |
| `machine-lock` | 0.6 s | Heavy steel part locking into place, one deep solid metallic clunk with a short ring. Starts instantly. No music, no speech. |
| `machine-turbine` | 1.5 s | Jet turbine spooling up fast to a bright powerful whine. No music, no speech. |
| `machine-diesel` | 1.5 s | Big old marine diesel coughing three times and catching with a deep rumble. No music, no speech. |
| `machine-back` | 1.2 s | Hydraulic arm folding away, servo whine falling in pitch, air bleeding off, soft. No music, no speech. |
| `machine-shut` | 0.6 s | Metal hatch closing with a soft low thud and small click. Starts instantly. No music, no speech. |
| `menu-move` | 0.5 s | Tiny soft water drop at the very start, then silence. No music, no speech. |
| `menu-ok` | 0.5 s | Clean water drop with a small bright glassy tap at the very start, confident, then silence. No music, no speech. |
| `menu-back` | 0.5 s | Low soft water plop, falling pitch, at the very start, then silence. No music, no speech. |

- `ring` is one note on purpose: the game tunes it upwards as the streak grows.
- The `machine-` sounds are shared by all boats. The game tunes them by part, stage and weight, and cuts motors off when the part locks. That replaces 11 separate motors made in code, so if boats end up sounding too alike, leave those slots empty.
- `land`, `hit` and `pickup` repeat most and are worth a second and third take (`_2`, `_3`). They are not counted below.

### Announcer (ElevenLabs speech, Unstoppable John, `lXyLz3Gu0YqdG8RfvIyZ`)

The lines are the content's (`ANNOUNCER_LINES`). Names ending in `_2` or `_3` are extra takes beside a line the game already has.

| Slot = file name | Line |
|---|---|
| `voice-boost_3` | "Boost on!" |
| `voice-big-air_2` | "Look at that hang time!" |
| `voice-rival-beaten_2` | "You beat the local!" |
| `voice-final-lap_2` | "One lap to go!" |
| `voice-final-stretch` | "Final stretch!" |
| `voice-final-stretch_2` | "Take it home!" |
| `voice-finish-1_2` | "You win!" |
| `voice-finish-1_3` | "First across the line!" |

### Rivals (ElevenLabs speech)

One voice each, not Unstoppable John: pick stock or designed voices that fit the direction. The words appear on screen too (`RIVALS`), so keep them exact. `intro` plays on the card before the race and is cut off when the countdown starts, so keep it under 3 s. `win` (the rival won) and `lose` play over the results.

| Rival | Direction |
|---|---|
| Nia Bell | Warm, carrying ferry call. Smile through the punch line like a regular is boarding. |
| Oren Pike | Low gravelly rumble. Take a long beat before the last word, quietly amused. |
| Kit Tran | Bright and breathless. Clip the ends of phrases like the clock is still running. |
| Alma Reyes | Level, clear radio voice. Count each light carefully and soften into praise. |
| Bram Holt | Booming chest voice with a chuckle just under the words. Punch the verbs. |
| Emi Mori | Light, precise alto. Keep a strict pulse and let the final syllable ring. |

| Slot = file name | Voice | Line |
|---|---|---|
| `voice-rival-nia-bell-intro` | Nia Bell | "Last ferry out! Watch your toes." |
| `voice-rival-nia-bell-win` | Nia Bell | "Didn’t spill a drop." |
| `voice-rival-nia-bell-lose` | Nia Bell | "You get the keys. I get a seat by the window." |
| `voice-rival-oren-pike-intro` | Oren Pike | "I drilled here in winter. That ice goes down a mile." |
| `voice-rival-oren-pike-win` | Oren Pike | "Plenty of room behind me." |
| `voice-rival-oren-pike-lose` | Oren Pike | "You found a seam I missed. Keep the rig." |
| `voice-rival-kit-tran-intro` | Kit Tran | "Sign here. I’ll fill in the time later." |
| `voice-rival-kit-tran-win` | Kit Tran | "Thirty seconds to spare. Want a receipt?" |
| `voice-rival-kit-tran-lose` | Kit Tran | "You take the next delivery. I need a nap." |
| `voice-rival-alma-reyes-intro` | Alma Reyes | "If a light goes out, tell me which one." |
| `voice-rival-alma-reyes-win` | Alma Reyes | "All lights accounted for. Even yours." |
| `voice-rival-alma-reyes-lose` | Alma Reyes | "Nice work. Take the dawn patrol tomorrow?" |
| `voice-rival-bram-holt-intro` | Bram Holt | "Built that bridge. Bet I can beat you under it." |
| `voice-rival-bram-holt-win` | Bram Holt | "Still got time for lunch." |
| `voice-rival-bram-holt-lose` | Bram Holt | "You rattled a weld loose. Here, take my torch." |
| `voice-rival-emi-mori-intro` | Emi Mori | "Two taps on the deck. That’s your cue." |
| `voice-rival-emi-mori-win` | Emi Mori | "You came in a beat late." |
| `voice-rival-emi-mori-lose` | Emi Mori | "I heard you go by. Beautiful timing." |

### Music (Suno, optional)

Not part of the ElevenLabs batches. The sprints and random tracks have no recordings. Since v0.23 they play scores written in code (`src/engine/score.js`), one each. A recording in the slot replaces its score. Prompts: `docs/SOUNDTRACK.md`. The slots are `race-ember-falls`, `race-polar-relay`, `race-pearl-lagoon`, `race-neon-strait`, `race-ember-traverse`, `race-polar-passage` and `race-default`, each with an optional `-final`. Directions: `TRACK_SOUND`; how to cut them: ENGINE-NOTES.md, "Audio assets".

## Not on the list

The start horns, the podium fanfare and the `voice-3` spelling of the count stay as they are: the recorded countdown and results sting always play instead.

## Count

| | Sound effects | Seconds | Spoken lines | Characters | Clips |
|---|---|---|---|---|---|
| Batch 1 | 7 | 46.2 | 2 | 25 | 9 |
| Batch 2 | 59 | 281.2 | 26 | 789 | 85 |
