# Walter animated smooth idle v4 — 2026-10-30

**Historical unmasked source:** Superseded by [gas-mask v5](../walter-gasmask-idle-v5/SOURCE.md)
on Bader’s 2026-10-30 request. Original images/prompts below remain unchanged.
The previous served sheet/metadata/export record are preserved in
[runtime-export-unmasked](runtime-export-unmasked/idle.png).

Owner: Bader. Reviewers: Qasim and Hussain. Bader explicitly requested slight
movement, breathing and blinking, superseding Walter's previous static-idle
restriction. This set has six actual generated poses per cardinal direction.
Other characters' animation scope is unchanged.

**Current rendering refinement:** The initial tiny whole-body hover was
rejected as underwhelming. Source PNGs/prompts below are unchanged. Runtime now
uses a neutral soles layer and continuous upper-body breathing/lean about an
ankle seam, supplemented by the generated eye poses. Current `idleMotion` tuning
and quality limits are in the integration record below. The enlarged front-facing
preview is prepared at 8× directly from the original sources; runtime remains
4×. This is presentation rigging, not a new generation or a change to gameplay.

## Generation and selection

Tool: built-in `image_gen.imagegen`, `transparent_background: true`. Model/version/
seed were not exposed. No external downloaded artwork or manual drawing is used.
The four [reference crops](references/down.png) were mechanically extracted from
the unchanged v3 2 × 2 atlas: matching [up](references/up.png),
[right](references/right.png), [down](references/down.png), [left](references/left.png).
They retain the selected smooth chibi identity, yellow hood-down suit, dark
gloves/boots and elevated cardinal camera.

| Direction | Selected original | Exact prompt | Notes |
| --- | --- | --- | --- |
| Up | [up.png](up.png) | [up-prompt.txt](up-prompt.txt) | Six rear breathing poses; no face/eye states are visible |
| Right | [right.png](right.png) | [initial](right-prompt.txt), [framing correction](right-framing-prompt.txt) | The [first attempt](right-attempt-1.png) touched the image edge; selected revision restores full transparent margins |
| Down | [down.png](down.png) | [down-prompt.txt](down-prompt.txt) | Open, half-closed and closed eyes inside glasses |
| Left | [left.png](left.png) | [left-prompt.txt](left-prompt.txt) | Profile breathing and visible-eye blink |

Each selected source is a 3-column × 2-row source atlas. The exporter verifies
all six complete figures have source margins before packing them into a single
runtime row. The pose order is relaxed, inhaling, inhale peak, eyelids lowering,
closed-eye blink, exhaling/eyes open. Generated torso/shoulder/suit-fold changes
are restrained; no whole-character bob or stride was added. Appearance and eye
states were inspected in the original source and prepared sheet. Exact anatomical
consistency, foot-shape stability and small-size loop polish remain review items.

[provenance.json](provenance.json) records reference/source/prompt hashes and
original tool filenames. Original outputs remain under
`/Users/baderal3foo/.codex/generated_images/01a18c32-0d08-74e0-b0b6-782d031223c7/`.
The generated PNGs are copied unchanged; runtime cropping/resampling is recorded
separately in [export-record.json](export-record.json).

## Export and timing

[export-walter-idle-animation.py](../../../../scripts/art/export-walter-idle-animation.py)
uses one common scale per direction, preserving that direction's pose differences;
it never fits each pose to an identical height. It cleans source alpha ≤ 8, uses
Lanczos with full output alpha, and registers the lower-fifth boot span at raster
x = 96 and baseline y = 224. All visible pixels fit in 192 × 256 raster cells,
displayed at 48 × 64 CSS pixels with anchor 24/56 and `sourcePixelRatio: 4`.
No anatomy warping, palette reduction, mirroring, repeated synthetic poses or
manual application DOM changes were used.

Initial implementation timing is **900, 600, 900, 70, 100, 600 ms**, totaling
**3,170 ms**. Timing remains subject to visual review; the closed blink lasts
100 ms and the half-blink 70 ms. [preview-metadata.json](preview-metadata.json)
mirrors the served metadata. Runtime output is 1152 × 1024 RGBA/sRGB PNG,
six columns and four rows up/right/down/left. A separate lossless
[animated WebP preview](../../../../public/assets/review/walter-idle-animated-v4/preview.webp)
shows all directions; runtime remains a PNG sprite sheet selected through Rel3c.

The prior high-density static export is preserved in
[v3 runtime-export-4x-static](../walter-chibi-idle-v3/runtime-export-4x-static/idle.png),
with metadata and export record. Previous v1/v2/v3 source/prompt/history records
remain unchanged except status notes. See the
[integration/check record](../../../../docs/art/WALTER_IDLE_ANIMATION.md) for
display-clock, replay pause/restart and browser/performance limits.
