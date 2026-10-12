player:join
player:joined
room:update
system:error# Connection, room membership, and proposed game messages

**Decision status:** Mixed — connection identity assignment and the outbound
nickname-entry request and minimal room membership messages are authorized by
the user requests below;
other per-event/entity schemas and extra event names remain
Proposed. Common conventions and gameplay choices are separately Approved.
**Implementation status:** Connection identity assignment and outbound join sending
and server nickname admission/room membership updates plus public/private/code
entry implemented; full lobby,
gameplay, and other event dispatch pending.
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


Except for the implemented connection, nickname-entry, and room-membership messages,
these examples explain candidate field shapes; they are not a ready-to-implement
protocol.
Read [CONVENTIONS.md](CONVENTIONS.md) for Approved envelope/IDs/coordinates,
[TIMING.md](TIMING.md) for timing, and [MATCH_SYNC.md](MATCH_SYNC.md) for ordering.
Agree required/optional fields, allowed direction/phase, unknown-field policy,
and outcomes before adding an event validator. [CONTRACT_CHECKS.md](CONTRACT_CHECKS.md#event-schema-handoff)
records the implementation handoff. A fixture is never a new gameplay decision.

Contents:

- [Connection identity assignment](#connection-identity-assignment)
- [3. Browser requests](#3-browser-requests)
- [Join and chat](#join-and-chat)
- [Implemented nickname-entry request](#implemented-nickname-entry-request)
- [Leaving](#leaving)
- [Movement and placing a bomb](#movement-and-placing-a-bomb)
- [4. Server messages for joining, waiting, and chat](#4-server-messages-for-joining-waiting-and-chat)
- [Implemented room membership messages](#implemented-room-membership-messages)
- [5. Initial match and authoritative updates](#5-initial-match-and-authoritative-updates)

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

Each request has `protocolVersion`, `type`, `requestId`, and `payload`.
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
integration remains pending. The chat request below remains Proposed.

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
`ROOM_CREATION_FAILED`, `ALREADY_JOINED`, `REQUEST_ID_REUSED`, and `STALE_REQUEST`.
Existing nickname/message/version/full errors remain. Failed admission creates
no membership and preserves client nickname/code drafts for a deliberate retry.

Supported canonical request IDs register before event validation. The
[user-selected latest-result retention](CONVENTIONS.md#implemented-admission-result-retention)
returns the same outcome for a matching duplicate (normalized nickname/code,
ignoring unknown fields); changed content/type is rejected. A newer request evicts
that outcome; older IDs are stale and never repeat allocation/admission. Rejected
requests consume their IDs too. Corrections use a fresh ID; the browser's existing
counter now serves all three requests. No automatic retry is introduced.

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
pending. This does not approve the later lobby/game schemas.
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
return the latest stored outcome; changed/stale IDs are rejected as described above.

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
**Pending:** Full lobby scene/controls, room revisions/clock synchronization,
heartbeat, outbound/rate/resource budgets, and game lifecycle. Codes/visibility,
initial/transfer Host, reservation-aware admission, supplied-time deadlines and
latest-result retention are implemented in the lobby entry extension above. Changing a required payload type requires the
Approved version/compatibility review. No proposed fields below are implemented
by this membership slice.

### Future waiting and chat integration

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
independent ten-second timers. Clock-offset estimation and latency handling must
be agreed/tested before synchronized countdown is called complete.

The membership-only example does **not** implement the selected provisional
policy in [GAME_RULES.md](../product/GAME_RULES.md): the second arrival begins the 20-second
wait, then two or three players start a ten-second countdown at expiry; four
arrivals during the wait start it sooner. Countdown joins preserve its deadline,
as do departures leaving at least two; fewer than two cancels the timer. In an
active waiting/countdown phase, publish the corresponding deadline rather than
the membership-only payload above. Bader must still obtain evaluator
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
switch to partial updates needs a separately rplayer:join
player:joined
room:update
system:erroreviewed contract. Keyed DOM entities still keep stable nodes;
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