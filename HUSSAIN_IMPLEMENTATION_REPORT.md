# Hussain Implementation Report

Date: **2026-10-27**, Bahrain client date. Owner: Hussain (Player 3).
Reviewers: Bader for client/session/art integration; Qasim for rule boundaries,
departures and timing. Team review is still pending.

## 1. Executive Summary

Implemented and tested Hussain's independent session/lobby work: server ping/pong
heartbeat and one departure path, precise deadline wakeups, room revision ordering,
WebSocket rematch admission, expiry notices, manual recovery, server-owned lobby
walking, and a Rel3c DOM Los Pollos/RV scene. Existing nickname, room, host, chat,
clock and movement transport functionality was preserved and regression tested.

Prepared typed full-game rule/input/publication/client-receiver adapters with
realistic **test-only** authoritative fixtures. Those adapters deliver supplied
maps, positions, bombs, flames, block changes, lives, pickups, transitions and
final winner/draw data; they calculate none of those gameplay outcomes. The
production entrypoint still runs the existing movement slice because Qasim's
full `createMatch`/`stepMatch`/`getMatchSnapshot` engine does not exist.

Final results: **501 automated tests passed; 0 failed, cancelled or skipped**.
Strict TypeScript checking and the Vite build passed on Node 24.21.0/npm 11.16.0.
A built-mode server smoke check passed nine HTTP checks and five real WebSocket
clients, with four players in one room and the fifth in another.

Chrome/Firefox were unavailable through Browser discovery; the optional browser
script also reported Playwright unavailable. No current browser, cross-machine,
full-game, replay or 60-FPS qualification is claimed. Three AI-generated art
samples and source records were delivered; final tile exports, final door/body
layers and shared art acceptance remain incomplete. The user's follow-up
authorized configurable **Provisional** lobby settings, not new team approvals.

All work is uncommitted on `feat/hussain-completion`. No teammate branch was
merged; no commit, push, deployment, branch deletion or history rewrite occurred.
No TODO file or protected gameplay/input/arena/replay/character module was edited.

## 2. Initial State

| Item | Observed baseline |
| --- | --- |
| Starting checkout | Clean `main`, `adc5fed`; no tracked/untracked changes reported |
| Remote check | `git fetch origin` succeeded; `origin/main` remained `adc5fed` |
| Hussain branch | `origin/feat/websocet` at `465b12c96031557e3da1a749a45e106c0e5edb6f` |
| Other branches inspected | `origin/feat/arena-display` at `2796d1c`; `origin/feat/add-map-movement` at `fe7153b`; neither merged |
| Development branch | Created `feat/hussain-completion` from `origin/feat/websocet`, retaining its ancestry |
| Default Windows tools | Node 22.19.0, npm 10.9.3; did not satisfy repository pins |
| Isolated execution tools | Acquired Node 24.21.0/npm 11.16.0 through `npm exec`'s local cache; changed PATH only in task shells; no system/global installation |
| Dependencies | `npm ci` installed 24 packages from the existing lockfile; audit reported zero vulnerabilities |
| Git/SSH observation | npm printed a Git dependency integrity/SSH warning, but installation succeeded. No dependency resolution or lockfile change was needed |
| Initial checks | `npm run check` passed; `npm run build` passed; `npm test`: 474 tests, 467 passed, 7 failed |

The recovered branch already contained substantial C1–C5 work, a movement-only
match manager, and in-process rematch/reservation APIs. It had no heartbeat,
only a one-second room maintenance poll, no wire rematch or expiry notice,
no Los Pollos scene, no shipped environment assets and no full combat engine.

Six baseline failures came from a Windows-privileged file-symlink fixture shared
by the server application tests. The seventh expected Unix graceful `SIGTERM`
semantics from Windows `child.kill`. Both are within Hussain's server-test scope;
they were fixed without changing runtime/dependency versions.

Unchanged pins: Rel3c `c7ad9e2b90a2a9b727673e2cab2f8cdb0885e5be`, `ws` 8.22.0,
Vite 8.3.4, `tsx` 4.23.15, TypeScript 5.9.3, `@types/node` 24.10.1,
`@types/ws` 8.18.2. Rel3c's public entry, declarations and guide were inspected;
no framework internals were imported or changed.

## 3. Completed Tasks — C1 to C11

These labels describe the **whole task**, including its integrated acceptance
conditions. Automated verification of an independent slice is not browser or
gameplay sign-off. All referenced files appear in section 4.

### C1 — Connections, Nicknames and Identity

- Initial: server-assigned UUIDs, nickname normalization/room-local uniqueness,
  entry drafts and connection adapter already existed.
- Final: **IMPLEMENTED BUT NOT FULLY VERIFIED**.
- Changes: heartbeat gates input, close/error/timeout cleanup is idempotent;
  manual-loss UI disables sends and preserves nickname/last room-code drafts.
  Cached old admission counters cannot restore expired membership.
- Files: `connections.ts`, `heartbeat.ts`, client `connection.ts`, `nickname.ts`
  and minimal startup glue; existing nickname/connection tests updated for new state.
- Verification: existing nickname/identity/deduplication/malformed-input suites,
  new heartbeat/lifecycle tests, real socket refresh/shutdown/new-UUID checks.
- Limit: current Chrome/Firefox input/recovery interaction has not been observed.
  Identity remains anonymous connection ownership, not an account/resume token.

### C2 — Lobby and Room Management

- Initial: Quick play, private creation, six-letter codes, capacity, host transfer,
  visibility/map controls and transactional admission were already implemented.
- Final: **IMPLEMENTED BUT NOT FULLY VERIFIED**.
- Changes: ordered room publications with additive `revision`; clients reject
  stale/equal snapshots, context resets on confirmed transfer; lifecycle cleanup
  and room-owned lobby positions integrate with the existing roster.
- Files: server `rooms.ts`/`websocket.ts`/`connections.ts`; shared room/types;
  client connection/screen; room control/join and new lifecycle tests.
- Verification: existing public/private/code, collision-allocation, host, capacity,
  reservation and deadline suites; five real clients and two isolated rooms.
- Limit: team schema review and current browser Copy/input/scene checks remain.
  No public lobby browser or invitation-link feature was added.

### C3 — WebSocket Chat

- Initial: approved normalization, 200-grapheme/800-byte limit, burst/refill,
  100-entry history, text rendering and correlated responses already existed.
- Final: **IMPLEMENTED BUT NOT FULLY VERIFIED**.
- Changes: rematch transfer clears old room/history/pending work only after
  confirmed admission; expiry/loss revokes sending while retaining drafts;
  lobby input registers with the existing chat-focus reset boundary.
- Files: client network/request/screen glue and server lifecycle dispatch;
  existing chat code/rate settings were retained.
- Verification: existing chat suites exercise malformed/flood/duplicate/isolation,
  Unicode/byte limits, historical names, rematch history and uncertainty; new
  client lifecycle and real-socket rematch/expiry checks pass.
- Limit: actual typing/focus in current Chrome/Firefox and eliminated-player UI
  integration still require the real game. No chat replay was added.

### C4 — Countdown and Clock Synchronization

- Initial: supplied-time policy and clock estimator existed; one-second polling
  could observe a due match start almost a second late.
- Final: **IMPLEMENTED BUT NOT FULLY VERIFIED**; R04 remains **BLOCKED BY OPEN DECISION**.
- Changes: nearest-deadline wakeups use the same authoritative deadlines;
  maintenance remains a fallback. Countdown/boarding rendering uses the existing
  clock estimate. Cancellation resets cosmetic time and held input.
- Files: server connections/rooms, lobby scene/nickname screen; timing handoff.
- Verification: full pre-existing two/three/four-player transition matrix plus
  a real-time test with a 125-ms supplied deadline: no early start, less than
  350-ms lateness, same start on both peers and exactly one start log.
- Limit: event-loop delay still exists; this is not a real-time guarantee.
  Evaluator clarification through Bader remains necessary before R04 sign-off.

### C5 — Multiplayer Movement Delivery

- Initial: authoritative arena movement transport already called Qasim's helpers.
- Final: **IMPLEMENTED BUT NOT FULLY VERIFIED**.
- Changes: heartbeat/closure stops input through the same path; empty active
  matches retire and release rooms. New room/match contexts reject stale data.
  Added a normalized rule departure hook without calculating forfeiture outcomes.
- Files: server matches/connections, client network; protected game/input modules
  were imported through their existing exports and never edited.
- Verification: existing fixed-step, ordering, expiry, collision, fairness and
  real two/four-client movement suites; new active-close hook/shutdown tests.
- Limit: Bader's prediction/renderer and current browser feel remain dependencies.
  The inherited production map is 15×13/generic pillars versus the Approved
  13×11/two-map requirements. This pre-existing Qasim-owned mismatch was preserved
  and must be resolved by him; fixture maps do not replace it.

### C6 — Authoritative Gameplay Message Delivery

- Initial: only movement snapshots and published match-limit configuration existed.
- Final: **PARTIALLY COMPLETE — BLOCKED BY ANOTHER DEVELOPER** for production gameplay.
- Changes: `AuthorityCodec`/frames, rule function/input adapters, complete-state
  delivery, important transitions, one publication per completed step, final
  outcome freeze, private latest-state resend, receiver ordering/gap completeness.
- Files: shared `authority.ts`, server `authoritative-delivery.ts`/`rule-session.ts`,
  client `authoritative.ts` and session routing; labelled fixture and focused tests.
- Verification: typed fixtures pass full maps/players/bombs/flames/blocks/lives/
  pickups, same-step placement/explosion transitions, malformed/oversize/roster
  rejection, final winner/draw delivery and post-final rejection. Real sockets
  receive identical supplied final frames. Receiver fixture covers timeout draws
  at tick 18,000 / 300,000 ms without inventing an outcome algorithm.
- Limit: full-rule adapters are **opt-in**, not installed by the production entrypoint.
  Qasim's engine, final entity codec, bomb dispatch/result settlement and actual
  full-game integration remain unavailable. `player:bomb` remains rejected by the
  live movement-only dispatcher. No gameplay logic or test fixture runs as production authority.

### C7 — Disconnect, Heartbeat, Rematch and Cleanup

- Initial: close cleanup and rematch/reservation room APIs existed; heartbeat,
  wire transfer, expiry notice and complete results lifecycle did not.
- Final: **PARTIALLY COMPLETE** overall. Independent lifecycle/networking is
  implemented and automated-verified; full forfeiture/results integration depends
  on Qasim/Bader.
- Changes: matching-token ping/pong, strict deadline input gate, stall re-probe,
  immediate known-close/error cleanup, preserved 1009 protocol close, host transfer,
  precise cleanup, shared deduplicated rematch, source eligibility validation,
  fresh destination codes, healthy UUID/socket retention and room-expiry notices.
- Files: heartbeat/connections/rooms/matches/websocket, lifecycle protocol,
  client network/requests/screens, focused lifecycle tests.
- Verification: silent peer versus healthy automatic-pong peer, deadline input,
  duplicate departure, oversize receiver closure, simultaneous shared returns,
  reserved seats, empty new history, expiry, healthy late return, unavailable
  started destination, active departure callback and shutdown/recreation pass.
- Limit: the departure hook is ready to feed rule forfeiture, but production
  forfeiture/lives/owned-bomb persistence cannot be implemented without the engine.
  Results/rematch/replay controls belong to Bader; no replacement results UI was built.

### C8 — Lobby, Chat and Connection Integration Tests

- Initial: extensive Node/socket tests existed, but no reproducible browser file
  in this checkout covered the full requested scenario.
- Final: **PARTIALLY COMPLETE**.
- Changes: added focused lifecycle, ordering, authority, lobby motion, scene,
  asset-contract and five-client socket tests; updated affected baseline tests.
  Added optional strict-TypeScript five-browser-context acceptance script.
- Files: test additions/updates in section 4; `package.json` adds `test:browser` only.
- Verification: final full suite 501/501; actual built server handles 4+1 clients.
- Limit: five actual browser contexts were **not** executed because browser tooling
  was unavailable. The script is delivered and type checked, not browser-qualified.

### C9 — Multiplayer Verification and Server Setup

- Initial: runtime pins existed, but Windows tools were wrong-major and baseline
  tests had seven platform failures.
- Final: **PARTIALLY COMPLETE**.
- Changes: isolated correct toolchain, reproducible lockfile install, portable
  junction fixture, honest Windows process-exit assertion, PowerShell setup docs.
- Verification: actual dev-entrypoint/HTTP/Vite-proxy tests, two/three/four/five
  loopback clients, service shutdown/recreation, fresh identity, health/room cleanup,
  production entrypoint plus built JS/CSS/PNGs/manifests/source-blocking smoke pass.
- Limit: no cross-machine/device or current Chrome/Firefox tests. Windows forced
  `SIGTERM` teardown is not evidence of interactive graceful Ctrl+C shutdown.

### C10 — Assigned Environment Artwork

- Initial: no shipped environment files or accepted shared reference.
- Final: **PARTIALLY COMPLETE**.
- Changes: generated and retained both-map tile contact sheet, Los Pollos
  background and alpha RV samples; integrated labelled lobby copies; added
  approved-box/anchor placeholder manifests and reusable DOM/CSS tile classes.
- Files: three originals, source record, two public lobby copies, two arena
  manifests, screen/CSS and ASSETS.md source entries.
- Verification: original outputs visually inspected; actual PNG dimensions,
  bit depths, hashes and RV decoded alpha checked; public copies byte-identical;
  asset contract tests and built HTTP asset delivery pass.
- Limit: no final six RGBA tile exports, final RV/door layers, accepted shared
  reference, in-arena art sample review, browser alignment or rendering performance
  qualification. Samples/placeholders are explicitly labelled throughout.

### C11 — Los Pollos Lobby and RV Departure

- Initial: basic waiting/host/chat/countdown UI; no lobby scene/walking.
- Final: **IMPLEMENTED BUT NOT FULLY VERIFIED**.
- Changes: room-owned provisional walking through existing collision helper,
  2:1 DOM projection, stable nickname-keyed avatar nodes, scene input/chat resets,
  server-clock boarding in the final 3,000 ms, RV translation, late-join catch-up,
  cancellation, reduced-motion handling and server-owned arena handoff.
- Files: lobby movement/protocol, room/connection dispatch, lobby scene/nickname,
  client request/startup glue, CSS and samples.
- Verification: real five-client position agreement, spoof/stale/boarding input
  rejection, bounded collisions/expiry/cancellation, pure departure timing and
  sampler disposal tests. No animation triggers or delays authoritative match start.
- Limit: geometry/layout remain user-authorized Provisional; real DOM/keyboard,
  sample fit, Bader's final character sprites/selection and both destination
  arenas have not been integrated/verified in a browser.

## 4. Full Change Log

This inventory includes every tracked modification and new source/artifact file,
including this report. No files were deleted. Ignored `node_modules/`, `dist/`,
local test logs and npm's external cache are generated verification/install output.

57 files: 28 modified, 29 created.

| File | Change | Reason |
| --- | --- | --- |
| [HUSSAIN_IMPLEMENTATION_REPORT.md](HUSSAIN_IMPLEMENTATION_REPORT.md) | Created | Mandatory final evidence, task status, inventory and remaining responsibilities. |
| [README.md](README.md) | Modified | Current implementation limits and verified PowerShell startup instructions. |
| [assets/source/hussain/SOURCE_RECORD.md](assets/source/hussain/SOURCE_RECORD.md) | Created | Original prompts, tool metadata, hashes, actual PNG/alpha checks and production limits. |
| [assets/source/hussain/cooking_rv_sample.png](assets/source/hussain/cooking_rv_sample.png) | Created | Unmodified AI RV source candidate with real alpha. |
| [assets/source/hussain/los_pollos_sample.png](assets/source/hussain/los_pollos_sample.png) | Created | Unmodified AI restaurant/forecourt source candidate. |
| [assets/source/hussain/map_samples.png](assets/source/hussain/map_samples.png) | Created | Unmodified AI lab/desert floor/wall/block contact sheet for review. |
| [docs/README.md](docs/README.md) | Modified | Index the handoff/report and correct the obsolete lobby-scene summary. |
| [docs/art/ASSETS.md](docs/art/ASSETS.md) | Modified | Record actual generated samples, missing final exports and source evidence. |
| [docs/planning/OPEN_DECISIONS.md](docs/planning/OPEN_DECISIONS.md) | Modified | Track implementation progress without granting new approval. |
| [docs/planning/PROJECT_PLAN.md](docs/planning/PROJECT_PLAN.md) | Modified | Link current C1-C11 status and unresolved milestone gates. |
| [docs/product/LOBBIES.md](docs/product/LOBBIES.md) | Modified | Record provisional walking/scene implementation and outstanding browser review. |
| [docs/product/POST_MATCH.md](docs/product/POST_MATCH.md) | Modified | Record wire lifecycle/expiry work and real-engine/UI dependencies. |
| [docs/technical/HUSSAIN_NETWORKING.md](docs/technical/HUSSAIN_NETWORKING.md) | Created | Exact APIs/wire shapes, provisional settings, rule hookup and verification limits. |
| [docs/technical/MATCH_SYNC.md](docs/technical/MATCH_SYNC.md) | Modified | Record revision ordering and opt-in full-rule adapter limits. |
| [docs/technical/MESSAGES.md](docs/technical/MESSAGES.md) | Modified | Link scoped new message shapes and preserve schema review status. |
| [docs/technical/TIMING.md](docs/technical/TIMING.md) | Modified | Record heartbeat/deadline implementation evidence and timing limits. |
| [package.json](package.json) | Modified | Add the optional executable test:browser script; dependencies unchanged. |
| [public/assets/arena/desert_rv/sprite.json](public/assets/arena/desert_rv/sprite.json) | Created | Approved tile boxes/anchors, future filenames and explicit placeholder status. |
| [public/assets/arena/super_meth_lab/sprite.json](public/assets/arena/super_meth_lab/sprite.json) | Created | Approved tile boxes/anchors, future filenames and explicit placeholder status. |
| [public/assets/lobby/cooking_rv_sample.png](public/assets/lobby/cooking_rv_sample.png) | Created | Byte-identical RV sample used by the lobby; no final art claim. |
| [public/assets/lobby/los_pollos_sample.png](public/assets/lobby/los_pollos_sample.png) | Created | Byte-identical restaurant sample used by the lobby. |
| [src/client/main.ts](src/client/main.ts) | Modified | Minimal lobby-send, expiry and connection-loss wiring for Hussain screens. |
| [src/client/network/authoritative.ts](src/client/network/authoritative.ts) | Created | Opt-in validated full-rule receiver, gap completeness and final freeze. |
| [src/client/network/connection.ts](src/client/network/connection.ts) | Modified | Normalize room ordering/positions, correlate rematch transfer, expiry and stale-session filtering; route opt-in authority. |
| [src/client/network/requests.ts](src/client/network/requests.ts) | Modified | Shared-counter lobby movement/rematch intentions and bounded pending transfer/reset. |
| [src/client/screens/lobby-scene.ts](src/client/screens/lobby-scene.ts) | Created | Rel3c DOM scene, configurable projection, existing input reuse and deadline-driven RV sampling. |
| [src/client/screens/nickname.ts](src/client/screens/nickname.ts) | Modified | Lobby scene integration, loss/expiry availability, draft retention and scoped time/input cleanup. |
| [src/client/styles.css](src/client/styles.css) | Modified | Lobby/RV sample composition, responsive/reduced-motion presentation and tile placeholders. |
| [src/server/authoritative-delivery.ts](src/server/authoritative-delivery.ts) | Created | Codec-validated full snapshots/transitions, cadence, final lifecycle and private resend. |
| [src/server/connections.ts](src/server/connections.ts) | Modified | Registry-owned heartbeat/departure, deadline wakeups, motion and expiry subscriptions. |
| [src/server/heartbeat.ts](src/server/heartbeat.ts) | Created | Supplied-time matching-token probes, strict expiry and stall recovery. |
| [src/server/lobby-movement.ts](src/server/lobby-movement.ts) | Created | Configurable provisional room motion using existing rule collision helper. |
| [src/server/matches.ts](src/server/matches.ts) | Modified | Normalized departure hook, explicit retirement and empty active-room cleanup. |
| [src/server/rooms.ts](src/server/rooms.ts) | Modified | Expose deadlines/return source, notify actual expiry and clear lobby data on phase/cleanup. |
| [src/server/rule-session.ts](src/server/rule-session.ts) | Created | Typed approved rule function port and connection-owned bounded ordered input queue. |
| [src/server/websocket.ts](src/server/websocket.ts) | Modified | Room revision publications, validated lobby intentions and deduplicated shared rematch dispatch. |
| [src/shared/protocol/authority.ts](src/shared/protocol/authority.ts) | Created | Opt-in full-rule frame/codec/outcome contracts preserving baseline player/map configuration. |
| [src/shared/protocol/lifecycle.ts](src/shared/protocol/lifecycle.ts) | Created | Play Again/result/expiry types, builders and authority guards. |
| [src/shared/protocol/lobby-movement.ts](src/shared/protocol/lobby-movement.ts) | Created | Lobby intention/position validation and supported-field normalization. |
| [src/shared/protocol/room.ts](src/shared/protocol/room.ts) | Modified | Compatible optional revision/positions and lifecycle server-message union. |
| [src/shared/types.ts](src/shared/types.ts) | Modified | Optional room-owned lobby data; no gameplay schema replacement. |
| [tests/browser/multiplayer.ts](tests/browser/multiplayer.ts) | Created | Optional real-browser five-context UI/network acceptance script; not run successfully here. |
| [tests/client/authoritative.test.ts](tests/client/authoritative.test.ts) | Created | Validate full-frame context, gap completeness, timeout final data and freeze. |
| [tests/client/connection.test.ts](tests/client/connection.test.ts) | Modified | Update expected local UI state while retaining original connection/draft assertions. |
| [tests/client/lifecycle.test.ts](tests/client/lifecycle.test.ts) | Created | Cover room revisions, correlated transfers, expiry, stale admission and retired sockets. |
| [tests/client/lobby-scene.test.ts](tests/client/lobby-scene.test.ts) | Created | Cover boarding timing/catch-up, sampler cancellation and local recovery state. |
| [tests/client/nickname.test.ts](tests/client/nickname.test.ts) | Modified | Update expected scene/availability state; preserve existing nickname/draft checks. |
| [tests/contracts/lifecycle.test.ts](tests/contracts/lifecycle.test.ts) | Created | Reject authority/shape claims; validate exact positions and honest asset manifests. |
| [tests/fixtures/authority.ts](tests/fixtures/authority.ts) | Created | Realistic scripted full-state/transition codec and data; excluded from production. |
| [tests/server/application.test.ts](tests/server/application.test.ts) | Modified | Use a Windows junction while testing nested file realpath containment. |
| [tests/server/authoritative-delivery.test.ts](tests/server/authoritative-delivery.test.ts) | Created | Exercise complete state/effects, final freeze, budgets and approved rule/input port. |
| [tests/server/heartbeat.test.ts](tests/server/heartbeat.test.ts) | Created | Check token matching, exclusive pong/inclusive expiry, stalls and bounded cleanup. |
| [tests/server/join.test.ts](tests/server/join.test.ts) | Modified | Assert additive initial lobby data/revision without weakening identity/admission checks. |
| [tests/server/lifecycle-network.test.ts](tests/server/lifecycle-network.test.ts) | Created | Real socket heartbeat/1009/deadline/4+1/rematch/expiry/departure/recreation checks. |
| [tests/server/lobby-controls.test.ts](tests/server/lobby-controls.test.ts) | Modified | Expect revisioned snapshots and new-member positions alongside existing host-control behavior. |
| [tests/server/lobby-movement.test.ts](tests/server/lobby-movement.test.ts) | Created | Check rule collision reuse, receipt/expiry, cancellation, invalid configuration and disposal. |
| [tests/server/startup.test.ts](tests/server/startup.test.ts) | Modified | Assert actual platform process termination and retain shutdown evidence limits. |

Shared interface changes are additive: optional room revision/lobby data and the
new scoped lifecycle/authority contracts. Existing admission/chat/movement
contracts and pins remain usable. `src/client/main.ts` contains only the minimal
imports/callback wiring needed for Hussain's screen/network work. The package
change adds an executable optional test script, with no dependency/lockfile change.

## 5. Architecture and Integration

The detailed signatures, fields, allowed phases, settings and review status live
in [HUSSAIN_NETWORKING.md](docs/technical/HUSSAIN_NETWORKING.md). Key exports:

| Boundary | Export / integration |
| --- | --- |
| Transport/session | `trackConnections(transport,log?,nowMs?,options?)`; optional `lobbyMotion`, `onMatchDeparture`, `onMatchManager` hooks |
| Detection | `createHeartbeat({nowMs,ping,expire})`: `add`, `remove`, `pong`, `allow`, `maintain`, `nextDeadlineMs`, `dispose` |
| Rooms | `nextRoomDeadlineMs`, `subscribeRoomExpiry`, `rematchSourceForPlayer`; existing `finishRoom`/`joinRematch` retained |
| Room delivery | `roomPublication(room)` keeps server revision/content; `broadcastRoom` sends one shared snapshot before match start |
| Lobby movement | `createLobbyMovement(settings?)`: `sync`, `submit`, `advance`, `nextDeadlineMs`, `dispose`; calls Qasim's `movePlayer` |
| Full rule host | `RulePort` uses `createMatch`, `stepMatch`, `getMatchSnapshot`; `createRuleSession` supplies next tick/interval/time/input data |
| Rule intentions | `createRuleInputQueue({roomId,connections,capacity,playerIds})`: authenticated registry records, ordered due intentions and one departure |
| Full publication | `createAuthoritativeDelivery`: `start`, `completeStep`, `resend`, `dispose`; codec and explicit budgets required |
| Client delivery | `subscribeAuthoritative(codec,deliver)` / `createAuthoritativeReceiver`; normalized complete frames and history-completeness flag |
| Client commands | `sendLobbyMovement(direction)`, `sendPlayAgain(sourceRoomId)` reuse the session socket and request numbering |
| Scene | `departurePresentation`, `createSceneClock`, `createLobbyScene`; public Rel3c state/actions/elements/bindings/events/lifecycle |

New wire shapes:

```text
lobby:move        {requestId,roomId,payload:{inputSeq,direction}}
room:play-again   {requestId,roomId:completedSource,payload:{}}
request:result   {requestId,payload:{status:"accepted",data:{sourceRoomId,roomId}}}
                 or {status:"rejected",code:"REMATCH_UNAVAILABLE",message}
room:expired      {roomId,payload:{reason:"finished_timeout"}}
room:update       adds revision and optional payload.lobby
game:start/update/end (opt-in full-rule adapter)
                 {roomId,matchId,seq,tick,matchTimeMs,
                  payload:{state,transitions,outcome,
                    ...initialOnly:{rulesVersion,map,configuration}}}
```

Every message also has `protocolVersion:1` and its event `type`. The rematch
accepted result is followed by the existing admission acknowledgement containing
destination-only chat history and then room state. No payload ID authenticates a
sender. Exact new entity/result/recovery schemas remain review work; this task
does not mark Proposed MESSAGES.md examples Approved.

Provisional values are fully listed in the handoff: 12×8 empty lobby, speed 3,
50-ms steps, five catch-up steps, 16 pending movement intentions, sample spawn
positions, projected scene percentages, RV box/door/exit. `DEFAULT_LOBBY_MOTION`,
`trackConnections` options, `DEFAULT_LOBBY_LAYOUT`/`effects.layout` and CSS custom
properties make them replaceable. Approved combat rules, layout authority,
countdown policy and final-3,000-ms timing were not changed.

Replay, results and actual arena rendering remain Bader's work. The networking
receiver supplies normalized authoritative frames and incomplete-history status;
his public Rel3c capture/playback must consume those. Full rule functions remain
Qasim's work. No test fixture is imported by `src/`.

## 6. Automated Test Results

Actual executions; focused rows overlap the final full suite and are not additive.

| Suite/check | Command | Passed | Failed | Status | Notes |
| --- | --- | ---: | ---: | --- | --- |
| Baseline full suite | `npm test` | 467 | 7 | FAILED initially | 474 total; Windows fixture/signal assumptions |
| Final strict checking | `npm run check` | 3 configs | 0 | PASS | Browser, DOM client tests, server; includes optional browser script types |
| Final full suite | `npm test` | **501** | **0** | PASS | 0 cancelled/skipped/todo; 8,078.2455 ms reported |
| Windows/heartbeat initial focused run | `npx tsx --test tests/server/heartbeat.test.ts tests/server/application.test.ts tests/server/startup.test.ts tests/server/connections.test.ts` | 21 | 0 | PASS | Repaired baseline plus heartbeat boundary cases |
| Lifecycle socket final focused run | `npx tsx --test tests/server/lifecycle-network.test.ts` | 7 | 0 | PASS | Silent loss, deadline, 1009, 4+1 clients, rematches, late return, active departure/recreation |
| Final build | `npm run build` | 1 build | 0 | PASS | Vite 8.3.4; 71 modules; JS 162.13 kB / CSS 7.49 kB, uncompressed bundle report |
| Optional browser attempt | `npm run test:browser` equivalent `npx tsx tests/browser/multiplayer.ts` | 0 | — | UNAVAILABLE, exit 1 | Playwright package unavailable; no browser scenarios executed |
| Built server smoke | Spawned `node --import tsx src/server/main.ts` in built mode | 9 HTTP checks + 5 sockets | 0 | PASS | Actual production entrypoint, not a fixture HTTP directory |
| Documentation/content | Local Markdown/report/asset-copy checks | 444 local links | 0 missing | PASS | 13 Markdown files; 15 report sections; all 57 changed files inventoried; PNG copies identical |
| Whitespace | `git diff --check` | 1 check | 0 | PASS | Rechecked after report generation |

The final full run adds 27 tests to the 474-test recovered baseline. Final
type/build/test commands used the isolated required runtime; system Node/npm
remain unchanged. Local log output is retained under ignored `logs/`.

## 7. Browser and Multiplayer Verification

| Environment / scenario | Evidence and outcome |
| --- | --- |
| Browser availability | Browser runtime discovery returned `[]`; no current Chrome/Firefox version collected |
| Optional browser script | Delivered strict-TS five-isolated-context UI/network script; attempted execution failed clearly because Playwright was absent |
| Real clients | Node `ws` clients over real loopback HTTP/WebSockets; two/three/four-player existing suites and new five-client cases |
| Built server | `/`, `/health`, built JS/CSS, both sample PNGs and both manifests returned 200 with expected MIME/bytes; `/src/server/rooms.ts` returned 404 |
| Five-client built smoke | Four admitted to one public room, fifth to another; real production `src/server/main.ts` entrypoint |
| Heartbeat | Real `ws` automatic pong versus `autoPong:false` silent peer; supplied time reaches strict deadline; healthy peer remains, timeout input cannot mutate chat |
| Countdown | Existing supplied-time matrix plus real callback timing test; no early/duplicate start and less than 350-ms lateness in that fixture |
| Rule completion/rematches | Full authoritative frames supplied by labelled fixture codec; actual sockets/rematch admission/reservations/expiry are real |
| Restart/refresh | Known closure releases membership; service shutdown/recreation gets a new UUID and rejects the deleted source code; startup child-process checks also pass |
| Shutdown | Windows smoke ended with `[null,"SIGTERM"]`, which is forced termination. In-process resource shutdown tests pass; interactive Ctrl+C remains manual |
| Cross-machine/device | **Not performed**; only this Windows machine was available |
| Browser FPS/paint/layout/leaks | **Not performed**; no 60-FPS, no-frame-drop, four-player combat or replay-performance claim |

The existing older branch documents contain earlier browser check records. They
were not treated as verification of the changes in this task. DOM/source inspection
and a successful bundle are not substitutes for actual keyboard/visual browser tests.

## 8. Bugs Fixed

| Root cause / affected behavior | Fix | Regression evidence |
| --- | --- | --- |
| No silent-dead-peer detection retained seats/input | Approved token ping/pong, due-input gate, timeout/stall handling | `heartbeat.test.ts`, `lifecycle-network.test.ts` |
| Independent Leave/close/error paths could duplicate cleanup | Registry-owned idempotent departure plus disposed request handler | Existing departure tests and silent/oversize/active-close cases |
| One-second maintenance quantized match start observation | Re-arm nearest session deadline alongside maintenance fallback | 125-ms real deadline/no-early/single-start test |
| No room revision gate allowed stale snapshots to overwrite state | Content-based server revision and per-confirmed-room client watermark | Client lifecycle ordering/transfer test |
| No rematch wire path or correlated admission | Validated/deduplicated request/result, server eligibility, acknowledgement-ordered reset | Simultaneous return/reservation/expiry tests |
| Results expiry had no client notice; an old acknowledgement could restore local context | Expiry subscription/notice, online-access revocation and admission watermark | Client/server expiry and late-return tests |
| Last active departure retired simulation but could retain an empty playing room | Delete empty room with match retirement | Active shutdown/recreation and existing manager cleanup tests |
| No boarding/input cancellation lifecycle | Deadline-derived scene, stop at cue, reset on cancellation and owned frame/task cleanup | Scene/motion/client and real lobby input tests |
| Windows fixture required privileged symlinks | Directory junction on Windows; retain escaping-file containment assertion | Full server application suite |
| Windows forced SIGTERM was asserted as Unix graceful exit | Platform-correct result, retain in-process shutdown tests and documented Ctrl+C limit | Startup test and built smoke |

The 1009 regression test also confirms immediate identity cleanup does not cut
off the receiver's protocol-close frame. Baseline gameplay omissions and Qasim's
map-size mismatch were documented rather than repaired in protected modules.

## 9. Remaining Dependencies

### Waiting on Bader

- Connect final character sprites/selection and arena input/display to the existing
  network APIs; validate lobby projection/occlusion and both destination handoffs.
- Connect results Play again/Leave and local result/replay retention to the lifecycle
  events; consume `subscribeAuthoritative` through his Rel3c actions/capture.
- Implement/verify prediction, interpolation, replay completeness/playback and HUD.
- Coordinate the accepted shared art reference and review Hussain's samples.

### Waiting on Qasim

- Deliver the approved full-rule create/step/snapshot exports and reviewed entity,
  transition, input-result and final-outcome data. No bombs/lives/upgrades/outcome
  implementation was added by Hussain.
- Consume ordered departures for forfeiture and persistent owned bombs, and decide
  outcomes through the rules; then replace movement-only orchestration once.
- Resolve the inherited 15×13 generic map versus Approved 13×11/two-map behavior
  and seeded corner requirements without adopting unapproved wall proposals.
- Review provisional lobby bounds/movement reuse and future scenery collision.

### Waiting on Team Approval

- Final admission/lobby/rematch/authority/entity/recovery schemas and protocol review.
- Outbound slow-client/backpressure, live-room/rate/queue budgets and fault policy;
  no new unapproved disconnect/forfeit policy was silently installed.
- Snapshot recovery timeout/retry proposal, accepted art reference, final lobby/RV/
  door dimensions and layout; provisional settings are not Approved decisions.
- Evaluator lobby-start clarification through Bader before R04 sign-off.

## 10. Artwork and Asset Status

Source prompts, actual dimensions/formats/hashes and integration notes are in
[SOURCE_RECORD.md](assets/source/hussain/SOURCE_RECORD.md) and [ASSETS.md](docs/art/ASSETS.md).

| Deliverable | Actual delivery | Status |
| --- | --- | --- |
| Super meth lab floor/wall/block | Three candidates in `map_samples.png`; approved-box manifest and DOM/CSS fallbacks | **Sample/placeholder**; independent final RGBA PNGs missing |
| Desert floor/wall/block | Three candidates in the same contact sheet; separate manifest/fallback classes | **Sample/placeholder**; independent final RGBA PNGs missing |
| Los Pollos environment | `los_pollos_sample.png`, 1672×940 RGB8 PNG | **Labelled integrated sample**, browser fit/team review pending |
| Lobby cooking RV | `cooking_rv_sample.png`, 1774×887 RGBA8 PNG, decoded alpha 0–255 | **Labelled integrated sample**, final box/anchor pending |
| RV door/body/foreground layers | Open door in the source RV and provisional DOM mask | **Placeholder layering**, final independent layers missing |
| Desert arena RV scenery | Candidate RV source available for review | **Not integrated** into Bader's arena; outside-grid scenery rule unchanged |

The contact sheet is 1536×1024 RGB8 PNG and is not used as a runtime tile atlas.
Arena manifests deliberately set `file:null`; expected final paths are documented.
Floor boxes/anchors are 64×32, 32/16; wall/block boxes/anchors 64×64, 32/48.
No downloaded license or final art approval is claimed. Three originals plus
two byte-identical lobby runtime copies are retained; generated outputs were
not resized/cropped/recoloured. No other owner's artwork was touched.

## 11. Known Issues and Risks

| Severity | Issue / evidence |
| --- | --- |
| Critical | Full combat engine absent: production cannot place bombs, damage players, enforce outcomes or finish a real match. C6/C7 fixture success is not a playable game |
| High | Full engine/codec, bomb dispatch/input-result settlement, Bader's renderer/results/replay and map mismatch remain integration dependencies |
| High | No current Chrome/Firefox, cross-machine, demanding combat/replay or 60-FPS qualification; visual/input/resource behavior cannot be signed off |
| High | General outgoing backpressure/live-room/abuse budgets and failure policy remain Open; inbound 8-KiB cap and bounded known histories are not a total server-memory guarantee |
| Medium | Provisional lobby geometry/timing/layout and sample art need team review; restaurant/RV scenery is not an agreed lobby collision map |
| Medium | R04 evaluator clarification, final schemas and same-connection recovery budget remain unresolved |
| Medium | Final tile exports and body/door layers missing; candidate art has no in-arena character/hazard/scale check |
| Low | Windows forced process termination cannot qualify interactive graceful Ctrl+C; explicit manual check remains |

## 12. Remaining Personal TODOs

Only Hussain's remaining responsibilities:

- [ ] Run the delivered five-context browser script and actual chat/focus/blur,
  boarding/cancellation/copy/manual-loss checks in Chrome and Firefox when available.
- [ ] Verify LAN/cross-machine server access, failure/restart behavior and four-client
  loss timing with teammates; record actual environments and observed timing.
- [ ] Connect the real reviewed rule port/codec and bomb/result dispatch to the
  existing single authoritative driver when Qasim delivers it; verify full transport.
- [ ] Connect rule departure/final lifecycle to that port, then test real repeated
  outcomes/rematches/cleanup with Bader's UI. This is integration, not writing his UI
  or Qasim's rules.
- [ ] Finalize networking/resource/recovery schemas with reviewers; implement the
  agreed slow-client and capacity policies, without silently inventing defaults.
- [ ] Revise provisional lobby settings after scene review; verify actual input,
  character binding, projection, occlusion, late joins and handoffs in browsers.
- [ ] Prepare six final RGBA tile exports and final environment/RV/door layers after
  shared art review; update manifests/source records and verify scale/readability.
- [ ] Collect networking/lobby resource-growth and timing evidence during full-game
  stress/replay qualification; collaborate with Bader on rendering evidence.
- [ ] Check interactive Windows Ctrl+C shutdown and submit these uncommitted changes
  for Bader/Qasim review; commit/push only if separately instructed.

## 13. Integration Instructions for Teammates

**Bader:** Keep the session connection; call `sendLobbyMovement` for lobby intentions
or reuse the delivered lobby controller integration. Chat clears its registered
input owner. Call `sendPlayAgain(completedRoomId)` from your results control and
disable it while pending. Confirmed transfer arrives through the existing
admission/room stream; keep old completed result/replay separately. Subscribe to
`room:expired`/connection-close for online-action availability without deleting
your local result. Install your reviewed codec with `subscribeAuthoritative`,
apply normalized frames through your Rel3c actions and mark capture incomplete
when `historyComplete` is false. Keep controls/capture/playback in your modules.

**Qasim:** Implement the existing approved create/step/snapshot port; provide your
complete immutable display schema and codec, including baseline movement
confirmation and initial map/configuration. Feed supplied intervals, ordered
identified intentions/departures and state into rules. Return transitions and
input results; the transport never calculates bombs/damage/pickups/outcomes.
Review map discrepancy and provisional lobby boundary reuse.

**Joint hookup:** Use `createRuleSession`/`createAuthoritativeDelivery`, explicit
publication/input budgets, `stopRoom` for retirement and the departure hook for
the rules. Replace the movement-only production path in the existing single
scheduler; do not add a second combat driver or import fixtures. Verify snapshots,
final state, results/rematch/reset and replay against real gameplay before sign-off.
The preparation is reviewable; it is not authorization to edit protected modules.

## 14. How to Run and Test

See [README.md](README.md) for the maintained startup instructions. In PowerShell
with the pinned Node/npm active:

```powershell
node --version
npm --version
npm ci
npm run dev:server
```

In another terminal in this repository:

```powershell
npm run dev
```

Open `http://127.0.0.1:5173/`. Use separate browser profiles/contexts for players.
For checks and built serving, stop the development backend before `npm start`:

```powershell
npm run check
npm test
npm run build
npm start
```

Built URL: `http://127.0.0.1:3000/`; health: `/health`; WebSocket: `/ws`.
For a different backend port, set `$env:SERVER_PORT="3001"` in both development
terminals. `$env:SERVER_HOST="0.0.0.0"` binds the backend for a deliberate LAN test;
actual firewall/cross-device access remains unverified. No environment file is loaded.

Focused checks already executed:

```powershell
npx tsx --test tests/server/lifecycle-network.test.ts
npx tsx --test tests/server/authoritative-delivery.test.ts
npx tsx --test tests/client/lifecycle.test.ts
git diff --check
```

Optional real-browser check (requires an existing Playwright/browser environment;
it is **unavailable here**, not installed or silently skipped):

```powershell
npm run test:browser -- --browser=chromium
npm run test:browser -- --browser=chrome
npm run test:browser -- --browser=firefox
```

Set `BROWSER_TEST_ORIGIN` for a different running origin and, if needed,
`BROWSER_AUTOMATION_MODULE` to the automation package's ESM file URL. The browser
script adds no new dependency. The isolated tools used here were under
`C:/Users/hanwd/AppData/Local/npm-cache/_npx/fee7bea3ce46bcc3/node_modules/`;
task-shell PATH selected `node/bin/node.exe`, which ran `npm/bin/npm-cli.js`.
That cache location is evidence from this machine, not a portable dependency.

## 15. Final Engineering Verdict

1. **Networking/backend complete?** Independent session/lobby infrastructure is
   implemented and automated-verified. Full gameplay networking is not signed off;
   the engine/schema/resource integration dependencies remain.
2. **Lobby/chat complete?** Implemented with passing regression/integration checks,
   including provisional walking/scene work. Current browser/art acceptance is pending.
3. **Disconnect/rematch complete?** Heartbeat/cleanup/wire shared rematch/expiry
   work with real sockets and supplied final-state fixtures. Full forfeiture and
   Bader's real results/replay UI integration remain incomplete.
4. **Synchronization ready?** Existing movement transport runs; typed full-state
   adapters are ready for review/integration, not production-combat qualification.
5. **Visual assets complete?** No. Three sourced AI review samples and honest
   placeholders/manifests were delivered; final prepared art and acceptance remain.
6. **What did tests verify?** 501 passing automated cases, strict typing/build,
   real loopback lifecycle/movement/chat/rematch/isolation and built asset/4+1 smoke;
   no current browser or cross-machine/performance evidence.
7. **What depends on others?** Qasim's full rules/maps/outcomes and codec;
   Bader's final rendering/characters/results/replay; team schema/art/resource
   choices and evaluator clarification.
8. **Next action?** Review this branch with Bader/Qasim, run browser/LAN acceptance,
   then connect real rules and UI through the delivered adapters and finish the
   reviewed artwork. Do not describe the movement slice or fixtures as a complete game.
