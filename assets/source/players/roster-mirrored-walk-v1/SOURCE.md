# Walter, Jesse, Mike and Hank — mirrored left walks

**Follow-up:** Bader requested a full top-down/arm-motion rebuild matching Gus.
Use the [new walk-review set](../roster-topdown-walk-v2/SOURCE.md) for current
artwork review. This earlier exact-mirror package remains unchanged history.

Prepared 2026-10-31. After accepting Gus's mirrored left walk, Bader requested
the same operation for every other character. Owner: Bader; reviewers: Qasim
and Hussain. Each left frame is an exact horizontal reflection of that
character's existing final right frame, with chronological order preserved.
There are no new image-generation calls, redraws, resampling or anatomy edits.

## View the results

- [All four walking left](../../../../public/assets/review/roster-mirrored-walk-v1/left.webp)
  — Walter, Jesse, Mike, Hank from left to right.
- [Right/left comparison](../../../../public/assets/review/roster-mirrored-walk-v1/preview.webp)
  — same character columns; right row above mirrored-left row.
- [Slow comparison](../../../../public/assets/review/roster-mirrored-walk-v1/slow-preview.webp)
  — 360 ms per pose on a solid gray review matte.
- [All left frames](../../../../public/assets/review/roster-mirrored-walk-v1/left-contact.png)
  — rows Walter, Jesse, Mike, Hank; six chronological columns.

| Character | Left loop | Complete walk PNG | Metadata |
| --- | --- | --- | --- |
| Walter | [Walter](../../../../public/assets/review/roster-mirrored-walk-v1/walter_white/left.webp) | [Sheet](../../../../public/assets/review/roster-mirrored-walk-v1/walter_white/walk.png) | [Metadata](../../../../public/assets/review/roster-mirrored-walk-v1/walter_white/sprite.json) |
| Jesse | [Jesse](../../../../public/assets/review/roster-mirrored-walk-v1/jesse/left.webp) | [Sheet](../../../../public/assets/review/roster-mirrored-walk-v1/jesse/walk.png) | [Metadata](../../../../public/assets/review/roster-mirrored-walk-v1/jesse/sprite.json) |
| Mike | [Mike](../../../../public/assets/review/roster-mirrored-walk-v1/mike/left.webp) | [Sheet](../../../../public/assets/review/roster-mirrored-walk-v1/mike/walk.png) | [Metadata](../../../../public/assets/review/roster-mirrored-walk-v1/mike/sprite.json) |
| Hank | [Hank](../../../../public/assets/review/roster-mirrored-walk-v1/hank/left.webp) | [Sheet](../../../../public/assets/review/roster-mirrored-walk-v1/hank/walk.png) | [Metadata](../../../../public/assets/review/roster-mirrored-walk-v1/hank/sprite.json) |

Each character folder also contains unchanged up/right/down WebPs and a
four-facing `preview.webp` arranged up/right above down/left. Gus's accepted
[separate walk package](../gus-topdown-walk-v3/SOURCE.md) is untouched.

## Sources and operation

[selection.json](selection.json) identifies each current source package:
Walter uses the [neck-mask walk v2](../walter-neckmask-walk-v2/SOURCE.md);
Jesse, Mike and Hank use the
[four-direction roster walks](../roster-directional-walk-v1/SOURCE.md).
Those records retain the generated originals, prompts, tool provenance and
earlier review limits. All originals and earlier exports remain unchanged.
This package introduces no new external artwork, license or ownership claim.

The explicit user instruction selects mirroring instead of the earlier
independent-left-generation briefs for these four characters. Pillow
`FLIP_LEFT_RIGHT` is applied to each **final registered right cell**, not the
whole six-column strip, so time order stays unchanged. The entire old left cell
is replaced, including transparent pixels; it is never alpha-overlaid on the
old figure. This avoids leaving old limbs behind. Right/up/down PNG cells and
source WebP bytes are preserved; metadata bytes are copied unchanged. The
centered anchor (24, 56) remains valid after reflecting a 48-design-pixel cell.
Clothing asymmetry and lighting are reflected exactly as requested.

## Reproduction and checks

Run `python3 scripts/art/export-roster-mirrored-walk.py`, or append `--check`
to verify reproducibility (Pillow required). The source packages are read-only.
[export-record.json](export-record.json) records every source input/output hash
and final frame-pixel hash, not an invented generation prompt for this operation.

The PNG contract remains 1152 × 1024 RGBA8/sRGB, six columns and four rows in
up/right/down/left order; 192 × 256 raster cells at 4× density for 48 × 64 CSS
cells; 120 ms per frame and a 720-ms cycle. The slow review uses 360 ms without
changing metadata. Smooth alpha and every original right-frame pixel are
retained through the reflection.

Validation checks all 24 reflected left cells against their right counterparts,
72 unchanged up/right/down cells, exact copied metadata/loops and source hashes,
and decoded WebP frames against corresponding PNG compositions. Existing Gus
exports remain unchanged. [checks.json](checks.json) records the results.

The source right walks retain their existing camera, anatomy/gait and visual
review limits. This operation does not establish new visual acceptance of all
right walks. Native motion, idle transitions, arena/lobby/replay integration and
Chrome/Firefox/performance acceptance remain pending. No current runtime assets,
gameplay code or idle animations are replaced.
