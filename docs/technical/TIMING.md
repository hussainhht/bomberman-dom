# Clocks, input delivery, and server scheduling

**2026-10-27 implementation update:** Approved heartbeat/detection and precise
session-deadline wakeups are implemented and exercised with supplied-time and
real-socket fixtures. See [the current networking handoff](HUSSAIN_NETWORKING.md)
and report (removed; see HUSSAIN_NETWORKING.md). This does not qualify
cross-machine timing or change the Provisional lobby policy. Older pending
labels in the decision sections are historical; full-rule/browser/load checks
still remain.

**Decision status:** Approved timing/input-ordering and browser clock-alignment policies below. Exact schemas, transport budgets, and capacity limits remain Open.
**Implementation status:** The live `/ws` combat path and the C5 movement adapter
share an indexed wall-clock timeline and a bounded scheduler. The combat path
timestamps movement and bomb requests from the same monotonic clock used for
room updates, countdowns, chat, results expiry and probes. See the implementation
record below for the `draft-1` timestamp convention and verification boundaries.
**Maintainer:** Bader. **Reviewers:** Qasim and Hussain; implementation ownership is Approved.

Start with [INTERFACES.md](INTERFACES.md). This document owns timing decisions;
[GAME_RULES.md](../product/GAME_RULES.md) owns gameplay processing order and effects.

Contents:

- [Approved timer clock origins](#approved-timer-clock-origins)
- [Approved browser clock alignment](#browser-clock-alignment-recommendation)
- [Approved movement delivery](#approved-movement-delivery)
- [Approved input ordering and confirmation](#input-ordering-and-confirmation-recommendation)
- [Approved server simulation interval](#approved-server-simulation-interval)
- [Approved server catch-up and overload](#approved-server-catch-up-and-overload)
- [Live combat scheduler implementation](#live-combat-scheduler-implementation)
- [Approved heartbeat and disconnect detection](#approved-heartbeat-and-disconnect-detection)

### Approved timer clock origins

**Decision status:** Approved by Bader on 2026-10-10.
**Implementation status:** Both clocks are used by live combat. See the
[implementation record](#live-combat-scheduler-implementation) for the remaining
logical timestamp representation difference.

**Approved decision:** Keep two explicit time references, both in milliseconds:
one monotonic server-process clock for lobby/session deadlines, and one logical
elapsed clock starting at zero for each combat match. The server supplies timing;
clients display it and replay uses captured match time.

**Reason:** Lobby waits, room cleanup, and chat allowance continue across match
boundaries, while bombs and damage belong to a particular match. Starting each
match at zero makes rule fixtures and offline replay independent of when the
server ran. A monotonic clock advances without jumping backward when the system
clock is adjusted, as described in [W3C High Resolution Time](https://www.w3.org/TR/hr-time-3/#clocks).
Node's [`performance.now()`](https://nodejs.org/docs/latest-v24.x/api/perf_hooks.html#performancenow)
provides milliseconds relative to process start; use it in server orchestration
and supply normalized time to rules. Rules read no ambient clocks.

**Owners:** Hussain for server clock/deadlines and delivery; Qasim for
logical match timing; Bader for display and replay pacing. **Reviewers:** All three.
**Dependencies:** Agreed simulation scheduler, clock-synchronization messages,
per-event timestamp fields, setup, and public Rel3c scheduling APIs.

| Timing | Approved meaning |
| --- | --- |
| `serverTimeMs` | Nonnegative finite milliseconds on the current Node process's monotonic clock. Share this reference across its rooms and healthy connections; room/rematch creation does not reset it |
| Session deadlines | Waiting/countdown, rematch reservation expiry, finished-room cleanup, and chat allowance refill use that same server clock. Publish active lobby deadlines in that domain and null when inactive |
| `matchTimeMs` | Nonnegative finite logical milliseconds of completed authoritative simulation since the initial match state at 0. A fresh match/rematch resets it to 0; the previous recording keeps its original times |
| Match deadlines | Bomb placement/detonation, flame start/end, damage-protection expiry, and the Approved 300,000-ms combat limit use match time. Store deadlines in that domain; the match limit starts at arena time 0 |
| `tick` | Integer completed-simulation-step index, starting at 0 for initial state. It counts simulation steps, independently of published-message sequence numbers; the 1,000/60 ms interval is separately [Approved in TIMING.md](TIMING.md#approved-server-catch-up-and-overload) |
| Numeric precision | Millisecond values may contain fractions. Preserve supplied timing through rules, transport, and capture; round only human-facing displays. This replaces the earlier integer-only match-time proposal without selecting a tick rate |
| Due-time checks | Compare deadlines against their own clock. Preserve approved processing order and protection/flame boundaries; fixed-step boundary handling is separately [Approved in TIMING.md](TIMING.md#approved-server-catch-up-and-overload); catch-up policy is separately [Approved in TIMING.md](TIMING.md#approved-server-catch-up-and-overload) |
| Final state | Freeze match time with the authoritative final outcome. Room/results cleanup continues using server time; watching replay never extends server retention |
| Replay | Pace captured match updates on a separate local playback clock. Pause freezes playback only; Restart returns playback to match time 0 with the original IDs/state. Playback reads no live server clock |

For example, if the second player arrives at `serverTimeMs = 100000`, the
provisional 20,000-ms waiting deadline is `120000`. If the wait completes normally,
its ten-second countdown deadline is `130000`. These are server-clock values,
not dates or each browser's local elapsed time.

The initial combat state has `matchTimeMs = 0`. A bomb placed at match time
`1000` has a deadline of `4000` under the approved 3,000-ms fuse. If it detonates
at `4000`, the approved 500-ms flame duration ends at `4500`. A room ending at
server time `160000` expires at `220000` under the approved 60,000-ms results
policy. These are arithmetic examples; they do not establish a step frequency,
actual callback execution time, or the behavior of an overloaded scheduler.

The simulation driver supplies each elapsed interval once. Match time reflects
completed simulation; do not also advance it from browser frames or recompute it
independently from a socket timestamp. The Approved catch-up/overload policy below retains bounded pending work and
caps excess elapsed time, so match time need not equal server wall elapsed under load.
The server controls all match starts and resume boundaries. The
[consensual multiplayer pause policy](../product/GAME_RULES.md#consensual-multiplayer-pause)
uses server time for votes, cooldowns, the pause allowance, and the resume
countdown. It suspends combat's logical clock and drops paused elapsed time before
simulation resumes. A local menu leaves both clocks running.

The [Approved five-minute limit](../product/GAME_RULES.md#approved-five-minute-match-limit)
is 300,000 ms of completed logical gameplay, reaching step 18,000 at 60 steps/s.
Resolve that step completely before choosing one/zero survivors or a timeout draw
with multiple survivors, then freeze the clock/state. The HUD derives remaining
time from confirmed match time, rounds only for display, and waits for the server
at zero. It must not end combat from a browser timer, estimated server wall time,
or replay pacing. This follows the existing overload policy: wall elapsed can
exceed five minutes if logical progress falls behind. Exact initial-limit and
final-outcome reason fields remain schema work.

Clients need an agreed estimate mapping local monotonic time to server time for
countdown display and the Approved RV departure cue. Do not directly subtract browser
`performance.now()` from a server deadline: their origins differ. The offset/
latency estimator, refresh frequency, and initial checks have a
[Approved policy below](#browser-clock-alignment-recommendation). Exact
synchronization fields/events are now implemented (see MESSAGES.md); measured error
remains pending; review and test it before countdown/RV timing is called complete.
A displayed zero is a cue to await authoritative state, never permission to
create a match locally. Browser suspension does not pause server progression;
a returning client uses current authoritative state and clears stale held input.

A server restart creates a new clock domain and loses in-memory rooms/matches
under the approved deployment architecture. A new connection must discard old
clock estimates; retained local replay stays bound to its captured match time.
No clock epoch/session field or reconnect/resynchronization event is approved here.

**Acceptance checks when implemented; not run:**

- Supplied times produce the stated deadlines; each comparison uses the right
  domain. Wall-clock changes do not extend a wait, fuse, chat refill, or room lifetime.
- Initial/rematch time is 0; completed steps increase tick/match time once; final
  outcome freezes them while server-side cleanup continues.
- Bombs, flames, protection, and pickups reproduce the same outcomes from equal
  timed/ordered inputs; fractional milliseconds survive serialization and capture.
- Clients with different local clock origins display the same deadline after the
  agreed synchronization is integrated. Hidden-tab catch-up cannot delay match
  start or replay old held keys; verify with four clients in Chrome/Firefox.
- Offline replay preserves original timing and final state through pause/restart.
  Server restart/manual fresh connection discards clock estimates while retaining
  the browser's completed result/replay according to approved recovery policy.

<a id="browser-clock-alignment-recommendation"></a>

### Approved browser clock alignment

**Prepared:** 2026-10-10. **Approved by Bader:** 2026-10-10.
**Decision status:** Approved.
**Implementation status:** Implemented for the waiting-page countdown display on
2026-10-14: probe exchange, estimator, calibration/refresh, sample selection and the
hidden-tab rule, with the `clock:ping`/`clock:pong` fields recorded in
[MESSAGES.md](MESSAGES.md#implemented-clock-probe). See the
[check record](LOBBY_ADMISSION_CHECKS.md#waiting-page-player-count-room-code-and-countdown).
Input-expiry use, RV departure cue, measured accuracy under controlled latency, and
background-tab checks in real browsers remain pending.

**Approved decision:** Estimate the offset between browser and server monotonic clocks
with a small four-timestamp exchange over the existing WebSocket. Use that estimate
for session deadline display and interpreting movement expiry. Keep authoritative
logical match time separate, and never let the estimate start or advance gameplay.
This maps two clocks; it does not change the operating system clock or require
NTP software, an external time service, or another connection.

For each probe, capture these orchestration timestamps in milliseconds:

| Timestamp | Approved capture meaning; wire fields remain Open |
| --- | --- |
| `t0` | Browser `performance.now()` immediately before sending a fresh timing request |
| `t1` | Server-process monotonic time when the request handler receives it |
| `t2` | Same server clock immediately before sending the correlated reply |
| `t3` | Same browser clock when its reply handler receives it |

Keep `t0` locally and correlate the reply using the Approved connection-scoped
request ID. The reply supplies `t1`/`t2`; exact event names and field schemas remain
Open. A late reply or duplicated old response cannot become a new timing sample.
The server never derives its clock or gameplay deadlines from the client's values.

```text
networkRoundTripMs = (t3 - t0) - (t2 - t1)
serverMinusBrowserOffsetMs = ((t1 - t0) + (t2 - t3)) / 2
estimatedServerTimeMs = browserNowMs + serverMinusBrowserOffsetMs
```

The calculation removes measured server handling time, and estimates equal
outbound/return delay. Queued WebSocket traffic, scheduling, and unequal paths
still introduce error; half a round trip is an estimate, not measured one-way
latency. Never claim perfectly aligned clocks or guaranteed accuracy on arbitrary
networks. Validate finite values/order, matching outstanding request/connection,
and nonnegative calculated delay; reject unusable samples rather than clamping
an arbitrary invalid timestamp into acceptance.

| Situation | Approved behavior |
| --- | --- |
| Calibration | Start when a healthy session socket opens. Allow one outstanding probe. Use the first valid response as a provisional estimate, then gather five initial samples, spacing requests at least 250 ms after the previous probe completes/expires. Admission and authoritative progress do not wait for calibration |
| Refresh | After calibration, send a fresh probe every 5,000 ms while visible. Every probe, including startup calibration, has a 2,000 ms response deadline. A timed-out probe supplies no sample and does not declare connection loss; the Approved transport heartbeat owns detection. Never send accumulated missed probes in a burst |
| Sample selection | Retain at most the latest eight valid samples, evicting any older than 30,000 ms. Prefer the sample with the lowest measured network round trip, newest on ties; expire old low-delay samples so they cannot govern forever. These counts/times are initial tuning choices with profiling pending |
| Countdown display | Derive remaining time from the published server deadline and estimated server time; clamp at zero. For an unchanged phase/deadline, keep the visible countdown from increasing during estimate corrections. A canceled/replaced deadline resets that presentation rule. Reaching zero locally means waiting for the server's next phase, never starting combat or boarding early |
| No fresh estimate | Mark timing as synchronizing when no usable sample remains; show the last server-confirmed phase instead of inventing a countdown deadline. If a match is active, keep confirmed display available and stop forward local projection until a usable estimate and authoritative baseline are available. A timing-probe failure alone never forfeits a player |
| Focus/suspension | Suspend periodic probes while hidden; on becoming visible discard hidden-spanning probes/samples and calibrate again. Clear input under Approved fresh-press rules, and reset display timing anchors from fresh authority. Do not simulate the suspended interval or extend server deadlines |
| Room/rematch transfer | Keep a valid clock estimate on the same healthy connection/server process, since its session clock origin does not reset. Reset logical match anchors and local prediction for the new match. A fresh socket/page or server restart discards old estimates and outstanding correlations |
| Replay | Use captured logical match time and the independent playback clock. Probes, offset estimates, browser receipt times, and synchronization UI stay outside the match recording |

**Match time is a different clock:** A server can be at session time 120,000 ms
while a match is at logical time 5,000 ms. Under Approved overload handling,
logical time can pause or run through catch-up steps. Never compute match time
as estimated server time minus the initial start time, or advance bombs/flames
from clock probes. Arena snapshots need an agreed paired anchor for the completed
logical tick/time and server monotonic time, distinguishing state time from later
publication time. The concrete metadata and mapping are pending schema/integration
work; estimated local movement remains bounded by the Approved 150 ms projection
horizon and honors the server-clock input expiry. Remote arena presentation keeps
its received-snapshot buffer; clock alignment does not remove its 50 ms delay.

**Reason/impact:** Players with different local clock origins can display the same
published countdown deadline, and prediction can interpret the server's input
expiry without comparing unrelated numbers. The offset/delay formula follows the
four-timestamp method described in [RFC 5905 section 8](https://www.rfc-editor.org/rfc/rfc5905.html#section-8);
this is a small application exchange, not an implementation of NTP's protocol or
full filtering system. [W3C High Resolution Time](https://www.w3.org/TR/hr-time-3/#clocks)
describes the monotonic browser clock. Sample selection, refresh intervals, and
presentation behavior above are Approved initial project choices with verification
pending; asymmetric delay remains a
material limit. Normalized plain timing data may update non-recorded Rel3c state
through synchronous actions; clock reads/socket effects stay in orchestration.

**Owners:** Hussain for timing replies/correlations; Bader for estimator,
countdown/input presentation and lifecycle cleanup; Qasim reviews match-time
separation. **Reviewers:** All three. **Dependencies:** Approved clock origins,
request IDs, input expiry/confirmation, publication/prediction/catch-up policies,
agreed timing/snapshot schemas, resource limits, and actual setup/Rel3c integration.

**Acceptance when implemented; checks pending:** Supplied-clock fixtures verify
offset sign, handling-time subtraction, invalid/duplicate/late reply rejection,
sample eviction, timeout, and retention across a healthy rematch. Test four clients
with different origins and controlled 50/100/200 ms round trips; initially target
at most 50 ms clock-estimation error under stable symmetric-delay test conditions,
and report error/skew under jitter, congestion, asymmetric delay, and suspension.
Check countdown display never starts gameplay locally or increases for an unchanged
deadline, cancellation replaces it correctly, and server overload cannot advance
logical match time through the estimate. Verify fresh-press cleanup, prediction
bounds, offline replay isolation, and bounded histories before calling timing
accurate; the numeric accuracy target is unverified and not an Internet guarantee.

### Approved movement delivery

**Approved:** Bader, 2026-10-10. **Decision status:** Approved.
**Implementation status:** Implemented 2026-10-17 for movement (immediate changes,
100 ms refresh, 500 ms expiry, focus/chat/blur/hidden clearing, departure clearing);
supplied-time, real-socket and Chrome/Firefox checks passed. Latency, buffered-delivery,
four-player and congestion checks remain pending.

**Approved policy:** Send direction changes immediately, refresh the current held
direction every **100 ms**, and stop manual movement after **500 ms** without a
valid fresh movement intention. These are Approved initial tuning values, with
latency and demanding four-player checks pending. This policy extends Approved
controls and server authority; it does not change speed, collision, or forfeiture.

| Situation | Approved behavior |
| --- | --- |
| Press, turn, or release | Calculate the effective direction using Approved last-pressed-held-key priority. Send a change immediately, including `none` when no movement key remains; do not wait for the next refresh |
| Direction still held | While the gameplay input scope is focused and manual movement is allowed, send the current direction every 100 ms. Use one disposable client scheduler; each refresh is a fresh intention, not a retry of an old request. Do not send periodic movement when stopped |
| Server accepts movement | Validate sender membership, movement phase/context, direction, and input ordering. Store the latest valid direction and its server-process monotonic receipt time; the server simulation continues movement between messages using its own time and collision rules |
| Input expires | At or after `lastAcceptedMovementAtMs + 500`, clear the direction. An overdue update must not advance expired input beyond its deadline. Stop movement without removing membership, transferring Host, losing a life, or declaring an outcome |
| Fresh input after expiry | A newer valid movement intention on the same healthy connection can resume movement from the current authoritative position. Do not replay the missing interval or accept client-supplied distance/time |
| Invalid or stale input | Ignore duplicate/older input and wrong-room/match/phase requests; malformed or rejected requests cannot change direction or renew its deadline. Use the agreed validation/error policy; input ordering/confirmation is separately Approved below; exact schemas remain Open |
| Focus/chat/hidden/loss | Clear local held keys and stop refreshes immediately. Send `none` if the connection is usable. Return to control requires a fresh press; do not restore previous held keys automatically |
| Lifecycle changes | Begin with no held movement. Clear manual input and refreshes for boarding, match transitions, elimination, results/replay, room transfer, and departure. Use the appropriate lobby or match context; a delayed lobby request cannot control arena movement |
| Bombs | Space remains one bomb request per fresh press. Never periodically refresh or automatically resend bomb requests; duplicate handling follows the Approved request-ID contract; input sequencing is separately Approved below |

This is input delivery, not the simulation or rendering frequency. A held
direction moves continuously on the authoritative simulation; the Approved
100 ms refresh does not make movement or drawing run at ten frames per second.
The [server simulation interval](#approved-server-simulation-interval) is
separately Approved; [publication timing](MATCH_SYNC.md#network-publication-recommendation)
is Approved; [movement display](MATCH_SYNC.md#movement-display-recommendation)
is also Approved.

The 500 ms input expiry is independent of the Approved heartbeat response window.
A browser can answer native ping/pong while its application input has paused;
movement should stop even while that connection remains healthy. After a server
maintenance stall, expire stale manual input normally; heartbeat re-probing does
not renew it. Record resulting authoritative movement in replay, keeping client
refresh timers, keyboard events, and socket effects outside recorded actions.

**Keyboard fallback:** Prefer physical `code` values for WASD/arrows/Space. Only
when the code is unavailable or `Unidentified`, use `key`: case-insensitive ASCII
W/A/S/D, `ArrowUp`/`ArrowDown`/`ArrowLeft`/`ArrowRight`, and the space character.
Track held key identities so repeated keydown events neither change priority nor
place another bomb. Ignore composition, text-field input, and browser shortcuts
under the Approved focus policy. The [UI Events specification](https://www.w3.org/TR/uievents/#dom-keyboardevent-code)
defines `code`, `key`, and `repeat`; the fallback mapping here is project policy.
Inspect the pinned Rel3c public input API for the required snapshots before coding;
keep normal handlers inside its lifecycle and do not bypass it with DOM listeners.

Do not build a queue of missed refreshes or send a burst after a delayed timer.
Send only the current intention when delivery resumes. Already buffered WebSocket
messages can still arrive late: the [WebSocket standard](https://websockets.spec.whatwg.org/#dom-websocket-bufferedamount)
defines queued outgoing bytes, and receipt time alone cannot prove a client's
press is recent. Exact buffering budgets, sustained-congestion handling, and any
client timestamp/clock validation remain Open; this policy does not claim to
solve arbitrary network backlog.

**Reason/impact:** Immediate changes preserve responsive controls, periodic refresh
keeps a legitimate held direction active, and short input expiry bounds stuck
movement when a stop cannot arrive. It adds about ten small movement intentions
per second per moving player plus direction changes. Long delays can cause a
temporary stop; measure that tradeoff before treating these values as verified.

**Owners:** Bader for Rel3c input/refresh cleanup; Hussain for transport
validation and input expiry; Qasim for simulation integration. **Reviewers:** All
three. **Dependencies:** Pinned framework/setup, Approved clocks/controls, agreed
lobby/match movement schemas and sequence rules, and simulation scheduling.

**Acceptance when implemented; checks pending:**

- Direction changes and stops send immediately; a held direction refreshes every
  100 ms under normal scheduling and moves continuously between messages.
- Supplied-time fixtures keep input before the 500 ms boundary and expire it at
  the boundary. Invalid, duplicate, or old-context messages cannot extend it.
- Suppress application refreshes while ping/pong remains healthy: movement stops,
  membership/lives remain, and newer valid input resumes without catch-up travel.
- Lost focus, chat, hidden tabs, boarding, elimination, and repeated rematches clear
  input/timers. Chrome/Firefox checks cover held-key priority, fallback, and Space.
- Test delay, buffered delivery, client/server stalls, and four-player explosions/chat;
  measure unintended stops, input latency, message volume, and cleanup. Record
  remaining congestion limits before signing off transport integration.

<a id="input-ordering-and-confirmation-recommendation"></a>

### Approved input ordering and confirmation

**Prepared:** 2026-10-10. **Approved by Bader:** 2026-10-10.
**Decision status:** Approved.
**Implementation status:** Not started; rule/transport/prediction checks pending.

**Implementation status (2026-10-17):** Movement numbering, admission, the settled
watermark and snapshot confirmation fields are implemented for matches; lobby walking
and bomb request handling are not. Real-browser checks passed; reconciliation is not
implemented.

**Approved decision:** Number movement intentions within each player's current
control context, preserve the server's receipt/processing order, and include
movement confirmation data in complete snapshots. Keep one-shot bomb requests
under the separately Approved request-ID contract; they do not share the movement
sequence. This supplies the information needed for Approved reconciliation without
changing movement speed, input expiry, or server authority.

| Situation | Approved behavior |
| --- | --- |
| Movement numbering | Browser allocates positive safe-integer `inputSeq` values 1, 2, 3, ... for every new direction, stop, or held-direction refresh actually sent. Scope the counter to the connection-derived player plus lobby room or arena match context; other players have independent counters |
| Context changes | Waiting/countdown manual walking in one lobby keeps its movement counter. Arena movement starts a fresh counter for its new match ID. New room/rematch starts a fresh context/counter. Focus loss clears held input but does not reset the counter; same-connection snapshot recovery preserves the current context's counter. A fresh manual connection uses its fresh player identity |
| Requests remain distinct | Each movement intention also receives its own connection-scoped `req_N`, following Approved registration/deduplication. Chat or other requests may consume request IDs without consuming movement numbers. A duplicate request returns its available original outcome and cannot renew input freshness |
| New movement | After request registration and valid sender/context/shape checks, accept only a sequence greater than the context's greatest admitted movement sequence. Gaps are permitted; they do not mean match-history loss or request retransmission. The server never trusts client position, distance, simulation time, or claimed acceptance |
| Stale/duplicate movement | A fresh request carrying an already admitted or older movement number cannot change direction or extend its expiry. Invalid/context-mismatched input does not advance the valid context's movement sequence. A reused request ID with changed content follows the Approved rejection policy |
| Applying admitted movement | Queue direction changes/stops with server receipt time and accepted order. Apply at the first eligible step under Approved catch-up rules, preserving within-player receipt order and the agreed global gameplay order. Track admission separately from completed processing; receipt acknowledgement cannot claim the movement is already reflected in a snapshot |
| Expired/superseded intent | Settle an admitted intention once, including one that expires before it can apply, or is replaced during a step. Record its disposition for feedback and advance confirmation after settlement. Do not backdate fresh input or reapply stale movement to catch up. Never silently drop a turn/stop without accounting for it; numeric queue/coalescing budgets remain Open |
| Snapshot confirmation | Arena snapshots include each player's settled movement watermark, effective direction, last accepted movement sequence, application match time, and server-clock expiry reference. Advance the watermark only after all admitted intentions at or below it are settled; use zero initially. Confirmation is as of the completed snapshot tick/time, never receipt alone. Lobby confirmation uses its own room movement context; exact lobby timeline/schema remains Open |
| Bomb presses | Send each fresh press once with its `req_N` and current match context. Execute or reject once under authoritative rules, with correlated outcome feedback; do not add movement `inputSeq`. Movement's stale-sequence check cannot discard a bomb. Bombs remain unpredicted and are never automatically resent |
| Reset/overflow | Retire queues and confirmations when their movement context ends, including boarding, lobby exit, and match termination; the waiting-to-countdown transition alone keeps the lobby context. Match snapshots retain final confirmation metadata for their own context. Never wrap a sequence or reuse it in that context; stop new allocation before safe-integer exhaustion and show the eventual failure feedback |

**Continuous movement confirmation:** A server message saying "movement 12 is
settled" means it has considered that intention by the stated snapshot time;
it does not mean direction 12 has finished all future travel. Reconciliation
rebases to the confirmed position, retains the confirmed held direction, and
projects only intervals after the snapshot using newer local direction changes.
A 100 ms refresh extends freshness rather than adding a separate movement distance.
Keep rejected/expired input from returning to prediction. Preserve the matching
server-clock expiry domain; never compare an expiry directly to logical match time.

All recipients receive the same complete snapshot and per-player confirmation
metadata, preserving the Approved shared publication stream. Do not alter shared
snapshot content with recipient-specific sequence fields. A correlated error or
request outcome is separate feedback, and does not consume a match publication
sequence. Validation failures before admission use correlated request feedback
to retire that local pending estimate; they do not advance another context's
movement watermark. Ack data cannot itself grant positions, pickups, lives, or victory.

**Example:** You send right as movement 1, refresh as 2, and stop as 3. A snapshot
that settles 2 lets the browser retire earlier pending changes while retaining
the confirmed right direction; stop 3 is still pending. A later snapshot settling
3 confirms `none`, so that old held direction cannot restart. A bomb sent between
2 and 3 uses its independent request ID and is handled once regardless of the
movement confirmation. This numbering helps account for movement; it does not
claim an arbitrary network backlog is fresh.

**Reason/impact:** Confirmations prevent replaying movement already represented
by a snapshot, and keep continuous direction separate from discrete bomb presses.
[Gabriel Gambetta's reconciliation guide](https://www.gabrielgambetta.com/client-side-prediction-server-reconciliation.html)
describes numbered input and server confirmation; the scope, held-direction
semantics, and separate bomb handling here are this project's Approved choices.
This needs bounded intent/disposition history and matching state in rules, transport,
and presentation. Exact acknowledgement/error fields, lobby publication schemas,
queue limits, and congestion handling remain Open. Clock alignment has a separate
[Approved policy](#browser-clock-alignment-recommendation); field names in examples
remain Proposed schemas to settle before integration.

**Owners:** Bader for allocation/history/reconciliation; Hussain for
validation, admission, and feedback; Qasim for applying/settling movement at the
correct step. **Reviewers:** All three. **Dependencies:** Approved request identity,
movement delivery, catch-up, snapshot ordering, and prediction policies; agreed
clock/schema/module contracts and queue budgets.

**Acceptance when implemented; checks pending:** Verify direction/refresh/stop
order, duplicates under the same and fresh request IDs, gaps, wrong-context input,
expiry before application, rejected input, blocked movement, and fresh control
after expiry. Receipt before execution never advances snapshot confirmation.
Across four clients, snapshots carry identical per-player metadata; reconciliation
never double-applies travel or resurrects stopped/rejected input. Bomb requests
execute once independently of movement numbering; replay/results remain fully
authoritative. Confirm recovery keeps counters while rematches use fresh contexts,
and test overflow without generating enormous histories.

### Approved server simulation interval

**Approved:** Bader, 2026-10-10. **Decision status:** Approved.
**Implementation status:** The live combat path and the C5 movement adapter
execute due steps using a shared driver. The checks for each path are listed in
the [implementation record](#live-combat-scheduler-implementation).

**Approved policy:** Advance authoritative gameplay in **60 fixed steps per second**.
Each step represents exactly **1,000 / 60 ms** of logical match time, approximately
16.67 ms. Keep that fraction in calculations; do not substitute a rounded 16 ms
interval. This is an initial target for normal operation, with performance checks
pending. It applies to manual lobby movement and combat, using their separate
contexts; lobby/session deadlines continue on the Approved server-process clock.

| Choice | Approved behavior |
| --- | --- |
| Movement | At base speed, a clear-route step advances 0.05 tile. Continue applying authoritative collision sweeps/corner assistance, including at upgraded speed; small steps do not replace collision checks |
| Inputs | Process validated intentions in agreed order at the next eligible step. Do not advance gameplay once per received message or browser frame. Respect Approved movement expiry and departure handling |
| Match clock | Initial state is tick 0 / match time 0. Increment tick once per completed fixed step and derive match time from tick × (1,000 / 60), avoiding repeated rounded additions. Finish freezes both as already Approved |
| Deadlines | Check gameplay deadlines in logical match time at step boundaries, following Approved expiry → input/movement → bombs/chains → damage → pickups → outcome order. Apply a due deadline at its first eligible boundary, never early; a non-aligned deadline can be observed less than one step later |
| Scheduling | One authoritative driver advances each elapsed interval once. Callback delays cannot produce a single oversized movement step. Catch-up limits, input handling, and overload behavior are separately [Approved in TIMING.md](TIMING.md#approved-server-catch-up-and-overload); capacity limits remain Open |
| Browser display | Browser frames only display authoritative state through Rel3c. The 60-step server target neither schedules browser drawing nor proves the assignment's measured 60 FPS/no-frame-drop requirement |

For example, 60 unobstructed steps represent 1,000 ms and move a base-speed
player three tiles. A 3,000 ms bomb fuse spans 180 steps when placement is on a
step boundary; a 500 ms flame spans 30, and 1,500 ms protection spans 90. Preserve
fractional clock values and test deadline arithmetic; do not introduce visible
timer rounding into gameplay comparisons.

**Reason/impact:** A consistent interval gives all players the same movement and
rule timing and bounds ordinary input-to-step scheduling delay to about one step.
This project target follows the fixed-step approach described by the author of
[Fix Your Timestep!](https://gafferongames.com/post/fix_your_timestep/); 60 is our
Approved initial tuning value; capacity and performance remain unverified. It requires profiling both
per-match work and multiple active rooms before setting server capacity limits.

Network publication frequency and snapshot/transition preservation have a
separate [Approved policy](MATCH_SYNC.md#network-publication-recommendation).
Browser interpolation/prediction is [Approved](MATCH_SYNC.md#movement-display-recommendation);
Clock alignment has an [Approved policy](#browser-clock-alignment-recommendation).
Catch-up/overload is separately [Approved in TIMING.md](TIMING.md#approved-server-catch-up-and-overload). This policy does not approve a 60-message-per-
second network stream or silently discard unsimulated time during a server stall.
Replay still captures normalized authoritative updates and uses its own playback
clock; it does not depend on live server scheduling.

**Owners:** Qasim for fixed-step gameplay; Hussain for the server driver
and room scheduling; Bader for display/replay separation. **Reviewers:** All three.
**Dependencies:** Approved rule order/clocks/movement delivery, agreed input ordering,
catch-up policy, setup, and shared module signatures.

**Acceptance when implemented; checks pending:** Check equivalent movement at
different browser frame rates, 60-step/one-second progress, fuse/flame/protection
boundaries, chains and simultaneous outcomes, stale-input expiry, one driver with
cleanup across rematches, and delayed callbacks without oversized movement.
Measure median/p95 step work and scheduling delay during four-player explosions,
chat, replay capture, and multiple rooms; separately profile browser frames for R14.

### Approved server catch-up and overload

**Approved:** Bader, 2026-10-10. **Decision status:** Approved.
**Implementation status:** The five-step batches, rotating rooms, 5 ms budget and
1,000 ms cap are shared by live combat and the movement adapter. See the
[implementation record](#live-combat-scheduler-implementation).

**Approved policy:** Retain a bounded backlog and drain it in small batches. Use
at most **five fixed steps per active room per scheduler pass**, with a **5 ms
total simulation-work budget per pass** across rooms, then yield to the Node
event loop. Revisit pending work after yielding rather than waiting for the next
normal step deadline. Keep up to **1,000 ms of pending server elapsed time** per
room, plus its fractional remainder below one step. These are Approved initial
limits; profiling and capacity verification remain pending.

**Reason for retaining pending work:** Work-batch limits leave time for other
server work; the emergency backlog cap bounds accumulated debt. Reaching a batch
limit preserves recoverable work for the next pass. This supersedes the earlier
per-pass discard draft and preserves the Approved step/clock/input/departure rules.

| Situation | Approved behavior |
| --- | --- |
| Ordinary operation | Accumulate supplied monotonic elapsed time per active room. Run due fixed steps once and preserve pending intervals/fractional remainder. Every executed step runs the entire Approved gameplay order |
| Temporary delay | Keep missed intervals in order and drain them over bounded passes. Reaching five steps or the work budget alone never discards the remaining backlog |
| Fair scheduling | Use one server-owned driver with rotating room order and one step per due room per round. Permit at most five rounds/pass; check the shared work budget between steps, yield, then revisit pending work. A single step cannot be interrupted; profile overruns and limit room capacity separately |
| Emergency cap | If complete pending intervals exceed 1,000 ms, discard only the oldest excess complete intervals and retain the most recent bounded backlog plus fractional remainder. Discarded elapsed time never advances logical match time, positions, or gameplay deadlines. Record cap activations and discarded duration |
| New or expired input | Retain server receipt time and processing order with accepted intentions. New movement/bomb intentions apply only to a pending interval starting at or after receipt, or the next future interval; never backdate them into missed work. Clear held input expired as of current server time before catch-up; draining old work cannot restore it. Respect expiry inside each executed interval; fresh input never travels through discarded time |
| Departures | Process known Leave/detected departure once at the next eligible gameplay step, ahead of participant intentions under Approved rule order. Do not replay a departed player's input across catch-up steps |
| Match finishes | Stop further steps for that match immediately after its final outcome. Freeze tick/match time and clear its remaining backlog; continuing session maintenance cannot revive gameplay |

**Player-visible tradeoff:** A temporary stall causes a freeze while the server
cannot run, followed by recovery as missed steps are processed. Visual changes
may arrive close together; display smoothing remains separate work. When the
emergency cap discards elapsed time, gameplay can permanently fall behind real
time. Bombs/flames/protection retain their Approved logical durations. All players
share the same match. Recovery does not restore an active identity or change an
existing server-owned multiplayer pause.

For example, with no previous remainder, a 500 ms stall makes 30 steps due.
Process up to five per pass, yield, and retain the rest. Six passes can process
the original 30 if the work budget allows, before accounting for newly elapsed
time. A 2,000 ms stall instead exceeds the Approved cap: discard the oldest 60
steps' worth (1,000 ms), retain the most recent 60, and drain them in batches.
These are supplied-time fixture examples, not measured recovery guarantees.

**Independent session time:** Lobby/countdown, chat refill, rematch reservations,
and results cleanup still use server-process time and apply due transitions before
admission. Do not extend them while match backlog drains. A match started after
a delayed countdown begins at match time 0 with no pre-start debt. Heartbeat
follows its Approved prolonged-stall re-probe rule. Neither yielding nor cap
activation renews stale movement input or creates a false disconnect.

Capture required authoritative transitions from every executed step with logical
match time/order; do not omit intermediate effects/results from a catch-up batch.
Never invent transitions for discarded intervals. Live publication/transition
schemas and replay budgets remain separate decisions; replay reproduces logical
gameplay timing rather than real server pauses.

**Reason/impact:** Small batches leave opportunities for networking and other rooms;
a separate backlog cap prevents unlimited debt while preserving recoverable work.
[Fix Your Timestep!](https://gafferongames.com/post/fix_your_timestep/) describes
fixed steps and limits to avoid a self-amplifying catch-up loop.
[Unity's documented time handling](https://docs.unity.com/en-us/engine/6000.5/manual/scripting/managing-time-and-frame-rate/time-handling-variations)
shows an engine that limits simulated elapsed time and accepts slowdown. These
sources support the general techniques, not our exact server thresholds or a
universal multiplayer policy. Retaining a backlog for short stalls is this
project's Approved policy. Persistent budget overruns/cap activation are
failed capacity/performance checks; room admission limits and overload feedback
remain Open and must be settled before deployment.

**Owners:** Hussain for driver/time mapping and fair scheduling; Qasim
for fixed-step rules/input expiry; Bader for display/replay verification.
**Reviewers:** All three. **Dependencies:** Approved clocks/step interval/rule order,
agreed input ordering, transition publication, setup, and measured room capacity.

**Acceptance when implemented; checks pending:** Supplied-time fixtures cover
normal operation, three-step catch-up, five-step batching, partial work-budget
completion with retained debt, the 1,000 ms backlog cap, fractional remainder,
and sustained overload with fair scheduling. Verify receipt-time input placement,
stale-input expiry, idempotent departures, final-outcome freeze, session deadlines,
heartbeat re-probing, and complete replay transitions. Profile per-step/pass work,
event-loop delay, recovery time, cap activations, discarded intervals, and cleanup
across four-player matches/multiple rooms before adopting numeric limits as verified.

### Live combat scheduler implementation

Phase 3 replaces each live match's repeating timer with one server-owned
driver. The driver wakes at the earliest indexed wall deadline and yields to
the event loop before another catch-up pass. It starts a clean wall timeline
when the initial match snapshot is published. When the emergency cap applies,
the skipped whole intervals move only the wall cursor. Every executed step
advances the authoritative tick by one and resolves combat player contact for
that individual interval. Routine publications continue every
third executed step, and important changes and final outcomes publish at the
step that resolves them. [Scheduler](../../src/server/fixed-step.ts) ·
[Live integration](../../src/server/orchestrator.ts)

Movement and bomb intentions keep their WebSocket handler receipt time and
apply when the current wall interval begins at or after that time. A held
direction uses the receipt expiry of its own applied intention. Before draining
missed work, combat clears expired control; an ordinary step can end movement
partway through its interval at the expiry boundary. Final results retire the
active match state and its input queue. Since 2026-12-24 (Proposed) a departure drops
the player's queued intentions and a bot takes over the character, instead of a
forfeit. A closed connection holds its seat for 30 s on the session clock first, and
finished rooms no longer expire. [Rule integration](../../src/game/match.ts) ·
[Post-match policy](../product/POST_MATCH.md#approved-finished-room-lifetime-and-replay-integration)

The live `draft-1` combat engine has historically published logical time as
`Math.round(tick * (1000 / 60))`, including its logical deadline arithmetic,
and started its publication sequence at 1. This implementation preserves those
values for the existing replay and live contracts. The approved timing policy
describes fractional logical timestamps and the approved publication policy
describes an initial sequence of 0. The C5 adapter uses those representations.
The live wall scheduler uses the unrounded step interval. A combat timestamp
or sequence migration remains separate work. [Publication policy](MATCH_SYNC.md#network-publication-recommendation)

The supplied-clock tests check ordered catch-up, clipping/expiry, simultaneous
detonations, a two-room overload and disconnect, the timeout boundary, and
shutdown. The timing probe reports step work, event-loop delay, transport
cadence, process CPU, pending steps and cap activations. One discarded step in
normal configuration corresponds to `1000 / 60` ms of wall debt. The probe
shares one process across the server and loopback peers. Its CPU includes peer
work and any deliberate stall. The measured production/browser acceptance and
remaining network checks are recorded separately. [Timing tests](../../tests/server/orchestrator-timing.test.ts) ·
[Probe](../../scripts/perf/server-timing.mjs)

### Approved heartbeat and disconnect detection

**Approved:** Bader, 2026-10-10. **Decision status:** Approved.
**Implementation status:** Connected to the live `/ws` orchestrator on 2026-12-23; cross-machine and browser checks pending.

**Approved policy:** Let the authoritative server detect lost connections using
WebSocket control-frame ping/pong. Probe every **5,000 ms** while no probe is
outstanding, and allow **10,000 ms** for a matching pong. Process a known socket
closure or terminal transport failure immediately; do not wait for heartbeat
expiry when departure is already known. These are Approved initial project tuning
values; real-network timing verification remains pending.

The [ws broken-connection guide](https://github.com/websockets/ws#how-to-detect-and-close-broken-connections)
uses server ping/pong checks to detect links that disappear without an observed
close. Pong responses are handled by the WebSocket implementation. The
[browser WebSocket standard](https://websockets.spec.whatwg.org/#ping-and-pong-frames)
does not expose these control frames to application JavaScript. Use native browser
WebSocket; no Rel3c action or new JSON heartbeat event is needed for this probe.
Our timing and lifecycle choices below are Approved project policy. Matching a
probe token follows the [WebSocket pong rule](https://www.rfc-editor.org/rfc/rfc6455.html#section-5.5.3)
that the response carries the ping's application data; the token remains transport
metadata rather than a recorded gameplay input.

| Choice | Approved behavior |
| --- | --- |
| Scope | Probe every open server connection, including idle waiting/results and temporarily unjoined healthy sessions; movement or chat activity is not required to remain connected |
| Scheduling | Send the first probe after the connection opens. After a matching pong, schedule the next probe 5,000 ms later. Keep at most one outstanding probe per connection |
| Probe/response | Include a small per-connection probe token and accept only a pong matching that outstanding probe. Unsolicited, duplicate, or older pongs cannot clear another probe; ordinary application messages do not substitute for its response |
| Deadline | Use supplied monotonic server time, in milliseconds. A matching pong processed strictly before `sentAtMs + 10000` succeeds; an unanswered probe at or after that boundary times out. Apply due detection before accepting further input from the expired connection |
| Silent loss | On timeout, mark the connection departed, stop accepting its intentions, terminate the socket, and apply departure once. Under normal scheduling, silent loss is typically detected about 10–15 seconds after it occurs, depending on probe timing |
| Known departure | Explicit Leave, socket close, or terminal failure enters the same idempotent departure path immediately; heartbeat expiry plus a later close never counts twice |
| Server stalls | If heartbeat maintenance itself has not run for at least 10,000 ms, treat expired probe timers as inconclusive after the stall. Re-probe still-open connections with new tokens and a full response window rather than forfeiting every player solely because server processing paused. Known closures still count immediately |
| Cleanup | Use one server-owned maintenance driver and bounded per-connection probe/deadline data; remove records on departure and dispose the driver when the server shuts down |

**Player-visible effects:** Waiting/countdown departures release membership/name
claims and transfer Host under existing policies; falling below two cancels the
countdown. Active-match detection clears input and forfeits immediately under
GAME_RULES.md section 5. Apply all departures in the approved rule/outcome order;
remaining players see the authoritative departure/outcome. Release results/rematch
eligibility under existing cleanup policies while preserving local results/replay.
Do not alter placed-bomb behavior or rematch deadlines.

The heartbeat response window is a detection delay, not a reconnect/resume period.
The Approved manual recovery policy still uses new UUIDs and ordinary admission
on fresh connections. A late pong never revives a departed identity or restores
an active participant; a duplicate-name conflict before old membership is released
still follows Approved conflict feedback.

Keep connection detection separate from held movement input. An open healthy
socket does not prove a movement key remains held; resend frequency and the
stale-input stop timeout follow the separately Approved
[movement-delivery policy](#approved-movement-delivery). Pausing
input, chat focus, replay viewing, or a hidden page alone is not a server departure.
A browser sees recovery UI when it observes connection loss; native ping frames
provide no browser-JavaScript notification, so this policy does not promise an
identical client notification deadline during a silent network outage. Any live
update watchdog remains Open; server catch-up/overload is separately Approved.

Network ping/pong and socket effects remain outside deterministic Rel3c actions
and recorded match state. Feed one normalized server-detected departure with its
authoritative processing order/time into room/game handling; replay records the
resulting authoritative updates, not socket objects or heartbeat frames.

**Reason/impact:** Responsive connections can remain idle without being mistaken
for lost players; abandoned seats and active participants eventually clear even
without a clean close. The ten-second response budget tolerates ordinary delay
while limiting silent-loss retention. Server stalls and suspended clients can
extend or affect detection, so qualify the timing under representative workloads.

**Owner:** Hussain for transport/detection; Qasim reviews normalized
departures and outcome order; Bader reviews recovery UI/replay. **Reviewers:** All
three. **Dependencies:** Pinned ws version/setup, supplied server-clock convention,
serialized membership/rule processing, approved departure/recovery policies, and
agreed notification/error schemas. None of the browser or transport checks has run.

**Acceptance when implemented; checks pending:**

- Idle/chat-focused/results connections keep answering probes without application
  input. Verify native browser response in Chrome and Firefox, including hidden tabs.
- Supplied-time fixtures accept a matching pong before the deadline and expire at
  the deadline; duplicate/old pongs cannot revive expiry or clear a new probe.
- Simulate a silent connection blackhole separately from a clean close. Under
  normal scheduling, observe the Approved initial detection window; clean Leave/close
  releases membership immediately, and timeout plus close produces one departure.
- Verify timer cleanup, bounded probe records, and independent room isolation.
  An intentional server-maintenance stall re-probes rather than mass-forfeiting
  responsive peers; genuinely unresponsive connections expire after the fresh window.
- Detection transfers Host, releases claims/reservations, cancels countdown when
  required, and submits active forfeiture exactly once; simultaneous final departures
  follow the approved winner/draw order. Late input/pong never restores membership.
- Cross-machine four-player checks exercise delay, connection loss, and demanding
  explosions/chat/replay; record response latency, maintenance delay, detection
  time, and false departures before adopting these values as verified tuning.
