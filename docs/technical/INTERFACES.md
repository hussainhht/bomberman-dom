# Interfaces between the browser, server, and game rules

**Decision status:** Mixed; each topic marks its Approved, Proposed, or Open choices.
**Implementation status:** Common-contract helpers, local server/transport startup,
connection identity, Rel3c nickname entry/sending, server nickname admission, room
membership updates, public/private/code admission, and a basic waiting view with
countdown and host-only map/visibility controls
implemented; the C5 movement slice (browser movement requests, a fixed-step server
adapter over Qasim's movement rules, and room-wide position updates) is implemented and
[checked](MOVEMENT_CHECKS.md); full lobby, remaining gameplay, and the remaining browser
protocol pending. See [admission evidence](LOBBY_ADMISSION_CHECKS.md).
The scoped [host-control messages](MESSAGES.md#implemented-lobby-host-controls)
use the Approved outcome wrapper; unrelated event/schema decisions remain Open.
**Maintainer:** Bader. **Reviewers:** Qasim and Hussain; coding ownership is Approved.

This is the contract entry point and module-boundary document. Read the topic
needed for your task; detailed decisions have one source below. Proposed payload
examples never approve fields, extra event names, or gameplay behavior.
Use the [status guide](../planning/OPEN_DECISIONS.md#decision-status-guide) and
[document authority/task map](../README.md#document-authority).

Contents:

- [Contract documents](#contract-documents)
- [1. Responsibilities and first integration](#1-responsibilities-and-first-integration)
- [6. How the server calls game rules](#6-how-the-server-calls-game-rules)
- [Approved game-rule function contract](#game-rule-function-contract-recommendation)
- [7. Validation, failures, and lifecycle](#7-validation-failures-and-lifecycle)
- [Approved client request size](#client-request-size-recommendation)
- [WebSocket message-fragment limit recommendation](#websocket-message-fragment-limit-recommendation)
- [Approved incoming message rate](#approved-incoming-message-rate)
- [Approved server connection and room capacity](#server-connection-and-room-capacity-recommendation)
- [Approved slow-client outgoing buffer](#slow-client-outgoing-buffer-recommendation)
- [Message validation and failures](#message-validation-and-failures)
- [Approved shared message-validation strategy](#message-validation-strategy-recommendation)
- [Approved browser connection and screen interfaces](#browser-connection-and-screen-interfaces-recommendation)
- [9. Review decisions and acceptance checks](#9-review-decisions-and-acceptance-checks)

## Contract documents

| Document | Read for |
| --- | --- |
| [CONVENTIONS.md](CONVENTIONS.md) | Envelope/version, authority, entity/catalog IDs, coordinate units, request duplication, and chat identity |
| [TIMING.md](TIMING.md) | Clock domains, input expiry, simulation, catch-up, and heartbeat |
| [MATCH_SYNC.md](MATCH_SYNC.md) | Approved publication/order/recovery and movement display |
| [MESSAGES.md](MESSAGES.md) | Approved common responses, movement/bomb requests, and chat delivery/history; other Proposed/Open requests/entities |
| [REPLAY.md](REPLAY.md) | Rel3c state boundary, capture, and playback |
| [CONTRACT_CHECKS.md](CONTRACT_CHECKS.md) | Implemented common helpers, fixtures, real check commands, and event-schema handoff |

## 1. Responsibilities and first integration

Under the confirmed authoritative-server approach, with Approved coding ownership:

| Part / owner          | Receives                                                                  | Produces                                                               |
| ------------------------------ | ------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Browser display/input — Bader | Validated authoritative match data                                        | Movement and bomb intentions; Rel3c-driven DOM display; replay capture |
| Connections/screens — Hussain | Browser requests; game-rule results                                       | Room membership, chat, shared countdown, messages to browsers          |
| Game rules — Qasim            | Initial configuration, seeded randomness, identified inputs, logical time | Valid positions, map/entities, lives, pickups, and match outcome       |

The server identifies the sender from their connection. A client cannot choose
another player's ID, position, lives, pickup result, or victory. Game rules do
not receive sockets or DOM objects; server transport does not duplicate rules.

The first integration is joining, room chat, and synchronized movement with
placeholders. Bader can use sample snapshots, Qasim can use supplied inputs/time,
and Hussain can use temporary rule functions. Replace those examples with real
modules at the Day 4 gate. Real two-session testing is needed to finish that gate.

## 6. How the server calls game rules

These are conceptual operations, not implemented exports or Rel3c methods.
The selected backend is TypeScript ES modules on Node.js 24, with strict checking
and shared application types. Existing source is migrated with separate browser/server checking;
see [ARCHITECTURE.md's Approved adoption](ARCHITECTURE.md#approved-typescript-adoption). The
[Approved function contract below](#game-rule-function-contract-recommendation)
records the approved signatures. Browser network/screen interfaces are separately
Approved below; exact data schemas still require approval.

| Operation               | Supplied input                                                                                               | Returned information                                                                       |
| ----------------------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| Create match            | Match/player IDs, agreed character assignments, selected layout, approved rules/configuration, seed          | Initial authoritative state and deterministic random-generator state                       |
| Advance match           | Previous state/random-generator state, validated identified inputs in accepted order, next logical time/tick | Next state/random-generator state, accepted/rejected input results, optional final outcome |
| Obtain display snapshot | Authoritative state                                                                                          | Serializable map/state data using [MESSAGES.md](MESSAGES.md#5-initial-match-and-authoritative-updates)                                                |

Normalized gameplay input includes connection-derived `playerId`, intention
fields, and server-assigned accepted order/tick. The
[Approved input-ordering policy](TIMING.md#input-ordering-and-confirmation-recommendation)
adds movement-only `inputSeq`; bombs retain their request IDs. Game-rule signatures are Approved below; exact input/outcome fields and browser
network/screen signatures still need agreement. External
values such as detected disconnects are supplied as ordered inputs and follow the
approved forfeiture policy. Game functions read no ambient clock or randomness and perform
no network effects. The server advances each simulation interval exactly once,
then publishes the results. Lobby/chat timers remain in room/session handling.

Qasim implements the approved bomb blocking, chain reactions, in-place recovery /
protection, upgrades, and outcome rules and step order in GAME_RULES.md once module
boundaries/setup dependencies are ready. Movement rules are approved in section 4
of GAME_RULES.md; shared map rules are approved in section 7, while exact wall
layouts and remaining interface choices are pending. The
transport passes results through rather than inventing those rules.

<a id="game-rule-function-contract-recommendation"></a>

### Approved game-rule function contract

**Prepared:** 2026-10-11. **Approved by Bader:** 2026-10-11.
**Decision status:** Approved.
**Implementation status:** Not started; rule/adapter/browser checks pending.

**Approved decision:** Use three synchronous, deterministic match functions in
the planned `src/game/match.ts`, plus one shared movement function in
`src/game/movement.ts`. Each accepts supplied data and returns data. Keep sockets,
room timers, request registration, and publication scheduling in server modules;
Rel3c continues to own frontend state, lifecycle, DOM, and normal UI events.
These are approved project exports; they are not Rel3c APIs or implemented files.

| Approved signature | Meaning |
| --- | --- |
| `createMatch({ matchId, roster, mapId, layout, rules, seeds }) → state` | Build tick-0 state with match time 0, generated blocks, assigned corner starts, three lives, initial upgrades, deterministic random-generator state, and entity counters. Use the server's final roster in room admission order, including approved character assignments, and its chosen map/configuration |
| `stepMatch(state, { tick, interval, serverTimeMs, inputs }) → { state, inputResults, transitions }` | Advance exactly one approved 1,000/60-ms gameplay step. Accept only the next tick, resolve the entire approved processing order, return each admitted request's disposition, retain movement confirmation in state, and report ordered authoritative transitions, including the final outcome when reached |
| `getMatchSnapshot(state) → snapshot` | Produce the complete serializable display state at its completed tick/time: map, players and movement confirmation, bombs, flames, pickups, approved configuration, and outcome. Exclude private generator state and server queues/caches. Publication envelopes and sequence numbers belong to the server adapter |
| `movePlayer({ movement, direction, speed, elapsedMs, collision }) → { movement, path }` | Calculate one bounded movement segment using the approved collision body, cardinal movement, corner assistance, and bomb-exit allowances. Return updated position/exit allowances and the actual traversed path so server damage checks can detect crossing active flames |

`state` contains plain, serializable match data, including private simulation
data required to continue it. Functions must not mutate supplied state, inputs,
or configuration. Reuse unchanged read-only objects where safe instead of cloning
the whole map every tick. Calling with equal state and supplied data must produce
equal results; no module-global mutable match state, `Math.random()`, ambient
clock reads, Promises, sockets, or DOM access. This data-returning rule boundary
does not create another frontend application/state framework.

`seeds` supplies independent spawn, map-block, and pickup-drop streams. Keep
their evolving generator state inside the match; choose fresh match-scoped
seeds externally. The generator algorithm, seed encoding, exact record fields,
and fixtures remain Open. This preserves the Approved independent spawn
randomness without choosing a new random distribution or seed protocol.
Creation must validate the selected layout/configuration; it does not approve
the postponed wall grids or allow client-supplied gameplay settings.

**Time and admission boundary:** `tick` must equal the previous completed tick
plus one; derive logical match time from that integer and the fixed interval.
`interval` supplies the pending step's start/end on the monotonic server clock;
`serverTimeMs` supplies current server time for stale-input handling. Preserve
the [Approved catch-up rules](TIMING.md#approved-server-catch-up-and-overload):
new intentions cannot apply before receipt, already-expired held input cannot
return through old backlog, and expiry inside an interval limits movement.
The two server-clock values never replace logical bomb/flame/protection time.

Hussain's adapter validates message shape, membership/context, request identity,
deduplication, and movement sequence admission before queuing inputs. It supplies
connection-derived player IDs, receipt times, accepted order, request IDs, and
movement-only `inputSeq`; known departures are explicit supplied inputs.
Select eligible queued intentions without dropping their required settlement.
Qasim's step applies departures before participant intentions and decides
gameplay legality, such as bomb capacity or elimination. Ordinary gameplay
rejections are `inputResults`, not exceptions; malformed internal calls, skipped
ticks, and attempts to advance finished state are contract errors handled by
server orchestration. A rejected/duplicate network request never executes twice.
Exact normalized-input/result/error schemas remain Open.
The [Approved movement/bomb request contract](MESSAGES.md#movement-and-bomb-request-recommendation)
supplies wire fields, contexts, and feedback, approved by Bader on 2026-10-12; it does not approve
internal rule-input records or the remaining snapshot/entity schemas.

**Publication and replay:** After a successful step, replace the server's match
state once, settle request results once, and pass `transitions` to the publisher.
Preserve short-lived authoritative effects until the Approved publication stream
includes them; don't lose a bomb that both appears and detonates between routine
updates. `getMatchSnapshot` neither advances the match nor consumes randomness.
Snapshot/transition fields remain part of the Open message/entity schemas.
Bader records normalized server-confirmed data through public Rel3c APIs;
offline replay uses captured authority rather than independently rerunning rules.
The separate replay capture/budget proposal remains unapproved.

**Browser reuse:** Import only movement/collision primitives into prediction.
Both callers use the same geometry and bomb-exit rules. The server divides each
fixed step into bounded movement segments as needed for input/expiry boundaries;
the browser uses equivalent bounded segments and its Approved 150-ms projection
horizon, stopping when confirmation is too old. The helper has no damage, pickup,
bomb placement, or victory side effects. Client prediction uses confirmed
collision data; reconciliation still handles later server changes. Lobby walking
can reuse these primitives with separately agreed lobby geometry; its movement
timeline remains Open; network/screen interfaces are Approved below.

**Reason and impact:** One callable rule boundary lets Qasim develop rules with
fixtures, Hussain develop transport with replacement functions, and Bader build
display/prediction against sample data. Reusing movement avoids independent
collision implementations drifting apart. DOM-independent TypeScript core modules
compiled to JavaScript with
platform-specific adapters follow the mechanism described in
[MDN's cross-environment module guidance](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Modules#authoring_isomorphic_modules);
[Node 24's ES-module documentation](https://nodejs.org/download/release/v24.21.0/docs/api/esm.html)
supports the selected import/export mechanism. These sources support portability; performance qualification for these four
project functions remains pending.

**Owner:** Qasim for functions, movement primitives, and rule fixtures.
**Reviewers:** Hussain for admission/time/publication integration; Bader for
prediction and Rel3c display/replay compatibility. Coding ownership is Approved. **Dependencies:** Agreed input/entity/result schemas, selected random
generator/seed format, approved wall layouts, and scheduler/transport adapters.
Use explicit fixture layouts while their production grids await approval.

**Acceptance when implemented; not yet run:** Equal seeds and ordered timed
inputs yield equal maps, movement, drops, damage, and outcomes; frozen supplied
objects remain unchanged. Check tick 0, successive ticks, rejected skipped/repeated
ticks, expiry during catch-up, ordered request settlement, and final-step freeze.
Compare server/client movement for the same supplied geometry and segments,
including corner assistance, bomb exit/re-entry, and flame-crossing paths.
Verify snapshots omit private state, publication preserves transient effects,
and real two-client movement then four-player matches agree. Run portable rule
fixtures on Node 24 and movement fixtures in Chrome/Firefox before qualification;
profile state allocation and step work rather than assuming this boundary meets R14.

## 7. Validation, failures, and lifecycle

<a id="client-request-size-recommendation"></a>

### Approved client request size

**Prepared:** 2026-10-10. **Approved by Bader:** 2026-10-10.
**Decision status:** Approved.
**Implementation status:** Receiver cap and outbound join send guard implemented;
isolated transport/send boundaries checked. Other requests/admission/game checks pending.

**Approved decision:** Limit each complete client-to-server application message to
8 KiB (8,192 bytes), inclusive, before JSON parsing or request registration.
Clients send small intentions, selections, joins, chat, and timing/recovery
requests. Initial maps, room history, and complete match snapshots come from the
server and need separately agreed outbound limits. This is an upper bound, not
a required size: smaller requests continue through normal validation, and clients
never pad messages to reach the cap.

| Boundary | Approved behavior |
| --- | --- |
| Size meaning | Count UTF-8 bytes of the entire serialized JSON message, including envelope, context IDs, payload, escaping, and whitespace. Exclude WebSocket framing overhead. A JavaScript string's character/length count is not its UTF-8 byte count |
| Transport enforcement | Configure the server's public `ws` receiver option `maxPayload: 8192`. Apply the cap to the complete incoming data message across fragments; splitting a request into frames cannot bypass it. [Compression is Approved disabled for the initial release](ARCHITECTURE.md#approved-websocket-compression-policy). If a later approved policy enables compression, decoded message bytes must also respect the cap |
| Oversized input | Reject without JSON parsing, request registration, or gameplay/chat mutation and close that connection using status 1009 (message too big). Do not truncate the message or attempt a correlated JSON error from unparsed data. Feed transport errors/close into the existing single departure/cleanup path |
| Browser prevention | Before sending, measure the actual serialized request's UTF-8 bytes. If it exceeds the cap, show a local request-too-large failure and send nothing. Keep the connection and existing membership; do not auto-retry, split one request into separate application messages, or silently truncate player text |
| Valid-size input | Passing this cap grants no authority. Continue common envelope/version checks, per-event validation, membership/phase rules, and ordering. Approved nickname/chat content bounds remain separate and still apply |

An oversized request that reaches the server closes the connection. In an active
match, that follows the Approved disconnect/forfeit policy; it does not create
a grace period or automatic reconnect. Lobby/results cleanup and manual fresh
joining keep their existing policies. The browser-side guard prevents ordinary
oversize requests from reaching that path; a broken/custom client can still do so.

**Reason and impact:** Bound the data assembled for one request before parsing.
The approved 800-byte chat-content limit is smaller than this whole-message cap,
leaving space for encoding and identifiers; agreed event fixtures must confirm
actual sizes. Eight KiB is an Approved initial project bound, not a measured
capacity or total connection-memory guarantee. This does not bound incoming
message rates, fragment counts, pending work, request caches, server publications,
or slow-client queues. [Completed-result retention is separately Approved](CONVENTIONS.md#approved-completed-request-result-retention);
[pending-request capacity is Approved](CONVENTIONS.md#approved-pending-request-capacity).
Other resource choices remain Open.

**Reference evidence:** The public [ws API](https://github.com/websockets/ws/blob/master/doc/ws.md)
documents `maxPayload` in bytes. Its [receiver implementation](https://github.com/websockets/ws/blob/master/lib/receiver.js)
checks accumulated fragment lengths and decoded compressed size against that
option. [RFC 6455 section 7.4.1](https://www.rfc-editor.org/rfc/rfc6455.html#section-7.4.1)
defines close status 1009 for an oversized message. These sources support the
mechanism, not the project's 8 KiB choice. Recheck the selected exact `ws` pin
and verify real sockets during setup. The selected dependency and isolated
receiver checks are now recorded in
[ARCHITECTURE.md](ARCHITECTURE.md#compression-and-byte-limit-checks).

**Owners:** Hussain for receiver enforcement/error cleanup; Bader for
browser send-size prevention. **Reviewers:** Qasim and both owners; coding assignments are Approved. **Dependencies:** Approved encoding, request IDs,
disconnect/recovery policies, agreed event schemas, and server/browser setup.

**Acceptance when implemented; checks pending:** Valid serialized fixtures at
8,191 and 8,192 bytes reach normal validation; 8,193 bytes cannot dispatch or
register a request. Exercise multibyte text, JSON escaping, whitespace, binary
rejection, and a fragmented message whose total exceeds the cap. Test compression
if enabled. Verify browser prevention sends nothing, server oversize closure
cleans up once, other players continue, and active-match departure follows the
existing forfeit rules. Confirm approved maximum chat/nickname requests fit.
The [transport factory tests](../../tests/server/websocket.test.ts) now verify
these whole/fragmented receiver boundaries and isolation of a healthy connection.
Browser send-guard, event admission, and gameplay departure checks remain pending.

### WebSocket message-fragment limit recommendation

**Prepared:** 2026-10-12. **Decision status:** Proposed — review deferred by Bader on 2026-10-12.
**Implementation status:** Not started; configuration/socket/browser checks pending.

**Review decision:** Bader approved deferring the custom fragment limit so work
can focus on multiplayer message contracts and gameplay integration. Retain the
pinned `ws` default of 16,384 fragments for now. The 32-frame setting below remains
unapproved; revisit it if transport testing or deployment needs justify a change.
The Approved client-message byte cap and incoming token bucket still apply.

**Recommendation:** Allow at most **32 WebSocket data frames per incoming
application message**, inclusive, by configuring the pinned `ws` public
server option `maxFragments: 32`. Keep `maxPayload: 8192` and
`perMessageDeflate: false`. This is a subdecision of the existing Remaining
resource limits checklist row; it adds no separate counted decision.

| Boundary | Proposed behavior |
| --- | --- |
| Count | Count the initial data frame and every continuation frame, including the final frame and zero-length frames. A normal unfragmented message counts as one. Reset the count for the next complete message; do not accumulate it across the connection or rematch |
| Distinguish layers | Count WebSocket frames, not TCP packets, socket read chunks, JSON fields, or application messages. An ordinary frame arriving over many TCP packets still counts as one; network packet splitting alone cannot exhaust this limit |
| Enforcement | Use the public `WebSocketServer` option rather than a custom frame parser or dependency-internal imports. Its receiver enforces the count during message assembly, before it emits the complete application message or the application parses/registers a request |
| Boundary failure | A 32-frame message within 8 KiB can reach normal application validation. On the 33rd data frame, the pinned receiver rejects with close status 1008, even if total payload is small or empty. Feed receiver error/close into the existing idempotent departure/cleanup path once; do not parse partial JSON, register a partial request, or send correlated feedback from incomplete data |
| Size and rate | Every message must also fit the Approved inclusive 8 KiB cap. Preserve whichever receiver failure occurs first; oversize remains 1009. A completed message within both receiver limits spends one application token under the Approved rate policy, regardless of its frame count |
| Control frames | Ping/pong/close frames do not count toward the message's 32 data frames and retain protocol/heartbeat handling, including valid control frames between fragments. Control-frame rates and the receiver's separate `maxBufferedChunks` limit remain Open |
| Player consequences | Receiver closure removes lobby membership or forfeits an active player under the existing disconnect policy. Preserve already executed effects/bombs, retained local results/replay, and nickname/code drafts according to their existing rules. Add no automatic reconnect or new grace period |

**Reason/impact:** The completed-message token bucket cannot limit a long stream
of tiny fragments while its first message is still incomplete. The byte cap
limits assembled payload, but tiny or empty data frames still incur receiver
work. A finite frame count complements both bounds. Thirty-two is an initial
project recommendation for our small requests, not a proven browser/proxy
compatibility threshold or a total transport-work bound. This does not settle
incomplete-message timeouts, socket-buffer/connection-attempt budgets, or control
frame flooding; those remain separate unresolved parts of the parent decision.

**Source evidence:** The pinned
[ws 8.22.0 public API](https://github.com/websockets/ws/blob/8.22.0/doc/ws.md#new-websocketserveroptions-callback)
documents `maxFragments`; its default is 16,384, not this proposed game setting.
The pin is now 8.23.4, with the same `maxFragments` default.
The [pinned receiver implementation](https://github.com/websockets/ws/blob/8.22.0/lib/receiver.js)
counts empty data frames, excludes control frames, resets at message completion,
and reports excessive fragments with 1008. This inspection does not require
application imports from that internal module. Fragmentation/control-frame rules
and implementation resource limits are discussed in
[RFC 6455 section 5.4](https://www.rfc-editor.org/rfc/rfc6455.html#section-5.4)
and [section 10.4](https://www.rfc-editor.org/rfc/rfc6455.html#section-10.4).
The 32-frame limit remains a project proposal, not a WebSocket standard requirement.

**Owner:** Hussain for transport configuration/error cleanup.
**Reviewers:** Bader for browser/manual-recovery behavior and Qasim for unchanged
gameplay/departure effects. **Dependencies:** Bader's approval, the pinned public
`ws` API, Approved size/rate/heartbeat/departure policies, and actual application
admission integration. The current factory does not set `maxFragments: 32`.
**Acceptance after approval; checks pending:** With real sockets, verify 31/32
valid data frames pass the receiver and the 33rd fails before message delivery,
including tiny and empty frames and an unfinished stream. Verify control frames
between fragments do not spend the count, subsequent messages reset it, and TCP
chunking within a frame does not consume extra fragments. Cross-check 8,192/8,193
payload-byte boundaries, one completed-message token, no request registration on
receiver failure, one cleanup, and an unaffected second client. Check native
Chrome/Firefox traffic and the intended proxy path with maximum valid requests;
retune through review if legitimate traffic exceeds the proposal.

<a id="server-connection-and-room-capacity-recommendation"></a>

### Approved server connection and room capacity

**Prepared:** 2026-10-11. **Approved by Bader:** 2026-10-12. **Decision status:** Approved.
**Implementation status:** Not started; no limits, admission dispatcher, or
capacity integration checks are added by this document.

**Approved decision:** Start the single authoritative Node process with at most
**32 WebSocket sessions**, **8 active rooms**, and **16 retained rooms in total**.
Active means waiting, countdown, or playing; the total also includes results rooms.
Keep these initial values in one server configuration when implemented.
These are development safety limits,
not a claim that eight simultaneous matches meet the performance requirement.
Four remains the separately Approved maximum players per room.

| Boundary | Approved behavior |
| --- | --- |
| Connection count | Count all accepted WebSocket sessions, including unjoined, lobby, playing, results, and replay-screen sessions retaining a live connection. Count synchronously reserved upgrade slots too; a closing session retains its slot until the single close/cleanup path releases it |
| Connection ceiling | Atomically reserve a slot before completing an upgrade. At 32 occupied/reserved slots, reject an additional upgrade with HTTP 503 before WebSocket acceptance or application identity allocation; create no session/player/room. Release reservations on aborted/failed upgrades and sessions on closure, exactly once |
| Browser connection failure | The browser WebSocket API does not supply the HTTP response body/status to application code. Use the Approved generic connection-failure/manual-retry flow with nickname/code drafts retained; do not claim the UI can distinguish capacity from other handshake failures. No automatic reconnect or admission queue |
| Room counts | Count every retained public/private waiting, countdown, playing, and results room toward the total of 16. Count waiting/countdown/playing rooms, including shared rematch destinations, toward the active ceiling of eight too. A reservation inside a room takes a player seat under existing policy; it does not count as another room |
| Room ceilings | Apply due lobby/cleanup transitions first, then validate capacity and commit selection/admission atomically. Check the final committed counts, including creation and any room becoming empty through the successful transfer. An eligible existing room can still accept a player at either ceiling. An operation requiring a ninth active room or seventeenth retained room fails without creating a room, code mapping, member, reservation, or timer; never evict another room to make space or remove old membership before validation succeeds |
| Match completion | Changing a playing room to results releases its active slot and keeps its existing retained slot. Finishing a match never needs another room slot and cannot be refused by either ceiling. Preserve the Approved 60-second/empty results cleanup policy |
| Entry behavior | Quick play still selects the oldest eligible public room. If none is eligible and creation is blocked, keep the player unjoined and show a retryable capacity failure. Create lobby likewise fails cleanly; Join by code keeps its explicit destination and reports that target's existing eligibility/capacity errors |
| Rematch and transfer | Creating a shared rematch destination consumes an active slot and a retained slot while its results room still exists. For example, eight results rooms can coexist with eight new rematch lobbies within the 16-room total. This is headroom, not guaranteed rematch capacity: other active rooms or retained results can fill either ceiling. If creation would exceed either limit, fail while preserving the old membership/results/replay under the Approved transfer-failure policy. Returning to an already-created eligible destination consumes no extra room slot; no special over-cap allocation |
| Release and retry | Delete empty lobbies and expired/empty results rooms using existing policies, release their room slots and code/rematch references, and keep any healthy continuing connections counted until closed. Existing members are not disconnected when another join fails. A retry is a fresh explicit operation with a new request ID; duplicated old requests retain their original outcomes |

**Response boundary:** For an already connected operation that cannot allocate
a room during admission, use `SERVER_CAPACITY_REACHED` through the Approved rejected
`request:result` wrapper. That feature code is already part of the separate
[Approved admission schema](MESSAGES.md#lobby-admission-request-recommendation),
rather than the common response contract alone. Rematch success/error schemas
and allowed phases still need their own approval; remaining room snapshots and
integration checks remain dependencies before complete admission dispatch.
A rejected WebSocket handshake cannot receive an application response.

Protocol reference: the [WebSockets Standard](https://websockets.spec.whatwg.org/#feedback-from-the-protocol)
restricts opening-handshake failure details visible to browser scripts; the
capacity refusal cannot rely on exposing its HTTP status through WebSocket.

**Scope and limits:** These bounds cover admitted WebSocket sessions and retained
room objects in one process. They do not bound incomplete HTTP connections,
connection attempts per second, send buffers, individual snapshot sizes, cached
bytes, CPU cost, or total heap. The [incoming-message rate](#incoming-message-rate-recommendation)
is separately Approved. Additional per-event rates, timeouts, per-address abuse
controls and HTTP/proxy budgets remain Open. A separately Approved outgoing-buffer policy
below covers server slow-client handling. Raising any ceiling
requires reviewing those remaining limits and profiling the representative load;
no browser-only/server-only timing substitutes for integrated qualification.

**Reason/impact:** Approved by Bader on 2026-10-12 after reviewing the revised
policy. Avoid unbounded room/session allocation during early joining
work while leaving space for several groups and the Approved fifth-player/new-room
case. Revised on 2026-10-11 after Bader asked whether the approach was best: a
single eight-room ceiling would let finished rooms block rematches even when no
matches were running. Separate active/total ceilings leave bounded results
headroom without changing their Approved retention or claiming measured capacity.
The extra retained slots increase the possible results-state memory footprint;
repeated quick matches or other groups can still fill the limits. Valid admissions
can then fail until existing cleanup frees space. No eviction or early expiry is added.
**Owner:** Hussain; **Reviewers:** Bader for entry/rematch feedback and Qasim for
simulation load and atomic state transitions. **Dependencies:** Approved
[room assignment](../product/GAME_RULES.md#6-approved-room-assignment-and-full-room-behavior),
[manual recovery](../product/LOBBIES.md#approved-connection-recovery),
[transfer failure/reset](../product/POST_MATCH.md#approved-room-transition-and-reset),
[finished-room cleanup](../product/POST_MATCH.md#approved-finished-room-lifetime-and-replay-integration),
request duplication/outcomes, and the remaining event/resource contracts.

**Acceptance when implemented; checks pending:** Use supplied clocks and isolated
stores to verify the 32nd/33rd connection, eighth/ninth active room, and
sixteenth/seventeenth retained room boundaries,
concurrent admissions/upgrades, aborted upgrades, repeated closure/deletion,
eligible-room joining at the room ceiling, and released-slot reuse. Check failed
creation leaves no empty room/code/member/timer, cached duplicates remain rejected
after capacity frees, rematch failure retains old membership, and existing shared
rematches still admit their entitled members. Check that eight results rooms
permit eight rematch destinations when no other active rooms exist; repeated
matches remain within both ceilings, and a match can finish at the total ceiling.
Verify an atomic transfer that empties its old room uses the net retained count
without temporarily publishing an over-cap state or losing membership on failure.
Verify results expiry frees a room
without freeing its still-live connections or deleting local results/replay.
In real Chrome/Firefox clients, check full-server connection failure retains drafts,
explicit retry works after release, and another group's connections remain usable.
Profile the intended supported workload before raising or claiming these limits.

<a id="incoming-message-rate-recommendation"></a>

### Approved incoming message rate

**Prepared:** 2026-10-11. **Approved by Bader:** 2026-10-11. **Decision status:** Approved.
**Implementation status:** Not started; limits and disconnect behavior are unverified.

**Approved decision:** Give each WebSocket connection one incoming application-message
allowance, replenished at **60 messages per 1,000 ms**, with a maximum stored
allowance of **120 messages**. This is a token bucket: every complete incoming
application message spends one allowance; unused allowances accumulate only up
to 120. It permits short delivery bursts while bounding sustained processing.
It is not a hard maximum of 60 messages in every one-second window.

| Boundary | Approved behavior |
| --- | --- |
| Scope | One bucket per connection from connection acceptance, including unjoined, lobby, countdown, playing, eliminated, and results states. All application events share it, including timing/recovery requests, duplicates, malformed JSON, and rejected requests. No event-name or request-ID exemption |
| Refill | Start with 120; use supplied server monotonic receipt time. Before each message, compute `min(120, previousAllowance + max(0, nowMs - previousCheckMs) * 60 / 1000)`. Update the checked time without moving it backward; admit only if at least one allowance remains, then subtract one. No refill timer or client timestamp is needed |
| Order | The Approved fragment-aware 8 KiB receiver cap remains first. For complete messages delivered by the transport, check this allowance before application text conversion/JSON parsing, common-envelope checks, request registration, and dispatch. Count text and binary application messages; binary requests still fail their existing validation policy |
| Framing and heartbeat | Count each complete message once, regardless of its fragments. WebSocket ping/pong/close control frames do not spend application allowances; retain their existing handling. This does not settle fragment/control-frame abuse limits |
| Exhaustion | When fewer than one allowance remains, reject the offending message without parsing, registering its request ID, applying input, or queuing it. Immediately stop admitting further application messages on that connection and initiate closure with status 1008 and a short constant reason such as `Message rate exceeded`. Use the existing idempotent departure/cleanup path once; do not emit a correlated JSON response from unparsed data |
| Player consequences | Closure follows existing disconnect rules: remove lobby membership or forfeit an active player, with no grace period or automatic reconnect. Preserve already executed outcomes/bombs according to the Approved rules. Browser feedback explains excessive requests and follows manual rejoining with retained drafts; results/replay follow their existing local fallback |
| Lifetime | A healthy screen change, room transfer, or rematch keeps the allowance. Only a fresh connection starts a new bucket; close releases its bucket. This per-connection decision does not solve repeated fresh connections or overall server capacity |
| Other checks | Passing this limit still requires byte/envelope/event/context/order validation. Keep the separate Approved chat allowance: ordinary chat-rate rejection preserves the draft and connection. Keep the separate 32-pending-request cap and completed-result retention; none substitutes for this incoming-rate check |

**Normal client behavior:** Preserve immediate direction changes and the Approved
100 ms held-direction refresh; send no movement request for every animation
frame or operating-system key repeat. A delayed refresh callback sends current
intent once, rather than replaying every missed refresh. Do not queue or
automatically retry rejected bombs, chat, or admissions. Existing focus/reset and
manual-recovery rules still apply. The normal browser must fit this allowance;
server enforcement remains necessary when a client bypasses browser behavior.

**Example:** With a full bucket, 120 messages received at the same server timestamp
fit the rate check; the 121st triggers closure. After spending all 120, waiting
1,000 ms restores 60, and waiting 2,000 ms restores 120. Passing the rate check
does not make any of those messages valid gameplay. Rendering and server
simulation retain their separate schedules; this is not an FPS limit.

**Reason/impact:** Small-message floods can repeatedly invoke parsing/validation
even when each message fits 8 KiB and no request stays pending. One early shared
bucket also covers invalid messages and duplicate-response work. The 60/120
values are Approved initial project settings compared with ten held-input
refreshes per second plus direction changes and other requests; they are not
measured safe capacity or a complete denial-of-service defense. Network batching
and server stalls require testing, since a larger delivery burst can exhaust it.
Server-message sizes, aggregate byte budgets, slow-client queues, fragment limits,
and pending-operation timeouts remain separate decisions. Connection/room
capacity limits are separately Approved above; outgoing-buffer limits are Approved below.

The rate-plus-burst mechanism follows the model discussed in
[RFC 3290 appendix A.2](https://www.rfc-editor.org/rfc/rfc3290.html#appendix-A.2),
applied here to message counts rather than router byte counts. WebSocket status
1008 denotes a policy violation in
[RFC 6455 section 7.4.1](https://www.rfc-editor.org/rfc/rfc6455.html#section-7.4.1).
The values, counting boundary, and exhaustion behavior above are project decisions,
not requirements imposed by those standards.

**Owner:** Hussain for server admission and session feedback; Bader for gameplay
input/Rel3c lifecycle behavior. **Reviewers:** Qasim and the other affected owner.
**Dependencies:** Server monotonic timing, Approved size/input/
request/lifecycle policies, and the actual transport/session/input integration.
**Acceptance when implemented; checks pending:** Supplied-clock tests cover exact
120/121 boundaries, fractional refill, idle saturation, backward-clock safety,
malformed/binary/duplicate counting, rematch retention, and independent clients.
Verify rejection happens before parsing/registration, continued arrivals after
closure cause no dispatch, and cleanup runs once. Test four clients with held
movement, rapid turns, bombs/chat/timing requests, delayed callbacks, and batched
delivery in Chrome/Firefox; record legitimate peak rates and any false closures.
An over-limit client must not disrupt other rooms' input/simulation. Retune and
obtain approval for revised settings if representative valid traffic cannot fit it.

<a id="slow-client-outgoing-buffer-recommendation"></a>

### Approved slow-client outgoing buffer

**Prepared:** 2026-10-12. **Approved by Bader:** 2026-10-12. **Decision status:** Approved.
**Implementation status:** Not started; send guards, lifecycle, and transport checks pending.

**Approved decision:** Give each server-side WebSocket connection an inclusive
**256 KiB (262,144-byte) outgoing application-buffer budget**. Check it before
every application send. When an otherwise fitting message would exceed that
budget because earlier data remains buffered, stop delivery and disconnect only
that connection. Do not wait for it while updating other players. This is a
subdecision of Remaining resource limits, not another counted checklist item.

**Review conclusion:** Bader approved a simple shared send guard after reviewing
its necessity and tradeoff. Keep the byte ceiling and close deadline configurable
as Approved initial tuning, with representative traffic checks before qualification.
The 1,000-ms deadline starts only after the disconnect decision; it is cleanup time,
not a threshold for ordinary network lag. Implement alongside the real C5–C7 send
path; this policy does not require a separate catch-up queue or block the shell.

| Boundary | Approved behavior |
| --- | --- |
| Accounting | Serialize the complete validated JSON envelope once, count its UTF-8 bytes, and reserve ten more bytes for the maximum unmasked server-frame header. For an open connection, admit the send only when `socket.bufferedAmount + messageBytes + 10 <= 262144`. Use the public ws property; compression remains disabled and application messages use one final text frame |
| Scope | Use one guard for room/match snapshots, effects, chat/history, results, errors, timing replies, recovery baselines, and duplicate request responses, in every connection phase. A healthy screen change or rematch keeps the same connection/budget; bytes draining naturally restores space |
| Queue ownership | Add no application retry queue, drain-wait Promise, or per-player snapshot backlog. Send admitted publications in their original order through ws. Do not silently drop/coalesce required transitions and keep calling the stream or replay complete. Server rule/replay state does not contain sockets or byte counters |
| Congestion failure | If a message fits by itself but the combined amount exceeds the budget, mark the connection unavailable for further application sends/input and invoke its existing departure path once. Attempt close status 1013 with a constant reason such as `Outgoing buffer limit`. Start one close deadline of 1,000 ms; terminate if still open/closing when due, clearing the deadline on actual close. This bounded close attempt adds no gameplay grace period |
| Oversized server output | If `messageBytes + 10` alone exceeds the budget, treat it as a server output/configuration failure, not evidence that the player has a slow network. Do not send/split/truncate it ad hoc. Retire affected delivery with the same cleanup/deadline but status 1011; record event type/byte count for diagnosis. A separate server-message maximum and schemas still need approval, with valid initial/history/recovery/final messages demonstrated to fit |
| Isolation and outcomes | Continue sends to other recipients without awaiting this connection, preserving the shared publication sequence. Use the Approved room-removal/active-forfeit processing, retained bomb effects, and one cleanup path. Keep its connection slot occupied until actual close/termination cleanup. A committed operation remains committed even if its response is not delivered; never manufacture a rejection or automatically resend it |
| Browser feedback | If the close reason arrives, explain that updates could not be delivered fast enough and offer the existing manual joining flow. Otherwise use generic connection-loss feedback; a congested connection cannot promise delivery of a reason. Retain nickname/code drafts and completed local results/replay. Never invent a final outcome or mark missing replay history complete |
| Control frames | Heartbeat and protocol ping/pong/close handling retain their existing policies. The application guard does not introduce a control-frame queue or assert that control traffic fits its application ceiling; control-frame flood limits remain separate work |

**Reason/impact:** A connection-count cap and incoming-message rate do not bound
data waiting to be sent to a slow recipient. A guard at the shared send boundary
stops that application's backlog from growing through continued publications.
The Approved initial 256 KiB value leaves room for delivery bursts; it is not
measured safe capacity or a delay guarantee. With 32 admitted sessions the
application budget totals at most 8 MiB of accounted pending data, excluding
temporary serialization, control traffic, OS/network buffers, and other state.
A legitimate slow connection can be disconnected and an active player forfeits;
representative valid four-player traffic and initial chat history must fit before
qualification. This does not bound receiver-side browser backlog or prove that
the recipient has rendered an update.

**Source evidence:** The pinned [ws public API](https://github.com/websockets/ws/blob/8.22.0/doc/ws.md#websocketbufferedamount)
defines `bufferedAmount` as queued network data including framing bytes; it is
not an application acknowledgement. The [WebSocket framing format](https://www.rfc-editor.org/rfc/rfc6455.html#section-5.2)
provides the server-header accounting basis. The [IANA close-code registry](https://www.iana.org/assignments/websocket/websocket.xhtml#close-code-number)
assigns 1013 to Try Again Later and 1011 to Internal Error. The budget, deadline,
and disconnect choices here are Approved project settings, not transport defaults.

**Owner:** Hussain for the common server send boundary and lifecycle.
**Reviewers:** Qasim for departure/publication ordering and Bader for browser
feedback/replay. **Dependencies:** Approved publication/transition preservation,
request outcomes, heartbeat/departure/manual recovery, connection capacity,
and forthcoming room/match/entity/message schemas. Integrate with C5–C7 in
[PROJECT_PLAN.md](../planning/PROJECT_PLAN.md#6-hussains-tasks-joining-waiting-chat-connections-and-map-artwork).

**Acceptance when implemented; checks pending:** Test exact-budget and one-byte
overflow boundaries, multibyte/escaped JSON, framing allowance, drained-space
reuse, every send path, and single-message oversize classification. Verify no
guard/send interleaving creates an extra application queue; duplicate replies
also spend transport space. With supplied close deadlines, test close-before-
deadline, forced termination, delayed callbacks, and error/close/departure races
for one cleanup and eventual connection-slot release. A stopped-reading client
must not delay healthy clients, corrupt publication order, reexecute a committed
request, or lose already placed bombs. Exercise actual maximum initial chat,
recovery, and busy four-player snapshots in Chrome/Firefox and the pinned ws/Node
runtime; measure pending bytes, false closures, resource growth, and cleanup.
Verify manual feedback and incomplete replay after interrupted delivery. Approval
does not establish those checks or permit dispatch before schemas are agreed.

### Message validation and failures

Validate JSON shape/version, required fields, finite numeric values, enums,
message size, membership, current match/phase, and input order on both boundaries.
Copy only validated supported fields into normalized data; never trust
client-supplied authority. Preserve the Approved extra-field compatibility policy
in [CONVENTIONS.md](CONVENTIONS.md#approved-message-encoding-and-protocol-version).
The [Approved shared-validator strategy below](#message-validation-strategy-recommendation)
records the Approved implementation approach and per-event forbidden-field checks.
The [client request cap](#client-request-size-recommendation) is Approved.
The [incoming message-rate limit above](#approved-incoming-message-rate)
is Approved; server-message bounds and other disconnection thresholds for
invalid/abusive requests remain Open. Lost-connection detection follows the
Approved heartbeat policy in TIMING.md.

The [Approved request outcome response contract](MESSAGES.md#request-outcome-response-recommendation)
defines `request:result` for a final accepted/rejected operation and `system:error`
for protocol failures. Preserve original pending/cached outcomes when reporting
conflicting ID reuse or an unavailable old result. Bader approved the common
response fields/codes and event names on 2026-10-11; feature-specific data/codes remain
separate event decisions. These private responses consume no shared match sequence
and do not mutate recorded match state. The user-authorized lobby/membership slice
still answers with its own `player:joined` and `system:error` stand-ins
([implemented shapes](MESSAGES.md#implemented-room-membership-messages)); that is not
the Approved `request:result` path and awaits the Proposed admission schema.
Do not silently retry a bomb request as a new input. Follow
[Approved manual recovery](../product/LOBBIES.md#approved-connection-recovery):
preserve nickname/code drafts, require explicit fresh admission, and defer
automatic reconnect/resume. Exact error/detection schemas remain Open. For results-screen connection loss,
the approved POST_MATCH.md fallback preserves local results/replay and offers
nickname entry to join using a fresh connection. Active-match
reconnect/grace periods are excluded by the approved gameplay policy.

The [Approved match ordering/recovery policy](MATCH_SYNC.md#approved-match-update-ordering-and-snapshot-recovery)
uses valid full snapshots to recover on the same healthy connection.
Ignore stale context; mark missed history incomplete for replay. Missing initial
data requests a complete baseline. Actual loss or bounded recovery failure uses
Approved manual rejoining. A [Proposed recovery budget](MATCH_SYNC.md#snapshot-recovery-budget-recommendation)
recommends a 2,000-ms initial wait, one retry, and a 4,000-ms total episode. Approval,
implementation, and verification remain pending; recovery schemas, extra events,
and other resource limits remain Open.

Chat focus and lost focus clear held gameplay keys. Send `direction: "none"`
when connected; the Approved server stale-input timeout covers failed delivery
under the [movement-delivery policy](TIMING.md#approved-movement-delivery).
Scope input handlers, timers, subscriptions, animations, and connections to their
actual owners: changing screens alone should not close a session-owned socket.
Dispose them when their owning scope ends, and clear room/match timers and input
queues when those scopes end. A new match has a distinct match ID and fresh
gameplay state; healthy continuing connections retain their player UUIDs.

<a id="message-validation-strategy-recommendation"></a>

### Approved shared message-validation strategy

**Prepared:** 2026-10-11. **Approved by Bader:** 2026-10-11.
**Decision status:** Approved.
**Implementation status:** Not started; only the standalone common preflight exists.

**Approved decision:** Start with small synchronous TypeScript validators and one
shared event registry under `src/shared/protocol/`. Reuse them for server requests,
browser send checks, server publications, and browser received updates. Use the
Approved common-format helpers rather than duplicating primitive checks. Add no
validation dependency or general schema engine for the initial implementation;
keep the registry and helpers small enough to review against each approved event.
Exact event names and payload/entity schemas still need separate approval.
The TypeScript language change was Approved on 2026-10-11 in
[ARCHITECTURE.md](ARCHITECTURE.md#approved-typescript-adoption); existing source is migrated.
Shared types describe validated data; decoded external values still require these
runtime checks and server authorization before use.

| Boundary | Approved implementation approach |
| --- | --- |
| Event registry | One definition per approved event: direction, required/optional supported fields, value checks, forbidden authority fields, normalized output, and references to allowed phases/context. Reject unknown events and events received in the wrong direction |
| Supported fields | Require correct types and required fields; distinguish absent, null, false, and zero. Check finite numbers, safe-integer counters, enums, IDs, map bounds, and approved text limits where the event requires them. Do not coerce strings into numbers or silently supply missing required values |
| Extra fields | Preserve Approved compatibility: harmless unknown additive fields may be ignored. Copy only explicitly supported fields into new normalized records, including nested entities; never spread raw message objects into gameplay or Rel3c state |
| Forbidden authority | Explicitly forbid client claims about sender identity, positions, lives, damage, pickup outcomes, or victory at the relevant request field locations. Reject those requests rather than allowing a caller to accidentally consume such claims. Legitimate room/match target references are separately validated context, not claims of sender authority |
| Dynamic records | Where an agreed entity dictionary allows varying keys, validate each key's ID format and each value's declared shape. Use own-property checks and explicit construction; unknown keys never become executable dispatch entries or arbitrary application-state writes |
| Pure result | Return normalized data or a small local failure result. No mutation, exceptions for ordinary invalid input, socket sends, clock reads, Promises, or Rel3c commits inside validators. Failure-result names are internal helper choices, not new wire events |
| Authorization | After shape validation, the server independently checks actual connection identity, membership, room/match, phase, host authority, sequence admission, and gameplay legality. Browser validation improves feedback; server checks always run even if a custom client bypasses the browser |
| State application | Validate a complete server update before applying it atomically through Rel3c. Never apply some players and then fail on a later invalid bomb. Snapshot sequence/revision and capture advancement occur only after validation and acceptance under their Approved ordering policies |

**Request processing order:** Enforce the Approved 8 KiB receiver cap, then the
[Approved incoming application-message allowance](#approved-incoming-message-rate)
before application text conversion/JSON parsing and common envelope/version/
request-ID checks. Follow Approved atomic
request registration, duplicate handling, and the 32-pending-request limit before
event validation/dispatch. A supported, well-formed envelope/ID whose event or
payload is rejected still consumes its ID and settles once; it cannot become
valid later by resending that ID with changed content. Malformed envelopes/IDs
never become admitted gameplay work. Shared event validation does not replace
request registration, movement ordering, or the server's later rule result.

For browser sends, validate before transmission and show a local failure if
invalid; send nothing and do not retry automatically. Validate server-created
publications before sending so development catches producer mistakes too.
On receive, use normalized output rather than retaining raw parsed references.
Snapshot recovery and replay capture use the same validated data boundary.

**Failure behavior:** Invalid client requests cause no room/gameplay/chat mutation
and use readable correlated feedback where the agreed response contract permits.
Ordinary invalid input adds no automatic disconnect/forfeit policy; oversize
requests retain their separately Approved 1009 closure rule, and exhausting the
Approved incoming allowance closes with 1008. Invalid server match
data must not advance confirmed state, publication sequence, or capture; follow
the Approved incomplete-capture/snapshot-recovery policy rather than accepting
partial data. Unsupported protocol versions retain the Approved refresh notice.
Recovery retry/deadline choices, error-event schemas, additional rate limits, and abuse/queue
budgets remain separate decisions; this approval does not settle them.

**Movement validation cases; request fields are Approved in [MESSAGES.md](MESSAGES.md#movement-and-bomb-request-recommendation):** A request with
`inputSeq: 1` and `direction: "right"` can pass the supported shape check, then
still fail membership or gameplay checks. `inputSeq: "1"`, `direction: "diagonal"`,
or a missing direction fails; a `lives: 99` or sender `playerId` claim is forbidden.
A harmless additive field such as `clientLabel` is discarded and never enters
the normalized intention. Validate prohibited field locations per event, not
words appearing inside legitimate chat text.

**Reason and impact:** Shared validators reduce client/server format drift and
keep the small initial protocol inspectable without another runtime dependency.
Manual validators require explicit fixtures and review; reconsider a schema
library if duplication or protocol growth makes these checks hard to maintain.
The [JSON Schema object reference](https://json-schema.org/understanding-json-schema/reference/object)
distinguishes required fields from additional-property handling; using a library
would still require selecting those policies. JavaScript's
[`Number.isFinite`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Number/isFinite)
checks actual finite numbers without converting strings/null. These references
support checking mechanisms, not a measured performance advantage for this plan.

**Owner:** Hussain for event registry and request/publication adapters;
Qasim for entity/rule constraints; Bader for browser validation and atomic Rel3c
application. **Reviewers:** All three; coding ownership is Approved.
**Dependencies:** Per-event/entity schemas, approved primitive conventions,
request lifecycle, phase/context policies, and server-message resource bounds.

**Acceptance when implemented; not yet run:** Shared positive/negative fixtures
cover required/optional/null fields, noncoercing numeric checks, unknown/wrong-way
events, harmless extras, forbidden authority, nested invalid entities, text/ID
bounds, and unchanged supplied objects. Show that a valid shape cannot authorize
another player or out-of-phase action; invalid requests settle without repeating
effects. A malformed later entity cannot partially update state or advance its
sequence/capture. Run the same supported-data fixtures on Node 24 and in
Chrome/Firefox, then verify real join/movement/chat failures with two clients
and synchronized four-player snapshots. Measure full-snapshot validation work
as part of the existing browser/server performance checks.

<a id="browser-connection-and-screen-interfaces-recommendation"></a>

### Approved browser connection and screen interfaces

**Prepared:** 2026-10-11, as the next decision after Bader approved the setup pins
and local configuration. **Approved by Bader:** 2026-10-11.
**Decision status:** Approved.
**Implementation status:** The session's one browser socket lives in
`src/client/network/connection.ts` as a module-level owner with connect, send, receive,
subscribe and handler-detaching disposal (including the C5 match context); it is not yet
the injectable `createConnection` factory below, and no `createScreen` builders exist.

**Approved decision:** One connection adapter belongs to a live browser session.
One application controller consumes its validated updates and dispatches the
appropriate synchronous Rel3c actions. Screens build Rel3c descriptors and invoke
supplied command callbacks. Changing screens does not recreate or close a healthy
connection. These are approved project exports, not additional Rel3c APIs.

| Approved interface | Contract |
| --- | --- |
| `createConnection({ url, validateIncoming, validateOutgoing, WebSocketImpl }) → connection` | Create an idle adapter without opening a socket. The URL uses same-origin `/ws`, with `ws:` or `wss:` matching the page scheme. Validation callbacks use the Approved shared strategy; the injectable native WebSocket constructor permits isolated tests |
| `connection.connect() → void` | Explicitly open this session's socket. Repeated calls while connecting/open do nothing. A closed/disposed adapter cannot reopen; an explicit manual join creates a fresh adapter. Add no automatic reconnect, resend, or outgoing queue |
| `connection.subscribe(listener) → unsubscribe` | Deliver future local status, validated-message, and validation-failure notifications. No synchronous initial notification during registration; subscriptions cannot dispatch while a view is being built. `unsubscribe()` is idempotent; disposal stops delivery |
| `connection.getStatus() → status` | Read `idle`, `connecting`, `open`, `closed`, or `disposed`. These are local lifecycle values, never new wire events or authority over room membership |
| `connection.send(message) → localResult` | Validate and normalize an approved outgoing envelope, enforce the inclusive 8 KiB UTF-8 limit on its full serialization, and send once only when open. Return `{ ok: true }` for submission or `{ ok: false, kind }` for local rejection; submission is not server acceptance. Preserve caller-supplied request identity rather than allocating a replacement for a retry |
| `connection.dispose() → void` | Idempotently detach native socket handlers, clear subscribers, retire delivery, and close the owned socket. Ignore already queued callbacks from the disposed adapter |
| `createScreen({ context, commands }) → descriptor` | Each screen module exports this builder using its framework-provided view/route context. Return a public Rel3c DOM descriptor; render data through state/bindings and use command callbacks for network effects. No socket creation, sending, direct DOM mutation, or action dispatch during construction |

Subscriber notifications use local plain-data records: `{ kind: "status", status }`,
`{ kind: "message", message }`, or `{ kind: "invalid_message", direction }`.
Never pass native events, sockets, DOM nodes, response objects, or Promises into
Rel3c actions/state. Transport failure ends in `closed`; the controller maps that
to the already Approved player feedback/manual-recovery flow. Validation failure
does not itself invent a disconnect/forfeit policy. Wire error fields and game
message schemas remain separate approvals.

Validation callbacks are pure synchronous functions returning
`{ ok: true, message }` with a normalized record or `{ ok: false, kind }`.
They must not throw for ordinary invalid input, retain native objects, or return
Promises. The adapter adds no application send queue; a bound for native
`bufferedAmount` and slow connections remains separate resource-policy work.

The session controller subscribes after application mounting, outside views and
actions. It checks current room/match/order and applies complete accepted updates
atomically through registered Rel3c actions. Keep request correlation, socket
generation, clock/display history, and subscription handles outside recorded
match state. Route chat/local connection feedback through the local UI boundary;
only accepted authoritative match data enters replay. Shape validation alone
does not establish progression, membership, or successful admission.

`commands` contains explicit feature callbacks such as join, chat, movement, bomb,
and Leave, supplied by the application controller. Their exact argument records
follow separately approved event schemas; this proposal does not choose fields
from MESSAGES.md. Command callbacks run network effects outside action bodies and
use already normalized serializable inputs. Screen-owned observers, input, and
animations use the framework scope's `onDispose`; only the session owner calls
`connection.dispose()` when retiring that session. Clear held input on chat focus,
lost focus, connection loss, and room/match replacement under the Approved rules.
Preserve completed local results/replay and editable drafts during manual recovery.

**Reason/impact:** Bader's screens and Hussain's transport can use one reviewable
boundary and test doubles. A waiting → match → results transition retains the same
healthy session and identity. Disposal blocks stale delivery into a replacement
session. The pinned public Rel3c application/DOM/event guides were inspected for
action, descriptor, and scope-lifecycle support; no framework changes are needed.

**Owners:** Hussain for the connection/session adapter and admission/chat
commands; Bader for Rel3c application/screen integration and input/replay routing.
**Reviewers:** All three, with Qasim checking intention and authoritative-state
boundaries. Coding assignments are Approved.
**Dependencies:** Approved setup, request IDs, shared validators, manual recovery,
Rel3c public lifecycle, and per-event schemas/resource policies before live dispatch.

**Acceptance when implemented; checks pending:** Test explicit single connection,
double connect/dispose/unsubscribe, no sends while closed, 8 KiB UTF-8 boundaries,
invalid/wrong-direction messages, no automatic retries/queues, and stale callbacks
after replacement. With Rel3c, switch screens without reconnecting; verify one
application subscriber, input/focus cleanup, atomic updates, preserved drafts and
offline results/replay, and no recorded network objects/effects. Then verify two
real clients in Chrome/Firefox and repeated matches without retained resources.
Mocks alone do not complete game protocol integration.

## 9. Review decisions and acceptance checks

The confirmed decisions in [CONVENTIONS.md](CONVENTIONS.md) are already recorded. Before approving the
remaining version 1 details, record status, approver, date, reason, and affected
examples for each. Proposed payloads/conventions above are not approvals.

| Decision still needed                                                        | Proposed coordinator                  | What it blocks                                       |
| ---------------------------------------------------------------------------- | ------------------------------------- | ---------------------------------------------------- |
| Approved runtime/dependency pins and local configuration in ARCHITECTURE.md; [browser network/screen interfaces](#browser-connection-and-screen-interfaces-recommendation) and game-rule signatures are Approved. Implementation, schemas, and full game/setup qualification remain pending | Bader + all three | Portable setup and implemented boundaries |
| Exact schemas/extra events and limits; clock alignment and input ordering/confirmation are Approved in TIMING.md. Publication and movement display are Approved in MATCH_SYNC.md; [completed-request retention](CONVENTIONS.md#approved-completed-request-result-retention) and [pending-request capacity](CONVENTIONS.md#approved-pending-request-capacity) are Approved, and other numeric history/queue/request-cache budgets remain Open | All three | Reliable integration, countdown, and complete replay |
| Evaluator confirmation of the selected provisional lobby policy in GAME_RULES.md | Bader obtains evaluator clarification | Final lobby policy/R04 sign-off |
| Map layouts, RV display/export, and selection schemas; shared catalog IDs and visible identity are Approved; host map choice/defaults/lock and RV scenery role are Approved in GAME_RULES.md section 9 and character selection behavior in ASSETS.md section 8 | Bader + Qasim + Hussain | Final initial-match data and artwork mapping |
| Map layouts and exact input schemas; movement delivery and input sequence/confirmation policy are Approved in TIMING.md and movement/bomb/damage/upgrade/outcome rules in GAME_RULES.md | Qasim + team | Rule integration and representative fixtures |
| Chat delivery/history and admission message contracts are Approved in MESSAGES.md. The retired C3 preview used stand-in shapes recorded in [its scoped contract](MESSAGES.md#c3-room-chat-contract). Remaining post-match schemas are Proposed/Open. Manual recovery and heartbeat/disconnect detection are Approved. Automatic reconnect/session restoration is deferred. Room chat rules, nickname uniqueness/format/editing, POST_MATCH.md's rematch/transfer/reset/cleanup/manual results fallback, and active-match forfeiture/no reconnect are Approved. Countdown joins/leaves are Provisional | Hussain + team | Session transitions and connection handling |

Document review passes when all three can explain one join → movement request →
rule result → update example using the same IDs, coordinates, and time units,
and unresolved decisions have named coordinators. This is separate from runtime
verification, which has not been performed.

Checks to carry into TEST_PLAN.md as implementation arrives:

- **Bader + Hussain:** Two separate clients join, chat, send movement, and receive
  the same authoritative position through the real modules at M1.
- **Qasim + Bader:** A player at `(1.5, 1.5)` renders in cell `(1, 1)`; corners,
  collisions, and entity identity agree between rules and display.
- **Hussain + Qasim:** Malformed/spoofed/duplicate inputs cannot change another
  player or apply one bomb twice; full rooms and agreed countdown cases pass.
- **Hussain + Bader:** Player/room IDs are server-generated UUIDs, nicknames never
  identify a player, positions use the agreed axes, all timers use ms, and every
  message name follows `namespace:event`.
- **All three:** Four clients agree on map, bombs, flames, pickups, lives, and final
  result; late/duplicate/wrong-match updates and disconnect policies are checked.
- **Bader, reviewed by Qasim/Hussain:** Latest complete replay works without a live
  server, preserves short-lived effects, matches final state, and handles capture
  limits/gaps clearly; controls and cleanup pass.
- **All three:** Profile representative four-player live play and replay in Chrome
  and Firefox, including bandwidth, recording size, frame intervals, dropped
  frames, and resource growth across repeated matches. Approve rates/format from
  evidence, not this example contract.
