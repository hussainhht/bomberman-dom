# Post-match flow

**Updated:** 2026-10-10.

**2026-10-27 implementation update:** The existing rematch API now has a validated,
deduplicated WebSocket request/result path, correlated client transfer, expiry
notification and lifecycle tests using supplied authoritative final-state
fixtures. Heartbeat and session cleanup are implemented. The full production
rules engine and Bader's results/replay UI remain dependencies. The scoped wire
fields are not newly Approved schemas. See [the handoff](../technical/HUSSAIN_NETWORKING.md)
and final report (removed; see HUSSAIN_NETWORKING.md); original “Not started”
labels below belong to the decision records, not current network implementation.
**Decision status:** Mixed — Approved post-match policies, including shared rematch,
replay, Leave, transition/reset, and finished-room cleanup/integration;
Provisional lobby timing; Approved manual recovery/automatic-resume deferral;
Approved heartbeat/disconnect detection; Open remaining protocol schemas.
**Implementation status:** Server/API membership, reserved-seat/nickname transfer,
and claim cleanup implemented/checked for the user-authorized C1 task on
2026-10-12; see [the check record](../technical/ARCHITECTURE.md#membership-and-rematch-nickname-claims-check).
Rematch API creation now also inherits visibility and allocates a live-unique code
distinct from the source, with Host/timing admission semantics; see
[lobby admission checks](../technical/LOBBY_ADMISSION_CHECKS.md). The current
[fullscreen results and replay record](../technical/FULLSCREEN_ARENA.md) covers
live integration and browser checks. Remaining wire schemas retain their Open status.
Use the [decision status guide](../planning/OPEN_DECISIONS.md#decision-status-guide) for labels.
Approved outcome, room-assignment, and
basic replay rules remain in [GAME_RULES.md](GAME_RULES.md) and
[PROJECT_PLAN.md](../planning/PROJECT_PLAN.md#8-replay-scope-and-checks).

**2026-12-24, Proposed:** Requested by Hussain, implemented, awaiting Bader.
A finished room no longer expires after 60 s. It stays open, with chat and Play
Again, until its last person leaves. **Leave** returns to the start screen and keeps
the connection, so the [room list](LOBBIES.md#room-list-and-join-requests) shows at
once. A refresh on the results brings the board back. There is always
[one winner](GAME_RULES.md#13-proposed-update-2026-12-24). The 60 s reservation for the
rematch room is unchanged.

## Approved direction

- **Approved — Bader, 2026-10-10:** Play again should keep returning players
  together in the same lobby rather than split them through general matchmaking.
- **Approved — Bader, 2026-10-10:** The [shared rematch lobby policy](#approved-shared-rematch-lobby-policy)
  below settles new-room creation, participant eligibility/reservations,
  visibility inheritance, lobby timing, and the explicit unavailable-room fallback.
- **Approved — Bader, 2026-10-10:** The [room transition and reset policy](#approved-room-transition-and-reset)
  below settles membership transfer, same-connection identity/nickname retention,
  pending/failed admission behavior, and fresh match state while preserving replay.
- **Approved — Bader, 2026-10-10:** The [finished-room lifetime and replay integration policy](#approved-finished-room-lifetime-and-replay-integration)
  below settles 60-second/empty-room deletion, expiry notification, server resource
  cleanup, rematch-reference lifetime, local results/replay continuity, and the
  results-screen connection-loss fallback.
- **Approved — Bader's existing replay scope:** Watch the latest completed match
  in this browser session, Play/Pause, Restart, and Back to results, without a
  live server.
- **Approved — Bader, 2026-10-10:** Leave releases any room membership, closes
  the session connection, and returns to nickname entry with the previous name
  prefilled. Preserve the local completed-match recording for this browser session.
  This is the post-match Leave control; active-match forfeiture rules are unchanged.

**Leave reason and impact:** Players can exit the completed match without retyping
their name or losing their local replay. Dispose the exited screen/session's input,
chat subscriptions, and connection resources; retain the nickname and recording
outside that session. Implementation and browser/lifecycle checks remain pending.

The shared rematch policy is Approved, including its 60-second reservation window.
Room-transfer transactions, same-connection identity/nickname retention, reset,
admission failure handling, finished-room resource cleanup, results/replay
integration, and the results-screen connection-loss fallback are also Approved.
Finished-room expiry and unclaimed rematch reservations use the same 60-second
deadline. [Manual recovery](LOBBIES.md#approved-connection-recovery) is Approved,
including waiting-lobby fresh joins; automatic reconnect/session restoration is deferred.
Payloads and request identifiers are **Open**. Fresh codes for each rematch are
**Approved** in the [code policy](LOBBIES.md#approved-code-policy); invite links are
outside initial scope. Host assignment/transfer and map-choice authority are
Approved in [LOBBIES.md](LOBBIES.md#approved-host-controls). GAME_RULES.md section 9
also approves initial map defaults and the countdown-start map-change lock.

**Ownership:** Bader coordinates results/replay presentation; Hussain
implements room transitions and cleanup; Qasim supplies the authoritative final
match state. All three review integration. Coding assignments are Approved.
Dependencies are final-state delivery, agreed join/leave acknowledgements and
errors, match/update identifiers, and the replay capture-completeness contract.

## Player experience and decision status

The live client plays the [victory scene](GAME_MODES.md#victory-scene), then shows
the server's [ranking](GAME_MODES.md#ranking) (both Proposed, 2026-12-24). Watch
Replay becomes available after
the local capture worker finishes. Play Again and Leave Room can run during
preparation. Finished-room expiry releases the online room and chat while keeping
the local results and replay accessible. [Fullscreen arena implementation and
checks](../technical/FULLSCREEN_ARENA.md)

When the server ends a match, show the winner or draw and each participant's final
lives. Under the [Approved five-minute limit](GAME_RULES.md#approved-five-minute-match-limit),
multiple survivors at expiry see **Draw — time expired**, with their actual
remaining lives; a final-step sole survivor still wins. Freeze that outcome, stop
gameplay input, and clear held keys. Elimination
alone does not open results while other players are still competing.

| Control | Decision status | Behavior |
| --- | --- | --- |
| Play again | Approved shared lobby and transition/reset policies | The first request creates the shared rematch lobby; subsequent returning players join it. Retain nickname, healthy connection, and its player UUID; confirm admission before switching screens and reset live state for the next match |
| Watch replay | Approved scope | Open the separate local replay view when this match's recording is complete and compatible. Offer Play/Pause, Restart, and Back to results |
| Leave | Approved — Bader, 2026-10-10 | Release membership, close the session connection, and return to nickname entry with the previous name prefilled. Preserve the local completed-match recording |

Each player chooses independently, but Play again keeps returning opponents
together. Staying on results or watching a replay does not mark the player ready
or move them into a lobby. Show how many former participants have chosen to
return and whether the shared lobby is still accepting them.

**Reason:** A player choosing Play again should be able to continue with the
people they just played. Sending each person through general matchmaking could
split that group. This revises the earlier proposal and adds a dedicated rematch
destination; ordinary new arrivals still use the approved automatic assignment.

## Approved shared rematch lobby policy

**Decision status:** Approved by Bader on 2026-10-10.
**Implementation status:** Not started; verification pending.
The start/countdown timings remain Provisional under GAME_RULES.md section 1;
this approval adopts them for rematches without resolving evaluator clarification.

Create one new room for the completed match's rematch, rather than reopening the
finished room. Its initial admission is reserved for participants still connected
to the finished room at match end, including eliminated players. The server owns
the destination and eligible identities; clients cannot nominate another room or
player. Leaving or losing the connection releases eligibility; reconnect recovery
remains a separate open decision.

Until 60,000 ms after match end, reserve places for eligible players
who are still deciding or watching replay. Ordinary matchmaking cannot fill those
places. Once everyone has either joined or left, or that deadline expires, any
unused capacity becomes available to ordinary matchmaking if the rematch room
is public and still waiting/counting down. Inherit the previous
room's public/private visibility under the [lobby discovery decision](LOBBIES.md).
A private rematch remains code-only when reservations end. Display its code,
but code entry must still respect reserved seats. Its existing timers are not reset.

Use the provisional lobby timing unchanged: the first returning player waits;
the second starts the 20-second wait; four arrivals start the ten-second countdown
sooner. At the end of the wait, two/three players begin the ten-second countdown.
Players returning from replay can join the same lobby until its countdown ends.
This does not wait indefinitely for someone still watching replay. A sole returning
player in a public rematch can acquire new opponents after the reserved period
ends; a private rematch continues waiting for invited players.

If the rematch has already started, explain that clearly and offer **Find a new
game** through normal assignment. Do not silently send Play again to a different
room. If the reserved period has expired but the rematch still has an eligible
free slot, a remaining connected former participant may request that destination;
if it is unavailable, use the same explicit fallback. Expired results must no
longer promise reserved seats.

## Approved room transition and reset

**Decision status:** Approved by Bader on 2026-10-10.
**Implementation status:** Not started; verification pending.
**Reason and impact:** Transfer each player once, preserve their session identity,
and start fresh gameplay without losing the completed result/replay. Coordinate
server admission with client confirmation/reset before integration.

Reuse a healthy session connection for Play again. Retain the nickname and the
server-issued player UUID while that same connection remains alive; the shared
rematch room and new match have their own identities. This approves identity
retention on the existing connection. The
[Approved internal identity lifecycle](../technical/CONVENTIONS.md#approved-internal-player-identity-lifecycle)
also gives a fresh manual join on a new connection a new UUID. Approved manual
recovery in LOBBIES.md defers automatic reconnect/session restoration.

The server processes due room deadlines before admitting to the shared destination.
Creating/finding that destination and transferring membership are one operation:
validate admission, then remove the old membership and admit to the rematch room.
Concurrent first requests must create only one destination. A connection belongs
to at most one room; reserving eligibility is not another room membership.
If admission fails, preserve the old membership when its results room still
exists; otherwise remain unjoined. Show the failure on the retained results screen
and let the player retry. Do not enter a waiting screen before server confirmation.

Disable Play again while the request is pending. Duplicate requests must return
the same admission rather than move the player twice. Request identifiers,
acknowledgement fields, and handling of uncertain delivery still need agreement
in [INTERFACES.md](../technical/INTERFACES.md); do not automatically retry an uncertain request.

After successful admission, clear the previous room's chat, input, subscriptions,
and live match state. Retain the completed result and recording separately until
the next match finishes. New-match data initializes three lives, base speed,
initial bomb capacity/range, and a fresh map/entities according to approved rules.
No previous bombs, upgrades, held keys, or late updates may affect the new match.

## Approved finished-room lifetime and replay integration

**Decision status:** Approved by Bader on 2026-10-10.
**Implementation status:** Not started; verification pending.
**Reason and impact:** Bound server retention after a match while allowing players
to keep reviewing results/replay locally. Server cleanup must not delete the
browser recording or force screen navigation; verify both lifetimes independently.

Release all remaining results memberships and delete the finished
room **60,000 ms after match end**, or earlier when empty. Use server time; visits,
chat, and replay do not extend the deadline. Stop simulation and gameplay timers
at match end, while retaining only data needed for results and room delivery until
cleanup. Cleanup releases retained state/history/subscriptions and room timers.
This one-minute window is an initial product choice, not a measured requirement.

Notify connected members when the room expires. Keep their connection available
for a later admission request, but remove room access. Release unclaimed rematch
reservations and retain only a bounded reference to the destination while that
rematch room exists, so later requests can check whether it is still joinable.
Delete that reference with the destination; it never grants active-match access.
An empty rematch lobby is deleted, clearing its reference; if the original results
room still exists, a subsequent eligible request can create a new shared destination.
Their local results stay visible; expiry never forces navigation or deletes the
browser's recording.
Under the [Approved room chat rules](GAME_RULES.md#approved-room-chat-rules),
results chat lasts only while membership exists and closes on expiry. A rematch
uses its new room's history; failed transfer preserves existing room/chat.

Replay reads only the local recording and works without a live server. It sends
no gameplay/join requests. Returning to results shows the same completed outcome,
even if the old room has expired. Incomplete or incompatible captures show an
explanation instead of an enabled Watch replay button under the Approved policy.
The revised [Proposed capture recommendation](../technical/REPLAY.md#replay-capture-limits-recommendation)
would add **Watch recorded portion** only for a valid contiguous prefix from match
start stopped by resource limits, labelled with its captured duration and ending
at its actual captured state. This exception awaits approval; missing history,
incompatibility, and capture failures retain unavailable handling. It adds no
storage, seeking, speed controls, or replay library.

On connection loss, retain the local result/replay, explain that the connection
ended, and offer a return to nickname entry to join through a fresh connection.
This is the Approved results-screen fallback. LOBBIES.md's Approved manual recovery
also covers waiting/countdown and initial connection failures with nickname/code
drafts retained and explicit fresh admission. Automatic reconnect/session
restoration is deferred; no active-match recovery is introduced.

## Planned acceptance checks

These checks are requirements for future implementation, not tests already run:

- Separate clients show the same winner/draw and final lives; results stay fixed
  after match end, and gameplay input has no effect there. Include five-minute
  time-expired draws with multiple survivors, final-step winners, and offline
  replay preserving the actual end time/reason/lives.
- Simultaneous Play again requests create one rematch lobby. Returning players
  join it together; ordinary arrivals cannot take seats reserved for the group.
- A player can watch replay and then join the shared lobby before its countdown
  ends. Two/three/four-player timing and departures follow the provisional policy.
- Declining players release reservations; expiry opens unused public capacity
  without resetting timers. Private rematches stay code-only; code entry cannot
  take another returning player's reservation.
- Started/full/deleted destinations produce clear feedback and an explicit
  Find a new game option. No participant has two room memberships.
- Repeated clicks, duplicate delivery, failed admission, and room expiry during
  admission leave consistent membership and clear feedback.
- A new match starts with fresh lives/upgrades/map/entities and fresh key input.
  Delayed old-room/match messages do not alter its state or chat.
- Cleanup at 60,000 ms, and early empty-room cleanup, release server resources
  without deleting local results/replay or forcing navigation.
- Watch, pause, restart, and return work after room expiry and with the server
  offline. Unavailable captures are explained; replay never sends game inputs.
- Results connection loss preserves the local result/recording and offers nickname
  entry for a fresh join, without automatic admission or active-match recovery.
- Expired results release room/chat access while a healthy connection remains
  usable. Rematch references disappear with deleted destinations; late requests
  show the explicit unavailable-room fallback rather than revive an old match.
- Leave releases membership and closes the session connection, including after
  the old room has expired. Nickname entry is prefilled and the local recording
  is preserved. Repeated match/replay/leave cycles clean up handlers, timers, views,
  and bounded histories in Chrome
  and Firefox. Verify real integration with two and four separate clients.
