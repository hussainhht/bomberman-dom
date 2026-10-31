# Gus Fring — approved right walk and mirrored left

**Promotion follow-up — 2026-10-31:** Bader requested the finished animations in
the players folder. This walk sheet and the napkin/glasses idle are now installed
through the [runtime promotion](../gus-runtime-v1/SOURCE.md), which records the
consumer timing changes and separate integration checks. Review PNG pixels here
remain unchanged.

Prepared 2026-10-31. Bader clarified that both side-facing arms must swing
forward/back in opposition: the far arm must visibly come forward when the
near arm goes back. Hiding the far arm at its forward maximum did not satisfy
that request. Up/down are good and must remain unchanged. Owner: Bader;
reviewers: Qasim and Hussain. Final native-motion/game acceptance remains pending.

**Latest selection — 2026-10-31:** Bader accepted the right-facing walk as
perfect and explicitly requested its horizontal mirror for walk left. Left is
now an exact per-frame reflection of the final approved right frames, in the
same chronological order, with no regeneration or resizing. This user request
overrides the earlier independent-generation/no-mirroring brief for Gus's left
walk only. Right/up/down pixels and timing are unchanged. The earlier selection,
review and checks are preserved in `*-before-left-mirror.json` files.

## View this revision

- [Slow side comparison](../../../../public/assets/review/gus-topdown-walk-v3/side-slow.webp)
  — left/right panels, 360 ms per pose on a solid gray review matte.
- [Normal comparison](../../../../public/assets/review/gus-topdown-walk-v3/side-preview.webp)
  — transparent, original 120-ms walk timing.
- [All twelve side frames](../../../../public/assets/review/gus-topdown-walk-v3/side-frames.png)
  — left row above right row, six chronological columns.
- [Mirrored left loop](../../../../public/assets/review/gus-topdown-walk-v3/left-mirrored.webp)
  (the same updated frames are in `left.webp` and the walk sheet),
  [right loop](../../../../public/assets/review/gus-topdown-walk-v3/right.webp),
  [four-facing comparison](../../../../public/assets/review/gus-topdown-walk-v3/preview.webp),
  [transparent PNG sheet](../../../../public/assets/review/gus-topdown-walk-v3/walk.png)
  and [metadata](../../../../public/assets/review/gus-topdown-walk-v3/sprite.json).

The side arms now follow this explicit storyboard on their own shoulders:

| Pose | Near arm | Far arm |
| --- | --- | --- |
| 1 | Back | Forward, hand beyond chest/front edge |
| 2 | Down past near hip | Down past far hip |
| 3 | Forward | Back |
| 4 | Forward | Back |
| 5 | Down past near hip | Down past far hip |
| 6 | Back | Forward, hand beyond chest/front edge |

Forward means screen right for the right-facing view and screen left for the
left-facing view. It does not mean the far arm can remain at the back while
the near arm moves. Each pose retains two arms/hands; old limb positions are
removed rather than left behind as extra arms. The elevated camera, fixed
within-facing head size, outfit and existing leg gait remain in the briefs.

## Generated sources

Tool: built-in `image_gen.imagegen`, three new calls, transparent background
enabled. Original outputs are copied unchanged. Model version/seed were not
exposed. [Provenance](provenance.json) records exact output paths and source,
prompt and reference hashes. No downloaded artwork, manual drawing or
exclusive-ownership/license claim is introduced.

| Original | Exact prompt | Selection |
| --- | --- | --- |
| [Right correction](right-attempt-1.png) | [Right brief](prompts/right.txt) | All six cells |
| [Left correction](left-attempt-1.png) | [Left brief](prompts/left.txt) | Retained history; no longer selected |
| [Last left pose correction](left-frame-6-corrected.png) | [Frame 6 brief](prompts/left-frame-6-correction.txt) | Retained history; no longer selected |

The first left result still put the near arm forward in its final pose. A
focused second call reversed the arms there, using its first pose as the arm
reference while retaining the leg pose. That older selection is now superseded
by the requested exact right-to-left mirror. No head/hand/boot is manually
composited. The up/down originals are reused from
[v1](../gus-topdown-walk-v1/SOURCE.md); [v2](../gus-topdown-walk-v2/SOURCE.md)
supplies the side edit targets. [selection.json](selection.json) records all
sources and cell mappings. Earlier packages remain preserved.

## Export and checks

Rebuild with `python3 scripts/art/export-gus-topdown-walk.py --revision 3`;
append `--check` to verify reproducibility (Pillow required). Revisions 1 and 2
remain independently reproducible. Preparation remains mechanical alpha ≤8
cleanup, crop, shared initial scale, Lanczos resampling and bounded uniform
whole-pose crown registration for original rows. Left is then reflected from
the final right frames using Pillow `FLIP_LEFT_RIGHT`, one frame at a time,
preserving frame order and every alpha/color pixel. There is no isolated-head
scaling or body warping. The mirrored anchor remains (24, 56), since the
48-design-pixel cell has a centered horizontal anchor.

Format remains 1152 × 1024 RGBA8/sRGB PNG, six columns and four rows ordered
up/right/down/left; 192 × 256 raster cells at 4× density for 48 × 64 CSS cells,
anchor (24, 56), 120 ms per walk frame / 720-ms cycle. The slow matte preview
is 360 ms per frame / 2,160 ms and does not change runtime metadata. Up/down
loops, PNG rows and metadata are checked byte/pixel-identical to v2.

Checks compare every decoded WebP frame to its corresponding PNG composition,
verify crown registration, margins/alpha, timing, source/prompt hashes and prior
package preservation. Visual review tracks both arms through the six poses,
with hand-region positions at the two opposite swing extremes and final pose
recorded in the historical review; [arm-review.json](arm-review.json) now records
the approved right source and exact mirrored left-frame mapping. Each PNG left
cell is checked pixel-for-pixel against the corresponding reflected right cell;
decoded WebPs must match those PNG frames. This preserves the approved arm
motion without relying on a new generated interpretation.
See [checks.json](checks.json) and [export-record.json](export-record.json).

The right walk has Bader's visual acceptance. In-game playback/ground contact,
camera/proportion matching, idle transitions, game/replay integration and
Chrome/Firefox performance remain
pending. Runtime promotion is recorded separately above; gameplay rules are unchanged.
