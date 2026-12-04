# Keyboard intentions through mock commands

The live arena now uses shared configurable controls and coordinates key capture,
chat, Escape navigation, and gameplay through one input priority. See the
[live keyboard and settings integration](IN_GAME_MENU.md#keyboard-and-settings).

**Map-size update — 2026-11-07:** Bader retained host-selectable 15×15, 13×13,
and 11×11 including the border, superseding the fixed 15×13 decision;
see [map rules](../product/GAME_RULES.md#7-approved-map-rules-and-layout-direction).
Earlier 13 × 11 implementation descriptions and evidence below retain their
original scope. Alignment and qualification at each selected size remain pending.

**Implemented component:** 2026-10-15, `feat/arena-display`. **Owner:** Bader.
**Reviewers:** Hussain for session/command lifecycle and Qasim for movement meaning;
team integration review pending. This records the independently testable part of
section 4 / A5. Full section 4, A5, M1, and the eight section 2 integration
follow-ups remain open.

## Scope and approved sources

The existing 13 × 11 arena is still a development geometry/data fixture. Keyboard
input reports local mock intentions; it never moves players, simulates collision,
places rendered bombs, predicts gameplay, creates sockets, or records replay.
A callback invocation and its on-screen count are not server acceptance.
**Apply sample update / Reset sample** retains its separate rendering behavior.
The mock text field exercises focus cleanup; it is not Hussain's chat component.

Behavior follows [GAME_RULES section 4](../product/GAME_RULES.md#4-approved-movement-and-controls),
[TIMING movement delivery](TIMING.md#approved-movement-delivery) and
[input ordering](TIMING.md#input-ordering-and-confirmation-recommendation),
[approved requests](MESSAGES.md#movement-and-bomb-request-recommendation), and
[browser/screen boundaries](INTERFACES.md#browser-connection-and-screen-interfaces-recommendation).
Proposed wire examples and production session phases were not adopted.

## Implementation and ownership

- `src/client/input/controller.ts` is a DOM-free controller with injected
  `move(direction)` / `bomb()` callbacks, a destination usability function, combat
  permission, status observation, and a supplied disposable one-shot scheduler.
  Intention values are the five plain direction strings or a bomb callback with
  no payload. Native events and callbacks never enter application state.
- Physical `code` plus `location` identifies WASD/arrows/Space. Only empty or
  `Unidentified` code uses `key`, normalizing ASCII WASD case. Distinct aliases
  remain distinct held keys. Newest fresh held direction wins; release falls back
  in press order. Duplicate/repeated keydown cannot reorder or revive keys.
- Effective direction changes are immediate, including the final `none`. One
  pending 100-ms refresh is re-armed after delivery. A delayed turn sends once;
  missed intervals are not replayed. Neutral input and bombs have no refresh.
  Space emits once per fresh press and only when combat is permitted.
- `src/client/input/rel3c.ts` connects public `onKey` and `on` focus/composition
  handlers. Text/editable targets, composition, and Ctrl/Alt/Meta shortcuts clear
  input and retain native behavior. Handled gameplay keys prevent their native
  scroll/activation. Shift does not change physical direction mapping.
- Focus loss, chat/text focus, hidden/blur reset, disabling, context replacement,
  and disposal clear held input and cancel refreshes. Returning focus or enabling
  starts neutral; a still-held repeat cannot restore movement or emit a bomb.
  Key releases are processed even while suppressed. A fresh non-repeat press
  works if its previous release occurred outside the scope.
- Replacement stops the old usable destination before retiring it. Unusable
  destinations receive nothing; there is no delivery queue. Captured destination
  and cancellation-generation checks reject stale scheduled work. Disposal sends
  at most one final old stop; it cannot dispatch into the disposed UI state graph.

`src/client/arena/input-fixture.ts` owns this controller in the existing Rel3c view
and exposes mock enable/combat/usability/replacement controls. `createArenaFixtureApp`
accepts optional `commandsFor` and `scheduler` injection for component checks.
`state.ts` stores only copied status fields, A/B display label, last intention,
and two counts capped at 9999; there is no retained event history. These are local
presentation observations, not recorded match state. The scene remains unchanged
by keys. Input work has no simulation or display driver.

Before choosing APIs, the pinned package's root guide, exports, event/application
and scheduling documentation, and `src/index.d.ts` were inspected. Imports use
only `Rel3c`. `onKey` owns window-blur/hidden reset and listener cleanup; public
`on` owns focus/composition handlers; `context.onDispose` cancels the controller.
Public scheduling lanes accept no deadline, so the injected input scheduler uses
one native timeout with view-owned cancellation. It does not bypass framework
normal-event ownership or add an animation/simulation schedule.

The original pin had a reproducible fallback-key reset defect. Bader explicitly
approved publishing/adopting the minimal fix. The current exact pin is
`d8ae13c89a26c182040cc98d7f7a43543b5d3be4`; see the
[architecture adoption record](ARCHITECTURE.md#approved-runtime-and-dependency-pins).
The separate [framework commit](https://github.com/l3acler/Rel3c/commit/d8ae13c89a26c182040cc98d7f7a43543b5d3be4)
corrects identity for `Unidentified`, adds two regression tests, and updates public
guides. No new API, framework copy, installed-package patch, or sibling dependency
was introduced. The sibling framework checkout was left untouched.

## Exercise the fixture

Follow the [root setup/run instructions](../../README.md#run-the-frontend-shell).
No backend is required. Click the arena (or Tab to it), then:

1. Hold W, press S, release S: direction changes up → down → up. Release W:
   direction becomes none. Try W and ArrowUp together, and arrows with WASD.
2. Hold Space: the bomb count increases once. Release and press again for another.
3. While moving, focus the mock text input: movement stops immediately. Type
   normally. Return to the arena while still holding a key: repeat stays neutral;
   release and freshly press to resume.
4. Use **Disable / Enable**, **Combat**, **Usable**, and **Input target A/B**. These are
   local context exercises. Click the arena again after clicking a button. Combat
   off suppresses bombs but permits directional intentions; unusable suppresses
   delivery. Replacement/resume never restores held keys or resends bombs.
5. Use **Apply sample update / Reset sample** to check the original node-reuse
   example. Keyboard intentions leave positions and lives unchanged.

The small status area is explicitly labelled development/mock delivery. A/B is a
local destination label, not a lobby/match ID or invented phase. The controller's
`reset`, `setEnabled`, and `replaceDestination` boundaries allow future boarding,
elimination, results/replay, transfer, and connection-loss cleanup to be exercised
without implementing those session flows.

## Verification — 2026-10-15

Environment: macOS **27.0.1**, build **26A434**, Darwin **27.0.0**, arm64;
explicitly selected Node **24.21.0** / npm **11.16.0**. The default shell remains
Node 26.3.0. No global runtime configuration was changed. Chrome checks used system
Chrome **155.0.8059.79**, Playwright **1.64.0**, headless. Browser discovery returned
no in-app browser; a temporary Playwright harness outside the repository used the
existing system Chrome. No browser dependency was added to this project.

Commands below ran with the pinned runtime directory first in PATH:

```sh
npm run check
node --import tsx --test tests/client/arena.test.ts tests/client/input.test.ts tests/contracts/common.test.ts
npm test
npm run build
git diff --check
```

| Check | Result |
| --- | --- |
| Strict client/server type checking | Passed |
| Focused tests | **64 passed**: 14 input, 8 arena, 42 common; supplied scheduler tests cover 99/100 ms, late delivery without bursts, cancellation and stale work without wall-clock sleeps |
| Full project tests | **87 passed**, including existing HTTP/WebSocket/proxy checks; initial sandbox-only `npm test` could not open tsx IPC, then the permitted local-listener run passed |
| Build | Passed; DOM/CSS only |
| Framework checks in isolated publication clone | **675 passed**, plus `npm run smoke` and `git diff --check`; separate framework commit published on `fix/unidentified-key-resets` and remote SHA verified |
| Exact-pin installation | npm installation and fresh `npm ci` passed in a temporary source copy without node_modules; `npm ls --depth=0` matched all pins; clean-copy strict check, build and all 87 tests passed; source/package/lock bytes stayed unchanged |
| Documentation and whitespace | Local Markdown links/anchors and tracked/untracked whitespace checked at handoff |
| Chrome development fixture | Passed actual Rel3c input, native focus transitions, context gates/replacement, supplied scheduler refresh, stale callback suppression and five mount/dispose cycles |
| Chrome production preview | Passed trusted key/focus paths, native held refresh and stopped silence, Space holding and reload guard, combat gate, sample update/reset and node reuse |
| Layout | No page/panel overflow at 1920 × 1080, 1280 × 720, 1024 × 576; development also checked 800 × 500 suggestion; minimum-size screenshot inspected |
| Firefox | Attempted; Playwright Firefox executable is absent. **Fresh input verification remains unverified** |

Chrome development checks used trusted automation keyboard events for opposing
priority, aliases, repeated Space, focus-to-text and return while still held.
Synthetic DOM events exercised unavailable/`Unidentified` code, composition,
Ctrl/Alt/Meta, window blur and hidden-document reset. Both fallback overlap cases
now stop immediately through the real Rel3c wiring. Real OS application switching,
native IME, and actual background-tab visibility transitions are **not qualified**
by those synthetic events. The built preview additionally used the real timeout
scheduler for held refreshes and absence of stopped refreshes; precise cadence and
late-delivery behavior are asserted with supplied time in focused tests.

The fresh copy used a writable temporary npm cache; this is a source-copy install,
not a committed teammate checkout or an offline-install guarantee. The first copy
omitted the root tsconfig; it was completed and temporary compiler emissions were
removed before the final matching build and checks. npm reported its Git integrity
warning and pending esbuild/fsevents script notices; no approval setting changed.

The Chrome harness verified old A receives its stop before B replacement, no
queued stop when unusable, no stale callback retargeting, and no intention from
detached nodes. After disposal the public Rel3c diagnostics resource counts,
active ResizeObservers, and injected pending refresh count were all zero across
five remounts. Both modes had no page/console errors. Reloading while Space was
held required a fresh press in the new instance. Earlier Firefox/rendering evidence
in [ARENA_DISPLAY.md](ARENA_DISPLAY.md) remains historical and is not a new pass.

## Remaining integration and acceptance

Hussain supplies actual session/screen command destinations and status changes.
Before retiring a still-usable context, stop/reset its controller; when already
unusable, drop intentions immediately. Replace the controller destination rather
than retargeting an old closure. Wire boarding, elimination, results/replay,
transfer, manual recovery and connection loss to these local boundaries, while
retaining the session-owned healthy socket through normal screen changes.
The mock has no protocol identity: movement-only `inputSeq` remains scoped to the
approved player/lobby-or-match control context, while bomb request IDs come from
Hussain's connection-wide request allocator. This task allocates neither and
introduces no wire fields, dispatcher, request registry, automatic resend or queue.
Confirm actual commands/allowed contexts and authoritative acceptance separately.

Qasim still owns authoritative movement/collision, bomb/combat validation, and
stale-input expiry. The controller expresses logical axes without changing the
display or simulating those rules. The
[2026-10-29 top-down revision](../art/STYLE_GUIDE.md#approved-top-down-presentation--2026-10-29)
requires the control legend and character facings to match screen-cardinal routes;
the dated checks here do not verify that renderer migration. Real two-client/server ordering,
separate lobby/arena contexts, reconnect/no-resend behavior, full lifecycle/socket
continuity, Firefox/native lifecycle checks and multiplayer/performance acceptance
remain pending. Component evidence does not complete full section 4, A5 or M1.

## Four-player task keyboard review — 2026-10-15

The current two-player fixture was opened in system Chrome before rendering edits
and the public exercises above were tried with trusted automation keyboard/focus
input and the default native refresh scheduler. Priority/release, held Space,
chat/text focus, neutral resume, combat gating, sample/reset, and reload while
holding Space passed. The same movement/focus/Space exercises passed again in
both two/four-player modes in development and built preview. The existing input
controller, adapter and mock command boundary were not edited.

The new fixture selector is outside the arena keyboard scope. Moving focus to it
stops held movement; pressing Space activates two/four-player selection and adds
no bomb intention. The expanded Rel3c event/scope/context/disposal checks also
passed. See the [four-player record](ARENA_DISPLAY.md#four-player-development-fixture--2026-10-15)
for the environment, viewport matrix, final review, and limitations.

No functional keyboard/focus failure was found in these exercises. Two UI wording
points were confusing during that review (resolved in the cleanup below):

- **Moves** counts delivered mock direction intentions, including held refreshes
  and `none` stops. It is not a distance/step count; players remain stationary.
- **A/B** identifies mock command destinations, while **Sample A/B** identifies
  rendering examples. They are independent. Sample or player-count changes do
  not replace a command destination; **Input target A/B** does.

Clicking a mock button intentionally leaves the arena unfocused; click/Tab back
to the arena and use a fresh press. Combat/usability/enabled state remains visible
on those buttons. Firefox was attempted but its executable remains unavailable;
real OS blur/background-tab/IME and real session/reconnect behavior retain their
existing unverified status. Earlier evidence above remains dated to its checks.

### Fixture label cleanup — 2026-10-15

The reviewed four-player fixture now labels the counter **Movement intentions
delivered**. Its count still includes immediate directions, held refreshes and
stops; no input behavior changed. Status, last delivery, and the **Input target
A/B** button explicitly name the mock input target, separately from Sample A/B
position controls. The side panel spacing was adjusted to fit these longer labels.
Firefox, hazards, production label packing and performance qualification remain
open. The four-player fixture and this copy cleanup form one focused commit.
