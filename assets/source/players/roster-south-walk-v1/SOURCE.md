# Jesse, Mike, Hank and Gus — south-facing walks, 2026-10-30

Bader requested walking animations for all four characters after reviewing their
[south-facing design samples](../roster-south-chibi-v1/SOURCE.md). This delivery
continues that south-facing scope: **six generated frames for each character**,
24 cells total, at the retained 120 ms timing (720 ms per loop). Owner: Bader.
Reviewers: Qasim and Hussain. The current artwork is exported for motion review;
remaining facings, complete roster acceptance and game integration remain pending.

Follow-up: Bader requested the other three walking directions. The
[four-direction walk package](../roster-directional-walk-v1/SOURCE.md) now
contains independently generated up/right/left cycles plus pixel-preserved
south rows from this delivery. The original south files and evidence below
remain unchanged; full visual acceptance and game integration remain pending.

## View the animations

[Animated comparison: Jesse, Mike, Hank, Gus from left to right](../../../../public/assets/review/roster-south-walk-v1/preview.webp).

| Character | Animated review | Transparent PNG sheet | Selected generated original |
| --- | --- | --- | --- |
| Jesse | [Jesse loop](../../../../public/assets/review/roster-south-walk-v1/jesse.webp) | [Jesse sheet](../../../../public/assets/review/roster-south-walk-v1/jesse-walk.png) | [jesse.png](jesse.png) |
| Mike | [Mike loop](../../../../public/assets/review/roster-south-walk-v1/mike.webp) | [Mike sheet](../../../../public/assets/review/roster-south-walk-v1/mike-walk.png) | [mike-correction-1.png](mike-correction-1.png) |
| Hank | [Hank loop](../../../../public/assets/review/roster-south-walk-v1/hank.webp) | [Hank sheet](../../../../public/assets/review/roster-south-walk-v1/hank-walk.png) | [hank-attempt-1.png](hank-attempt-1.png) |
| Gus | [Gus loop](../../../../public/assets/review/roster-south-walk-v1/gus.webp) | [Gus sheet](../../../../public/assets/review/roster-south-walk-v1/gus-walk.png) | [gus.png](gus.png) |

The [contact sheet](../../../../public/assets/review/roster-south-walk-v1/comparison.png)
has one character per row in that same order and six chronological columns.
[review.json](../../../../public/assets/review/roster-south-walk-v1/review.json)
identifies this as a single-facing review set, not complete four-direction
runtime metadata. WebPs are review artifacts; PNG is the intended DOM/CSS format.

## Generation and revision history

Tool: built-in `image_gen.imagegen`, eleven calls, transparent background enabled
on every call. Model version and seed were not exposed. Each character's actual
generated south-facing original was inspected and supplied as the identity,
costume, camera, proportion and smooth-style reference. Those samples derive
from the selected Walter chibi style basis. No external artwork was downloaded;
no manual drawing or licensing/exclusive-ownership claim is made for these
generated assets. Corresponding source records retain the reference provenance.

[provenance.json](provenance.json) records every original output path, reference
path, exact prompt and SHA-256. All generated originals are copied unchanged.
The [prompts directory](prompts/) preserves the complete prompt set.

1. Four initial character-specific prompts generated `*-attempt-1.png` 3×2
   atlases. Hank's initial atlas is selected; the others repeated leading-foot
   phases in some cells.
2. [Gait correction](prompts/gait-correction.txt) generated Jesse, Mike and Gus
   `*-correction-1.png` atlases. Mike is selected from this pass.
3. [Opposite-contact correction](prompts/opposite-contact.txt) revised only the
   lower-left figure in Jesse and Gus, producing `*-contact-correction.png`.
   Jesse's new contact has the opposite lead foot and arm. Gus's feet were
   corrected, but his corresponding arm swing still needed a focused edit.
4. [Jesse background extraction](prompts/jesse-alpha.txt) removed the generated
   background veil while preserving his corrected poses, producing `jesse.png`.
   [Gus's final arm/transparency correction](prompts/gus-arms-final.txt) produced
   `gus.png`. The earlier arm-only prompt is retained as preparation history;
   the final prompt file includes the actual additional transparency instruction.

Generated previews sometimes display RGB haze in low/zero-alpha pixels. The
selected outputs have transparent margins after conservative alpha ≤8 cleanup.
Jesse's contact-correction attempt had a stronger background veil and was not
used directly. Original reference heads, clothing and identities remain the
design source: Jesse's beanie/red hoodie, Mike's pale-yellow button-front shirt,
Hank's broad build/short sleeves and Gus's yellow shirt/tie/glasses.

## Mechanical preparation and head consistency

[selection.json](selection.json) records every selected atlas and source cell.
Jesse's generated arm extends beyond a nominal third-width boundary, so explicit
crop boundaries fall inside the real transparent gutters. All six cells retain
their complete generated figures. No direction or pose is mirrored/fabricated.

[export-roster-south-walk.py](../../../../scripts/art/export-roster-south-walk.py)
performs source alpha ≤8 cleanup, one initial uniform scale per character,
Lanczos preparation and whole-pose crown registration to that character's
prepared idle sample. It reuses the
[Walter registration helper](../../../../scripts/art/export-walter-walk-v2.py).
An optional head-band-height argument was added to that helper; its original
40-pixel default preserves the existing Walter exports. These four designs use
a 60-raster-pixel upper-head band to include the broad scalp/ear silhouette,
avoiding an unstable partial cross-section through a curved scalp.

The entire pose is uniformly resampled and translated; no isolated head is
stretched, pasted or redrawn by the script. The exporter never fits each frame
against changing total body/boot height. All six frames match the idle sample's
measured head width and top position:

| Character | Upper-head width, raster px | Crown top, raster px |
| --- | ---: | ---: |
| Jesse | 72 | 40 |
| Mike | 82 | 40 |
| Hank | 81 | 40 |
| Gus | 79 | 40 |

This is a size/registration check, not a claim of pixel-identical head artwork
or complete anatomical gait quality. [export-record.json](export-record.json)
records every source region, scale, translation, alpha bound, head metric and
input/output hash. PNG sheets are 1152 × 256 RGBA8/sRGB with six 192 × 256 raster
cells, corresponding to 48 × 64 CSS/design cells at 4× source density and the
retained logical anchor (24, 56). Each sheet contains **south only**.

## Checks and limits

Rebuild with `python3 scripts/art/export-roster-south-walk.py`; verify with
`python3 scripts/art/export-roster-south-walk.py --check` (Pillow required).
Checks cover reproducible files, unclipped transparent bounds, retained smooth
alpha, six distinct prepared cells per character, head width/top equality to the
idle samples, PNG formats/dimensions and six-frame 120 ms WebP timing. Generated
originals match the tool-output hashes; local links and `git diff --check` pass.
Walter v2 export reproducibility is checked after the optional helper argument.

Selected sources and the final contact sheet were visually inspected for
opposing contact silhouettes, in-between poses, outfit/identity and head
consistency. Browser discovery returned no available browser in this session.
Actual native animation/last-to-first smoothness, foot contact, matching movement
speed and native-size readability still need review in the game. Chrome/Firefox,
arena/lobby/replay integration and performance qualification remain pending.
The other three facings and portraits are separate remaining production work.
No TypeScript/game code, current runtime sprite or idle source was replaced.
