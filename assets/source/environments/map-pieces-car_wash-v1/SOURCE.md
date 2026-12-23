# A1A Car Wash map pieces v1 — 2026-12-23

Standalone [map pieces](../../../../docs/art/MAP_PIECES.md) for `car_wash`
(**A1A Car Wash**), inspired by Breaking Bad's A1A Car Wash. Generated using the
built-in Nano Banana image generation tool (`gemini-nano-banana-3`), matching the
smooth illustrated 2D top-down + front-face style of `super_meth_lab` and `desert_rv`.

## Originals (unedited, as generated)

| Piece | Original | SHA-1 |
| --- | --- | --- |
| floor | `original-floor.jpg` | `98d83fe888c31e14d2bc639400b1494f9e8f8042` |
| wall | `original-wall.jpg` | `196560c58f8ecfdd0f87dae70ddd1d67f9906da1` |
| block | `original-block.jpg` | `391b3c28cb55ca8dc9342b90a2896a3a06209b1a` |
| border | `original-border.jpg` | `bad6dfa752b401e5bbb72ffb70592b957d6f087d` |

## Runtime exports

Generated via `python assets/source/environments/export-new-maps.py` into
`public/assets/arena/car_wash/{floor,wall,block,border}.png` (all 256 × 256)
plus `preview.png` (420 × 240 vote card banner).

- **Floor:** subtle cool aqua-teal wash-bay tone balance, seamless edge cross-blend,
  opaque RGB8, Lanczos resize to 256 × 256.
- **Border:** seamless edge cross-blend, opaque RGB8, Lanczos resize to 256 × 256.
- **Wall & block:** exterior white background removed via border-connected flood fill
  with 2-pass antialiased edge de-fringing (preserving interior highlights), trimmed
  to alpha > 8, centered on a transparent square, Lanczos resize to 256 × 256.

| Export | SHA-1 |
| --- | --- |
| floor.png | `6872cdac37594bec51eb5a2b19ad13006961ca45` |
| wall.png | `6c9a5045ac6556cfd368fa8f32f5dbfcc1052d3f` |
| block.png | `853cebb19314ba973728baa201d4e1ac8e0f3fb7` |
| border.png | `637076a1eb38b7b3454ae49ac4049985f5f006df` |

## Prompts

- **Floor:** Seamless repeating 2D game ground floor tile texture for an A1A Car Wash arena, straight 90-degree overhead top-down view, square 1:1, completely flat with no perspective, no inset margin strips, no outer frame, no objects, and no text. Wet slate-blue and cool pale teal-grey concrete car wash bay floor slab with subtle recessed tile seam, glossy water sheen, and delicate wispy soapy suds streaks in calm low contrast.
- **Wall:** Standalone single square grid-cell indestructible obstacle sprite on pure white (#FFFFFF), heavy turquoise-teal painted steel and brushed silver-steel car wash automated machinery pillar with recessed dark slatted exhaust vent, shiny cobalt-blue housing panels, and bold yellow-and-red warning stripe across the lower front face.
- **Block:** Standalone single square grid-cell breakable obstacle sprite on pure white (#FFFFFF), lighter breakable bright cyan and light wood car-wash supply crate packed with sky-blue soap jugs, yellow/pink sponges, and yellow wax buckets, with a small yellow foam bubble icon on the front face.
- **Border:** Seamless repeating 2D game perimeter border texture, straight 90-degree overhead flat view of dark reinforced wet concrete and deep turquoise-teal tiled car wash bay perimeter wall framed with riveted metal drainage grate trim.

## Checks

- `npm run check:pieces`: all four pieces pass with zero failures and zero warnings (edge diffs <= 1.1).
