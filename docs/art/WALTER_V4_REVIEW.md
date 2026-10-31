# Walter v4 — bounded three-pose candidate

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


Prepared **2026-10-16**, branch `feat/arena-display`, current uncommitted arena
workspace. Owner: Bader. Reviewers: bounded independent re-review, then Qasim /
Hussain / Bader at the existing sample gate. **Candidate only; visual consistency
is still unresolved.** New component checks pass, but right/down frame 4 still
show head/chest variation and the narrow-to-contact/support-foot step remains.
Do not use technical checks as identity/anatomy or production acceptance.

Preview: **http://127.0.0.1:5173/?art=walter-v4&pose=walk&facing=down**.
Use `facing=up|right|down|left` and `pose=idle|walk`. Add **Show four players**,
then **Apply sample update** for crowd placement. The ordinary/keyboard fixture
and [v1](WALTER_SAMPLE_REVIEW.md), [v2](WALTER_V2_REVIEW.md),
[v3](WALTER_V3_REVIEW.md) URLs and artifacts remain available and unchanged.
This fixture animates in place; no gameplay movement, bombs or session exists.

## Scope, source lineage and exact cell reuse

The [independent review10](../../assets/source/players/walter-sample-v4/review/review10/REVIEW.md)
found no actionable code/export defect in v3 and identified the three source
findings. Its dated **2026-10-16 system Firefox 158 headless component evidence**
is retained in that copied report and source-specific reports/captures, with
[copy hashes](../../assets/source/players/walter-sample-v4/review/review10/source-hashes.json).
This supersedes the missing Playwright Firefox-path limitation **for those
specific review10 checks**; the older v3 record is preserved without rewriting.
It does not retrospectively qualify headed Firefox, game integration or R14.

[Source record](../../assets/source/players/walter-sample-v4/SOURCE.md) and
[provenance](../../assets/source/players/walter-sample-v4/provenance.json) retain
five built-in `image_gen.imagegen` outputs, exact prompts, ordered target/neighbor
references and SHA-256 hashes. Model/version and seed were not exposed. No manual
drawing, whole-sheet generation, new style reference or other-character output.

| 1-based cell | Selected source change | Assessment against neighbors |
| --- | --- | --- |
| Up 4 | Attempt 1 lowers the viewer-left rear glove from shoulder toward hip | 3→4 and 4→5 no longer contain that shoulder-high glove. 5→6 stays unchanged. Opposing wide leg contact retained. This reduces the specific flick; it does not establish a perfect planted walk. Up 5 is unchanged. |
| Right 4 | Attempt 2 uses explicit frame-3 head/face reference and requests compact chest/hood with contact limbs retained | Contact phase remains, but the reduced face/glasses and chest still differ from 3/5. The first attempt was retained unselected. The P2 consistency issue is **not resolved**. |
| Down 4 | Attempt 1 lowers crossing glove and opens visible zipper/chest while retaining opposite contact | Chest/arm overlap changes as intended, but the head/chest silhouette remains different from 3/5, especially at 1.5×/1×. Identity/anatomy continuity is **not resolved**. |

**Exactly 21 walk cells are reused byte-for-byte as RGBA buffers:** all six left
cells, and up/right/down frames 1,2,3,5,6. Only up/right/down 4 differ. Within each
replacement cell the tool regenerates one figure; unchanged head/torso/limb
pixels are not claimed identical. No source-pose replacement is disguised as an
export fix. [Export record](../../assets/source/players/walter-sample-v4/export-record.json)
contains all 24 before/after cell hashes, changed sources and placements.

Static idle and metadata are byte-for-byte v3; idle also equals v1/v2. All
[410 legacy file hashes](../../assets/source/players/walter-sample-v4/preservation-baseline.json)
match, including v1/v2/v3 source, runtime, review artifacts, catalogs and old art
scripts. V3 evidence was not rewritten. Existing unrelated changes were retained;
font files/evidence, P-01 reports and other worktrees were not edited/integrated.

## Conditional passing-pose reassessment

After the initial three-cell export, native-running minimum-scale corner/crowd
captures were inspected across all facings, including 6→1. The
[initial crowd sheet](../../assets/source/players/walter-sample-v4/review/initial-three-cell/native-minimum-crowd.png)
and separate down [5](../../assets/source/players/walter-sample-v4/review/initial-three-cell/down-frame5.png),
[6](../../assets/source/players/walter-sample-v4/review/initial-three-cell/down-frame6.png),
[1](../../assets/source/players/walter-sample-v4/review/initial-three-cell/down-frame1.png)
showed down 6's tightly folded knee followed by wide contact. This remaining
material step justified **one** additional single-pose source attempt.

[Down-6 attempt](../../assets/source/players/walter-sample-v4/down-frame6-attempt1.png)
was **rejected**: it extends into a near-contact pose rather than a late passing
phase, and changes head/upper-body proportions. It would replace one inconsistency
with another. Prompt, references and original remain in provenance. Down 6 is
still byte-for-byte v3; down 3 was not edited. The broad narrow-to-wide transition
and planted-foot feel remain open rather than prompting another sheet rewrite.
Other suitable passing poses were retained. Foot silhouette bottoms were not
forced equal: the approved ground point is between feet and swing feet may lift.

## Native-motion comparison evidence

[Local comparison page](../../assets/source/players/walter-sample-v4/review/native-comparison.html)
shows native captured v3/v4 loops side by side at their original display sizes.
It is an offline review artifact, not runtime animation or a new preview clock.
[Accepted sequences](../../assets/source/players/walter-sample-v4/review/native/sequences.json)
record seven consecutive native frames **1,2,3,4,5,6,1** per case and measured
capture intervals. **48 cycles / 336 actual screenshots** cover two candidates ×
four facings × three scales × corners/crowd. All columns and wrap were observed
before archiving. No frame action or paused clock produced these native images.
GIF timing follows accepted screenshot intervals (quantized to GIF's 10-ms units),
not a replacement runtime duration. Contact sheets label/pad without resizing
sprite pixels; raw screenshots and per-case GIFs remain beside the sequences.

| Content size / scale | Native corner poses | Native crowd poses |
| --- | --- | --- |
| 1920×1080 / 1.5× | [v3/v4](../../assets/source/players/walter-sample-v4/review/native-poses-1920-corners.png) | [v3/v4](../../assets/source/players/walter-sample-v4/review/native-poses-1920-crowd.png) |
| 1280×720 / 1× | [v3/v4](../../assets/source/players/walter-sample-v4/review/native-poses-1280-corners.png) | [v3/v4](../../assets/source/players/walter-sample-v4/review/native-poses-1280-crowd.png) |
| 1024×576 / 0.8× | [v3/v4](../../assets/source/players/walter-sample-v4/review/native-poses-1024-corners.png) | [v3/v4](../../assets/source/players/walter-sample-v4/review/native-poses-1024-crowd.png) |

The changed cells, 3→4→5, up 5→6 and all 6→1 transitions were compared in the
ordered native captures at each scale/placement. At minimum size face detail
merges, but arm/torso silhouette and the stepped contact remain visible. The
unchanged left cycle is a preservation comparison, not newly polished artwork.
Cropping is limited to evidence panels; [whole built FHD](../../assets/source/players/walter-sample-v4/review/chrome-v4-build-1920.png)
and [minimum crowd](../../assets/source/players/walter-sample-v4/review/chrome-v4-build-1024.png)
show the actual arena/HUD/chat reservation. Source consistency remains the
limitation; no new renderer order/timing defect was found.

## Export and preview implementation

[Exporter](../../scripts/art/export-walter-v4.py) starts with v3's runtime walk,
replaces the three cells using alpha>=128, uniformly normalizes each generated
single figure to its v3 target source height, then applies the frozen v3 scale,
nearest-neighbor sampling, v1 palette and rigid crown/head registration. It does
not stretch axes, force boot bounds or invent pose pixels. Source normalization
and placements are explicit in the export record.

[Runtime metadata](../../assets/source/players/walter-retired-2026-10-27/review/walter-sample-v4/sprite.json) retains
48×64 boxes, 24/56 anchor, up/right/down/left rows, 288×256 six-column walk,
48×256 static idle, **120 ms / 720 ms loop**. [Pixel/lineage checks](../../assets/source/players/walter-sample-v4/export-checks.json)
verify RGBA/sRGB, binary alpha, palette, transparent margins/no clipping, source/
metadata/output hashes, distinct cells, exact reuse and catalog equality.

Preview plumbing changes are limited to the v4 whitelist/type/catalog selection
in `art-review.ts`, two CSS image URLs, and extending focused metadata/frame/action
coverage. The separate v4 catalog includes all four actual public metadata files;
the old v3 catalog is untouched. Renderer order, screen builder, frame action,
view-owned clock and keyboard code were not changed by this task. Public Rel3c
entry/declarations/guide were inspected. Nodes remain keyed/bound, actions
synchronous, native callbacks outside recorded state, disposal scope-owned.

## New verification — 2026-10-16

macOS 27.0.1 / Darwin 27.0.0 arm64. Explicit Node **24.21.0**, npm **11.16.0**;
shell runtime unchanged. Chrome **155.0.8059.79** through existing temporary
Playwright 1.64.0; system **Firefox 158.0**, build 20261007201254, geckodriver
0.37.1. Both new browser sessions headless, DPR 1 / default zoom. No application
dependency or framework internal changed. Python/Pillow perform offline export
and evidence composition only; application remains DOM/CSS, no canvas/WebGL.

New commands from repository root (temporary paths record this environment):

```sh
python3 scripts/art/export-walter-v4.py
python3 scripts/art/check-walter-v4.py
python3 scripts/art/prepare-walter-v4-review.py /private/tmp/walter-v4/motion
env PATH=/private/tmp/bombing-bad-foundation-runtime/package/bin:$PATH npm run check
env PATH=/private/tmp/bombing-bad-foundation-runtime/package/bin:$PATH node --import tsx --test tests/client/art-review.test.ts tests/client/arena.test.ts tests/client/input.test.ts tests/contracts/common.test.ts
env PATH=/private/tmp/bombing-bad-foundation-runtime/package/bin:$PATH npm test
env PATH=/private/tmp/bombing-bad-foundation-runtime/package/bin:$PATH npm run build -- --outDir /private/tmp/walter-v4/build
env PATH=/private/tmp/bombing-bad-foundation-runtime/package/bin:$PATH node /private/tmp/walter-v4/art-v4-check.mjs
env PATH=/private/tmp/bombing-bad-foundation-runtime/package/bin:$PATH node /private/tmp/walter-v4/art-v4-clock.mjs
env PATH=/private/tmp/bombing-bad-foundation-runtime/package/bin:$PATH node /private/tmp/walter-v4/art-v4-input.mjs
env PATH=/private/tmp/bombing-bad-foundation-runtime/package/bin:$PATH node /private/tmp/walter-v4/native-motion.mjs
python3 /private/tmp/walter-v4/firefox-review.py
python3 /private/tmp/walter-v4/firefox-extra.py
python3 /private/tmp/check-bombing-bad-docs.py "$PWD"
git diff --check
```

Existing development server on 5173 was preserved. The isolated built preview
used `npm run preview -- --port 4176 --outDir /private/tmp/walter-v4/build`.
Task-owned geckodriver used loopback 4464 and a fresh Firefox profile. Browsers,
loopback sockets and full socket tests needed sandbox permission. A sandboxed
Chrome launch aborted and a missing CSS URL made the first probe invisible;
those were corrected/rerun and are not counted as passing captures. Initial
passing-pose evidence was captured only after URLs worked.

| New check | Actual result |
| --- | --- |
| Pinned type check / focused / full suite / build | PASS; **82 focused**, **105 full** tests; **15 art tests** within those totals. Build outside repository. |
| Export / lineage / reproducibility | PASS; 410 preserved legacy files, exactly 21 reused / 3 changed cells, static idle/metadata unchanged, source and output hashes, true alpha/boxes/anchors/palette/catalog; repeated v4 export/check round trip reproduced outputs/record/catalog. |
| Chrome dev + built matrix | PASS **192 combinations**: four versions × idle/walk × four facings × three sizes × two modes. Anchors, sheet offsets, fit, transparent backing/no bleed, node retention, input/focus and disposable single clock. [Results](../../assets/source/players/walter-sample-v4/review/matrix.json). |
| Chrome native motion | PASS **48 cycles**, all columns and wrap; actual pose consistency remains unresolved as above. |
| Chrome supplied-clock/lifecycle | PASS all six boundaries, 720-ms wrap, direct delayed selection, unchanged-frame suppression, one pending callback, stale v4 callback inert after v2 mount, idle/ordinary no art clock, disposed diagnostic resources empty. [Results](../../assets/source/players/walter-sample-v4/review/clock.json). |
| Chrome input / ordinary fixture / cleanup | PASS direction priority/aliases/release, held Space, text focus/fresh press, synthetic composition/blur/hidden reset, context changes, sample node reuse, four viewport sizes and five remounts with stale timer/detached event suppression. [Results](../../assets/source/players/walter-sample-v4/review/input.json). |
| System Firefox native matrix | PASS **96 cases**: four versions × four facings × three sizes × corners/crowd; all columns/wrap, 48×64 frame/metadata-sized sheet, asset URL, 143 tiles/four cards, retained sprite/entity/label, exact stage fit/no overflow/no canvas. Development source. [Results](../../assets/source/players/walter-sample-v4/review/firefox-native.json). |
| System Firefox trusted input + clock | PASS priority/release, text focus/reset/fresh press, Space repeat/no periodic bomb/text suppression, supplied clock/bounded commits, one callback, stale callback and empty disposed resources. [Results](../../assets/source/players/walter-sample-v4/review/firefox-input-clock.json). |
| Documentation / whitespace | Local documentation and v4 source links checked; `git diff --check` passed. |

[Harness copies](../../assets/source/players/walter-sample-v4/review/harnesses/native-motion.mjs)
and report/log copies remain with v4; they rely on this machine's temporary tools,
not new app dependencies. The inherited Chrome input helper also probes a missing
**Playwright** Firefox path; its raw log is retained separately. That path does
not describe system Firefox availability: the new Firefox checks above passed.
Firefox emitted browser/environment diagnostics; no clean OS diagnostic-log
claim is made. No fresh Firefox built-output matrix was run.

## Bounded independent re-review handoff

Review **only** up/right/down frame 4, their 3→4→5 neighbors, up 5→6, and down
5→6→1, with all-facing 6→1 preservation spot checks. Use native comparison loops
at 1.5×, 1× and 0.8×, corners and crowd; refer to original source crops before
classifying a display defect. Decide whether up's lowered glove removes the
material flick without changing useful contact, and identify whether right/down
head/chest variation is improved, unchanged or worse. Check support-leg/foot
feel rather than equal boot bottoms. Explicitly judge replacement identity and
body proportions; v4 is **not recommended for production acceptance yet**.

Record each material remaining finding by direction/frame/transition/scale and
source-vs-export evidence. Revisit only the weakest affected cell if necessary;
do not use timing, stretching, reordered/extra frames or another sheet to hide
it. The rejected down-6 attempt is evidence of an unresolved phase problem, not
permission to adopt it. No new code/export defect was identified by these checks.
Independent reviewer response and team acceptance remain pending; this brief is
the handoff, not a claim that another reviewer accepted v4.

Keep shared reference/team sample acceptance, other characters/portraits, mixed
map/hazards/equipment, production labels, zoom/DPR, headed OS focus/IME, actual
movement/boarding/live/replay integration and **R14** open. Component evidence
does not complete game acceptance. No commit, push, external message, font
integration or team art acceptance was performed.
