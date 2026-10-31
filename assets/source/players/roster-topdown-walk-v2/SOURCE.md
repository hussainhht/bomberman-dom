# Roster walks rebuilt from Gus's approved motion

Prepared 2026-10-31. Bader requested Walter, Jesse, Mike and Hank match Gus's
top-down camera, avoid duplicate arms and use alternating forward/back swings.
Owner: Bader; reviewers: Qasim and Hussain. All four rebuilt walk sets are now
installed in their players folders. Matching static neutral standing views are
also installed for Jesse/Mike/Hank so the former procedural placeholders do not
reappear between steps. Walter's selected breathing idle is preserved, and his
new walk is enabled in fixture/live/replay presentation. Portraits are unchanged.

## View the rebuilt walks

- [All four directions](../../../../public/assets/review/roster-topdown-walk-v2/preview.webp)
  — columns Walter, Jesse, Mike, Hank; rows up, right, down, left.
- [Normal side comparison](../../../../public/assets/review/roster-topdown-walk-v2/side-preview.webp)
  and [slow side comparison](../../../../public/assets/review/roster-topdown-walk-v2/side-slow.webp)
  — same character columns, right above mirrored left. Slow review has a gray matte.
- Direction loops: [up](../../../../public/assets/review/roster-topdown-walk-v2/up.webp),
  [right](../../../../public/assets/review/roster-topdown-walk-v2/right.webp),
  [down](../../../../public/assets/review/roster-topdown-walk-v2/down.webp),
  [left](../../../../public/assets/review/roster-topdown-walk-v2/left.webp).
- Contact sheets: [up](../../../../public/assets/review/roster-topdown-walk-v2/up-contact.png),
  [right](../../../../public/assets/review/roster-topdown-walk-v2/right-contact.png),
  [down](../../../../public/assets/review/roster-topdown-walk-v2/down-contact.png),
  [left](../../../../public/assets/review/roster-topdown-walk-v2/left-contact.png).

| Character | Four-facing preview | Full PNG | Metadata |
| --- | --- | --- | --- |
| Walter | [Walter](../../../../public/assets/review/roster-topdown-walk-v2/walter_white/preview.webp) | [Sheet](../../../../public/assets/review/roster-topdown-walk-v2/walter_white/walk.png) | [Metadata](../../../../public/assets/review/roster-topdown-walk-v2/walter_white/sprite.json) |
| Jesse | [Jesse](../../../../public/assets/review/roster-topdown-walk-v2/jesse/preview.webp) | [Sheet](../../../../public/assets/review/roster-topdown-walk-v2/jesse/walk.png) | [Metadata](../../../../public/assets/review/roster-topdown-walk-v2/jesse/sprite.json) |
| Mike | [Mike](../../../../public/assets/review/roster-topdown-walk-v2/mike/preview.webp) | [Sheet](../../../../public/assets/review/roster-topdown-walk-v2/mike/walk.png) | [Metadata](../../../../public/assets/review/roster-topdown-walk-v2/mike/sprite.json) |
| Hank | [Hank](../../../../public/assets/review/roster-topdown-walk-v2/hank/preview.webp) | [Sheet](../../../../public/assets/review/roster-topdown-walk-v2/hank/walk.png) | [Metadata](../../../../public/assets/review/roster-topdown-walk-v2/hank/sprite.json) |

## Generation and motion

Tool: built-in `image_gen.imagegen`, fifteen new calls: twelve walk atlases and
three matching four-view neutral atlases, all with transparent background
enabled. Each up/right/down atlas is a character-identity edit of Gus's approved
pose/camera template. Image 1 fixes motion, projection and chibi proportions;
the actor reference fixes face/outfit; front/back calls also reference the new
right-facing actor for consistency. The camera is elevated, with visible crown,
shoulder/shoe tops and foreshortened body, keeping cardinal screen directions.
Gus's identity is replaced, not reused as the other characters' face/clothing.

Each right atlas keeps the same two-arm storyboard: near arm back/down/forward/
forward/down/back, far arm forward/down/back/back/down/forward. The far fist
must visibly emerge in front at poses 1 and 6, and behind at 3 and 4. There are
two shoulder/arm chains, without extra sleeves/floating hands or simultaneous
duplicate positions. The approved front/back templates retain opposing arm/leg
phases. Back views contain actual rear clothing/scalp/beanie, without front
faces/beards/mask plates painted on the back.

Walter retains bald head, glasses, goatee, yellow coverall, gloves, dark boots
and gray respirator with pink cartridges at his neck. Jesse keeps the charcoal
beanie, red hoodie, blue jeans and sneakers; Mike keeps bald/gray-bearded face,
pale-yellow button shirt and olive trousers; Hank remains stocky, bald and
clean-shaven in a khaki short-sleeve shirt and navy trousers.

Unchanged originals are `<character>-<up|right|down>.png` in this directory.
All fifteen exact briefs are in [prompts/](prompts/); original tool-output paths,
prompt/reference/source hashes are in [provenance.json](provenance.json).
Model version/seed were not exposed. The cropped Walter identity reference is
documented in [reference-record.json](reference-record.json). No downloaded
artwork, manual drawing or exclusive-ownership/license claim is introduced.

The neutral originals are [Jesse](jesse-neutral.png), [Mike](mike-neutral.png)
and [Hank](hank-neutral.png), each a 2×2 up/right/down/left atlas. Their briefs
request planted feet, two arms down and empty hands, not a new idle gesture.
The packed Gus neutral reference is recorded in
[neutral-template-record.json](neutral-template-record.json).

## Preparation and verification

Run `python3 scripts/art/export-roster-topdown-walk.py`, or append `--check`
to verify reproducibility (Pillow required). The wrapper reuses Gus's exporter:
conservative alpha ≤8 cleanup, shared initial scale per facing, Lanczos sampling,
bounded uniform whole-pose crown registration, and exact per-frame right-to-left
reflection. No isolated-head/hand/boot compositing or body warping occurs.

Each actor's `selection.json` names the three generated atlases and mirrored
left. Walter down, Hank down and Jesse right use the actual clear row gutter at
y = 502 instead of nominal 512, retaining full crowns/shoe contours. This is
mechanical crop calibration; no source pixels are repainted or truncated.

Sheets remain 1152 × 1024 RGBA8/sRGB, six columns × four rows, 192 × 256 raster
cells at 4× density for 48 × 64 CSS cells; anchor (24, 56), 120 ms per frame /
720-ms cycle. The slow side comparison uses 360 ms per pose without changing
metadata. Each facing's six opaque crown widths/tops match, with bounded center
registration. [export-record.json](export-record.json) contains all per-actor
records, source regions, factors, frame/output hashes and reflection mappings.

Validation covers 72 independently generated poses, 24 exact mirrored poses,
96 clear-margin smooth-alpha cells, source/prompt/reference hashes, six-frame
timing and decoded WebP equality to PNG compositions. All three directional
contact sheets and originals were visually inspected for two-arm anatomy,
opposing side swings, full contours, identity/outfit and rear-view occlusion;
this is not an automated anatomical detector. See [checks.json](checks.json) and
[arm-review.json](arm-review.json).

Install/check with `python3 scripts/art/promote-roster-topdown.py` (append
`--check` for verification). The new walk PNGs are copied unchanged into
`public/assets/players/{walter_white,jesse,mike,hank}`. Walter's idle PNG,
durations and breathing-rig metadata are retained byte-for-byte. The three new
neutral atlases are cropped, uniformly scaled to the walk's crown width, and
rigidly sole-registered to (96, 224) raster pixels; their 4× idle sheets have
one frame per direction. Full runtime metadata snapshots, frame regions/scales,
output hashes and previous-file hashes are in
[runtime-promotion-record.json](runtime-promotion-record.json). Older runtime
files are preserved in [runtime-previous/](runtime-previous/). Portraits are
unchanged and the legacy procedural builder skips the selected smooth assets.

The view now uses Walter's walk sheet while moving, including offline replay;
the breathing rig/feet layer applies only to idle. The existing Walter preview
URL also accepts `pose=walk`. No new timer, gameplay rule or replay/network field
is introduced. Unique Jesse/Mike/Hank idle behaviors remain Open; their matching
neutral stands are static placeholders until those behaviors are selected.
Final native-speed gait/foot contact, small-size readability, idle transitions,
matching-scene review and Chrome/Firefox/performance qualification remain
pending. No browser was available for native playback.

## Jesse idle follow-up — 2026-10-31

Bader subsequently selected Jesse's restless idle and three fidgets, now recorded
and installed by [jesse-idle-fidgets-v1](../jesse-idle-fidgets-v1/SOURCE.md).
This package's Jesse neutral remains historical provenance. Its older promotion
script retains the selected Jesse runtime fidgets; rebuilt walk/portrait stay
unchanged. Mike/Hank's unique behaviors remain Open.

Walter also received the separately selected [purity-check fidget](../walter-purity-idle-v1/SOURCE.md).
This older promotion preserves its merged runtime metadata; the original walk
and breathing PNG remain selected.
