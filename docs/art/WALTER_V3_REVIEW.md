# Walter v3 — six-frame walk candidate

> **2026-10-30 style supersession:** This is a historical pixel-art source/review
> record. New artwork for every asset must follow the
> [smooth generated chibi style](STYLE_GUIDE.md#approved-smooth-art-direction-for-every-asset--2026-10-30).
> Preserve original prompts, pixels, hashes and dated results below as
> provenance; their pixel sampling, palette reduction and isometric briefs
> are not current production instructions. Matching smooth exports and
> browser/performance review remain separate work.

> Historical review: Walter's served sheets were retired on 2026-10-27 at Bader's
> request. The old preview URLs below are disabled. Recoverable exports are in
> `assets/source/players/walter-retired-2026-10-27/`; see the
> [new static sample record](../../assets/source/players/walter-turnaround-v1/SOURCE.md).


Prepared **2026-10-15–16**; verification **2026-10-16**. Owner: **Bader**.
Independent reviewers: **Qasim and Hussain**. **Candidate only; natural-walk,
shared-reference and team art acceptance remain open.** No other character was
produced. The [six-frame decision](ASSETS.md#approved-six-frame-walk-revision)
is Approved; that does not accept this particular artwork.

V1/v2 originals, prompts, hashes, sheets, metadata, comparisons and dated review
documents are unchanged. V3 has 24 newly generated walk poses. Its static idle
reuses v1's recorded pixels byte-for-byte. The cook appearance, reference
candidate, top-left lighting and palette remain the basis; no new outfit or
reference-acceptance decision was made.

## View and compare in the arena

Use the [existing frontend run instructions](../technical/DEVELOPMENT.md#run-the-frontend-shell).
No backend is required. Ordinary URLs retain the two/four-player placeholder
fixture. **Show four players** and **Apply sample update** select corners/crowd.
Keys still deliver mock intentions without moving players or placing bombs.

| Logical facing | V1 history | V2 history | V3 six-frame candidate |
| --- | --- | --- | --- |
| up / upper-right | [V1](http://127.0.0.1:5173/?art=walter-v1&pose=walk&facing=up) | [V2](http://127.0.0.1:5173/?art=walter-v2&pose=walk&facing=up) | [V3](http://127.0.0.1:5173/?art=walter-v3&pose=walk&facing=up) |
| right / lower-right | [V1](http://127.0.0.1:5173/?art=walter-v1&pose=walk&facing=right) | [V2](http://127.0.0.1:5173/?art=walter-v2&pose=walk&facing=right) | [V3](http://127.0.0.1:5173/?art=walter-v3&pose=walk&facing=right) |
| down / lower-left | [V1](http://127.0.0.1:5173/?art=walter-v1&pose=walk&facing=down) | [V2](http://127.0.0.1:5173/?art=walter-v2&pose=walk&facing=down) | [V3](http://127.0.0.1:5173/?art=walter-v3&pose=walk&facing=down) |
| left / upper-left | [V1](http://127.0.0.1:5173/?art=walter-v1&pose=walk&facing=left) | [V2](http://127.0.0.1:5173/?art=walter-v2&pose=walk&facing=left) | [V3](http://127.0.0.1:5173/?art=walter-v3&pose=walk&facing=left) |

Change `pose=walk` to `pose=idle` for any version/facing. Idle is static.
All versions retain the same 48 × 64 frame and 24/56 anchor. V3 is six columns
(288 × 256), legacy v1/v2 remain two (96 × 256); idle stays 48 × 256.
V3 retains **120 ms per frame / 720 ms per loop**. No gameplay speed was changed.

Actual Chrome captures preserve runtime scale; no screenshot resampling:

| CSS content space / scale | V1/V2/V3 corner loops | V1/V2/V3 crowd loops | Every V3 pose |
| --- | --- | --- | --- |
| 1920 × 1080 / 1.5 | [Compare](../../assets/source/players/walter-sample-v3/review/comparison-1920-corners.gif) | [Compare crowd](../../assets/source/players/walter-sample-v3/review/comparison-1920-crowd.gif) | [Corners](../../assets/source/players/walter-sample-v3/review/v3-frames-1920-corners.png), [crowd](../../assets/source/players/walter-sample-v3/review/v3-frames-1920-crowd.png) |
| 1280 × 720 / 1 | [Compare](../../assets/source/players/walter-sample-v3/review/comparison-1280-corners.gif) | [Compare crowd](../../assets/source/players/walter-sample-v3/review/comparison-1280-crowd.gif) | [Corners](../../assets/source/players/walter-sample-v3/review/v3-frames-1280-corners.png), [crowd](../../assets/source/players/walter-sample-v3/review/v3-frames-1280-crowd.png) |
| 1024 × 576 / 0.8 | [Compare](../../assets/source/players/walter-sample-v3/review/comparison-1024-corners.gif) | [Compare crowd](../../assets/source/players/walter-sample-v3/review/comparison-1024-crowd.gif) | [Corners](../../assets/source/players/walter-sample-v3/review/v3-frames-1024-corners.png), [crowd](../../assets/source/players/walter-sample-v3/review/v3-frames-1024-crowd.png) |

Native loops were checked first. The test then held the display clock and used
the public frame action/flush to capture every actual bound frame reproducibly.
Offline composition adds labels and padding without changing sprite pixels;
legacy loops repeat three times alongside one V3 loop. GIFs are review artifacts,
not runtime assets. Cropped nicknames belong to the capture boundary, not page
layout. Full [FHD](../../assets/source/players/walter-sample-v3/review/1920-v3-corners.png)
and [minimum crowd](../../assets/source/players/walter-sample-v3/review/1024-v3-crowd.png)
captures show the whole arena/HUD/chat reservation.

## Visual findings, cadence and remaining source limits

V1 repeats standing/contact and one cross-step. V2 exposes opposing extremes but
switches abruptly between them. V3 adds distinct loading and passing silhouettes
between contacts, making the sequence more continuous. Both sides of the leg
cycle, all six cells and the 6 → 1 transition were inspected in all four facings
at the three sizes, including crowded placement. The native sequence visits all
six columns and wraps; different bytes alone were not used as gait acceptance.

**The natural-walk requirement is not fully resolved.** The rear up-facing arm
in frame 4 lifts too high and returns sharply in frames 5–6. Front-facing torso/
face contours change around the opposite contact. Some passing poses look very
similar at minimum size, and foot silhouettes vary by up to three design pixels
relative to the fixed ground point. The last-to-first extension is still visibly
stepped. These are source/pose findings for re-review, not renderer clipping or
permission to duplicate/interpolate old poses. Keep full-roster production at
the Walter review gate; another targeted source pass may be needed.

Crown registration removes whole-body translation while leaving limb outlines
free to change. Frame origin and 24/56 ground marker stay fixed, and no source
pixels are clipped or neighboring cells exposed. This technical alignment does
not establish perfect planted-foot anatomy or a production-quality gait.

The unchanged 720-ms loop feels brisk and remains stepped at the prescribed
120-ms sampling. No new timing value is proposed or adopted here: evaluate
cadence against actual authoritative movement/lobby boarding after the pose
issues are reviewed. Animation completion must not control server start or speed.
The retained idle remains technically compatible; head/torso contour consistency
between idle and the new walk still belongs to art polish, not a new idle-bob set.

## Sources, export and implementation

[Source record](../../assets/source/players/walter-sample-v3/SOURCE.md) and
[provenance](../../assets/source/players/walter-sample-v3/provenance.json) retain
ten built-in image-generation outputs and exact prompts: four initial directional
sheets, four opposite-half revisions, two rear arm revisions. Model/version and
seed were not exposed. All selected poses were generated; there is no manual
drawing, reflected asymmetric character, duplicated old frame or synthesized
in-between image. Initial/intermediate attempts remain available.

Runtime [walk PNG](../../assets/source/players/walter-retired-2026-10-27/review/walter-sample-v3/walk.png),
[idle PNG](../../assets/source/players/walter-retired-2026-10-27/review/walter-sample-v3/idle.png) and
[metadata](../../assets/source/players/walter-retired-2026-10-27/review/walter-sample-v3/sprite.json) use the updated
asset-format version 1 contract: RGBA/sRGB, genuine alpha, four logical rows,
six walk columns and the existing duration/anchor. The [isolated exporter](../../scripts/art/export-walter-v3.py)
uses one common scale across all 24 source figures, nearest-neighbor reduction,
v1's opaque palette and rigid registration. [Export records](../../assets/source/players/walter-sample-v3/export-record.json)
and [pixel/source checks](../../assets/source/players/walter-sample-v3/export-checks.json)
record boxes, source/output hashes and the distinction from visual acceptance.

Changed client files: `arena/art-review.ts`, `app.ts`, `state.ts`, `screen.ts`,
`arena.css`, plus focused art tests and `tsconfig.json`'s JSON-module option.
The versioned preview catalog is generated from the actual public metadata and
verified against all three files; direct Vite public-directory imports were
removed after a development warning. The catalog is local review data, not a
production store or wire schema. Frame offsets and sheet dimensions use each
version's metadata; legacy actions reject six-frame-only columns atomically.

The existing view-owned display clock is retained. Elapsed time selects the
current column directly; unchanged frames do not dispatch an action. Keyed body,
entity, label, HUD and floor nodes remain stable. Normal events still belong to
Rel3c; no per-sprite timer, simulation driver, manual UI listener, canvas/WebGL,
networking or replay was introduced. Native callbacks and metadata preparation
stay outside authoritative recorded state. Input modules and schedules are unchanged.

## Verification — 2026-10-16

macOS **27.0.1** build **26A434**, Darwin **27.0.0** arm64; explicit Node
**24.21.0** / npm **11.16.0**, shell default Node 26 unchanged. Python **3.13.5** /
Pillow **11.3.0** for offline preparation only. Chrome **155.0.8059.79** through
temporary Playwright **1.64.0**, DPR 1/default zoom. Available-browser discovery
returned no browser, so system Chrome was used. No application dependency changed.

Actual application commands, from the repository root:

```sh
env PATH=/private/tmp/bombing-bad-foundation-runtime/package/bin:$PATH npm run check
env PATH=/private/tmp/bombing-bad-foundation-runtime/package/bin:$PATH node --import tsx --test tests/client/art-review.test.ts tests/client/arena.test.ts tests/client/input.test.ts tests/contracts/common.test.ts
env PATH=/private/tmp/bombing-bad-foundation-runtime/package/bin:$PATH npm test
env PATH=/private/tmp/bombing-bad-foundation-runtime/package/bin:$PATH npm run build
python3 scripts/art/export-walter-v3.py
python3 scripts/art/check-walter-v3.py
python3 scripts/art/prepare-walter-v3-review.py
python3 /private/tmp/check-bombing-bad-docs.py "$PWD"
git diff --check
```

Temporary browser commands used the absolute pinned `node` above with
`/private/tmp/bombing-bad-heart-browser/art-v3-check.mjs`, `art-v3-captures.mjs`,
`art-v3-clock.mjs`, `art-v3-input.mjs` and existing `four-check.mjs`. The temporary
runtime/browser paths record this machine, not portable installation commands.
Loopback servers/tests and Chrome needed sandbox permission. An interrupted dev
server run was rerun after restart; it is not counted as a pass.

| Check | Actual result |
| --- | --- |
| Type checking / focused / full tests / build | Passed: **11 art**, **78 combined focused**, **101 full** tests |
| Pixel/metadata/provenance | Passed 288 × 256 walk, 48 × 256 idle, 31-color binary RGBA/sRGB, all 24 distinct source/export cells, transparent margins/no clipping, row order/timing/anchor, catalog equality and v1/v2 hashes |
| Chrome dev + built matrix | Three versions × idle/walk × four facings × three required sizes × two serving modes: **144 combinations** |
| Native loops / wrap / captures | **72 loops**: every version/facing/size in corners and crowd; all columns and wrap observed, bounded state commits, one pending display callback. **240 captured frame cells** include every V3 pose in both scenes |
| Supplied-clock wiring | All six boundaries/720-ms wrap, delayed jump directly to the current frame, no redundant commits/bursts, legacy two-frame selection; stale V3 callback cannot alter a newly mounted V2 app; idle/ordinary have no art callback |
| Layout / anchors / reuse | Whole map and HUD/chat fit, fixed frame/ground point, metadata-sized sheet offsets, transparent backing/no neighboring-frame bleed, nodes retained through frame/resize/sample/mode changes |
| Keyboard / lifecycle | Priority/aliases/Space/text-focus/context reset and five remounts passed with V3 active; actual Rel3c handlers, supplied input scheduler, zero pending art/input work after disposal and empty disposed diagnostic resources |
| Ordinary fixtures | Existing two/four-player corner/crowd eight-size dev/build and keyboard exercises passed |
| Firefox | Fresh launch attempted; executable absent at the Playwright Firefox path. **Unverified** |
| Documentation / whitespace | Local links/anchors, source links and `git diff --check` checked at handoff |

Direct named actions are counted with public `stateVersion`; `observeInputs`
does not observe direct dispatch and was not used as proof of commit counts.
[Saved browser results](../../assets/source/players/walter-sample-v3/review/browser-results.json)
and copies of the five temporary harnesses are retained beside the captures for
audit. Those harnesses use the external temporary Playwright installation, not
an application dependency.
Native OS focus/background/IME, zoom/DPR variations, actual multiplayer/replay,
mixed-asset hazards and performance are not qualified by these tests/captures.

## Re-review handoff and dependencies

Before another character, review the six-frame corner/crowd comparisons at minimum
and FHD. Prioritize rear arm phase 4–6, opposite support-leg readability, front
torso consistency, planted-foot feel and the 6 → 1 transition. Qasim reviews with
actual hazards/equipment when available; Hussain reviews with both map settings
and eventual boarding. Those assets/session flows are not part of this fixture.

The [remaining-work estimate](../planning/PROJECT_PLAN.md#six-frame-production-capacity-estimate)
accounts for 112 other-character cells and five portraits after this unaccepted
Walter candidate, plus client/lobby integration and profiling. It is a planning
allowance, not a delivery promise or a completed milestone. Full-roster production,
shared-reference acceptance, mixed hazards, production label packing, zoom/DPR,
Firefox, multiplayer/replay and performance stay open. Existing section 2/4
integration statuses and all combined section 9 items are unchanged.

No commit, push, teammate message or team art acceptance was made by this task.
