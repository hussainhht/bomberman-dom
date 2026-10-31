# Gus Fring — elevated top-down walks

**Superseded for side-walk review:** Bader rejected the arm correction below.
Its still-frame hand-count review missed arm continuity between poses and did
not establish that the reported problem was fixed. Use the
[new side-cycle revision](../gus-topdown-walk-v2/SOURCE.md) for current review;
this package and its earlier check results remain historical evidence.

Prepared 2026-10-31. Bader requested Gus's walk animation in all four directions,
explicitly retaining a top-down view, after accepting the higher camera on his
[left/right idle sprites](../gus-napkin-idle-v1/SOURCE.md). Owner: Bader;
reviewers: Qasim and Hussain. Generated/exported artwork is ready for review;
final gait, idle transitions and game/browser/performance acceptance remain pending.

## Watch the walks

- [All four directions](../../../../public/assets/review/gus-topdown-walk-v1/preview.webp)
  — up/right above down/left.
- Individual loops: [up](../../../../public/assets/review/gus-topdown-walk-v1/up.webp),
  [right](../../../../public/assets/review/gus-topdown-walk-v1/right.webp),
  [down](../../../../public/assets/review/gus-topdown-walk-v1/down.webp),
  [left](../../../../public/assets/review/gus-topdown-walk-v1/left.webp).
- [Transparent walk sheet](../../../../public/assets/review/gus-topdown-walk-v1/walk.png)
  and [metadata](../../../../public/assets/review/gus-topdown-walk-v1/sprite.json).

All four directions are newly generated with an elevated camera: visible crown,
shoulder/shoe tops and foreshortened body, keeping screen-cardinal facings.
The approximate camera angle in the generation briefs is not a new numeric
contract for the entire roster. Gus keeps his short dark hair, wire-rim glasses,
yellow collared shirt, dark tie/trousers and black shoes. Hands are empty while
walking; the napkin and glasses gestures belong to his separate idle animation.

## Originals, prompts and selection

Tool: built-in `image_gen.imagegen`, eleven calls, transparent background enabled.
Model version and seed were not exposed. Original tool outputs are copied
unchanged. No downloaded artwork, manual drawing or exclusive-ownership/license
claim is introduced. Exact output paths and source/prompt/reference SHA-256
hashes are in [provenance.json](provenance.json).

The four [neutral references](references/) are first-cell crops of Gus's
existing idle originals; pixels and alpha are retained without resampling.
[reference-record.json](reference-record.json) records those regions and hashes.
The accepted elevated right-facing view is supplied as a camera/style reference
for the front, back and left briefs as well.

| Facing | Generated originals | Exact prompts | Selected cells |
| --- | --- | --- | --- |
| Up | [Initial atlas](up-attempt-1.png) | [Up](prompts/up.txt) | All six cells |
| Down | [Initial atlas](down-attempt-1.png) | [Down](prompts/down.txt) | All six cells |
| Right | [Initial](right-attempt-1.png), [gait attempt](right-gait-attempt-2.png), [half A](right-half-a.png), [half B](right-half-b.png), [arm correction](right-arm-corrected-v2.png) | [Initial](prompts/right.txt), [gait correction](prompts/right-gait-correction.txt), [half A](prompts/right-half-a.txt), [half B](prompts/right-half-b.txt), [arm correction](prompts/right-arm-correction-v2.txt) | Arm correction cell 0, half A cells 1–2, then half B cells 0–2 |
| Left | [Initial](left-attempt-1.png), [gait attempt](left-gait-attempt-2.png), [half B alternative](left-half-b.png), [arm correction](left-arm-corrected-v2.png) | [Initial](prompts/left.txt), [gait correction](prompts/left-gait-correction.txt), [half B](prompts/left-half-b.txt), [arm correction](prompts/left-arm-correction-v2.txt) | All six cells from arm correction |

The first side drafts repeated stride/arm positions. Further calls requested
opposite contact, weight-bearing and passing phases; selected sources and
whole-body cell mappings are explicit in [selection.json](selection.json).
Earlier attempts and the unused left half-cycle remain provenance. No isolated
head, arm or boot is pasted onto another pose. Left and right were generated
independently; neither is a mirrored image of the other.

### Duplicate-arm correction — 2026-10-31

Bader reported duplicate arms in the side loops. The first right-facing pose
had an extra sleeve/fist behind the shoulder, in addition to its two real arms.
A targeted generated edit removes that rear limb; only corrected source cell 0
is selected, retaining the other five right poses. A separate left edit cleans
overlapping limb silhouettes and the returning arm swing. Full-resolution
sources and all twelve final side poses were inspected individually: two hands
and two arm chains are visible in each, without an extra arm or floating fist.
This visual check is recorded in [arm-review-v2.json](arm-review-v2.json), not
inferred from crown/pixel-hash checks. The elevated camera is retained and each
facing's six frames still share their measured crown width/top. Up/down exports
and metadata remain byte-identical; older defective originals remain provenance.

## Mechanical export

[export-gus-topdown-walk.py](../../../../scripts/art/export-gus-topdown-walk.py)
uses Pillow for conservative source alpha ≤8 cleanup, crop, one initial shared
scale per facing, Lanczos resampling and uniform whole-pose crown registration.
It reuses the existing [crown helper](../../../../scripts/art/export-walter-walk-v2.py).
The upper 32 raster rows of each crown set the measured width and position;
all six exported frames match that facing's first width and opaque crown top,
with crown center within half a raster pixel of x = 96. Scale corrections are
bounded to 5%; the actual factors and bounds are in [export-record.json](export-record.json).
Boot/knee reach does not independently set each pose's scale. Antialiased alpha
is retained, without palette reduction, body warping or pixelated sampling.

The walk PNG is 1152 × 1024 RGBA8/sRGB, six columns and four rows ordered
up/right/down/left. Raster cells are 192 × 256 at 4× density for 48 × 64
CSS/design cells; logical anchor remains (24, 56). Format-1 metadata retains
120 ms per frame, six frames and a 720-ms loop. WebPs are lossless review
artifacts; future game integration uses the PNG through Rel3c/DOM/CSS.

Rebuild with `python3 scripts/art/export-gus-topdown-walk.py`; reproduce-check
with `python3 scripts/art/export-gus-topdown-walk.py --check` (Pillow required).
Checks cover complete clear margins, smooth alpha, 24 distinct pixel cells,
within-facing crown registration, format/dimensions, metadata and five
six-frame 720-ms WebPs. Original/reference/prompt hashes, reference crop pixels
and local links are checked. The existing Gus idle and roster walk exports are
preserved. See [checks.json](checks.json) for recorded validation and limits.

Crown metrics and distinct pixel hashes do not prove pixel-identical heads or
anatomically correct gait. Native-speed motion, opposite physical limb phases,
ground contact, last-to-first continuity, cross-facing scale, idle transitions,
small-size hazard readability and cadence still need visual acceptance. Browser
discovery returned no available browser; no native browser/performance claim is
made. No current runtime sprites or gameplay/replay code are replaced.
