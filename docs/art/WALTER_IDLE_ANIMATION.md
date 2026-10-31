# Walter neck-mask breathing and blinking idle — 2026-10-30

**Approved behavior:** Bader explicitly requested an actual idle with slight
movement, breathing and blinking. This supersedes the static-idle restriction
for Walter only. Owner: Bader. Reviewers: Qasim and Hussain. Smooth art, 4× raster
density, logical size/anchor, cardinal facings and gameplay are retained.

**Neck-mask appearance — 2026-10-30:** Bader supplied a photo and corrected the
mask to a grey respirator with pink/magenta filter cartridges hanging around the
neck below his beard, resting on the yellow collar/upper chest. The current v6
source set follows that colour/placement. Nose, mouth, full goatee and glasses
stay visible; the head harness is removed. Back view shows the neck strap and
small pink cartridge edges. This supersedes the face-worn charcoal v5 mask.
Clothing remains cosmetic with no immunity or new pickup. Earlier unmasked v4
and face-mask v5 sources/runtime exports remain archived. Owner: Bader;
reviewers: Qasim and Hussain.

**Current grounded motion pass — 2026-10-30:** Bader rejected the faint motion
and whole-body hover as underwhelming. The current implementation pins a neutral
soles layer below CSS y = 46 while the upper layer breathes around (24, 47).
The upper body expands, rises and leans continuously through the held blink poses.
Initial review tuning is 2.8 CSS pixels of crown travel, up to 2.5% width expansion
and 0.35° lean over 1,585 ms. These are implementation values for visual review,
not a new gameplay behavior or an accepted quality rating. This replaces the
previous 1.5-pixel whole-body translation.

The generated breathing/blink pose order and existing rig remain. Each body gets a stable
soles element and upper element through Rel3c; the shared clock drives only the
upper transform. Ground position, soles, shadow, labels and collision stay fixed.
Moving/eliminated Walter uses the ordinary neutral sprite. Replay pause/end
freezes the upper rig, and restart returns its neutral transform.

[Large single-character preview](http://127.0.0.1:5173/assets/review/walter-neckmask-idle-v6/down-large.webp)
uses 8× preparation directly from the original generated sources, not an enlarged
4× PNG. Runtime remains 4×. The multi-facing preview also uses the grounded rig.

## Artwork and export

[Sources, exact prompts and provenance](../../assets/source/players/walter-neckmask-idle-v6/SOURCE.md)
record six generated poses in each of four facings, edited from the unmasked
v4 directional sources with the selected neck-mask front view as design reference. The final set shows
relaxed/inhaling/peak/half-blink/closed-blink/exhaling poses; the rear view has
breathing only because its eyes are not visible. Source and prepared-sheet
inspection confirm the eye states and restrained shoulder/suit-fold movement.

- [idle.png](../../public/assets/players/walter_white/idle.png): 1152 × 1024,
  lossless RGBA8/sRGB, six columns and four rows up/right/down/left.
- [sprite.json](../../public/assets/players/walter_white/sprite.json): format 1,
  48 × 64 CSS frame, 24/56 CSS anchor and `sourcePixelRatio: 4`. Raster cells
  remain 192 × 256; the CSS sheet size is 288 × 256. Metadata describes only idle;
  Walter walk and portrait artwork remain separate work.
- Initial `frameDurationsMs`: **[900, 600, 900, 70, 100, 600]**, cycle **3,170 ms**.
  This is implementation tuning for visual review, not a gameplay timer.
- [Export record](../../assets/source/players/walter-neckmask-idle-v6/export-record.json)
  contains source regions, direction scales, alpha bounds, planted baseline and
  boot-center measurements, per-frame pixel hashes and output SHA-256.

The exporter uses one scale per direction and rigid boot registration, retaining
pose differences. Every raster baseline ends at y = 224 (CSS y = 56), boot-span
centers are within 0.125 CSS px of x = 24, and no prepared visible pixels clip.
Generated boot contours are not asserted pixel-identical. The continuous upper-layer rig supplements these source poses; the neutral
soles are drawn separately to prevent foot sliding or lift. No entire-body
translation is used.

## Animation integration

Normal live, fixture and replay arena views use the animated sheet while Walter
is stationary. Movement and elimination hold neutral until his walk/death art
is separately delivered; this does not imply a new gameplay state or action.

The fixture combines entity sync, upper-body breath amount and art selection in one scope-owned
rAF loop, dispatching serializable frame/offset values only when needed. Disposal cancels that
loop. Live play reuses its existing display loop and derives the idle frame from
authoritative match time. Replay derives the same frame from recorded match time:
pause stops time/frames/upper motion, restart selects neutral, and final match time freezes
the pose and body offset. No animation timer, DOM node or wall clock enters captured authoritative data.
Keyed sprite nodes remain in place and smooth CSS sampling is retained.

`frameDurationsMs` is an optional format-1 sheet field: a positive finite duration
for each column, taking precedence over uniform `frameDurationMs`. Legacy static
idle and uniform walk metadata keep their original interpretation. Frame selection
uses elapsed-time modulo the total cycle, so long gaps skip directly to the
correct phase without replaying missed intervals or queuing work.

## Preview and checks

With `npm run dev`, open the
[animated Rel3c arena](http://127.0.0.1:5173/?art=walter-neckmask-v6&pose=idle&facing=down).
Set `facing=up`, `right`, `down` or `left`. Earlier chibi-v2/v3, walter-idle-v4 and walter-gasmask-v5 queries alias this
current animation. The unrelated retired `walter-v1` through `walter-v4` pixel-art
queries stay disabled. A standalone
[lossless animated preview](http://127.0.0.1:5173/assets/review/walter-neckmask-idle-v6/preview.webp)
shows all four directions with grounded upper-body motion and blink timing. It samples motion
at about 30 FPS plus exact eyelid boundaries; unchanged samples may be coalesced
by WebP. Runtime motion uses the existing display/match/playback clock, not that file.

```sh
python3 scripts/art/export-walter-idle-animation.py
python3 scripts/art/export-walter-idle-animation.py --check
```

Checked on macOS arm64, Node 26.3.0, Pillow 11.3.0: reproducible export, complete
source/alpha bounds, frame/output hashes, 4× density and baseline registration;
`npm run check`, build and 71 focused client/match-consumer/replay-capture checks
pass. Tests cover all timing
boundaries and loop wrap, a long skipped interval, invalid timing, frame offsets,
unchanged geometry/input, moving/eliminated neutral, and matching live/replay
blink/motion selection with frozen/restarted captured time. Motion checks cover held
sprite frames, waveform bounds/continuity/wrap, grounded transforms, unchanged logical geometry and
invalid offset rejection. Existing replay player
pause/restart checks also pass. The focused command is:

```sh
node --import tsx --test tests/client/art-review.test.ts tests/client/player-animation.test.ts tests/client/arena.test.ts tests/client/roster-sprites.test.ts tests/client/combat-display.test.ts tests/client/match-display.test.ts tests/client/replay.test.ts tests/client/client-app.test.ts tests/client/match-consumer.test.ts tests/client/replay-capture.test.ts
```

The enlarged 384 × 512 review animation was decoded and its lower region
(y = 368 onward, equivalent to CSS y = 46) compared across every one of its
102 frames: the soles are identical. The crown travels continuously with the retained upper-body rig. Neutral, inhale-peak and
closed-blink stills were inspected together. This confirms readable pose travel
and fixed preview soles, not final native-size motion quality or browser behavior.

The neck-mask PNG and large WebP were fetched from the running local Vite preview;
their bytes/SHA-256 match the export record. Documentation links, source/prompt
hashes and `git diff --check` pass. The unmasked v4 and face-mask v5 runtimes remain archived.

No browser is connected. Rendered-loop smoothness, subtle contour/foot jitter,
Chrome/Firefox at native/minimum/FHD/DPR/zoom, actual node/disposal inspection and
demanding four-player/replay frame-drop/resource profiling remain pending.
Passing exports/tests or distinct pixel hashes alone do not establish those checks.

Previous static exports remain archived under the source records. The former
static [v3 review](WALTER_CHIBI_IDLE.md) is historical, not the active animation brief.

## Purity-check fidget follow-up — 2026-10-31

Bader selected an additional flask/dropper/vapor check, three wrist circles,
meniscus inspection and satisfied nod. [Source and integration record](../../assets/source/players/walter-purity-idle-v1/SOURCE.md).
The existing breathing idle stays between checks; the separate full-pose sheet
uses its own timing, with the upper/feet rig disabled during the gesture.
Walk/base idle PNGs are retained. Native visual/browser/performance acceptance
remains pending.
