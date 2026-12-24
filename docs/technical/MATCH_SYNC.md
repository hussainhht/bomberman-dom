# Match publication, ordering, and state recovery

**2026-10-27 implementation update:** Room revisions are now published/applied;
typed opt-in full-rule delivery/receiver adapters cover important transitions,
gap completeness and final-state freeze with fixtures. Production remains the
movement slice until the real rule port is connected. See [the handoff](HUSSAIN_NETWORKING.md)
and report (removed; see HUSSAIN_NETWORKING.md). No snapshot retry-budget,
prediction, backpressure or full gameplay qualification is approved by this work.

**2026-12-24, Proposed:** Someone who refreshes or loses the connection sends
[`player:resume`](MESSAGES.md#rooms-ready-and-returning-messages) and receives a
`game:start` with the current state. The client takes it as the new baseline and
plays on. It has not seen the beginning, so it offers no replay of that match.

**Decision status:** Approved room-update revisions, match ordering/full-snapshot recovery, network publication, and movement display; snapshot-recovery timeout/retry budget is Proposed; exact schemas and other resource budgets remain Open.
**Implementation status:** Movement-only start (seq 0) and routine every-third-step
`game:update` publication are implemented for C5, with room-isolated delivery and
client-side context/sequence checks; two-browser movement checks passed
([record](MOVEMENT_CHECKS.md)). The 300,000 ms match limit is published in `game:start`
and shared by four Chrome contexts and a Chrome + Firefox pair (C6, partial). Recovery,
important-change publication, transitions, `game:end` and final-state freeze, replay
capture, prediction/interpolation and load checks remain pending; bombs, flames, lives,
pickups and outcomes wait for Qasim's rules.
**Maintainer:** Bader. **Reviewers:** Qasim and Hussain.

Start with [INTERFACES.md](INTERFACES.md). This document owns publication,
recovery, and live movement display decisions. Full snapshot/entity examples are in [MESSAGES.md](MESSAGES.md);
[REPLAY.md](REPLAY.md) owns the Rel3c recording/playback boundary.

Contents:

- [Approved room-update revisions](#room-update-revision-recommendation)
- [Approved match update ordering and snapshot recovery](#approved-match-update-ordering-and-snapshot-recovery)
- [Approved same-connection snapshot recovery](#approved-same-connection-snapshot-recovery)
- [Snapshot recovery budget recommendation](#snapshot-recovery-budget-recommendation)
- [Replay and publication limits](#replay-and-publication-limits)
- [Approved network publication](#network-publication-recommendation)
- [Approved movement display](#movement-display-recommendation)

<a id="room-update-revision-recommendation"></a>

### Approved room-update revisions

**Prepared:** 2026-10-10. **Approved by Bader:** 2026-10-10.
**Decision status:** Approved.
**Implementation status:** Not started; server/client checks pending.

**Approved decision:** Publish complete current room state with one server-owned
revision counter per room. Apply only a validated newer snapshot for the client's
confirmed current room. This protects lobby state from duplicate/stale handling
while keeping room ordering separate from match updates, request IDs, and chat.

| Situation | Approved behavior |
| --- | --- |
| Counter | First shared room snapshot uses revision 0. Increase by one for each subsequent shared publication of changed room state; use a nonnegative safe integer and never wrap/reuse a revision within a room |
| Changed state | Membership, Host, character assignment, selected map, visibility, countdown deadline/phase, and published lobby positions can change room state. Serialize changes before publication so one revision identifies one complete room state for all recipients |
| Unchanged state | Rejected requests, duplicate handling, chat, heartbeat, and locally redrawn countdown numbers consume no revision. A private delivery/resend of the latest published room snapshot retains that snapshot's revision and room data |
| First/newer snapshot | After successful room admission/transfer, accept the first valid full snapshot for that confirmed room; thereafter accept only a greater revision. The update itself never authorizes admission or a transfer |
| Older/duplicate snapshot | Ignore a revision at or below the last applied one, and ignore unrelated/old room IDs. Validate shape, context, and phase before changing state or advancing the remembered revision |
| Forward gap | Apply a newer full room snapshot directly; it already contains the current lobby state. Do not reconstruct missing room states or queue unbounded history. Match recovery/replay completeness continue under their separate Approved policy |
| New room/rematch | A fresh room ID starts its own revision stream at 0. Keep that room's order independent of any previous room's higher number, match seq, and room chat IDs |

For example, revision 12 shows the lab map and revision 13 shows the host's
accepted desert selection. After applying 13, an old copy of 12 cannot switch
the displayed selection back to the lab. A first snapshot at revision 13 is
also valid for a newly admitted player; they need no earlier lobby history.

**Reason and impact:** One complete state and one room counter keep lobby
membership, choices, and countdown presentation consistent without another
retransmission/history system. Gameplay results still come from match state;
room snapshots cannot overwrite match damage or outcome. Lobby publication rate,
exact `revision` field/schema, feedback on invalid data/counter exhaustion,
and resource limits remain Open; clock alignment is
[separately Approved](TIMING.md#browser-clock-alignment-recommendation). This does not adopt the
combat publication rate for lobby walking.

This revision is a guard for state application, not a new instruction format or
a requirement of WebSocket transport. Its value is one explicit rule for initial
snapshots, subsequent updates, duplicate/stale handling, and room transitions.

**Owner:** Hussain for server publication; Bader for applying room state.
**Reviewers:** Qasim and both owners; coding ownership is Approved.
**Dependencies:** Approved admission/transfer/lobby policies and agreed full room
schema. **Acceptance when implemented; checks pending:** Exercise 0/1/2 revisions,
duplicate/stale rejection, gaps, late first admission, concurrent map/character
changes, unchanged/rejected requests, private resends, and a rematch whose new
revision 0 is accepted despite the previous room's larger counter. Four clients
must agree on membership, Host, choices, and countdown deadline; chat/match
counters and authoritative gameplay remain independent.

### Approved match update ordering and snapshot recovery

**Prepared:** 2026-10-10. **Revised:** 2026-10-10 after Bader asked how to recover
from missing updates. **Approved by Bader:** 2026-10-10. **Decision status:** Approved.
**Implementation status:** Not started; server/client/replay checks pending.

**Approved decision:** Keep one server-issued `seq` stream across `game:start`,
`game:update`, and `game:end`, starting at 0 and increasing by one per shared
publication. For the initial release, use complete authoritative state snapshots
for updates, as recorded in [MESSAGES.md](MESSAGES.md#5-initial-match-and-authoritative-updates). A valid newer full snapshot can restore
live state after a gap on the same healthy connection. When initial data is
missing or no usable full snapshot is available, request a complete snapshot from
the server before resuming input. A recoverable gap alone does not close the
connection or forfeit the player. The missed history still makes replay incomplete.

**Reason:** Current state and historical completeness are different requirements.
A snapshot can say where every player/bomb is now, but cannot reveal every
intervening event. Recover live state while recording that distinction honestly.
This supersedes the earlier unapproved close-on-every-gap proposal. Full-state
publication is approved for the initial release; measure its bandwidth, capture
size, and browser work during integration. Schemas, extra event names, and exact
bounded-recovery timeout/retry values have a [Proposed recommendation](#snapshot-recovery-budget-recommendation); this approval does not choose them.

[WebSocket is based on TCP](https://www.rfc-editor.org/rfc/rfc6455.html#section-1.2),
which provides [reliable, ordered delivery](https://www.rfc-editor.org/rfc/rfc9293.html#section-2.2).
Ordinary packet loss/delay therefore does not imply an application update number
was skipped. A genuine application gap warrants investigation of publication,
queues, or processing. Sequence checks help detect such problems; recovery does
not remove the need to fix their cause.

**Owners:** Hussain for publication, snapshot delivery, and client
adapter validation; Qasim for complete authoritative state; Bader for applying
live state, capture status, and recovery UI. **Reviewers:** All three.
**Dependencies:** Agreed snapshot/request schemas, publication of short-lived
transitions, request correlation, bounded recovery timeout, setup, and replay status.

| Message or condition | Approved behavior |
| --- | --- |
| Start | Valid initial data for the admitted room establishes match ID, map/configuration, seq 0, tick 0, and match time 0; capture the initial state before later updates |
| Normal publication | Assign a nonnegative safe-integer seq once per shared start/update/end message. Every recipient receives the same sequence/content. Simulation tick, chat IDs, and room revisions remain separate |
| Expected next update | Validate context/schema/time and apply once; append to capture through the same accepted-message path |
| Duplicate/older update | Ignore sequence values already applied within this match; repeat no state changes, effects, or capture records |
| Old room/match | Ignore delayed data outside current membership/match context; it cannot reset current state or invalidate its recording |
| Gap with a usable full snapshot | With initial map/configuration already known, validate the newer snapshot's entire current state, match context, and nondecreasing tick/time. Apply it atomically, use its seq as the live baseline, and expect baseline + 1 next. Mark capture incomplete for missing history; retain membership/connection |
| Missing initial data or unusable update | Enter bounded same-connection snapshot recovery below. Do not invent map/configuration, accept partial changes as a baseline, or apply malformed state |
| End after a gap | A validated complete authoritative end snapshot can restore final live state/results with known initial context. Capture remains incomplete; a complete final state does not repair missed history |
| New match | Fresh match ID starts seq 0. Preserve completed results/recordings separately; IDs, tick, match time, and publication sequence retain their distinct meanings |

For example, receive start 0, update 1, then full update 3. After validation,
update 3 supplies current lives, players, bombs, flames, blocks, pickups, and
outcome, so the client can use that state and continue with update 4. It records
that update 2 was missed and never labels the resulting replay complete.
It does not trigger old effects twice or infer a winner from an intermediate state.

### Approved same-connection snapshot recovery

If the client cannot establish a usable baseline, show **"Synchronizing game…"**,
clear held input, and temporarily stop fresh movement/bomb intentions. Send a
stop intention when the current room/match context is known; server stale-input
handling remains a separate movement-delivery dependency. The server match
continues under the server's current pause phase: recovery grants no pause, shield, restored lives, or extra
seat. Clear recovery state on scope exit and require fresh held input on success.

Use at most one outstanding snapshot request. Candidate events are `game:sync`
(client to server) and `game:snapshot` (server to requesting client); both are
**Proposed extra names**, not additions to the approved vocabulary yet. The server
verifies the existing connection's current membership and requested room/match.
A client-supplied player UUID cannot restore a departed player or another identity.

Respond with the map/configuration, participant metadata, complete current state,
match ID, logical time/tick, and `baselineSeq`. Correlate it to the outstanding
request and current context. Request IDs follow the Approved req_N contract;
exact synchronization fields remain Open.
A synchronization response does not increment shared match seq, create another
membership, reset gameplay, or restart the match. It may recover results if the
same member's match has already ended and remains retained.

The baseline must describe exactly the state of a shared published message N.
Serialize publication and the response: if necessary, publish current state first,
then send its complete baseline N; later shared messages use N + 1 onward.
Discard normal updates while waiting for this recovery response; do not build an
unbounded queue. Messages already queued before the response must not appear as
new updates beyond its baseline. On response, validate and atomically replace
live state, set the last accepted sequence to N, then resume subsequent delivery.
Apply no snapshot from an old request, room, match, or earlier baseline/time.

A request timeout, retry budget, and feedback for denied/unavailable state must be
agreed before implementation; the [recommendation below](#snapshot-recovery-budget-recommendation)
is Proposed. Recovery is bounded, with no endless retries or
socket reconnection. If the connection is lost or usable state cannot be obtained
within that agreed budget, use the existing manual recovery flow: preserve drafts
and completed local results/replay, close a failed session when appropriate, and
offer explicit fresh admission. Detected active departure still forfeits under
Approved rules. Healthy-connection state refresh is distinct from the deferred
automatic reconnection/session restoration policy in LOBBIES.md.

### Snapshot recovery budget recommendation

**Prepared:** 2026-10-10. **Decision status:** Proposed — awaiting Bader's approval.
**Review note:** On 2026-10-10, Bader asked to leave this proposal unapproved and
move to another decision. Approved manual recovery/active-match forfeiture remain
unchanged; this does not select reconnect or active-match session restoration.
**Implementation status:** Not started; supplied-clock/browser/transport checks pending.

**Recommendation:** When the browser cannot establish a valid match baseline on
its existing connection, wait up to **2,000 ms** for the requested complete state,
retry **once**, and give the whole recovery episode at most **4,000 ms**. On failure,
show an explanation and use the Approved manual recovery flow. This chooses a
bounded wait for the already Approved snapshot refresh, not automatic socket
reconnection or restoration of a departed participant.

A valid newer full snapshot after a numbered-update gap follows the Approved
immediate live-baseline recovery above; it does not wait for this request/retry
path. A connection merely being quiet also does not trigger this budget.

| Condition | Proposed behavior |
| --- | --- |
| Begin recovery | Show Synchronizing game…, clear held input and local prediction, send a stop if context is known, and suppress fresh movement/bomb intentions. Keep at most one outstanding snapshot request; do not queue normal updates while waiting |
| First attempt | Send the agreed snapshot request on the current open socket with a fresh req_N. Establish an attempt deadline at local monotonic start + 2,000 ms and an episode deadline at start + 4,000 ms |
| First timeout | Retire the old correlation and send exactly one new request with a fresh req_N, if the socket remains open and the episode has time left. The retry deadline is the original episode deadline; delayed callbacks do not grant another full two seconds |
| Valid response | Accept only a correctly correlated, current-context, complete published baseline processed before its active deadline. Apply it atomically, cancel recovery timers/correlations, and continue with baselineSeq + 1. Require fresh key presses; missed replay history stays incomplete |
| Late/old response | Ignore a retired request, prior connection/context, or response at/after the active deadline. It cannot extend the budget, reset the match, repair capture, or trigger another retry |
| Definitive failure | A correlated denial, unavailable match/room, or invalid baseline ends the episode immediately with an accurate reason. Do not retry such responses as though they were timeouts. Other malformed/abusive-message handling remains separate resource/schema work |
| Retry timeout or socket loss | End recovery. Preserve drafts and completed local results/replay, disable online gameplay/sends, release recovery resources, and offer Back to join. Close/retire a session that has failed the state-recovery budget; do not automatically open another socket or invent current results |
| Successful refresh then later failure | A genuinely new inability to establish valid state can begin another bounded episode. Duplicate/stale responses cannot restart an episode; repeated-fault/abuse rate limits remain separate Open work |
| Scope exit or delayed browser callback | Cancel the episode on room/match/connection replacement or disposal. Check the monotonic deadlines before accepting data or issuing a retry. If the four-second deadline already passed, finish failure without a burst of overdue retries |

The server keeps playing during recovery, including bomb damage and the Approved
five-minute deadline. The player receives no shield, extra life, pause, or seat.
Server departure detection still follows the Approved close/heartbeat path; a
client timeout is a state-recovery failure, not proof that heartbeat declared the
connection dead. If closure is delayed, existing membership/name claims can still
remain until departure is detected, and fresh admission follows normal feedback.
A retained completed result may be recovered only within existing room lifetime;
unavailable results must not be fabricated from the last displayed live state.

**Reason/impact:** Two attempts give a delayed or failed refresh a second chance
without leaving the player stuck indefinitely or flooding a slow connection.
The numeric choices are initial project recommendations, not protocol defaults or
measured network guarantees. Use browser monotonic time in orchestration and
normalized serializable feedback in Rel3c UI state; do not compare these deadlines
to server/match time or record them as gameplay. Hidden-tab/event-loop throttling
can delay visible feedback beyond four seconds; the budget bounds retries and
eligibility to accept responses, rather than promising exact callback scheduling.

**Owner under the proposed split:** Hussain for request correlation, timeout/retry,
and connection lifecycle; Bader for feedback/input cleanup; Qasim reviews continued
match outcomes. **Reviewers:** All three. **Dependencies:** Approved request IDs,
match snapshot/publication/recovery policies, manual recovery, agreed sync/error
schemas, public Rel3c lifecycle, and real server/browser integration.

**Acceptance when implemented; checks pending:** With supplied clocks, test replies
just before/at/after both deadlines, one successful retry, ignored old replies,
correlated failure, socket loss, no retry after a delayed four-second callback,
and disposal/rematch replacement. Verify one outstanding request, no buffered
normal-update queue, fresh input after success, continued server damage/timeout,
retained completed results/replay, and incomplete current replay after missing
history. Test independent clients and Chrome/Firefox suspension/network delays
before calling the chosen values suitable. No implementation/tests were added.

### Replay and publication limits

An accepted gap or missing initial history marks the current capture incomplete;
recovered live snapshots cannot clear that flag. Keep gameplay/results available,
show that this match's replay is unavailable/incomplete, and preserve previously
completed local recordings with their actual match identity. Never present an
older recording as the recovered match or invent missing actions.

Replay completeness still requires compatible initial data, contiguous captured
updates, authoritative end, no capture-limit loss, and publication of relevant
short-lived transitions. Full snapshots can miss entities created and removed
between publications; the [publication policy](#network-publication-recommendation)
is Approved, with transition schemas, resource budgets, and checks still pending.
Any future server history/retransmission feature needs a separate bounded design.

Assign sequence numbers after any valid publication batching/coalescing. Fix
unintentional omissions rather than treating sequence gaps as normal operation;
backpressure limits and slow-client handling remain separate decisions.
Request/chat ID formats and request deduplication are separately Approved in
[CONVENTIONS.md](CONVENTIONS.md#approved-request-and-chat-identifiers).
The [recovery timeout/retry budget](#snapshot-recovery-budget-recommendation) is
Proposed; exact schemas and other resource budgets remain Open;
[room revisions](#room-update-revision-recommendation) are Approved and
[clock alignment](TIMING.md#browser-clock-alignment-recommendation) is Approved.
Network publication/movement display are separately Approved below, and
[input ordering/confirmation](TIMING.md#input-ordering-and-confirmation-recommendation)
is Approved in TIMING.md.

**Acceptance when implemented; checks pending:**

- Shared start/update/update/end uses 0/1/2/3; duplicates apply once, unrelated
  messages do not consume match seq, and old-match data cannot affect a rematch.
- Omit an update in a fixture: the next validated full snapshot restores exact
  live state without closing the connection or changing server membership/lives.
  Expected subsequent sequence advances from that baseline; capture stays incomplete.
- Missing initial data triggers one snapshot request. The response supplies map,
  rules/configuration, state, and an exact published baseline; concurrent later
  updates apply correctly after it. No unbounded buffering or stale response applies.
- Invalid snapshots do not partially change state. Exercise unavailable results,
  denied requests, and the agreed timeout/failure path separately from successful recovery.
- Recovery never pauses the server or restores a departed player. Actual connection
  loss follows Approved detection/forfeit/manual recovery; fresh input is required.
- Validate final results after a recoverable gap while marking replay unavailable;
  compare four clients and offline complete replay, including short-lived effects.

<a id="network-publication-recommendation"></a>

### Approved network publication

**Prepared:** 2026-10-10. **Approved by Bader:** 2026-10-10.
**Decision status:** Approved.
**Implementation status:** Not started; server/client/replay/bandwidth checks pending.

**Approved decision:** Publish routine complete match snapshots every **three
completed simulation steps**, equivalent to **20 updates per second / 50 ms**
at the Approved normal 60-step rate. Also publish after any completed step with
an important discrete gameplay change. Keep the Approved full-snapshot format,
shared publication sequence, authoritative outcome, and same-connection recovery.
Twenty is an Approved initial tuning choice; bandwidth and control feel need testing.
Compare 20, 30, and 60 routine updates per second under representative latency
and busy four-player play before validating the starting rate. Any later change
must record the measurements and impact; publication approval is not verification.

| Situation | Approved publication |
| --- | --- |
| Match starts | Send initial map/configuration/state at match time 0 with shared seq 0 before later updates |
| Routine movement | Publish current complete state at ticks 3, 6, 9, and so on. Do not send a separate match update for each movement request or every browser frame |
| Important change | Publish after a completed step with bomb placement/detonation, flame creation/expiry, block destruction, pickup appearance/removal/collection, life/protection/upgrade changes, elimination, or departure. Collision/input acceptance alone need not trigger an extra publication |
| Periodic and important coincide | Send one publication for that completed step containing its complete state and transitions. Assign seq once; keep the regular three-tick schedule rather than postponing it after each extra update |
| Match ends | After all same-step damage/departures and outcome resolution, publish one `game:end` with complete final state and final-step transitions. Stop further match publications; do not first publish a provisional winner |
| Catch-up | Evaluate publication after each executed step in order. Retain every required discrete transition even if several publications are produced close together; discarded elapsed intervals produce no fictional updates |

**Changes a snapshot cannot show:** A pickup or bomb can be created and removed
within one completed step. Include normalized, ordered transition data alongside
the complete snapshot when its final state alone cannot describe an observable
effect. Keep each transition's authoritative match time and within-message order,
plus relevant stable entity/player IDs and display data. Exact fields and event
representations remain Proposed schemas to settle before integration. A transition
does not consume another shared seq or introduce an independently ordered stream.

Snapshots remain the authority for current state. Transition data supplies effects
and replay history; it must not apply life loss, upgrades, or removal a second time
after the snapshot already includes them. Apply/capture each accepted publication
once; identify its effect entries by match/seq/list position. Recovery after a gap
uses the full snapshot for live state and keeps capture incomplete; do not replay
historical one-shot effects from a recovery baseline.

**Player-visible behavior:** Movement receives regular position samples; bombs,
flames, lives, pickups, and results get an extra publication at the first completed
step with their change. This is server publication timing, not a guarantee of
instant receipt through a delayed WebSocket connection. Browser smoothing and
local prediction are separately Approved below; 20 routine updates do not mean the
DOM view draws at 20 FPS or automatically establish smooth control.

**Reason/impact:** Routine snapshots have one-third the message count of sending
every step during movement-only play, while extra discrete-change updates preserve
hazard and replay visibility. With frequent changes, the stream can approach one
publication per executed step; catch-up can create bursts. Measure actual bytes,
serialization, delivery queues, recording size, and browser application cost.
The author of [Snapshot Interpolation](https://gafferongames.com/post/snapshot_interpolation/)
discusses independent snapshot/display schedules and their bandwidth/smoothing
tradeoff; its UDP examples do not prescribe our WebSocket rate or transport.
Server slow-client/backpressure handling has a [separately Approved policy](INTERFACES.md#slow-client-outgoing-buffer-recommendation);
transition buffer budgets and other overload feedback remain Open.
Never silently coalesce away required history while labeling replay
complete; resolve those bounds before signing off publication.

**Owners:** Hussain for publication/transport; Qasim for normalized rule
transitions; Bader for live state/effects and replay capture. **Reviewers:** All
three. **Dependencies:** Approved full snapshots/order/clocks/step/catch-up policies,
agreed transition/entity schemas, resource budgets, and implemented setup.

**Acceptance when implemented; checks pending:** Verify movement-only publication
at every third tick, extra updates on the next completed discrete-change step,
one publication when triggers coincide, and ordered start/end with final-outcome
freeze. Catch-up fixtures must preserve flames and pickups born/removed between
routine updates and same-step observable effects. Compare four clients/offline
replay; duplicate delivery never repeats damage or cues, recovery never replays
missed history, and old match delivery cannot affect a rematch. Profile representative
bandwidth, queue growth, capture size, and client work before validating 20 Hz.

<a id="movement-display-recommendation"></a>

### Approved movement display

**Prepared:** 2026-10-10. **Approved by Bader:** 2026-10-10.
**Decision status:** Approved.
**Implementation status:** Live prediction and remote interpolation are in use.
See the [combat contact checks](MOVEMENT_CHECKS.md#solid-combat-player-collision-2026-11-30)
for the current verification scope.

**Approved decision:** Predict only the local player's movement for immediate visual
response, correct it against authoritative snapshots, and interpolate other
players between confirmed positions. Interpolation means drawing the positions
between two server samples instead of jumping directly between them. Prediction
is a temporary display estimate; the server still owns every gameplay result.

| What the player sees | Approved behavior |
| --- | --- |
| Their own movement | A fresh direction press changes the displayed movement without waiting for a server round trip. Use shared DOM-independent movement/collision calculations with the approved speed, body, corner assistance, and currently confirmed obstacle state. Keep the server's position and the displayed estimate separate |
| Confirmation/correction | On each accepted snapshot, rebuild the movement estimate from the confirmed position/time and the local direction history not yet represented by that snapshot. Do not add displacement twice. Carry server input acknowledgement and effective movement state; exact fields/sequence scope and time alignment need agreement before integration |
| Small corrections | Correct the movement estimate immediately; blend only a display offset for at most 100 ms when the difference is at most 0.2 tile and its path is unobstructed. Clear the offset for larger errors, blocked paths, elimination, recovery, or match/phase changes. These are initial tuning values, not verified limits |
| Other players | Begin with a 50 ms presentation buffer on the received authoritative timeline, drawing between confirmed samples by their match times rather than message arrival spacing. Pace the display with local elapsed time and hold at the latest confirmed sample when the buffer runs out. Test 100 ms if 50 ms does not absorb representative jitter; document any adopted change. Never guess another player's future turns |
| Corners and walls | Straight interpolation must not cut through a wall when samples span a turn. Use confirmed movement path information where needed, or hold/jump to the next confirmed position if a safe path cannot be represented. Path fields and shared helper signatures remain Open |
| Bombs, flames, blocks, pickups | Display authoritative changes on the same buffered arena timeline as other players. Preserve ordered transient effects; never create a bomb, remove a block, grant an upgrade, or predict an explosion from a local request. A button/press cue may show input feedback without claiming bomb acceptance |
| Lives and final results | Apply confirmed lives/elimination/outcome immediately to controls and HUD. A confirmed elimination stops local prediction immediately; final results flush remaining arena presentation to the final state. Delayed visual effects cannot restore a life or change the winner |
| Missing or late samples | Hold remote entities at the latest available confirmed state if no interpolation pair exists. Limit local projection to at most 150 ms beyond its last confirmed match time, then hold until fresh authority arrives. Clear history/offsets on gaps or a recovery baseline; bound queues and discard superseded display samples while retaining complete authoritative replay capture |
| Lost focus or context | Clear held input and stop local prediction on chat focus, lost focus, hidden tab, boarding, elimination, results/replay, room transfer, and connection loss. Resume through the approved fresh-press rule, never through accumulated elapsed time |

**Continuous input detail:** Direction changes and 100 ms refreshes are intentions,
not independent distance commands. An acknowledged direction may remain held after
the snapshot's time; its later movement must still be projected once. Retain the
held direction plus the needed time intervals/changes, and honor stale-input expiry.
Acknowledgement alone cannot establish how much movement a snapshot already
contains. Input sequence scope and confirmation data have a separate
[Approved policy](TIMING.md#input-ordering-and-confirmation-recommendation).
Clock alignment is [Approved](TIMING.md#browser-clock-alignment-recommendation);
exact schemas and history budgets remain pending prerequisites;
do not implement this with guessed timestamps.

**Combat player contact, 2026-11-30.** Local prediction and reconciliation
sweep against the latest confirmed centers of other active players, held fixed
until a newer snapshot arrives. The predictor checks a visual correction
against those bodies before blending it. If its displayed local position would
overlap a buffered remote position, it can use a clear confirmed local position
sampled at the same buffered time. Remote presentation still interpolates the
existing confirmed path with the 50 ms buffer. Local projection keeps its 150 ms
horizon. A newly moving or departed player may still appear at an older position
until its update arrives. A snapshot can therefore correct a visual prediction
at a contested contact. Server positions and recorded paths remain authoritative.

When independently interpolated paths would overlap after the local timeline
fallback, the live display holds the preceding common confirmed publication
until the paths are clear. This rare display hold keeps confirmed positions
aligned for all active players. It leaves the predictor's input history and the
replay recording on their own timelines.

**Timing and hazards:** The 50 ms buffer adds presentation delay to network
delivery, not a promise of 50 ms total latency. It is not a fixed 50 ms offset
from current server time: under latency, the newest received state is already
in the past. The locally predicted player is ahead of
the buffered arena and can be corrected when new bomb/block information arrives.
A player can receive confirmed damage while their predicted display appeared to
escape; prediction never rewrites that result. Check this near flame boundaries
and during chain reactions before validating the policy. Replay uses recorded
match time and confirmed state for everyone, with no live local-player prediction
or extra live network buffer; effects remain aligned to recorded transitions.

**Rel3c and capture:** Keep normalized authoritative updates in the recorded match
state. Keep direction history, display estimates/offsets, timing samples, and
interpolation queues outside that recording, using public Rel3c state/lifecycle
and property bindings for the live presentation. Do not patch DOM or invent APIs.
Inspect the pinned framework's public guide/exports to choose the concrete state
boundary. Drive display through one requestAnimationFrame schedule, reuse keyed
entity nodes, and dispose scope-owned work; it cannot advance server simulation.

**Reason/impact:** Local movement gets immediate feedback, while other players
follow confirmed paths. Reconciliation and interpolation are established
techniques described by [Gabriel Gambetta's prediction guide](https://www.gabrielgambetta.com/client-side-prediction-server-reconciliation.html)
and [interpolation guide](https://www.gabrielgambetta.com/entity-interpolation.html).
Their examples support the techniques, not this project's numeric tuning choices.
The cost is a shared movement helper, input/time acknowledgements, bounded display
history, correction handling, and additional browser/latency tests. Approval
covers movement-only prediction with corrections, not a guarantee of jitter-free
play: new obstacles, latency, and rejected input can still cause visible jumps.
The server always decides bomb placement, damage, pickups, and outcome.

**Owner:** Bader for presentation/input/replay separation. **Reviewers:**
Qasim for matching movement/collision calculations; Hussain for snapshot/input/time
integration. **Dependencies:** Approved movement/publication/recovery policies,
agreed helper signatures and input/time/path schemas, queue budgets, actual public
Rel3c integration, and clock-estimation contract.

**Acceptance when implemented; checks pending:** Test four separate clients in
Chrome/Firefox with base/upgraded speeds, quick reversals, corners, newly placed
bombs, disappearing blocks, flame boundaries, and simultaneous deaths. Compare
local input-to-visible response and correction size/frequency under simulated
50/100/200 ms round-trip latency, jitter, burst delivery, and server catch-up.
Verify remote interpolation never crosses walls; no damage/pickup/bomb is predicted;
focus/loss/recovery/rematches discard old display work; offline replay matches
confirmed state/outcome. Profile frame intervals, p95 work, and bounded history
across repeated matches before calling control feel or 60 FPS verified.
