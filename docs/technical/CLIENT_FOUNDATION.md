# Independent client-foundation review

**Reviewed:** 2026-10-15 on `feat/arena-display`. **Owner:** Bader.
**Reviewers:** Hussain for session/screens and Qasim for rule/display data;
coordination and team review remain pending. This records section 2 of Bader's
local checklist. Initial prerequisites can be checked before session integration;
the later items do not prevent independent rendering work. S1 and M1 remain open.

Sources: [TypeScript/setup](ARCHITECTURE.md#approved-typescript-adoption),
[coding ownership](ARCHITECTURE.md#approved-coding-and-shared-file-ownership),
[browser/screen interfaces](INTERFACES.md#browser-connection-and-screen-interfaces-recommendation),
[state/capture boundary](REPLAY.md#8-rel3c-application-and-replay-boundary), and
[existing arena evidence](ARENA_DISPLAY.md).

## Section 2 classification

Numbers follow the original checkbox order. Verified means the full item has
evidence for its stated scope. Dependent items remain unchecked even where the
current fixture already satisfies part of the wording. The independently
actionable runtime and current-client reviews are complete for this task.

| Item | Status | Evidence now | Next dependency and owner |
| --- | --- | --- | --- |
| 1. Confirm pinned Node/npm and follow README setup | Verified with explicitly selected runtime | Node 24.21.0/npm 11.16.0; working-tree checks and a fresh locked installation passed as recorded below | No remaining prerequisite for this item. Bader must select Node 24 in each working shell; the default remains 26.3.0 |
| 2. Inspect public Rel3c APIs | Verified | Installed public guide, exports, declarations, application/action, scheduling, DOM/keyed, and input/capture contracts inspected at the pinned commit | Deliberate reinspection if Bader adopts another framework revision |
| 3. Plan client files with Hussain | Dependent | Existing Bader-owned arena modules have one entry/app, local state/actions, descriptor builder, data, projection, and CSS; no duplicate session or socket owner | Bader + Hussain must review the shared controller/state handoff and actual nickname/waiting/chat screen builders. No agreement with Hussain is claimed |
| 4. Synchronous actions accepting normalized authoritative data | Dependent; fixture actions verified | Local resize and sample actions are synchronous; resize now copies only finite nonnegative width/height. These are local display actions | Remaining server-to-client room/match entity/update/outcome schemas need agreement by Bader/Qasim/Hussain, validators and normalized delivery by Hussain, then authoritative actions/integration by Bader |
| 5. Keep native objects/effects outside recorded match state | Dependent; current client verified | Host/observer stay in view closures; only dimensions enter resize. Events enter no action/state, no sockets or Promises are stored, and no recording is active | Bader must verify the same boundary when confirmed-state actions/capture exist; Hussain supplies plain validated notifications, never native socket/event objects |
| 6. Separate confirmed match data and local client concerns | Dependent; fixture separation verified | `scene` holds development data; `layout`/`updated`/mock input feedback are local presentation/demo fields. Resize preserves scene identity. The whole fixture app is outside production capture | Bader implements the confirmed-state/capture boundary only after schema agreement; Qasim supplies shared movement rules and Hussain normalized updates. Held input, prediction/history/clock offsets, connection feedback, and replay controls stay outside capture |
| 7. Integrate Hussain's screens/commands | Dependent | Arena `createScreen({ context, commands, input })` returns public Rel3c descriptors; sample toggling and injected input commands are local mocks | Hussain supplies nickname/waiting/chat descriptors and validated feature callbacks; Bader integrates them under one controller and verifies transitions |
| 8. One session subscription; healthy screen changes retain socket | Dependent | No client network adapter, session controller, subscription, or socket exists | Hussain implements the Approved connection adapter; Bader wires one controller subscriber after mount and tests healthy screen transitions without socket replacement |
| 9. Retire stale session callbacks and ignore old context updates | Dependent | Current observer cleanup is reviewed; there are no session callbacks to test | Hussain supplies subscribe/unsubscribe/dispose behavior; Bader checks session identity, current room/match, and Approved revision/sequence ordering before mutation, then verifies replacement/late deliveries |
| 10. Complete S1 clean setup/two-session/built-server/Node/browser qualification | Dependent; setup subset verified | Fresh installation, strict checking, build, and all 72 Node tests passed. Existing transport tests cover two independent Node clients and Vite proxy behavior | Bader + Hussain need real browser sessions exchanging validated game data, actual built-server/browser integration, Chrome/Firefox and teammate clean-checkout qualification. Historical startup and fixture checks are not live session acceptance |

## Current boundaries and focused fix

`main.ts` owns one mounted fixture app and its hot-reload disposal. `arena/app.ts`
creates the app and owns the view's `ResizeObserver`; observing starts through
scoped `schedule("frame")`, and `onDispose` disconnects it. The scheduled callback
is scope-cancelled on exit. `screen.ts` returns descriptors and invokes supplied
commands from public `onClick` handlers. Pure fixture/projection helpers perform
no network or browser effects. No extra driver, listeners, timers, session owner,
production store, wire types, or replay implementation was introduced.

The review found one independently fixable gap: resize validated width/height but
assigned the whole supplied object, retaining unrelated serializable fields.
`state.ts` now stores exactly `{ width, height }`. This is local input normalization;
it does not select a network unknown-field policy or authoritative update schema.
Two focused tests verify supported-field copying, caller/initial-state ownership,
immutable saved snapshots, rejection without a partial state/version change,
and recovery with valid zero/fractional dimensions.

At the pinned Rel3c commit
`c7ad9e2b90a2a9b727673e2cab2f8cdb0885e5be`, the public root exports `createApp`
and `createActionSchema`; package exports resolve to `src/index.js` with
`src/index.d.ts`. The public action contract permits writable draft assignments,
including replacing arrays. Payloads are copied/frozen before synchronous guards;
committed snapshots are immutable. Native values/functions and non-finite numbers
reject before mutation. Actions publish atomically on success and cannot return
Promises. Tests exercise the application boundary through public APIs without
changing framework internals or treating fixture data as authoritative.

## Future integration handoff

Confirmed initial map/entities, ordered/timed updates, and the final authoritative
outcome belong in Bader's deterministic match state. Chat, local UI, held inputs,
prediction/interpolation history, clock estimates, session handles, request
correlation, connection feedback, capture status, and replay controls remain
outside that recording. Playback gets a separate app/view and reuses rendering.
These are the Approved boundaries, not a selected production store design. The
compact capture representation/budgets and remaining entity schemas retain their
Proposed/Open status; no implementation is inferred from their examples.

Hussain owns `src/client/network/` and nickname/waiting/chat modules; they are not
present. Before integration, Bader and Hussain need to agree the controller's
validated-data and screen-command handoff using the Approved interface, without
renaming fixture types into wire contracts. Shared protocol validators belong to
Hussain; Qasim reviews authoritative entity/movement semantics. Bader then owns
atomic confirmed-state actions, screen transitions, subscription lifetime, and
context/order checks. Real integration must verify each side together.

## Verification and limits

The [root setup instructions](../../README.md#run-the-frontend-shell) remain the
single startup reference. On macOS **27.0.1** (build **26A434**), Darwin **27.0.0**
arm64, commands explicitly selected
Node **24.21.0** from a temporary local extraction of the cached npm runtime
archive; npm was **11.16.0**. The default shell remains Node **26.3.0**. No global
configuration, project dependency pin, or lockfile changed.

The host version was checked directly with `sw_vers` and `uname`; the successful
2026-10-15 npm-ci log also records Darwin 27.0.0 with Node 24.21.0/npm 11.16.0.
This corrects an OS version copied from older evidence. The dated 2026-10-14
arena/startup records retain their historical environment claims.

| Check | Result on 2026-10-15 |
| --- | --- |
| Working-tree `npm run check` | Passed strict browser/server checking |
| Working-tree focused arena/common tests | All **49** passed, including **7** arena tests |
| Working-tree `npm run build` | Passed |
| Fresh `npm ci` | Passed in a temporary copy of current source/config/tests without node_modules or generated output; used a writable temporary cache and online downloads for missing packages. The initial offline attempt lacked cached Vite and failed; offline reproducibility was not established |
| Fresh installation `npm run check`, `npm run build`, `npm test` | Passed; all **72** Node tests passed, including existing HTTP/WebSocket/proxy tests |
| Fresh installation `npm ls --depth=0` | Exact project dependency pins and Rel3c Git SHA matched; source and clean-copy package/lockfile bytes stayed identical |
| Documentation links/content and `git diff --check` | Checked at handoff |

Installation reported npm's Git-dependency integrity warning and pending
esbuild/fsevents install-script notices; no script-approval setting was changed.
The completed build/tests verify the installed tooling used in this task.
The fresh installation is a copy of the current uncommitted source, not evidence
that another teammate has installed a committed branch checkout.

At foundation-review time, Browser discovery returned no available browser, so
that task did not claim a fresh Chrome/Firefox resize/disposal pass. The
[2026-10-14 arena record](ARENA_DISPLAY.md#verification-record)
contains earlier real headless Chrome/Firefox node-reuse, container-resize,
observer-disconnection, and hot-reload checks. Today's source review confirms the
same observer/scheduled-work/DOM disposal paths; they were unchanged. The
foundation task's only runtime edit normalizes resize payload fields, preserving
valid dimensions and rendering behavior. The separate
[heart-display follow-up](ARENA_DISPLAY.md#heart-display-review-follow-up--2026-10-15)
subsequently checked the current working tree in system Chrome, including sample
updates, three viewport sizes, node reuse, and disposal; Firefox remained
unavailable. Those checks do not replace full browser/session qualification.
There is no evidence yet for actual screen/session replacement, healthy socket
continuity, stale updates, authoritative capture, or full multiplayer/performance
qualification. Those combined checklist items remain open.

**Next bounded task:** Agree the client file/controller handoff with Hussain.
The separately implemented [keyboard-intention fixture](KEYBOARD_INPUT.md) uses
mock callbacks and Approved focus rules without a live session. Its component
evidence does not close any of the eight integration items above or alter this
foundation audit's acceptance scope.
