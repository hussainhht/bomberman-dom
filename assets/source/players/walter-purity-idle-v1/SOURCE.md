# Walter purity-check idle v1

Bader's selected brief, recorded 2026-10-31: produce an Erlenmeyer flask filled
with glowing pale-blue liquid; use the other hand's eye dropper to add clear
reagent; a compact pale-blue/white vapor puff rises from the neck; swirl in three
practiced wrist circles; inspect the meniscus at eye level with a head tilt,
give a tiny satisfied nod and stow the props. Cosmetic animation only. Owner
Bader; reviewers Qasim and Hussain. Final visual acceptance remains pending.

Built-in `image_gen.imagegen`, transparent output, ten calls: three initial
16-pose directional atlases and seven correction/detail calls. Exact prompts,
input paths/hashes and copied original/tool paths/hashes are in
[provenance.json](provenance.json). Prompt files are beside that record. Tool
model version and seed were not exposed. Original identity references are the
selected neck-mask idle v6; [reference-record.json](reference-record.json) records
neutral/action crops. Existing bald head, glasses, goatee, yellow suit, gloves,
boots and grey respirator with pink filters hanging below the beard are retained.
No new downloaded artwork or external license claim was introduced.

All original generations remain, including discarded corrections. The initial
up atlas placed front suit details beneath the rear head; `up-v2.png` supplies
the folded-hood back view. Some initial poses switched the flask hand. Corrected
down wrist phases keep it on screen right; side pocket/inspection poses preserve
the holding arm. During the side inspection the free hand steadies the neck
while the holding hand supports the base. Corrections generated from neutral
references initially lengthened the body; final pocket/inspection/swirl edits
use cropped action references to retain compact proportions. Every selected
whole pose/grid cell is recorded in [selection.json](selection.json).

Run `python3 scripts/art/export-walter-purity-idle.py` from the repository root;
`--check` verifies reproducibility and decoded preview timing/pixels. Pillow is
required. Processing is mechanical: source-column gutter detection, whole-body
component bounding-box extraction with a small contour margin, alpha <=8 cleanup,
whole-pose Lanczos resampling and scalp-width registration to the prior idle,
then rigid sole-bottom registration to the prior idle anchor. The skin-colored
scalp component measures size without treating raised glass/vapor as the crown;
this measurement never recolors or masks exported art. Head position may tilt/bob
with the action while scale stays registered. No painting, isolated-head
compositing or body warping. Left exactly mirrors the final right poses.

[sequence.json](sequence.json) expands sixteen selected story keyframes into
24 timeline columns: four generated wrist-circle phases repeat three times.
The side dropper-away beat holds the first swirl pose after the dropper has
disappeared; the following swirl starts from that pose. This is an intentional
hold, not additional synthesized anatomy. WebP coalesces those two adjacent
identical holds in the side previews; decoded timeline intervals still match
the PNG columns and durations exactly.

Installed [runtime files](../../../../public/assets/players/walter_white/):
`idle-purity.png` and merged `sprite.json`. Cells are 192×256 raster/48×64 CSS,
four rows up/right/down/left, 4× source density, anchor (24,56). The 24-column
sheet is 4608×1024 raster/1152×256 CSS. Original idle/walk PNGs, breathing timings,
idleMotion and walk metadata stay unchanged; [previous-runtime/](previous-runtime/)
retains the earlier files. Legacy exporters preserve the new merged metadata.

[Review exports](../../../../public/assets/review/walter-purity-idle-v1/) include
each facing's animated WebP, a four-direction preview (up/right/down/left panels),
the sixteen-keyframe contact sheet, packed PNG and metadata. Review animations
loop the complete check; runtime plays it once between breathing sections.
The [manifest](preview-metadata.json) owns initial review timing: a 4610-ms check
and seeded cosmetic trigger within idle windows. Fixture/live/offline replay
reuse their existing supplied clocks. Movement, turning, elimination, rewind or
context reset interrupts it. View/session bookkeeping is bounded to four players
and cleared/pruned on lifecycle changes, outside authoritative/captured state.
The old upper-body breathing/feet rig is disabled during the full purity pose.

[checks.json](checks.json) records the actual environment/results. Exported decoded
keyframes were visually reviewed for top-down facing, two arms, a single flask,
hand continuity, folded rear hood and clear vapor. Mechanical scalp-width,
grounding, mirror, transparency, source/hash and encoded-timeline checks are not
proof of identical head pixels or native motion acceptance. Browser connection
returned “No browser is available”; Chrome/Firefox transitions, smoothness and
performance qualification remain pending.
