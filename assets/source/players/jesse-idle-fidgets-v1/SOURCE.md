# Jesse restless idle and fidgets v1

Bader's brief, recorded 2026-10-31: restless weight shifts, bent knees, small
toe taps/shuffles, hands deep in hoodie pockets and shoulder bounce. Secondary
gestures are beanie/collar tug, a loose “Yo” flick/point with visual mutter, and
an early-2000s silver flip-phone check/glare/snap/pocket/sigh. The phone has no
gameplay effect; no sound or speech bubble was added. Owner Bader; reviewers
Qasim and Hussain. Mike/Hank's unique idle choices remain Open.

Built-in `image_gen.imagegen`, transparent output: sixteen calls, comprising
twelve state/facing atlases and four correction/detail calls. Exact prompts are
in [prompts/](prompts/), every copied original/tool path/input/hash is in
[provenance.json](provenance.json). References retain the previously selected
Jesse neutral identity from the Gus-matched walk package; its crops/hashes are
in [reference-record.json](reference-record.json). The snap reference is cell 6
of the original phone-down atlas, crop (384,512,768,1024). These are AI-generated
project assets based on the established character brief, with no third-party
downloaded artwork or new external license claim.

The whole-sheet phone-down correction retained the unwanted comic marks and is
kept as a discarded original. A separate corrected whole pose replaces only its
snap cell. Rear phone art initially switched hands; selected whole poses from
the repair and two-pose detail strip keep the active hand on screen right.
[selection.json](selection.json) records those choices. Original inputs remain.
Left exactly mirrors the final right frames; no newly generated left anatomy.

Run `python3 scripts/art/export-jesse-idle-fidgets.py` from the repository root;
`--check` verifies reproducibility. Pillow is required. Processing is mechanical:
alpha <=8 cleanup, grid crop, whole-pose Lanczos resampling and crown registration.
The charcoal cap's largest connected neutral-color region measures scale without
including skin/red sleeves during a beanie tug. This measurement never recolors
or masks the exported art. All states match each facing's selected walk cap width,
with fixed crown top/center. No isolated head compositing, painting, body warping
or pose synthesis. Small foot/knee/shoulder motion stays within the same frame.

Installed [runtime assets](../../../../public/assets/players/jesse/): `idle.png`
(6 poses), `idle-beanie.png` (8), `idle-yo.png` (6), `idle-phone.png` (8), and
`sprite.json`. Four rows are up/right/down/left; each 192×256 raster cell displays
at 48×64 CSS pixels, anchor (24,56), sourcePixelRatio 4. Prior runtime is retained
in [previous-runtime/](previous-runtime/). Walk and portrait stay byte-identical.
The older roster promotion skips Jesse runtime after this package is installed.

[Animated review exports](../../../../public/assets/review/jesse-idle-fidgets-v1/)
include each state/direction WebP, contact sheets and four-direction previews
(panel order up/right/down/left). These isolated previews loop each gesture for
inspection; runtime fidgets play once between base-loop sections. Per-frame
durations and initial trigger tuning live in [preview-metadata.json](preview-metadata.json).
Seeded identity/window selection gives intermittent variation without ambient
randomness. Existing fixture/live/replay clocks drive it. Walking, turning,
elimination, clock rewind or context reset interrupts/restarts the base loop.
Bounded view/session bookkeeping lives outside authoritative/captured match data.

Checks and environment are recorded in [checks.json](checks.json). Decoded poses
were visually inspected for two-arm anatomy, pocketed unused hands and consistent
phone hand; crown widths, exact mirrors, transparency and frame timing are checked
mechanically. These checks do not prove identical head pixels or final aesthetic
acceptance. Native browser setup returned “No browser is available”; Chrome/Firefox
motion/transitions and performance qualification remain pending.
