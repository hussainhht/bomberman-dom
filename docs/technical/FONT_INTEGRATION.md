# Font integration in the isolated arena fixture

The original isolated-worktree record is retained below. Current-branch results
are in [Combined arena validation](#combined-arena-validation--2026-10-16).

**Implemented and checked:** 2026-10-16. **Owner:** Bader. **Reviewers:** Hussain
for text shaping/input/lifecycle; Qasim for HUD/heading/timer consistency. This is
an isolated component handoff for independent review, not team acceptance or a
completed live/replay typography task.

## Starting point, assets, and scope

Worktree: `/private/tmp/bombing-bad-font-integration-2e92372`, detached at
`2e92372e6383d24a730b3f960333869e97454a58`. It uses the committed two/four-player
placeholder and keyboard fixture. The newer primary Walter work, font-preparation,
independent-review and Firefox worktrees were read without application/doc edits.
No art preview, character asset, dependency/lockfile, framework internal, gameplay,
server implementation, shared state/schema, or authoritative timer was changed.

Read the current main-worktree Approved typography/ownership sources, the
[prepared handoff](../art/FONT_ASSETS.md), independent review at
`/private/tmp/bombing-bad-font-review/REVIEW.md`, and the later specimen evidence
at `/private/tmp/bombing-bad-firefox-2e92372/verification/font-specimen/FINDINGS.md`.
The preparation author's completed [hardening handoff](../../assets/source/fonts/hardening-evidence/HARDENING.md)
records F1/F2/F3 corrections and preserved protected hashes. Those corrections
were imported as author evidence; their eighteen fault tests were not rerun here.

Only the font deliverables were copied: `assets/source/fonts/`,
`public/assets/fonts/`, and `docs/art/FONT_ASSETS.md`. Fifty-eight files were
hash-checked before/after copying, excluding bytecode/caches. All 57 source/runtime
files other than the handoff document remain identical; that document gained a
separate dated integration note. No fonts were regenerated. The source manifest
SHA-256 remains `fbb34ca7be7636597bb1f6583d54b11c64dfb62d0329e8346a87941afd59f2fb`;
the runtime manifest remains
`15c513d10c7654214df28b2ccb6f4c70c4e84ae5384d387ff1d7a93ed9082495`.
Originals/notices, pinned official revisions, modified-versus-unmodified records,
full font hashes and recipe evidence remain linked from FONT_ASSETS.md.
Runtime font payload remains **505,468 bytes**, plus CSS/notices.

## Application changes and sample

- `index.html` links the unchanged standalone `/assets/fonts/fonts.css` once.
  A public CSS import from TypeScript was rejected by Vite; the supported HTML
  stylesheet link passes both development and production serving.
- The body stack is Noto Sans, Noto Sans Arabic, system-ui, sans-serif. Body
  emphasis/headings/controls use supplied 600; normal text uses 400. `font-synthesis:
  none` avoids invented faces. Small headings stay in the body stack.
- The fixed Latin title uses Black Ops One 400 at 32 design pixels in both modes.
  A 240-design-pixel brand reservation and local card min-width/wrapping/line-height
  adjustments retain essential 18-pixel names and all four cards within the
  existing 96-pixel HUD. Arabic headings in future screens must use the body stack.
- Existing isolated `dir=auto` names and keyed entities remain. The native mock
  text input now also uses `dir=auto`; editing stays local and retains the existing
  Rel3c focus-reset handler. No manual UI listener or font event enters app state.
- The optional sample is created through supported Rel3c sections/spans with a
  display-only app option read from `?typography=sample`. It has no clock/action/
  timer state, extra animation driver, font-ready gate, or per-frame measurements.

With the isolated Vite server on 5192, open
`http://127.0.0.1:5192/?typography=sample`; the built server is on 5193.
Ordinary `/` keeps the sample absent. Existing two/four-player and Sample A/B
controls remain available. The sample explicitly says development typography,
static example and no match clock. Its only values are `05:00` and `00:00`.
Labels use the body font; isolated LTR digits use DSEG7-Classic 400 at 32 design
pixels with a monospace fallback. Its 320 × 104 design-pixel reservation sits in
unused space above the map. Each digit box is fixed at **144 × 42 design pixels**,
independent of `ch`, glyph metrics or font readiness. These are development sample
implementation values, not approval of final HUD/RV dimensions.

## Actual checks

Project checks ran with a checksum-verified official Node **24.21.0** arm64 archive
in the task evidence directory and npm **11.16.0** from the existing system npm
CLI. The installed `node@24` path actually reported Node 26.3.0, so it was not
used to qualify the application. Locked installation succeeded with the official
Node archive's npm 11.19.0 (`npm ci --ignore-scripts`, temporary npm cache); the
package/lockfile stayed unchanged. An initial offline install lacked cached Vite,
and sandbox networking required an escalated network retry. No clean-toolchain
or deployment qualification beyond these actual checks is implied.

Actual check invocations from this worktree, with the verified Node directory on
PATH and `node /opt/homebrew/lib/node_modules/npm/bin/npm-cli.js` as npm:

```text
npm run check   # strict browser/server checking: pass
npm test        # 90/90 existing tests, including input and loopback transport
npm run build   # production Vite build: pass
npm run dev -- --host 127.0.0.1 --port 5192 --strictPort
SERVER_PORT=5193 npm start
```

No implementation-mirroring CSS unit tests were added. The external browser
harness supplies behavior checks; application tests/dependencies were preserved.
Eighteen actual dev/build GET bodies (CSS, four fonts, four notices, both origins)
returned 200 and matched the preserved bytes, with CSS/font MIME types. Their
URLs resolve on the same origin. Browser resource and rendered-face evidence
confirms the roles, including Latin/Arabic 400/600, title 400 and timer 400;
computed family strings alone are not treated as proof. DSEG is demand-loaded
when the optional sample is present, not preloaded by the ordinary fixture.

## Integrated browser results

The Browser plugin reported no available backends. The task therefore adapted the
prior specimen task's system-browser harness in a separate temporary directory.
It used headed **Chrome 155.0.8059.82** through CDP and **Firefox 158.0**
(build 20261007201254, geckodriver 0.37.1) through WebDriver, fresh task profiles
and verified profile identities. This external verification tool ran on Node
26.3.0; the application servers/checks used Node 24.21.0. Only default **100% zoom /
DPR 2** was exercised. No canvas/WebGL or native IME qualification was involved.

Final evidence is `/private/tmp/bombing-bad-font-integration-evidence/`:
Chrome files under `accepted-run/`, Firefox files under `firefox-final/`, and
`FINAL_SUMMARY.json`. Selected Chrome results plus the final Firefox results give
**314/314 assertions passed**. Earlier diagnostic attempts remain separate and
are not added to this count. Task-local browser/fault servers were closed; other
tasks' browsers, profiles and services were not closed. Dev/built fixture servers
on 5192/5193 remain available for local review.

| Mode | Chrome | Firefox | Observed boundary |
| --- | --- | --- | --- |
| Normal | Pass | Pass | All four faces loaded; real font inspectors identify supplied families/weights |
| Slow | Pass | Pass | Each WOFF2 response delayed 15,000 ms; early editing/controls/resize ran before font readiness; final swap loaded all faces |
| Failed | Pass | Pass | Every WOFF2 returned 503, CSS remained 200; all faces errored and inspectors identified system/monospace fallback |

The slow server's observed per-font delays were about 15,001–15,004 ms. Arabic
fallback discovery can start its request later; final settlement was about 30 s,
not a guaranteed 15 s all-faces completion. Early interaction checkpoints were
about 1.76 s Chrome / 2.63 s Firefox, with loading/unloaded faces. Keyboard tests
used trusted browser input: latest direction wins, releasing it restores the prior
held direction, held Space emits one bomb intention, and entering text clears
held movement. Arabic/Latin/marks were typed and edited with Backspace/ArrowLeft;
values, selection, focus and node identity survived final font settlement in the
selected runs. Two/four-player switching and corner/crowd/reset controls worked,
and retained keyed nodes stayed connected. Pending resize was tested without
waiting for fonts, then returned to the same viewport for geometry comparisons.

At actual 1280 × 720 content, both pending/fallback and loaded digit boxes measured
144 × 42 CSS pixels, at x=649 and x=809, y=149. All before/after x/y/width/height
differences were below the 0.02-pixel test tolerance (recorded values were equal).
The sample reservation stayed above the map and clear of world labels after a
preliminary overlap was corrected. Screenshots of loaded/fallback text, Arabic
names/marks, focus outlines, crowd labels, minimum size and smaller fallback were
visually inspected; no relevant clipping or hidden placeholder route was seen.
This is sampled visual review, not final artwork/hazard or exhaustive bidi coverage.

Both browsers achieved 1024 × 576, 1280 × 720, 1600 × 720, 1100 × 850 and 800 × 500
content requests. Stage containment, no document scroll, and card containment
passed at those sizes. Firefox reports a one-pixel side-panel scroll-height
rounding excess; controls/text remained visibly inside the stage and no scrollbar
was introduced. The 800 × 500 case preserves the existing unscaled, nonblocking
resize suggestion and whole-stage fit; below-minimum readability remains unqualified.
Requested 1920 × 1080 yielded **1920 × 780 Chrome / 1920 × 838 Firefox** because
of native window caps. Those actual sizes passed containment; **full FHD content
and a physical FHD monitor are not qualified**. No other zoom/DPR combination is
claimed. Resize evidence records settling, not a first-frame or performance pass.

## Diagnostics, limits, and next review

Earlier diagnostic runs observed an unexpected four-character text insertion in
Chrome during a waiting interval, one later Firefox input blur, and a transient
stale Chrome stage transform after resize. They are preserved in the top-level/
`final-run/` evidence. Their causes are unproven; the application has no font
handler that edits input/focus/layout. The final harness traces native input,
keeps font-inspector work outside the delayed editing interval, waits for initial
stage visibility (not font readiness) before pointer input, brings Chrome forward
for resize, and records resize settling for up to 3 seconds. Early retries that
clicked the still-hidden zero-size initial fixture failed WebDriver interaction;
those are not fixture/font passes. Final selected captures completed the listed assertions, but they do not explain
or fix the earlier anomalies.

**P-01 remains unresolved.** This task does not fix its intermittent sample-update
or scheduling gap and does not qualify frame responsiveness, R14, native OS blur,
IME composition, assistive input, other fallback platforms, exhaustive Unicode,
final HUD packing/hazards/artwork, four-client gameplay, multiplayer, replay,
cleanup/resource growth, layout/paint/frame performance, or live font admission/
countdown behavior. No live/replay screens exist in this fixture. Do those checks
with the actual screens, with fonts independent of authoritative start/input.

Independent review should inspect the five application-file edits and unchanged
font hashes, then coordinate application of narrow hunks with the newer Walter
workspace. Hussain reviews mixed text/input/lifecycle; Qasim reviews title/HUD/
timer; Bader coordinates integration. Next, run a combined artwork/font browser
check before any team acceptance. No merge, application copy-back, commit, push
or team acceptance was performed here.

## Review package and safe application

The separate evidence directory contains `handoff/tracked-changes.patch`,
`handoff/new-files.tar.gz`, `handoff/NEW_FILES.json` and `handoff/README.md`.
The patch contains only tracked-file hunks relative to the exact base; new files
are separately inventoried and archived. Reviewed imported deliverables are
identified separately from this task's new integration record and app hunks.
Some preserved preparation evidence logs match the repository's existing ignored
`*.log` pattern; they remain in the explicit inventory/archive so local links work.
No browser profiles, caches, dependencies, build output or unrelated art are in
that package. Check the patch against the newer workspace and manually resolve
overlapping main/app/screen/docs hunks; preserve the art-review app option and
related imports. Do not replace whole older application or shared-document files.

## Combined arena validation — 2026-10-16

**Destination:** `feat/arena-display` in the primary repository, HEAD
`2e92372e6383d24a730b3f960333869e97454a58`, with Bader's existing uncommitted
Walter v1–v4 work. **Owner:** Bader; Hussain reviews shaping/input/lifecycle and
Qasim HUD/timer consistency. Changes remain uncommitted. This section supersedes
only the earlier isolated implementation's location/status, not its historical
check results or unresolved findings. No team acceptance is implied.

The combination followed the reviewed handoff from
`/private/tmp/bombing-bad-font-integration-2e92372`. The inventory and all 59 source
payloads matched the handoff hashes. Archive member paths/types were inspected,
absolute/traversal/link entries rejected, and extraction staged outside the repo.
There were no destination collisions. Only inventoried font files were copied;
no whole assets/public trees, dependencies, profiles, caches, art or combat work
were imported. The earlier independent font review and author's F1/F2/F3 hardening
handoff were read; downloads, conversions and offline shaping were not repeated.

Before integration, a task-local inventory covered 960 Git-visible existing files,
branch/HEAD/status and exact tracked diffs. Narrow edits changed five application
files (`index.html`, `main.ts`, arena `app.ts`, `screen.ts`, `arena.css`) and five
summaries (README, documentation index, ASSETS, STYLE_GUIDE, OPEN_DECISIONS).
All other 950 baseline files remain byte-identical, including Walter originals,
v1–v4 PNG/JSON exports, art-review module/tests, current state/actions, six-frame
art decisions, source records and unrelated work. No baseline file was removed.
The `artReview` option, catalog imports, sprite selectors/anchors, input scope
and single existing walk clock were retained. This task's new option is only the
display-only `typographySample` parameter alongside `artReview`.

Reviewed WOFF2/CSS/notices, originals, manifests and scripts retain their hashes.
The copied FONT_ASSETS/FONT_INTEGRATION documents gained distinct combined notes.
A compact [raw-log inventory](../../assets/source/fonts/hardening-evidence/RAW_LOGS.json)
identifies 18 historical preparation logs copied locally under the existing
`*.log` ignore rule. Portable hardening results/manifests remain present. No broad
ignore change, force-add, dependency or build output is part of the font change.

### View the combined component

The current branch is running on **http://127.0.0.1:5196/** (Vite); its production
build is served on **http://127.0.0.1:5197/**. Existing services were preserved.
Open the combined review URL:

`http://127.0.0.1:5196/?art=walter-v4&pose=walk&facing=down&typography=sample`

Change `pose=idle` for the idle candidate. Walter v1–v3 preview URLs still work;
ordinary `/` keeps both opt-in samples absent. The fonts use the approved roles,
normal body 400/emphasis 600, fixed large Latin heading 400, and isolated LTR DSEG
400 digits. The two fixed examples remain `05:00` and `00:00`, with each box
**144 × 42 design pixels**, no ticking, font-ready gate or new authoritative data.
User text retains native shaping and automatic isolated direction. The typography
sample does not introduce an animation driver or change the preserved art clock.

### Actual commands and component results

Checks used the existing verified official Node **24.21.0** temporary runtime and
npm **11.16.0** CLI, with current locked dependencies; no reinstall was needed.
From the primary repository, these ran once after application integration:

```text
npm run check   # pass: strict browser/server checking
npm test        # pass: 105 tests, including arena, input, all art versions, transport
npm run build   # pass: Vite production output
npm run dev -- --host 127.0.0.1 --port 5196 --strictPort
SERVER_PORT=5197 npm start
```

Actual invocations put the verified Node directory on PATH and called the existing
`/opt/homebrew/lib/node_modules/npm/bin/npm-cli.js`. The current Rel3c public guide,
exports and lifecycle contract were inspected; framework internals were not changed.
Content/local-link and whitespace checks accompany the final preservation record.

The Browser plugin again reported no available backend. A task-local adaptation
of the existing system-browser harness exercised headed **Chrome 155.0.8059.82**
and **Firefox 158.0** (build 20261007201254/geckodriver 0.37.1), each in fresh verified
temporary profiles. The external browser tool used Node 26.3.0; application servers
and checks used Node 24.21.0. Actual zoom was **100%, DPR 2** only.

- Ordinary two/four-player corners/crowd, combined v4 idle/walk plus typography,
  and legacy v1/v2/v3 walk URL spot checks passed. Both browsers rendered all six
  v4 columns on the down row of the 288 × 256 sheet. Existing 48 × 64 frame boxes,
  node identity, long Latin/Arabic HUD/world names, cards and side tools remained.
- Both browsers passed trusted-key priority/release, one intention for held Space,
  arena-to-text held-key cleanup, typed mixed Arabic/Latin/marked text, sample/
  mode controls, and resize before font readiness. No per-frame label measuring
  or extra app listener/clock was added.
- Genuine slow responses delayed each WOFF2 by 15,000 ms; genuine failure returned
  503 for each WOFF2 while CSS stayed 200. Early input/control/animation checkpoints
  were about 1.75 s Chrome / 2.70 s Firefox, while fonts remained pending. Discovery
  of the Arabic fallback face can defer its request, so complete settlement was
  about 30 s. All four faces finally loaded in slow mode and errored in fail mode.
- Input value/focus/selection and sprite/entity/card nodes survived settlement.
  At the same 1280 × 720 viewport, both timer boxes stayed at x=649/809, y=149,
  width=144, height=42 CSS pixels before/after the swap. All measured differences
  were below the 0.02-pixel tolerance. No font/sample collision with the displayed
  sprite or name labels was found, including the crowded sample.
- Loaded-face inspectors identified the supplied fonts and body 400/600 roles;
  failed cases used actual system/monospace fallback. Twenty-four actual dev/build
  font/CSS/notice/v4 asset response bodies matched disk bytes. Both HTML responses
  linked the font stylesheet once. Font payload remains 505,468 bytes; this is not
  decoded memory or a font-performance benchmark.
- Reference 1280 × 720 and minimum 1024 × 576 content were achieved. Requested
  FHD produced actual **1920 × 780 Chrome / 1920 × 838 Firefox**. Whole-stage,
  card/tool containment and sample/art separation passed at those actual sizes.
  Relevant loaded/fallback, crowd/minimum, idle and capped-FHD screenshots were
  visually inspected. Full FHD content/physical-monitor and other zoom/DPR settings
  remain unqualified. A one-pixel Firefox side-panel height rounding excess is
  tolerated, as in the isolated fixture; no visible content or scrollbar was lost.

### Lifecycle probe correction and evidence

The initial combined capture recorded 223/224 passing assertions. The sole failure
was a Firefox disposal probe: WebDriver's sandbox dynamic import evaluated another
copy of the module and mounted a second application. A separate diagnostic recorded
one stage before import, two after sandbox import, and one after its disposal;
the real page's import kept one stage and disposal removed it. This identifies a
probe defect, not an application lifecycle failure. The incorrect probe remains
in the evidence rather than being counted as a product pass.

The corrected page-realm Firefox lifecycle probe passed all six checks; Chrome's
original lifecycle probe passed. Pending native frames were cancelled, captured
stale callbacks were harmless after disposal, old app reads/dispatch rejected,
and an idle remount had frame 0 with no remaining walk frame callbacks. Held Space
did not leak a bomb intention into the remount; release/fresh press worked.
No production code or framework change was made to accommodate the probe.

Evidence is local at `/private/tmp/bombing-bad-font-combination-20261016/`:
`BEFORE.json`, `before-tracked.patch`, `payload-validation.json`,
`post-apply-preservation.json`, `served-assets.json`, check/build/test logs,
`browser/` captures, `probe2/firefox-realm-probe.json`, corrected `lifecycle-final/`,
and final preservation/changed-file records. The harness and all raw browser data
remain outside source. Only task-owned browsers/fault servers were closed;
5196/5197 remain running for review.

P-01, unresolved Walter/reference/art findings and team acceptance remain open.
No fonts or artwork were regenerated, no rules/networking/combat task was imported,
and no commit, push or other worktree merge occurred. This checks a combined
placeholder component; it does not qualify R14, final hazards, production packing,
real multiplayer/boarding, native IME, OS lifecycle, replay or live typography,
paint/layout/frame cost, or resource growth. Hussain/Qasim/Bader still review the
combined result against their approved ownership and the future real screens.
