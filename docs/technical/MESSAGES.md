# Message contracts and state examples

**2026-10-27 scoped implementation additions:** Additive room revisions/lobby
positions, `lobby:move`, `room:play-again`, its correlated transfer result and
`room:expired` are recorded in [the networking handoff](HUSSAIN_NETWORKING.md#scoped-wire-contracts).
Opt-in full-rule frame/codec contracts and their test-only fixtures are recorded
there separately. These are user-authorized implementation choices awaiting team
schema review, not new approvals of this document's Proposed examples.

**Decision status:** Mixed — request outcome responses Approved; connection identity
assignment, outbound nickname entry, and the lobby-entry/membership and C3 chat messages are
user-authorized contracts implemented below, not approved schemas; other
per-event/entity schemas remain Proposed/Open. Common conventions and gameplay
choices are separately Approved.
**Implementation status:** Connection identity assignment, outbound join sending,
server nickname admission, public/private/code lobby entry, and room membership
updates, C3 room chat and the C5 movement slice implemented (see each section);
`request:result` is used for host controls and chat. Full lobby/gameplay and other
event dispatch remain pending.
**Maintainer:** Bader. **Reviewers:** Qasim and Hussain.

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
admission schema is separately Proposed. The question above therefore needs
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
- [Lobby admission request recommendation](#lobby-admission-request-recommendation)
- [Connection identity assignment](#connection-identity-assignment)
- [3. Browser requests](#3-browser-requests)
- [Join and chat](#join-and-chat)
- [Implemented nickname-entry request](#implemented-nickname-entry-request)
- [Leaving](#leaving)
- [Movement and placing a bomb](#movement-and-placing-a-bomb)
- [4. Server messages for joining, waiting, and chat](#4-server-messages-for-joining-waiting-and-chat)
- [Implemented room membership messages](#implemented-room-membership-messages)
- [5. Initial match and authoritative updates](#5-initial-match-and-authoritative-updates)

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

The join schema is Proposed in the [admission contract above](#lobby-admission-request-recommendation).
The examples below are illustrative; they do not override that explicit-mode
recommendation or approve chat/movement/bomb fields.
Each candidate request has `protocolVersion`, `type`, `requestId`, and `payload`.
Match commands additionally include `matchId`. The connection supplies identity
and room membership; these are not trusted payload fields.
The examples below use the Approved `req_N` / `chat_N` identifiers in [CONVENTIONS.md](CONVENTIONS.md);
Other event-specific payload and response schemas remain Proposed/Open.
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

One [request adapter](../../src/client/network/requests.ts) belongs to the
existing socket and owns its increasing counter. Allocate immediately before
sending, retain the counter across repeated clicks, and reset for a fresh socket.
Blank/closed/oversize attempts send nothing and allocate no ID; a send exception
consumes its attempted ID and returns local feedback without retry. Enforce the
Approved inclusive 8,192-byte UTF-8 cap on the complete serialized request,
including JSON escaping. No outgoing queue, duplicate-request cache, reply,
automatic reconnect, or membership change is introduced.

The [Rel3c screen](../../src/client/screens/nickname.ts) uses a single form-submit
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
authority are Approved; the scoped implementation above records role/control/map
fields and outcomes, with team schema review pending. Explicit target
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

`player:leave` is implemented for the requested waiting-room membership slice:

```json
{
  "protocolVersion": 1,
  "type": "player:leave",
  "requestId": "req_5",
  "payload": {}
}
```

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

The `player:move` request below is implemented for the user-authorized
[C5 movement slice](#implemented-movement-slice-c5); the bomb request is not.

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

### Implemented room membership messages

**Authorization:** User's Server Join Handling + Room Updates request, 2026-10-12.
**Decision status:** Authorized minimal implementation for this slice; team review
pending. This does not approve the later lobby/game schemas. Bader's 2026-10-11
approval of `request:result`/`system:error` supersedes `player:joined` as the final
join acknowledgement and `system:error` as the report of a final join rejection
([contract](#request-outcome-response-recommendation)); the stand-ins below remain
implemented until the Proposed [admission data](#lobby-admission-request-recommendation)
is approved and the replacement is wired.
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
results players. History, acknowledgement/error fields and sender identity follow
the finalized C3 contract above; [checks and limits](CHAT_CHECKS.md) record the
implementation evidence. Chat is outside recorded match state.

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
