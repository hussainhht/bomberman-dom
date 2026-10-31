# Walter gas-mask idle v5 — 2026-10-30

**Historical face-worn mask:** Superseded by Bader’s supplied-reference correction
to [grey mask/pink filters around the neck, v6](../walter-neckmask-idle-v6/SOURCE.md).
Prior runtime preserved in [runtime-export-face-mask](runtime-export-face-mask/idle.png);
original PNGs, prompts and provenance remain unchanged.

**Approved appearance:** Bader requested adding the gas mask to Walter on
2026-10-30. Owner: Bader; reviewers: Qasim and Hussain. This is cosmetic clothing,
with no pickup, shield, immunity or gameplay effect. Smooth chibi artwork,
cardinal camera, yellow suit, glasses and the existing breathing/blink cycle remain.

## Generated originals and exact prompts

Tool: built-in `image_gen.imagegen`, transparent background enabled. Model version
and seed were not exposed. Originals were copied unchanged from the tool's
generated-images directory; [provenance.json](provenance.json) records exact paths,
source references and SHA-256 hashes. No external downloaded artwork or manual
drawing was used. These are AI-generated project assets; no third-party license
or endorsement is asserted.

Each [v4 directional source](../walter-idle-animated-v4/SOURCE.md) was its edit
target. Down was edited first; its selected mask design was the second image
reference for the other directions. Each source has a 3-column × 2-row layout:
neutral, inhale, peak, half-blink, closed blink, exhale/open.

| Direction | Selected original | Exact prompt | Appearance |
| --- | --- | --- | --- |
| Up | [up.png](up.png) | [up-prompt.txt](up-prompt.txt) | Rear harness with round junction and filters peeking beside cheeks |
| Right | [right.png](right.png) | [right-prompt.txt](right-prompt.txt) | Charcoal respirator, round olive-gray filter, visible eye/glasses |
| Down | [down.png](down.png) | [down-prompt.txt](down-prompt.txt) | Twin filters and central valve, lower face covered, visible blink |
| Left | [left.png](left.png) | [left-prompt.txt](left-prompt.txt) | Matching profile mask, straps and eye states |

## Export and review

[export-walter-idle-animation.py](../../../../scripts/art/export-walter-idle-animation.py)
packs six frames per facing into the runtime
[idle.png](../../../../public/assets/players/walter_white/idle.png). Logical frame
48 × 64, anchor (24, 56), raster density 4×, sheet 1152 × 1024 RGBA8/sRGB PNG.
One common scale per direction and boot registration preserve pose differences.
Source alpha ≤ 8 is cleaned; Lanczos retains smooth resampled alpha. All source
figures and exported cells have transparent margins and no visible clipped pixels.

[export-record.json](export-record.json) contains alpha bounds, direction scales,
boot centers, timings and source/frame/output hashes.
[preview-metadata.json](preview-metadata.json) mirrors the runtime manifest.
The six durations and grounded upper-body rig are unchanged. The
[large animation](../../../../public/assets/review/walter-gasmask-idle-v5/down-large.webp)
and [four-facing animation](../../../../public/assets/review/walter-gasmask-idle-v5/preview.webp)
are review artifacts; runtime uses the PNG through Rel3c.

The unmasked runtime is preserved under
[v4/runtime-export-unmasked](../walter-idle-animated-v4/runtime-export-unmasked/idle.png),
with its metadata/export record. Prior prompts and original PNGs remain intact.
See [integration and verification](../../../../docs/art/WALTER_IDLE_ANIMATION.md)
for checks and pending browser/native-size quality review. The inherited 1:2
silhouette target remains approximate across facings; mask filters widen the head.
