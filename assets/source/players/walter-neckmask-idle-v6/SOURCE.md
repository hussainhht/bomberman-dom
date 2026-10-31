# Walter neck respirator idle v6 — 2026-10-30

Bader supplied [image.png](../../../../image.png) in the project root and requested
the same mask colour and placement around the neck. The unchanged reference is
preserved as [user-mask-reference.png](references/user-mask-reference.png).
User-supplied reference; original source/license was not provided, and no
redistribution or licensing claim is made. It is a costume reference only.

Requested appearance: grey central respirator with pink/magenta filter cartridges
and muted beige-grey rims, hanging below the beard on the collar/upper chest.
Face/goatee/glasses remain visible; no mask over the face or harness on the scalp.
Keep the smooth chibi style, current six poses, four facings, export and animation
contracts. Cosmetic clothing only. Owner: Bader; reviewers: Qasim and Hussain.

## Selected generated originals

Tool: built-in `image_gen.imagegen`, transparent background enabled. Model version
and seed were not exposed. The user's photo was inspected for colour/placement.
Selected generation edits use the unmasked v4 cartoon targets and a textual
description of the accessory; up/right/left also use selected v6 down.png as
the mask-design reference. Originals copied unchanged from tool output; no manual
drawing or external downloaded artwork. [provenance.json](provenance.json)
records exact prompts, original output paths and reference/source SHA-256 hashes.

| Facing | Original | Exact selected prompt | Appearance |
| --- | --- | --- | --- |
| Up | [up.png](up.png) | [up-selected-prompt.txt](up-selected-prompt.txt) | Bare scalp, neck strap and small pink filter edges beside collar |
| Right | [right.png](right.png) | [right-selected-prompt.txt](right-selected-prompt.txt) | Grey/pink respirator on chest below the visible beard |
| Down | [down.png](down.png) | [down-selected-prompt.txt](down-selected-prompt.txt) | Twin pink filters, grey body and dark valve below beard |
| Left | [left.png](left.png) | [left-selected-prompt.txt](left-selected-prompt.txt) | Hanging mask, near pink filter, face uncovered |

Every source is a 3-column × 2-row atlas: neutral, inhale, peak, half-blink,
closed blink, exhale/open. Rear view has no visible eyes. Selected originals and
prepared neutral/peak/blink frames were inspected. Smooth contours, yellow suit
and dark gloves/boots remain; the supplied photo's other costume/props were not
requested or copied. Exact cross-facing anatomy and native-size loop polish
remain visual-review items.

## Export and integration

[export-walter-idle-animation.py](../../../../scripts/art/export-walter-idle-animation.py)
packs six frames per facing in up/right/down/left row order. Logical frame
48 × 64, anchor (24, 56), 4× raster density, 1152 × 1024 RGBA8/sRGB lossless PNG.
One scale per direction and rigid boot registration retain pose differences.
All source figures and prepared cells have transparent margins and no visible
clipped pixels. Alpha ≤ 8 cleanup and Lanczos preparation retain smooth output.
[export-record.json](export-record.json) records alpha bounds, scales, centers,
timings, per-frame pixel hashes and output hashes.
[preview-metadata.json](preview-metadata.json) mirrors the runtime manifest.

The six durations, continuous grounded upper-body rig and live/replay clocks
remain unchanged. [Runtime PNG](../../../../public/assets/players/walter_white/idle.png)
and [metadata](../../../../public/assets/players/walter_white/sprite.json) serve the
new design. Review the [large front-facing animation](../../../../public/assets/review/walter-neckmask-idle-v6/down-large.webp)
or [four-facing animation](../../../../public/assets/review/walter-neckmask-idle-v6/preview.webp).
These WebPs are review artifacts; Rel3c uses the PNG sheet in the arena.
See [integration/checks](../../../../docs/art/WALTER_IDLE_ANIMATION.md) for real
verification and pending browser/performance/visual acceptance. The inherited
1:2 silhouette target remains approximate across facings.

## Earlier photo-reference attempts — historical failures

Built-in image_gen.imagegen was used with the unmasked v4 down source as edit
target and the user photo as accessory reference; transparent_background true.
Both attempts were rejected at input with HTTP 400, moderation_blocked,
category public-figure. Model/version/seed were not exposed.

- [Initial prompt](down-prompt.txt), request ID
  96027975-c6db-42dd-8f6a-0bc9a127391a.
- [Simplified costume-edit retry](down-retry-prompt.txt), request ID
  aaa9a937-955e-4aea-90e4-df8a29e8f229.

These failures produced no images; the successful selected cartoon edits above
were generated after Bader asked to proceed. Failed prompts and
[attempt-record.json](attempt-record.json) remain as history.
The preceding face-worn mask runtime was copied to
[v5/runtime-export-face-mask](../walter-gasmask-idle-v5/runtime-export-face-mask/idle.png)
before generation; prior originals and prompts remain intact.
