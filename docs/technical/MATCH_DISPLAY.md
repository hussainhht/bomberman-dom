# Local timer and results display

**2026-10-16 · A6 presentation component.** Bader owns the display; Qasim owns
outcome/final-state rules and Hussain owns authoritative delivery. The main
`feat/arena-display` workspace now demonstrates supplied remaining time and final
results alongside the existing combat/font/Walter fixtures. This is local
component evidence. Authoritative A6, M2, R13 and R14 acceptance remain open.

Sources: [A6](../planning/PROJECT_PLAN.md#4-baders-tasks-game-display-controls-replay-and-characters),
[Approved match limit and rounding](../product/GAME_RULES.md#approved-five-minute-match-limit),
[results behavior](../product/POST_MATCH.md#player-experience-and-decision-status),
[clock origins](TIMING.md#approved-timer-clock-origins),
[HUD direction](../art/STYLE_GUIDE.md#cook-time--upper-center), and the
[existing timer helpers](MATCH_TIMER_DISPLAY.md). Exact final-outcome wire fields
remain [Proposed](MESSAGES.md#final-match-outcome-recommendation).

## Run and inspect

Use the pinned Node/npm setup in the [development guide](DEVELOPMENT.md#run-the-frontend-shell)
and `npm run dev`. No backend is needed for this fixture. The existing combined
review server is at <http://127.0.0.1:5196/>. For combined artwork/typography use
<http://127.0.0.1:5196/?art=walter-v4&pose=walk&facing=down&typography=sample>.

Click **Show match samples**. The header replaces its development eyebrow with
**Sample time**. The sidebar labels the entire mode **LOCAL MATCH DATA**:

| Control/example | Supplied elapsed milliseconds | Remaining display | Supplied lives, two / four players | Result |
| --- | ---: | --- | --- | --- |
| Initial / Reset samples | 0 | `05:00` | 3,3 / 3,3,3,3 | None |
| Next time | 123,000 | `02:57` | 2,1 / 2,1,3,2 | None |
| Next time | 299,100 | `00:01` | 2,1 / 2,1,3,2 | None |
| Next time | 300,000 | `00:00` | 2,1 / 2,1,3,2 | Awaiting supplied result |
| Winner sample | 142,500 | `02:38` | 2,0 / 2,0,0,0 | Walter / Heisenberg_Alpha |
| Time draw | 300,000 | `00:00` | 2,1 / 2,1,3,2 | Draw — time expired |

**Next time** stops at zero and is disabled on either supplied final. Winner and
draw buttons select independent predefined examples; they are not a chronological
rules sequence. Selecting the earlier winner after zero intentionally changes the
sample. Neither zero time nor zero lives infers a result. Final participant
identity stays visible, with numeric final lives in the HUD and explicit OUT /
ELIMINATED feedback for the supplied eliminated players.

**Apply sample update / Reset sample** changes only geometry while this mode is
open; supplied time and final lives stay fixed. Two/four-player switches start a
fresh local time sample for the selected roster. **Reset samples** clears the
final and restores start lives. Hiding the panel restores ordinary sample
semantics. Combat and match panels are mutually exclusive; switching discards
the previous example, including its ephemeral combat entities or result.
Static `typography=sample` digits remain independent fixed font examples.

Arena keys remain labeled **mock intentions**, including while showing a final.
WASD/arrows exercise focus and key priority, and Space only increments the mock
counter. This fixture does not implement the real results transition/input gate;
POST_MATCH's server-final transition must stop gameplay and clear held keys when
actual sessions are connected. No rematch, results navigation, replay controls,
Leave, session policy or simulated server is introduced here.

## File and integration handoff

| File | Change and boundary |
| --- | --- |
| [match-fixture.ts](../../src/client/arena/match-fixture.ts) | New fixture-only typed examples, owned copies and life overlays. Uses the existing pure `formatRemainingMatchTime` with the Approved initial 300,000 ms limit and ceiling display policy. These names/records are not wire schemas. |
| [match-tools.ts](../../src/client/arena/match-tools.ts) | New Rel3c time/result bindings and explicit synchronous sample controls. Fixed 126×36 digit box; body-font label and DSEG7 digits with monospace fallback. |
| [state.ts](../../src/client/arena/state.ts) | Local preview state/actions; exclusive modes, bounded stepping, replacement/reset, retained geometry/art/input boundaries. |
| [screen.ts](../../src/client/arena/screen.ts) | Conditional HUD clock and sidebar; final-life text in existing keyed player cards. Existing entities, labels and body nodes remain keyed/reused. |
| [arena.css](../../src/client/arena/arena.css) | Appended local layout styles. Two compact 44-pixel-high sample toggles fit beside the existing typography strip. |
| [match-display.test.ts](../../tests/client/match-display.test.ts) | Seven new tests for supplied times, explicit finals, ownership, reset/switching, frozen records and rejected sample inputs. |
| README and docs index | Short running instructions and links to this focused record. |

There is no change to app lifecycle, the existing walk clock, main entry, input
controller, geometry/anchor/depth mapping, shared protocol registry, dependency
pins, timer helpers, font files or Walter sources/exports. No ambient time, fuse,
damage, protection, animation or outcome timer was added. All state updates use
public synchronous Rel3c actions; ordinary application DOM/events stay managed
by Rel3c. The only existing rAF driver belongs to the opt-in walking preview.

For real integration, Hussain must provide validated logical match time and
initial limit, plus agreed final data/context. Qasim must provide the immutable
final state/outcome and frozen end time, including sole/zero survivor and last-step
precedence. Bader maps that data into live/results and captured replay displays,
clears held input/stops gameplay at the actual final transition, and retains
results/replay across server room cleanup. Do not expose these local actions as
network message handlers or adopt their record shapes as the pending schema.

## Verification and limits

The task's source inventory, commands, browser harnesses and full logs are in
`/private/tmp/bombing-bad-match-display-20261016/`; selected portable evidence is
linked below. All checks use the current combined workspace rather than claiming
older art/input matrices as new timer/results evidence.

Pinned runtime: Node 24.21.0, npm 11.16.0, TypeScript 5.9.3, tsx 4.23.15 and Vite
8.3.4 on macOS arm64. Commands run with
`/private/tmp/bombing-bad-foundation-runtime/package/bin` first on `PATH`:

- `npm run check` — both strict configurations passed.
- `node --import tsx --test tests/client/match-display.test.ts tests/client/match-timer.test.ts tests/client/combat-display.test.ts tests/client/art-review.test.ts tests/client/arena.test.ts tests/client/input.test.ts` — **67 passed**.
- `npm test` — **132 passed**, including existing local socket tests.
- `npm run build -- --outDir /private/tmp/bombing-bad-match-display-20261016/build`
  — passed, **59 modules transformed**; output stayed outside the repository.

New headless browser checks passed in installed **Chrome 155.0.8059.82** and
system **Firefox 158.0** (WebDriver, build ID `20261007201254` in its result record).
Development `5196` and isolated production build `5216` each exercised two/four
players, corners/crowd, all six match examples, and actual content sizes
**1280×720 / 1024×576 / 1920×1080** (1× / 0.8× / 1.5× stage scales): **144 cases
per browser**. Assertions cover the whole map/page and sidebar fit, exact supplied
time/final lives, explicit elimination, stable cell/obstacle/player/body/label/card
and clock nodes, bounded controls, reset/hide and independent static font samples.

- [Chrome results](evidence/match-display/chrome-results.json) and
  [Firefox results](evidence/match-display/firefox-results.json): native W/D
  priority, arena-to-text focus reset, repeated Space suppression, scene isolation,
  frozen final over real elapsed time, repeated sample replacement, and five
  active-input mount/dispose cycles per browser. Supplemental lifecycle probes
  made the new arenas visible before key dispatch: one move before disposal, a
  final stop during disposal, then no delivery from stale input/art callbacks or
  detached reset controls. Pending art callbacks and scheduler tasks clear;
  diagnostics report no remaining resources. Ordinary fixtures have no art clock;
  walking previews retain exactly their existing one.
- Minimum-scale v1–v4 idle/walk previews in all facings passed on dev/build:
  **64 art combinations per browser**; the original 48×64 box, row and sheet sizes
  remain correct, down-walk captures observe all columns and wrap. The ordinary
  fixture also passed **16 Chrome / 8 Firefox** combinations. These are component
  compatibility checks, not resolution of the existing Walter gait findings.
- Genuine HTTP 503 responses for all four font files passed **24 new match cases
  per browser** (winner/draw/reset × two/four players × corners/crowd × reference/
  minimum). Fixed clock/static digit boxes, single-line toggles, sidebar fit and
  native text focus remained usable. No font-loading gate was introduced.
  [Chrome fallback](evidence/match-display/chrome-fallback.json),
  [Firefox fallback](evidence/match-display/firefox-fallback.json).
- Switching from a final into all five existing combat stages passed **20 focused
  regression cases per browser** across both rosters/placements, including
  entity cleanup/counts, protection/elimination flags and panel fit. They are in
  the fallback records under `combat`; these regression cases used loaded fonts.

Screenshots were inspected for unclipped controls and HUD identities, readable
zero/result/final-life text, and retained map routes at minimum/reference/FHD:
[minimum winner, Chrome](evidence/match-display/chrome-1024-four-crowd-winner.png),
[minimum winner, Firefox](evidence/match-display/firefox-1024-four-crowd-winner.png),
[minimum zero waiting](evidence/match-display/firefox-1024-four-crowd-zero.png),
[reference zero waiting](evidence/match-display/chrome-1280-two-corners-zero.png),
[FHD draw](evidence/match-display/chrome-1920-four-crowd-time-draw.png),
[Chrome fallback](evidence/match-display/chrome-fallback-minimum.png), and
[Firefox fallback](evidence/match-display/firefox-fallback-minimum.png).
The first new browser run exposed a scheduling assumption in the test harness;
checks now wait for Rel3c's DOM bindings. Firefox then exposed a 16-pixel sidebar
overflow, corrected by removing a redundant development sentence. Final runs
pass; the Firefox overflow probe remains in the task directory.

Actual browser commands: `node /private/tmp/bombing-bad-match-display-20261016/browser.mjs`,
`python3 /private/tmp/bombing-bad-match-display-20261016/firefox.py`, the analogous
`fallback.mjs` / `firefox-fallback.py`, and supplemental `lifecycle.mjs` /
`firefox-lifecycle.py`. Production and deliberate font-failure servers used
`python3 -m http.server 5216 --bind 127.0.0.1 --directory /private/tmp/bombing-bad-match-display-20261016/build`
and `python3 /private/tmp/bombing-bad-match-display-20261016/fallback-server.py`.
Firefox used `/private/tmp/bombing-bad-combat-check/driver/geckodriver --port 4476 --host 127.0.0.1`
and `/Applications/Firefox.app/Contents/MacOS/firefox`; Chrome used its installed
application binary and the existing external Playwright harness, with no package
changes. [Harness](evidence/match-display/browser.mjs),
[shared DOM checks](evidence/match-display/check-page.js),
[Firefox harness](evidence/match-display/firefox.py) and adjacent evidence files
retain the actual task paths; adapt paths to reproduce elsewhere.

`python3 /private/tmp/check-bombing-bad-docs.py /Users/baderal3foo/git/reboot01/Projects/bomberman-dom`,
new-text whitespace checks and `git diff --check` passed. The
[preservation inventory](evidence/match-display/preservation.json) confirms
**1,032 of 1,037** pre-existing Git-visible files remain byte-identical, with none
removed. Only README, docs index, state, screen and appended CSS changed; the
three new implementation/test files and this record/evidence are listed in the
[file hash inventory](evidence/match-display/files.json). No font/art/combat
source, original evidence, Firefox P-01 report, dependency/lock file, or other
worktree changed. Historical records remain dated and intact. All work is
uncommitted; no acceptance/checklist completion was granted.

No real network/rules timing, multiplayer, movement interpolation, boarding,
rematch/replay, shared-reference/team acceptance, final roster art, production
occlusion/label packing, zoom/DPR matrix, headed OS/IME or performance/R14
qualification is claimed. Older dated font/Firefox and Walter visual limitations
remain recorded in their original documents. The local compact timer layout is a
development placement; the final upper-center Cook Time composition still needs
production layout review. No additional character iteration or acceptance occurred.
