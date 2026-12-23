# Combat display — A6 local component

## Board effects in the live arena

**2026-12-23:** Bombs, flames and the warning target use
[exported PNGs](DEVELOPMENT.md#effect-images); SVG backgrounds were redrawn from
paths on every repaint. Do not animate `transform`, `opacity` or `filter` on board
entities: the browser then lifts every crate above them into its own layer
(measured: 5 layers before, 26 on average with such animations, 5 again after the
fix). See [effects.css](../../src/client/arena/effects.css).

**2026-10-30 style update:** Bombs, flames, pickups/pedestals and interface art
must match the [smooth generated chibi direction](../art/STYLE_GUIDE.md#approved-smooth-art-direction-for-every-asset--2026-10-30).
Existing glyph/pixel samples are development evidence; smooth replacement artwork
and mixed-asset/browser checks remain pending. Gameplay coverage/timing are unchanged.

**2026-10-29 direction update:** Bader selected
[top-down presentation](../art/STYLE_GUIDE.md#approved-top-down-presentation--2026-10-29).
The isometric projection, diamond flames and anchor/depth checks below are dated
component evidence. Square-cell flame exports, renderer alignment and new-view
browser checks remain pending; these records do not qualify the migration.

The original isolated component record below is preserved as dated evidence.
The main workspace now includes the component; see the separate
[combined integration/results](#combined-main-workspace-integration--2026-10-16).

**Prepared/checked:** 2026-10-16. **Owner:** Bader. **Reviewers/integration:** Qasim
for rule values/hazard cells and Hussain for authoritative publication; all three
review eventual integration. **Status:** Independent renderer component verified
with local supplied samples; authoritative A6, M2 and PRD R06/R09–R12 acceptance
remain open. Timer, final result and performance are outside this component.

Work is isolated in detached worktree
`/private/tmp/bombing-bad-combat-display-2e92372`, based on
`2e92372e6383d24a730b3f960333869e97454a58`. No main character/font workspace,
Firefox investigation, shared dependency/lockfile, protocol registry or framework
internal was edited. No commit, push, merge, external message or team acceptance.

## Run and observe

Use the existing [locked setup](DEVELOPMENT.md#run-the-frontend-shell). This
worktree has its own `node_modules`; no linked dependency directory can cause
Vite to write into another worktree. Offline install lacked cached Vite, so the
unchanged lock was installed with `npm ci --ignore-scripts` and a separate
machine-local npm cache. No package/lockfile change or new dependency.

From this worktree, run:

```sh
npm run dev -- --port 5186
```

Open **http://127.0.0.1:5186/** and click **Show combat samples** above the arena.
The browser demonstration is left running on that port at handoff. No backend
is needed. **Next step** (accessible name **Next combat step**) advances exactly
one supplied stage; **Reset combat** returns to ready. Next is disabled at the
last stage. **Hide combat samples** restores the ordinary fixture/input tools.
All combat headings/stages, entity accessible labels and footnotes identify
local development data. No active match is represented.

| Step | Supplied example |
| --- | --- |
| 1/5 Ready | Three lives, no combat entities, original blocks |
| 2/5 Placed bombs | Two static placed bombs; Space remains a mock intention |
| 3/5 Hazard cells + hit | Bombs absent; nine explicitly listed cardinal flame cells; block `block-7-3` removed; Walter supplied as 2 lives/protected, in place |
| 4/5 Pickups | Flames absent; three supplied pickups; Walter remains at 2 lives with protection explicitly off |
| 5/5 Eliminated example | Pickups absent; Jesse supplied as 0 lives/eliminated, retaining player ID/name/character/body/card/label; no winner/draw inferred |

**Show four players / Show two players** and **Apply sample update / Reset sample**
remain available. Four players plus the sample update gives the existing crowded
placement/leader labels; two-player update retains its original position example.
In combat mode these controls reapply the same stage to the selected geometry,
without changing mock-input state. Ordinary mode retains its previous update/life
semantics. The separate combat panel temporarily replaces only the input-tool
panel; arena key handling and the native text field stay active. Hiding combat
restores the ordinary mock context controls.

## Data and renderer handoff

[Fixture combat module](../../src/client/arena/combat-fixture.ts) names local
`FixtureBomb`, `FixtureFlame`, `FixturePickup`, `FixtureLifeSample` and
`FixtureCombatSample` types. They are **not approved message/entity schemas**.
Only the three Approved catalog meanings are used: `bomb_capacity`, `flame_range`,
`speed`. IDs beginning `sample-` belong to this fixture, not the per-match wire
identity scheme. The supplied example list is bounded at nine combat entities;
there is no history, pending effect queue or automatic stage cycling.

Integer example cells are converted **once** with `cellCenter(c,r)` into display
points `(c+.5,r+.5)`. These local normalized entities share the existing world
list; the view projects their centers without another half-tile offset. Players
continue using supplied fractional body centers. [Geometry](../../src/client/arena/geometry.ts)
keeps the existing 2:1 projection and stage fit; new boxes/anchors match
[ASSETS](../art/ASSETS.md#7-approved-export-and-animation-contract) and
[coordinate authority](CONVENTIONS.md#approved-coordinate-units-and-anchors):

| Display kind | Frame box | Ground anchor x/y | Static placeholder cue |
| --- | --- | --- | --- |
| Placed bomb | 48×48 | 24/40 | Round dark B with fuse and hazard edge |
| Flame cell | 64×32 | 32/16 | Striped orange/yellow ground diamond and dark ! |
| Pickup + pedestal | 32×40 | 16/32 | Square B+ with cyan chip, chili-powder pouch R+, cyan crystal S↑ |
| Player (existing) | 48×64 | 24/56 | Original distinct shape/identity; cyan outline when supplied protected, dashed body edge and explicit ELIMINATED text when supplied eliminated |

Shape/text cues supplement color. The pickup legend states each meaning. Flames
contrast with safe steel floor, the corner markers and all pickups. The speed
sample uses clear cell `(9,7)` near a wall; its initial crowd position under Walter
was moved after visual inspection so all three pickups are visible. No final art
was generated or drawn. These CSS shapes are component placeholders.

Sort order remains ground depth (`x+y`), then a presentation tie layer (flame,
solids/items, players), then stable ID. It is not gameplay Z or collision order.
At deliberate player/bomb overlap a body can cover that bomb glyph; this fixture
does not qualify production occlusion or movement out of a placed bomb. Distinct
bombs and capacity pickups are visible in the separate supplied scenes.

`applyCombatSample(base,sample)` owns caller data, removes expired combat entities,
applies supplied block removals/life flags and returns replacement objects.
Stage/reset actions rebuild from canonical example geometry so reset restores the
destroyed block. Existing floor, unaffected obstacle, player/body, HUD and label
nodes retain their keys across these replacements. A destroyed block is actually
removed; reset creates that block again, rather than retaining a hidden stale node.
`protected` and `eliminated` are independently supplied flags, not derived from a
local clock, life threshold, collision or outcome calculation.

No blast propagation, collision, chain reaction, RNG/drop chance, collection,
damage/protection expiry, prediction, network, rematch or result policy is added.
There is no fuse/damage timer, animation clock, CSS animation, canvas/WebGL,
per-frame measurement or manual normal-UI listener. All new controls use public
Rel3c scoped events and synchronous actions; state contains serializable values.
The existing ResizeObserver/frame-lane mount and input controller are unchanged.

## New checks and evidence

Environment: macOS 27.0.1 / Darwin 27.0.0 arm64; pinned **Node 24.21.0 / npm
11.16.0**. Chrome **155.0.8059.79** through existing temporary Playwright 1.64.0;
system **Firefox 158.0**, build 20261007201254, geckodriver 0.37.1. Both browser
sessions headless, DPR 1 / default zoom. Actual available content sizes:
**1280×720 (1×), 1024×576 (0.8×), 1920×1080 (1.5×)**. These are new combat
checks; earlier art/input matrices are not counted. Firefox is available and
was tested directly; its environment/browser diagnostics are not asserted clean.

Actual commands from the worktree:

```sh
env PATH=/private/tmp/bombing-bad-foundation-runtime/package/bin:$PATH npm run check
env PATH=/private/tmp/bombing-bad-foundation-runtime/package/bin:$PATH node --import tsx --test tests/client/combat-display.test.ts tests/client/arena.test.ts tests/client/input.test.ts
env PATH=/private/tmp/bombing-bad-foundation-runtime/package/bin:$PATH npm test
env PATH=/private/tmp/bombing-bad-foundation-runtime/package/bin:$PATH npm run build
env PATH=/private/tmp/bombing-bad-foundation-runtime/package/bin:$PATH npm run preview -- --port 4186
env PATH=/private/tmp/bombing-bad-foundation-runtime/package/bin:$PATH node /private/tmp/bombing-bad-combat-check/browser.mjs
env PATH=/private/tmp/bombing-bad-foundation-runtime/package/bin:$PATH node /private/tmp/bombing-bad-combat-check/static.mjs
python3 /private/tmp/bombing-bad-combat-check/firefox.py
python3 /private/tmp/check-bombing-bad-docs.py "$PWD"
git diff --check
git diff --exit-code -- package.json package-lock.json
```

Temporary browser scripts/common DOM assertions and raw logs remain in
`/private/tmp/bombing-bad-combat-check/`; they use external local tools, not new
application dependencies. Built output/dependency caches are ignored. Local
browser/loopback tests used sandbox permission. An initial Chrome harness read
the conditional stage before mounting; Firefox's initial post-matrix input probe
clicked before the stage was visible. Corrected waits passed. An initial panel
overflow and the obscured speed pickup were corrected before final captures.
Those probes/failures are not counted as application acceptance passes.

| Check | Actual final result |
| --- | --- |
| Type checking, focused tests, full regression, build | PASS; **30 focused tests** (five new combat tests), **95 full tests**, strict browser/server checking and Vite build |
| Pure supplied data/actions | PASS ordered replacement/reset, no caller mutation/aliasing, no expired entities, restored blocks, supplied 3→2/protection and 0/elimination with stable identity; geometry/mode changes and mock Space isolation |
| Chrome dev + built | PASS **120 cases** = two serving modes × two/four players × original/updated geometry × three sizes × five stages. Box/anchor against actual floor-cell centers, stable tile/obstacle/player/body/card/label nodes, exact life/status, entity replacement, bounded Next and panel/stage fit. [Full results](evidence/combat-display/chrome-results.json). |
| Firefox dev + built | PASS the same **120 combat cases**, actual content sizes and DOM assertions, including repeated step/reset/hide. [Full results](evidence/combat-display/firefox-results.json). |
| Native input/focus | PASS in Chrome and Firefox: direction priority/release, arena→text clears held direction, repeated Space one mock intention, text Space suppressed, visible scene unchanged. Existing keyboard regression tests also pass. |
| Repeated mode changes / disposal | Chrome six two/four/show/hide cycles retain Walter/body. Both browsers: five mounted combat apps dispose with zero mock scheduler work and zero public diagnostic resources; cancelled callbacks/detached controls/events remain inert. |
| No autonomous display/rule clock | Chrome observed bombs unchanged after 3300 ms and protected life/outline unchanged after 1600 ms without a step, unchanged state versions, no pending recurring rAF. [Results](evidence/combat-display/static-results.json). |
| Links / whitespace / dependency delta | Local documentation links/anchors and new text whitespace checked; `git diff --check` and package/lockfile comparison passed |

Visual evidence inspected: minimum crowd
[bombs](evidence/combat-display/chrome-1024-four-crowd-1.png),
[hazards/protection](evidence/combat-display/chrome-1024-four-crowd-2.png),
[three pickups](evidence/combat-display/chrome-1024-four-crowd-3.png),
[elimination](evidence/combat-display/chrome-1024-four-crowd-4.png);
[minimum corners](evidence/combat-display/chrome-1024-four-corners-2.png),
[reference two-player](evidence/combat-display/chrome-1280-two-corners-2.png),
[FHD crowd](evidence/combat-display/chrome-1920-four-crowd-2.png);
Firefox minimum [hazards](evidence/combat-display/firefox-1024-four-crowd-2.png)
and [pickups](evidence/combat-display/firefox-1024-four-crowd-3.png).
Routes, player identities and leader labels remain visible in these samples.
These checks do not qualify production label packing, fonts, zoom/DPR, headed
OS/IME focus, actual game movement/boarding/replay or R14 frame performance.

## File-level integration handoff relative to 2e92372

Apply the **specific additions/hunks**, not whole older files, to the newer main
workspace. Keep its character metadata/catalogs, animation, font work and evidence.
The [file hashes](evidence/combat-display/files.json) identify this component's
source/test files for handoff; the worktree remains uncommitted/detached.

| File | Intended integration delta |
| --- | --- |
| `src/client/arena/combat-fixture.ts` (new) | Fixture-only types, explicit stage data, owned sample replacement and canonical rebuild helpers |
| `src/client/arena/combat-tools.ts` (new) | Public Rel3c step/reset panel; parent view conditionally replaces mock tools |
| `src/client/arena/fixture.ts` | Add combat entity union and optional supplied player flags; retain current player/art fields |
| `src/client/arena/geometry.ts` | Add three frame boxes, `entityFrame` and equal-depth hazard layer; retain current projection/anchors and label logic |
| `src/client/arena/state.ts` | Add `combat` presentation state and three no-argument actions; add combat-only branches to existing sample/mode controls. Preserve newer art state/actions and all keyboard behavior. |
| `src/client/arena/screen.ts` | Add combat toggle/panel, glyph branch and supplied life/status classes/text. **Keep newer Walter sprite/body branches** when merging; only extend them with flags. Transform non-player entities with their new frame mapping. |
| `src/client/arena/arena.css` | Append static combat placeholder/status/control rules; retain newer font/character CSS unchanged |
| `tests/client/combat-display.test.ts` (new) | Five behavior/ownership/geometry/isolation tests alongside existing regressions |
| `README.md`, `docs/README.md` | Small discoverability links to this record; do not overwrite newer summaries |
| `docs/technical/COMBAT_DISPLAY.md`, `evidence/combat-display/` (new) | Scope, usage, file handoff, current results and selected screenshots |

`app.ts`, `main.ts`, input modules, package/lockfile, shared protocol files and
existing tests are unchanged. No local checklist item was marked complete: A6
also requires authoritative information, timer and final winner/draw behavior.
M2 and assignment wording require real integrated checks.

**Concrete dependencies:** Qasim must supply bomb/flame cells, block removals,
pickup availability/types and player life/protection/elimination from deterministic
rules. Hussain must publish agreed validated schemas/context/order and preserved
short-lived effects. Bader then maps those values into display data, removes the
fixture controls from real sessions, integrates final assets and recorded replay
updates, and verifies movement/occlusion/input lifecycle with real clients.
Protection's supplied flag here must later come from authoritative timing; local
visual completion never advances rules. Remaining-time HUD, final result,
production assets/labels/occlusion, multiplayer acceptance and R14 stay separate.

## Combined main-workspace integration — 2026-10-16

**Status:** The supplied combat component is now integrated into the uncommitted
main `feat/arena-display` workspace alongside the current fonts and Walter
v1–v4 previews. This section records **new combined checks**; the isolated section,
its screenshots and `files.json` remain historical evidence from the detached
`2e92372` worktree. No commit, push, other worktree edit or team acceptance.

Open **http://127.0.0.1:5196/** and click **Show combat samples**, then **Next step**.
For all three opt-in examples together, open:

**http://127.0.0.1:5196/?art=walter-v4&pose=walk&facing=down&typography=sample**

The combat panel is opened by its button; the URL still selects only art and
static typography. `/` retains the ordinary input panel until explicitly opened.
The existing main dev servers on 5173/5196 remain available. A separate temporary
combined build on port 5206 was used for verification, preserving the older
font/art build server on 5197 and its dated evidence. Static `05:00` / `00:00`
examples remain typography samples; they are not the A6 remaining-time HUD.

### Narrow merge and preservation

A pre-integration inventory hashed **1,002 existing Git-visible files** and saved
branch/HEAD/status, tracked diffs and copies of the seven files touched by this
integration. Only these existing files changed: README, documentation index,
arena `fixture.ts`, `geometry.ts`, `state.ts`, `screen.ts`, `arena.css`.
**All other 995 files remain byte-identical**, with none removed. The
[combined preservation/source record](evidence/combat-display/combined/files.json)
records the audit and current integration hashes; the complete baseline and
pre-change patch remain in `/private/tmp/bombing-bad-combat-integration-20261016/`.

No older application/template file replaced a newer one. New fixture/tool/test
files and original isolated evidence were transferred individually. Small hunks
added entity types/anchors, stage actions and view branches; the current
`card-text` wrapper, `dir="auto"`, typography sample, sprite bindings and review
notice were retained. Existing CSS was preserved as an exact prefix, with static
combat rules appended. The new glyph emphasis uses the prepared fonts' **600**
weight instead of requesting the isolated placeholder's unsupported 800.

Unchanged files include `index.html`, `main.ts`, `app.ts`, the art-review module
and existing tests, all input code, package/lock/configuration, shared protocol,
all fonts/originals/notices/manifests/scripts, font evidence/P-01 investigations,
and all Walter originals, prompts, exports, catalogs and reviews. No font or art
asset was regenerated. No new driver was added: the existing view-owned Walter
walk clock remains unchanged; idle/ordinary modes still have no art callback.

The isolated combat additions now extend the main fixture's state and renderer,
with the two new modules and tests retained. Its original five tests are retained, and one
new combined test checks all four versions × idle/walk through stage, mode and
reset actions without altering saved art/frame or input state. World/HUD/status
nodes remain reusable, supplied life/protection/elimination stays independent
of art frames, and Space continues only mock intentions.

### Actual combined checks

Pinned application runtime: **Node 24.21.0 / npm 11.16.0**, current locked
Rel3c/Vite dependencies. Browser tools: system **Chrome 155.0.8059.82** through
existing temporary Playwright 1.64.0, system **Firefox 158.0** build
20261007201254 / geckodriver 0.37.1. New sessions were **headless, DPR 1, default
zoom**, at actual **1280×720, 1024×576 and 1920×1080 content**. These headless
sizes do not revise the older headed/font report's capped-content limitations,
P-01 status or physical-monitor/OS/IME qualification.

From the main repository, actual commands were:

```sh
env PATH=/private/tmp/bombing-bad-foundation-runtime/package/bin:$PATH npm run check
env PATH=/private/tmp/bombing-bad-foundation-runtime/package/bin:$PATH node --import tsx --test tests/client/combat-display.test.ts tests/client/art-review.test.ts tests/client/arena.test.ts tests/client/input.test.ts
env PATH=/private/tmp/bombing-bad-foundation-runtime/package/bin:$PATH npm test
env PATH=/private/tmp/bombing-bad-foundation-runtime/package/bin:$PATH npm run build -- --outDir /private/tmp/bombing-bad-combat-integration-20261016/build
env PATH=/private/tmp/bombing-bad-foundation-runtime/package/bin:$PATH npm run preview -- --port 5206 --outDir /private/tmp/bombing-bad-combat-integration-20261016/build
env PATH=/private/tmp/bombing-bad-foundation-runtime/package/bin:$PATH node /private/tmp/bombing-bad-combat-integration-20261016/browser.mjs
python3 /private/tmp/bombing-bad-combat-integration-20261016/firefox.py
env PATH=/private/tmp/bombing-bad-foundation-runtime/package/bin:$PATH node /private/tmp/bombing-bad-combat-integration-20261016/fallback.mjs
python3 /private/tmp/bombing-bad-combat-integration-20261016/firefox-fallback.py
python3 /private/tmp/check-bombing-bad-docs.py "$PWD"
git diff --check
```

Loopback/browser/socket checks ran with sandbox permission. Build output stayed
outside the repository; existing dependencies and other running services were
preserved. Temporary browser assertions, harnesses and raw logs remain under
`/private/tmp/bombing-bad-combat-integration-20261016/`. No new app/tool dependency,
framework internal import, network/game logic or art timing change was introduced.

| New combined check | Actual result |
| --- | --- |
| Type checking / focused / full / build | PASS strict browser/server checking; **46 focused**, **111 full** tests; build passed |
| Combat + v4 walk + loaded fonts + typography | PASS **120 cases per browser** = dev/build × two/four players × original/updated geometry × three sizes × five stages. All supplied counts/statuses, actual floor-cell anchors, stable floor/obstacle/player/body/card/label/timer nodes, exact static digit boxes and panel/stage fit. [Chrome](evidence/combat-display/combined/chrome-results.json), [Firefox](evidence/combat-display/combined/firefox-results.json). |
| All Walter versions/directions/poses | PASS **64 cases per browser** = dev/build × v1–v4 × idle/walk × four facings, with four-player crowd, pickups and typography at minimum size. Correct per-version sheet dimensions, row offsets, image URLs and clock presence. Eight of these cases per browser also observed native-running down-facing sequences covering every legacy/six-frame column and wrap. |
| Ordinary fixtures | PASS **16 Chrome / 8 Firefox** dev/build two/four-player corner/update spots, with art/typography/combat panels absent and no art callback. Ordinary input tools remain present. |
| Input, repeated changes and disposal | Both browsers passed trusted direction priority/release, native text-focus reset, Space-repeat/text suppression and unchanged supplied scene. Chrome additionally retained Walter/body through six mode/show/hide cycles. Five mounted **v4 walk + typography + combat** apps per browser each had one art callback before disposal, zero afterward, empty diagnostic/mock-scheduler resources and inert captured stale art/timer/detached UI callbacks. |
| Genuine font failure | PASS **8 cases per browser**, reference/minimum × corners/crowd × idle/walk, with all four WOFF2 requests returning 503 while CSS/assets remained available. All faces reached error; supplied pickups, sprite, step controls and mixed-text field stayed usable. Both timer boxes remained **144×42 design pixels**, fixed text, no font-ready gate. [Chrome](evidence/combat-display/combined/chrome-fallback.json), [Firefox](evidence/combat-display/combined/firefox-fallback.json). |
| Served-asset preservation | PASS **42 response-body hashes** across dev/build: font WOFF2/CSS/notices and Walter v1–v4 idle/walk/metadata match disk bytes. Both HTML responses link the preserved font stylesheet exactly once. [Hashes](evidence/combat-display/combined/served-assets.json). |
| Content and preservation | Local links/anchors, new-file whitespace and `git diff --check` passed. Existing font/art evidence and unrelated files match the pre-integration hashes. |

The Chrome/Firefox counts above are fresh integration runs, separate from the
isolated 120-case matrices. Firefox emitted environment diagnostics; this is not
a clean OS-log claim. Font-failure checks are a compatibility sample, not a repeat
of preparation, conversion, shaping or the earlier slow-font/heading investigation.

Fresh visual evidence: minimum crowd
[bombs](evidence/combat-display/combined/chrome-1024-four-crowd-1.png),
[flames/protection](evidence/combat-display/combined/chrome-1024-four-crowd-2.png),
[three pickups](evidence/combat-display/combined/chrome-1024-four-crowd-3.png),
[elimination](evidence/combat-display/combined/chrome-1024-four-crowd-4.png),
[corners](evidence/combat-display/combined/chrome-1024-four-corners-2.png),
[FHD crowd](evidence/combat-display/combined/chrome-1920-four-crowd-2.png),
[Firefox pickups](evidence/combat-display/combined/firefox-1024-four-crowd-3.png),
and failed-font minimum samples in
[Chrome](evidence/combat-display/combined/chrome-fallback-minimum.png) /
[Firefox](evidence/combat-display/combined/firefox-fallback-minimum.png).
The map, characters, hazard/pickup cues, labels and tools remain visible in these
samples. No additional font, character or layout production was undertaken.

**Still open:** authoritative rules/publication/schema integration; actual
remaining-time HUD and final result; production hazard/character assets and
label/occlusion packing; unresolved Walter pose/reference findings and team art
acceptance; zoom/DPR/headed OS/IME; movement/boarding/live/replay integration;
multiplayer/M2/A6/R06/R09–R12 acceptance and R14. This local combination does not
change any checklist completion status or qualify the complete game.
