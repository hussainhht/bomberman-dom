# Old Joe's Junkyard map pieces v1 — 2026-12-23

Standalone [map pieces](../../../../docs/art/MAP_PIECES.md) for `junkyard`
(**Old Joe's Junkyard**), inspired by Breaking Bad's salvage yard. Generated using
the built-in Nano Banana image generation tool (`gemini-nano-banana-3`), matching
the smooth illustrated 2D top-down + front-face style of `super_meth_lab` and `desert_rv`.

## Originals (unedited, as generated)

| Piece | Original | SHA-1 |
| --- | --- | --- |
| floor | `original-floor.jpg` | `ac822a6536b05702d9cdde1fb4750bb75aaaf2c7` |
| wall | `original-wall.jpg` | `a767cf4c87f35d919a0aa90919777ec147fe1882` |
| block | `original-block.jpg` | `57f5131ab7799c21d46f75b0119e949081353138` |
| border | `original-border.jpg` | `04ac71b602178fd59d557e5804b55335cf59cfe3` |

## Runtime exports

Generated via `python assets/source/environments/export-new-maps.py` into
`public/assets/arena/junkyard/{floor,wall,block,border}.png` (all 256 × 256)
plus `preview.png` (420 × 240 vote card banner).

- **Floor:** single tile quadrant cropped from the 2×2 source sheet, seamless edge
  cross-blend, opaque RGB8, Lanczos resize to 256 × 256.
- **Border:** seamless edge cross-blend, opaque RGB8, Lanczos resize to 256 × 256.
- **Wall & block:** exterior white background removed via border-connected flood fill
  with 2-pass antialiased edge de-fringing (preserving chrome bumper highlights),
  trimmed to alpha > 8, centered on a transparent square, Lanczos resize to 256 × 256.

| Export | SHA-1 |
| --- | --- |
| floor.png | `315d7ec671cb47d71c739ba9aae298bf3d0bda22` |
| wall.png | `9b9d4139a008fc990a8d52f8f57ae0fc80661977` |
| block.png | `6bf7f56a99e3e035116fa0acf4ed3fc513a3d32d` |
| border.png | `c8315716c950e19ddfb35f140a07f6f4f765dcf0` |

## Prompts

- **Floor:** Seamless repeating top-down 2D cartoon game ground texture, straight overhead 90-degree flat view. Compacted salvage-yard dusty warm charcoal-brown gravel and hard-packed earth dirt with subtle muted oil-dappled blotches and scattered tiny smooth pebbles, low contrast and quiet.
- **Wall:** Standalone single square grid-cell indestructible obstacle on pure white (#FFFFFF), elevated top-down compacted crushed-car scrap metal bale made of compressed rusted burnt-orange, faded oxidized teal, and gunmetal steel car body panels with a crushed chrome bumper and dented grille on the short front face.
- **Block:** Standalone single square grid-cell breakable obstacle on pure white (#FFFFFF), weathered pale-tan wooden salvage shipping crate bound with thin rusty dark-brown riveted corner brackets and a blank hazard-yellow salvage tag on the front face.
- **Border:** Seamless repeating top-down 2D cartoon game perimeter wall top texture, straight overhead 90-degree flat view of dark weathered corrugated rusted iron and riveted salvage-yard scrap steel plates.

## Checks

- `npm run check:pieces`: all four pieces pass with zero failures and zero warnings (edge diffs <= 0.5).
