# Jesse, Mike, Hank and Gus — four-direction walks, 2026-10-30

**Left-walk selection update — 2026-10-31:** Jesse, Mike and Hank now have
[derived exact right-to-left mirrors](../roster-mirrored-walk-v1/SOURCE.md),
explicitly requested by Bader after Gus's mirror acceptance. This package's
originals/exports remain unchanged provenance; use the derived package for their
current left-walk selection. Gus uses his separate elevated v3 walk package.

Bader requested left-, right- and up-facing walk animations after the
[south-facing walk delivery](../roster-south-walk-v1/SOURCE.md). This adds
**twelve six-frame cycles: 72 new generated cells**, and combines them with the
24 existing south-facing cells into four complete directional **walk** sheets.
Owner: Bader. Reviewers: Qasim and Hussain. Artwork is generated/exported for
review; game integration and final visual/browser/performance acceptance remain
pending. This does not deliver the still-missing directional static idle views.

## View the animations

[All new directions together](../../../../public/assets/review/roster-directional-walk-v1/preview.webp):
columns Jesse, Mike, Hank, Gus; rows up, right, left.
Single-direction comparisons:
[up](../../../../public/assets/review/roster-directional-walk-v1/up.webp),
[right](../../../../public/assets/review/roster-directional-walk-v1/right.webp),
[left](../../../../public/assets/review/roster-directional-walk-v1/left.webp).

| Character | Four-direction animated comparison | Complete walk PNG | Metadata |
| --- | --- | --- | --- |
| Jesse | [Jesse](../../../../public/assets/review/roster-directional-walk-v1/jesse/preview.webp) | [Jesse sheet](../../../../public/assets/review/roster-directional-walk-v1/jesse/walk.png) | [Jesse metadata](../../../../public/assets/review/roster-directional-walk-v1/jesse/sprite.json) |
| Mike | [Mike](../../../../public/assets/review/roster-directional-walk-v1/mike/preview.webp) | [Mike sheet](../../../../public/assets/review/roster-directional-walk-v1/mike/walk.png) | [Mike metadata](../../../../public/assets/review/roster-directional-walk-v1/mike/sprite.json) |
| Hank | [Hank](../../../../public/assets/review/roster-directional-walk-v1/hank/preview.webp) | [Hank sheet](../../../../public/assets/review/roster-directional-walk-v1/hank/walk.png) | [Hank metadata](../../../../public/assets/review/roster-directional-walk-v1/hank/sprite.json) |
| Gus | [Gus](../../../../public/assets/review/roster-directional-walk-v1/gus/preview.webp) | [Gus sheet](../../../../public/assets/review/roster-directional-walk-v1/gus/walk.png) | [Gus metadata](../../../../public/assets/review/roster-directional-walk-v1/gus/sprite.json) |

Each character's animated comparison arranges up/right above down/left.
Individual `up.webp`, `right.webp`, `down.webp` and `left.webp` files are also
saved inside each character's directory. PNG sheet rows are **up, right, down,
left**; six columns run chronologically. Review contact sheets:
[up](../../../../public/assets/review/roster-directional-walk-v1/up-contact.png),
[right](../../../../public/assets/review/roster-directional-walk-v1/right-contact.png),
[left](../../../../public/assets/review/roster-directional-walk-v1/left-contact.png).
Each contact sheet has characters in the table order and six frame columns.

## Generation, references and selected originals

Tool: built-in `image_gen.imagegen`, transparent background enabled, fifteen
calls. Model version and seed were not exposed. The inspected actual
[south-facing design originals](../roster-south-chibi-v1/SOURCE.md) were supplied
as identity, costume, chibi proportion, camera and smooth-style references.
Those samples derive from the selected Walter chibi style basis. Faces, build,
hair/beanie/glasses, shirt/hoodie colors, trousers and shoes follow the selected
samples. All twelve directions are independently generated; no facing is made
by rotating or mirroring an asymmetric character.

- Twelve initial calls produced `<character>-<direction>-attempt-1.png` atlases.
  All eight left/right atlases and Jesse's up atlas are selected.
- Mike, Hank and Gus initially repeated the same trailing boot in the lower-left
  rear-facing contact. Three focused calls using
  [back-contact-correction.txt](prompts/back-contact-correction.txt) corrected
  that figure's opposite arm/leg phase while retaining the other poses and head.
  Selected originals are [mike-up.png](mike-up.png), [hank-up.png](hank-up.png)
  and [gus-up.png](gus-up.png); earlier atlases remain archived unchanged.

[selection.json](selection.json) identifies all selected files/cells.
[prompts/](prompts/) contains the twelve exact initial prompts and correction
prompt. [provenance.json](provenance.json) records all original output paths,
reference paths and source/prompt/reference SHA-256 hashes. Every generated
original is copied unchanged from tool output. No downloaded third-party
artwork, manual drawing or exclusive-ownership/license claim is introduced.

Back views show actual clothes from behind: Jesse's beanie/folded red hood,
Mike's pale-yellow shirt, Hank's broad short-sleeve shirt and Gus's cropped hair
and yellow shirt back. No front tie, face, beard or glasses are painted on the
rear views. Side views preserve the corresponding visible face and clothes;
the top-left-light direction is requested independently for each facing.

## Preparation and format

[export-roster-directional-walk.py](../../../../scripts/art/export-roster-directional-walk.py)
only performs conservative alpha ≤8 cleanup, crop, shared initial scale per
facing, Lanczos resampling, whole-pose head registration and packing. It uses
the existing [Walter crown-registration helper](../../../../scripts/art/export-walter-walk-v2.py)
with the 60-raster-pixel upper-head band used for the south-facing roster.
Each new facing's first frame sets its head-width reference; all six poses match
that width and the common crown top/center. Scaling is uniform for the whole
pose, never an isolated head stretch or per-frame fit to knee/boot height.
The exporter rejects excessive scale corrections, clipped bounds and repeated
pixel cells. These measurements verify registration/scale, not identical head
pixels or anatomical gait quality; cross-facing proportions remain a review item.

Jesse's right-facing lower-middle beanie extends slightly above the nominal
half-height grid boundary. The recorded crop split moves from y = 512 to the
actual clear gutter at y = 505, preserving the complete contour on both rows.
No drawn head pixels are truncated to an assumed grid edge.

The existing south-facing PNG rows are copied **without pixel changes** into
the new sheets. Their source paths and hashes are recorded alongside the new
direction data in [export-record.json](export-record.json). Runtime PNG format
remains RGBA8/sRGB with true alpha, 1152 × 1024 sheets, 192 × 256 raster cells
at 4× density for 48 × 64 CSS/design cells, logical anchor (24, 56), six frames
at 120 ms = 720 ms per loop. Format-1 metadata describes the delivered walk
sheet only. WebP files are standalone lossless motion reviews; game rendering
continues to require the PNG/Rel3c DOM path.

## Checks and remaining review

Rebuild with `python3 scripts/art/export-roster-directional-walk.py`; verify with
`python3 scripts/art/export-roster-directional-walk.py --check` (requires Pillow).
Checks cover reproducible bytes, all 72 new cell bounds and smooth alpha,
within-facing head width/top, distinct cells, metadata, four-direction PNGs,
six-frame 120 ms WebPs and pixel-identical south-row preservation. Generated
originals match tool-output bytes. Local links and `git diff --check` pass.

Generated originals and all three prepared contact sheets were visually
inspected for facings, clothes, silhouette, pose changes, full contours and
head consistency. Browser discovery returned no available browser in this
session. Actual native-speed loops, last-to-first smoothness, anatomical gait/
foot contact, cross-facing scale, control-speed cadence and native-size hazard
readability remain review items. Crown hashes/metrics do not qualify those.
Directional idle views, portraits, arena/lobby/replay integration, Chrome/
Firefox and measured performance remain pending. No game code or current
runtime sprites were replaced, and prior south/Walter outputs remain intact.
