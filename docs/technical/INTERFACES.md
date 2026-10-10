# Interfaces between the browser, server, and game rules

**Decision status:** Mixed — Approved core conventions/encoding/version/ID formats/clocks/heartbeat detection/movement delivery/match ordering and recovery/coordinate units and anchors/server simulation interval;
Proposed payloads, server catch-up/overload, and module boundaries; Open remaining protocol details.
**Implementation status:** Not started; verification pending.
Use the [decision status guide](../planning/OPEN_DECISIONS.md#decision-status-guide) for labels.
No protocol or application code is implemented. Bader has confirmed the decisions
in section 2. Coding assignments, payload schemas, and the remaining conventions
are proposals. JavaScript ES modules, Node.js 24 LTS, server `ws`/native browser
WebSocket, Vite, npm, and a Git-pinned Rel3c dependency are approved in
[ARCHITECTURE.md](ARCHITECTURE.md#confirmed-technology-and-setup). Exact version
pins and setup verification remain follow-up work.

**Maintainer:** Bader. **Reviewers/contributors:** Qasim supplies game data and
rule boundaries; Hussain supplies connection, room, countdown, and chat examples.
All three review the contract before integrating their modules.

Use [PRD.md](../product/PRD.md) for requirements and unresolved product decisions,
[ARCHITECTURE.md](ARCHITECTURE.md) for boundaries,
[PROJECT_PLAN.md](../planning/PROJECT_PLAN.md) for tasks/dates, and
[ASSETS.md](../art/ASSETS.md) for confirmed artwork and its remaining decisions.
[GAME_RULES.md](../product/GAME_RULES.md) records the selected provisional lobby policy and
the movement/gameplay/active-match departure rules approved on 2026-10-10. Map
dimensions, density, corner reservations, and distinct layout directions are
approved in [GAME_RULES.md section 7](../product/GAME_RULES.md#7-approved-map-rules-and-layout-direction).
Exact wall layouts and remaining protocol details are still open. TEST_PLAN.md is still planned. This document defines
how information crosses boundaries; it does not settle their gameplay policies.

## 1. Responsibilities and first integration

Under the confirmed authoritative-server approach, with proposed module ownership:

| Part / proposed owner          | Receives                                                                  | Produces                                                               |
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

## 2. Confirmed decisions and remaining conventions

**Confirmed by Bader, project lead, on 2026-10-09:** The team standardized these
points so all three implementations use the same identity, position, time, and
message conventions. This replaces the earlier generic-ID and dotted-message
proposals; examples below now follow the agreement. These are planning decisions,
not evidence of implementation.

| Confirmed decision | Contract |
| --- | --- |
| Player ID | The server generates a UUID for each player. Nickname is display text, never the player ID. |
| Room ID | The server generates a UUID for each room; `room_<uuid>` is the supplied example representation. |
| Position format | Use `x` / `y`, with the origin at the map's top-left; `x` increases right and `y` increases down. |
| Time unit | All timer values use milliseconds (`ms`), including countdowns and bomb timers. |
| Authority | Clients send intentions; the server decides positions, collisions, lives, bombs, pickups, and final results. |
| Message naming | Use `namespace:event`; the supplied vocabulary is listed below. |

The agreed message-name examples are `player:join`, `player:leave`, `player:move`,
`player:bomb`, `chat:send`, `chat:message`, `room:update`, `game:start`,
`game:update`, and `game:end`. Their payloads and delivery directions below are
proposed. Additional names such as `player:joined` and `system:error` follow the
confirmed pattern but are not yet agreed events.

The table below includes the approved encoding/version choice and remaining
conventions to agree; each linked section records its decision status.

| Convention | Decision or proposal and reason | Review |
| --- | --- | --- |
| Encoding/version | Approved on 2026-10-10: [one JSON object per WebSocket text message](#approved-message-encoding-and-protocol-version), required version 1/type/object payload, validation before dispatch, incompatible-version refresh notice, and invalid-message feedback for malformed versions | All three |
| ID details | Approved on 2026-10-10: [UUID v4 player/room/match IDs](#approved-player-room-match-and-entity-id-formats), `room_`/`match_` prefixes, and per-match numbered bomb/flame/pickup IDs, stable and never reused within a match. Internal player lifetime/manual fresh joins and request/chat IDs are Approved; automatic recovery/session restoration is deferred under LOBBIES.md's Approved manual recovery policy | All three |
| Identity/appearance | `playerId` identifies a participant; `characterId` identifies artwork. [ASSETS.md section 8](../art/ASSETS.md#8-approved-character-selection) approves automatic free-character assignment, optional lobby/countdown selection, no room duplicates, and match-start lock. Appearance IDs and selection request/update schemas remain open | Bader + Hussain |
| Coordinate units and anchors | Approved by Bader on 2026-10-10: [tile units and collision-body centers](#approved-coordinate-units-and-anchors), integer map/entity cells, server center-to-cell bomb placement, and browser-only isometric projection/scaling using approved artwork anchors | Bader + Qasim; Hussain reviews delivery |
| Match time origin | Approved on 2026-10-10 in [timer clock origins](#approved-timer-clock-origins): finite logical milliseconds since initial match state at 0, allowing fractions; integer tick counts completed steps; reset only for a new match | All three |
| Lobby clock | Approved on 2026-10-10 in [timer clock origins](#approved-timer-clock-origins): monotonic server-process milliseconds for session deadlines; local-to-server synchronization algorithm remains Open | Bader + Hussain |
| Requests | Approved by Bader on 2026-10-10: [connection-scoped numbered request IDs and room-scoped chat IDs](#approved-request-and-chat-identifiers), duplicate/stale request handling, and history/live chat deduplication. Input sequencing, schemas, and numeric cache budgets remain Open | Bader + Hussain |
| Match ordering | Approved by Bader on 2026-10-10: [shared consecutive seq and full-snapshot recovery](#approved-match-update-ordering-and-snapshot-recovery), duplicate/stale handling, same-connection live recovery, and incomplete replay after gaps. Schemas, extra event names, and recovery budgets remain Open | All three |
| Room ordering | `revision` increases for each published room state; chat has separate server-issued message IDs; neither consumes match `seq` | Hussain |
| Data values | Plain JSON data only; finite numbers, explicit `null` where unavailable, keyed objects for entities | All three |

Under the Approved tile units, `{ "x": 1.5, "y": 1.5 }` is the center of the
cell at `{ "x": 1, "y": 1 }`. Network frequency and display interpolation remain
pending; the fixed server interval is separately Approved below. Movement style, base speed,
collision body, player pass-through, and corner assistance are approved in
[GAME_RULES.md](../product/GAME_RULES.md#4-approved-movement-and-controls). The tile-relative
gameplay dimensions and coordinate representation now share the Approved tile unit.
Rendering never advances the authoritative simulation.

### Approved message encoding and protocol version

**Decision status:** Approved by Bader on 2026-10-10.
**Implementation status:** Not started; parser/server/browser checks pending.

**Approved decision:** Send one JSON object per WebSocket text message in both
directions. Require the same three common fields on every application message:
`protocolVersion: 1`, `type` using the approved `namespace:event` names, and an
object `payload`. Keep event-specific request, room, match, ordering, and timing
fields in the agreed schema for that event. Do not bundle multiple application
messages in an array or introduce a binary encoding for the initial release.

**Reason:** A readable format fits the selected JavaScript browser/server stack
and lets the team inspect join, movement, chat, and update examples directly.
An explicit version makes incompatible builds detectable before their data is
applied. [RFC 8259](https://www.rfc-editor.org/rfc/rfc8259) defines JSON's text
format and supported data values; the envelope and compatibility policy below
are approved project choices, not requirements imposed by that standard.
No binary-compression performance benefit or JSON workload has been measured.

**Proposed owner:** Hussain for transport parsing and dispatch; Qasim reviews
normalized gameplay inputs; Bader reviews client validation and replay capture.
**Reviewers:** All three. **Dependencies:** Exact per-event schemas and allowed
message directions, setup, and acknowledgement/error definitions. Ownership
remains proposed; no parser or validator has been installed.

| Choice | Approved behavior |
| --- | --- |
| Wire format | One complete JSON object per WebSocket text message; top-level arrays, primitives, null, and binary messages are invalid application messages |
| Version | Require an integer `protocolVersion` equal to `1` on every message, including initial admission, chat, updates, and errors; no omitted-version default or automatic downgrade |
| Event | Require a known `type` allowed in that direction and current session phase; retain the approved `namespace:event` convention. The final event registry remains a separate decision |
| Payload | Require a JSON object, using `{}` when an event has no fields. Validate the event's required fields and types before dispatch; do not coerce strings into numbers or missing values into defaults |
| Values | Use JSON strings, finite numbers, booleans, arrays, objects, and explicit null as the event schema permits; no functions, native events, sockets, Date objects, or runtime classes in transport/state inputs |
| Extra fields | Unknown additive fields may be ignored; explicitly copy only validated, supported fields into normalized inputs. An extra field never overrides server-derived identity, authority, or a required field |
| Invalid inbound request | Reject malformed JSON, invalid shape/types, unknown events, or wrong-direction requests before any admission/gameplay/chat change. Send readable feedback when possible; preserve drafts and do not silently resend actions |
| Unsupported version | Reject the message and show: "Your game version is incompatible with the server. Please refresh the page to load the latest version." Ask the player to refresh; do not automatically reload or reinterpret it as version 1. Invalid server match data marks capture incomplete and follows the agreed connection/recovery policy |
| Malformed version | A missing or incorrectly typed `protocolVersion` is an invalid-message error; distinguish it from an integer version the receiver does not support. Reject before changing state |
| Compatibility changes | Optional fields that old receivers can ignore may stay in version 1. Changed field meanings/types, newly required fields, or changed required flows need a new protocol version and reviewed examples |
| Replay | Retain the protocol version with the completed recording. Playback requires a compatible decoder; show a readable unsupported-recording notice instead of applying incompatible data |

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
The example's `requestId` allocation/lifetime is separately Approved below;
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
**Implementation status:** Not started; verification pending.
This extends the confirmed server-generated player/room UUID conventions and
approved same-connection rematch retention. Visible P1–P4 labels have separately
been removed under GAME_RULES.md section 8; UUIDs remain internal identity keys.

| Stage or concept | Approved behavior |
| --- | --- |
| First successful admission | After validation, the server assigns a player UUID and associates it with the admitted connection. Rejected joins create no player/membership; no UUID is required just to view nickname entry |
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

**Proposed owners:** Hussain maintains connection/identity/admission; Qasim uses
normalized IDs in game rules; Bader uses keyed identities in display/replay.
**Reviewers:** All three. **Dependencies:** Selected setup, the Approved ID
formats below, agreed join/room/match schemas, and implemented membership/cleanup rules.

**Acceptance when implemented; checks pending:**

- Failed joins create no player. Accepted duplicate requests return the same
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
**Implementation status:** Not started; allocation/server/client/replay checks pending.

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

**Proposed owners:** Hussain for player/room/match allocation and validation;
Qasim for entity counters in rule state; Bader for keyed display and retained
replay identity. **Reviewers:** All three.
**Dependencies:** Approved internal identity lifecycle, per-entity schemas,
deterministic creation order, initial-state/counter inputs, and implemented setup.

| Identifier | Approved format and lifetime |
| --- | --- |
| Player | Lowercase hyphenated UUID v4, for example `11111111-1111-4111-8111-111111111111`; follow the approved healthy-connection/fresh-join lifecycle |
| Room | `room_` plus a lowercase hyphenated UUID v4; allocate once per new room, including the shared rematch destination; never derive it from the six-letter join code |
| Match | `match_` plus a lowercase hyphenated UUID v4; allocate once per new combat match, retain through results/replay, and allocate a fresh one for a rematch |
| Bomb | `bomb_1`, `bomb_2`, and so on, from a bomb counter belonging to that match |
| Flame entity | `flame_1`, `flame_2`, and so on, from a separate flame counter. The schema still decides whether an entity represents one cell or a blast group |
| Pickup | `pickup_1`, `pickup_2`, and so on, from a separate pickup counter; the pickup kind does not change its identity |
| Static cells | Use agreed map coordinates for fixed walls/blocks; the initial plan needs no independent UUID per static cell. Dynamic block/entity schema details remain open |
| Entity context | Treat `(matchId, entityId)` as the entity identity; never look up `bomb_1` globally or allow an old match's entity data to alter a new match |

Emit counters as positive base-10 integers without leading zeros; start each
entity type at 1 for a fresh match and advance after an authoritative entity is
created. Removed IDs stay retired for the rest of that match. Counters must not
wrap, decrease, or reset during play. A rejected intention creates no entity and
consumes no number; duplicate-input acceptance remains governed by the pending
request/sequence policy, rather than being inferred from an entity counter.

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
unchanged. Request/chat-message identifiers are separately Approved below.
Character/map IDs, seed formats,
sequence/revision fields, resource budgets, and exact entity representations
remain separate choices. The
shareable lobby code continues to be a separate approved lookup mechanism.

**Acceptance when implemented; checks pending:**

- Successful fresh admissions and new rooms/matches emit the stated formats;
  rejected joins emit no assignment. Existing connection identity and duplicate
  admission follow the approved lifecycle.
- Force an allocation collision through supplied test inputs: existing records
  remain intact and no conflicting identity is published.
- Create/remove/create each entity type: IDs remain stable across updates and
  the next creation receives a new number. Same inputs produce the same counters/IDs.
- Invalid actions create no entity/ID. ID allocation cannot change supplied
  gameplay random outcomes; counter reset/wrap is rejected.
- A rematch uses a fresh match UUID and fresh entity counters; delayed old-match
  data cannot move/remove its entities. Compare separate live clients and offline
  replay, including playback restart and completed-room cleanup.

### Approved timer clock origins

**Decision status:** Approved by Bader on 2026-10-10.
**Implementation status:** Not started; scheduler/client/replay checks pending.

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

**Proposed owners:** Hussain for server clock/deadlines and delivery; Qasim for
logical match timing; Bader for display and replay pacing. **Reviewers:** All three.
**Dependencies:** Agreed simulation scheduler, clock-synchronization messages,
per-event timestamp fields, setup, and public Rel3c scheduling APIs.

| Timing | Approved meaning |
| --- | --- |
| `serverTimeMs` | Nonnegative finite milliseconds on the current Node process's monotonic clock. Share this reference across its rooms and healthy connections; room/rematch creation does not reset it |
| Session deadlines | Waiting/countdown, rematch reservation expiry, finished-room cleanup, and chat allowance refill use that same server clock. Publish active lobby deadlines in that domain and null when inactive |
| `matchTimeMs` | Nonnegative finite logical milliseconds of completed authoritative simulation since the initial match state at 0. A fresh match/rematch resets it to 0; the previous recording keeps its original times |
| Match deadlines | Bomb placement/detonation, flame start/end, and damage-protection expiry use match time. Store deadlines as start plus duration in the same domain |
| `tick` | Integer completed-simulation-step index, starting at 0 for initial state. It counts simulation steps, independently of published-message sequence numbers; the 1,000/60 ms interval is separately Approved below |
| Numeric precision | Millisecond values may contain fractions. Preserve supplied timing through rules, transport, and capture; round only human-facing displays. This replaces the earlier integer-only match-time proposal without selecting a tick rate |
| Due-time checks | Compare deadlines against their own clock. Preserve approved processing order and protection/flame boundaries; fixed-step boundary handling is separately Approved below; catch-up policy remains pending |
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
independently from a socket timestamp. The scheduler's catch-up/load policy is a
separate decision, so match time need not equal server wall elapsed under load.
Keep the existing rule that clients cannot start, pause, or delay a match.

Clients need an agreed estimate mapping local monotonic time to server time for
countdown display and the proposed RV cue. Do not directly subtract browser
`performance.now()` from a server deadline: their origins differ. The offset/
latency estimator, refresh frequency, tolerance, and synchronization events
remain Open and must be reviewed before countdown/RV timing is called complete.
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

### Approved match update ordering and snapshot recovery

**Prepared:** 2026-10-10. **Revised:** 2026-10-10 after Bader asked how to recover
from missing updates. **Approved by Bader:** 2026-10-10. **Decision status:** Approved.
**Implementation status:** Not started; server/client/replay checks pending.

**Approved decision:** Keep one server-issued `seq` stream across `game:start`,
`game:update`, and `game:end`, starting at 0 and increasing by one per shared
publication. For the initial release, use complete authoritative state snapshots
for updates, as recorded in section 5. A valid newer full snapshot can restore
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
bounded-recovery timeout/retry values remain Open; this approval does not choose them.

[WebSocket is based on TCP](https://www.rfc-editor.org/rfc/rfc6455.html#section-1.2),
which provides [reliable, ordered delivery](https://www.rfc-editor.org/rfc/rfc9293.html#section-2.2).
Ordinary packet loss/delay therefore does not imply an application update number
was skipped. A genuine application gap warrants investigation of publication,
queues, or processing. Sequence checks help detect such problems; recovery does
not remove the need to fix their cause.

**Proposed owners:** Hussain for publication, snapshot delivery, and client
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
continues normally: recovery grants no pause, shield, restored lives, or extra
seat. Clear recovery state on scope exit and require fresh held input on success.

Use at most one outstanding snapshot request. Candidate events are `game:sync`
(client to server) and `game:snapshot` (server to requesting client); both are
**Proposed extra names**, not additions to the approved vocabulary yet. The server
verifies the existing connection's current membership and requested room/match.
A client-supplied player UUID cannot restore a departed player or another identity.

Respond with the map/configuration, participant metadata, complete current state,
match ID, logical time/tick, and `baselineSeq`. Correlate it to the outstanding
request and current context; request-ID formats and exact fields remain Open.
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
agreed before implementation. Recovery is bounded, with no endless retries or
socket reconnection. If the connection is lost or usable state cannot be obtained
within that agreed budget, use the existing manual recovery flow: preserve drafts
and completed local results/replay, close a failed session when appropriate, and
offer explicit fresh admission. Detected active departure still forfeits under
Approved rules. Healthy-connection state refresh is distinct from the deferred
automatic reconnection/session restoration policy in LOBBIES.md.

### Replay and publication limits

An accepted gap or missing initial history marks the current capture incomplete;
recovered live snapshots cannot clear that flag. Keep gameplay/results available,
show that this match's replay is unavailable/incomplete, and preserve previously
completed local recordings with their actual match identity. Never present an
older recording as the recovered match or invent missing actions.

Replay completeness still requires compatible initial data, contiguous captured
updates, authoritative end, no capture-limit loss, and publication of relevant
short-lived transitions. Full snapshots can miss entities created and removed
between publications; section 5's transition-publication decision remains Open.
Any future server history/retransmission feature needs a separate bounded design.

Assign sequence numbers after any valid publication batching/coalescing. Fix
unintentional omissions rather than treating sequence gaps as normal operation;
backpressure limits and slow-client handling remain separate decisions.
This decision leaves input/request ordering, room revisions, chat IDs, clock
synchronization, network rates, recovery budgets, and exact schemas Open.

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

### Approved coordinate units and anchors

**Prepared:** 2026-10-10. **Approved by Bader:** 2026-10-10. **Decision status:** Approved.
**Implementation status:** Not started; verification pending.
This fills in the agreed x/y axes and approved tile-relative movement/body size;
it does not change movement, map dimensions, or server authority.

**Task:** Give all three implementations the same meaning for every position.
**Proposed owners:** Qasim for simulation/collision, Bader for display/replay,
Hussain for payload validation/delivery. **Reviewers:** All three.
**Dependencies:** Approved movement/map rules; exact message fields and module
signatures before integration. Example-data checks do not require final artwork.

| Item | Approved representation |
| --- | --- |
| World unit | One tile is one unit in both axes; map origin `(0, 0)` is the top-left outer edge, including the border walls |
| Player position | Finite numeric `x`/`y` give the center of the approved square collision body; fractional coordinates support continuous cardinal movement |
| Cell coordinates | Starts, blocks, bombs, pickups, and each flame cell use integer column `x` and row `y`; map arrays are read as `rows[y][x]` |
| Cell extent | Cell `(c, r)` covers `[c, c + 1)` in x and `[r, r + 1)` in y; its center is `(c + 0.5, r + 0.5)` |
| Spawn conversion | Convert a start cell to its center once when initializing a player; do not add another half-tile in rendering/replay |
| Bomb placement cell | Use `(floor(player.x), floor(player.y))` from the authoritative center at placement, then apply approved placement/capacity/collision rules; client intentions provide no authoritative cell |
| Precision | Keep finite JavaScript numbers through simulation and JSON updates; do not round authoritative positions to cells or display pixels. Wire quantization is deferred unless measurement justifies a separately reviewed change |
| Pixel conversion | Only the browser projects logical coordinates into the approved 2:1 isometric view and applies uniform display scaling; resize/scaling never changes authoritative positions, speed, collisions, or recorded coordinates |

On the approved 13 × 11 map, valid cell indices are `x = 0..12`, `y = 0..10`.
The top-left start `(1, 1)` initializes the player at `(1.5, 1.5)`; the other
corner starts become `(11.5, 1.5)`, `(1.5, 9.5)`, and `(11.5, 9.5)`.
This specifies positions, not which player receives which corner.

The approved 0.7-tile body has half-size `0.35`: at `(1.5, 1.5)` its bounds are
`x = 1.15..1.85`, `y = 1.15..1.85`. Collision uses that geometry, not the visible
sprite's transparent padding, feet, or current animation frame. Wall/block/bomb
cells keep their one-tile geometry; flame damage and player overlap still follow
the approved gameplay rules. Validate map bounds and finite values before using
indices; do not silently clamp malformed authoritative data into another cell.

Logical x/y keep the agreed right/down axes of the unprojected grid. Isometric
screen directions follow STYLE_GUIDE.md: increasing x projects lower-right;
increasing y projects lower-left. Projection never rotates the authoritative
collision grid or changes the approved logical input directions.

For display, project the player center or a cell's `(c + 0.5, r + 0.5)` center
using the same conversion, with scaled tile width W and height H:

```text
screenX = offsetX + (x - y) * W / 2
screenY = offsetY + (x + y) * H / 2
W = 64 * displayScale
H = 32 * displayScale
spriteLeft = screenX - anchorPx.x * displayScale
spriteTop  = screenY - anchorPx.y * displayScale
```

The 64 × 32 base and per-sprite artwork anchors follow the Approved ASSETS.md
contract. At scale 1 and zero offsets, player center `(1.5, 1.5)` projects to
`(0, 48)`; its 48 × 64 character frame with anchor `(24, 56)` begins at
`(-24, -8)`. A floor sprite for cell `(1, 1)` uses the same projected center
and anchor `(32, 16)`, beginning at `(-32, 32)`. Offsets fit the full map and
artwork overhang; zero offsets illustrate arithmetic, not a viewport layout.
Scale 2 doubles these distances/anchors, while server position stays `(1.5, 1.5)`.
Use Rel3c property bindings and preserve keyed DOM nodes. Browser-only pixel
snapping may align display; never feed snapped positions back to rules or replay.

**Reason and impact:** Tile units match map cells and the already approved speed,
range, and collision-body settings. Center anchors make body bounds explicit and
let the display scale independently. Everyone uses one conversion, preventing
half-tile offsets or viewport-dependent collision/bomb placement in live/replay.
Axis-aligned rectangle geometry is documented in
[MDN's collision guide](https://developer.mozilla.org/en-US/docs/Games/Techniques/2D_collision_detection#axis-aligned_bounding_box);
the chosen units/anchors are this project's Approved contract, not an external
standard. Do not copy the guide's direct DOM/event wiring into the Rel3c app.

**Planned acceptance checks; not run:**

- All four spawn cells initialize to the stated centers; display and replay
  apply no additional center offset. Row/column lookups agree on a non-square map.
  Projection and frame anchors produce the stated pixel examples at scales 1/2;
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
**Implementation status:** Not started; transport/chat/deduplication checks pending.

**Approved decision:** Use `req_1`, `req_2`, … for browser requests on one connection,
and `chat_1`, `chat_2`, … for server-accepted messages in one room. Keep these
separate from player UUIDs, match publication sequence, and movement input sequence.
Request IDs correlate an operation with its outcome and prevent a repeated
operation from running twice; chat IDs identify one accepted history entry.

| Identifier | Approved allocation and lifetime |
| --- | --- |
| `requestId` | Browser adapter owns one increasing counter across all requests on the same WebSocket. Start at 1; allocate immediately before first send, then retain the ID for that operation. Do not allocate per screen, player, room, or match |
| Healthy rematch/room transfer | Keep the same request counter on the existing connection. Pending outcomes remain tied to their original operation/context and cannot switch a newer screen back to an old room |
| Fresh connection | Reset the local counter to 1. The server's request records belong to that connection only; an ID never restores an old player or membership |
| `messageId` | Server room state owns a counter starting at 1. Allocate `chat_N` once after chat validation and acceptance; rejected sends consume no chat ID. All recipients/history copies use the same ID, sender data, text, and accepted server time |
| Chat scope | Identify a message by `(roomId, messageId)`. Removing older history entries never resets the counter. A new room/rematch starts its own counter; messages from an old room cannot appear in the new channel |
| Format | Canonical ASCII prefix plus a positive decimal safe integer: no leading zero, sign, fraction, whitespace, or exponent. Stop before counter overflow; never wrap/reuse IDs. Exact failure feedback remains a schema decision |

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
follow [ECMAScript's numeric contract](https://tc39.es/ecma262/multipage/numbers-and-dates.html#sec-number.max_safe_integer);
the prefixes, scopes, and behavior are this project's Approved contract.

**Proposed owners:** Hussain for request registration, result delivery, and chat
counters/history; Bader for browser allocation, pending UI, and chat merge;
Qasim for verifying game rules receive one accepted operation. **Reviewers:** All
three. **Dependencies:** Exact event/acknowledgement/error schemas, input sequencing,
bounded result-cache size/lifetime and pending-operation limit, rate limits, setup,
and server publication. Numeric cache budgets and extra events remain Open;
this decision is not a guarantee of exactly-once delivery across server restart.

**Acceptance when implemented; checks pending:** Duplicate a pending and completed
join/bomb/chat/transfer; verify one side effect and consistent available outcome.
Reject changed-content ID reuse; evict a result and prove its old ID never runs
again. Check fresh movement refresh versus duplicate freshness, independent
connections, healthy rematch counter retention, fresh-connection reset, malformed
IDs/overflow, and latest-100 history/live overlap without duplicate chat entries.
All four clients must agree on accepted chat order; chat remains outside replay.

## 3. Browser requests

Each request has `protocolVersion`, `type`, `requestId`, and `payload`.
Match commands additionally include `matchId`. The connection supplies identity
and room membership; these are not trusted payload fields.
The examples below use the Approved `req_N` / `chat_N` identifiers above;
event-specific payload and response schemas remain Proposed/Open.

### Join and chat

```json
{
  "protocolVersion": 1,
  "type": "player:join",
  "requestId": "req_1",
  "payload": { "nickname": "Bader" }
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
Character selection is not part of the join example until its policy is agreed.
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
[Approved heartbeat policy](#approved-heartbeat-and-disconnect-detection). This draft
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
[the movement-delivery policy](#approved-movement-delivery). Exact
payload fields and input sequence allocation/order remain Open.

```json
{
  "protocolVersion": 1,
  "type": "player:bomb",
  "requestId": "req_4",
  "matchId": "match_44444444-4444-4444-8444-444444444444",
  "payload": { "inputSeq": 2 }
}
```

The server resolves the bomb's cell, fuse, owner, range, and capacity from the
approved GAME_RULES.md settings and authoritative state, including range captured
at placement. Bomb placement is one request per press; repeat-key behavior must
not place extra bombs accidentally. Proposal: ignore duplicate/older `inputSeq`
values without applying them twice, and preserve accepted input order.

### Approved movement delivery

**Approved:** Bader, 2026-10-10. **Decision status:** Approved.
**Implementation status:** Not started; rule/server/browser/network checks pending.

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
| Invalid or stale input | Ignore duplicate/older input and wrong-room/match/phase requests; malformed or rejected requests cannot change direction or renew its deadline. Use the agreed validation/error policy; acknowledgement fields and sequence scope remain separate Open decisions |
| Focus/chat/hidden/loss | Clear local held keys and stop refreshes immediately. Send `none` if the connection is usable. Return to control requires a fresh press; do not restore previous held keys automatically |
| Lifecycle changes | Begin with no held movement. Clear manual input and refreshes for boarding, match transitions, elimination, results/replay, room transfer, and departure. Use the appropriate lobby or match context; a delayed lobby request cannot control arena movement |
| Bombs | Space remains one bomb request per fresh press. Never periodically refresh or automatically resend bomb requests; duplicate handling follows the eventual input/request contract |

This is input delivery, not the simulation or rendering frequency. A held
direction moves continuously on the authoritative simulation; the Approved
100 ms refresh does not make movement or drawing run at ten frames per second.
The [server simulation interval](#approved-server-simulation-interval) is
separately Approved; publication rates and interpolation/prediction remain Open.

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

**Proposed owners:** Bader for Rel3c input/refresh cleanup; Hussain for transport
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

### Approved server simulation interval

**Approved:** Bader, 2026-10-10. **Decision status:** Approved.
**Implementation status:** Not started; scheduler/rule/performance checks pending.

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
| Scheduling | One authoritative driver advances each elapsed interval once. Callback delays cannot produce a single oversized movement step. Catch-up limits, input handling, and overload behavior are separately Proposed below; capacity limits remain Open |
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

Network publication frequency, snapshot/transition preservation, browser
interpolation/prediction, clock synchronization, and catch-up/overload policy
remain separate pending decisions. This policy does not approve a 60-message-per-
second network stream or silently discard unsimulated time during a server stall.
Replay still captures normalized authoritative updates and uses its own playback
clock; it does not depend on live server scheduling.

**Proposed owners:** Qasim for fixed-step gameplay; Hussain for the server driver
and room scheduling; Bader for display/replay separation. **Reviewers:** All three.
**Dependencies:** Approved rule order/clocks/movement delivery, agreed input ordering,
catch-up policy, setup, and shared module signatures.

**Acceptance when implemented; checks pending:** Check equivalent movement at
different browser frame rates, 60-step/one-second progress, fuse/flame/protection
boundaries, chains and simultaneous outcomes, stale-input expiry, one driver with
cleanup across rematches, and delayed callbacks without oversized movement.
Measure median/p95 step work and scheduling delay during four-player explosions,
chat, replay capture, and multiple rooms; separately profile browser frames for R14.

### Server catch-up and overload recommendation

**Prepared:** 2026-10-10. **Decision status:** Proposed — awaiting Bader's approval.
**Implementation status:** Not started; scheduler/input/replay/load checks pending.

**Recommendation:** Use bounded catch-up: at most **five fixed steps per active
room per scheduler pass**, with a **5 ms total simulation-work budget per pass**
across rooms. Keep the Approved 1,000/60 ms step size. After the budget, yield to
the Node event loop. Discard excess complete elapsed intervals and retain only
the fractional remainder below one step; do not retain an ever-growing debt.
These caps are proposed initial tuning values, pending profiling.

| Situation | Recommended behavior |
| --- | --- |
| Ordinary operation | Accumulate supplied monotonic elapsed time per active room. Run due fixed steps once and preserve the fractional remainder. No complete interval is discarded when all due work fits the budgets |
| Short delay | Retain at most the five most recent due server-time intervals, then execute them in order, subject to the shared work budget. Every executed step runs the entire Approved gameplay order |
| Fair scheduling | Use one server-owned driver with a rotating room order and one step per due room per round. Permit at most five rounds; check the total work budget between steps and yield at its limit. A single step cannot be interrupted, so profile overruns and limit active-room capacity separately |
| Budget exhausted or long stall | Discard older excess complete intervals and any complete due intervals left unexecuted at the end of the pass. Retain the fractional remainder and rebase future scheduling. Discarded server elapsed time never advances logical match time, positions, or gameplay deadlines |
| New or expired input | Retain server receipt time and processing order with accepted intentions. Apply new movement/bomb intentions only to a retained interval starting at or after receipt, or the next future interval; never backdate them into catch-up work. Check stale-input expiry before advancing movement and respect its deadline inside a retained interval. Expired input contributes no later movement; fresh input cannot travel through discarded time |
| Departures | Process known Leave/detected departure once at the next eligible gameplay step, ahead of participant intentions under Approved rule order. Do not backdate client timestamps or replay a departed player's input across catch-up steps |
| Match finishes | Stop further steps for that match immediately after its final outcome. Freeze tick/match time; continuing session maintenance cannot revive bombs, players, or pickups |

**Player-visible tradeoff:** After a long server stall, gameplay briefly freezes
and can fall behind real elapsed time. All players share the same slowed match.
Bombs, flames, and protection still last their Approved durations in logical match
time; they are not fast-forwarded across discarded intervals. This explicitly
chooses shared slowdown over a long burst of simulation work. It is not a client
pause control and does not change the normal 60-step target.

For example, with no previous remainder, a 500 ms stall makes 30 steps due.
Retain at most five (about 83.33 ms of simulation); discard the other 25. If the
work budget allows all five, tick advances by five, not 30. If it permits fewer,
discard the unexecuted complete intervals too. A normal 50 ms delay can run all
three due steps when they fit the work budget. These are planned fixtures, not
measured scheduler results.

**Independent session time:** Lobby/countdown, chat refill, rematch reservations,
and results cleanup still use server-process time and apply due transitions before
admission. Do not extend those deadlines because match time slowed. A match newly
started after a delayed countdown begins at match time 0 with no pre-start debt.
Heartbeat follows its Approved prolonged-stall re-probe rule; discarded simulation
time neither creates a false disconnect nor renews stale movement input.

Capture every authoritative transition required by replay from steps actually
executed, with logical match time/order. Do not invent transitions for discarded
intervals, and do not silently omit intermediate effects/results from a catch-up
batch. Live snapshot publication/transition schemas and replay budgets remain
separate decisions; replay reproduces gameplay timing rather than server pauses.

**Reason/impact:** Bounded work leaves opportunities for networking and other rooms
and prevents delayed updates from creating an unbounded catch-up loop. The author
of [Fix Your Timestep!](https://gafferongames.com/post/fix_your_timestep/) describes
limiting steps and accepting slowdown under load. Five steps and 5 ms are project
tuning proposals. Persistent budget overruns are a failed capacity/performance
check, not successful 60-step operation; measure them and set admission limits
before deployment. Exact room limits and overload feedback remain Open.

**Proposed owners:** Hussain for driver/time mapping and fair scheduling; Qasim
for fixed-step rules/input expiry; Bader for display/replay verification.
**Reviewers:** All three. **Dependencies:** Approved clocks/step interval/rule order,
agreed input ordering, transition publication, setup, and measured room capacity.

**Acceptance when implemented; checks pending:** Supplied-time fixtures cover
normal operation, three-step catch-up, the five-step cap, partial budget completion,
fractional remainder, and sustained overload with bounded debt. Verify receipt-time
input placement, stale-input expiry, idempotent departures, final-outcome freeze,
unextended session deadlines, heartbeat re-probing, and complete replay transitions.
Profile fairness, per-step/pass work, event-loop delay, discarded intervals, and
resource cleanup across four-player matches and multiple rooms in real integration.

## 4. Server messages for joining, waiting, and chat

Proposed join acknowledgement: `player:joined` to the joining connection.
This extra event is not part of the agreed vocabulary yet:

```json
{
  "protocolVersion": 1,
  "type": "player:joined",
  "requestId": "req_1",
  "roomId": "room_33333333-3333-4333-8333-333333333333",
  "payload": { "playerId": "11111111-1111-4111-8111-111111111111" }
}
```

Then send the latest `room:update` to the joined client and publish membership
changes to room participants:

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
message contains all current match entities. The [ordering/recovery decision](#approved-match-update-ordering-and-snapshot-recovery)
uses validated newer snapshots to recover live state after a gap; replay history
remains incomplete. This makes example data and independent modules simpler.
Measure bandwidth, capture size, and browser work during integration; a later
switch to partial updates needs a separately reviewed contract. Keyed DOM entities still keep stable nodes;
a complete snapshot does not mean rebuilding the arena.

`game:start` contains the map/configuration and initial state. The following is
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
          "markerId": "player_slot_1", "x": 1.5, "y": 1.5, "facing": "down",
          "lives": 3, "eliminated": false, "protectedUntilMs": 0,
          "bombCapacity": 1, "flameRange": 1, "speedTilesPerSecond": 3
        },
        "22222222-2222-4222-8222-222222222222": {
          "nickname": "Qasim", "characterId": "jesse_s1",
          "markerId": "player_slot_2", "x": 5.5, "y": 5.5, "facing": "up",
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
same map/appearance IDs. Candidate setting IDs are `super_meth_lab` and
`desert_rv`; remaining character IDs are `mike`, `hank`, and `gus_fring`.
Character selection/no room duplicates are approved in ASSETS.md section 8.
Host map-choice authority and defaults/countdown-start lock are Approved. Exact
wall layouts, markers, and RV placement/collision remain pending. Each selected map's fixed walls and generated
blocks must be included in initial match data for consistent live display/replay.
[GAME_RULES.md section 9](../product/GAME_RULES.md#9-map-selection-and-rv-decisions)
records Approved host choice of either setting, new/rematch defaults and
countdown-start lock, and the separate outside-grid decorative RV proposal. Room setting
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
calculates the authoritative move. This fixture does not choose a tick rate.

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
Pickup kinds are proposed as `bomb_capacity`, `flame_range`, and `speed`, mapped
to the confirmed appearances in ASSETS.md. Random drops/pickups have one server
result; browser animation cannot change damage or pickup timing.

Non-final hits update lives and `protectedUntilMs` without teleporting the player;
protection lasts 1,500 ms under the approved rules. Preserve upgrades after life
loss. Publish drops only when their flame-covered cell becomes clear, and remove
burned/collected pickups from the authoritative state. Drop chances, caps, speed
increments, and collection ties follow GAME_RULES.md. Hidden pending drops belong
to server rule state; their client schema, if needed, is still a protocol decision.

Publication must preserve short-lived flames and all observable transitions
needed for live display/replay. A slower snapshot schedule can miss entities
created and removed between messages. Resolve this by agreeing publication that
captures those transitions, or revising the schema to include timed events,
before calling replay capture complete. Simulation, network, and display rates
are separate decisions. The fixed server interval is Approved above; this payload
section does not select network or display rates.

`game:end` uses the next match `seq` and contains a complete final `state`.
Set its `outcome` to `{ "kind": "winner", "winnerPlayerId": "11111111-1111-4111-8111-111111111111" }`, or
`{ "kind": "draw", "winnerPlayerId": null }` when no eligible survivors remain
after all same-step damage/departures. Winner/draw and departure behavior are
approved in GAME_RULES.md; these field names remain proposals. Clients never
infer a final winner from an intermediate update. The final outcome freezes
gameplay, including leftover bombs. Retain the final state for results/replay.

## 6. How the server calls game rules

These are conceptual operations, not implemented exports or Rel3c methods.
The selected backend is JavaScript ES modules on Node.js 24. Agree actual
JavaScript signatures before module integration; selecting the stack does not
approve the payloads or function boundaries below.

| Operation               | Supplied input                                                                                               | Returned information                                                                       |
| ----------------------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| Create match            | Match/player IDs, agreed character assignments, selected layout, approved rules/configuration, seed          | Initial authoritative state and deterministic random-generator state                       |
| Advance match           | Previous state/random-generator state, validated identified inputs in accepted order, next logical time/tick | Next state/random-generator state, accepted/rejected input results, optional final outcome |
| Obtain display snapshot | Authoritative state                                                                                          | Serializable map/state data using section 5                                                |

Normalized gameplay input includes `playerId` assigned by the server, `inputSeq`,
the intention and its fields, and a server-assigned accepted order/tick. External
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

## 7. Validation, failures, and lifecycle

### Approved heartbeat and disconnect detection

**Approved:** Bader, 2026-10-10. **Decision status:** Approved.
**Implementation status:** Not started; transport/server/browser checks pending.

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
update watchdog/catch-up policy remains a separate interface decision.

Network ping/pong and socket effects remain outside deterministic Rel3c actions
and recorded match state. Feed one normalized server-detected departure with its
authoritative processing order/time into room/game handling; replay records the
resulting authoritative updates, not socket objects or heartbeat frames.

**Reason/impact:** Responsive connections can remain idle without being mistaken
for lost players; abandoned seats and active participants eventually clear even
without a clean close. The ten-second response budget tolerates ordinary delay
while limiting silent-loss retention. Server stalls and suspended clients can
extend or affect detection, so qualify the timing under representative workloads.

**Proposed owner:** Hussain for transport/detection; Qasim reviews normalized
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

### Message validation and failures

Validate JSON shape/version, required fields, finite numeric values, enums,
message size, membership, current match/phase, and input order on both boundaries.
Reject unsupported payload fields rather than trusting client authority.
Message bounds, rate limits, and disconnection thresholds for invalid/abusive
requests need agreement. Lost-connection detection follows the Approved policy above.

Proposed request failure format, using the additional event `system:error`:

```json
{
  "protocolVersion": 1,
  "type": "system:error",
  "requestId": "req_4",
  "payload": {
    "code": "BOMB_CAPACITY_REACHED",
    "message": "All your bombs are already placed."
  }
}
```

Candidate codes include `INVALID_MESSAGE`, `UNSUPPORTED_VERSION`,
`INVALID_NICKNAME`, `ROOM_FULL`, and `MATCH_NOT_ACTIVE`. Correlate parseable
requests by `requestId`; use `null` if it cannot be read. These unicast errors
do not consume match sequence numbers or mutate recorded match state.
Do not silently retry a bomb request as a new input. Follow
[Approved manual recovery](../product/LOBBIES.md#approved-connection-recovery):
preserve nickname/code drafts, require explicit fresh admission, and defer
automatic reconnect/resume. Exact error/detection schemas remain Open. For results-screen connection loss,
the approved POST_MATCH.md fallback preserves local results/replay and offers
nickname entry to join using a fresh connection. Active-match
reconnect/grace periods are excluded by the approved gameplay policy.

The [Approved match ordering/recovery policy](#approved-match-update-ordering-and-snapshot-recovery)
uses valid full snapshots to recover on the same healthy connection.
Ignore stale context; mark missed history incomplete for replay. Missing initial
data requests a complete baseline. Actual loss or bounded recovery failure uses
Approved manual rejoining. Recovery schemas, extra events, and exact budgets
remain Open; implementation and verification remain pending.

Chat focus and lost focus clear held gameplay keys. Send `direction: "none"`
when connected; the Approved server stale-input timeout covers failed delivery
under the [movement-delivery policy](#approved-movement-delivery).
Scope input handlers, timers, subscriptions, animations, and connections to their
actual owners: changing screens alone should not close a session-owned socket.
Dispose them when their owning scope ends, and clear room/match timers and input
queues when those scopes end. A new match has a distinct match ID and fresh
gameplay state; healthy continuing connections retain their player UUIDs.

## 8. Rel3c application and replay boundary

Hussain's network adapter parses/validates messages and supplies plain data to
Bader's shared client state/actions. Rel3c actions synchronously apply normalized
inputs; sockets, native events, responses, Promises, and DOM nodes stay outside
recorded state. Screen modules use the coordinated application lifecycle.
Use stable keys and property bindings for map/entities and public Rel3c APIs;
inspect the chosen version's guide/exports before naming or implementing APIs.

Bader's confirmed basic replay captures initial match data plus authoritative
updates and the final state with their match times/order. Keep chat, local screen
controls, socket effects, and connection errors outside the match recording.
Record protocol/rules versions, the pinned framework version, and capture status
(`complete` or `incomplete`, with a reason). A complete capture needs the start,
contiguous update order, final result, and no recording-limit loss; also verify
the transition-publication condition in section 5.

Playback uses a separate app/view without network effects, reusing arena display.
Apply records in bounded steps paced by `matchTimeMs`, retaining `seq` order when
times are equal. Put Play/Pause, Restart, and Back to results controls outside
the replay app's suppressed handlers. Check recording limits explicitly; the
default rolling history can evict the beginning. Preserve only the latest
completed match in the current browser session. Storage/sharing, seeking, speed
controls, replay libraries, and chat playback are outside initial scope.

## 9. Review decisions and acceptance checks

The confirmed decisions in section 2 are already recorded. Before approving the
remaining version 1 details, record status, approver, date, reason, and affected
examples for each. Proposed payloads/conventions above are not approvals.

| Decision still needed                                                        | Proposed coordinator                  | What it blocks                                       |
| ---------------------------------------------------------------------------- | ------------------------------------- | ---------------------------------------------------- |
| Exact runtime/dependency pins, Rel3c commit, setup verification, actual JavaScript module signatures; technology choices are approved in ARCHITECTURE.md | Bader + all three | Portable setup and implemented boundaries |
| Schemas, extra events, publication, rates, clock synchronization, input ordering, and limits; coordinate units/anchors and player/room/match/entity/request/chat ID contracts are Approved; numeric request-cache budgets remain Open | All three | Reliable integration, countdown, and complete replay |
| Evaluator confirmation of the selected provisional lobby policy in GAME_RULES.md | Bader obtains evaluator clarification | Final lobby policy/R04 sign-off |
| Map layouts, RV role, appearance IDs/selection schemas, identity markers; host map choice/defaults/lock are Approved in GAME_RULES.md section 9 and character selection behavior in ASSETS.md section 8 | Bader + Qasim + Hussain | Final initial-match data and artwork mapping |
| Map layouts and input delivery; movement and bomb/damage/upgrade/outcome rules are approved in GAME_RULES.md | Qasim + team | Rule integration and representative fixtures |
| Chat and post-match message schemas remain Open. Manual recovery and heartbeat/disconnect detection are Approved; automatic reconnect/session restoration is deferred. Room chat rules, nickname uniqueness/format/editing, POST_MATCH.md's rematch/transfer/reset/cleanup/manual results fallback, and active-match forfeiture/no reconnect are Approved; countdown joins/leaves are Provisional | Hussain + team | Session transitions and connection handling |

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
