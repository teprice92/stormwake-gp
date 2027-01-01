# v0.25, part 2 of 3: models for the six rivals

Taylor's go-ahead of 31 December 2026, with a hard cap of 220 Higgsfield credits. Branch `v025-rivals`, based on v0.24.0, integrated into `v025-integration` at 0.25.0. Not shipped.

All six rivals now have a generated model. Picture: `docs/v025-rivals-contact-sheet.jpg`.

## Cost

| Boat | Pictures, 4 x 0.75 | Model | Credits |
|---|---:|---:|---:|
| Day Ticket | 3 | 30 | 33 |
| Deep Sample | 3 | 30 | 33 |
| Rush Fee | 3 | 30 | 33 |
| Lampwick | 3 | 30 | 33 |
| Hot Rivet | 3 | 30 | 33 |
| Coda | 3 | 30 | 33 |
| **Total, of 220 allowed** | **18** | **180** | **198** |

| Balance | Credits | |
|---|---:|---|
| Before the first picture | 528.1 | above the 230 needed to start |
| After the last model was ordered | 330.1 | exactly 198 less |
| 31 December, 22:30 MST, at the download | 308.1 | see below |

The last 22 credits were **not** spent here. The account's list shows eight Nano Banana 3 at 0.5 and two Tripo H3.1 Multiview at 9, between 22:09 and 22:19 MST. This work
uses another model and pays 0.75 per picture, and had ordered everything by 22:01. Some other work uses the same account.

One take each: nothing was generated twice. The session was cut off while the last five models were being built. They were fetched afterwards by job id, not ordered again.
Pictures: Nano Banana 3, 2K, 4:3, from renders of the hulls drawn in code. Models: Multi-Image to 3D (Meshy), 18,000 triangles.

## The boats

Day Ticket went first, from pictures to a check in the game, before the others were ordered. All have one mesh, one material, the bow where it should be and no lettering.

| Slot | GLB | `narrow` | In the game, L x W x H, m | Hull drawn in code | Engines, as designed |
|---|---|---|---|---|---|
| `boat-day-ticket` | 956 KB | | 8.62 x 3.48 x 3.06 | 8.62 x 3.24 x 2.89 | two outboards |
| `boat-deep-sample` | 988 KB | 0.9 | 8.13 x 3.17 x 3.34 | 8.13 x 3.03 x 3.23 | two stern drives |
| `boat-rush-fee` | 1129 KB | | 7.75 x 4.56 x 2.65 | 7.75 x 4.61 x 2.65 | four turbines |
| `boat-lampwick` | 938 KB | | 9.75 x 4.29 x 3.13 | 9.75 x 3.97 x 3.21 | one outboard, in the middle |
| `boat-hot-rivet` | 1123 KB | | 7.92 x 5.78 x 3.23 | 7.92 x 5.35 x 3.03 | two turbines, two stern drives |
| `boat-coda` | 998 KB | | 9.49 x 5.39 x 2.87 | 9.49 x 5.30 x 2.64 | one turbine, in the middle |

**Lampwick failed the gate as generated and was repaired by script, without credits.** Its four side fins lay flat, so that the boat was 1.17 times as long as wide instead of 2.46,
and the game would have drawn it at about half its length. `fold-fins.py` bends them up at the gunwale, as in the pictures, and keeps 64% of their reach.
1,172 of 15,265 points move; hull, cabin, wing and engine are untouched.

**Small flaws, left alone**
- Day Ticket: painted ornament on the windscreen and the rear window, a smudged transom.
- Deep Sample: 10% slimmer than generated, which also squeezes its lamps and propellers a little. The engine behind the cab is smeared.
- Rush Fee: besides the four turbines, two small lime nozzles at the ends of the sponsons, which the design does not have.
- Lampwick: the fins are wavier than in the pictures, and their outer faces carry less yellow.
- Coda: pointed tail fins and an aerial that leans to one side.

## In the game

- **Wiring**: none per boat. `boatSlot` already gives `boat-<id>`, so a file in `assets/models/` is enough. Without it, before it has loaded, or with `?models=code`, the code hull is drawn.
  A rival nobody has beaten yet is still shown as the dark shape of the code hull.
- **Name board**: new optional field `board` in `index.json`, `[width, y, z]` in metres on the boat as raced. The code hangs a lettered plate there, on the rear of the wing, with the
  livery's own number and name. So a rival carries its name as before, and a player who has won the boat gets theirs. Boats without the field, the whole fleet, look as they did.
- Flames, transformation, spray and hitbox come from the code hull, as for the fleet. The neon tubes of the rivals belong to that hull and are gone.
- Six files add about 8 MB of text to the repository, 6 MB as models. They are not in the service worker's precache list, like the other models.

## Checked

- Full tests: 216 of 216. New in them: every rival has a model and a board, none is over 12% too wide, and odd `board` values are dropped.
- Each model in the game's own boat builder, plain and in rocket form, and in a race on its home course. Software rendering, low quality, no page errors.
- `?models=code`: Lampwick in a race, and Day Ticket, Deep Sample, Rush Fee and Lampwick in the builder. Hot Rivet and Coda were not drawn that way, because the machine ran out of memory. They use the same code path.
- The dark shape of an unbeaten rival: on Lampwick, model and board are both hidden and the code hull shows.

**Needs a person and a real GPU**: frame rate, and whether Rush Fee stands out enough at night on Ion Quay now that its neon tubes are gone. It looks dark in the race picture.

Files, prompts, job ids and scripts: `~/workspace/stormwake-higgsfield/rivals/NOTES.md`.
