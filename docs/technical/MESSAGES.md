# Message contracts and state examples

**Decision status:** Mixed — request outcome responses Approved; other per-event/entity
schemas remain Proposed/Open. Common conventions and gameplay choices are separately Approved.
**Implementation status:** Event schemas and transport dispatch not started.
**Maintainer:** Bader. **Reviewers:** Qasim and Hussain.

Read each section's status. Most examples explain candidate field shapes; the
complete protocol is not ready for implementation.
Read [CONVENTIONS.md](CONVENTIONS.md) for Approved envelope/IDs/coordinates,
[TIMING.md](TIMING.md) for timing, and [MATCH_SYNC.md](MATCH_SYNC.md) for ordering.
Agree required/optional fields, allowed direction/phase, unknown-field policy,
and outcomes before adding an event validator. [CONTRACT_CHECKS.md](CONTRACT_CHECKS.md#event-schema-handoff)
records the implementation handoff. A fixture is never a new gameplay decision.
The [Approved shared-validator strategy](INTERFACES.md#message-validation-strategy-recommendation)
selects one TypeScript event registry, supported-field checks, normalized data,
and separate server authorization. It retains Approved harmless-extra-field
compatibility; exact event fields and entity schemas still await approval.

Contents:

- [Approved request outcome responses](#request-outcome-response-recommendation)
- [Lobby admission request recommendation](#lobby-admission-request-recommendation)
- [3. Browser requests](#3-browser-requests)
- [Join and chat](#join-and-chat)
- [Leaving](#leaving)
- [Movement and placing a bomb](#movement-and-placing-a-bomb)
- [4. Server messages for joining, waiting, and chat](#4-server-messages-for-joining-waiting-and-chat)
- [5. Initial match and authoritative updates](#5-initial-match-and-authoritative-updates)

<a id="request-outcome-response-recommendation"></a>

## Approved request outcome responses

**Prepared:** 2026-10-11, following approval of the browser connection/screen contract.
**Approved by Bader:** 2026-10-11. **Decision status:** Approved.
**Implementation status:** Not started; no events, validators, or dispatch added.

**Approved decision:** Use one private `request:result` message for the final outcome
of an admitted request that requires explicit outcome feedback. Use `system:error`
for protocol failures that are not a final disposition of an admitted operation.
Both names and the common response fields/codes below are Approved.
Sending bytes or receiving a request is not
proof that its operation succeeded.

| Approved field/boundary | Contract |
| --- | --- |
| Direction and recipient | Server → requesting connection only. Clients cannot send either event. Accept results only for requests belonging to the current connection; their original room/match context determines which operation may settle |
| Common envelope | Required `protocolVersion: 1`, `type`, and object `payload`, using the Approved encoding/version policy |
| Result correlation | `request:result` requires top-level `requestId` in the Approved canonical `req_N` format; no null, coercion, or replacement ID |
| Accepted result | Required `payload.status: "accepted"` and object `payload.data`. The event's approved success schema validates data; `{}` is allowed only when that event has no success fields. Reject contradictory supported failure fields |
| Rejected result | Required `payload.status: "rejected"`, `payload.code`, and `payload.message`. Code is an approved value for that request; message is nonempty plain text rendered as text. Reject contradictory supported success data |
| Protocol error | `system:error` requires top-level `requestId` as a canonical req_N when safely identifiable, otherwise explicit null. Required payload fields are code and nonempty plain-text message; no status or success data |
| Additional fields | Preserve Approved harmless-addition compatibility. Copy only supported validated fields, including event-specific success data; never apply arbitrary data objects directly to application state |
| Ordering/replay | These private responses consume neither room revision nor shared match publication seq. Keep outcome/correlation feedback outside recorded match state; authoritative updates still own positions/lives/entities/outcome |

Examples of the Approved response wrapper:

```json
{
  "protocolVersion": 1,
  "type": "request:result",
  "requestId": "req_4",
  "payload": { "status": "accepted", "data": {} }
}
```

```json
{
  "protocolVersion": 1,
  "type": "request:result",
  "requestId": "req_4",
  "payload": {
    "status": "rejected",
    "code": "REQUEST_LIMIT_REACHED",
    "message": "The server has too many unfinished requests for this connection."
  }
}
```

The empty success data illustrates the response wrapper only; it does not approve
a bomb/join/chat success schema. Exact membership/player metadata, accepted chat
references, gameplay result data, and feature-specific rejection codes remain
separate per-event decisions. A join result with later-approved membership data
would replace the older `player:joined` candidate below, rather than adding a
second acknowledgement for the same operation.

**Approved common codes:** Final rejected results may use `INVALID_REQUEST`,
`UNKNOWN_EVENT`, `WRONG_DIRECTION`, `FORBIDDEN_AUTHORITY`, or
`REQUEST_LIMIT_REACHED` for their corresponding validated/admitted failures.
Protocol errors may use `INVALID_MESSAGE`, `UNSUPPORTED_VERSION`,
`REQUEST_ID_CONFLICT`, or `RESULT_UNAVAILABLE`. Domain-specific codes require
their event's approval. Unsupported versions retain the Approved refresh notice;
the server's error envelope uses its supported version 1.

**Settlement and duplicate behavior:** Finalize only after the server knows the
operation's authoritative disposition. Join/chat results follow committed session
changes; queued gameplay outcomes follow completed rule processing. Emit no
"accepted" response merely for receipt, registration, or queuing. Preserve the
Approved separate movement admission/settled-watermark contract; whether a
particular movement message also needs explicit outcome feedback remains part of
its event schema. This approval adds no acknowledgement requirement to every
100-ms movement refresh.

Register supported, well-formed envelope/request IDs before event validation.
Event rejection and pending-capacity rejection settle once and consume the ID,
as already Approved. Matching completed duplicates can receive the same cached
result; pending duplicates attach without another operation or a provisional
success response. Changed-content ID reuse produces `REQUEST_ID_CONFLICT`
without overwriting or settling the original operation. An evicted result
produces `RESULT_UNAVAILABLE` where feedback is supported; it never claims the
original operation failed and never permits executing it again.

A protocol error is separate from an original final outcome; in particular,
conflict/unavailable notices cannot replace a retained accepted result or turn a
pending original into a rejected operation. Malformed envelopes/IDs produce no
admitted gameplay work. Responses from old connections, unrelated IDs, or retired
room/match UI contexts cannot change current screens. An accepted result settles
the request, but its metadata cannot replace the separately validated room/match
stream. Lost responses/closed sockets retain the Approved uncertain-outcome and
manual-recovery flow; never automatically resend join/chat/bomb/transfer requests.
Ordinary errors add no disconnect/forfeit threshold. The 1009 oversize closure,
completed-cache/pending-count limits, and remaining byte/rate/queue budgets retain
their separate statuses.

**Reason/impact:** One correlated final response lets the UI distinguish a sent
command from a server decision and lets duplicate handling return a stable outcome.
Separating protocol errors avoids falsely rejecting an operation whose original
result is pending or no longer available. This approves common response fields/events;
it does not approve unfinished requests, entity schemas, or success data.
**Owner:** Hussain for server/client request adapters; Bader for UI feedback;
Qasim for gameplay dispositions. **Reviewers:** All three.
**Dependencies:** Approved request registration/retention, browser interfaces,
shared validation, per-event phases/data/codes, and outstanding resource policies.

**Acceptance when implemented; checks pending:** Shared fixtures cover both final
branches, protocol errors/null correlation, missing/wrong types, contradictory
fields, unknown codes, harmless extras, wrong direction, and unvalidated success
data. Verify no receipt-as-success, one mutation/result per request, stable cached
duplicates, retained original status after conflicting reuse, truthful expired-result
feedback, capacity rejection without dispatch, and ignored old-session/context
delivery. Test real join/chat/bomb feedback with separate clients and preserved
drafts; verify no automatic resend or response entry in match replay.

## Lobby admission request recommendation

**Prepared:** 2026-10-11, after approval of common request outcomes.
**Decision status:** Proposed; awaiting Bader's approval.
**Implementation status:** Not started; validators/admission/browser checks pending.

**Recommendation:** Use the existing `player:join` event for all three Approved
entry options. Its mode selects Quick play, private lobby creation, or explicit
code admission. Return admission metadata through the Approved `request:result`
wrapper; add no `player:joined` event.

| Proposed field/boundary | Contract |
| --- | --- |
| Envelope/direction | Browser → server; require protocolVersion 1, type player:join, canonical top-level requestId, and object payload |
| Nickname | Required payload.nickname string. Apply the Approved NFC/whitespace, character, 1–16 grapheme/96-byte, and room-local uniqueness policies on the server; preserve the entered draft on rejection |
| Mode | Required payload.mode: quick_play, create_lobby, or code. Missing/unknown modes are invalid; do not silently default to Quick play |
| Code | Required payload.code string only for code mode. Normalize trim/ASCII uppercase and require six letters from the Approved alphabet. Reject a code field with another mode, rather than silently ignoring an explicit destination |
| Authority | Reject sender playerId, roomId, matchId, characterId, host/visibility/map/position/lives/outcome claims at the envelope or direct payload locations. A code is a lookup target; it cannot establish membership or identity. Harmless additive fields remain ignorable under the Approved validation strategy |
| New admission | Apply due deadlines first, then perform authoritative room selection, capacity/reservation/name checks and membership commitment atomically. Quick play uses the oldest eligible public room or creates one; create_lobby creates a private room; code mode admits only to its eligible named target |
| Accepted data | Required request:result payload.data fields: playerId, roomId, roomCode, nickname, characterId. Use connection-owned server UUID, room UUID, canonical six-letter code, accepted nickname spelling, and an Approved available character ID. No client identity override or numeric player badge |
| Rejection | Use the Approved rejected result wrapper with an allowed common or join-specific code and readable message. No failed join creates a member, empty room, or timer; explicit-code failures never reroute |

Examples of the Proposed requests:

```json
{
  "protocolVersion": 1,
  "type": "player:join",
  "requestId": "req_1",
  "payload": { "nickname": "Bader", "mode": "quick_play" }
}
```

```json
{
  "protocolVersion": 1,
  "type": "player:join",
  "requestId": "req_2",
  "payload": { "nickname": "Qasim", "mode": "code", "code": "KQMPTR" }
}
```

Create lobby uses the same wrapper with mode `create_lobby` and no code field.
Public/private changes and map/character selection remain later host/selection
requests with their own schema approval; they cannot be smuggled into join.

**Already-member requests:** A matching cached request follows the Approved
duplicate contract. For a new join request on a joined connection, Quick play or
Create lobby returns the current assignment without making another room/member;
code mode targeting its current room does likewise, even if that room is now
playing/results, because this is no new admission. A different code target is
rejected with `ALREADY_JOINED`, requiring the Approved Leave flow first. A proposed
different normalized display nickname is rejected with `NICKNAME_LOCKED`; this
cannot rename the existing membership. Returning current assignment changes no
deadline, count, character ownership, or identity.

**Proposed join-specific codes:** `INVALID_NICKNAME`, `NICKNAME_TAKEN`,
`NICKNAME_LOCKED`, `INVALID_CODE`, `ROOM_NOT_FOUND`, `ROOM_FULL`, `ROOM_RESERVED`,
`ROOM_CLOSED`, `ALREADY_JOINED`, `SERVER_CAPACITY_REACHED`, and
`CODE_ALLOCATION_FAILED`. Their meaning follows the corresponding Approved
nickname, code, room phase/reservation, and allocation policies. Global server
capacity values and lookup/rate/queue budgets remain Open; this chooses no numbers.

After successful commitment, queue the accepted result before the joined
connection's initial `room:update`. Send that complete validated room state using
the shared current revision; existing room members receive the corresponding
membership update. The response supplies admission metadata, not a replacement
room snapshot. The UI waits for validated current room state before displaying
its phase/controls; old cached admission data cannot rewind room state or
character selection. Exact room snapshot fields remain a separate decision.

**Reason/impact:** One entry event covers the three selected player flows, while
an explicit mode prevents accidentally routing a friends/code request to another
room. Confirmed server identity and normalized display data let the controller
bind the joined player to the room state. The new fields/codes require approval;
the underlying nickname/admission/identity policies are already Approved in
[GAME_RULES.md](../product/GAME_RULES.md#6-approved-room-assignment-and-full-room-behavior)
and [LOBBIES.md](../product/LOBBIES.md#approved-player-experience).
**Owner:** Hussain; **Reviewers:** Bader for entry/feedback and Qasim for identity,
phase, and capacity boundaries. **Dependencies:** Approved common responses,
validators, nickname/code/catalog policies, room snapshot schemas, and remaining
resource policies before live integration.

**Acceptance when implemented; checks pending:** Shared fixtures cover all modes,
missing/wrong fields, code normalization, harmless extras, authority spoofing,
nickname Unicode/byte boundaries, and success data/codes. Test atomic four-player
admission, conflicting names, missing/full/reserved/started code targets, deadline
races, first/repeated identities, locked nickname, code allocation failure, and
no failed-admission leftovers. Verify result-before-initial-state delivery,
unchanged membership on repeated join, retained drafts, and no silent rerouting
in two real Chrome/Firefox clients. These documents add no playable joining flow.

## 3. Browser requests

The join schema is Proposed in the [admission contract above](#lobby-admission-request-recommendation).
The examples below are illustrative; they do not override that explicit-mode
recommendation or approve chat/movement/bomb fields.
Each candidate request has `protocolVersion`, `type`, `requestId`, and `payload`.
Match commands additionally include `matchId`. The connection supplies identity
and room membership; these are not trusted payload fields.
The examples below use the Approved `req_N` / `chat_N` identifiers in [CONVENTIONS.md](CONVENTIONS.md);
event-specific payload and response schemas remain Proposed/Open.
The separate [client size cap](INTERFACES.md#client-request-size-recommendation)
is Approved; it includes the serialized envelope/context/payload, not just text content.

### Join and chat

```json
{
  "protocolVersion": 1,
  "type": "player:join",
  "requestId": "req_1",
  "payload": { "nickname": "Bader", "mode": "quick_play" }
}
```

```json
{
  "protocolVersion": 1,
  "type": "chat:send",
  "requestId": "req_2",
  "payload": { "text": "Ready?" }
}
```

Blank and duplicate nicknames are rejected; Bader requires unique nicknames,
distinct characters, and a separate Host label; P1–P4 badges are removed. Room-local normalized uniqueness, conflict feedback without
rerouting, membership-bound name claims, and rematch-name protection are Approved.
Nickname format/editing and room chat rules are Approved in GAME_RULES.md
section 8, including length/rate/history and availability after elimination/results.
Character selection is Approved in ASSETS.md section 8. Its request/update fields
remain Open and are omitted from this join example.
The [nickname/chat decision record](../product/GAME_RULES.md#8-nickname-and-chat-decisions) records
the approved unique-name requirement, scope/comparison/claim policy, visible
identity without numeric badges, nickname format/editing, and room chat
audience/limits/history.
Remaining history/acceptance/error fields must be agreed before
integration and are not added to these draft payloads by that recommendation.

The [approved room-assignment policy](../product/GAME_RULES.md#6-approved-room-assignment-and-full-room-behavior)
assigns the oldest eligible waiting/countdown room or creates another lobby.
The [lobby discovery decision](../product/LOBBIES.md) now limits that automatic path to
public Quick play rooms and adds explicit code admission for public and
private rooms. Every lobby exposes a display code separate from its UUID.
These new lookup/visibility fields and create/join response schemas remain to be
agreed; the example above still shows only the automatic path. Explicit selection
follows the [approved code policy](../product/LOBBIES.md#approved-code-policy):
six-letter codes map to the server's current room identity. Invite links and their
URL/prefill fields are outside initial scope. Join/lookup schemas remain Open.
The [host controls](../product/LOBBIES.md#approved-host-controls) and host map-choice
authority are Approved; exact role/control/map fields and acknowledgement schemas
remain Open. Explicit target
failures must not silently route elsewhere. Admission must apply due
deadlines first and preserve one membership for repeated joins from the same
connection. Normal fullness routes to another room; only exhausted server
capacity produces a capacity failure. Final request/acknowledgement/error fields
and numeric resource limits remain proposals to agree before integration.

The [approved post-match policies](../product/POST_MATCH.md) require one shared
rematch destination, confirmed membership transfer, same-connection player identity,
fresh match state, and finished-room deletion at 60,000 ms after match end or when
empty. Expiry releases membership and server resources while preserving local
results/replay and healthy connections for later joins. Keep the rematch reference
bounded to the destination's lifetime. Exact transfer/expiry/reference payloads
and acknowledgements remain Open; this approval adds no event names to the draft.

### Leaving

`player:leave` is part of the agreed message vocabulary. Proposed request:

```json
{
  "protocolVersion": 1,
  "type": "player:leave",
  "requestId": "req_5",
  "payload": {}
}
```

The server determines the departing player/room from the connection and publishes
the resulting `room:update`. Waiting/countdown departures follow GAME_RULES.md's
selected provisional policy. A detected active-match disconnect or explicit leave
forfeits immediately, clears held input, and retains placed bombs during continuing
play; no active-match reconnect/grace period is allowed. Notify remaining players
that the participant left. Exact notification fields/events remain Open; transport detection follows the
[Approved heartbeat policy](TIMING.md#approved-heartbeat-and-disconnect-detection). This draft
payload does not settle notification schemas.

### Movement and placing a bomb

```json
{
  "protocolVersion": 1,
  "type": "player:move",
  "requestId": "req_3",
  "matchId": "match_44444444-4444-4444-8444-444444444444",
  "payload": { "inputSeq": 1, "direction": "right" }
}
```

The proposed payload represents the approved held-direction controls with `up`,
`down`, `left`, `right`, or `none` to stop. It never supplies distance or elapsed
time. No diagonal movement is allowed; the most recently pressed held movement
key wins, releasing it restores the most recent remaining held key, and repeats
do not change priority. Controls are WASD/arrows and Space, with one bomb request
per fresh press. See [GAME_RULES.md](../product/GAME_RULES.md#4-approved-movement-and-controls).
Delivery timing, stale-input stopping, and keyboard fallback are Approved in
[the movement-delivery policy](TIMING.md#approved-movement-delivery). Exact
payload fields remain Proposed; input sequence allocation/order is
[Approved separately](TIMING.md#input-ordering-and-confirmation-recommendation).

```json
{
  "protocolVersion": 1,
  "type": "player:bomb",
  "requestId": "req_4",
  "matchId": "match_44444444-4444-4444-8444-444444444444",
  "payload": {}
}
```

The server resolves the bomb's cell, fuse, owner, range, and capacity from the
approved GAME_RULES.md settings and authoritative state, including range captured
at placement. Bomb placement is one request per press; repeat-key behavior must
not place extra bombs accidentally. The [Approved input-ordering policy](TIMING.md#input-ordering-and-confirmation-recommendation)
uses movement-only `inputSeq`; bombs instead use the Approved connection-scoped
request-ID duplicate contract. This separation is Approved, with outcome schemas
and exact fields still pending; the empty payload is illustrative.

## 4. Server messages for joining, waiting, and chat

Earlier illustrative join acknowledgement: `player:joined` to the joining connection.
That candidate is superseded by the Approved `request:result` wrapper and the
[Proposed admission metadata](#lobby-admission-request-recommendation). It is not
a selected additional event. The following room snapshot remains illustrative;
its fields need separate approval before live joining can be completed:

```json
{
  "protocolVersion": 1,
  "type": "room:update",
  "roomId": "room_33333333-3333-4333-8333-333333333333",
  "revision": 2,
  "serverTimeMs": 5000,
  "payload": {
    "phase": "waiting",
    "players": {
      "11111111-1111-4111-8111-111111111111": { "nickname": "Bader" },
      "22222222-2222-4222-8222-222222222222": { "nickname": "Qasim" }
    },
    "playerCount": 2,
    "maxPlayers": 4,
    "waitingDeadlineMs": null,
    "countdownEndsAtMs": null
  }
}
```

The approved lobby presentation is Los Pollos Hermanos, with creator/current-host
map selection and characters boarding/departing in the RV before arena spawn;
see [LOBBIES.md](../product/LOBBIES.md#approved-los-pollos-hermanos-lobby-and-rv-departure).
Before integration, agree host/setting fields and controls, the scene layout
identifier, and deadline synchronization. Free walking followed by automatic
boarding is Approved; agree
lobby position/facing/input schemas and server boundary validation; gameplay
requests scoped to an active match cannot silently double as lobby movement.
The sample above omits these pending fields and does not constitute a complete
Los Pollos lobby contract.

The final-3,000-ms departure is a proposal driven by the countdown deadline, not
an approved new server phase. Its cosmetic paths/vehicle motion cannot overwrite
authoritative lobby positions, change corner spawns, or trigger match start.
Keep pending movement tuning/schemas and departure timing explicit; match replay
starts with
authoritative arena data, not lobby animation or client acknowledgements.

Proposed lobby phases are `waiting`, `countdown`, `playing`, and `results`.
`playerCount` must equal the number of listed participants; five active players
are never admitted. Deadline fields are `null` when their timer is inactive.
During an authorized countdown, publish its end time and any cancellation through
the same message. Clients display the shared deadline rather than start their own
independent ten-second timers. Clock-offset estimation and latency handling must
be agreed/tested before synchronized countdown is called complete.

This two-player waiting example does **not** override the selected provisional
policy in [GAME_RULES.md](../product/GAME_RULES.md): the second arrival begins the 20-second
wait, then two or three players start a ten-second countdown at expiry; four
arrivals during the wait start it sooner. Countdown joins preserve its deadline,
as do departures leaving at least two; fewer than two cancels the timer. In an
active waiting/countdown phase, publish the corresponding deadline rather than
the inactive `null` values illustrated above. Bader must still obtain evaluator
clarification before final approval; clock/payload details remain proposals.

Chat delivery uses server-assigned sender data and stays within the room:

```json
{
  "protocolVersion": 1,
  "type": "chat:message",
  "roomId": "room_33333333-3333-4333-8333-333333333333",
  "serverTimeMs": 5200,
  "payload": {
    "messageId": "chat_1",
    "playerId": "11111111-1111-4111-8111-111111111111",
    "nickname": "Bader",
    "text": "Ready?"
  }
}
```

Render nicknames/messages as text. Follow [Approved room chat rules](../product/GAME_RULES.md#approved-room-chat-rules):
200 graphemes/800 UTF-8 bytes, a burst of three then one allowance per 2,000 ms,
and the latest 100 messages for all connected room members including eliminated/
results players. Coordinate retained-history/live delivery, acceptance/error
responses, and historical sender UUID/name snapshots in the still-proposed
schema. Chat is outside recorded match state.

## 5. Initial match and authoritative updates

**Approved first format, by Bader on 2026-10-10:** complete snapshots, meaning each
message contains all current match entities. The [ordering/recovery decision](MATCH_SYNC.md#approved-match-update-ordering-and-snapshot-recovery)
uses validated newer snapshots to recover live state after a gap; replay history
remains incomplete. This makes example data and independent modules simpler.
Measure bandwidth, capture size, and browser work during integration; a later
switch to partial updates needs a separately reviewed contract. Keyed DOM entities still keep stable nodes;
a complete snapshot does not mean rebuilding the arena.

`game:start` contains the map/configuration and initial state. Initial configuration
must communicate the [Approved 300,000-ms match limit](../product/GAME_RULES.md#approved-five-minute-match-limit)
starting at arena time 0, for shared HUD timing and replay. The limit field name
and final-outcome reason schema remain Proposed/Open; the illustrative fixture
below still needs those fields agreed before integration. The following is
a small illustrative fixture, not an approved playable layout, balance choice,
character-assignment policy, or permission to start with two players.
The gameplay values, including the speed baseline, match approved initial
settings. Coordinate units/anchors are Approved; exact entity schemas remain
Proposed. This deliberately small 7 × 7
protocol fixture does not represent the approved 13 × 11 playable-map size;
use the approved size and chosen per-map wall list for real match fixtures.
[GAME_RULES.md section 10](../product/GAME_RULES.md#10-approved-starting-corner-assignment)
records Approved server-seeded corner assignment with diagonal pairs for two
players and shuffled distinct corners for three/four. The fixture below remains
illustrative; it does not approve a production seed/assignment schema. Actual
start cells and positions must agree in authoritative initial state and replay capture.

Appearance IDs represent the confirmed designs;
names still need review. Schema and version identifiers are illustrative.

```json
{
  "protocolVersion": 1,
  "type": "game:start",
  "roomId": "room_33333333-3333-4333-8333-333333333333",
  "matchId": "match_44444444-4444-4444-8444-444444444444",
  "seq": 0,
  "tick": 0,
  "matchTimeMs": 0,
  "payload": {
    "rulesVersion": "draft-1",
    "map": {
      "settingId": "super_meth_lab",
      "layoutId": "fixture_7x7",
      "columns": 7,
      "rows": 7,
      "walls": ["#######", "#.....#", "#.#.#.#", "#.....#", "#.#.#.#", "#.....#", "#######"],
      "starts": {
        "11111111-1111-4111-8111-111111111111": { "x": 1, "y": 1 },
        "22222222-2222-4222-8222-222222222222": { "x": 5, "y": 5 }
      }
    },
    "state": {
      "players": {
        "11111111-1111-4111-8111-111111111111": {
          "nickname": "Bader", "characterId": "walter_white",
          "x": 1.5, "y": 1.5, "facing": "down",
          "lives": 3, "eliminated": false, "protectedUntilMs": 0,
          "bombCapacity": 1, "flameRange": 1, "speedTilesPerSecond": 3
        },
        "22222222-2222-4222-8222-222222222222": {
          "nickname": "Qasim", "characterId": "jesse_s1",
          "x": 5.5, "y": 5.5, "facing": "up",
          "lives": 3, "eliminated": false, "protectedUntilMs": 0,
          "bombCapacity": 1, "flameRange": 1, "speedTilesPerSecond": 3
        }
      },
      "blocks": { "block-1": { "x": 3, "y": 3 } },
      "bombs": {},
      "flames": {},
      "powerups": {},
      "outcome": null
    }
  }
}
```

Each wall string is one map row: `#` means fixed wall and `.` means non-wall
terrain; blocks are separate. Server-generated blocks and distinct starts are
sent explicitly. Clients do not regenerate them. Live play and replay retain the
same map/appearance IDs. All five character IDs and both setting IDs are
[Approved catalog values](CONVENTIONS.md#approved-shared-character-map-and-power-up-ids);
the fields and entity shapes carrying them remain Proposed.
Character selection/no room duplicates are approved in ASSETS.md section 8.
Host map-choice authority and defaults/countdown-start lock are Approved. Exact
wall layouts and RV display placement/export remain pending; the non-interactive
outside-grid RV role is Approved. Visible identity uses
unique nicknames/distinct characters and a separate Host label; numeric badges
and their allocation rules have been removed. Each selected map's fixed walls and generated
blocks must be included in initial match data for consistent live display/replay.
[GAME_RULES.md section 9](../product/GAME_RULES.md#9-map-selection-and-rv-decisions)
records Approved host choice of either setting, new/rematch defaults and
countdown-start lock, and the Approved outside-grid decorative RV role. Room setting
publication/control and initial-match field names remain Open schemas,
independent of the approved selection authority.

Subsequent `game:update` messages use the same envelope with increasing `seq`,
nondecreasing `matchTimeMs`/`tick`, and `payload: { "state": ... }` containing a
complete state in the shape above. Omitted entities have been removed; retained
IDs refer to the same entities. Keep eliminated participants in `players` for
identity/results, with `eliminated: true` and zero lives.

For a worked movement fixture, accept Bader's `right` request at match time 0
and advance 100 ms through clear space. With the approved 3 tiles/second baseline,
publish `game:update` with `seq: 1`, `matchTimeMs: 100`, and the resulting tick
index. Its complete `state` keeps every other field and changes Bader's `x`
to `1.8` and `facing` to `right`. Both clients display that same position; neither
calculates the authoritative move. At the Approved 60-step rate, this fixture advances six steps and publishes tick 6.
Network publication timing remains a separate decision.

Example individual entity records for non-empty state collections. Their ID
strings follow the Approved formats; interpret these entities within the example
match above. Field names and entity representations remain proposals:

```json
{
  "bombs": {
    "bomb_1": {
      "ownerPlayerId": "11111111-1111-4111-8111-111111111111", "x": 1, "y": 1,
      "placedAtMs": 1000, "explodeAtMs": 4000, "range": 1
    }
  },
  "flames": {
    "flame_1": {
      "cells": [{ "x": 1, "y": 1 }, { "x": 2, "y": 1 }],
      "startedAtMs": 4000, "endsAtMs": 4500
    }
  },
  "powerups": {
    "pickup_1": { "x": 3, "y": 3, "kind": "speed" }
  }
}
```

These are separate examples, not simultaneous entities or a complete blast
calculation. The example times use the approved 3,000 ms fuse and 500 ms flame
lifetime; the schema remains proposed. The server supplies actual blast cells
under the approved blocking/chain-reaction rules; clients only display them.
Pickup type values `bomb_capacity`, `flame_range`, and `speed` are
[Approved](CONVENTIONS.md#approved-shared-character-map-and-power-up-ids), mapped
to the confirmed appearances in ASSETS.md; the `kind` field/entity schema remains
Proposed. Random drops/pickups have one server
result; browser animation cannot change damage or pickup timing.

Non-final hits update lives and `protectedUntilMs` without teleporting the player;
protection lasts 1,500 ms under the approved rules. Preserve upgrades after life
loss. Publish drops only when their flame-covered cell becomes clear, and remove
burned/collected pickups from the authoritative state. Drop chances, caps, speed
increments, and collection ties follow GAME_RULES.md. Hidden pending drops belong
to server rule state; their client schema, if needed, is still a protocol decision.

Publication must preserve short-lived flames and all observable transitions
needed for live display/replay. The [Approved publication policy](MATCH_SYNC.md#network-publication-recommendation)
uses routine snapshots every three simulation steps, extra publications
for important changes, and ordered transition data for changes a final snapshot
cannot represent. Schema integration and checks remain pending.
Simulation, network, and display rates remain separate;
[movement display](MATCH_SYNC.md#movement-display-recommendation) is Approved.

`game:end` uses the next match `seq` and contains a complete final `state`.
Set its `outcome` to `{ "kind": "winner", "winnerPlayerId": "11111111-1111-4111-8111-111111111111" }`, or
`{ "kind": "draw", "winnerPlayerId": null }` when no eligible survivors remain
after all same-step damage/departures, or multiple survive at the Approved
five-minute limit. Resolve the final step before timeout: one survivor still wins.
Communicate the actual end match time and distinguish time-expired draws from
zero-survivor draws without erasing surviving players/lives. Winner/draw, timeout,
and departure behavior are approved in GAME_RULES.md; these field names and
additional reason/config fields remain proposals. Clients never
infer a final winner from an intermediate update. The final outcome freezes
gameplay, including leftover bombs. Retain the final state for results/replay.
