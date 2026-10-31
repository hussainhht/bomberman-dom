# Gus up/down top-down camera match v3

Bader requested that up/down use the same angle as left/right, then explicitly
clarified that this means the **top-down camera tilt**. Recorded 2026-10-31.
Scope: Gus parade rest, tie/nametag, cloth wipe and disarming-smile idle sheets.
Existing right/left pixels, selected walk/portrait, frame counts, timing and
metadata stay unchanged. Owner Bader; reviewers Qasim/Hussain. Camera/aesthetic
acceptance and native playback review remain pending.

Built-in `image_gen.imagegen`, ten calls, true transparency requested. Exact
prompts, tool paths and copied-original/input hashes are in
[provenance.json](provenance.json), with prompts in [prompts/](prompts/).
Model version and seed were not exposed. No downloaded art, new external
license claim or exclusive-ownership claim is introduced.

[targets/](targets/) contains the pre-correction up/down direction cells packed
into the original atlas grids and uniformly enlarged 2× as edit targets.
[target-record.json](target-record.json) records the source/grid/resampling.
The approved side-camera reference packs the unchanged right/left runtime
neutral poses; the larger right-source reference retains the existing native
original. Reference crops/hashes are in [reference-record.json](reference-record.json).
Corrected up/down neutral poses then supply the overhead camera/proportion
references for their fidgets. These are creative imagegen redraws of the camera
projection, not vertical stretching or repainting through Python.

The first down correction returned a turnaround instead of four down-facing
poses. It remains in `base-down.png`; only its correct down cell was used as a
camera reference for later work. `base-down-v2.png` supplies the final base row.
Two regenerated down tie poses acquired an unwanted white prop; the selected
`tie-down-no-prop.png` removes it and retains bare-hand tie/badge gestures. The
rear smile holds the generated side glance for its hidden-expression beat,
avoiding an unintended glance in the opposite direction. Actual whole-cell
choices are in the parent [selection.json](../selection.json).

The exporter uses [camera-reference.json](camera-reference.json), also selected
at the parent source root: front/rear cap width now follows the retained side
crown-scale reference instead of the previous smaller front/rear scale.
Whole-pose crop/Lanczos/cap registration and rigid sole registration remain
mechanical. No isolated-head compositing, hand drawing or body warping. All
poses retain 192×256 raster/48×64 CSS cells at 4× density and anchor (24,56).
Logical axes and simulation positions are unchanged.

Run `python3 scripts/art/export-gus-parade-idle.py --check` from repository root.
The check verifies the eight replaced up/down rows, eight pixel-identical side
rows, unchanged metadata, head-cap widths, sole alignment, transparency/bounds,
exact left reflection and decoded WebP timing/pixels. Cap measurements alone
do not prove camera equivalence; final decoded poses were compared visually
for crown/shoulder/shoe top planes, foreshortening, rear occlusion and anatomy.

Installed runtime is [players/gus](../../../../../public/assets/players/gus/).
Original review URLs also show the new rows. Versioned [camera previews](../../../../../public/assets/review/gus-parade-idle-camera-v3/)
avoid stale preview caching; their four panels are up/right/down/left.
`camera-comparison.png` shows before on top and corrected below, with the same
column order. Production CSS uses the new camera revision query key.

[previous-runtime/](previous-runtime/) preserves all files before this correction.
Previous selection, export/check records, metadata and exporter source snapshot
are also retained here. The archive is provenance; the exporter snapshot must
be restored to its original script location/source configuration to reproduce
its original paths. The original v2 generations/prompts remain in the parent.

[checks.json](checks.json) records actual checks and limits. Native browser
connection returned “No browser is available”; Chrome/Firefox motion,
transitions and performance qualification remain pending. Export and visual
frame inspection do not establish those checks.
