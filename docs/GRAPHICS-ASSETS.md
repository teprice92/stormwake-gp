# Graphics assets to generate

For Lando. The v0.18 engine draws every boat, rock and patch of foam in code, and has a slot where a generated model or texture can take over. An empty slot is not an error: the code draws its own.

**Batch 1 (Skipper, rock) shipped its files in v0.21.0. Batch 2, the other nine fleet boats plus ground and foam, is wired in on the `batch2-fleet` branch as v0.22.0 and waits for Taylor's word to ship.** The six rival boats have not been generated. What batch 2 needed is under "Batch 2 as built" at the end.

## The slots

| Slot = file name | What it replaces | File |
|---|---|---|
| `boat-<id>` | The hull, cockpit, wing and stock engines of one boat | `.glb` |
| `tile-rock` | Grain on cliffs, boulders and mesas | `.jpg`, `.png` or `.webp` |
| `tile-ground` | Grain on sand, soil and grass | same |
| `tile-foam` | Wakes, surf and whitecaps. Spray in the air keeps the soft billows made in code | same |

What a boat model takes over, and what stays ours:

- **Stays:** the rocket form with all its moving parts, the flames, spray, wake, hitbox and handling. A model changes looks only, so times and ghosts still compare.
- **Goes:** everything painted by the code. That includes the race number, the boat's name and **the PLAYER 1 board on the wing**, which helps people find themselves in split-screen. Rival boats also lose their neon tubes.
- **Paint shop:** a boat in a bought paint keeps the hull drawn in code, because a generated model could not show the paint.

## Batch 1: the test batch (1 boat, 1 texture)

Skipper, because it is the default boat and everyone sees it. Six generations: 4 pictures of the boat, 1 model, 1 rock texture.

### Step 1: four pictures of the boat

Image model `auto`, 4:3, resolution 2k, PNG, opaque background, one picture each. Attach the matching file from `docs/` as a reference image, and from picture 2 on also attach finished picture 1. They are renders of the boat in the game, so proportions come out right.

| Picture | Attach | Prompt |
|---|---|---|
| 1 front | `skipper-ref-front.png` | Concept render of the powerboat in the reference image, redesigned as a premium arcade racing game hero vehicle. Keep the same camera angle, twin catamaran hulls, proportions, bubble cockpit, high rear wing and two outboard engines. Orange hull #ff592e with cream stripes #fff3cb, black carbon fibre underside and wing struts. Add crisp panel gaps, air intakes, bolts, layered bodywork and machined metal engines. No driver. No text, no numbers, no logos anywhere. Whole boat in frame, not cropped. Flat even studio light, no shadows, no reflections of a room, plain light grey background, no water. |
| 2 side | `skipper-ref-side.png`, picture 1 | The exact same boat as in the second image, same design, colours and details, seen exactly from the side as in the first image, bow to the right, camera level with the hull. No perspective distortion. No text, no numbers, no logos. Whole boat in frame. Flat even studio light, no shadows, plain light grey background, no water. |
| 3 back | `skipper-ref-back.png`, picture 1 | The exact same boat as in the second image, same design, colours and details, seen exactly from behind as in the first image, camera level with the hull. The wing's rear face is plain black. No text, no numbers, no logos. Whole boat in frame. Flat even studio light, no shadows, plain light grey background, no water. |
| 4 top | `skipper-ref-top.png`, picture 1 | The exact same boat as in the second image, same design, colours and details, seen exactly from above as in the first image, bow to the right. No text, no numbers, no logos. Whole boat in frame. Flat even studio light, no shadows, plain light grey background, no water. |

Stop here if the four do not show the same boat. Redoing a picture is cheap, a model built from pictures that disagree is wasted.

### Step 2: the model

| Setting | Value |
|---|---|
| Model | Multi-Image to 3D (`multi_image_to_3d`, Meshy) |
| Images | the four pictures, front first |
| `should_texture`, `enable_pbr` | on |
| `should_remesh`, `topology` | on, `triangle` |
| `target_polycount` | 18000 |
| `symmetry_mode` | `on` |
| Rigging, animation, pose | off |
| `texture_prompt` | Glossy orange #ff592e racing boat paint with cream #fff3cb stripes, black carbon fibre below the waterline and on the wing struts, dark tinted cockpit glass, brushed metal engine parts. Clean, factory new, no dirt, no text, no numbers, no baked shadows or highlights. |

Not `auto` with several views: that route makes at least 40,000 faces, and the slot takes 25,000. If Multi-Image is not offered, use Meshy T2.5 Image to 3D (`meshy_t2_5_image_to_3d`) with picture 1 alone, `target_polycount` 18000, `enable_pbr` on, and the same texture prompt.

Save as `boat-skipper.glb`.

### Step 3: the rock texture

Image model `auto`, 1:1, resolution 1k, PNG, no reference:

> Seamless tileable texture of weathered sea cliff rock, photographed straight on, filling the whole frame. Horizontal layers with fine vertical cracks and small chips, even detail everywhere, no single feature that stands out. Greyscale, medium contrast, flat overcast light, no shadows, no moss, no water, no sky, no text.

Save as `tile-rock.png`.

### Specs

| | Boat | Tile |
|---|---|---|
| Format | GLB 2.0, everything embedded, no Draco, Meshopt or KTX2 | JPG, PNG or WebP |
| Most | 25,000 triangles, 3 MB, textures 2048 px | 1024 x 1024 px, 1 MB, square, a power of two |
| Aim for | 18,000 triangles, under 1 MB, textures 1024 px | 1024 px JPG, under 400 KB |
| Colour | as painted | only brightness is used, and it must average mid grey |
| One repeat covers | | rock 14 m, ground 11 m, foam 12 m and again at 4 m |

Skipper measures 7.94 m long, 3.04 m wide and 2.87 m high with wing and propellers. Units do not matter: the game scales a model to the length of the hull it replaces, never stretches it unless told to (`narrow`), and shrinks one that is more than 12% too wide. So the **proportions** matter: about 2.6 times as long as wide. The rocket engines unfold 0.98 m left and right of the middle at the stern, 0.76 m above the water, so the stock outboards should sit there too.

### What to check

In the generator, before downloading:
- Two separate hulls with open space between them, not a filled block.
- Both sides the same, wing straight, engines not melted together, no leftover letters.

In the game (`?race=1&track=mango-bay&boat=skipper`, then the same with `&models=code` for the boat drawn in code):
1. Bow forwards, sitting in the water like the others, not floating or sunk.
2. Pick up a canister. Do the rocket engines and foils grow out of the boat, or poke through it or hang beside it?
3. From behind at race speed. This is the view people play in, so does it still beat the boat drawn in code there?
4. Next to the other nine boats. Does it belong to the same game? One detailed boat can make the rest look worse.
5. 2 and 4 players. Can you find your own boat without the PLAYER board? If not, tell the engine session: a name plate over the model is a small job.
6. A phone: does it still load quickly and run smoothly?
7. Rock: cliffs on Copper Cut and Blue Rift, near and far. Visible repeats, seams, or darker than before?

## How to add files

1. Put the raw files in a folder outside the repo, say `raw/`.
2. Shrink the boat. Generators hand over far more than a web game can use (a 28 MB test file came out at 0.6 MB):

       npx @gltf-transform/cli optimize raw/boat-skipper.glb out/boat-skipper.glb --compress false --texture-compress webp --texture-size 1024 --simplify false

   Still over 25,000 triangles? Leave out `--simplify false` and add `--simplify-ratio 0.6 --simplify-error 0.01`. Look closely at the edges afterwards.
3. Make the tile grey and level. `YAVG` is the average brightness and should print 120 to 135:

       ffmpeg -i raw/tile-rock.png -vf "scale=1024:1024,format=gray,eq=brightness=0,signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=-" -frames:v 1 -update 1 -q:v 3 out/tile-rock.jpg

   Too dark or bright: set `brightness` to (128 - YAVG) / 255 and run it again. `tile-foam` should average 130 to 150: use a gamma curve instead of `brightness`, so that the holes stay dark (batch 2 took `out = 255 * (in / 255) ^ 0.617`).
4. Tell the game which way the boat points, in `out/models.json`: `{ "boat-skipper": { "turn": -90 } }`. The bow must end up along +Z. Bow along +X: -90, along -X: 90, along -Z: 180, already along +Z: leave it out. Optional: `size` (0.5 to 1.5) and `lift` in metres (-1 to 1), for a boat that is too small or sits too deep, and `narrow` (0.5 to 1) for one that came out too wide: it multiplies the width only, before the boat is measured. `board`, `[width, y, z]` in metres on the boat as raced, hangs the racer's name on the wing.
5. `node tools/build-models.mjs out --dry` checks everything against the limits. Without `--dry` it writes base64 text and `index.json` into `assets/models/`. If any file is refused, nothing is written.
6. Reload the game. To go back: `node tools/build-models.mjs --remove boat-skipper`.
7. On release, bump `VERSION` as always.

Good to know:
- All listed models are fetched when the game starts, and nothing waits for them. A boat built before its model has arrived keeps the hull drawn in code until the next race. 16 boats at 1 MB are about 21 MB of text, one more reason to stay small.
- Generated boats have no lighter version for the distance. That is why they get 18,000 triangles and not 25,000.
- Public repo: no brand names or real boats in prompts. Check that the plan the files are made on allows use in a published game.

## Batch 2: everything else

Only after Taylor has approved batch 1. If the test boat does not beat the one drawn in code, the honest answer is to do the tiles and skip the boats.

### Boats

Same steps and settings as Skipper: 4 pictures and 1 model each. An engine session renders the four reference views of each boat first. In the prompt for picture 1, swap the second and third sentence for the two columns below. Do all ten fleet boats or none: a mix will show.

| Slot = file name | Length x width x height, m | Shape | Colours |
|---|---|---|---|
| `boat-needle` | 9.02 x 2.03 x 3.10 | Keep the long slender single hull, wedge canopy, rear wing and one outboard engine. | Sea green hull #04d6ac, navy #102546 wave stripes |
| `boat-halide` | 8.37 x 3.98 x 2.64 | Keep the flat wide hydroplane with two front sponsons, wedge canopy and one big open turbine. | White hull #efefff, violet blue #4635fe stripes |
| `boat-ballast` | 7.99 x 2.82 x 3.19 | Keep the heavy offshore single hull, enclosed cab with roof lights, rails and upright exhaust stacks. | Dark slate hull #273142, yellow #ffbf13 checks |
| `boat-afterglow` | 7.98 x 2.89 x 2.87 | Keep the sleek twin hulls, bubble cockpit, low ducktail wing and two outboard engines. | Purple hull #921fdb, coral pink #ff7192 wave stripes |
| `boat-mayfly` | 7.36 x 3.23 x 2.66 | Keep the small light hydroplane, bubble cockpit, twin turbines and thin feelers at the bow. | Lime hull #bcff24, dark teal #003d52 checks |
| `boat-salt-shaker` | 8.28 x 3.32 x 2.89 | Keep the heavy twin hulls, enclosed cab with roof lights, hoop over the stern and two outboard engines. | Off-white hull #eee8d6, red #cb3823 stripes |
| `boat-sidewinder` | 8.07 x 2.18 x 3.10 | Keep the narrow single hull, bubble cockpit, two curved fangs at the bow, rear wing and one outboard engine. | Rust hull #b54418, pale mint #83ffe2 flames |
| `boat-pocket-comet` | 7.20 x 3.16 x 2.68 | Keep the short tiny hydroplane, wedge canopy and one oversized turbine. | Midnight purple hull #261344, pale gold #ffda68 flames |
| `boat-tug-life` | 7.44 x 3.36 x 3.38 | Keep the chunky harbour tug, upright wheelhouse, black rubber bow fender and tyres along the sides. | Deep green hull #00665d, sand #ffae65 wave stripes |

Rivals, last and only if the fleet worked, since they lose their neon tubes:

| Slot = file name | Length x width x height, m | Hull | Colours |
|---|---|---|---|
| `boat-day-ticket` | 8.62 x 3.24 x 2.89 | catamaran ferry | #006257, #ff7570 |
| `boat-deep-sample` | 8.13 x 3.03 x 3.23 | single hull drilling rig | #293e65, #63ffde |
| `boat-rush-fee` | 7.75 x 4.61 x 2.65 | hydroplane courier | #65149b, #eaff38 |
| `boat-lampwick` | 9.75 x 3.97 x 3.21 | single hull patrol boat | #b83319, #fff28a |
| `boat-hot-rivet` | 7.92 x 5.35 x 3.03 | catamaran forge | #342637, #ff941b |
| `boat-coda` | 9.49 x 5.30 x 2.64 | hydroplane | #230f37, #ff528e |

### Tiles

Same settings as the rock.

| Slot = file name | Prompt |
|---|---|
| `tile-ground` | Seamless tileable texture of coarse sand and dry soil with scattered pebbles and short sparse grass, photographed from straight above, filling the whole frame. Even detail everywhere, no single feature that stands out. Greyscale, medium contrast, flat overcast light, no shadows, no footprints, no text. |
| `tile-foam` | Seamless tileable texture of sea foam seen from straight above: a lacy web of white bubble walls around dark round holes of many sizes, with fine grain. Pure white web on black, high contrast, greyscale, even density everywhere, flat light, no waves, no shore, no colour, no text. |

## Count

| | Pictures | Models | Files in the game |
|---|---|---|---|
| Batch 1 | 5 | 1 | 2 |
| Batch 2, fleet and tiles | 38 | 9 | 11 |
| Batch 2, rivals | 24 | 6 | 6 |

One take each, retries not included. Prices are not listed because they depend on the plan: ask Higgsfield for a quote on batch 1 and show Taylor that number.

## Batch 2 as built (v0.22.0)

Raw files, repair scripts and job logs are outside the repo, in `stormwake-higgsfield/batch2/`. Every boat had its bow along -X, so `turn` is 90 for all, and none needed `size` or `lift`. All were shrunk with the command above: 1024 px WebP maps, no simplifying.

| Slot | GLB | Triangles | `narrow` | In the game, L x W x H, m | Hull drawn in code |
|---|---|---|---|---|---|
| `boat-needle` | 853 KB | 18,000 | none, in the file | 9.02 x 2.03 x 3.17 | 9.02 x 2.03 x 3.10 |
| `boat-halide` | 1087 KB | 19,000 | 0.844 | 8.37 x 3.98 x 3.15 | 8.37 x 3.98 x 2.64 |
| `boat-ballast` | 1020 KB | 18,000 | 0.831 | 7.99 x 2.82 x 3.18 | 7.99 x 2.82 x 3.19 |
| `boat-afterglow` | 911 KB | 18,000 | | 7.98 x 3.20 x 2.69 | 7.98 x 2.89 x 2.87 |
| `boat-mayfly` | 1058 KB | 18,000 | | 7.36 x 3.22 x 2.77 | 7.36 x 3.23 x 2.66 |
| `boat-salt-shaker` | 967 KB | 18,000 | | 8.28 x 3.48 x 3.08 | 8.28 x 3.32 x 2.89 |
| `boat-sidewinder` | 920 KB | 18,624 | 0.848 | 8.07 x 2.18 x 3.18 | 8.07 x 2.18 x 3.10 |
| `boat-pocket-comet` | 1141 KB | 18,000 | | 7.20 x 3.14 x 2.75 | 7.20 x 3.16 x 2.68 |
| `boat-tug-life` | 971 KB | 18,000 | | 7.44 x 3.51 x 3.45 | 7.44 x 3.36 x 3.38 |
| `tile-ground` | 455 KB | | | brightness 119.0, levelled to 127.0 | |
| `tile-foam` | 508 KB | | | brightness 108.7, levelled to 140.0 | |

**Needle.** The generator made it 47% too wide three times running, so take 2 was narrowed by script, without credits:

    python3 tools/needle-slim.py raw/rejected/boat-needle-take2.glb slim.glb profile 4.44
    python3 tools/repair-needle.py slim.glb raw/boat-needle.glb

- `needle-slim.py` moves points sideways only. The middle 0.71 m keeps its full width, so engine, leg and propeller stay round; the narrowing eases in up to 1.19 m and the hull outside that is squeezed to 0.53. Normals are recalculated, UVs are untouched. Length/width went from 3.02 to 4.44, the same as the hull drawn in code.
- `repair-needle.py` repaints three places as in the pictures: the letter-like marks on the transom, two matching red stern lamps, and the wing blade in black.

**Known flags**
- Needle: the wing is 26% narrower than generated (1.57 m instead of 2.12 m), and the outer deck paint is stretched up to 1.9 times.
- Halide: a small gap between glass and rail at the very back of the canopy. The turbine is a slight oval because of `narrow`; 0.945 is the mildest value that still avoids shrinking the boat.
- Ballast: a hairline scratch in the navy of the transom, smeared paint on the engine hatch and rear windows.
- Foam: spray clouds read it too at first, and turned into a lattice of soap bubbles in the air. They now keep the code's own texture (`uPuff`).
- Sidewinder: a faint patchy mint area under the bow, smudged deck vents, a loose hoop at the canopy.

## Patrol boat as built (v0.24.0)

`boat-patrol`, 933 KB, 18,000 triangles, `turn` 90, no `narrow`. It is traffic, not a boat to race: `chaosView.js` asks for the slot. 33 credits. Gate, flaws and cost: `docs/V024-LANDMARKS.md`.

## Rivals as built (v0.25)

All six, 938 to 1129 KB, 18,000 triangles, `turn` 90, each with a `board`. Only Deep Sample needs `narrow` (0.9). Lampwick's fins were folded up by script. 198 credits. Sizes, flaws and cost: `docs/V025-RIVALS.md`.
