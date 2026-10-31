# Gus Fring — napkin and glasses idle

**Promotion follow-up — 2026-10-31:** This finished idle and the approved Gus
walk sheet are installed in `public/assets/players/gus`; see the
[runtime record](../gus-runtime-v1/SOURCE.md) for combined metadata, eight-frame
fixture/live/replay timing, archived placeholders and integration checks.

Prepared 2026-10-30–31; recorded 2026-10-31. Bader requested unique idle
animations for each character, selected Gus first, and accepted the suggested
napkin-folding followed by glasses adjustment. Owner: Bader. Reviewers: Qasim
and Hussain. This is generated artwork for review; final visual acceptance and
game integration remain pending.

## Watch the idle

- [Large front-facing animation](../../../../public/assets/review/gus-napkin-idle-v1/down-large.webp)
- [Four-direction comparison](../../../../public/assets/review/gus-napkin-idle-v1/preview.webp)
  — up/right above down/left.
- Individual loops: [up](../../../../public/assets/review/gus-napkin-idle-v1/up.webp),
  [right](../../../../public/assets/review/gus-napkin-idle-v1/right.webp),
  [down](../../../../public/assets/review/gus-napkin-idle-v1/down.webp),
  [left](../../../../public/assets/review/gus-napkin-idle-v1/left.webp).
- [Transparent PNG sheet](../../../../public/assets/review/gus-napkin-idle-v1/idle.png)
  and [metadata](../../../../public/assets/review/gus-napkin-idle-v1/sprite.json).

Eight chronological poses: rest, napkin out, wipe fingertips, fold a square,
tuck away, hand toward glasses, adjust glasses, lower hand. The first pose has
a longer quiet hold. Initial review timing is 4,800 ms per loop; exact durations
are in metadata and [export-record.json](export-record.json), not a new gameplay
timer. Napkin/hand positions are cosmetic. No item, collision, immunity, network
event, extra life or ability follows from this animation.

## Generated originals and prompts

Tool: built-in `image_gen.imagegen`, nine calls, transparent background enabled.
Model version and seed were not exposed. All original tool images are copied
unchanged; [provenance.json](provenance.json) records output paths, exact prompt
paths, inspected references and hashes. No downloaded external imagery, manual
drawing or exclusive-ownership/license claim is introduced.

| Facing | Original | Prompt | References |
| --- | --- | --- | --- |
| Down | [down.png](down.png) | [Down prompt](prompts/down.txt) | [Selected Gus design](../roster-south-chibi-v1/gus.png) |
| Right | [right.png](right.png) | [Right prompt](prompts/right.txt) | Gus design and [right-facing walk original](../roster-directional-walk-v1/gus-right-attempt-1.png) |
| Left | [left.png](left.png) | [Left prompt](prompts/left.txt) | Gus design and [left-facing walk original](../roster-directional-walk-v1/gus-left-attempt-1.png) |
| Up, initial | [up-attempt-1.png](up-attempt-1.png) | [Up prompt](prompts/up.txt) | Gus design and [rear-facing walk original](../roster-directional-walk-v1/gus-up.png) |
| Up, correction | [up.png](up.png) | [Occlusion correction](prompts/up-occlusion-correction.txt) | Initial up atlas |
| Right, elevated camera | [right-topdown-v2.png](right-topdown-v2.png) | [Camera correction](prompts/right-topdown-v2.txt) | Initial right and down idle atlases |
| Left, elevated camera — selected | [left-topdown-v2.png](left-topdown-v2.png) | [Camera correction](prompts/left-topdown-v2.txt) | Initial left and down idle atlases |
| Right, head consistency — selected | [right-topdown-stable-v3.png](right-topdown-stable-v3.png) | [Consistency correction](prompts/right-topdown-stable-v3.txt) | Elevated right atlas |
| Left, head consistency — retained alternative | [left-topdown-stable-v3.png](left-topdown-stable-v3.png) | [Consistency correction](prompts/left-topdown-stable-v3.txt) | Elevated left atlas |

The identity reference fixes the existing yellow shirt, dark tie/trousers,
cropped hair, wire-rim glasses and smooth chibi style. Directional walking
references supply camera/facing only: this animation uses a stationary stance.
Every atlas has four columns and two rows. On 2026-10-31, Bader rejected the
left/right camera as insufficiently top-down, then accepted the higher camera
and requested matching Gus walks. The revised profiles expose more
crown, shoulder and shoe tops and foreshorten the torso/legs, while preserving
the napkin/glasses sequence. The approximate camera angle in the prompts is a
generation brief, not a separately approved numerical camera contract. The old
profile atlases remain provenance, not the selected exports. The rear correction removes hands
and the napkin incorrectly painted across the shirt back during wiping/folding;
those front-of-body actions are naturally hidden from behind, with elbow/sleeve
motion still visible. No face or front tie is drawn on the back view.

[selection.json](selection.json) selects all eight cells from `down.png`,
`left-topdown-v2.png` and `right-topdown-stable-v3.png`. The left consistency
alternative introduced more neutral-pose crown variation and is not selected.
The rear uses initial cells 0, 1, 4, 5, 6, 7 and corrected whole-body
cells 2, 3. This retains the original head/stance consistency in unaffected cells
while fixing the two impossible back-surface gestures. No isolated head, hand or
feet are pasted onto another pose. The selected elevated atlases have clear
gutters at their nominal row/column boundaries; the old left atlas's special
row split is no longer used.

## Mechanical export and stability

[export-gus-napkin-idle.py](../../../../scripts/art/export-gus-napkin-idle.py)
performs conservative source alpha ≤8 cleanup, crop, a neutral-based shared
scale, Lanczos resampling and rigid sole registration. Three elevated-camera
poses also receive small, explicitly recorded uniform whole-pose scale
corrections: right cell 6 ×0.998; left cell 3 ×0.989 and cell 7 ×0.995. These
correct residual crown drift while preserving the crown-top and planted-foot
tolerances below. Aspect ratios are preserved; no head-only resizing or body
warping occurs. All other poses retain the shared scale. Smooth resampled alpha is retained. The
enlarged front review is prepared directly from the generated source, not an
upscaled low-resolution export.

The unobscured upper 32 raster rows of the head are measured above the raised
glasses-adjusting fingers. Within a facing, measured crown width varies by at
most one raster pixel (0.25 CSS px), and crown-top position by at most two
raster pixels. Every frame's sole baseline is exactly y = 224 raster pixels,
and sole-span center is within half a raster pixel of x = 96. The fixed logical
anchor is (24, 56) CSS px. These checks establish registration tolerances, not
pixel-identical heads/shoes or final anatomical/animation quality.

Export is 1536 × 1024 RGBA8/sRGB PNG: eight columns, four rows in up/right/down/
left order, 192 × 256 raster cells at 4× density for 48 × 64 CSS/design cells.
Format-1 metadata uses `frameDurationMs: null` with eight positive
`frameDurationsMs`. This is a Gus-specific idle candidate, not a change to the
six-frame/120-ms walk contract. Four neutral cells are also saved as
`<direction>-neutral.png`. WebPs are lossless review artifacts; game rendering
uses PNG/Rel3c DOM presentation when integrated.

## Checks and limits

Rebuild with `python3 scripts/art/export-gus-napkin-idle.py`; verify with
`python3 scripts/art/export-gus-napkin-idle.py --check` (Pillow required).
Checks cover reproducible output, complete source/output contours, smooth alpha,
32 distinct prepared cells, head-size/position tolerances, planted sole anchors,
PNG format/dimensions, metadata and eight-frame 4,800-ms WebP timing. Original
source bytes match tool outputs; prompt/reference hashes, local links and
`git diff --check` pass. The selected originals and final sheet were inspected.

Actual native-speed loop polish, last-to-first hand continuity, small-size
napkin readability, cross-facing proportions, smooth matching transitions
to walks and browser/performance acceptance remain pending. Browser discovery
returned no available browser in this session; a file check does not qualify
in-game motion. The rear intentionally hides front-of-body wiping/folding.
Runtime promotion and presentation timing are recorded in the follow-up above;
session/replay data and gameplay rules remain unchanged. Jesse,
Mike and Hank's unique idle behaviors still need selection.

## Parade-rest replacement — 2026-10-31

Bader later selected [parade rest and three service fidgets](../gus-parade-idle-v2/SOURCE.md).
That package supersedes this idle in `players/gus`, retains the selected walk,
and archives this runtime set. This source/check evidence remains historical;
the older promotion preserves the later selected runtime idle/metadata.
