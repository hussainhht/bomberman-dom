# Jesse, Mike, Hank and Gus — south-facing samples, 2026-10-30

Bader requested samples of the other four characters facing south. These are
**one static, full-body idle design per character**, facing screen down toward
the viewer, for comparison before producing other facings and walk animations.
Owner: Bader. Reviewers: Qasim and Hussain. Candidate samples only; no new outfit
decision, full-roster acceptance or runtime replacement is asserted.

Follow-up: Bader requested walking animations for these designs. The
[six-frame south-facing walk set](../roster-south-walk-v1/SOURCE.md) is now
generated/exported separately, preserving these static originals and previews.
The subsequent [four-direction walk package](../roster-directional-walk-v1/SOURCE.md)
adds up/right/left walking without replacing these static designs.

## Originals and exact prompts

Tool: built-in `image_gen.imagegen`, four calls, `transparent_background: true`.
Model version and seed were not exposed. The inspected
[Walter chibi south-facing original](../walter-chibi-topdown-v1/down.png) was
supplied to every call as a **style/camera/proportion reference**, not as the new
character's face, outfit or equipment. No external downloaded imagery, manual
drawing or extra character props were used. No exclusive ownership or external
asset licensing claim is made for the generated images.

| Character | Unchanged generated original | Exact prompt | Appearance in this sample |
| --- | --- | --- | --- |
| Jesse | [jesse.png](jesse.png) | [Jesse prompt](prompts/jesse.txt) | Young Season 1 look, charcoal beanie, red hoodie, baggy blue jeans, dark sneakers |
| Mike | [mike.png](mike.png) | [Mike prompt](prompts/mike.txt) | Bald, grey beard/brows, familiar pale-yellow button-front shirt, olive-grey work trousers |
| Hank | [hank.png](hank.png) | [Hank prompt](prompts/hank.txt) | Stocky, bald, clean-shaven, khaki short-sleeve collared shirt, navy trousers |
| Gus | [gus.png](gus.png) | [Gus prompt](prompts/gus.txt) | Cropped black hair, glasses, yellow dress shirt without jacket, dark tie and tailored trousers |

The [approved outfit source](../../../../docs/art/ASSETS.md#characters--bader)
governs the design. Supporting garment colors, cuffs, belts, tie and shoe details
are candidate sample choices rather than newly approved team rules. Gus's
yellow-shirt/dark-trouser treatment interprets the existing yellow/no-jacket
brief for this review. Mike retains the explicitly selected yellow button-front
shirt, superseding the old navy-jacket placeholder. Hank's broader silhouette
and Jesse's younger face/beanie distinguish them from the older characters.

[provenance.json](provenance.json) records output paths and SHA-256 hashes for
all four originals, the exact prompts and shared reference. Original files are
copied unchanged from tool output into this directory.

## Prepared comparison

[Compare Jesse, Mike, Hank and Gus, left to right](../../../../public/assets/review/roster-south-chibi-v1/comparison.png).
Individual prepared samples:
[Jesse](../../../../public/assets/review/roster-south-chibi-v1/jesse.png),
[Mike](../../../../public/assets/review/roster-south-chibi-v1/mike.png),
[Hank](../../../../public/assets/review/roster-south-chibi-v1/hank.png),
[Gus](../../../../public/assets/review/roster-south-chibi-v1/gus.png).

[export-roster-south-samples.py](../../../../scripts/art/export-roster-south-samples.py)
only performs conservative source alpha ≤8 cleanup, crop, uniform Lanczos
resampling, lowest-boot registration and packing. No painting, mirroring or
palette quantization. Each review cell is 192 × 256 raster pixels, representing
the retained 48 × 64 CSS/design box at 4× density with anchor (24, 56). Single
figures are fitted to 184 raster pixels of visible height, subject to width fit;
this static-design preparation is not an animation normalization policy.
The comparison is 768 × 256 transparent RGBA8/sRGB PNG. These are single-facing
review cells, not complete four-row runtime sheets or animated assets.
[export-record.json](export-record.json) records exact source/export geometry,
source hashes and output hashes.

## Checks and remaining work

The four generated originals and prepared comparison were visually inspected:
one full-body front-facing figure per file, distinct clothes/silhouettes,
complete shoes/hands/head, smooth illustrated shading and clear margins.
`python3 scripts/art/export-roster-south-samples.py --check` passes reproducible
output, RGBA PNG, transparent source/output bounds, retained fractional alpha
and placement checks. Original hashes match the tool outputs; local links and
`git diff --check` pass. Pillow is required to reproduce the exports.

These design samples do not finish the roster: native-size identity/readability,
proportion/style acceptance against Walter, remaining three facings, complete
walk delivery/acceptance, portraits, arena/lobby/replay integration and Chrome/Firefox/
performance checks remain pending. Other characters' idle scope stays static;
no breathing or blinking animation is introduced. Current runtime assets and
historical Jesse/Walter originals remain intact.
