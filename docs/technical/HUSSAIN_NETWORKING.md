# Hussain networking and lobby handoff

> Historical record. The server described here was removed on 2026-12-31
> (commit 3dbed29); its files and commands no longer exist. See the
> [current server modules](ARCHITECTURE.md#current-server-modules).
> Live tests: [server/heartbeat.test.ts](../../tests/server/heartbeat.test.ts),
> [server/room-lifecycle.test.ts](../../tests/server/room-lifecycle.test.ts),
> [server/match-delivery.test.ts](../../tests/server/match-delivery.test.ts).
> The Approved
> [heartbeat policy](TIMING.md#approved-heartbeat-and-disconnect-detection) is still in force and
> runs on the live server.

**Historical record.** The preview application and its `/ws/lobby` route were
retired in the 2026-11-30 consolidation. Classic at `/` uses the live
`/ws` orchestrator. [Current routing](ARCHITECTURE.md#approved-single-classic-client)

**2026-12-23:** The live orchestrator now runs this heartbeat itself; `trackConnections`, described below, is not used by the live server.

**2026-11-07 connected lobby/arena follow-up:** `?client=lobby` kept its
original lobby layout on the default `/ws` arena client. Host map-size,
destination and visibility controls published through that room. The selected
square size reached the authoritative match and live/replay views. The old movement-only
preview used the former `?client=lobby-preview` and `/ws/lobby` routes
with independent rooms. The historical transport description below applies to
that preview.

**2026-11-06 default-product integration:** `/ws` now publishes the existing
lobby position shape and validates `lobby:move` through a registry adapter to the
same movement stepper used by this preview. It also answers the existing clock
exchange. The main Rel3c client renders a top-down tile world with real character
sprites and collision-aware cosmetic boarding, then enters the real arena on
`game:start`. Rooms remain independently owned by their original transports;
no new socket stack or match simulation was added. See
[current architecture and checks](INTERACTIVE_LOBBY.md). Historical preview
projection/token/art notes below do not describe the new default scene.

**2026-10-30 style update:** Both map sets, decoration, Los Pollos and the RV
must match the [smooth generated chibi direction](../art/STYLE_GUIDE.md#approved-smooth-art-direction-for-every-asset--2026-10-30).
The earlier pixel/isometric source prompts and labelled lobby/RV samples below
are historical/development assets. Prepare matching smooth top-down replacements
and body/door layers; final geometry, integration and browser checks remain pending.

**2026-10-29 visual direction:** The shared view is now
[top-down](../art/STYLE_GUIDE.md#approved-top-down-presentation--2026-10-29).
The existing scene layout/art and check evidence below are implementation
history, not accepted top-down geometry. Lobby presentation/art migration
remains pending; session/protocol authority is unchanged by the camera decision.

Updated 2026-10-27. Owner: Hussain. Reviewers: Bader (client/session integration)
and Qasim (rules/departure/timing integration); review remains pending.
This is an implementation record under the user's C1–C11 request, including
explicit authorization for configurable provisional lobby settings. It records
no new Bader approval. The lobby start policy remains Provisional and R04 still
requires evaluator clarification. Check records are linked below; the
[UI checks](UI_CHECKS.md) cover the subsequent presentation work and its limits.

## Historical preview session and lobby

After the main/arena merge, `main.ts` created the HTTP/WebSocket application.
It attached `trackConnections` to the preview's `/ws/lobby` endpoint. The
default arena used the `/ws` orchestrator. Each transport served its own
room registry and wire shape. The preview endpoint was removed from startup
on 2026-11-30.

One session socket has a server-issued UUID, request counter, clock estimate,
room context and optional match context. Nickname, Quick play, private creation,
code admission, host controls and chat reuse that connection. This preview's game
path remains the previously delivered movement slice; it is not a full match.

`trackConnections(transport, log?, nowMs?, options?)` owns the registry, heartbeat,
room deadlines, provisional lobby movement service and existing match manager.
`options.lobbyMotion` replaces the provisional walking settings below.
`options.onMatchDeparture` receives `{playerId, roomId, matchId, serverTimeMs}`
once after input is stopped. It is the full-rule forfeiture integration hook,
not an outcome computed by the network layer. `options.onMatchManager` exposes
the manager to server integration; `manager.stopRoom(roomId)` retires its driver
and player index when an authoritative engine supplies a final result.

`createHeartbeat` uses one outstanding token per peer. First ping is immediate,
the next follows a matching pong by 5,000 ms, and the response window is 10,000 ms,
exclusive at its end. All application input is gated by due detection. Maintenance
stalls of at least 10,000 ms re-probe with fresh tokens/window. Known close,
explicit Leave, transport error and timeout share one idempotent departure path.
An exact deadline timeout and a one-second maintenance fallback enter the same
boundary; neither advances gameplay. Native ping/pong stays outside JSON/replay.

`nextRoomDeadlineMs` supplies the next wait/countdown/reservation/results deadline.
The transport wakes at the nearest session/lobby/heartbeat deadline, so room start
does not wait for the next one-second poll. Node event-loop delay remains possible;
this is not a real-time guarantee. `subscribeRoomExpiry` observes cleanup even when
another room API processes the due deadline first. Its transport subscription,
timers, scene state and socket listeners are disposed on shutdown.

## Scoped wire contracts

These additions preserve the existing version-1 movement/admission/chat path.
Their exact fields are user-authorized implementation choices awaiting team
schema review; they do not approve unrelated Proposed examples in MESSAGES.md.
All use common JSON preflight, then per-event/context/authority validation.

| Event/field | Supported data and behavior |
| --- | --- |
| `room:update.revision` | Optional additive nonnegative safe integer. Actual server publications start at 0 and increase only for changed state. Same data keeps its revision. Once a revised snapshot is received, the client rejects missing/older/equal revisions for that room. A confirmed new room starts its own stream |
| `room:update.payload.lobby` | Optional `{columns, rows, positions: {[playerId]: {x,y,direction,settledInputSeq}}}`. Exact current roster, finite in-bounds tile coordinates, validated directions/counters. Copied without unsupported fields; absent during combat/results |
| `lobby:move` | Top-level `requestId`, `roomId`; payload `{inputSeq, direction}`. Movement-only counter per room; sender comes from the registry. Identity/position/speed/time claims reject. Wrong room/phase, duplicates/stale sequences and boarding input change nothing; valid movement has no private response |
| `room:play-again` | Top-level `requestId`, `roomId` identifying the completed source; payload `{}`. No client-selected identity/name/destination/map. Only authoritative return eligibility permits transfer |
| accepted rematch `request:result` | Correlated `requestId`; payload `{status:"accepted",data:{sourceRoomId,roomId}}`, followed by the existing `player:joined` carrying destination-only chat history, then destination `room:update`. Healthy UUID/socket are preserved |
| rejected rematch result | `{status:"rejected",code:"REMATCH_UNAVAILABLE",message}`. Keep old results membership if it exists. No automatic Quick play fallback, retry or speculative view transfer |
| `room:expired` | Top-level finished `roomId`; payload `{reason:"finished_timeout"}`. Revoke membership/chat at the existing 60-second deadline, retain a healthy socket and local result/replay. The notice is context checked and never authorizes admission |

**2026-12-24, Proposed:** The live `/ws` server no longer sends `room:expired`. A
finished room stays open until its last person leaves, and a closed connection keeps
its seat; see [the messages](MESSAGES.md#rooms-ready-and-returning-messages).

Request retention stays at the Approved 256 completed results / 30,000 ms, and
existing chat limits remain unchanged. Duplicate rematch requests replay their
cached outcome and never transfer twice; changed meaning reuses no operation.
The client's `sendPlayAgain(sourceRoomId)` permits one pending rematch request.
It waits for correlated success plus admission acknowledgement before changing
room context, then resets old match, movement counters, chat/control pending work
and room revision. Old room/match/socket updates cannot populate that new context.
After expiry, old admission counters cannot restore a deleted membership.

`sendLobbyMovement(direction)` and `sendPlayAgain(sourceRoomId)` are exported
from `src/client/network/connection.ts`. The existing `subscribeRoomMessages`
and `subscribeConnectionClose` callbacks remain the normal UI boundary. No
screen owns or replaces the session socket. Connection loss disables online
actions, disposes input/display work and offers Back to join with drafts retained.
The results/replay owner must keep his completed data outside that live state.

## Provisional walking and scene settings

The user explicitly authorized reasonable replaceable values on 2026-10-27.
These are **Provisional implementation settings**, not Approved team choices.

| Setting | Current value / replacement point |
| --- | --- |
| Gathering bounds | Preview: empty 12 × 8 bounds, preserving the historical sample scene. Default product: shared `src/shared/lobby-world.ts` furniture/wall/RV footprints supplied through the same engine's geometry adapter |
| Speed and bodies | 3 tiles/s; reuse Qasim's existing `movePlayer`, its 0.7-tile body and collision handling. Players pass through each other; no combat rules added |
| Timeline | 50-ms steps/publication opportunities (20/s); at most five retained catch-up steps; older lobby elapsed time is discarded rather than teleported. Separate from combat's Approved 60-step driver |
| Queued inputs | 16 per member; oldest pending movement is coalesced/settled. Per-room counters, receipt-time application, 100-ms client refresh and 500-ms stale stop. No client time/distance accepted |
| Initial sample positions | Preview keeps `(1.5 + admissionIndex × 2, 3.5)`. Default product uses shared `LOBBY_SPAWNS`: x = 1.5 / 3.5 / 4.5 / 6.5, y = 5.5. Combat corners are unchanged |
| Scene projection | `DEFAULT_LOBBY_LAYOUT`: origin 20% / 42%, projected width 58%, height 43%; replace with `effects.layout` |
| Cosmetic door / exit | Door target 82% / 65%; RV travel 230% of its own width; configurable via `LobbyLayout` |
| RV box | CSS custom properties `--lobby-rv-left/top/width/height`, defaults 66% / 45% / 29% / 31%. Sample door mask: left 50%, top 42%, width 8%, height 35% of box. Final foreground layers are missing |
| Composition | Fitted 16:9 DOM shell, grouped room controls/chat and a portrait entry layout; scoped Chrome size/interaction evidence and remaining qualification in [UI_CHECKS.md](UI_CHECKS.md) |

All free movement stops at the Approved final-3,000-ms cue. Cosmetic boarding
occupies approximately 2,000 ms and departure the final 1,000 ms. Progress comes
from the shared server-clock estimate/deadline. One rAF sampler schedules plain
time data through Rel3c's normal lane; all DOM properties are public bindings.
Cancellation resets input/time; late joins sample current progress. Reduced-motion
CSS hides automatic transit while preserving the shared deadline. No animation
callback can start or delay combat. Scene scopes dispose frames, scheduled work,
input refreshes and owner registrations. Character tokens remain placeholders;
Bader's sprite/selection integration is still required.

## Full gameplay integration boundary (preview adapter remains opt-in)

**Arena path on 2026-11-01:** `src/game/match.ts` exported
`createMatch`, `stepMatch` and `getMatchSnapshot`; the default `/ws` orchestrator
called these rules for combat. The separate `/ws/lobby` preview used the
movement-only manager. The adapter description below records the preview
implementation. [Combat and replay evidence](TOP_DOWN_ARENA.md)
Do not import test fixtures into application code. The following modules
complete Hussain's independent data-delivery side without supplying gameplay rules:

- `RulePort<Creation,State,Display,Transition,InputResult>` in `rule-session.ts`
  uses those three approved function names. `createRuleSession` invokes creation
  once, supplies exactly one validated next interval to each step, and forwards
  the rule snapshot/transitions/results. It has no timer or ambient simulation.
- `createRuleInputQueue({roomId,connections,capacity,playerIds})` accepts actual
  registry records for movement/bomb intentions, assigns accepted order and
  receipt time, and supplies due inputs at interval start. Departure removes that
  player's queued intentions and queues one normalized departure. Capacity is
  explicit; departure records add at most the four roster entries. Rules still
  own processing order, bomb legality, forfeiture and outcome.
- `createAuthoritativeDelivery` validates supplied display state via an injected
  `AuthorityCodec`, preserves baseline player movement fields and initial
  map/configuration, and emits seq-0 `game:start`, routine every-third-step full
  `game:update`, important/transition publications and one final `game:end`.
  One completed step produces at most one publication. Its required explicit
  frame-byte/transition budgets have **no unapproved production defaults**.
- `RuleSnapshot<Display>` is `{tick,matchTimeMs,state,outcome}`;
  `RuleStep` adds `{transitions,important}`. The codec provides `readState`,
  `readTransitions`, `playerIds`, and `initial(state) → {map,configuration}`.
  Full-rule entity fields are codec-owned, not guessed by transport.
- `AuthorityFrame` uses the existing common/context/seq/tick/time envelope;
  payload has `{state,transitions,outcome}` and initial-only
  `{rulesVersion,map,configuration}`. `MatchOutcome` is supplied as
  `{kind:"winner",winnerPlayerId,reason}` or `{kind:"draw",winnerPlayerId:null,reason}`.
  Exact final reason/entity/transition schemas remain review work.
- On supplied final outcome, delivery stops the supplied simulation, freezes
  publication, calls `finishRoom`, publishes the final data then finished room,
  and wakes session cleanup through `changed`. `resend(playerId)` privately
  returns the latest full publication with its original sequence, without room
  authority for departed members. `dispose` releases retained frame/transition data.
- Bader calls `subscribeAuthoritative(codec,(frame,historyComplete) => …)` in
  `src/client/network/authoritative.ts` and normalizes these data into his Rel3c
  actions/capture. The session's existing socket routes the frames. The receiver
  validates exact roster/context, filters old sequences/times, accepts a newer
  full snapshot after a gap, marks missing history incomplete, freezes after end
  and resets on session disposal. It does not implement his renderer/replay.

The 2026-11-01 handoff proposed connecting the movement-only orchestration to
Qasim's rule port and matching its departure hooks. The preview dispatcher
rejected `player:bomb`; the live orchestrator handled it on `/ws`. The
production application now uses the live orchestrator for all game sessions.
Snapshot recovery timeout and retry tuning retain their Proposed status.

The realistic typed fixtures under `tests/fixtures/authority.ts` contain full
map/players/bombs/flames/blocks/lives/pickups and ordered transitions. They are
scripted transport evidence only: no bomb, damage, random-drop or winner algorithm.

## Browser checks and verification limits

`npm run test:browser -- --browser=chromium` runs the optional five-isolated-context
acceptance script against `BROWSER_TEST_ORIGIN` (default the built server URL).
Use `--browser=chrome` or `--browser=firefox` when those engines are available.
It requires an independently installed Playwright package/browser environment;
`BROWSER_AUTOMATION_MODULE` can identify its ESM module (on Windows use a file URL).
The project adds no automation dependency or browser installation. The script
fails explicitly when unavailable rather than reporting skipped work as success.

This environment's Browser skill discovered no browsers, and the optional script
reported Playwright unavailable. No new Chrome/Firefox screenshots, actual keyboard
qualification, paint/layout/60-FPS data or cross-machine evidence exists. Real
loopback HTTP/WebSocket tests use two/three/four/five independent clients; full
rule transport and rematch completion use labelled rule fixtures. Review the
report before describing any integrated feature or asset as final.
