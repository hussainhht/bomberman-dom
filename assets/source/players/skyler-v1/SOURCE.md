# Skyler White (`skyler`) top-down sprite package

Prepared 2026-12-23. Smooth elevated top-down chibi walk and neutral standing sprites matching the existing Breaking Bad roster (`gus`, `walter_white`, `jesse`, `mike`, `hank`).

## Generation and provenance

- Tool: OpenAI `image_gen` with transparent background enabled.
- Pose/camera templates referenced:
  - `assets/source/players/gus-topdown-walk-v3/right-attempt-1.png`
  - `assets/source/players/gus-topdown-walk-v1/down-attempt-1.png`
  - `assets/source/players/gus-topdown-walk-v1/up-attempt-1.png`
  - `assets/source/players/roster-topdown-walk-v2/references/gus-neutral-four-directions.png`
- Unedited source originals: `skyler-right.png`, `skyler-down.png`, `skyler-up.png`, `skyler-neutral.png`.
- Exact prompts recorded under [prompts/](prompts/).

## Runtime export

Run `python scripts/art/export-new-characters.py` (or `--check` to verify reproducibility).
Outputs installed under `public/assets/players/skyler/`:
- `idle.png` — 192 × 1024 RGBA8/sRGB (1 col × 4 rows, 4× density, sole-grounded to y = 224).
- `walk.png` — 1152 × 1024 RGBA8/sRGB (6 cols × 4 rows, 4× density, crown-registered, left mirrored from right).
- `sprite.json` — `assetFormatVersion: 1`, 48 × 64 CSS frame, anchor `(24, 56)`, 120 ms/frame walk.
