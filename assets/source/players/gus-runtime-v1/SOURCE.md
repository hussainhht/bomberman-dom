# Gus — approved animation promotion

Promoted 2026-10-31 at Bader's explicit request to put the finished Gus
animations in the players folder. Owner: Bader; reviewers: Qasim and Hussain.

Runtime files are [idle.png](../../../../public/assets/players/gus/idle.png),
[walk.png](../../../../public/assets/players/gus/walk.png) and the combined
[sprite.json](../../../../public/assets/players/gus/sprite.json).
The approved [napkin/glasses idle](../gus-napkin-idle-v1/SOURCE.md) and
[right walk/mirrored left](../gus-topdown-walk-v3/SOURCE.md) are copied without
pixel changes, including the retained up/down facings. No new image generation
or portrait is introduced. Existing portrait pixels remain unchanged.

The idle uses eight frames with durations 2200/300/500/500/350/250/350/350 ms,
total 4800 ms. Walk remains six frames at 120 ms, total 720 ms. Both have
48 × 64 CSS/design cells at 4× raster density, anchor (24, 56), and four rows
ordered up/right/down/left. The combined metadata is also saved as
[preview-metadata.json](preview-metadata.json) for synchronous presentation use.

The existing fixture display clock selects Gus idle frames through a bounded
serializable action. Live presentation and offline replay select the same idle
pose from supplied match time, so paused/frozen match time cannot advance the
animation. The scene uses all eight idle columns and the correct CSS background
size; no new timer/driver or network/replay field is added. Movement retains the
existing six-frame walk clock. Walter's separate breathing rig is unchanged.

[promotion-record.json](promotion-record.json) records source/output hashes and
the previous placeholder hashes. Previous Gus idle/walk/metadata/portrait files
are preserved in [previous/](previous/). The legacy placeholder builder skips Gus
so it cannot overwrite the selected artwork. Reproduce with
`python3 scripts/art/promote-gus-animations.py`; append `--check` to verify.

Focused tests cover the 4800-ms boundary and all eight columns, walk/elimination
bounds, fixture action validation and preservation of coordinates/other players,
identical live/replay timing, and frozen playback time. Type checking and the
production build pass. [checks.json](checks.json) records verification. A browser
was not available for native playback; in-game readability, transitions,
Chrome/Firefox and measured performance qualification remain pending.

## Parade-rest replacement — 2026-10-31

Bader later selected [parade rest and three service fidgets](../gus-parade-idle-v2/SOURCE.md).
That package supersedes this idle in `players/gus`, retains the selected walk,
and archives this runtime set. This source/check evidence remains historical;
the older promotion preserves the later selected runtime idle/metadata.
