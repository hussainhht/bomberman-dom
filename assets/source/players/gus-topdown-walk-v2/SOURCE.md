# Gus Fring — side-walk arm continuity revision

**Superseded:** Bader clarified that the far arm must visibly swing forward and
back, rather than stay behind/occluded. This revision did not satisfy that
criterion. Use [v3's opposing-arm revision](../gus-topdown-walk-v3/SOURCE.md)
for current side-walk review. The up/down artwork remains selected and unchanged.

Prepared 2026-10-31 at Bader's request after the previous duplicate-arm
correction was rejected. Owner: Bader; reviewers: Qasim and Hussain. This is a
new review revision; final visual/game/browser acceptance remains pending.

## Review this revision

- [Slow side comparison](../../../../public/assets/review/gus-topdown-walk-v2/side-slow.webp)
  — left-facing on the left, right-facing on the right, 360 ms per pose on a
  solid gray review background. The gray matte is not part of runtime art.
- [Normal side comparison](../../../../public/assets/review/gus-topdown-walk-v2/side-preview.webp)
  — transparent, 120 ms per pose.
- [All twelve side frames](../../../../public/assets/review/gus-topdown-walk-v2/side-frames.png)
  — left row above right row; six columns in time order.
- Individual loops: [left](../../../../public/assets/review/gus-topdown-walk-v2/left.webp),
  [right](../../../../public/assets/review/gus-topdown-walk-v2/right.webp).
- [All four directions](../../../../public/assets/review/gus-topdown-walk-v2/preview.webp),
  [transparent walk sheet](../../../../public/assets/review/gus-topdown-walk-v2/walk.png)
  and [metadata](../../../../public/assets/review/gus-topdown-walk-v2/sprite.json).

The previous review counted hands in still poses but missed discontinuous arm
positions between adjacent frames, especially the right-facing far arm changing
from front to back while the near arm stayed down. It did not establish that
the loop was fixed. This revision rebuilds both side cycles from their neutral
references, with smaller arm swings and natural far-arm occlusion, rather than
editing the faulty walking atlas again. The intended near-arm sequence is
back, down, forward, forward, down, back, including the last-to-first seam.
There is no requirement to expose both hands when the torso hides one.

The higher camera, screen-cardinal facings, Gus's identity/yellow shirt/dark
tie/trousers/glasses and fixed head-size requirement remain in the briefs.
Up/down pixels and the walk export/timing contract are preserved. New revision
paths distinguish these files from the rejected v1 previews; no cache fault is
asserted as the cause of the earlier problem.

## Originals and exact prompts

Tool: built-in `image_gen.imagegen`, two new calls with transparent background.
Model version and seed were not exposed. Original outputs are copied unchanged;
paths and source/prompt/reference hashes are in [provenance.json](provenance.json).
No downloaded artwork, manual drawing or exclusive-ownership/license claim is
introduced. The [reference record](reference-record.json) records exact copies
of the neutral reference images from the preceding package.

| Facing | Original | Prompt | Reference |
| --- | --- | --- | --- |
| Right | [right.png](right.png) | [Right brief](prompts/right.txt) | [Neutral Gus](references/right-idle.png) |
| Left | [left.png](left.png) | [Left brief](prompts/left.txt) | [Neutral Gus](references/left-idle.png) |
| Up, retained | [Original](../gus-topdown-walk-v1/up-attempt-1.png) | [Original brief](../gus-topdown-walk-v1/prompts/up.txt) | [Original provenance](../gus-topdown-walk-v1/provenance.json) |
| Down, retained | [Original](../gus-topdown-walk-v1/down-attempt-1.png) | [Original brief](../gus-topdown-walk-v1/prompts/down.txt) | [Original provenance](../gus-topdown-walk-v1/provenance.json) |

[selection.json](selection.json) selects all six cells from each new side atlas,
and the existing up/down source cells. Left/right are independent generations,
not mirrored images. No head, hand or boot is manually composited onto another
pose. Earlier originals and rejected previews remain in the v1 package.

## Export and verification

Use `python3 scripts/art/export-gus-topdown-walk.py --revision 2` to rebuild,
or append `--check` to verify reproducible outputs (Pillow required). Default
revision 1 remains reproducible independently. The exporter applies conservative
alpha ≤8 cleanup, crop, a shared initial scale per facing, Lanczos resampling
and bounded uniform whole-pose crown registration. It retains smooth alpha;
there is no body warping, isolated-head resizing or synthetic/mirrored gait.

The PNG remains 1152 × 1024 RGBA8/sRGB: six columns, four rows ordered up,
right, down, left; 192 × 256 raster cells at 4× density for 48 × 64 CSS/design
cells, anchor (24, 56), 120 ms per walk frame and a 720-ms cycle. The optional
slow review runs at 360 ms per frame (2,160 ms), without changing game metadata.
The common opaque crown top and within-facing crown width/center are checked
across all six poses; exact factors/hashes are in [export-record.json](export-record.json).

Review uses frames decoded from the delivered WebPs as well as the originals.
Each decoded frame is compared to the corresponding PNG cells composited onto
the same review background, checking that encoding/blending adds no extra limb
pixels. All twelve side poses and their ordered near-arm swing are inspected;
this visual check is not an automated anatomy detector. See
[checks.json](checks.json) and [arm-review.json](arm-review.json).

No browser was available to observe native playback. Final native-speed motion,
physical gait/foot contact, camera/proportion matching to other directions and
idle transitions, in-game/replay integration and Chrome/Firefox performance
remain pending. No current runtime sprites or gameplay code are replaced.
