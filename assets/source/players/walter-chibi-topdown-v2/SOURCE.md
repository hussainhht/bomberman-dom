# Walter chibi side views — smaller-head refinement v2

Generated 2026-10-30. Owner: Bader. Reviewers: Qasim and Hussain.
Bader requested a very small head reduction in the left/right views. These are
new review candidates; the previous images remain preserved.

| View | Current review image | Status |
| --- | --- | --- |
| Left | [left.png](left.png) | New head-size refinement |
| Right | [right.png](right.png) | New head-size refinement |
| Back/up | [v1 up.png](../walter-chibi-topdown-v1/up.png) | Unchanged |
| Front/down | [v1 down.png](../walter-chibi-topdown-v1/down.png) | Unchanged |

## Tool and exact edit history

Tool: built-in `image_gen.imagegen`, `transparent_background: true` for every
call. Model/version/seed not exposed. No downloaded art or other image service
used. Selected outputs copied unchanged; no raster scaling, mirroring or alpha
processing performed.

The initial passes used the corresponding v1 side sprite as their sole target:
[left](../walter-chibi-topdown-v1/left.png) or
[right](../walter-chibi-topdown-v1/right.png).
[Left initial prompt](left-initial-prompt.txt) and
[right initial prompt](right-initial-prompt.txt) asked for about 7% smaller heads,
but visual inspection found the reductions too strong. The selected refinements
used TWO references in order: the corresponding original v1 image, then the
first-pass output. They requested a gentler result closer to the original:
[left refinement prompt](left-refinement-prompt.txt),
[right refinement prompt](right-refinement-prompt.txt).
Requested percentages are prompt guidance, not a measured exact edit guarantee.

Original outputs remain under
`/Users/baderal3foo/.codex/generated_images/01a1893d-75d8-7801-a809-636134b9aaf1/`:

| View | First pass (too strong) | Selected refinement |
| --- | --- | --- |
| Left | `exec-b118c7e6-7cbb-493c-a230-6d62ca2d5245.png` | `exec-1eb6cb6b-e825-4ccd-9e68-7db6231982b4.png` |
| Right | `exec-3de2601a-d279-4e31-8715-de6e5f3749a5.png` | `exec-c7809e93-1627-4bef-856c-612d112abf2a.png` |

## Checks and review limits

Visual inspection: both heads are smaller relative to their bodies while still
clearly chibi. The direction, yellow hood-down suit, dark gloves/boots, idle
pose, elevated camera, bold smooth cartoon style and upper-left scalp lighting
are retained. The generated drawings contain some shape/placement variation;
this is not a pixel-identical body-preserving edit.

[checks.json](checks.json) records dimensions, alpha bounds/ranges and SHA-256.
Both are 887 × 1774 RGBA PNGs with alpha 0–255 and visible transparent margins.
Left visible bounds are 547 × 1191; right 517 × 1198, measured at alpha > 8.
Their height:width ratios are about 2.177:1 and 2.317:1; the smaller head narrows
the side silhouettes. No exact 1:2 silhouette or exact head-reduction percentage
is claimed. Do not inflate the body to compensate during source review.

Bader's appearance review, cross-facing consistency, exact aspect ratio and
small-size arena readability remain pending. Runtime boxes/anchors, animation,
browser integration and performance qualification are unchanged and unverified
by these source edits.

## Idle export and integration — 2026-10-30

Bader subsequently requested runtime assembly from these sources, retaining v1
up/down. [Export and checks](../../../../docs/art/WALTER_CHIBI_IDLE.md) describe
the deterministic Pillow preparation, 48 × 64 cells, (24, 56) anchor and static
idle-only Rel3c integration. [export-record.json](export-record.json) records
source/output hashes, alpha bounds, shared scale and boot registration.
[preview-metadata.json](preview-metadata.json) mirrors the served metadata for
the synchronous preview. Original generated PNGs remain unchanged. Exact 1:2
proportions, shared-reference acceptance and rendered browser/performance checks
remain pending; this export does not deliver walking or a portrait.

## Shared smooth style basis — 2026-10-30

Bader selected the generated chibi look as the style basis for every asset
group. Use v1 up/down and the v2 refined profiles for new matching artwork;
see the [all-asset direction](../../../../docs/art/STYLE_GUIDE.md#approved-smooth-art-direction-for-every-asset--2026-10-30).
Original generation measurements/prompts above remain unchanged as history.
Selecting this look does not certify exact proportions, a complete mixed-asset
pack or browser/performance acceptance.
