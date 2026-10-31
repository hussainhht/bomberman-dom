# Walter walk v2 — stable head size, 2026-10-30

Bader rejected the changing head size in the v1 walk previews. This revision
corrects head size and registration while retaining six walking frames per
facing, the current outfit and 120 ms timing. Owner: Bader. Reviewers: Qasim and
Hussain. Game integration and full visual/performance acceptance remain pending.

## Cause and image correction

The v1 sources were generated independently. Its exporter also normalized
separate atlases against total figure height and registered every pose to its
lowest visible boot. Bent knees and raised boots are poor head-scale/position
references: v1's up-facing crown jumped seven raster pixels in passing poses,
and the right-facing half cycles used different head scales.

Built-in `image_gen.imagegen` edited the v1 packed sheet with
`transparent_background: true`. [prompt.txt](prompt.txt) requests each row's first
head as the size/shape reference for all six frames, preserving the walk poses.
The selected unchanged generated original is [atlas.png](atlas.png), 1330 × 1182
RGBA PNG, a 6×4 grid. Model version and seed were not exposed.

A second [cleanup prompt](cleanup-prompt.txt) produced
[atlas-cleanup-attempt.png](atlas-cleanup-attempt.png), retained but not selected.
Red-looking fringe pixels in both generated originals were inspected: their
alpha is at most 4/255. The existing conservative alpha ≤8 export cleanup removes
them without changing opaque character colors. No additional painting or
head/body compositing was performed. [provenance.json](provenance.json) records
exact prompts, original output paths, references and hashes for both calls.
The v1 source history and current idle assets remain preserved.

## Fixed-grid preparation and checks

[export-walter-walk-v2.py](../../../../scripts/art/export-walter-walk-v2.py) packs
the fixed source grid with Lanczos sampling. It does not fit to total pose height
or re-anchor a pose using its boots. The remaining small generated crown-scale
differences are corrected by uniformly resampling the **entire pose**, preserving
its aspect ratio, against the first frame's crown width and position. No isolated
head resizing, body warping, mirroring or new synthetic poses are used.
The top 40 raster rows of the opaque crown silhouette supply the size measure;
this avoids using changing arm/leg bounds. Tiny raster-scale adjustments handle
antialias rounding. Source cells, factors, translations and output crown metrics
are recorded in [export-record.json](export-record.json).

Every frame in a facing has the same measured upper-crown width and crown top:

| Facing | Upper-crown width, raster px | Crown top within cell, raster px |
| --- | ---: | ---: |
| Up | 75 | 42 |
| Right | 83 | 38 |
| Down | 76 | 33 |
| Left | 83 | 36 |

These are within-facing registration checks; they do not assert that every head
pixel is identical, measure the entire head silhouette or prove anatomical gait
quality. The corrected final sheet was visually inspected. Reproducible export
checks reject crown-width/position drift across a row, clipped bounds or repeated
cells. Each lossless animated review has six frames, 120 ms each, 720 ms total.
The PNG remains 1152 × 1024 RGBA8/sRGB, 4× density for 48 × 64 CSS cells, anchor
(24, 56), row order up/right/down/left. Existing v1 checks and outputs remain intact.

Run `python3 scripts/art/export-walter-walk-v2.py --check` (Pillow required).
Generated originals match their original tool-output hashes. Local links and
`git diff --check` pass. Actual browser animation, gait/foot contact, idle-to-walk
alignment, arena/lobby/live/replay integration and Chrome/Firefox/performance
checks remain pending. No game code or runtime idle has been replaced.
