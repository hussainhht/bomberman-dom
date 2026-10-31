# Walter walk animation candidate v2 — 2026-10-30

**Top-down rebuild — 2026-10-31:** The
[current roster walk-review set](../../assets/source/players/roster-topdown-walk-v2/SOURCE.md)
recreates Walter using Gus's approved camera/poses while keeping his yellow
coverall and neck respirator. Earlier Walter sheets below remain history.

**Left-walk selection update — 2026-10-31:** Bader requested the same right-to-left
mirror used for Gus. The [current derived Walter sheet and preview](../../assets/source/players/roster-mirrored-walk-v1/SOURCE.md)
use this package's final right frames reflected exactly for left; up/right/down
are preserved. The v2 files below remain the unchanged source/history.

Bader requested walk animations matching the current smooth chibi Walter,
including the yellow suit and grey/pink respirator hanging below his beard.
Owner: Bader. Reviewers: Qasim and Hussain. Artwork is generated and exported for
review; final visual acceptance and game integration remain pending.

- [Four-direction animated preview](../../public/assets/review/walter-neckmask-walk-v2/preview.webp)
  arranges up/right above down/left.
- Individual loops: [up](../../public/assets/review/walter-neckmask-walk-v2/up.webp),
  [right](../../public/assets/review/walter-neckmask-walk-v2/right.webp),
  [down](../../public/assets/review/walter-neckmask-walk-v2/down.webp),
  [left](../../public/assets/review/walter-neckmask-walk-v2/left.webp).
- [Transparent sprite sheet](../../public/assets/review/walter-neckmask-walk-v2/walk.png)
  and [metadata](../../public/assets/review/walter-neckmask-walk-v2/sprite.json).
- [Originals, exact prompts, provenance and checks](../../assets/source/players/walter-neckmask-walk-v2/SOURCE.md).

Bader rejected v1's changing head size. V2 corrects the generated heads and uses
crown-based uniform pose scaling/registration rather than total figure height
and boot position. Each facing's six frames now have identical measured crown
width and top position in the export. [V1 originals and previews](../../assets/source/players/walter-neckmask-walk-v1/SOURCE.md)
remain historical. The source record documents the measurement's limits; this
does not claim pixel-identical head artwork or complete gait acceptance.

There are six generated frames per direction at the retained 120 ms timing,
720 ms per loop. The sheet is 1152 × 1024 raster pixels at 4× density, representing
48 × 64 CSS/design cells and anchor (24, 56). Rows are up/right/down/left.
These exports use smooth alpha and Lanczos preparation. The animated WebPs are
review files, while PNG is the intended DOM/CSS runtime format.

Rebuild with `python3 scripts/art/export-walter-walk-v2.py`; verify reproducibility
with `python3 scripts/art/export-walter-walk-v2.py --check` (requires Pillow).
The exporter checks crown scale/position, bounds, cell uniqueness and recorded output bytes.
The sheet and preview composite were inspected, and `git diff --check` passed.
These checks do not establish natural movement: generated anatomy/foot contact,
loop wrap, scale against idle and native-size gait remain visual-review items.
Browser discovery during v1 returned no available browser, so actual animated browser,
arena/lobby, live/replay, Chrome/Firefox and performance checks remain pending.
No game code or current idle asset was replaced by this artwork-only delivery.
