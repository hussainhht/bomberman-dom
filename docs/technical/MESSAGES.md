# Message contracts and state examples

**2026-10-27 scoped implementation additions:** Additive room revisions/lobby
positions, `lobby:move`, `room:play-again`, its correlated transfer result and
`room:expired` are recorded in [the networking handoff](HUSSAIN_NETWORKING.md#scoped-wire-contracts).
Opt-in full-rule frame/codec contracts and their test-only fixtures are recorded
there separately. These are user-authorized implementation choices awaiting team
schema review, not new approvals of this document's Proposed examples.

**Decision status:** Mixed — request outcome responses, lobby admission, movement/bomb, chat, and host-setting contracts Approved; other per-event/entity
schemas remain Proposed/Open. Common conventions and gameplay choices are separately Approved.
**Implementation status:** Classic uses the authoritative `/ws` orchestrator.
The scoped C3/C5 preview contracts below describe the retired development path.
Approved-contract alignment and complete qualification remain pending.
[Current routing](ARCHITECTURE.md#approved-single-classic-client)
**Maintainer:** Bader. **Reviewers:** Qasim and Hussain.

**2026-12-24, Proposed:** `room:set-mode`, `room:set-bots`, `player:ability` and the
fields for bots, Bad Blood and the ranking are listed in
[GAME_MODES.md](../product/GAME_MODES.md#wire-additions). The server still accepts
`room:set-map`, but no screen sends it since the map vote replaced the host's list.
The room list, Ready and returning to a seat add the messages
[below](#rooms-ready-and-returning-messages).

## Rooms, Ready and returning messages

**Decision status:** Proposed, 2026-12-24. The behaviour is described in
[LOBBIES.md](../product/LOBBIES.md#room-list-ready-and-returning). Validators are in
[rooms.ts](../../src/shared/protocol/rooms.ts) and
[lobby-controls.ts](../../src/shared/protocol/lobby-controls.ts).

| Message or field | Direction | Content |
| --- | --- | --- |
| `rooms:watch` | Client to server | `{}`. Asks for the list now and after every change, until the connection enters a room |
| `rooms:list` | Server to client | `{ "rooms": [{ roomId, hostNickname, visibility, gameMode, people, bots, maxPlayers, phase }] }`, at most 50. Never a code. Changes within 200 ms arrive as one message |
| `player:join` with `"mode": "room"` | Client to server | Adds `payload.roomId`. A public room answers at once. A private room answers when its host decides |
| `room:cancel-join` | Client to server | `{}`. Withdraws the open request |
| `room:answer-join` | Host to server | `roomId`, `requestId`, `{ "joinRequestId": "join_1", "accept": true }` |
| `room:ready` | Client to server | `roomId`, `requestId`, `{ "ready": true }`. Only while waiting |
| `player:resume` | Client to server | `requestId`, `{ "seatToken": "<UUID>" }`. The accepted result also has `phase`; the lobby, the match or the final board follows |
| `seat:moved` | Server to client | `{}`. Another tab took this seat |
| `seatToken` | Join and resume results | The secret for `player:resume`. Only its owner receives it |
| `players[id].ready`, `players[id].away` | `room:update` | `true` or absent |
| `joinRequests` | `room:update` | `[{ id, nickname, characterId }]` of the people asking |
| `over` | `game:start` | `true` when a finished match is sent again to someone who came back to its results |
| `player:move` directions | Client to server | Also two held keys, newest first, for example `"up-right"` or `"right-up"` |

Join refusals: `JOIN_DECLINED`, `JOIN_CANCELLED`, `JOIN_PENDING`, `JOIN_COOLDOWN`.
Resume refusal: `SEAT_GONE`. `room:expired` is no longer sent by the live server.

## Implemented match pause contract

The Classic Client uses the following additive, validated `/ws` messages for
the [authorized multiplayer pause](../product/GAME_RULES.md#consensual-multiplayer-pause).
They use the common envelope, correlated request results, `roomId`, and `matchId`.
Player identity comes from the admitted connection. An active vote ID is scoped
to its current match; the server checks it again before applying vote or resume
intents. Existing replay and gameplay publication sequence numbers retain their
purposes.

| Client intent | Payload | Server authorization |
| --- | --- | --- |
| `game:pause-request` | `{}` | Connected, living match player, available cooldown, no current vote or pause |
| `game:pause-vote` | `{ voteId, accept }` | Matching open vote and eligible player who has not voted |
| `game:resume-request` | `{ voteId }` | Matching frozen match and eligible, living player |

`game:pause-state` carries `roomId`, `matchId`, `revision`, `tick`,
`matchTimeMs`, `serverTimeMs`, and `payload.pause`. The pause revision orders
pause changes separately from gameplay publications. `matchTimeMs` and `tick`
identify the logical boundary. `deadlineMs` is on the same monotonic server
clock as `serverTimeMs`. Active phases carry `voteId`, `requesterPlayerId`,
`requesterNickname`, `eligiblePlayerIds`, and `deadlineMs`; `voting` also carries
`acceptedPlayerIds`. The phase values are `running`, `voting`, `paused`, and
`resuming`. Running state can carry the last transition reason `declined`,
`expired`, `roster_changed`, or `resumed`.

Receiving an intent acknowledgement does not start or end a freeze. The client
renders the latest authoritative phase for the active match and uses its server
deadline to present a countdown. The `game:start`, `game:update`, and `game:end`
payloads carry `pause` and `pauseRevision`, so a gameplay recovery snapshot can
restore the current pause phase. Session cleanup or a terminal match outcome
retires the active pause UI. See the [menu integration](IN_GAME_MENU.md).

## C1 basic Join schema review

**Scope:** C1 basic nickname/Join flow only.
**Decision status:** Pending team approval.
**Implementation status:** The basic Join messages below are already implemented and tested; this review records agreement on their exact wire contract.

The C1 basic Join contract consists of:

- `player:join` — browser sends the nickname and request ID.
- `player:joined` — server confirms the admitted player's ID and room ID.
- `room:update` — server publishes the current room membership/player list.
- `system:error` — server reports rejected Join requests, such as invalid or duplicate nicknames.

**Boundary to confirm:** C1 covers only these basic Join messages. Code-based lobby joining/creation and related room controls stay under C2. Rematch, leaving/connection-recovery, and end-of-match transition schemas stay under C7 or their corresponding later tasks.

**Team review question:**

> The basic Join messages are implemented and tested. Can we approve `player:join`, `player:joined`, `room:update`, and `system:error` as the C1 schemas, and track code joining/rematch schemas under C2/C7?

### Approval record

| Reviewer | Status | Date |
| --- | --- | --- |
| Bader | Pending | — |
| Qasim | Pending | — |
| Hussain | Pending | — |

When the team agrees, change **Decision status** above to **Approved**, replace the pending rows with the approver/date, and then mark the C1 schema-review item complete.

**Post-merge note (2026-10-14):** Bader approved `request:result` and `system:error`
on 2026-10-11 ([contract](#request-outcome-response-recommendation)). That approval
supersedes `player:joined` as the final join acknowledgement, and the lobby
admission schema was Approved by Bader on 2026-10-12. The question above therefore needs
rewording before approval; no approval is recorded here.

Read each section's status. Except for the implemented connection, nickname-entry,
lobby-entry, and room-membership stand-ins, examples explain candidate field
shapes; the complete protocol is not ready for implementation.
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
- [Approved lobby admission requests](#lobby-admission-request-recommendation)
- [3. Browser requests](#3-browser-requests)
- [Join and chat](#join-and-chat)
- [Character selection request recommendation](#character-selection-request-recommendation)
- [Approved host setting requests](#host-setting-request-recommendation)
- [Connection identity assignment](#connection-identity-assignment)
- [Implemented nickname-entry request](#implemented-nickname-entry-request)
- [Leaving](#leaving)
- [Movement and placing a bomb](#movement-and-placing-a-bomb)
- [Approved movement and bomb request contracts](#movement-and-bomb-request-recommendation)
- [Approved chat delivery and history](#chat-delivery-and-history-recommendation)
- [4. Server messages for joining, waiting, and chat](#4-server-messages-for-joining-waiting-and-chat)
- [Implemented room membership messages](#implemented-room-membership-messages)
- [5. Initial match and authoritative updates](#5-initial-match-and-authoritative-updates)
- [Final match outcome recommendation](#final-match-outcome-recommendation)

## C3 room chat contract

**Finalized for implementation:** 2026-10-16 under the user's scoped C3 request.
This is a user-authorized contract, not a recorded team approval of other schemas.
**Owner:** Hussain. **Reviewers:** Bader and Qasim; team review pending.
It reuses version 1, scoped counters, the existing private admission response,
and the Approved request outcome wrapper. No database or replay chat is added.

| Direction/event | Required supported fields |
| --- | --- |
| Browser → server `chat:send` | Top-level `protocolVersion: 1`, `requestId: req_N`; `payload: { text: string }`. No room target. Reject sender/player/nickname/room/message/time/order claims at envelope or payload level. Ignore harmless unknown additions |
| Server → room `chat:message` | Top-level `protocolVersion: 1`, `roomId`, `serverTimeMs`; `payload: { messageId: chat_N, playerId, nickname, text }`. Sender UUID/name are a snapshot at acceptance; text is canonical. Time uses the server-process monotonic ms clock |
| Server → requester `request:result` accepted | `requestId`; `payload: { status: "accepted", data: { roomId, messageId } }`. References the delivered message; never appends a row itself |
| Server → requester `request:result` rejected | `requestId`; `payload: { status: "rejected", code, message }`. Codes: `INVALID_REQUEST` (bad payload/authority claims), `NOT_IN_ROOM`, `CHAT_EMPTY`, `CHAT_TOO_LONG`, `CHAT_TOO_MANY_BYTES`, `CHAT_INVALID_TEXT`, `CHAT_RATE_LIMITED`, `CHAT_ID_EXHAUSTED` |
| Server → newly admitted member `player:joined` | Existing fields plus optional `payload.chatHistory`, an ordered array of at most 100 `{ messageId, playerId, nickname, text, serverTimeMs }` entries. Omission means empty history on new admission. Only a newly admitted member receives retained history; existing members receive the usual roster update |

All events use the existing object payload and common validators. Chat is allowed
in waiting/countdown/playing/finished for current members, including eliminated
members retained on the roster. The server commits history, returns the private
accepted result, then broadcasts the message synchronously; a successful join's
history precedes subsequent live chat. Request registration/rejections share the
existing connection-wide greatest-seen counter and 256-result/30,000-ms cache.
Same-meaning duplicates return only the original result, without rebroadcast,
new message IDs, or token costs. Changed/stale IDs use existing
`REQUEST_ID_CONFLICT`/`RESULT_UNAVAILABLE` protocol errors. Malformed envelope/ID,
unsupported version and unsupported event use existing `system:error` behavior;
raw exceptions never become chat feedback.

Order is the positive numeric suffix of `chat_N` within a room, never lexical ID
sorting or client time. Retention does not reset that counter. Before safe integer
overflow, reject with `CHAT_ID_EXHAUSTED`. Destroy history with its room; a new
room/rematch starts empty at `chat_1`. A duplicate join result must not overwrite
already applied live history. A failed transfer preserves current history.

Text follows [Approved chat normalization](../product/GAME_RULES.md#approved-room-chat-rules):
well-formed Unicode, NFC, tabs/line breaks to spaces, collapsed/trimmed whitespace,
no remaining controls/format characters except U+200C/U+200D, and at least one
letter/number/punctuation/symbol. Count grapheme clusters using the same
`Intl.Segmenter` basis as nicknames; enforce both 200 graphemes and 800 UTF-8 bytes
on normalized text. Failure preserves the draft; accepted results clear only the
submitted draft, leaving any newer edit intact. One chat request may be pending
per browser connection; no automatic retries/timeouts that resubmit intentions.
A connection lost while pending preserves the draft but clears old history.

Rate allowance starts at three per connection and refills fractionally from
supplied monotonic time, capped at three (`elapsedMs / 2000`). Validate membership
and text before spending; only accepted sends cost a token or allocate an ID.
Screen/room changes do not reset the bucket; fresh manual connections follow the
existing new-UUID policy. Client feedback is advisory, never a second limiter.

<a id="request-outcome-response-recommendation"></a>

## Approved request outcome responses

**Prepared:** 2026-10-11, following approval of the browser connection/screen contract.
**Approved by Bader:** 2026-10-11. **Decision status:** Approved.
**Implementation status:** Implemented for the scoped lobby host controls below;
join still uses its recorded stand-ins. Other request outcomes remain pending.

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

The empty success data illustrates the response wrapper only. Use each event's
separately Approved success fields and rejection codes below; remaining event
contracts retain their individual statuses. The Approved join result replaces
the older `player:joined` candidate, rather than adding a second acknowledgement
for the same operation.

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

<a id="lobby-admission-request-recommendation"></a>

## Approved lobby admission requests

**Prepared:** 2026-10-11, after approval of common request outcomes.
**Reviewed:** 2026-10-12.
**Approved by Bader:** 2026-10-12. **Decision status:** Approved.
**Implementation status (2026-10-17):** The current client/server now connect all
three entry modes using `payload.code`, correlated admission results, private
room exclusion from Quick play and canonical six-letter codes. The
[real-client/server regression checks](../../tests/client/lobby-integration.test.ts)
cover the roster/code/chat/host handoff and rejected admission. Complete event
validation, nickname/resource/deadline policies and browser qualification remain
pending; the current room snapshot representation is an implementation detail,
not approval of the illustrative snapshot schemas below.

**Approved decision:** Use the existing `player:join` event for all three Approved
entry options. Its mode selects Quick play, private lobby creation, or explicit
code admission. Return admission metadata through the Approved `request:result`
wrapper; add no `player:joined` event.

| Approved field/boundary | Contract |
| --- | --- |
| Envelope/direction | Browser → server; require protocolVersion 1, type player:join, canonical top-level requestId, and object payload |
| Nickname | Required payload.nickname string. Apply the Approved NFC/whitespace, character, 1–16 grapheme/96-byte, and room-local uniqueness policies on the server; preserve the entered draft on rejection |
| Mode | Required payload.mode: quick_play, create_lobby, or code. Missing/unknown modes are invalid; do not silently default to Quick play |
| Code | Required payload.code string only for code mode. Normalize trim/ASCII uppercase and require six letters from the Approved alphabet. Reject a code field with another mode, rather than silently ignoring an explicit destination |
| Authority | Reject sender playerId, roomId, matchId, characterId, host/visibility/map/position/lives/outcome claims at the envelope or direct payload locations. A code is a lookup target; it cannot establish membership or identity. Harmless additive fields remain ignorable under the Approved validation strategy |
| New admission | Apply due deadlines first, then perform authoritative room selection, capacity/reservation/name checks and membership commitment atomically. Quick play uses the oldest eligible public room or creates one; create_lobby creates a private room; code mode admits only to its eligible named target |
| Accepted data | Required request:result payload.data fields: playerId, roomId, roomCode, nickname, characterId. Use connection-owned server UUID, room UUID, canonical six-letter code, accepted nickname spelling, and an Approved available character ID. No client identity override or numeric player badge |
| Rejection | Use the Approved rejected result wrapper with an allowed common or join-specific code and readable message. No failed join creates a member, empty room, or timer; explicit-code failures never reroute |

Examples of the Approved requests:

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

Example of the Approved successful admission response:

```json
{
  "protocolVersion": 1,
  "type": "request:result",
  "requestId": "req_1",
  "payload": {
    "status": "accepted",
    "data": {
      "playerId": "11111111-1111-4111-8111-111111111111",
      "roomId": "room_33333333-3333-4333-8333-333333333333",
      "roomCode": "KQMPTR",
      "nickname": "Bader",
      "characterId": "walter_white"
    }
  }
}
```

The client sends its nickname and entry choice; the server returns the actual
assignment only after admission succeeds. Rejection preserves the nickname/code
draft and displays the reason. Sending the request alone never opens the lobby.

**Already-member requests:** A matching cached request follows the Approved
duplicate contract. For a new join request on a joined connection, Quick play or
Create lobby returns the current assignment without making another room/member;
code mode targeting its current room does likewise, even if that room is now
playing/results, because this is no new admission. A different code target is
rejected with `ALREADY_JOINED`, requiring the Approved Leave flow first. A requested
different normalized display nickname is rejected with `NICKNAME_LOCKED`; this
cannot rename the existing membership. Returning current assignment changes no
deadline, count, character ownership, or identity.

**Approved join-specific codes:** `INVALID_NICKNAME`, `NICKNAME_TAKEN`,
`NICKNAME_LOCKED`, `INVALID_CODE`, `ROOM_NOT_FOUND`, `ROOM_FULL`, `ROOM_RESERVED`,
`ROOM_CLOSED`, `ALREADY_JOINED`, `SERVER_CAPACITY_REACHED`, and
`CODE_ALLOCATION_FAILED`. Their meaning follows the corresponding Approved
nickname, code, room phase/reservation, and allocation policies. Global server
capacity values are [separately Approved](INTERFACES.md#server-connection-and-room-capacity-recommendation);
remaining lookup/rate/queue budgets retain their separate statuses. This schema
contract chooses no capacity numbers.

After successful commitment, queue the accepted result before the joined
connection's initial `room:update`. Send that complete validated room state using
the shared current revision; existing room members receive the corresponding
membership update. For a new admission, also follow the separately Approved
[chat history ordering](#chat-delivery-and-history-recommendation): enqueue the
initial history before subsequent live chat, without rebroadcasting history to
existing members. Repeated joins without new admission do not resend history.
The response supplies admission metadata, not a replacement room snapshot.
The UI waits for validated current room state before displaying
its phase/controls; old cached admission data cannot rewind room state or
character selection. Exact room snapshot fields remain a separate decision.

**Reason/impact:** One entry event covers the three selected player flows, while
an explicit mode prevents accidentally routing a friends/code request to another
room. Confirmed server identity and normalized display data let the controller
bind the joined player to the room state. The fields/codes above are Approved;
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

## Connection identity assignment

**Authorization:** User's Player Connection implementation request, 2026-10-12.
**Decision status:** Approved for this connection-only task. **Implementation
status:** Implemented; verification is recorded in
[ARCHITECTURE.md](ARCHITECTURE.md#player-connection-check).
**Reason:** Tell each accepted browser its server-generated connection identity
without implementing nickname admission or rooms. The existing `player:joined`
draft requires admission/request/room context and is unsuitable for this step.

The server sends this text message once, only to the newly accepted `/ws` socket,
before any browser request or room admission:

```json
{
  "protocolVersion": 1,
  "type": "player:connected",
  "payload": { "playerId": "11111111-1111-4111-8111-111111111111" }
}
```

Required fields are the existing version-1 common envelope, the exact type
`player:connected`, and `payload.playerId` as a lowercase unprefixed UUID v4.
There is no request correlation, room/match context, sequence, or gameplay data.
This is server-to-client only; sending it from a browser grants no identity or
membership. The server registry and browser network module retain identity for
the socket lifetime and clear it on close; a fresh socket receives a fresh ID.
Later admission must use that connection-derived identity.

[connection.ts](../../src/shared/protocol/connection.ts) provides the shared type,
constructor, and event guard after existing common-envelope preflight. The
browser copies only the validated `playerId`; additive unknown fields are ignored
under CONVENTIONS.md. Invalid/binary/version-mismatched messages cannot set an ID,
and further assignments cannot replace one on the same socket. Development logs
show the ID and invalid-message/version feedback; no UI or automatic recovery is
introduced. [Connection fixtures](../../tests/fixtures/contracts/connection.json)
cover accepted/rejected shapes, and
[server tests](../../tests/server/connections.test.ts) cover allocation, collision
retry, client spoofing, separate records, and normal/error/abrupt cleanup.

Other event schemas, admission/phase checks, heartbeat, server-message/rate/queue
budgets, and gameplay/replay integration remain pending. This authorization does
not approve the draft joining/chat/game schemas below.

## 3. Browser requests

The join schema is Approved in the [admission contract above](#lobby-admission-request-recommendation).
The examples below are illustrative; they do not override that explicit-mode
recommendation. Chat and movement/bomb fields are Approved in their dedicated
contracts below.
Each candidate request has `protocolVersion`, `type`, `requestId`, and `payload`.
Match commands additionally include `matchId`; movement and chat requests name
their target context as specified below. The connection supplies identity and
membership; naming a room or match cannot establish membership.
The examples below use the Approved `req_N` / `chat_N` identifiers in [CONVENTIONS.md](CONVENTIONS.md);
event-specific payload and response schemas have separate statuses below.
The separate [client size cap](INTERFACES.md#client-request-size-recommendation)
is Approved; it includes the serialized envelope/context/payload, not just text content.

### Join and chat

#### Implemented nickname-entry request

**Authorization:** User's Nickname / Join implementation request, 2026-10-12.
**Decision status:** Approved for outbound nickname-entry sending only.
**Implementation status:** Implemented, including server admission below.
**Reason/impact:** Let the existing entry screen send the requested intention
without implementing admission, rooms, or acknowledgements. The following
existing draft shape is used with the Approved common envelope and request IDs:

```json
{
  "protocolVersion": 1,
  "type": "player:join",
  "requestId": "req_1",
  "payload": { "nickname": "Bader" }
}
```

Direction is browser-to-server over the existing open socket, from nickname
entry before admission. Required fields are integer `protocolVersion: 1`, exact
`type: "player:join"`, a canonical safe `req_N` request ID, and string
`payload.nickname`. The local guard rejects only `nickname.trim().length === 0`;
otherwise the entered string is sent unchanged for later authoritative
normalization/format/uniqueness validation. No player/room/match ID is supplied.
The pure [join helpers](../../src/shared/protocol/join.ts) reuse common preflight
and ID checks; their guard is not authorization or complete nickname validation.
Unknown additive fields may be ignored under CONVENTIONS.md; the sender creates
only supported fields, and future receivers must copy only validated data.

One request adapter belonged to the former preview's
existing socket and owns its increasing counter. Allocate immediately before
sending, retain the counter across repeated clicks, and reset for a fresh socket.
Blank/closed/oversize attempts send nothing and allocate no ID; a send exception
consumes its attempted ID and returns local feedback without retry. Enforce the
Approved inclusive 8,192-byte UTF-8 cap on the complete serialized request,
including JSON escaping. No outgoing queue, duplicate-request cache, reply,
automatic reconnect, or membership change is introduced.

The preview's former Rel3c screen used a single form-submit
handler for both Join and Enter, preserving the draft on validation/send failure.
Networking stays outside deterministic actions and recorded state; success means
the local send returned, not server admission. Tests/browser evidence live in
[ARCHITECTURE.md](ARCHITECTURE.md#nickname-entry-and-outbound-join-check).
The [room-membership slice](#implemented-room-membership-messages) now adds server
nickname validation, waiting-room admission, repeated-join safety, and updates.
Admission request-ID retention/deduplication is implemented below; full lobby
integration remains pending. The chat request follows the [user-authorized C3 contract](#c3-room-chat-contract).

#### Implemented lobby entry paths

**Authorization:** User's three lobby-admission tasks, 2026-10-12. **Status:**
Implemented; [verification record](LOBBY_ADMISSION_CHECKS.md). These additions use
Approved lobby behavior; they do not record team approval of unrelated schemas.

| Browser request | Required payload | Admission |
| --- | --- | --- |
| `player:join` | `{ "nickname": "Bader" }` | Quick play: oldest eligible public room, or a new public room |
| `room:create` | `{ "nickname": "Bader" }` | Create a private room and admit its creator |
| `room:join` | `{ "nickname": "Bader", "code": " kqmptr " }` | Only the requested public/private room; no automatic fallback |

Each uses the existing integer `protocolVersion: 1`, canonical `req_N` request
ID, and object payload. The shared [join module](../../src/shared/protocol/join.ts)
validates shape after common preflight. The server uses the connection UUID,
shared nickname normalization, room-local name/seat protections and supplied-time
waiting/countdown checks. Unknown additive player/room/host/count fields confer
no authority. Server-only events sent by a browser are rejected.

Code entry trims outer whitespace and uppercases ASCII a–z only; exactly six
letters from `ABCDEFGHJKLMNPQRSTUVWXYZ` are required. Lookup failure is never
Quick play. A member requesting their current code keeps the accepted name and
membership; another code requires leaving first. Repeated Quick play/Create
requests from an already admitted connection also keep its existing assignment.
No nickname rename or second membership is created.

All successful paths reuse `player:joined` (unchanged shape), followed by the
existing room-local `room:update` on a new admission. The server includes these
additive fields in its payload:

```json
{
  "phase": "waiting",
  "players": [{ "id": "11111111-1111-4111-8111-111111111111", "nickname": "Bader" }],
  "code": "KQMPTR",
  "visibility": "private",
  "mapId": "super_meth_lab",
  "hostPlayerId": "11111111-1111-4111-8111-111111111111",
  "deadlineMs": null
}
```

`code` is the live six-letter code, separate from the UUID; `visibility` is
`public`/`private`; Host is a member UUID (null only for an empty roster).
`deadlineMs` is a finite nonnegative server-process monotonic deadline or null.
It means waiting expiry in `waiting`, match/admission closure in `countdown`,
and null in `playing`/`finished`. The receiver validates each extension when
present and accepts legacy phase/players-only version-1 snapshots. The current
waiting view requires complete metadata and receives it from the current server;
previous field meanings/types and version remain unchanged.

Failures reuse correlated `system:error`. Added codes are `INVALID_ROOM_CODE`,
`ROOM_NOT_FOUND` (unknown/deleted/expired), `ROOM_RESERVED`, `ROOM_CLOSED`,
`ROOM_CREATION_FAILED`, and `ALREADY_JOINED`, plus the Approved protocol-error
codes `REQUEST_ID_CONFLICT` and `RESULT_UNAVAILABLE`.
Existing nickname/message/version/full errors remain. Failed admission creates
no membership and preserves client nickname/code drafts for a deliberate retry.

Supported canonical request IDs register before event validation. The
[Approved result retention](CONVENTIONS.md#implemented-admission-result-retention)
(at most 256 completed records, each expired at 30,000 ms) returns the same outcome
for a matching duplicate (normalized nickname/code, ignoring unknown fields);
changed content/type is rejected with `REQUEST_ID_CONFLICT`. An evicted or expired
ID reports `RESULT_UNAVAILABLE` and never repeats allocation/admission. Rejected
requests consume their IDs too. Corrections use a fresh ID; the browser's existing
counter now serves all three requests. No automatic retry is introduced.

#### Implemented lobby host controls

**Authorization:** User's Host label and host-only map/visibility tasks,
2026-10-15. **Status:** Implemented and checked in the existing lobby slice;
team schema review remains pending. This adds only the fields/events needed for
these controls, using the Approved version-1 envelope and `request:result`
wrapper. It does not settle unrelated Open admission/gameplay schemas.

| Browser request | Required top-level context | Required payload | Allowed phase |
| --- | --- | --- | --- |
| `room:set-map` | `roomId`, canonical `requestId` | `{ "mapId": "super_meth_lab" }` or `{ "mapId": "desert_rv" }` | Waiting, before the countdown-start deadline |
| `room:set-visibility` | `roomId`, canonical `requestId` | `{ "visibility": "public" }` or `{ "visibility": "private" }` | Waiting/countdown, before match start |

The shared [control validators](../../src/shared/protocol/lobby-controls.ts)
reject malformed values/context and explicit player/nickname/Host claims at the
top level or in the payload. Harmless extras are ignored. The server identifies
the sender from the active connection, applies/broadcasts due deadlines, then
checks membership in the targeted room, current Host, value and phase/lock before
committing. No asynchronous work separates validation and the single-field change.

Final outcomes go only to the requesting connection as `request:result` with its
original ID: accepted uses `{ "status": "accepted", "data": {} }`; rejected
uses `status: "rejected"`, `code: "INVALID_REQUEST"` (invalid option/context or
phase/lock) or `"FORBIDDEN_AUTHORITY"` (non-member/non-host), and a readable
`message`. Malformed envelopes/IDs and duplicate conflicts/unavailable results
retain the existing `system:error` protocol handling. Controls share the existing
greatest-request counter and 256-result/30,000-ms retention; duplicate success
returns its original result without changing or rebroadcasting old room state.

Every accepted control request broadcasts the existing `room:update` to all
current room members. Its additive `mapId` field uses the shared catalog and is
validated when present; legacy membership snapshots remain valid. The current
waiting screen requires the complete lobby metadata, including map, and never
guesses a missing selection. `hostPlayerId` remains the server's first-admission/
earliest-remaining identity. The current map and visibility are visible to all;
only the Host's phase-allowed controls are enabled. Room updates own selection;
private results provide feedback and never overwrite it.

New rooms start at the lab. The existing rematch API initializes from the finished
map. Countdown cancellation retains selection and restores map editing on return
to waiting. Control changes preserve code, members/reservations, other settings
and existing wait/countdown deadlines. Public becomes eligible for Quick play;
Private remains code-joinable and excluded from automatic assignment.

The client uses the same session socket/request counter. It retains at most 32
unsettled control IDs with their original room context, removes them on settlement
or failed send, and releases them with the socket. Unknown/duplicate/old-context
results cannot update the UI. No automatic resend, socket, view subscription or
timer is added. [Verification and limits](LOBBY_ADMISSION_CHECKS.md#host-label-and-host-only-lobby-controls).

#### Implemented clock probe

**Authorization:** User's waiting-page countdown task, 2026-10-14. **Status:**
Implemented; [verification record](LOBBY_ADMISSION_CHECKS.md#waiting-page-player-count-room-code-and-countdown).
Implements the Approved four-timestamp exchange in
[TIMING.md](TIMING.md#browser-clock-alignment-recommendation). The event names and
fields below are implemented choices that were not separately approved.

```json
{ "protocolVersion": 1, "type": "clock:ping", "requestId": "req_4", "payload": {} }
{ "protocolVersion": 1, "type": "clock:pong", "requestId": "req_4",
  "payload": { "receivedAtMs": 120000.5, "sentAtMs": 120000.75 } }
```

`receivedAtMs` (t1) and `sentAtMs` (t2) are the server's monotonic session clock when
the request arrived and just before the reply; the browser keeps t0/t3. The ping
carries no time, so the server never derives timing from client values. It uses the
connection's existing `req_N` counter, is answered before and without any admission,
and registers no result record, room, or membership. The reply is valid only when both
values are finite, nonnegative, and `sentAtMs >= receivedAtMs`. A malformed ping gets
the usual `system:error`. Neither message reaches room subscribers.

#### Proposed chat request

```json
{
  "protocolVersion": 1,
  "type": "chat:send",
  "requestId": "req_2",
  "roomId": "room_33333333-3333-4333-8333-333333333333",
  "payload": { "text": "Ready?" }
}
```

Blank and duplicate nicknames are rejected; Bader requires unique nicknames,
distinct characters, and a separate Host label; P1–P4 badges are removed. Room-local normalized uniqueness, conflict feedback without
rerouting, membership-bound name claims, and rematch-name protection are Approved.
Nickname format/editing and room chat rules are Approved in GAME_RULES.md
section 8, including length/rate/history and availability after elimination/results.
Character selection is Approved in ASSETS.md section 8. Its request/update fields
are Proposed in the [character-selection contract below](#character-selection-request-recommendation)
and are omitted from this join example.
The [nickname/chat decision record](../product/GAME_RULES.md#8-nickname-and-chat-decisions) records
the approved unique-name requirement, scope/comparison/claim policy, visible
identity without numeric badges, nickname format/editing, and room chat
audience/limits/history.
The [Approved chat contract](#chat-delivery-and-history-recommendation)
below supplies history, acceptance, and error fields, approved by Bader on
2026-10-12; validators, delivery, and integration remain pending.

The [approved room-assignment policy](../product/GAME_RULES.md#6-approved-room-assignment-and-full-room-behavior)
assigns the oldest eligible waiting/countdown room or creates another lobby.
The [lobby discovery decision](../product/LOBBIES.md) now limits that automatic path to
public Quick play rooms and adds explicit code admission for public and
private rooms. Every lobby exposes a display code separate from its UUID.
The Approved admission contract selects lookup modes and create/join success data;
the example above shows the automatic path. Full room fields retain their separate
status. Explicit selection
follows the [approved code policy](../product/LOBBIES.md#approved-code-policy):
six-letter codes map to the server's current room identity. Invite links and their
URL/prefill fields are outside initial scope. Join request/result fields and join-specific rejection codes are Approved above;
validators/dispatch remain pending.
The [host controls](../product/LOBBIES.md#approved-host-controls) and host map-choice
authority are Approved; the [host setting contract below](#host-setting-request-recommendation)
was Approved by Bader on 2026-10-12 for control requests/results and setting field names. Host roster/full-room
fields remain Open. Explicit target
failures must not silently route elsewhere. Admission must apply due
deadlines first and preserve one membership for repeated joins from the same
connection. Normal fullness routes to another room; only exhausted server
capacity produces a capacity failure. Remaining event/entity fields and resource budgets retain their separately
recorded statuses before integration.

The [approved post-match policies](../product/POST_MATCH.md) require one shared
rematch destination, confirmed membership transfer, same-connection player identity,
fresh match state, and finished-room deletion at 60,000 ms after match end or when
empty. Expiry releases membership and server resources while preserving local
results/replay and healthy connections for later joins. Keep the rematch reference
bounded to the destination's lifetime. Exact transfer/expiry/reference payloads
and acknowledgements remain Open; this approval adds no event names to the draft.

### Character selection request recommendation

**Prepared:** 2026-10-12. **Decision status:** Proposed; awaiting Bader's approval.
**Implementation status:** Not started; validators, chooser, dispatch, and integration checks pending.

**Recommendation:** Use `player:select-character` for the existing optional
lobby chooser. A player sends their current room and the requested character ID;
the server commits a valid switch, returns a private final outcome, and publishes
the confirmed roster. This selects wire fields and feedback; the
[selection rules](../art/ASSETS.md#8-approved-character-selection), catalog,
automatic admission, and cosmetic-only appearances are already Approved.

| Proposed boundary | Contract |
| --- | --- |
| Request | Browser → server only. Require version 1/type/requestId/object payload and top-level current `roomId` in the Approved room-ID format; no `matchId`. Require supported payload field `characterId`, exactly one of the Approved five lowercase character IDs. No case conversion, default, or coercion |
| Authority | The connection supplies the player and membership. Reject sender playerId/nickname, host/role, ownership/availability, position, and gameplay-stat/outcome claims at envelope/direct payload locations. Preserve harmless-extra-field compatibility and copy only supported validated fields |
| Phase | Any current member may choose while waiting/counting down, including the departure portion. Apply due deadlines before authorization; playing, eliminated-in-play, and results cannot change appearances. This is not a host-only control |
| Commitment | Check availability and claim the new character/release the old one atomically. For competing requests, the first valid request in server processing order succeeds; the loser keeps their previous choice. Selecting one's current character is an unchanged success only while the phase permits selection |
| Accepted result | Use the Approved private `request:result`, original requestId, and `payload: {status: "accepted", data: {roomId, characterId}}`. Both data fields are required and reflect this operation's confirmed assignment; they cannot replace a newer shared roster |
| Rejected result | Use the Approved rejected wrapper without success data. Proposed domain codes: `NOT_IN_ROOM`, `WRONG_CONTEXT`, `CHARACTER_LOCKED`, and `CHARACTER_TAKEN`, for absent membership, another room, closed selection phase, and another member's character respectively. Invalid field values, authority claims, and request-capacity failures retain their Approved common validation/outcome policy |
| Shared roster | An actual switch publishes the resulting full `room:update` with its Approved next revision. Each server-identified member's roster entry carries the catalog `characterId`. Add no separate character broadcast or match publication sequence. Remaining complete room/member snapshot fields are a separate decision |
| Unchanged/duplicate | Unchanged success creates no revision/broadcast/countdown reset. Cached duplicates return the original outcome without another switch; pending duplicates do no extra work. Conflicting reuse and evicted results retain common handling; no automatic resend |

Proposed request example:

```json
{
  "protocolVersion": 1,
  "type": "player:select-character",
  "requestId": "req_3",
  "roomId": "room_33333333-3333-4333-8333-333333333333",
  "payload": { "characterId": "mike" }
}
```

**Order and lifecycle:** Register/deduplicate using the Approved common contract,
validate fields, then authorize current membership/phase and availability before
mutation. No asynchronous gap may split the switch. A delayed old-room request
cannot change a destination membership. A due match start locks its appearances
before a later selection can execute. Healthy rematch transfer tries the outgoing
appearance as a preference with first-free fallback under ASSETS.md; seats do not
reserve characters for undecided returnees. Private outcomes cannot rewrite an
ongoing match, completed result, replay, or a later confirmed selection.

**Player-visible behavior:** The existing five-portrait Rel3c chooser displays
the confirmed choice and Taken labels. While a request is pending, disable
further selection submissions and show pending feedback without optimistically
claiming/releasing a character. Rejection keeps the previous choice and explains
the reason; shared roster data owns the final display. Retire pending screen
feedback on room/screen change and ignore old-context responses. Add no readiness
step, automatic retry, or character abilities.

**Reason/impact:** A narrow room-scoped intention prevents changing another
player's appearance or bypassing the match-start lock. Private feedback explains
conflicts; the shared roster keeps all players consistent. Identity, gameplay
stats, room capacity, start deadlines, and automatic assignment retain their
Approved rules. **Owner:** Hussain for validation/commitment; Bader for chooser
and confirmed portraits. **Reviewers:** Qasim and both affected owners.
**Dependencies:** Approved catalog/selection, common responses, registration,
room revisions, lifecycle/admission, remaining room/member schema, and C2/C11
integration in [PROJECT_PLAN.md](../planning/PROJECT_PLAN.md#6-hussains-tasks-joining-waiting-chat-connections-and-map-artwork).

**Acceptance when implemented; checks pending:** Fixtures cover all five IDs,
missing/wrong/unknown/case-altered values, stale context, authority claims,
harmless additions, result data, and domain codes. Supplied-deadline checks cover
waiting/countdown/departure, exact match start, unchanged choices, and unchanged
timers. Race two clients for one character: one switch, preserved losing choice,
distinct roster, one changed revision. Check duplicates after a later switch,
leave/release, failed admission, rematch preference conflict, and late replies
after transfer. Verify pending/Taken/confirmed feedback and cleanup in Chrome/
Firefox with two/four clients, and unchanged offline replay appearances after
later selections. This recommendation creates no event implementation.

<a id="host-setting-request-recommendation"></a>

### Approved host setting request contract

**Prepared:** 2026-10-12. **Approved by Bader:** 2026-10-12. **Decision status:** Approved.
**Implementation status:** Classic Lobby exposes Host controls over `/ws`.
Full Approved-contract alignment and integrated checks remain pending.

**Approved decision:** Use two explicit setting requests, `room:set-map` and
`room:set-visibility`, with private final outcomes and shared authoritative room
updates. Their different editing deadlines make separate intentions easier to
validate than a general settings patch. Host authority, map defaults/lock, and
Public/Private behavior are already Approved; this selects wire fields and feedback.

| Approved request/response | Contract |
| --- | --- |
| Common request | Browser → server only. Require version 1/type/requestId/object payload and top-level current `roomId`; no `matchId`. The connection supplies identity and the server checks the current host, never a claimed role or host UUID |
| `room:set-map` | Required supported payload field `mapId`, exactly `super_meth_lab` or `desert_rv`. Accept only for the current host in waiting, before the countdown lock. Clients send no layout, cells, seed, walls, blocks, or gameplay values |
| `room:set-visibility` | Required supported payload field `visibility`, exactly `public` or `private`. Accept only for the current host in waiting/countdown, including the final departure portion of countdown; playing/results cannot edit it |
| Field validation | No coercion/defaults. Missing/unknown catalog or visibility values fail common validation. Ignore harmless additions, but reject the other setter's supported field, contradictory context, and forbidden identity/authority/geometry claims at envelope/direct payload locations |
| Accepted map result | Private Approved `request:result` with original requestId and `payload: {status: "accepted", data: {roomId, mapId}}`; both data fields required, from the committed setting at this operation |
| Accepted visibility result | Private Approved `request:result` with original requestId and `payload: {status: "accepted", data: {roomId, visibility}}`; both data fields required, from the committed setting at this operation |
| Rejected result | Approved rejected wrapper without success data. Approved domain codes: `NOT_IN_ROOM`, `WRONG_CONTEXT`, `NOT_HOST`, `ROOM_NOT_EDITABLE`, and map-only `MAP_LOCKED` for countdown. Common malformed/authority/request-capacity codes remain separately Approved |
| Shared setting fields | On an actual change, publish the resulting full `room:update` with its Approved next room revision. Its payload uses `mapId` and `visibility` as named above. This selects these two fields, not the remaining full-room/host/position/deadline schema |

**Map size, decided 2026-10-29.** The lobby demo also accepts `room:set-map-size`
with payload `mapSize` of exactly `15`, `13`, or `11`. The same host and waiting
lock as `room:set-map` applies, and the published room update carries `mapSize`.
This does not change the lab/desert `mapId` catalog above. The accepted result
uses the lobby preview's existing empty `data` object.

**Validation and races:** Register/deduplicate first. Validate fields, then
current membership/context, current host, and phase/lock before changing state.
Apply due lobby deadlines before authorization. If a map request is processed
after countdown begins, reject with `MAP_LOCKED`; waiting restored by an Approved
countdown cancellation permits later fresh requests. Playing/results use
`ROOM_NOT_EDITABLE`. A departed host's delayed command cannot act as the new host.
Serialize visibility with joins: an admission committed before switching to
Private remains; later Quick play requests follow the new visibility. Code joins
remain available for either setting.

**One operation, one outcome:** Commit only the requested setting, then publish
changed state and settle the private result. A request selecting the current
value is an accepted unchanged result only after the same host/phase checks;
it consumes no room revision or shared publication. Matching duplicates return
their original available result without another change/publication. Preserve
room code, members, reservations, wait/countdown deadlines, chat, and gameplay
randomness. These requests never create rooms, restart timers, or start matches.

**Player experience:** Show the last confirmed setting to all members. The host
selects a value and sees a pending indication; disable that control while its
request is pending. Apply displayed settings from newer validated room updates,
not an optimistic selection or private result. A result settles feedback for
its original operation; cached older accepted data cannot roll back newer room
state. On rejection keep the confirmed setting and show readable feedback.
Host loss, phase changes, context retirement, and connection failure update the
controls under existing session/manual-recovery policies; add no auto-resend or
new request timeout. Non-host controls are read-only; map controls explain the
countdown lock, while visibility remains editable until arena start.

**Reason and impact:** Small explicit requests avoid accidentally changing both
settings when only one remains editable. Shared room revisions keep everyone's
display consistent; private results explain failures without replacing room
authority. This adds two Approved event names, no dependencies or new host powers.
No Start/kick/ban/rule editing is introduced.

**Owner:** Hussain for schemas, server operations, and lobby controls.
**Reviewers:** Bader for pending/confirmed presentation and session cleanup;
Qasim for map selection, seed isolation, and countdown boundaries.
**Dependencies:** Approved host/map/visibility rules, catalog IDs, validation,
request outcomes/deduplication, room revisions, and browser session interfaces.
Full-room schema/publication cadence and resource policies remain separate work.

**Acceptance when implemented; not yet run:** Fixtures cover both request/result
branches, wrong contexts, unknown values, forbidden claims, and domain codes.
Check non-host/departed-host requests, countdown-start races, cancellation/unlock,
final-departure visibility changes, host transfer, unchanged requests, duplicate
outcomes, and preservation of code/timers/seed state. Race Quick play with a
Private switch and verify code admission still works. With two then four clients
in Chrome/Firefox, check converged settings, pending/disabled feedback, no cached
result rollback, correct control locks, and disposal across room transitions.

Use disabled controls through Rel3c's supported bindings. [MDN's disabled-control
reference](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Attributes/disabled)
documents browser control behavior; server authorization is still required.
Our two event names and success fields are Approved project choices, not browser standards.

### Leaving

<a id="leave-request-recommendation"></a>

#### Leave request recommendation

**Prepared:** 2026-10-12. **Decision status:** Proposed; awaiting Bader's approval.
**Implementation status:** Not started; validation, cleanup, and browser checks pending.

**Recommendation:** Use `player:leave` with the current room ID and an empty
supported payload. Release membership through the existing departure operation,
confirm completion with `request:result`, then close the session connection.
The room context prevents a delayed old-room request from leaving a newer rematch.
This is part of the existing Message and entity data decision; add no counted row.

| Proposed boundary | Contract |
| --- | --- |
| Request | Browser → server. Require version 1/type/requestId/object payload and top-level `roomId` in the Approved UUID format; no `matchId`. Payload has no supported fields. Ignore harmless additions; reject identity, role, position, lives, outcome, and contradictory context claims at envelope/direct payload locations |
| Membership | The connection identifies the player. Apply due session deadlines first. If joined, require the named room to equal current membership; otherwise reject with proposed `WRONG_CONTEXT` and leave membership/connection unchanged |
| Already released | If membership has already been released, for example by finished-room expiry, accept an unchanged departure and close this connection. This grants no membership or authority over the named room |
| Successful outcome | After committed departure, enqueue a private `request:result` with the original requestId and `payload: {status: "accepted", data: {}}`, then initiate normal WebSocket closure with status 1000. The empty result confirms that this session has no remaining membership; it carries no authoritative match outcome |
| Failure | Use the Approved rejected wrapper/common validation codes, plus proposed `WRONG_CONTEXT`. Ordinary rejection does not close the session. Connection loss still follows the existing disconnect policy |

Example of the Proposed request:

```json
{
  "protocolVersion": 1,
  "type": "player:leave",
  "requestId": "req_5",
  "roomId": "room_33333333-3333-4333-8333-333333333333",
  "payload": {}
}
```

**One departure:** Register/deduplicate under the Approved request policy. Once
accepted, stop admitting further intentions on this closing session and release
membership once. A duplicate request or later socket close/error cannot repeat
forfeiture, timer changes, host transfer, or cleanup. Sending a result is not
proof the browser received it; do not wait for a client acknowledgement to finish
server cleanup. No new close timeout or automatic resend is selected here.

**Existing consequences:** Waiting/countdown departures preserve or cancel the
timer under GAME_RULES.md's Provisional policy. Transfer host ownership and
delete an empty room under Approved rules. In an active match, forfeit immediately,
clear held input, and retain placed bombs while play continues. Decide any final
outcome through the Approved whole-step rules; completed results never change.
Publish the resulting authoritative state to remaining members. Notification
and full snapshot fields remain separate decisions; no new leave broadcast is
selected here. Transport loss uses the same idempotent departure path under the
[Approved heartbeat policy](TIMING.md#approved-heartbeat-and-disconnect-detection).

**Player experience:** When Leave is requested, clear held input, stop refreshes,
and disable repeat Leave/other session intentions while pending. On accepted
completion or session closure, dispose the session resources and return to
nickname entry with the name prefilled. Preserve any completed local result and
replay under [POST_MATCH.md](../product/POST_MATCH.md). If rejected while still
connected, display the reason, restore controls from current confirmed state,
and require fresh movement input. Add no automatic retry, reconnect, or new grace
period. After a lost connection, use the existing manual recovery behavior.

**Reason/impact:** Explicit room context protects a new membership from stale
commands. One shared departure operation prevents Leave and socket closure from
counting twice. The private result confirms cleanup without becoming a second
source of match state. This selects wire fields and normal closure ordering;
the underlying Leave, forfeiture, and identity policies remain unchanged.

**Owner:** Hussain for validators, session departure, and Leave controls.
**Reviewers:** Qasim for forfeiture/outcome/timers; Bader for Rel3c cleanup,
nickname preservation, and replay continuity.
**Dependencies:** Approved request outcomes/deduplication, identity lifecycle,
host/departure rules, session boundaries, and Provisional lobby timing. Remaining
notification/snapshot schemas and resource budgets retain their separate statuses.
**Acceptance when implemented; checks pending:** Verify valid/invalid requests,
wrong-room commands after rematch, already-expired membership, cached duplicates,
and close/error races. Cover host/last-member exits, countdown cancellation,
active forfeiture with retained bombs and one final outcome, results immutability,
and no new requests on a closing session. In Chrome/Firefox, confirm the private
result precedes normal closure when delivered, rejection preserves membership,
input/subscriptions/socket resources are disposed, nickname/replay are retained,
and another client's room continues normally. No Leave flow is implemented here.

#### Implemented lobby-preview departure

The retired lobby preview used the following stand-in behavior. The Proposed
Leave acknowledgement/context contract above keeps its separate decision status.

The server requires a canonical `req_N` and object payload; additive fields are
ignored, including claimed sender/room IDs. It determines membership from the
connection, removes it, publishes the committed roster to remaining members,
deletes an empty waiting room, and closes the departing socket with code 1000.
Close uses the same idempotent departure function before deleting the connection
record; there is no separate leave acknowledgement. Countdown/game integration
is outside this slice. Waiting/countdown departures follow GAME_RULES.md's
selected provisional policy. A detected active-match disconnect or explicit leave
forfeits immediately, clears held input, and retains placed bombs during continuing
play; no active-match reconnect/grace period is allowed. Notify remaining players
that the participant left. Exact notification fields/events remain Open; transport detection follows the
[Approved heartbeat policy](TIMING.md#approved-heartbeat-and-disconnect-detection). This draft
payload does not settle notification schemas.

### Movement and placing a bomb

<a id="movement-and-bomb-request-recommendation"></a>

#### Approved movement and bomb request contracts

**Prepared:** 2026-10-11. **Approved by Bader:** 2026-10-12. **Decision status:** Approved.
**Implementation status:** Not started; validators, dispatch, and integrated checks pending.

**Approved decision:** Make `player:move` a held-direction intention with a
movement sequence, and `player:bomb` a one-shot request with no gameplay values
in its payload. Use an explicit room context for lobby movement and an explicit
match context for combat. The connection supplies identity. These select exact
request fields and feedback behavior; the Approved controls/rules remain unchanged.

| Approved request field | Contract |
| --- | --- |
| Common fields | Both require `protocolVersion: 1`, their `type`, canonical connection-scoped `requestId`, and an object `payload`. Both are browser → server only; enforce the Approved 8 KiB whole-message limit |
| Lobby movement | `player:move` requires top-level `roomId` and no `matchId`. Validate current admitted membership. Allow during waiting/countdown free movement, stop at the Approved final-3,000-ms departure cue, and reject during boarding/playing/results |
| Arena movement | `player:move` requires top-level `matchId` and no `roomId`. Validate the current admitted match and a live, non-eliminated participant; allow only during active gameplay |
| Movement payload | Require `inputSeq` as a positive safe integer and `direction` as exactly `up`, `down`, `left`, `right`, or `none`. No coercion/default, diagonal direction, client position, distance, elapsed time, or claimed receipt time |
| Bomb context/payload | `player:bomb` requires top-level `matchId` and no `roomId`; supported payload fields are empty, normalized to `{}`. Allow only for a live participant in an active arena match; no movement `inputSeq` |
| Supported/extra fields | Preserve Approved harmless-addition compatibility. Ignore harmless additions, but reject contradictory context/movement fields and forbidden authority claims at their defined request locations. Client sender IDs, coordinates/cell, bomb IDs, fuse/range/capacity, lives, damage, or victory cannot become normalized gameplay input |

Server normalization supplies the connection-derived player ID, receipt time,
and accepted processing order. Movement additionally carries its validated
context/direction/input sequence; bomb placement carries its match/request
identity. The server chooses the bomb's cell, ID, fuse, captured range, and
legality from authoritative state. Exact internal input-record types remain
separate from this wire contract.

**Movement feedback:** Successful processing sends no private accepted result
for every 100-ms held-direction refresh. Settle once on the server and retain its
completed no-response marker under the Approved request-cache policy. Shared
snapshots confirm completed processing through the Approved per-player settled
watermark, effective direction, application match time, and server-clock expiry
reference. Retire successful local movement tracking from that watermark instead
of waiting for a private response. Browser `send()`/server receipt alone confirm
none of it; lobby and match snapshot field names/timelines still need agreement.

Rejected movement uses `request:result` rejected with the same request ID. The
browser relates it to its local context/input sequence and retires that estimate.
Invalid/context-mismatched requests cannot change direction or renew freshness;
admitted expired intentions settle under the Approved watermark policy.
Reconciliation discards superseded estimates using confirmation and effective
direction. Never replay old commands or automatically resend them.

**Bomb feedback:** After the rules actually place the bomb, return `request:result`
accepted with the supported data `{ "matchId": "<current match ID>",
"bombId": "<server-generated bomb ID>" }`. This confirms placement occurred,
even if existing flames immediately detonate it in the same step; it does not
promise that the bomb still exists. Render hazards only from authoritative
publications/transitions, never from the private result or local prediction.
Rejected placement returns the Approved rejected wrapper without success data.
Matching duplicate requests retain the original disposition and create at most
one bomb.

**Approved domain rejection codes:** Both may use `NOT_IN_ROOM`, `WRONG_CONTEXT`,
or `PLAYER_NOT_ACTIVE`. Movement additionally uses `MOVEMENT_LOCKED` for a
nonwalking lobby phase, `STALE_INPUT` for an older movement number, and
`INPUT_EXPIRED` for an admitted intent expired before use. Arena requests may
use `MATCH_NOT_ACTIVE`; bombs additionally use `BOMB_CAPACITY_REACHED` or
`BOMB_CELL_BLOCKED` for a cell prohibited by the Approved placement rules.
Flames alone do not prohibit placement; they cause the Approved immediate chain.
Existing common invalid-field/authority/capacity codes remain unchanged. These
domain codes are Approved here and use readable plain-text messages.

**Lifecycle/order:** Follow atomic registration, duplicates, and pending limits
before event validation. Preserve receipt/processing order, movement sequence
contexts, and the 500-ms stale-input deadline. Bombs do not depend on movement
sequence progression. Apply due lobby deadlines before evaluating movement
phase. The departure cue locks movement within the countdown; this adds no new
room phase. Follow Approved held-input reset on boarding, elimination, results, context
changes, chat/focus loss. Reject delayed old-context inputs rather than retargeting
them. Ordinary rejection adds no disconnect/forfeit or automatic reconnect/resend.

**Reason and impact:** Explicit context prevents a delayed lobby command from
moving an arena player. Shared snapshot confirmation avoids an extra success
response for every refresh; bomb results give clear one-shot feedback without
predicting hazards. Hussain, Qasim, and Bader can consume the same request contract.
No new dependency or wire event is added by this decision.

**Owner:** Hussain for validators/adapters/context admission. **Reviewers:** Qasim
for rule disposition/confirmation; Bader for input/prediction and feedback.
**Dependencies:** Approved validators, request outcomes, input delivery/ordering,
gameplay rules, and browser session interfaces. Lobby geometry/timeline, full
snapshot/entity schemas, and numeric rate/input/queue budgets remain Open.

**Acceptance when implemented; not yet run:** Fixtures cover room/match context,
missing/contradictory IDs, positive safe-integer sequences, direction/stop enums,
forbidden authority, harmless extras, empty supported bomb data, and result branches.
Check stale/expired input cannot renew movement, every admitted request settles
once, and refresh successes need no private acknowledgement. Exercise boarding
cutoff/cancellation, chat/focus reset, movement rejection reconciliation, duplicate
bombs, capacity/blocked-cell failures, and same-step detonation after successful
placement. Two real clients then four players must agree; test Chrome/Firefox.
The two request examples below illustrate this Approved contract; they do not
approve remaining snapshot/entity schemas.

```json
{
  "protocolVersion": 1,
  "type": "player:move",
  "requestId": "req_3",
  "matchId": "match_44444444-4444-4444-8444-444444444444",
  "payload": { "inputSeq": 1, "direction": "right" }
}
```

The Approved payload represents the Approved held-direction controls with `up`,
`down`, `left`, `right`, or `none` to stop. It never supplies distance or elapsed
time. No diagonal movement is allowed; the most recently pressed held movement
key wins, releasing it restores the most recent remaining held key, and repeats
do not change priority. Controls are WASD/arrows and Space, with one bomb request
per fresh press. See [GAME_RULES.md](../product/GAME_RULES.md#4-approved-movement-and-controls).
Delivery timing, stale-input stopping, and keyboard fallback are Approved in
[the movement-delivery policy](TIMING.md#approved-movement-delivery). Exact
payload fields are Approved above; input sequence allocation/order is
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
request-ID duplicate contract. The empty supported payload and placement-result
fields/codes are Approved above; validators, dispatch, and integration remain pending.

## 4. Server messages for joining, waiting, and chat

Earlier illustrative join acknowledgement: `player:joined` to the joining connection.
That candidate is superseded by the Approved `request:result` wrapper and the
[Approved admission metadata](#lobby-admission-request-recommendation). It is not
a selected additional event. The following room snapshot remains illustrative;
its fields need separate approval before live joining can be completed:
### Implemented room membership messages

**Authorization:** User's Server Join Handling + Room Updates request, 2026-10-12.
**Decision status:** Authorized minimal implementation for this slice; team review
pending. This does not approve the later lobby/game schemas. Bader's 2026-10-11
approval of `request:result`/`system:error` supersedes `player:joined` as the final
join acknowledgement and `system:error` as the report of a final join rejection
([contract](#request-outcome-response-recommendation)); the stand-ins below remain
implemented until the [Approved admission data](#lobby-admission-request-recommendation)
is wired into this preview.
**Reason/impact:** Reuse the existing proposed `player:joined` acknowledgement and
`system:error` mechanism with the Approved envelope rather than create another
protocol. Reuse the actual `Room`/`Player` representation for public membership.
The following exact fields are implemented in
[room.ts](../../src/shared/protocol/room.ts), with shared contract fixtures.

`player:join` keeps its existing required string nickname and canonical `req_N`.
Server content validation precedes room creation. The lobby entry extension below
now admits waiting/countdown public rooms after due deadlines; full/ineligible rooms
are skipped in server creation order, and a new room
uses `room_<server UUID v4>`. `addPlayer()` enforces capacity, room-local normalized
name uniqueness, and one membership per identity. No extra player UUID is allocated.
Unknown additive fields are ignored and grant no authority. Unsupported/unknown/
wrong-direction/binary messages cannot mutate rooms.

Successful admission sends `player:joined` to the joining connection, after commit:

```json
{
  "protocolVersion": 1,
  "type": "player:joined",
  "requestId": "req_1",
  "roomId": "room_33333333-3333-4333-8333-333333333333",
  "payload": { "playerId": "11111111-1111-4111-8111-111111111111" }
}
```

Then broadcast `room:update` only to current members of that room. Its payload
contains `phase` and a maximum-four array of `{ id, nickname }` players in admission
order, copied from the actual room. No sockets or gameplay fields are serialized:

```json
{
  "protocolVersion": 1,
  "type": "room:update",
  "roomId": "room_33333333-3333-4333-8333-333333333333",
  "payload": {
    "phase": "waiting",
    "players": [
      { "id": "11111111-1111-4111-8111-111111111111", "nickname": "Bader" },
      { "id": "22222222-2222-4222-8222-222222222222", "nickname": "Qasim" }
    ]
  }
}
```

Repeated valid joins return the existing `player:joined` assignment with the
current request ID and keep the originally accepted nickname. They allocate no
room/player and publish no additional mutation update. Matching duplicate IDs
return their retained outcome; changed or unavailable IDs are rejected as described above.

Failures unicast the existing error mechanism with readable feedback:

```json
{
  "protocolVersion": 1,
  "type": "system:error",
  "requestId": "req_1",
  "payload": { "code": "INVALID_NICKNAME", "message": "Enter a nickname before joining." }
}
```

Codes are `INVALID_MESSAGE`, `UNSUPPORTED_VERSION`,
`INVALID_NICKNAME`, `NICKNAME_TAKEN`, and `ROOM_FULL`. Use `requestId: null` when
common preflight/ID validation cannot correlate the request. Failed admissions
publish no update. The client forwards validated failures to Rel3c feedback and
retains the draft; accepted IDs/room state remain in the session network layer
through `getRoomId()`, `getRoomState()`, and `subscribeRoomMessages()`.
Snapshots for another room or identity are ignored; close clears session data.

**Implementation/checks:** Implemented; automated contract, server, client, and
headless browser evidence is recorded in
[ARCHITECTURE.md](ARCHITECTURE.md#server-join-and-room-updates-check).
**Pending:** Full lobby scene, room revisions, heartbeat, outbound/rate/resource budgets, and game lifecycle. Host map/visibility controls are implemented above. Codes/visibility,
initial/transfer Host, reservation-aware admission, supplied-time deadlines and
Approved result retention are implemented in the lobby entry extension above. Changing a required payload type requires the
Approved version/compatibility review. No proposed fields below are implemented
by this membership slice.

### Future waiting and chat integration

The approved lobby presentation is Los Pollos Hermanos, with creator/current-host
map selection and characters boarding/departing in the RV before arena spawn;
see [LOBBIES.md](../product/LOBBIES.md#approved-los-pollos-hermanos-lobby-and-rv-departure).
Before full scene integration, review the scoped host/setting fields and controls, and agree the scene layout
identifier, and deadline synchronization. Free walking followed by automatic
boarding is Approved; agree
lobby position/facing/input schemas and server boundary validation; gameplay
requests scoped to an active match cannot silently double as lobby movement.
The sample above omits these pending fields and does not constitute a complete
Los Pollos lobby contract.

The final-3,000-ms departure timing is Approved in LOBBIES.md and driven by the
countdown deadline; it introduces no new server phase. Its cosmetic paths/vehicle motion cannot overwrite
authoritative lobby positions, change corner spawns, or trigger match start.
Keep pending movement tuning/schemas and departure timing explicit; match replay
starts with
authoritative arena data, not lobby animation or client acknowledgements.

The actual `RoomPhase` type uses `waiting`, `countdown`, `playing`, and `finished`.
`playerCount` must equal the number of listed participants; five active players
are never admitted. Deadline fields are `null` when their timer is inactive.
During an authorized countdown, publish its end time and any cancellation through
the same message. Clients display the shared deadline rather than start their own
independent ten-second timers. Clock-offset estimation is implemented as the
[clock probe](#implemented-clock-probe); its accuracy under controlled latency must
still be measured before synchronized countdown/RV timing is called complete.

The membership-only example does **not** implement the selected provisional
policy in [GAME_RULES.md](../product/GAME_RULES.md): the second arrival begins the 20-second
wait, then two or three players start a ten-second countdown at expiry; four
arrivals during the wait start it sooner. Countdown joins preserve its deadline,
as do departures leaving at least two; fewer than two cancels the timer. In an
active waiting/countdown phase, publish the corresponding deadline rather than
the membership-only payload above. Bader must still obtain evaluator
clarification before final approval; clock/payload details remain proposals.

<a id="chat-delivery-and-history-recommendation"></a>

### Approved chat delivery and history contract

**Prepared:** 2026-10-12. **Approved by Bader:** 2026-10-12. **Decision status:** Approved.
**Implementation status:** Not started; validators, delivery, and browser checks pending.

**Approved decision:** Send room-scoped text intentions, publish one authoritative
message to all members after acceptance, and send a separate retained-history
batch once to each newly admitted member. Use the Approved request/result and
chat ID conventions. This supplies wire fields; the Approved channel, text,
rate, retention, input-focus, and replay policies remain unchanged.

| Approved event/field | Contract |
| --- | --- |
| `chat:send` | Browser → server. Require the common version/type/requestId/object-payload envelope, top-level current `roomId`, no `matchId`, and string `payload.text`. No client message ID, sender UUID/nickname, or timestamp at the envelope/direct payload locations. Ignore harmless additions; reject forbidden authority and contradictory context claims |
| Admission | Validate current connected membership and a still-existing room after due session deadlines. Permit waiting/countdown/playing/results, including eliminated members. An old room ID cannot retarget a delayed send after transfer |
| Canonical text | Apply GAME_RULES.md's Approved normalization and Unicode/size checks. Membership and text validation precede chat allowance spending. The Approved incoming-message allowance and whole-request byte cap remain separate |
| `chat:message` | Server → every current member, including the sender. Require version/type/roomId, top-level `serverTimeMs` at acceptance, and payload fields `messageId`, `playerId`, `nickname`, `text`. Values are the accepted `chat_N`, connection-owned UUID, canonical nickname at acceptance, and canonical text; no requestId, matchId, or room revision |
| Accepted send result | Private `request:result` with the original requestId and `payload: {status: "accepted", data: {roomId, messageId, text}}`. All three data fields are required and match the stored/broadcast message. This confirms server acceptance/storage, not delivery to every browser |
| Rejected send result | Approved rejected wrapper without success data. Approved domain codes: `NOT_IN_ROOM`, `WRONG_CONTEXT`, `CHAT_TEXT_INVALID`, `CHAT_TEXT_TOO_LONG`, `CHAT_RATE_LIMITED`, and `CHAT_ID_EXHAUSTED`. Missing/wrong-type fields use the Approved common validation codes. Plain-text feedback preserves the draft; ordinary rejection adds no disconnect or automatic resend |
| `chat:history` | Approved server → newly admitted member event. Require version/type/roomId, top-level batch `serverTimeMs`, and `payload.messages`: an array of 0–100 accepted records in increasing chat-number order. Each record requires `messageId`, `playerId`, `nickname`, `text`, and its original acceptance `serverTimeMs`. No requestId, matchId, or room revision |

**Accept once:** Register/deduplicate under the Approved request policy. After
membership, text, allowance, and counter checks pass, spend one allowance,
allocate the next chat ID, and store the canonical entry as one synchronous
room operation. Then enqueue its live publication and private result. A matching
duplicate returns the original available outcome without another broadcast,
history entry, chat ID, or allowance charge. Stop before chat counter overflow;
reject without mutation rather than wrapping IDs. Identical text sent under a
fresh request ID is a new message subject to the same limits.

**History before live delivery:** On successful admission, confirm destination
membership before applying its chat. Take the current retained batch and enqueue
exactly one history event, including an empty array for a fresh room, before
subsequent destination live chat. Serialize admission/history enqueue with chat
acceptance; do not await network delivery inside that operation. Existing members
receive no history rebroadcast. A repeated join without new admission does not
restart history. Keep this batch separate from frequent room/match snapshots.

**Client display and correlation:** Validate the complete event/batch before
committing it. Check current confirmed room ID, deduplicate by `(roomId,
messageId)`, sort by the numeric chat suffix, and retain only the latest 100.
Use bounded retained IDs and an eviction watermark so old duplicates cannot
reappear; never keep a growing all-time ID set. Retained historical names remain
valid after their sender leaves; do not look them up from the current roster.
The live event supplies the displayed row, including the sender's own row;
the private result settles the send and must not append a second row. Clear
only the submitted draft on acceptance, preserving edits typed while pending.
Arrival of a result before/after a live event must not change these roles.

A transfer clears old chat only after successful destination admission. A
failure preserves it. Ignore delayed old-room events/results for the new room's
chat/draft, and start a new empty channel for a rematch. Keep chat outside room
revisions, match publication sequence, and replay capture. This adds no automatic
history recovery, persistence, extra channels, or reconnect policy.

**Reason and impact:** One server-owned entry gives every player the same text,
sender snapshot, and order. Separate initial history avoids repeatedly attaching
up to 100 messages to movement snapshots. Correlated outcomes allow reliable
draft feedback without optimistic duplicate rows. A batch of 100 valid messages
can exceed the client-request limit; server-message bytes/backpressure are a
separate Open resource decision, not implicitly limited to 8 KiB here.

**Owner:** Hussain for shared schemas, server delivery, and chat UI.
**Reviewers:** Bader for Rel3c/input/session transitions; Qasim for isolation and
absence of rule side effects. **Dependencies:** Approved chat rules, IDs,
deduplication/results, shared validation, browser session boundaries, and room
admission/transfer policy; exact admission schemas and outgoing budgets have
separate statuses.

**Acceptance when implemented; not yet run:** Cover normalization, malformed
fields, forbidden sender claims, code/result branches, rate refill, and counter
exhaustion without mutation. Race admission with chat acceptance: history comes
first and every accepted entry appears once. Exercise duplicates, 101+ messages,
departed senders, pending draft edits, old-room sends/results, failed transfer,
empty rematches, results/expiry, and eliminated-member chat. Validate entire
history batches atomically. With two then four clients in Chrome/Firefox, verify
shared order/text, text-only Arabic/Latin/emoji rendering, input focus, cleanup,
and that replay contains no chat.

The [WebSockets Standard](https://websockets.spec.whatwg.org/)
defines the browser socket's send and message-event behavior; the application
still owns acceptance and ID deduplication. [MDN's text-content documentation](https://developer.mozilla.org/en-US/docs/Web/API/Node/textContent)
explains plain-text versus HTML rendering. Use supported Rel3c text bindings;
these sources do not mandate our event names or field choices.

The live example below illustrates the Approved chat contract:
Chat delivery follows the [C3 contract](#c3-room-chat-contract), uses server-assigned
sender data, and stays within the room:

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
results players. The Approved contract above selects retained-history/live
delivery, acceptance/error fields, and historical sender snapshots.
Chat is outside recorded match state.

### Implemented movement slice (C5)

**Authorization:** the user's C5 task, 2026-10-17. **Status:** implemented and checked
([record](MOVEMENT_CHECKS.md)); these are scoped implemented choices that follow the
Proposed examples in this document, not formally approved schemas. Movement and the
match-limit configuration (C6, below) are covered: there are no bombs, flames, pickups,
lives or outcomes, and the limit is published but not enforced.

```json
{ "protocolVersion": 1, "type": "player:move", "requestId": "req_7",
  "matchId": "match_44444444-4444-4444-8444-444444444444",
  "payload": { "inputSeq": 4, "direction": "right" } }
```

- **Request:** `direction` is `up`, `down`, `left`, `right` or `none`; `inputSeq` is a
  positive safe integer numbered per match by the browser, consumed only by a message
  actually sent. The sender is the connection. Any client claim about identity,
  position, cell, facing, speed, distance, elapsed time, tick, server time, lives,
  outcome or confirmation, at the top level or in `payload`, makes the request invalid
  (`system:error` `INVALID_MESSAGE`, correlated by `requestId`). Unknown harmless fields
  are ignored. A valid request has no response; requests for no match, another match,
  a departed player, or an `inputSeq` not above the admitted one are ignored without
  changing direction or expiry. It uses the connection's existing `req_N` registry:
  a duplicate is silent and a reused ID with different content is `REQUEST_ID_CONFLICT`.
- **`game:start`:** `roomId`, `matchId`, `seq: 0`, `tick: 0`, `matchTimeMs: 0`, and
  `payload: { rulesVersion, configuration, map, state: { players } }`. `rulesVersion` is
  `movement-slice-1`. `configuration` is `{ matchLimitMs }`, the Approved 300,000 ms of
  logical match time from time 0 (C6; the field name is a scoped implemented choice and
  clients show remaining time as `max(0, matchLimitMs − matchTimeMs)` without ending the
  match locally; clients cannot send it, see [MOVEMENT_CHECKS.md](MOVEMENT_CHECKS.md)). `map` has `settingId` (the room's map ID), `layoutId`
  (`generic_pillars`), `columns`, `rows`, `walls` (one `#`/`.` string per row),
  `blocks` (`[{ x, y }]` cells) and `starts` (`{ [playerId]: { x, y } }` cells).
  Players are keyed by player UUID in room admission order.
- **`game:update`:** `roomId`, `matchId`, increasing `seq`, `tick`, `matchTimeMs`, and
  `payload: { state: { players } }`, sent after every third completed step. Clients
  apply only the current room and match, a greater `seq`, a nondecreasing tick and
  match time, the match's exact player set, and positions inside the map.
- **Player record:** `nickname`, `x`, `y` (body centre in tiles), `facing`,
  `speedTilesPerSecond`, and `movement: { settledInputSeq, acceptedInputSeq,
  direction, appliedAtMatchTimeMs, expiresAtServerTimeMs }`, exactly Qasim's
  `buildPlayerMovementSnapshot` shape. The two time fields keep their separate
  logical-match and server-clock domains. Every member of the room receives the same
  serialized message.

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
protocol fixture does not represent any approved playable-map size;
use the host-selected size and chosen per-map wall list for real match fixtures.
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

<a id="final-match-outcome-recommendation"></a>

### Proposed final match outcome contract

**Prepared:** 2026-10-12. **Decision status:** Proposed; Bader's approval pending.
**Implementation status:** Not started; shared types, validators, rules, delivery,
results, and replay integration checks pending.

**Recommendation:** Use one small final outcome record, shared by rule output,
authoritative final state, results, and replay. Use a fixed reason code and a
winner UUID or explicit null. The Approved winner/draw/timeout/forfeiture rules
stay unchanged; this selects the exact outcome fields and their valid combinations.

| Proposed outcome field | Contract |
| --- | --- |
| Location | Active authoritative match state has `outcome: null`; completed state has the record below. `game:end` carries it at `payload.state.outcome` alongside the complete final state and preserved final-step transitions under the Approved publication policy |
| `kind` | Exactly `winner` or `draw`, with no coercion/default |
| `winnerPlayerId` | Required. For `winner`, an Approved server player UUID belonging to the match's original roster and its sole eligible survivor. For `draw`, explicit null; no missing value, nickname, character ID, or substitute winner |
| `reason` | Exactly `last_player_standing` for a winner; `no_survivors` for a zero-eligible-survivor draw; `time_limit` for a draw with two or more eligible survivors at the Approved five-minute logical deadline |
| `endedAtMatchTimeMs` | Required finite nonnegative logical match time, at most 300,000 ms, frozen at actual completion and consistent with the final state's authoritative time. `time_limit` requires exactly 300,000 ms. This is not server-process time, a browser clock, or replay wall time |
| Supported fields | Require all four record fields and validate their combination with the final state. Preserve harmless-addition compatibility; copy only supported validated fields. Full player/map/entity/transition and remaining publication-envelope schemas are separate decisions |

Example of a time-expired draw:

```json
{
  "kind": "draw",
  "winnerPlayerId": null,
  "reason": "time_limit",
  "endedAtMatchTimeMs": 300000
}
```

**Resolve once:** At the end of the fully resolved authoritative step, apply
the Approved survivor precedence: one wins, zero draws with `no_survivors`,
otherwise play continues until the limit, which draws with `time_limit`.
A last-step single survivor at 300,000 ms still has `last_player_standing`;
zero survivors at that time still have `no_survivors`. Damage and detected
departures use the same eligibility rules, with no special host advantage,
highest-life score, or separate inferred disconnect winner. Freeze state/time
and stop further gameplay/publications after the Approved final publication.

**Display and replay:** Apply the complete validated final state once under the
Approved match/context/sequence policy. Show the winner's retained match nickname,
"Draw — no survivors", or "Draw — time expired" from these codes; store codes
and IDs, not UI sentences. Time-expired draws preserve survivors' actual lives,
positions, and elimination flags. Results and offline replay consume the same
record; a later lobby nickname/character change cannot rewrite the completed
match. No score table, rankings, rewards, or new replay controls are added.

Clients never infer completion from a HUD reaching zero, a private request
result, an intermediate elimination, or connection loss. Invalid combinations
must not partially commit a result or complete a capture; follow the Approved
validation/recovery policy. A valid final recovery snapshot can restore live
results without repairing a replay history gap. Capture completeness still
requires its initial state and contiguous authoritative history, not just an
outcome. Healthy rematches use fresh live state with `outcome: null` while
retaining the previous completed result/replay under the Approved lifetime policy.

**Reason and impact:** One canonical result prevents the server, results UI,
and replay from disagreeing about why play ended. A fixed `kind`/reason set can
be represented as a TypeScript discriminated union, as described in the
[TypeScript handbook](https://www.typescriptlang.org/docs/handbook/2/narrowing.html#discriminated-unions),
with runtime validation still required. Field names and codes are project
proposals; types do not prove gameplay or capture correctness.

**Owner:** Qasim for rule outcome/shared record; Hussain for wire validation and
final publication. **Reviewer/integration owner:** Bader for results and replay;
all three review field/time/state consistency. **Dependencies:** Approved outcome,
limit, time origins, publication/order/recovery, validation, and replay policies.
Remaining complete state/transition schemas and UI integration remain pending.

**Acceptance when implemented; not yet run:** Fixtures cover all three valid
branches and invalid kind/reason/winner/time combinations, unknown/nonparticipant
winners, and final-state mismatch. Check early winners/zero-survivor draws,
same-step damage/departures, 300,000-ms precedence, survivors with actual lives
on timeout, frozen clocks/bombs/late inputs, and fresh rematches. With two then
four clients in Chrome/Firefox, verify identical results, retained names,
duplicate/old-context final-message handling, and no locally inferred outcome.
Offline replay must end with the same state/time/reason; missing history stays
incomplete even when the final outcome is known.
