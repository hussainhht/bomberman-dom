# Multiplayer conventions and common formats

**Decision status:** Approved conventions, shared character/map/power-up IDs, completed-request count/lifetime, and pending-request capacity below; completed-cache byte budget is Proposed. Event registry, payload fields, and other resource limits remain Open/Proposed.
**Implementation status:** Common-envelope helpers and experimental session/game
paths exist. The separate lobby preview implements connection UUID assignment,
nickname admission, room membership and C3/C5 transport. Approved-contract
alignment and complete integration remain pending.
**Maintainer:** Bader. **Reviewers:** Qasim and Hussain.

Start with [INTERFACES.md](INTERFACES.md). The executable subset and its limits
are documented in [CONTRACT_CHECKS.md](CONTRACT_CHECKS.md). This document owns
common wire/value conventions; [MESSAGES.md](MESSAGES.md) contains Proposed examples.

Contents:

- [2. Confirmed decisions and remaining conventions](#2-confirmed-decisions-and-remaining-conventions)
- [Approved message encoding and protocol version](#approved-message-encoding-and-protocol-version)
- [Approved internal player identity lifecycle](#approved-internal-player-identity-lifecycle)
- [Approved player, room, match, and entity ID formats](#approved-player-room-match-and-entity-id-formats)
- [Approved shared character, map, and power-up IDs](#approved-shared-character-map-and-power-up-ids)
- [Approved coordinate units and anchors](#approved-coordinate-units-and-anchors)
- [Approved request and chat identifiers](#approved-request-and-chat-identifiers)
- [Approved request duplicate handling](#approved-request-duplicate-handling)
- [Approved completed request-result retention](#approved-completed-request-result-retention)
- [Completed request-cache byte budget recommendation](#completed-request-cache-byte-budget-recommendation)
- [Approved pending request capacity](#approved-pending-request-capacity)
- [Approved chat history and live delivery](#approved-chat-history-and-live-delivery)

## 2. Confirmed decisions and remaining conventions

**Confirmed by Bader, project lead, on 2026-10-09:** The team standardized these
points so all three implementations use the same identity, position, time, and
message conventions. This replaces the earlier generic-ID and dotted-message
proposals; examples below now follow the agreement. These are planning decisions,
not evidence of implementation.

| Confirmed decision | Contract                                                                                                     |
| ------------------ | ------------------------------------------------------------------------------------------------------------ |
| Player ID          | The server generates a UUID for each player. Nickname is display text, never the player ID.                  |
| Room ID            | The server generates a UUID for each room;`room_<uuid>` is the supplied example representation.            |
| Position format    | Use`x` / `y`, with the origin at the map's top-left; `x` increases right and `y` increases down.     |
| Time unit          | All timer values use milliseconds (`ms`), including countdowns and bomb timers.                            |
| Authority          | Clients send intentions; the server decides positions, collisions, lives, bombs, pickups, and final results. |
| Message naming     | Use`namespace:event`; the supplied vocabulary is listed below.                                             |

The agreed message-name examples are `player:join`, `player:leave`, `player:move`,
`player:bomb`, `chat:send`, `chat:message`, `room:update`, `game:start`,
`game:update`, and `game:end`. Their payloads and delivery directions in
[MESSAGES.md](MESSAGES.md) retain their individual statuses. Bader separately
approved `request:result` and `system:error` on 2026-10-11 in the
[common response contract](MESSAGES.md#request-outcome-response-recommendation).
`player:joined` remains an older unapproved candidate superseded by that response
wrapper once event-specific admission data is agreed; it and the lobby-entry
`room:create`/`room:join` names are currently implemented only as stand-ins for the
[user-authorized membership slice](MESSAGES.md#implemented-room-membership-messages).

The table below includes the approved encoding/version choice and remaining
conventions to agree; each linked section records its decision status.

| Convention                   | Decision or proposal and reason                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Review                                  |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| Encoding/version             | Approved on 2026-10-10:[one JSON object per WebSocket text message](#approved-message-encoding-and-protocol-version), required version 1/type/object payload, validation before dispatch, incompatible-version refresh notice, and invalid-message feedback for malformed versions                                                                                                                                                                                                                                                                     | All three                               |
| ID details                   | Approved on 2026-10-10:[UUID v4 player/room/match IDs](#approved-player-room-match-and-entity-id-formats), `room_`/`match_` prefixes, and per-match numbered bomb/flame/pickup IDs, stable and never reused within a match. Internal player lifetime/manual fresh joins and request/chat IDs are Approved; automatic recovery/session restoration is deferred under LOBBIES.md's Approved manual recovery policy                                                                                                                                   | All three                               |
| Identity/appearance          | `playerId` identifies a participant; `characterId` identifies artwork. [Shared catalog values](#approved-shared-character-map-and-power-up-ids) are Approved. [ASSETS.md section 8](../art/ASSETS.md#8-approved-character-selection) approves automatic free-character assignment, optional lobby/countdown selection, no room duplicates, and match-start lock. Selection request/update schemas remain Open                                                                                                                                       | Bader + Hussain                         |
| Coordinate units and anchors | Approved by Bader on 2026-10-10:[tile units and collision-body centers](#approved-coordinate-units-and-anchors), integer map/entity cells, server center-to-cell bomb placement, and browser-only top-down conversion/scaling (Bader’s 2026-10-29 presentation revision); footprint export/anchor migration pending                                                                                                                                                                                                                                                                                          | Bader + Qasim; Hussain reviews delivery |
| Match time origin            | Approved on 2026-10-10 in[timer clock origins](TIMING.md#approved-timer-clock-origins): finite logical milliseconds since initial match state at 0, allowing fractions; integer tick counts completed steps; reset only for a new match                                                                                                                                                                                                                                                                                                                | All three                               |
| Lobby clock                  | Approved on 2026-10-10 in[timer clock origins](TIMING.md#approved-timer-clock-origins): monotonic server-process milliseconds for session deadlines; browser alignment is also [Approved in TIMING.md](TIMING.md#browser-clock-alignment-recommendation), with schemas/implementation/accuracy checks pending                                                                                                                                                                                                                                           | Bader + Hussain                         |
| Requests                     | Approved by Bader on 2026-10-10:[connection-scoped numbered request IDs and room-scoped chat IDs](#approved-request-and-chat-identifiers), duplicate/stale request handling, and history/live chat deduplication. Input sequencing is [Approved in TIMING.md](TIMING.md#input-ordering-and-confirmation-recommendation); [completed-result retention](#approved-completed-request-result-retention) and [pending-request capacity](#approved-pending-request-capacity) are Approved on 2026-10-11. Schemas and other numeric resource budgets remain Open | Bader + Hussain                         |
| Match ordering               | Approved by Bader on 2026-10-10:[shared consecutive seq and full-snapshot recovery](MATCH_SYNC.md#approved-match-update-ordering-and-snapshot-recovery), duplicate/stale handling, same-connection live recovery, and incomplete replay after gaps. Schemas, extra event names, and recovery budgets remain Open                                                                                                                                                                                                                                       | All three                               |
| Room ordering                | Approved by Bader on 2026-10-10:[room revisions](MATCH_SYNC.md#room-update-revision-recommendation), server-owned counter for changed full room snapshots, newer-only application, private resend reuse, and separate chat/match streams; schemas/implementation/checks pending                                                                                                                                                                                                                                                                        | Hussain                                 |
| Data values                  | Plain JSON data only; finite numbers, explicit`null` where unavailable, keyed objects for entities                                                                                                                                                                                                                                                                                                                                                                                                                                                  | All three                               |

Under the Approved tile units, `{ "x": 1.5, "y": 1.5 }` is the center of the
cell at `{ "x": 1, "y": 1 }`. Network frequency and display interpolation remain
pending; the fixed server interval is separately [Approved in TIMING.md](TIMING.md#approved-server-simulation-interval). Movement style, base speed,
collision body, player pass-through, and corner assistance are approved in
[GAME_RULES.md](../product/GAME_RULES.md#4-approved-movement-and-controls). The tile-relative
gameplay dimensions and coordinate representation now share the Approved tile unit.
Rendering never advances the authoritative simulation.

### Approved message encoding and protocol version

**Decision status:** Approved by Bader on 2026-10-10.
**Implementation status:** Common preflight and connection-assignment integration
implemented; other event/server/browser checks pending.

**Approved decision:** Send one JSON object per WebSocket text message in both
directions. Require the same three common fields on every application message:
`protocolVersion: 1`, `type` using the approved `namespace:event` names, and an
object `payload`. Keep event-specific request, room, match, ordering, and timing
fields in the agreed schema for that event. Do not bundle multiple application
messages in an array or introduce a binary encoding for the initial release.

**Reason:** A readable format fits the selected TypeScript browser/server stack
and lets the team inspect join, movement, chat, and update examples directly.
An explicit version makes incompatible builds detectable before their data is
applied. [RFC 8259](https://www.rfc-editor.org/rfc/rfc8259) defines JSON's text
format and supported data values; the envelope and compatibility policy below
are approved project choices, not requirements imposed by that standard.
No binary-compression performance benefit or JSON workload has been measured.

**Owner:** Hussain for transport parsing and dispatch; Qasim reviews
normalized gameplay inputs; Bader reviews client validation and replay capture.
**Reviewers:** All three. **Dependencies:** Exact per-event schemas and allowed
message directions, setup, and acknowledgement/error definitions. Coding ownership is Approved. Common-envelope preflight and primitive format helpers are
implemented in src/shared/protocol/common.ts. User requests implement
[connection identity](MESSAGES.md#connection-identity-assignment) and
[outbound nickname entry](MESSAGES.md#implemented-nickname-entry-request);
other event schemas and authoritative request validation remain pending. See
[CONTRACT_CHECKS.md](CONTRACT_CHECKS.md) for limits and tests.

| Choice                  | Approved behavior                                                                                                                                                                                                                                                                                                                 |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Wire format             | One complete JSON object per WebSocket text message; top-level arrays, primitives, null, and binary messages are invalid application messages                                                                                                                                                                                     |
| Version                 | Require an integer`protocolVersion` equal to `1` on every message, including initial admission, chat, updates, and errors; no omitted-version default or automatic downgrade                                                                                                                                                  |
| Event                   | Require a known`type` allowed in that direction and current session phase; retain the approved `namespace:event` convention. The final event registry remains a separate decision                                                                                                                                             |
| Payload                 | Require a JSON object, using`{}` when an event has no fields. Validate the event's required fields and types before dispatch; do not coerce strings into numbers or missing values into defaults                                                                                                                                |
| Values                  | Use JSON strings, finite numbers, booleans, arrays, objects, and explicit null as the event schema permits; no functions, native events, sockets, Date objects, or runtime classes in transport/state inputs                                                                                                                      |
| Extra fields            | Unknown additive fields may be ignored; explicitly copy only validated, supported fields into normalized inputs. An extra field never overrides server-derived identity, authority, or a required field                                                                                                                           |
| Invalid inbound request | Reject malformed JSON, invalid shape/types, unknown events, or wrong-direction requests before any admission/gameplay/chat change. Send readable feedback when possible; preserve drafts and do not silently resend actions                                                                                                       |
| Unsupported version     | Reject the message and show: "Your game version is incompatible with the server. Please refresh the page to load the latest version." Ask the player to refresh; do not automatically reload or reinterpret it as version 1. Invalid server match data marks capture incomplete and follows the agreed connection/recovery policy |
| Malformed version       | A missing or incorrectly typed`protocolVersion` is an invalid-message error; distinguish it from an integer version the receiver does not support. Reject before changing state                                                                                                                                                 |
| Compatibility changes   | Optional fields that old receivers can ignore may stay in version 1. Changed field meanings/types, newly required fields, or changed required flows need a new protocol version and reviewed examples                                                                                                                             |
| Replay                  | Retain the protocol version with the completed recording. Playback requires a compatible decoder; show a readable unsupported-recording notice instead of applying incompatible data                                                                                                                                              |

Illustrative message using the existing chat request draft:

```json
{
  "protocolVersion": 1,
  "type": "chat:send",
  "requestId": "req_2",
  "payload": { "text": "Ready?" }
}
```

This approval settles encoding, common fields, and version compatibility only.
The example's `requestId` allocation/lifetime is separately [Approved below](#approved-request-and-chat-identifiers);
acknowledgement details remain Open. Encoding approval does not approve all
existing payload examples, extra event names,
entity/appearance IDs, sequence fields, clock origins, snapshot publication,
numeric resource limits, reconnect behavior, or a replay-storage format.
Malformed-message abuse thresholds and socket closure policy remain separate
resource/connection decisions; ordinary rejection alone adds no new forfeit rule.

**Acceptance checks when implemented; not run:**

- Existing join/chat/game fixtures round-trip through the shared codec, preserving
  Unicode text and fractional positions; required types survive without coercion.
- Malformed JSON, binary input, arrays/primitives/null, missing common fields,
  wrong field types, unknown events, and invalid directions fail before state changes.
- Missing or incorrectly typed versions produce invalid-message feedback; an
  unsupported integer version produces the approved refresh/update notice. None
  applies an intention or update. Admission validation precedes player creation.
- Supported optional additions are ignored without changing server identity or
  gameplay. A changed required field/meaning is rejected under the old version.
- Four browser sessions use the same agreed contract, and offline replay checks
  its recorded version. Invalid authoritative data never yields a complete capture.

### Approved internal player identity lifecycle

**Approved:** Bader, 2026-10-10. **Decision status:** Approved.
**Implementation status:** Connection UUID assignment/cleanup implemented;
admission, rematch, and historical-state integration pending.
This extends the confirmed server-generated player/room UUID conventions and
approved same-connection rematch retention. Visible P1–P4 labels have separately
been removed under GAME_RULES.md section 8; UUIDs remain internal identity keys.

**User-directed change, 2026-10-12:** The Player Connection request moves UUID
allocation from first successful admission to successful WebSocket acceptance.
The ID initially belongs only to the connection/session; it creates no room
membership or gameplay player. This supersedes the earlier admission-time
allocation requirement. Reason/impact: the browser can receive its ID now while
nickname/join work remains separate. The minimal connection message and its
authorization are recorded in [MESSAGES.md](MESSAGES.md#connection-identity-assignment);
check evidence is in [ARCHITECTURE.md](ARCHITECTURE.md#player-connection-check).

| Stage or concept | Approved behavior |
| --- | --- |
| Successful WebSocket acceptance | Server assigns a UUID to the connection before any admission request and sends it to that browser. Allocation creates no room/gameplay player; later accepted admission uses this identity, while rejected joins create no membership |
| Request identity | Determine the sender from the connection and validate current membership/match. A client cannot control another player by supplying that player's ID |
| Nickname and appearance | Nickname is display text and character ID identifies artwork. Changing the permitted character choice does not change the player UUID; accepted nickname editing follows the approved fixed-name policy |
| Repeated join on an admitted connection | Return the existing assignment; create no second player ID/membership and restart no timers |
| Same healthy connection across results/rematch | Retain the player UUID and nickname through the approved transfer; use the new room/match identities and reset gameplay data |
| Finished-room expiry | Release membership and room resources under POST_MATCH.md; preserve the identity on a healthy continuing connection for a later admission |
| Leave and a fresh manual join | The approved Leave flow closes the connection. A later successful join on a fresh connection receives a new UUID even if it uses the same nickname or browser. No account or permanent cross-visit player identity is introduced |
| Connection loss followed by a fresh manual join | Treat it as a new identity; it does not restore active-match membership. Automatic waiting/results recovery and resume mechanisms are deferred under LOBBIES.md's Approved manual recovery policy |
| Other identifiers | Room UUID identifies membership, its shareable code finds that room, and match ID identifies one game. New matches have distinct identities so previous-match updates cannot affect a rematch; the UUID v4 `match_` format is Approved below |
| Historical data | Attribute movement, lives, bombs, chat senders, results, and replay participants to player identity within their room/match context. Preserve completed-match identity/labels when live membership is released |

Player IDs may travel in authoritative data but are not passwords or proof of
ownership. Socket objects remain outside serializable gameplay/replay state;
normalized inputs receive server-derived identity. A name match or a client-sent
UUID never establishes ownership or authorizes a transfer.

**Reason/impact:** Identity remains stable while friends replay together without
carrying previous gameplay into the new match. Separating IDs from names and
artwork makes duplicate-name handling, ownership, and historical replay reliable.
The server keeps bounded connection/membership records and releases them when
their scope ends; no persistent player-account database is required by this policy.

**Owners:** Hussain maintains connection/identity/admission; Qasim uses
normalized IDs in game rules; Bader uses keyed identities in display/replay.
**Reviewers:** All three. **Dependencies:** Selected setup, the Approved ID
[ID formats](CONVENTIONS.md#approved-player-room-match-and-entity-id-formats), agreed join/room/match schemas, and implemented membership/cleanup rules.

**Acceptance when implemented; checks pending:**

- Failed joins create no room/gameplay player; their socket identity already
  exists. Accepted duplicate requests return the same
  identity/membership; two admitted fresh connections have distinct player IDs.
- A forged sender UUID cannot move, place bombs for, or send chat as another
  player. Requests with stale/wrong room/match context do not affect live state.
- Character changes and repeated rematches keep the same connection identity;
  each new match resets lives/upgrades/entities and uses a distinct match ID.
- Room expiry preserves a healthy connection's identity for later admission;
  Leave then manual fresh Join creates a new one. Neither a repeated nickname
  nor knowledge of the old ID restores an active-match participant.
- Completed results/offline replay retain the original participant identities
  after server cleanup; sockets never enter the recording. Verify with separate
  clients and the actual room-transition/replay implementation before sign-off.

### Approved player, room, match, and entity ID formats

**Decision status:** Approved by Bader on 2026-10-10.
**Implementation status:** Player UUID allocation and connection/browser checks
implemented; room/match/entity allocation and replay checks pending.

**Approved decision:** Use server-generated UUID v4 strings for players, rooms, and
matches. Keep player UUIDs unprefixed; standardize rooms as `room_<uuid>` and
matches as `match_<uuid>`. Use deterministic per-match numbered strings for
bombs, flame entities, and pickups. Always interpret an entity ID within its
match, retain it for that entity's whole lifetime, and never reuse it within
that match.

**Reason:** UUIDs suit independently created sessions/rooms/matches. Small entity
counters make repeated snapshots, removal, keyed rendering, and deterministic
rule fixtures straightforward. Entities need uniqueness within their match;
new matches already have different match IDs. This policy defines identity,
not event ordering or a performance claim.

For UUID generation, use the selected backend's built-in
[`randomUUID()` from `node:crypto`](https://nodejs.org/docs/latest-v24.x/api/crypto.html#cryptorandomuuidoptions).
Node's documentation specifies that it generates version 4 UUIDs. Generate these
external identities in server/session orchestration and supply them to match
creation; do not call ambient randomness inside deterministic rule actions.
The exact Node patch remains a setup choice.

**Owners:** Hussain for player/room/match allocation and validation;
Qasim for entity counters in rule state; Bader for keyed display and retained
replay identity. **Reviewers:** All three.
**Dependencies:** Approved internal identity lifecycle, per-entity schemas,
deterministic creation order, initial-state/counter inputs, and implemented setup.

| Identifier     | Approved format and lifetime                                                                                                                                       |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Player         | Lowercase hyphenated UUID v4, for example`11111111-1111-4111-8111-111111111111`; follow the approved healthy-connection/fresh-join lifecycle                     |
| Room           | `room_` plus a lowercase hyphenated UUID v4; allocate once per new room, including the shared rematch destination; never derive it from the six-letter join code |
| Match          | `match_` plus a lowercase hyphenated UUID v4; allocate once per new combat match, retain through results/replay, and allocate a fresh one for a rematch          |
| Bomb           | `bomb_1`, `bomb_2`, and so on, from a bomb counter belonging to that match                                                                                     |
| Flame entity   | `flame_1`, `flame_2`, and so on, from a separate flame counter. The schema still decides whether an entity represents one cell or a blast group                |
| Pickup         | `pickup_1`, `pickup_2`, and so on, from a separate pickup counter; the pickup kind does not change its identity                                                |
| Static cells   | Use agreed map coordinates for fixed walls/blocks; the initial plan needs no independent UUID per static cell. Dynamic block/entity schema details remain open     |
| Entity context | Treat`(matchId, entityId)` as the entity identity; never look up `bomb_1` globally or allow an old match's entity data to alter a new match                    |

Emit counters as positive base-10 integers without leading zeros; start each
entity type at 1 for a fresh match and advance after an authoritative entity is
created. Removed IDs stay retired for the rest of that match. Counters must not
wrap, decrease, or reset during play. A rejected intention creates no entity and
consumes no number. Duplicate requests follow the Approved request-ID contract;
input sequence scope is separately [Approved in TIMING.md](TIMING.md#input-ordering-and-confirmation-recommendation).
Neither is inferred from an entity counter.

Creation order must be deterministic and part of the agreed rule contract.
Counters belong to serializable rule state; equal supplied initial state and
ordered accepted inputs produce the same IDs. UUID creation and entity allocation
must not consume the seeded draws used for blocks, spawn corners, or power-up
outcomes. Clients receive authoritative IDs instead of allocating them.

An illustrative new match can contain:

```json
{
  "matchId": "match_44444444-4444-4444-8444-444444444444",
  "bombIds": ["bomb_1", "bomb_2"],
  "flameIds": ["flame_1"],
  "pickupIds": ["pickup_1"]
}
```

These arrays illustrate strings only; they are not proposed production payload
fields. In a different match, `bomb_1` can appear again because its match context
is different. Capture retains the original match/entity IDs. Watching or
restarting replay allocates no replacement IDs and never regenerates UUIDs.

Validate the supported format and context before using an ID. A correctly shaped
ID does not grant ownership: derive the sender from its connection and check
membership, as approved above. If a generated player/room/match UUID collides
with an identity still tracked by the server, reject that candidate and allocate
another before publication; bounded retry/failure limits remain a separate
resource decision. Never silently overwrite an existing record.

**Impact and remaining choices:** This standardizes UUID version, prefixes,
entity scope, and lifetime. Approved nickname/visible-identity policies remain
unchanged. Request/chat-message identifiers are separately [Approved in TIMING.md](TIMING.md#approved-server-catch-up-and-overload).
Character/map IDs, seed formats,
sequence/revision fields, resource budgets, and exact entity representations
remain separate choices. The
shareable lobby code continues to be a separate approved lookup mechanism.

**Acceptance when implemented; checks pending:**

- Accepted fresh connections and new rooms/matches emit the stated formats;
  rejected joins create no membership or replacement identity. Existing connection
  identity and duplicate admission follow the approved lifecycle.
- Force an allocation collision through supplied test inputs: existing records
  remain intact and no conflicting identity is published.
- Create/remove/create each entity type: IDs remain stable across updates and
  the next creation receives a new number. Same inputs produce the same counters/IDs.
- Invalid actions create no entity/ID. ID allocation cannot change supplied
  gameplay random outcomes; counter reset/wrap is rejected.
- A rematch uses a fresh match UUID and fresh entity counters; delayed old-match
  data cannot move/remove its entities. Compare separate live clients and offline
  replay, including playback restart and completed-room cleanup.

### Approved shared character, map, and power-up IDs

**Decision status:** Approved by Bader on 2026-10-10.
**Implementation status:** Shared map IDs/labels and visibility values with validators
are implemented for the lobby controls; character/power-up catalogs and asset/
gameplay integration remain pending. See [control evidence](LOBBY_ADMISSION_CHECKS.md#host-label-and-host-only-lobby-controls).

Use these exact, case-sensitive lowercase values in server state, agreed message
schemas, frontend asset lookup, fixtures, and replay. They identify a character
appearance, playable map setting, or upgrade type; player UUIDs and per-match
pickup entity IDs still identify individual participants and spawned items.

| Group          | Approved IDs                                                      |
| -------------- | ----------------------------------------------------------------- |
| Characters     | `walter_white`, `jesse_s1`, `mike`, `hank`, `gus_fring` |
| Playable maps  | `super_meth_lab`, `desert_rv`                                 |
| Power-up types | `bomb_capacity`, `flame_range`, `speed`                     |

Keep one browser/Node-compatible shared catalog for these values and reuse it in
validation and asset mapping. The map portion is in `src/shared/constants.ts`;
the other catalog entries remain planned. The server
rejects unknown selection/type values before changing authoritative state; known
values still need membership, phase, availability, and gameplay validation.
Exact selection fields, event names, error responses, and entity schemas remain
Open/Proposed in [MESSAGES.md](MESSAGES.md).

Map approved IDs to trusted asset records; wire data never supplies an arbitrary
image path. Display labels and artwork may change without renaming an ID.
Power-up IDs describe gameplay effects, so replacing pickup artwork preserves
the same upgrade type. Match capture preserves these IDs for offline replay.
Los Pollos Hermanos is the approved lobby setting, not a third playable map;
this decision assigns no additional lobby, scenery, or bonus-item IDs.

**Reason and impact:** All three implementations share the same ten values;
artwork changes cannot silently alter identity or upgrade semantics. This
approval does not settle message schemas or implement gameplay/asset delivery.

**Proposed implementation owner:** Bader for the shared catalog and frontend/replay
mapping. **Reviewers:** Hussain for room/selection validation and Qasim for map and
upgrade types; coding assignments are Approved. **Dependencies:** Approved
roster, maps, upgrade effects, and export paths; agreed schemas before integration.

**Acceptance when implemented; checks pending:** The browser, server, and fixtures
import one catalog; every approved value maps to the intended asset/effect.
Reject unknown values and case variants such as `Walter_White`. Verify selections
still obey availability/phase rules, and live play/offline replay preserve the
same IDs even when labels or asset files change. Missing artwork does not change
the server's selected ID or the pickup's gameplay effect.

### Approved coordinate units and anchors

**Prepared:** 2026-10-10. **Approved by Bader:** 2026-10-10. **Decision status:** Approved.
**Implementation status:** Not started; verification pending.
This fills in the agreed x/y axes and approved tile-relative movement/body size;
it does not change movement, map dimensions, or server authority.

**Presentation revision Approved by Bader:** 2026-10-29: top-down replaces the
isometric browser conversion. See the
[visual decision](../art/STYLE_GUIDE.md#approved-top-down-presentation--2026-10-29).
Authoritative units/centers remain selected; browser migration and top-down
export/anchor/fit checks remain pending.

**Task:** Give all three implementations the same meaning for every position.
**Owners:** Qasim for simulation/collision, Bader for display/replay,
Hussain for payload validation/delivery. **Reviewers:** All three.
**Dependencies:** Approved movement/map rules; exact message fields and module
signatures before integration. Example-data checks do not require final artwork.

| Item                | Approved representation                                                                                                                                                                                                      |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| World unit          | One tile is one unit in both axes; map origin`(0, 0)` is the top-left outer edge, including the border walls                                                                                                               |
| Player position     | Finite numeric`x`/`y` give the center of the approved square collision body; fractional coordinates support continuous cardinal movement                                                                                 |
| Cell coordinates    | Starts, blocks, bombs, pickups, and each flame cell use integer column`x` and row `y`; map arrays are read as `rows[y][x]`                                                                                             |
| Cell extent         | Cell`(c, r)` covers `[c, c + 1)` in x and `[r, r + 1)` in y; its center is `(c + 0.5, r + 0.5)`                                                                                                                      |
| Spawn conversion    | Convert a start cell to its center once when initializing a player; do not add another half-tile in rendering/replay                                                                                                         |
| Bomb placement cell | Use`(floor(player.x), floor(player.y))` from the authoritative center at placement, then apply approved placement/capacity/collision rules; client intentions provide no authoritative cell                                |
| Precision           | Keep finite JavaScript numbers through simulation and JSON updates; do not round authoritative positions to cells or display pixels. Wire quantization is deferred unless measurement justifies a separately reviewed change |
| Pixel conversion    | Only the browser converts logical coordinates into the approved top-down square grid and applies uniform display scaling; resize/scaling never changes authoritative positions, speed, collisions, or recorded coordinates     |

Lobby matches use a host-selected square grid of 15×15, 13×13, or 11×11.
On a square map of side `N`, valid cell indices are `x = 0..N-1`, `y = 0..N-1`.
The top-left start `(1, 1)` initializes the player at `(1.5, 1.5)`. The other
inner corners are `(N-2, 1)`, `(1, N-2)`, and `(N-2, N-2)`, and each start
center is that cell plus 0.5. The development top-down arena still uses the
earlier 13 × 11 fixture, whose indices are `x = 0..12`, `y = 0..10` and whose
other corner centers are `(11.5, 1.5)`, `(1.5, 9.5)`, and `(11.5, 9.5)`.
This specifies positions, not which player receives which corner.

The approved 0.7-tile body has half-size `0.35`: at `(1.5, 1.5)` its bounds are
`x = 1.15..1.85`, `y = 1.15..1.85`. Collision uses that geometry, not the visible
sprite's transparent padding, feet, or current animation frame. Wall/block/bomb
cells keep their one-tile geometry; flame damage and player overlap still follow
the approved gameplay rules. Validate map bounds and finite values before using
indices; do not silently clamp malformed authoritative data into another cell.

Logical x/y and top-down screen axes agree: increasing x moves right and
increasing y moves down. Up/right/down/left intentions and sprite facings map
directly to screen up/right/down/left. Presentation never rotates the authoritative
collision grid or changes the approved cardinal input policy.

For display, project the player center or a cell's `(c + 0.5, r + 0.5)` center
using the same conversion, with square tile side T in design pixels and uniform
display scale s. T and revised environment/hazard anchors await sample review:

```text
screenX = offsetX + x * T * s
screenY = offsetY + y * T * s
spriteLeft = screenX - anchorPx.x * s
spriteTop  = screenY - anchorPx.y * s
```

Offsets here are already in display pixels; scale each coordinate/anchor once.
At scale 1 and zero offsets, player center `(1.5, 1.5)` converts to
`(1.5T, 1.5T)`. With the retained character anchor `(24, 56)`, its frame starts
at `(1.5T - 24, 1.5T - 56)`. Floor cell `(1, 1)` uses the same center; for a
reviewed T × T frame centered at `(T/2, T/2)`, its top-left would be `(T, T)`.
This is symbolic placement, not approval of a particular T or new export size.
See [top-down export migration](../art/ASSETS.md#top-down-export-migration).
Offsets must fit the full map, overhang and scenery. Scale 2 doubles design
distances/anchors while server position stays `(1.5, 1.5)`.
Use Rel3c property bindings and preserve keyed DOM nodes. Browser-only pixel
snapping may align display; never feed snapped positions back to rules or replay.

**Reason and impact:** Tile units match map cells and the already approved speed,
range, and collision-body settings. Center anchors make body bounds explicit and
let the display scale independently. Everyone uses one conversion, preventing
half-tile offsets or viewport-dependent collision/bomb placement in live/replay.
Axis-aligned rectangle geometry is documented in
[MDN&#39;s collision guide](https://developer.mozilla.org/en-US/docs/Games/Techniques/2D_collision_detection#axis-aligned_bounding_box);
the chosen units/anchors are this project's Approved contract, not an external
standard. Do not copy the guide's direct DOM/event wiring into the Rel3c app.

**Planned acceptance checks; not run:**

- All four spawn cells initialize to the stated centers; display and replay
  apply no additional center offset. Row/column lookups agree on a non-square map.
  Top-down conversion and anchors produce the symbolic examples at scales 1/2;
  floor, bomb, pickup, flame, and player ground points agree for the same cell.
- `(1.5, 1.5)` yields the stated 0.7-body bounds, independent of sprite size.
  Rule fixtures check wall/bomb/block collision using the approved body.
- Placement at `(1.999, 1.5)` selects cell `(1, 1)` and at `(2, 1.5)` selects
  `(2, 1)` before placement validation; no rounding or client cell overrides it.
- In a clear route, approved base speed covers three tile units over 1,000 ms
  of supplied simulation time, with the same rule result at either display scale.
- Fractional positions survive serialization/capture/playback; non-finite,
  malformed, or out-of-map authoritative positions fail validation visibly.
- Two real clients at different supported viewport/tile scales agree on cells,
  bombs, and collisions. Resize during live play/replay changes only presentation;
  verify Chrome/Firefox and compare recorded versus live entity placement.

### Approved request and chat identifiers

**Prepared:** 2026-10-10. **Approved by Bader:** 2026-10-10. **Decision status:** Approved.
**Implementation status:** Browser request allocation and server duplicate handling
are implemented for admission, lobby controls and C3 chat; gameplay requests remain
pending. See [chat checks](CHAT_CHECKS.md).

**Approved decision:** Use `req_1`, `req_2`, … for browser requests on one connection,
and `chat_1`, `chat_2`, … for server-accepted messages in one room. Keep these
separate from player UUIDs, match publication sequence, and movement input sequence.
Request IDs correlate an operation with its outcome and prevent a repeated
operation from running twice; chat IDs identify one accepted history entry.

| Identifier                    | Approved allocation and lifetime                                                                                                                                                                                                            |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `requestId`                 | Browser adapter owns one increasing counter across all requests on the same WebSocket. Start at 1; allocate immediately before first send, then retain the ID for that operation. Do not allocate per screen, player, room, or match        |
| Healthy rematch/room transfer | Keep the same request counter on the existing connection. Pending outcomes remain tied to their original operation/context and cannot switch a newer screen back to an old room                                                             |
| Fresh connection              | Reset the local counter to 1. The server's request records belong to that connection only; an ID never restores an old player or membership                                                                                                 |
| `messageId`                 | Server room state owns a counter starting at 1. Allocate`chat_N` once after chat validation and acceptance; rejected sends consume no chat ID. All recipients/history copies use the same ID, sender data, text, and accepted server time |
| Chat scope                    | Identify a message by`(roomId, messageId)`. Removing older history entries never resets the counter. A new room/rematch starts its own counter; messages from an old room cannot appear in the new channel                                |
| Format                        | Canonical ASCII prefix plus a positive decimal safe integer: no leading zero, sign, fraction, whitespace, or exponent. Stop before counter overflow; never wrap/reuse IDs. Exact failure feedback remains a schema decision                 |

### Approved request duplicate handling

Use a server-side greatest-seen request counter per connection and bounded
records for recent request content/status/outcome. Serialize registration before
dispatch; duplicate delivery cannot start another operation while the first is
pending. Register a well-formed supported envelope/ID before event validation;
event rejections consume that ID too. Malformed envelopes/IDs never change game state.

- A newer ID registers one operation, then follows normal context/phase/input
  validation. A new ID is not permission to repeat a forbidden or completed action.
- A recorded duplicate with the same validated meaning returns the original
  available outcome, or remains attached to the pending operation. It does not
  repeat a join/transfer, place another bomb, post another chat entry, extend
  held-input freshness, or consume another chat allowance. Movement still needs
  fresh requests at its Approved refresh interval.
- Reusing a recorded ID with different type/context/content is rejected. Compare
  normalized request data rather than depending on JSON property order.
- An ID at/below the greatest-seen counter whose result has been evicted is
  stale: never execute it again. Report an unavailable outcome when that event
  has a response; otherwise discard it. Keep the counter after cache eviction.
  Do not claim the client can always retrieve an old acknowledgement.
- No automatic resend of bombs, chat, joins, or transfers is added by this
  decision. Keep the Approved manual failure/recovery policies. If a future
  retry is explicitly supported, it uses the same ID and original meaning.

Thus, receiving `req_8` twice for a bomb can create at most one bomb. A fresh
held-direction refresh gets a new request ID; replaying an old request cannot
keep a character moving. Different connections may both use `req_8` safely,
because identity comes from the connection rather than the request string.

### Implemented admission result retention

**Implementation, aligned on 2026-10-14 with Bader's 2026-10-11 approval:** the
existing WebSocket handler for `player:join`, `room:create`, `room:join`, and the
Leave dispatch follows the [Approved completed request-result retention](#approved-completed-request-result-retention).
The user-authorized 2026-10-15 map/visibility controls and 2026-10-16 C3 chat
reuse this same registry ([chat checks](CHAT_CHECKS.md)):
at most 256 completed records per connection, each expired at exactly 30,000 ms of
the supplied monotonic clock, oldest completion evicted first, and duplicate access
never renewing a record or changing its eviction order. The greatest-seen counter
survives eviction, so an old ID is never executed again and reports
`RESULT_UNAVAILABLE`; reusing a retained ID with changed meaning reports
`REQUEST_ID_CONFLICT`. New supported canonical IDs register before event validation,
unknown additive fields do not affect validated intention meaning, and closing the
connection releases the records. There is no automatic retry. The earlier
2026-10-12 user-selected latest-result-only retention was a stand-in for the then
Proposed values and no longer applies.

**Limits:** Admission is synchronous, so no admission request is ever pending and
the Approved 32-request pending cap is never reached there. Expiry runs before each
counted request, not on a timer. Focused checks of the 256-record and exact
30,000 ms bounds, movement/gameplay dispatch, the pending-capacity rejection
path, and periodic expiry maintenance remain pending; see
[verification](LOBBY_ADMISSION_CHECKS.md).

<a id="completed-request-result-retention-recommendation"></a>

### Approved completed request-result retention

**Prepared:** 2026-10-10. **Approved by Bader:** 2026-10-11. **Decision status:** Approved.
**Implementation status:** Implemented for lobby admission and Leave dispatch
(aligned 2026-10-14; see [the implemented note](#implemented-admission-result-retention));
movement/gameplay dispatch and periodic expiry maintenance pending; C3 chat uses
the same completed-result registry ([checks](CHAT_CHECKS.md)).

**Approved decision:** Keep at most 256 completed request records per connection,
each for less than 30,000 ms after completion. Discard a completed record when
either its time limit expires or newer completions exceed the count limit.
This tunes the Approved duplicate-handling policy; it does not add automatic
retries or change request IDs, movement refresh, or gameplay authority.

| Boundary            | Approved behavior                                                                                                                                                                                                                                                                                                                  |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Retained record     | Preserve the request ID, normalized original meaning, and original completed success/rejection outcome. A request without a response still needs a completed marker to prevent repeated side effects                                                                                                                               |
| Count limit         | Count all completed records, including rejected requests and requests without responses. When adding a completion would exceed 256, evict the oldest completion first; duplicate access never changes eviction order                                                                                                               |
| Time limit          | Start the 30,000-ms retention period when the operation completes, using the Approved server-process monotonic clock. At an age of exactly 30,000 ms the record is expired. Duplicate access never renews its lifetime                                                                                                             |
| Expiry enforcement  | Check age before using a cached result; remove expired records during completion/lookup and periodic server maintenance. Expiry continues through lobby, match, and results phases independently of logical match time                                                                                                             |
| Pending operations  | Keep registration while an operation is pending; do not evict it under this completed-record count or lifetime. Matching duplicates attach to that operation without dispatching it again.[Pending-request count is separately Approved](#approved-pending-request-capacity); operation timeouts and other work budgets remain Open |
| After eviction      | Keep the connection's greatest-seen request counter. An old ID remains stale and can never execute again; return the agreed unavailable-result feedback when that event has a response, otherwise discard it                                                                                                                       |
| Connection lifetime | Retain records and the greatest-seen counter across healthy room transfers/rematches. Release them when the connection closes; a fresh connection starts its separate ID domain                                                                                                                                                    |

For example, `req_8` places one bomb. A matching duplicate while its completed
record remains available gets the original outcome. After expiry or count
eviction it cannot place another bomb, even though its original acknowledgement
is no longer available. A duplicate with changed content is rejected while its
record exists; after eviction it is rejected/discarded as stale without needing
the original content. Existing context checks keep old outcomes from changing
a newer room or screen.

**Reason and tradeoff:** A short, bounded recent history supports duplicate
handling without accumulating every movement refresh over a whole session.
Thirty seconds gives recent outcomes time to be retrieved; 256 records limits
growth on active connections. Busy traffic can reach the count limit sooner,
so this does not promise 30 seconds of result availability. These are Approved
initial tuning values, not measured capacity. Record count alone is not a byte
or total-memory bound: a [completed-cache byte budget is Proposed below](#completed-request-cache-byte-budget-recommendation).
The [incoming message-rate policy is Approved](INTERFACES.md#approved-incoming-message-rate);
outbound message sizes and pending-operation timeouts still need separate limits.
[Server outgoing-buffer handling](INTERFACES.md#slow-client-outgoing-buffer-recommendation)
and [connection/room capacity](INTERFACES.md#server-connection-and-room-capacity-recommendation)
are separately Approved; implementation/traffic qualification remain pending.

**Owner:** Hussain for registration/cache cleanup. **Reviewers:** Bader
for browser outcome handling and Qasim for one gameplay execution. Coding
ownership is Approved. **Dependencies:** Approved request semantics/clock
origins, agreed outcome schemas, separate pending-work/resource limits, and
implemented transport. No cache or transport implementation is added here.

**Acceptance when implemented; checks pending:** Use supplied time to check a
duplicate just before and exactly at 30,000 ms; prove duplicate access never
extends expiry. Complete 257 requests and verify the first record is evicted
and its ID cannot run again. Check pending duplicates, success/rejection/no-response
records, interleaved completion order, healthy-rematch retention, fresh-connection
reset, and unchanged movement freshness/chat allowance. Verify one bomb/chat/join
side effect both before and after eviction. Profile retained bytes and cleanup;
no resource or availability guarantee has been verified.

### Completed request-cache byte budget recommendation

**Prepared:** 2026-10-11. **Decision status:** Proposed — awaiting Bader's approval.
**Implementation status:** Not started; accounting/eviction/integration checks pending.

**Recommendation:** Add an inclusive **2 MiB (2,097,152 accounted bytes) per
connection** ceiling to the completed request-result cache. Retain a record only
while all three limits hold: at most 256 records, age less than 30,000 ms, and
total accounted bytes at most 2 MiB. Preserve the Approved completion-order
eviction, greatest-seen counter, duplicate semantics, and separate pending records.

| Boundary                  | Proposed behavior                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Accounting unit           | For each completed record, charge the UTF-8 byte length of its complete serialized retained data plus 128 bytes of bookkeeping allowance. Retained data includes request ID, original normalized meaning/type/context, original outcome or no-response marker, completion time, and any other retained record fields. Count repeated content in each record even if an implementation shares a reference; do not omit request content or charge only the response |
| Byte measurement          | Measure the actual JSON serialization, including escaping, rather than JavaScript string length or the incoming request's raw length. Compute the cost once when finalizing an immutable completed record; retained content must not grow afterward without re-accounting. On Node use`Buffer.byteLength(serializedRecord, 'utf8')`; keep clock reads/accounting outside deterministic rule actions                                                             |
| Insertion                 | Remove expired records first. For a candidate costing at most 2 MiB, evict oldest completed records until adding it satisfies both count and byte ceilings, then insert it. Apply admission and accounting atomically so no visible cache state exceeds either limit. At exactly 2,097,152 accounted bytes the cache fits                                                                                                                                         |
| Oversized single record   | If the candidate alone exceeds 2 MiB, do not cache it and do not evict useful existing records merely to attempt insertion. Settle the original operation and preserve its authoritative outcome; response sending still follows its event/transport policy. Release its completed pending registration and retain no separate unbounded uncached-result history. Its consumed ID remains protected by the greatest-seen counter                                  |
| Eviction and duplicates   | Subtract the stored cost on expiry/eviction and keep the greatest-seen request counter. Duplicate reads do not renew age or change eviction order. Once a record is unavailable, use the Approved`RESULT_UNAVAILABLE` behavior where feedback is supported; never execute the old ID again, and never claim eviction means the original operation failed                                                                                                        |
| Success and rejection     | Count accepted, rejected, and no-response completed records under the same formula. Byte pressure never changes a valid bomb/join/chat outcome into a rejection, truncates the outcome, refunds an ID, or automatically retries an operation                                                                                                                                                                                                                      |
| Pending and outgoing work | Do not evict unfinished operations to meet this completed-cache limit; retain their separate 32-request cap and duplicate attachment. Socket delivery buffers and other copies outside the completed cache require their own limits. Releasing a cache record is not evidence an outgoing send queue is bounded                                                                                                                                                   |
| Lifetime and cleanup      | Keep the byte total and records across healthy room transfers/rematches. Expiry and oldest-completion eviction use the existing monotonic clock/order. Close releases records and resets their total; a new connection starts an empty independent cache                                                                                                                                                                                                          |

**Example:** If retained records cost 12 KiB each including their accounting
allowance, 170 records cost 2,088,960 bytes and fit. Adding the 171st would exceed
2 MiB, so evict the oldest record before insertion, even though 256 records have
not been reached. The evicted request can never place another bomb. A single
record costing more than 2 MiB is left uncached; its first outcome remains valid.

**Reason/impact:** Counting records alone does not distinguish a tiny movement
marker from a large admission result. This adds a predictable retained-data
budget while preserving safe duplicate handling and normal gameplay outcomes.
Two MiB is an initial project recommendation, not measured safe capacity or a
promise that every result stays available for 30 seconds. The 128-byte charge is
an accounting allowance, not a precise measurement of object overhead. JavaScript
strings/objects, indexes, temporary serialization, pending work, and socket copies
can use additional heap; profile actual memory separately. This proposal does
not select the still-Open server-message size or permit oversized publications.

The byte-length operation follows the
[Node 24 Buffer documentation](https://nodejs.org/download/release/v24.21.0/docs/api/buffer.html#static-method-bufferbytelengthstring-encoding).
The 2 MiB limit, bookkeeping allowance, and cache behavior are project proposals.

**Owner:** Hussain for completed-cache accounting/admission/cleanup.
**Reviewers:** Bader for feedback and Qasim for one execution of gameplay actions.
**Dependencies:** Bader's approval, Approved request/outcome/count/lifetime/pending
policies, immutable normalized data, and implemented server request settlement.
**Acceptance after approval; checks pending:** Check costs with Arabic/emoji,
quotes/backslashes, accepted/rejected/no-response records, and exact byte boundaries.
Test simultaneous count/byte pressure, expiry before admission, out-of-order
completion, unchanged duplicate-read age/order, rematch retention, and close cleanup.
An oversized candidate must leave older useful records intact, release its pending
slot, and never execute twice; a byte-evicted bomb/chat/join must also execute once.
Compare accounting totals to independently serialized retained records and profile
heap/resource growth under representative four-player sessions. Review revised
budgets if valid results routinely lose useful availability; tests have not run.

<a id="pending-request-capacity-recommendation"></a>

### Approved pending request capacity

**Prepared:** 2026-10-11. **Approved by Bader:** 2026-10-11. **Decision status:** Approved.
**Implementation status:** Not started; admission/settlement/transport checks pending.

**Approved decision:** Admit at most 32 unfinished requests per connection. If all
slots are occupied, reject a new request before dispatch rather than adding it
to another waiting queue. Keep the connection and existing work; this limit alone
does not disconnect or forfeit a player. The Approved completed-record retention
policy remains separate.

| Boundary              | Approved behavior                                                                                                                                                                                                                                                                                                                                                                        |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pending meaning       | Count a distinct admitted request from atomic registration until its outcome settles, including requests waiting for gameplay/session processing. Completion releases its slot even if the outcome remains cached or its response is waiting for socket delivery                                                                                                                         |
| Count and scope       | Up to 32 pending requests across all events on one connection, not 32 per event/room/match. Share the budget across healthy room transfers/rematches; cancel or settle old-context work under existing lifecycle rules                                                                                                                                                                   |
| Duplicate or stale ID | Apply Approved duplicate/content/stale checks before reserving another slot. A matching pending duplicate attaches to its existing operation and consumes no additional slot; a completed duplicate cannot re-dispatch. Changed-content reuse and stale IDs retain their existing rejection behavior                                                                                     |
| Admission at capacity | For a well-formed new request in the supported envelope/ID domain, consume its ID through atomic registration but immediately complete it as rejected for server-busy capacity. It takes no pending slot and has no gameplay/session/chat effect. Retain the rejection or no-response marker under the Approved completed-result policy; retrying that ID can never execute it later     |
| Feedback and input    | Use the agreed per-event response/error contract to report the rejection where a response exists; exact event/code fields remain Open. No automatic resend of a rejected bomb/chat/join/transfer. Unadmitted movement cannot advance settled-input confirmation or renew held-input freshness; existing fresh movement requests and the stale-input stop retain their Approved semantics |
| Existing work         | Preserve admitted work and within-player processing order. Do not evict pending requests to make space or use completed-record expiry to abandon them. When one settles, a later new request may be admitted normally                                                                                                                                                                    |
| Closure and disposal  | Stop admitting work and release/cancel connection-owned pending records on closure. Old operations cannot mutate a replacement room/match or a fresh connection; already authoritative game effects retain existing departure rules                                                                                                                                                      |

For example, with 32 unfinished requests, a new bomb request is rejected and
places no bomb. Completing one earlier request frees a slot for a later new
intention. Resending the rejected bomb's old ID still returns its rejection when
available, or is stale after eviction; it never becomes a delayed bomb placement.

**Reason and tradeoff:** This complements the completed-history bound by limiting
unfinished operation count during slow processing. Normal held movement refreshes
every 100 ms and should settle through the separate server-step schedule; measure
rapid direction changes and busy four-player matches before validating headroom.
Thirty-two is an Approved initial bound, not a measured safe capacity. Under
sustained overload some genuine new actions can be rejected, which is preferable
to silently keeping an ever-growing backlog of old intentions.

This is not a total-memory or inbound-rate bound. Pending-operation timeouts,
request/response bytes, per-event rates, movement queues, outgoing queues, and
room/connection capacity remain separate Open decisions. It also does not promise
unfinished work will settle within the completed-cache's 30-second lifetime.

**Owner:** Hussain for atomic admission/records and capacity feedback.
**Reviewers:** Qasim for queued gameplay settlement and Bader for browser feedback
and input lifecycle. Coding ownership is Approved. **Dependencies:** Approved
request semantics/retention/input ordering, agreed event outcomes, module signatures,
separate queue/time/resource policies, and real transport/session/rule integration.

**Acceptance when implemented; checks pending:** Hold 32 distinct admitted requests
unfinished and reject the 33rd with zero dispatch or state changes. Duplicate a
pending/completed request at capacity without consuming another slot or side
effect. Settle one request, admit a new ID, and prove the rejected old ID never
runs before/after its cache eviction. Verify rejection consumes its request ID
but no chat allowance or movement freshness/settlement, responses awaiting delivery
do not retain pending slots, and rematch/disconnect cleanup prevents old-context
effects. Exercise rapid turns/stops and busy four-player play; record rejection
counts, pending peaks, retained bytes, and settlement latency. Checks have not run.

### Approved chat history and live delivery

Merge retained history and live chat by `(roomId, messageId)` and display each
accepted message once, ordered by its numeric suffix. The server's receipt order
settles concurrent sends. Preserve the Approved latest-100-message limit; seeing
`chat_37` as the first retained message does not imply a game/replay gap.
This does not add chat recovery, chat replay, or unbounded history. Leave/new
room clears displayed room history as already Approved.

**Reason/impact:** Scoped counters are easy to inspect and match existing
match-scoped entity IDs. Request registration separates repeated delivery from
a new intention; the watermark prevents old operations running after result
eviction. The server owns accepted chat identity and order. Safe-integer limits
follow [ECMAScript&#39;s numeric contract](https://tc39.es/ecma262/multipage/numbers-and-dates.html#sec-number.max_safe_integer);
the prefixes, scopes, and behavior are this project's Approved contract.

**Owners:** Hussain for request registration, result delivery, and chat
counters/history; Bader for browser allocation, pending UI, and chat merge;
Qasim for verifying game rules receive one accepted operation. **Reviewers:** All
three. **Dependencies:** Exact event/acknowledgement/error schemas, input sequencing,
bounded result-cache size/lifetime and pending-operation limit, rate limits, setup,
and server publication. [Completed-result retention is Approved](#approved-completed-request-result-retention);
[pending-request capacity is Approved](#approved-pending-request-capacity).
Other numeric cache budgets and extra events remain Open;
this decision is not a guarantee of exactly-once delivery across server restart.

**Acceptance when implemented; checks pending:** Duplicate a pending and completed
join/bomb/chat/transfer; verify one side effect and consistent available outcome.
Reject changed-content ID reuse; evict a result and prove its old ID never runs
again. Check fresh movement refresh versus duplicate freshness, independent
connections, healthy rematch counter retention, fresh-connection reset, malformed
IDs/overflow, and latest-100 history/live overlap without duplicate chat entries.
All four clients must agree on accepted chat order; chat remains outside replay.
