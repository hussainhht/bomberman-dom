# Walter side profiles — proportion correction v2

Generated 2026-10-29. Owner: Bader. Reviewers: Qasim and Hussain.
Bader found the v1 left/right proportions weird. Forcing every projected
silhouette toward 2:1 had produced overly broad torsos, hands and boots.
This revision uses the v1 front view as the sole reference and redraws each side
with matching head/body/leg proportions and naturally narrower profile depth.
This is a correction candidate, not acceptance of a new numeric ratio standard.

## Current four-direction review set

| Direction | Sample | Status |
| --- | --- | --- |
| Left | [left.png](left.png) | New corrected profile; Bader review pending |
| Right | [right.png](right.png) | New corrected profile; Bader review pending |
| Up | [v1 up](../walter-topdown-idle-v1/up.png) | Preserved without changes |
| Down | [v1 down](../walter-topdown-idle-v1/down.png) | Preserved; proportion/style reference for both new sides |

## Tool, inputs and exact prompts

- Tool: built-in `image_gen.imagegen`, `transparent_background: true`.
- Reference for both: [front-facing v1 down](../walter-topdown-idle-v1/down.png).
  The bulky rejected side images were not generation references.
- Exact prompts: [left-prompt.txt](left-prompt.txt), [right-prompt.txt](right-prompt.txt).
- Original output directory:
  `/Users/baderal3foo/.codex/generated_images/01a1893d-75d8-7801-a809-636134b9aaf1/`.
- Left original: `exec-604d101a-987a-4557-8f0f-b006062f09b1.png`.
- Right original: `exec-4d7a68e0-0fce-418e-b5c9-79dc97394b70.png`.
- Model/version/seed not exposed. Outputs copied unchanged, without raster
  resizing, mirroring or alpha processing. No downloaded art used.

## Inspection

Both images are 887 × 1774 RGBA PNGs with alpha range 0–255 and visible margin.
[checks.json](checks.json) records SHA-256 hashes, dimensions and alpha > 8 bounds.
Left visible bounds are 481 × 1574 and right 484 × 1585, each about 3.27:1.
This is profile silhouette depth, not a changed frontal 2:1 target. Their heights
closely match the front sample's 1567-pixel visible height; their reduced width
is intentional rather than horizontal stretching.

Visual inspection: slim gently curved torso, smaller gloves/boots, longer-looking
legs, consistent head height, matching yellow hood-down suit, glasses/goatee,
opposing cardinal profiles, relaxed idle stance and upper-left scalp highlights.
The comparison is a visual/source check, not runtime registration or acceptance.
Head/hood shape, limb consistency, viewing angle and four-view readability still
need Bader's review together with the top-down arena. Common anchors/boxes,
animation, Chrome/Firefox and performance qualification remain pending.

The rejected v1 side images and their prompts/checks remain preserved as history.
