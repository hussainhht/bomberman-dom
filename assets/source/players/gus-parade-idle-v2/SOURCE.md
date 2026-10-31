# Gus parade rest and service fidgets v2

**Current camera revision:** Bader requested matching up/down top-down tilt to
the existing side views. [Camera match v3](camera-match-v3/SOURCE.md) records the
new redraws, preserved side pixels/timing and before/after comparison. Initial
v2 production history below remains as provenance; current checks include the
camera correction.

Bader's replacement brief, recorded 2026-10-31. Base: military parade rest,
feet shoulder-width apart, hands clasped behind the small of his back, straight
spine, barely perceptible breathing and a neutral customer-service half-smile.
Fidgets: align the blue tie and tap the Los Pollos nametag flat; retrieve a
white cloth from a pocket, precisely wipe an invisible counter smudge, inspect,
fold into quarters and stow; or glance aside, smile/nod politely and abruptly
return to cold forward neutrality. The cold beat holds briefly before the base
half-smile returns. Rear expressions are naturally occluded; the back-facing
smile sheet conveys its glance/nod without putting a face on the rear scalp.
No apron, physical counter or gameplay mechanic is added. Owner Bader;
reviewers Qasim/Hussain. Final visual acceptance remains pending.

Initial v2: built-in `image_gen.imagegen`, transparent output, sixteen calls: three base
atlases, nine fidget atlases and four correction/detail calls. Exact prompts,
copied originals/tool paths and input/output hashes are in
[provenance.json](provenance.json); prompt files are alongside it. Model version
and seed were not exposed. Existing Gus originals/neutral exports supplied the
identity; selected base crops supplied the fidget pose/camera references.
[reference-record.json](reference-record.json) records the crops/hashes. No new
downloaded imagery or external license/exclusive-ownership claim is introduced.

Initial rear smile generation incorrectly turned the whole character forward;
the selected correction keeps head/body facing away. Rear wiping initially
swapped the cloth hand and put folding hands over his back. Corrected whole
poses keep the active hand on screen right and folding naturally in front,
mostly hidden by the torso. One separate draw keyframe preserves that same hand.
A side reach correction bends the wrist/elbow closer so the entire cloth fits
inside the retained frame. All attempts remain as originals, with actual
choices in [selection.json](selection.json). Rear base frame 1 had a larger
body bob; its selected replacement holds the generated peak-breath pose, keeping
rear base crown travel within one raster pixel. No new pose was painted.

Run `python3 scripts/art/export-gus-parade-idle.py`; append `--check` to verify
reproducibility and decoded WebP timing/pixels. Pillow is required. The exporter
reuses existing mechanical extraction/registration helpers: source-column clear
gutters, whole-body component bounding-box extraction with a contour margin,
alpha <=8 cleanup, uniform whole-pose Lanczos resampling, charcoal cap-width
registration to prior Gus and rigid sole-bottom registration. The cap region
is measured without recoloring/masking output. A taller temporary canvas retains
sole pixels until grounding. No isolated-head compositing, body warping, painted
hands or palette reduction. Left is an exact reflection of final right frames,
including clothing/lighting. The prior independently drawn left idle is archival.

Installed [runtime folder](../../../../public/assets/players/gus/): `idle.png`
(4 columns), `idle-tie.png` (8), `idle-wipe.png` (12), `idle-smile.png` (6) and
merged `sprite.json`. All use four rows up/right/down/left, 192×256 raster cells
displayed at 48×64 CSS, sourcePixelRatio 4, anchor (24,56). The new idle appearance
includes the requested dark blue tie and small white GUS/chicken-emblem nametag.
Selected six-frame walk and portrait PNGs remain byte-identical; the complete
previous idle/walk/portrait/metadata set is in [previous-runtime/](previous-runtime/).
The older Gus promotion preserves these newly selected idle/metadata files.

[Animated review exports](../../../../public/assets/review/gus-parade-idle-v2/)
include every state/direction, contact sheets and four-direction previews
(panel order up/right/down/left). Isolated fidget previews loop for inspection;
runtime plays a fidget once between parade-rest sections. Per-frame/trigger
tuning is owned by [preview-metadata.json](preview-metadata.json). Selection is
seeded by supplied identity and idle-time window. Existing fixture/live/replay
clocks drive it, with no new timer or authoritative/wire/captured-match field.
Movement, turning, elimination, clock rewind or context reset interrupts the
fidget. View/session bookkeeping is bounded to four players and pruned/cleared
on lifecycle changes. Character display data carries only variant/frame choices.

[checks.json](checks.json) records the actual environment/results. Decoded final
poses were visually inspected for top-down facing, two-arm anatomy, clasped
hands, cloth continuity, rear occlusion and smile timing. Mechanical checks cover
120 raster cells, exact 30-cell reflection, constant per-facing cap width, sole
alignment, alpha/bounds and 150 logical preview samples. A held rear base frame
is coalesced by WebP, giving 149 decoded frames without changing timing.
These checks do not prove identical head pixels, final aesthetic acceptance or
native smoothness. Browser setup returned “No browser is available”; Chrome/
Firefox transitions, motion and performance qualification remain pending.
