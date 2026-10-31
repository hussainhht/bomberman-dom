# Walter smooth chibi idle v3 — 2026-10-30

> **Superseded static export:** Bader subsequently requested breathing and
> blinking. The [current animated v4 idle](WALTER_IDLE_ANIMATION.md) replaces
> this static runtime sheet; the prior 4× sheet, metadata and record are archived
> in `assets/source/players/walter-chibi-idle-v3/runtime-export-4x-static/`.
> The generation/preparation evidence below remains historical.

Owner: Bader. Reviewers: Qasim and Hussain. Bader requested recreation after
confirming the smooth look for every asset. The current idle sheet is generated
from a new coherent four-direction atlas using the selected chibi references.
It retains the [approved static idle contract](ASSETS.md#7-approved-export-and-animation-contract):
one pose per facing, without a new breathing/bobbing cycle or timing.

## Sources and export

[Source record and exact prompts](../../assets/source/players/walter-chibi-idle-v3/SOURCE.md)
document two built-in `image_gen.imagegen` calls with transparent backgrounds.
The initial atlas was broader through the front/back torso than the target;
the selected refinement narrows those figures naturally. Originals, reference
hashes and unavailable model/seed metadata are preserved. No downloaded art or
manual drawing is used.

The selected 1086 × 1448 RGBA atlas has a regular 2 × 2 layout: up/right, then
down/left. The exporter repacks its quadrants into one column and four rows,
at 4× source density directly from the original atlas, using one shared scale,
source-only alpha ≤ 8 cleanup and Lanczos filtering with full resampled alpha
preserved. Raster cells are 192 × 256, displayed at 48 × 64 CSS pixels. Boot
spans are registered at raster x = 96 within 0.5 raster pixels (0.125 CSS px);
all visible baselines end at raster y = 224 (CSS y = 56). No palette
quantization, anatomical stretching, mirroring or invented pose pixels are used.

| Row / facing | Source visible W × H, alpha > 8 | Source H:W | Raster alpha bounds within 192 × 256 |
| --- | --- | --- | --- |
| 0 / up | 309 × 646 | 2.091:1 | (52, 39, 140, 224) |
| 1 / right | 301 × 663 | 2.203:1 | (48, 35, 134, 224) |
| 2 / down | 310 × 651 | 2.100:1 | (52, 38, 141, 224) |
| 3 / left | 319 × 672 | 2.107:1 | (52, 32, 143, 224) |

Bounds have exclusive right/bottom edges. Source proportions approximate the
requested 1:2 width:height target; exact ratios and precise camera matching
are not claimed. Read-only source/sheet inspection confirms the smooth chibi
look, cardinal facings, yellow suit, dark gloves/boots and recognizable face.
The arena's existing isometric projection remains outside this character task.

[export-record.json](../../assets/source/players/walter-chibi-idle-v3/export-record.json)
records quadrant coordinates, full/thresholded alpha bounds, scale, boot centers,
source/output SHA-256 and per-frame pixel hashes. The exporter checks that all
prepared visible pixels fit, every frame has transparent margins and all
baselines agree.

## Runtime and preview

- [idle.png](../../public/assets/players/walter_white/idle.png): 192 × 1024,
  lossless 8-bit-per-channel RGBA PNG with alpha and sRGB.
- [sprite.json](../../public/assets/players/walter_white/sprite.json): format 1,
  48 × 64 cells, (24, 56) anchor, up/right/down/left, one idle column, null duration.
  It adds `sourcePixelRatio: 4` while retaining the CSS frame/anchor; no missing
  walk/portrait file is advertised.

The normal live/fixture/replay arena uses this recreated Walter idle with smooth
CSS sampling throughout stage/sprites/portraits and the separate lobby styles,
retaining the facing pose while movement changes position. Existing
keyed nodes and presentation schedules remain; idle adds no animation driver.
The same `image-rendering: auto` correction applies to lobby scenery; its earlier
artwork remains a development sample. CSS uses a `?v=4x` image URL to refresh the
previous cached Walter texture.

With `npm run dev`, open
[Walter v3 down preview](http://127.0.0.1:5173/?art=walter-chibi-v3&pose=idle&facing=down).
Set `facing=up`, `right`, `down` or `left` to inspect each row. The old
`walter-chibi-v2` query aliases the current v3 artwork. Requesting walk for this
idle-only candidate selects idle. Retired pre-chibi Walter URLs remain disabled.

Rebuild/verify with Python 3 and Pillow available:

```sh
python3 scripts/art/export-walter-chibi-idle.py
python3 scripts/art/export-walter-chibi-idle.py --check
```

The prior composed sheet is preserved in
[v2 runtime-export](../../assets/source/players/walter-chibi-topdown-v2/runtime-export/idle.png),
with its metadata and unchanged original export record. Its idle SHA-256 was
`f04a2462eb53a2a34dd8cadb2ec744e028fcdb5e9e0f36bbef11b16390bf9b5d`.
V1/v2 original generated PNGs and prompts remain unchanged.

## Pixelation correction

Bader reported that the first recreation remained pixelated. The first export
had reduced each whole figure to about 22 × 48 physical pixels before display,
discarding most source detail; the styles also retained forced pixelated sampling.
The corrected PNG has 16 times as many pixels and is regenerated directly from
the original source. Logical CSS size, footprint, rows and anchor remain stable.
The [density contract](ASSETS.md#smooth-raster-density-correction--2026-10-30)
explains optional `sourcePixelRatio` and the unchanged CSS offsets.

The superseded v3 1× PNG, metadata and export record are preserved in
[runtime-export-1x](../../assets/source/players/walter-chibi-idle-v3/runtime-export-1x/idle.png).
Original generated art and prompts are unchanged. This is an export/display fix,
not a new generation or a new gameplay dimension.

## Verification and limits

Checked on macOS arm64, Node 26.3.0, Pillow 11.3.0:

- Rebuild and `--check` pass: reproducible PNG/RGBA/sRGB, alpha transparency,
  four registered rows, transparent borders and no clipped prepared pixels.
- `npm run check` and `npm run build` pass.
- 59 focused tests pass with
  `node --import tsx --test tests/client/art-review.test.ts tests/client/arena.test.ts tests/client/roster-sprites.test.ts tests/client/combat-display.test.ts tests/client/match-display.test.ts tests/client/replay.test.ts tests/client/client-app.test.ts`.
  This covers metadata, idle-only and legacy-link selection, all four offsets,
  inert idle frame actions, existing walk previews, arena and replay mapping.
- The local Vite preview serves the recreated idle with the exact output SHA-256;
  build copies match the public assets. Source and corrected high-density sheet were inspected. No forced pixelated
  sampling remains in client CSS. PNG is 117,508 bytes and 768 KiB decoded RGBA;
  these byte sizes are not browser performance qualification.

The Browser plugin reports no connected browser. Rendered arena inspection,
Chrome/Firefox jitter, frame intervals/drops and mixed-asset qualification remain
pending. No idle-cycle measurement is claimed: each facing has one static pose.
Walking, portrait delivery, top-down renderer migration and Node 24 qualification
also remain separate work.

Current idle SHA-256: `3354dee04fb3f888eff94dbc48ab5d869fa7af723fed9b006aa2892e6c5cc11f`.
Metadata SHA-256: `f898c0a848e30ce494bcb547da9cc9e182e07d8a0801e49eeeed41937f1f7b67`.
