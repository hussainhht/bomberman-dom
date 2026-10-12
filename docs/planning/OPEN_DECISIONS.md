# Development decision checklist

**Updated:** 2026-10-12. Keep approved and unresolved initial-release decisions
visible here. Existing proposals are starting points, not approvals.

**Decision status:** Mixed — 61 Approved, 1 Provisional, 5 Proposed, and 12 Open decisions (61/79 approved).
**Implementation status:** Common helpers, minimal frontend, server startup,
connection UUID assignment, nickname entry, server nickname admission, and room
membership updates exist; full lobby/gameplay integration pending.

## Decision status guide

Use the same labels in every planning document. Filenames and document titles
describe the subject, not whether every choice inside is approved.

| Mark | Decision status | Count | Meaning |
| --- | --- | --- | --- |
| ✅ | Approved | 61 | Bader/team chose this behavior; record approver and date where known |
| 🟨 | Provisional | 1 | Selected for development with an explicit condition still to resolve |
| 📝 | Proposed | 5 | A concrete recommendation exists but has not been approved |
| ⬜ | Open | 12 | A choice still needs to be made; options or partial recommendations may exist |
| **Total** | | **79** | **61 Approved** across sections 1–6 (18 pending resolution) |

### Approved decision count by section

- **Section 1 (Movement and playable maps):** 6 approved / 7 tracked (1 proposed)
- **Section 2 (Bombs, lives, upgrades, and outcomes):** 8 approved / 8 tracked (100% approved)
- **Section 3 (Rooms, player names, chat, and results):** 21 approved / 23 tracked (1 provisional, 1 open)
- **Section 4 (Shared data and update timing):** 21 approved / 27 tracked (3 proposed, 3 open)
- **Section 5 (Shared artwork and screen presentation):** 4 approved / 7 tracked (1 proposed, 2 open)
- **Section 6 (Setup details, ownership, and delivery):** 1 approved / 7 tracked (6 open)

**Mixed** in a document header means it contains decisions with different statuses;
each section/table identifies which choices are Approved, Provisional, Proposed,
or Open. “Confirmed” and “agreed” mean Approved, not implemented. Assignment
requirements are requirements, rather than team proposals awaiting approval.

Keep **Implementation status** separate: Not started, In progress, or Implemented.
Record verification separately as Pending or Verified with evidence. A check mark
approves a choice; it never marks implementation or testing complete. In this
repository, gameplay implementation is Not started and verification Pending.
Connection-only transport/UUID checks are recorded in
[ARCHITECTURE.md](../technical/ARCHITECTURE.md#player-connection-check).
Standalone common-contract helpers have separate implementation/check evidence in
[CONTRACT_CHECKS.md](../technical/CONTRACT_CHECKS.md); they do not complete a gameplay
or integrated-protocol decision.

**Maintainer:** Bader. **Reviewers:** Qasim and Hussain.
Discussion coordinators below follow the proposed coding split; they do not
confirm coding assignments. Record each approved choice, date, reason, and impact
in its source document, then mark its row ✅ here. Keep remaining details in
separate 📝 or ⬜ rows instead of checking a partly resolved decision. This checklist
is current when its marks match the decisions in the linked source documents.

## 1. Movement and playable maps

Agree these before map implementation. Record answers in
[GAME_RULES.md](../product/GAME_RULES.md); coordinate position data with
[INTERFACES.md](../technical/INTERFACES.md).

| Status | Decision | Agreement or next decision | Discuss with |
| --- | --- | --- | --- |
| ✅ | Movement and controls | Approved by Bader on 2026-10-10: continuous cardinal movement, controls/key priority, base speed, collision body, player pass-through, and corner assistance; see [GAME_RULES.md section 4](../product/GAME_RULES.md#4-approved-movement-and-controls) | Bader + Qasim |
| ✅ | Shared map rules and distinct layout direction | Approved on 2026-10-10: 13 × 11 including border, about 70% blocks in eligible cells, four reserved corner starts with two-cell inward clear lanes, and different fixed wall patterns per map; see [GAME_RULES.md section 7](../product/GAME_RULES.md#7-approved-map-rules-and-layout-direction) | Qasim + Bader + Hussain |
| 📝 | Exact per-map wall layouts | Review [GAME_RULES.md section 11](../product/GAME_RULES.md#11-exact-wall-layout-recommendation): regular lab pillars and staggered desert groups; concrete 13 × 11 grids, clear corner reservations, connected fixed geometry. Bader postponed review on 2026-10-10; approval/playtesting pending | Qasim + Bader + Hussain |
| ✅ | Starting-corner assignment | Approved by Bader on 2026-10-10: server-seeded assignment independent of host/character/lobby position; opposite corners for two players, shuffled distinct corners for three/four; fresh rematch assignment, stable initial mapping, and replay capture; see [GAME_RULES.md section 10](../product/GAME_RULES.md#10-approved-starting-corner-assignment); implementation/checks pending | Qasim + Hussain + Bader |
| ✅ | Host map choice | Approved by Bader on 2026-10-10: current host chooses super meth lab or desert; server validates/publishes the setting; replaces random-only selection/forced rematch alternation in [GAME_RULES.md section 9](../product/GAME_RULES.md#9-map-selection-and-rv-decisions); implementation/checks pending | All three |
| ✅ | Map defaults and lock timing | Approved by Bader on 2026-10-10: lab default for new rooms, previous setting as rematch default, and lock when ten-second countdown starts; see [section 9](../product/GAME_RULES.md#host-map-choice-and-defaults); implementation/checks pending | All three |
| ✅ | RV gameplay role | Approved by Bader on 2026-10-10: [section 9's scenery policy](../product/GAME_RULES.md#cooking-rv-as-scenery), non-interactive outside-grid RV with no movement/blast blocking or hazard/HUD occlusion. Artwork/implementation/checks pending; exact RV display placement/export remain Open | All three |

## 2. Bombs, lives, upgrades, and outcomes

Approved by Bader on 2026-10-10. Full rules, reasons, initial settings, and planned
checks are in [GAME_RULES.md section 5](../product/GAME_RULES.md#5-approved-bombs-lives-upgrades-and-outcomes).

| Status | Decision | Agreement or next decision | Discuss with |
| --- | --- | --- | --- |
| ✅ | Bomb starting values | Approved fuse/flame duration, initial capacity, and initial range | Qasim + team |
| ✅ | Bomb collision | Overlapping players can leave a new bomb; once clear, they cannot re-enter | Qasim + Bader |
| ✅ | Blast blocking and chain reactions | Approved wall/block/bomb blocking, immediate chains, and one pre-explosion layout per step | Qasim + team |
| ✅ | Damage and recovery | One qualifying hit removes one life; recover in place with timed protection; third life loss eliminates | Qasim + team |
| ✅ | Upgrade balance | Approved seeded drops, type distribution, delayed appearance, effects/caps, collection ties, and retention after life loss | Qasim + team |
| ✅ | Simultaneous final deaths | Decide the result after all same-step damage/departures: one survivor wins, zero survivors means a draw | Qasim + team |
| ✅ | Match time limit | Approved by Bader on 2026-10-10: five minutes of logical arena time, server-owned HUD timing, early survivor outcomes, final-step precedence, time-expired draw with multiple survivors, frozen final state, fresh rematch clock, and replay capture; see [GAME_RULES.md](../product/GAME_RULES.md#approved-five-minute-match-limit). Implementation/checks pending | Qasim + Hussain + Bader |
| ✅ | Active-match departures | Detected disconnect/leave forfeits immediately; no active-match reconnect/grace period; placed bombs persist during continuing play | Hussain + Qasim + Bader |

## 3. Rooms, player names, chat, and results

Agree these before the relevant session/screen behavior. Record policies in
[GAME_RULES.md](../product/GAME_RULES.md) and message changes in
[INTERFACES.md](../technical/INTERFACES.md).

| Status | Decision | Agreement or next decision | Discuss with |
| --- | --- | --- | --- |
| 🟨 | Lobby start and countdown policy | Selected for provisional development on 2026-10-09; follow [GAME_RULES.md section 1](../product/GAME_RULES.md#1-selected-provisional-lobby-policy) | Bader + Hussain |
| ⬜ | Evaluator confirmation of lobby timing | Obtain the answer covering two-player starts and the waiting-period interpretation before final approval/R04 sign-off; see [GAME_RULES.md section 2](../product/GAME_RULES.md#2-evaluator-clarification) | Bader |
| ✅ | Room assignment and full rooms | Approved by Bader on 2026-10-10 under [GAME_RULES.md section 6](../product/GAME_RULES.md#6-approved-room-assignment-and-full-room-behavior). The user-authorized 2026-10-12 slice implements/checks oldest waiting-room admission, capacity/fifth-player routing, repeated joins, and empty-room cleanup; [evidence](../technical/ARCHITECTURE.md#server-join-and-room-updates-check). Public/private/code admission, reservations, due countdown deadlines and a basic waiting view are now implemented/checked; [new evidence](../technical/LOBBY_ADMISSION_CHECKS.md). Full lobby/gameplay integration remains pending | Hussain + Bader |
| ✅ | Lobby discovery and codes-only scope | Approved on 2026-10-10: every lobby shows a shareable code; Quick play, Create lobby, Join by code, and Copy code support public/private admission. Invite links are deferred; see [LOBBIES.md](../product/LOBBIES.md) | Hussain + Bader + Qasim |
| ✅ | Lobby code policy | Approved by Bader on 2026-10-10: six uppercase letters excluding I/O, server-generated/live-unique stable room codes, case-insensitive entry, explicit Join, and a new code per rematch; see [LOBBIES.md](../product/LOBBIES.md#approved-code-policy); implemented/checked for admission and server rematch API; [evidence](../technical/LOBBY_ADMISSION_CHECKS.md); full rematch UI/protocol pending | Hussain + Bader + Qasim |
| ✅ | Los Pollos lobby and RV departure | Approved by Bader on 2026-10-10: Among Us-style Los Pollos Hermanos gathering scene, creator map choice, characters board the RV, it drives off, then players spawn in the selected arena; see [LOBBIES.md](../product/LOBBIES.md#approved-los-pollos-hermanos-lobby-and-rv-departure); artwork/implementation/checks pending | All three |
| ✅ | Lobby free walking and automatic boarding | Approved by Bader on 2026-10-10 in [LOBBIES.md](../product/LOBBIES.md#recommended-movement-and-departure-timing): free server-authoritative lobby walking, then automatic movement into the RV without boarding/ready input; vehicle departure precedes authoritative arena spawns. Departure timing is separately Approved below; layout/tuning and schemas remain Open; implementation/checks pending | All three |
| ✅ | RV departure timing | Approved by Bader on 2026-10-10: [LOBBIES.md timing policy](../product/LOBBIES.md#recommended-movement-and-departure-timing), boarding/driving during the final 3,000 ms of the existing countdown (about 2,000 ms boarding then 1,000 ms driving), no extra delay, cancellation/late-join handling, and server-controlled arena start. Implementation/checks pending; lobby geometry/movement tuning and schemas remain Open | All three |
| ✅ | Host controls and transfer | Approved by Bader on 2026-10-10: first member hosts, host-only Public/Private switch and map choice, transfer to earliest remaining admission, unchanged timers/codes, and first rematch arrival hosts; see [LOBBIES.md](../product/LOBBIES.md#approved-host-controls); map defaults/lock are separately Approved in GAME_RULES.md section 9; initial/transfer Host implemented/checked in [admission slice](../technical/LOBBY_ADMISSION_CHECKS.md), visibility/map controls pending | Hussain + Bader + Qasim |
| ✅ | Code allocation tuning | Approved by Bader on 2026-10-10: [bounded allocation policy](../product/LOBBIES.md#approved-code-allocation-tuning), at most 16 candidates total, atomic unique code/room creation, clean failure with explicit retry, preserved old membership/results on rematch failure, and request deduplication. Implemented/checked for admission and server rematch API; [evidence](../technical/LOBBY_ADMISSION_CHECKS.md); full rematch UI/protocol pending; other numeric budgets and protocol fields remain Open | Hussain + Bader + Qasim |
| ✅ | Public lobby-list scope | Approved by Bader on 2026-10-10: defer a searchable/browsable list; keep Quick play/Create lobby/Join by code/Copy code for the initial release; see [LOBBIES.md](../product/LOBBIES.md#approved-public-lobby-list-scope); implementation/checks pending | Hussain + Bader + Qasim |
| ✅ | Rejoining and connection failure | Approved by Bader on 2026-10-10: explicit manual rejoining with preserved nickname/code drafts, new UUIDs, normal code admission, and deferred automatic reconnection/session restoration; see [LOBBIES.md](../product/LOBBIES.md#approved-connection-recovery). Active-match forfeiture/no reconnect and manual results fallback remain Approved; schemas/implementation/checks pending | Hussain + Bader + Qasim |
| ✅ | Heartbeat and disconnect detection | Approved by Bader on 2026-10-10: server WebSocket ping/pong probes scheduled 5,000 ms after a matching response, a 10,000 ms response window, immediate known-close handling, one departure path, and re-probing after a prolonged server stall; see [TIMING.md](../technical/TIMING.md#approved-heartbeat-and-disconnect-detection). Implementation and real-network timing verification pending; movement-input expiry is separately Approved below; sequence fields and congestion budgets remain Open | Hussain + Qasim + Bader |
| ✅ | Unique nickname requirement | Bader requires no duplicate nicknames on 2026-10-10; see [section 8](../product/GAME_RULES.md#8-nickname-and-chat-decisions). Scope/comparison are separately Approved below | Hussain + Bader |
| ✅ | Visible player identification | Approved by Bader on 2026-10-10: remove P1–P4 badges; use unique nicknames/distinct characters plus a separate Host label and keep internal UUIDs. Supersedes the previous badge display decision; see [GAME_RULES.md](../product/GAME_RULES.md#approved-visible-player-identification); implementation/checks pending | All three |
| ✅ | Nickname uniqueness scope and comparison | Approved by Bader on 2026-10-10 under [the policy](../product/GAME_RULES.md#approved-nickname-uniqueness). Room-local normalized conflicts, membership-owned names, protected eligible rematch names, atomic transfer, and departure/expiry/deletion release implemented/checked at the server/API boundary by the user-authorized 2026-10-12 task; [evidence](../technical/ARCHITECTURE.md#membership-and-rematch-nickname-claims-check). C2/C7 protocol/UI integration remains pending | Hussain + Bader; Qasim reviews rematches |
| ✅ | Nickname format and editing | Approved by Bader on 2026-10-10; [section 8](../product/GAME_RULES.md#8-nickname-and-chat-decisions) governs the rules. Server normalization/format/limits and feedback with retained drafts implemented/checked by the user-authorized 2026-10-12 slice; [evidence](../technical/ARCHITECTURE.md#server-join-and-room-updates-check). Rematch integration remains pending | Hussain + Bader |
| ✅ | Chat rules | Approved by Bader on 2026-10-10: [room chat rules](../product/GAME_RULES.md#approved-room-chat-rules), 200 visible characters/800 bytes, burst of three then one per 2,000 ms, latest 100 messages, shared channel including eliminated/results, fresh history per rematch, safe input focus; schemas/implementation/checks pending | Hussain + Bader; Qasim reviews isolation |
| ✅ | Post-match group direction | Bader established on 2026-10-10 that Play again keeps returning players in the same lobby; see [POST_MATCH.md](../product/POST_MATCH.md#approved-direction). Basic replay is also approved separately below | Hussain + Bader + Qasim |
| ✅ | Post-match Leave | Approved by Bader on 2026-10-10: release membership, close the session connection, return to nickname entry with the previous name prefilled, and preserve local replay; see [POST_MATCH.md](../product/POST_MATCH.md#approved-direction); implementation/checks pending | Hussain + Bader |
| ✅ | Shared rematch lobby policy | Approved by Bader on 2026-10-10: create one shared new lobby; reserve eligible returning players' seats until decisions/60 seconds; inherit visibility; keep provisional lobby timing; explicitly offer Find a new game when unavailable; see [POST_MATCH.md](../product/POST_MATCH.md#approved-shared-rematch-lobby-policy); implementation/checks pending | Hussain + Bader + Qasim |
| ✅ | Room transition and reset | Approved by Bader on 2026-10-10: transfer one membership after validation, confirm before switching screens, handle duplicate/pending/failed admissions, retain nickname/connection/player UUID, reset live state and new-match settings, preserve completed results/replay; see [POST_MATCH.md](../product/POST_MATCH.md#approved-room-transition-and-reset); implementation/checks pending | Hussain + Bader + Qasim |
| ✅ | Finished-room lifetime and replay integration | Approved by Bader on 2026-10-10: server-room deletion after 60 seconds/when empty, expiry notification/resource cleanup, bounded rematch-reference lifetime, retained local results/replay, and results connection-loss fallback; see [POST_MATCH.md](../product/POST_MATCH.md#approved-finished-room-lifetime-and-replay-integration); implementation/checks pending | Hussain + Bader + Qasim |

## 4. Shared data and update timing

Agree the first usable examples before separate modules integrate. Record
answers in [INTERFACES.md](../technical/INTERFACES.md). Initial rates can be revised after
measurement; label provisional values explicitly.

| Status | Decision | Agreement or next decision | Discuss with |
| --- | --- | --- | --- |
| ✅ | Core multiplayer conventions | Server-generated UUID player/room IDs, x/y axes, millisecond timers, authority, and namespace:event naming; see [CONVENTIONS.md section 2](../technical/CONVENTIONS.md#2-confirmed-decisions-and-remaining-conventions) | All three |
| ✅ | Internal player identity lifecycle | Approved by Bader on 2026-10-10; user-directed allocation change on 2026-10-12 assigns the UUID at accepted connection before admission. Connection assignment/cleanup implemented; rematch/admission/history checks pending. See [CONVENTIONS.md](../technical/CONVENTIONS.md#approved-internal-player-identity-lifecycle) for reason/impact and linked evidence | All three |
| ✅ | Gameplay processing order | Approved whole-step damage, chains, pickup, and final-outcome order; server interval/catch-up are separately Approved and network publication is Approved below | All three |
| ✅ | Basic replay scope | Latest completed match in the browser session; Watch, Play/Pause, Restart, and Back to results; see [PROJECT_PLAN.md section 8](PROJECT_PLAN.md#8-replay-scope-and-checks) | Bader |
| ✅ | Coordinate units and anchors | Approved by Bader on 2026-10-10 in [CONVENTIONS.md](../technical/CONVENTIONS.md#approved-coordinate-units-and-anchors): tile units, fractional collision-body center coordinates, integer cell indices, server center-to-cell bomb placement, and browser-only isometric projection/scaling using approved artwork anchors; schemas, implementation, and checks pending | Bader + Qasim; Hussain reviews delivery |
| ✅ | Message encoding and protocol version | Approved by Bader on 2026-10-10: [JSON text messages with version 1/type/object payload](../technical/CONVENTIONS.md#approved-message-encoding-and-protocol-version), validation before dispatch, refresh notice for unsupported versions, and invalid-message errors for malformed versions; schemas/implementation/checks pending | All three |
| ⬜ | Message and entity data | Other per-event payload fields/directions; map/player/bomb/flame/pickup/outcome schemas; extra acknowledgement/error events. User-authorized [connection identity](../technical/MESSAGES.md#connection-identity-assignment) and [outbound nickname entry](../technical/MESSAGES.md#implemented-nickname-entry-request) are implemented; basic server admission and the [three lobby entry paths](../technical/MESSAGES.md#implemented-lobby-entry-paths) are user-authorized and implemented; unrelated events remain Open/Proposed. Shared catalog IDs are separately Approved below | All three |
| ✅ | Shared character, map, and power-up IDs | Approved by Bader on 2026-10-10: [CONVENTIONS.md catalog](../technical/CONVENTIONS.md#approved-shared-character-map-and-power-up-ids), fixed lowercase IDs, one shared catalog, unknown-value rejection, stable IDs across artwork/label changes, and replay preservation. Catalog/validators/integration/checks pending; payload fields remain Open/Proposed | All three |
| ✅ | Player, room, match, and entity ID formats | Approved by Bader on 2026-10-10: [UUID v4 players/rooms/matches](../technical/CONVENTIONS.md#approved-player-room-match-and-entity-id-formats), room_/match_ prefixes, per-match numbered bomb/flame/pickup IDs, stable lifetime/no reuse within a match, and replay capture; implementation/checks pending | All three |
| ✅ | Request and chat message identifiers | Approved by Bader on 2026-10-10 in [CONVENTIONS.md](../technical/CONVENTIONS.md#approved-request-and-chat-identifiers): connection-scoped req_N, room-scoped chat_N, one execution for duplicate requests, stale-request rejection after result eviction, and bounded history/live deduplication; admission duplicate handling is implemented/checked with [user-selected latest-result retention](../technical/CONVENTIONS.md#implemented-admission-result-retention); chat/game schemas and budgets remain pending | All three |
| ✅ | Timer clock origins | Approved by Bader on 2026-10-10 in [TIMING.md](../technical/TIMING.md#approved-timer-clock-origins): server-process monotonic time for session deadlines, elapsed logical match time starting at 0 for gameplay/replay, separate playback clock, fractional-ms support; synchronization/rates/implementation/checks pending | All three |
| ✅ | Match update ordering and snapshot recovery | Approved by Bader on 2026-10-10 in [MATCH_SYNC.md](../technical/MATCH_SYNC.md#approved-match-update-ordering-and-snapshot-recovery): numbered full snapshots, apply once, ignore stale context, recover live state on the same healthy connection, and mark missed replay history incomplete; bounded recovery failure/actual loss uses existing manual policy. Schemas, extra events, exact recovery budgets, implementation, and checks remain pending | All three |
| ✅ | Movement input ordering and confirmation | Approved by Bader on 2026-10-10: [TIMING.md policy](../technical/TIMING.md#input-ordering-and-confirmation-recommendation), movement-only counters per player/lobby-or-match context, stale rejection, server receipt/processing order, settled movement plus effective direction in shared snapshots, and separate request-ID handling for bombs. Implementation/checks pending; exact fields/queue budgets Open | All three |
| ✅ | Room-update revisions | Approved by Bader on 2026-10-10: [MATCH_SYNC.md policy](../technical/MATCH_SYNC.md#room-update-revision-recommendation), server-owned per-room revisions on changed full snapshots, stale/duplicate rejection, direct forward-gap application, private resend reuse, and reset for a new room. Implementation/checks pending; schemas/lobby publication rate/budgets Open | All three |
| ✅ | Clock synchronization | Approved by Bader on 2026-10-10: [TIMING.md policy](../technical/TIMING.md#browser-clock-alignment-recommendation), four-timestamp offset/delay estimates over the existing socket, bounded recent low-delay samples, calibration/refresh, server-owned countdown deadlines, and separate logical match time/replay. Implementation/checks pending; exact timing/snapshot fields and measured accuracy remain pending. Room revisions are separately Approved | All three |
| ✅ | Movement delivery | Approved by Bader on 2026-10-10: [TIMING.md policy](../technical/TIMING.md#approved-movement-delivery), immediate direction changes, 100 ms held-direction refresh, 500 ms stale-input stop without departure, validated fresh input, lifecycle cleanup, and key fallback. Implementation/timing checks pending; sequence fields and congestion budgets remain Open | Hussain + Qasim + Bader |
| ✅ | Server simulation interval | Approved by Bader on 2026-10-10: [TIMING.md policy](../technical/TIMING.md#approved-server-simulation-interval), 60 fixed steps per second (1,000/60 ms), tick-derived match time, due deadlines at the first eligible step, and separate rendering/network rates; implementation and profiling pending | All three |
| ✅ | Server catch-up and overload | Approved by Bader on 2026-10-10: [TIMING.md policy](../technical/TIMING.md#approved-server-catch-up-and-overload), five-step batches/5 ms shared work budget with fair rotation, retained pending work across passes, separate 1,000 ms emergency backlog cap, receipt-time input handling, independent session deadlines, and complete replay transitions. Implementation/profiling pending; capacity limits/feedback remain Open | All three |
| ✅ | Display smoothing and prediction | Approved by Bader on 2026-10-10: [MATCH_SYNC.md policy](../technical/MATCH_SYNC.md#movement-display-recommendation), movement-only local prediction with server correction, buffered confirmed movement for others, authoritative hazards, bounded display work separate from replay, and lifecycle cleanup. Implementation/browser/latency checks pending; numeric tuning is unverified, and schemas/helper signatures/budgets remain pending | All three |
| ✅ | Network publication and transition preservation | Approved by Bader on 2026-10-10: [MATCH_SYNC.md policy](../technical/MATCH_SYNC.md#network-publication-recommendation), routine complete snapshots every three steps (20/s), extra publications after important changes, one message per completed step at most, and ordered effect data for changes a final snapshot cannot represent; preserve catch-up history. Implementation/checks pending; exact schemas, backpressure, and resource budgets remain Open | All three |
| 📝 | Snapshot recovery timeout and retry budget | Review [MATCH_SYNC.md recommendation](../technical/MATCH_SYNC.md#snapshot-recovery-budget-recommendation): 2,000-ms wait, one fresh-correlated retry, 4,000-ms total episode, immediate definitive-failure handling, and Approved manual recovery on failure. Applies only when a usable match baseline must be requested; no automatic reconnect. Approval/schema/browser/transport checks pending | Hussain + Bader + Qasim |
| ⬜ | Module boundaries and signatures | Exact game-rule functions, their inputs/results, and browser network/screen interfaces using the coordinated application state | All three |
| ✅ | Client request size | Approved by Bader on 2026-10-10: [INTERFACES.md policy](../technical/INTERFACES.md#client-request-size-recommendation), inclusive 8 KiB UTF-8 whole-message maximum (smaller valid requests allowed), before parsing/registration, fragment-aware receiver enforcement, browser send prevention, and oversize closure with existing departure rules. Implementation/transport checks pending; other resource budgets remain Open | Hussain + Qasim + Bader |
| ⬜ | Validation and remaining resource limits | Server-message size, request/input rate limits, fragment/pending-work/cache-byte/slow-client budgets, and other disconnection thresholds for invalid/abusive requests; client size and lost-connection detection are separately Approved, completed-result count/lifetime is separately Proposed below | Hussain + Qasim + Bader |
| ✅ | WebSocket message compression | Approved by Bader on 2026-10-10: [ARCHITECTURE.md policy](../technical/ARCHITECTURE.md#approved-websocket-compression-policy). Configuration factory implemented with explicit permessage-deflate disablement; [Node 24/ws 8.22.0 and Chrome/Firefox handshake/text checks passed](../technical/ARCHITECTURE.md#compression-and-byte-limit-checks). Application startup, real protocol integration, bandwidth/performance profiling, and other budgets remain pending | Hussain + Bader + Qasim |
| 📝 | Completed request-result retention | Review [CONVENTIONS.md recommendation](../technical/CONVENTIONS.md#completed-request-result-retention-recommendation): retain at most 256 completed records per connection for less than 30,000 ms after completion, evict oldest completions first, and never repeat an expired operation. Keep pending records separate and retain the greatest-seen counter across healthy rematches. Approval/implementation/checks pending; pending-work/byte/rate limits remain Open | Hussain + Bader + Qasim |
| 📝 | Replay capture format and budget | Review [REPLAY.md recommendation](../technical/REPLAY.md#replay-capture-limits-recommendation): compact lossless confirmed changes, non-evicting session capture without a duration cutoff, initial 64 MiB/100,000-slot budgets, and labelled partial playback only for a valid resource-limited prefix. Preserve the previous complete replay and live play/results. Approval/schema/profile checks pending; no proven duration or heap bound | Bader + Qasim + Hussain |

## 5. Shared artwork and screen presentation

Agree the brief/export settings before full asset production. Record answers in
[ASSETS.md](../art/ASSETS.md); map collision/layout decisions also belong in GAME_RULES.md.

| Status | Decision | Agreement or next decision | Discuss with |
| --- | --- | --- | --- |
| ✅ | Theme and asset scope/owners | Breaking Bad; five confirmed characters, two map settings, three themed pickups, and the three-person sprite split; see [ASSETS.md](../art/ASSETS.md). Detailed art/assignment/layout choices remain open below | All three; Bader coordinates |
| ✅ | Visual style, palette, and UI direction | Bader supplied Bombing Bad industrial neo-pixel art, exact base tokens, isometric DOM presentation, 16:9 composition, and top HUD on 2026-10-10; aligned with three lives, three confirmed pickups, both maps, and existing rules in [STYLE_GUIDE.md](../art/STYLE_GUIDE.md); implementation/visual checks pending | All three; Bader coordinates |
| ⬜ | Shared source reference and remaining character details | Choose a matching asset pack or AI sample reference, actual fonts, and remaining approved-roster outfit details before full production | All three; Bader coordinates |
| ✅ | Character assignment | Approved by Bader on 2026-10-10 in [ASSETS.md section 8](../art/ASSETS.md#8-approved-character-selection): automatic free-character assignment, optional lobby/countdown selection, no room duplicates, server-owned conflicts, match-start lock, and next-room preference fallback; implementation/checks pending. Visible identity uses nicknames/distinct characters with a separate Host label; P1–P4 badges are removed | Bader + Hussain |
| 📝 | Viewport and uniform scaling | Review [STYLE_GUIDE.md recommendation](../art/STYLE_GUIDE.md#viewport-and-scaling-recommendation): 1280 × 720 reference stage, minimum 1024 × 576 available CSS content space, uniform 16:9 fit up to 2×, reserved HUD/chat, and nonblocking smaller-window feedback with the whole map visible. Approval/artwork/font/browser/DPR/performance checks pending | Bader + Hussain + Qasim |
| ⬜ | Remaining HUD and RV display/export sizes | Keep Approved source frame sizes/anchors; agree other HUD icons, final card/font metrics, and exact RV placement/export bounds against the Proposed stage composition before full artwork production | Bader + Qasim + Hussain |
| ✅ | Export and animation contract | Approved by Bader on 2026-10-10 in [ASSETS.md section 7](../art/ASSETS.md#7-approved-export-and-animation-contract): alpha PNGs, fixed frame boxes/ground anchors, four-direction static idle and two-frame walk, static bombs/pickups, two-frame flames, naming/metadata, and sample checks; files/integration/checks pending | All three |

## 6. Setup details, ownership, and delivery

Settle initial setup details when work starts; choose hosting before deployment.
Record setup choices in [ARCHITECTURE.md](../technical/ARCHITECTURE.md), real commands in
[README.md](../../README.md), and assignments/dates in
[PROJECT_PLAN.md](PROJECT_PLAN.md).

| Status | Decision | Agreement or next decision | Discuss with |
| --- | --- | --- | --- |
| ✅ | Technology and setup approach | JavaScript ES modules, Node.js 24 LTS, server ws/native browser WebSocket, Vite/npm, Git-pinned Rel3c, Node tests, and one in-memory server with the agreed development/deployment shape; see [ARCHITECTURE.md](../technical/ARCHITECTURE.md#confirmed-technology-and-setup). Exact pins/configuration/hosting remain open below | Bader + team |
| ⬜ | Exact version pins | Runtime/npm/Vite/Rel3c pins selected during authorized initialization; ws 8.22.0 selected during transport implementation on 2026-10-10. See [frontend setup](../technical/ARCHITECTURE.md#frontend-framework-initialization) and [transport pin/checks](../technical/ARCHITECTURE.md#compression-and-byte-limit-checks). Team confirmation of the complete selected pin set and full-stack qualification remain pending | Bader + team |
| ⬜ | Runtime configuration and hosting | Frontend development/preview ports and commands exist; see [setup record](../technical/ARCHITECTURE.md#frontend-framework-initialization). Server/proxy configuration, backend environment settings, and hosting remain Open | Bader + Hussain |
| ⬜ | Coding and shared-file ownership | Confirm proposed coding assignments and folder/module ownership, including who coordinates setup/shared interfaces and who reviews each task | All three |
| ⬜ | Calendar and capacity | Actual kickoff/deadline dates, available hours, milestone demonstration dates, and whether estimates fit available time including assets/replay | Bader + team |
| ⬜ | Review and daily coordination | Task board location, daily check-in time, and review/integration process | All three |
| ⬜ | Verification environments | Exact Chrome/Firefox versions and machines, minimum supported viewport, and representative four-player/live-replay profiling workload | All three; Bader coordinates |

Testing and asset preparation remain implementation tasks. Deferred bonus ideas
do not need decisions before the initial release and are kept in PRD/ASSETS.
