# Walter neck-mask walk candidate v1 — 2026-10-30

> Superseded for head-size/registration consistency after Bader's feedback.
> Use the [corrected v2 preview and source record](../walter-neckmask-walk-v2/SOURCE.md).
> V1 originals, prompts, exports and reproducibility checks remain historical.

Requested by Bader: generate Walter White's walk animations. Owner: Bader.
Reviewers: Qasim and Hussain. This is a generated artwork delivery for review;
it does not establish final gait acceptance or in-game integration.

## Generation and sources

Tool: built-in `image_gen.imagegen`, `transparent_background: true`, nine calls.
Model version and seed were not exposed. The four corresponding
[neck-mask idle v6 originals](../walter-neckmask-idle-v6/SOURCE.md) were inspected
and supplied as character/style/camera references. Preserve the yellow suit,
bare scalp, glasses/goatee, dark gloves/boots and grey respirator with pink filters
hanging below the beard. These are AI-generated cartoon derivatives, with no new
downloaded artwork or manually drawn limbs. No third-party license or exclusive
ownership claim is made for the generated output; reference provenance remains
in the linked v6 source record.

[provenance.json](provenance.json) records every original output path, reference,
prompt path and SHA-256. Originals are copied unchanged into this directory.
[prompts/](prompts/) contains the exact initial, correction and opposite-step
prompts. Four first-attempt 3×2 atlases remain as `*-attempt-1.png`. Corrections
produced `up.png`, `right.png`, `down.png` and `left.png`; a final 3×1
`right-opposite-half.png` supplies the opposite right-facing arm/leg phase.

## Selection and mechanical export

[selection.json](selection.json) identifies the exact six source cells per facing:

- Up and left use their corrected 3×2 atlases in row-major order.
- Right uses the corrected atlas's first row, then the opposite-half atlas.
- Down uses first-attempt cell 2 for the opposite contact, followed by corrected
  cells 1, 2, 0, 4, 5. All cells are generated originals, without synthetic copies.

Some side-facing feet extend beyond nominal third-width grid boundaries. Recorded
crop rectangles move those boundaries into actual transparent gutters, preserving
the complete figures. No source silhouette is clipped to a nominal grid boundary.

[export-walter-walk.py](../../../../scripts/art/export-walter-walk.py) performs
mechanical alpha cleanup at ≤8, conservative crop/registration, per-atlas density
normalization followed by shared facing scale, Lanczos resampling and packing.
It preserves resampled antialiasing without drawing, warping, mirroring or palette
reduction. Crown-band centers align to x = 96 raster pixels; the lowest visible
boot aligns to y = 224. This is visual registration, not an anatomical proof of
planted-foot motion. Separate atlases are normalized once each, never fitted
independently per pose. [export-record.json](export-record.json) records scales,
bounds, input/output hashes, cell selection and limitations.

Export: 1152 × 1024 RGBA8/sRGB transparent PNG; 192 × 256 raster cells at 4×
density, 48 × 64 CSS/design cells, anchor (24, 56), rows up/right/down/left.
Six frames per direction at 120 ms = 720 ms per loop. Metadata format 1 contains
the delivered walk sheet only. Runtime PNG and standalone lossless animated WebP
reviews are under [public/assets/review/walter-neckmask-walk-v1/](../../../../public/assets/review/walter-neckmask-walk-v1/).
The WebPs are review artifacts; game rendering continues to use DOM/CSS PNGs.

## Checks and remaining review

`python3 scripts/art/export-walter-walk.py --check` passes: reproducible bytes,
RGBA/PNG source validation, transparent source and output margins, 24 distinct
prepared cells, retained fractional alpha, fixed boxes, row order and hashes.
The final sheet and preview's first composite frame were visually inspected.
`git diff --check` passes. No first-party TypeScript or runtime asset was changed.

The corrections improve opposing arm/leg silhouettes and passing poses, but
generated crown/body size, foot contact, side-view leg overlap, six-to-one loop
continuity and idle-to-walk proportions still need native-motion review. Pixel
differences alone do not prove correct gait. No browser was available through the
Browser skill in this session, so actual animated browser inspection, arena/lobby
integration, Chrome/Firefox, live/replay and performance qualification remain
pending. The current runtime idle remains the separately documented v6 export.
