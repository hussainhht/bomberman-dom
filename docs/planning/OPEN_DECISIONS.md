# Development decision checklist

**Updated:** 2026-10-10. Keep approved and unresolved initial-release decisions
visible here. Existing proposals are starting points, not approvals.

**Decision status:** Mixed — 50 Approved, 1 Provisional, 5 Proposed, and 14 Open decisions (50/70 approved).
**Implementation status:** Not started; verification pending.

## Decision status guide

Use the same labels in every planning document. Filenames and document titles
describe the subject, not whether every choice inside is approved.

| Mark | Decision status | Count | Meaning |
| --- | --- | --- | --- |
| ✅ | Approved | 50 | Bader/team chose this behavior; record approver and date where known |
| 🟨 | Provisional | 1 | Selected for development with an explicit condition still to resolve |
| 📝 | Proposed | 5 | A concrete recommendation exists but has not been approved |
| ⬜ | Open | 14 | A choice still needs to be made; options or partial recommendations may exist |
| **Total** | | **70** | **50 Approved** across sections 1–6 (20 pending resolution) |

### Approved decision count by section

- **Section 1 (Movement and playable maps):** 5 approved / 7 tracked (2 proposed)
- **Section 2 (Bombs, lives, upgrades, and outcomes):** 7 approved / 7 tracked (100% approved)
- **Section 3 (Rooms, player names, chat, and results):** 19 approved / 23 tracked (1 provisional, 2 proposed, 1 open)
- **Section 4 (Shared data and update timing):** 14 approved / 20 tracked (1 proposed, 5 open)
- **Section 5 (Shared artwork and screen presentation):** 4 approved / 6 tracked (2 open)
- **Section 6 (Setup details, ownership, and delivery):** 1 approved / 7 tracked (6 open)

**Mixed** in a document header means it contains decisions with different statuses;
each section/table identifies which choices are Approved, Provisional, Proposed,
or Open. “Confirmed” and “agreed” mean Approved, not implemented. Assignment
requirements are requirements, rather than team proposals awaiting approval.

Keep **Implementation status** separate: Not started, In progress, or Implemented.
Record verification separately as Pending or Verified with evidence. A check mark
approves a choice; it never marks implementation or testing complete. In this
repository, game/transport implementation is Not started and verification Pending.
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
| 📝 | RV gameplay role | Review [section 9's scenery proposal](../product/GAME_RULES.md#cooking-rv-as-scenery): non-interactive outside-grid RV; role awaits approval. Exact RV display placement/export remain Open | All three |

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
| ✅ | Active-match departures | Detected disconnect/leave forfeits immediately; no active-match reconnect/grace period; placed bombs persist during continuing play | Hussain + Qasim + Bader |

## 3. Rooms, player names, chat, and results

Agree these before the relevant session/screen behavior. Record policies in
[GAME_RULES.md](../product/GAME_RULES.md) and message changes in
[INTERFACES.md](../technical/INTERFACES.md).

| Status | Decision | Agreement or next decision | Discuss with |
| --- | --- | --- | --- |
| 🟨 | Lobby start and countdown policy | Selected for provisional development on 2026-10-09; follow [GAME_RULES.md section 1](../product/GAME_RULES.md#1-selected-provisional-lobby-policy) | Bader + Hussain |
| ⬜ | Evaluator confirmation of lobby timing | Obtain the answer covering two-player starts and the waiting-period interpretation before final approval/R04 sign-off; see [GAME_RULES.md section 2](../product/GAME_RULES.md#2-evaluator-clarification) | Bader |
| ✅ | Room assignment and full rooms | Approved by Bader on 2026-10-10: Quick play assigns the oldest eligible public waiting/countdown room or creates another; atomic admission, deadline checks, duplicate-join handling, and empty-lobby cleanup follow [GAME_RULES.md section 6](../product/GAME_RULES.md#6-approved-room-assignment-and-full-room-behavior); implementation/checks pending | Hussain + Bader |
| ✅ | Lobby discovery and codes-only scope | Approved on 2026-10-10: every lobby shows a shareable code; Quick play, Create lobby, Join by code, and Copy code support public/private admission. Invite links are deferred; see [LOBBIES.md](../product/LOBBIES.md) | Hussain + Bader + Qasim |
| ✅ | Lobby code policy | Approved by Bader on 2026-10-10: six uppercase letters excluding I/O, server-generated/live-unique stable room codes, case-insensitive entry, explicit Join, and a new code per rematch; see [LOBBIES.md](../product/LOBBIES.md#approved-code-policy); implementation/checks pending | Hussain + Bader + Qasim |
| ✅ | Los Pollos lobby and RV departure | Approved by Bader on 2026-10-10: Among Us-style Los Pollos Hermanos gathering scene, creator map choice, characters board the RV, it drives off, then players spawn in the selected arena; see [LOBBIES.md](../product/LOBBIES.md#approved-los-pollos-hermanos-lobby-and-rv-departure); artwork/implementation/checks pending | All three |
| ✅ | Lobby free walking and automatic boarding | Approved by Bader on 2026-10-10 in [LOBBIES.md](../product/LOBBIES.md#recommended-movement-and-departure-timing): free server-authoritative lobby walking, then automatic movement into the RV without boarding/ready input; vehicle departure precedes authoritative arena spawns. Exact timing, layout/tuning, and schemas remain separate pending choices; implementation/checks pending | All three |
| 📝 | RV departure timing | Review [LOBBIES.md's timing recommendation](../product/LOBBIES.md#recommended-movement-and-departure-timing): boarding/driving during the final 3,000 ms of the existing countdown, with cancellation/late-join handling and server-controlled arena start. Exact duration and within-versus-after-countdown timing await approval | All three |
| ✅ | Host controls and transfer | Approved by Bader on 2026-10-10: first member hosts, host-only Public/Private switch and map choice, transfer to earliest remaining admission, unchanged timers/codes, and first rematch arrival hosts; see [LOBBIES.md](../product/LOBBIES.md#approved-host-controls); map defaults/lock are separately Approved in GAME_RULES.md section 9 | Hussain + Bader + Qasim |
| 📝 | Code allocation tuning | Review the [bounded retry recommendation](../product/LOBBIES.md#proposed-allocation-tuning): at most 16 generation attempts; numeric budgets and protocol fields remain separate Open details | Hussain + Bader + Qasim |
| ✅ | Public lobby-list scope | Approved by Bader on 2026-10-10: defer a searchable/browsable list; keep Quick play/Create lobby/Join by code/Copy code for the initial release; see [LOBBIES.md](../product/LOBBIES.md#approved-public-lobby-list-scope); implementation/checks pending | Hussain + Bader + Qasim |
| ✅ | Rejoining and connection failure | Approved by Bader on 2026-10-10: explicit manual rejoining with preserved nickname/code drafts, new UUIDs, normal code admission, and deferred automatic reconnection/session restoration; see [LOBBIES.md](../product/LOBBIES.md#approved-connection-recovery). Active-match forfeiture/no reconnect and manual results fallback remain Approved; schemas/implementation/checks pending | Hussain + Bader + Qasim |
| ✅ | Heartbeat and disconnect detection | Approved by Bader on 2026-10-10: server WebSocket ping/pong probes scheduled 5,000 ms after a matching response, a 10,000 ms response window, immediate known-close handling, one departure path, and re-probing after a prolonged server stall; see [TIMING.md](../technical/TIMING.md#approved-heartbeat-and-disconnect-detection). Implementation and real-network timing verification pending; movement-input expiry is separately Approved below; sequence fields and congestion budgets remain Open | Hussain + Qasim + Bader |
| ✅ | Unique nickname requirement | Bader requires no duplicate nicknames on 2026-10-10; see [section 8](../product/GAME_RULES.md#8-nickname-and-chat-decisions). Scope/comparison are separately Approved below | Hussain + Bader |
| ✅ | Visible player identification | Approved by Bader on 2026-10-10: remove P1–P4 badges; use unique nicknames/distinct characters plus a separate Host label and keep internal UUIDs. Supersedes the previous badge display decision; see [GAME_RULES.md](../product/GAME_RULES.md#approved-visible-player-identification); implementation/checks pending | All three |
| ✅ | Nickname uniqueness scope and comparison | Approved by Bader on 2026-10-10: room-local uniqueness ignoring case/extra spaces, explicit conflict feedback without rerouting, membership-bound name claims, and protected returnee names during approved rematch reservations; see [approved policy](../product/GAME_RULES.md#approved-nickname-uniqueness); implementation/checks pending | Hussain + Bader; Qasim reviews rematches |
| ✅ | Nickname format and editing | Approved by Bader on 2026-10-10: 1–16 visible characters/96 UTF-8 bytes, Unicode letters/numbers plus spaces/underscore/hyphen/period, rejection of invalid characters, and fixed names until Leave/new entry; see [section 8](../product/GAME_RULES.md#approved-nickname-format-and-editing); implementation/checks pending | Hussain + Bader |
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
| ✅ | Internal player identity lifecycle | Approved by Bader on 2026-10-10: connection-derived server UUID, retained across healthy-connection rematches, fresh gameplay and separate room/match identities, new UUID for fresh manual joins, and IDs distinct from names/artwork or credentials; see [CONVENTIONS.md](../technical/CONVENTIONS.md#approved-internal-player-identity-lifecycle); implementation/checks pending | All three |
| ✅ | Gameplay processing order | Approved whole-step damage, chains, pickup, and final-outcome order; server interval/catch-up are separately Approved and network publication is Approved below | All three |
| ✅ | Basic replay scope | Latest completed match in the browser session; Watch, Play/Pause, Restart, and Back to results; see [PROJECT_PLAN.md section 8](PROJECT_PLAN.md#8-replay-scope-and-checks) | Bader |
| ✅ | Coordinate units and anchors | Approved by Bader on 2026-10-10 in [CONVENTIONS.md](../technical/CONVENTIONS.md#approved-coordinate-units-and-anchors): tile units, fractional collision-body center coordinates, integer cell indices, server center-to-cell bomb placement, and browser-only isometric projection/scaling using approved artwork anchors; schemas, implementation, and checks pending | Bader + Qasim; Hussain reviews delivery |
| ✅ | Message encoding and protocol version | Approved by Bader on 2026-10-10: [JSON text messages with version 1/type/object payload](../technical/CONVENTIONS.md#approved-message-encoding-and-protocol-version), validation before dispatch, refresh notice for unsupported versions, and invalid-message errors for malformed versions; schemas/implementation/checks pending | All three |
| ⬜ | Message and entity data | Per-event payload fields/directions; map/player/bomb/flame/pickup/outcome schemas; character/map appearance IDs; extra acknowledgement/error events | All three |
| ✅ | Player, room, match, and entity ID formats | Approved by Bader on 2026-10-10: [UUID v4 players/rooms/matches](../technical/CONVENTIONS.md#approved-player-room-match-and-entity-id-formats), room_/match_ prefixes, per-match numbered bomb/flame/pickup IDs, stable lifetime/no reuse within a match, and replay capture; implementation/checks pending | All three |
| ✅ | Request and chat message identifiers | Approved by Bader on 2026-10-10 in [CONVENTIONS.md](../technical/CONVENTIONS.md#approved-request-and-chat-identifiers): connection-scoped req_N, room-scoped chat_N, one execution for duplicate requests, stale-request rejection after result eviction, and bounded history/live deduplication; schemas, numeric cache budgets, implementation, and checks pending | All three |
| ✅ | Timer clock origins | Approved by Bader on 2026-10-10 in [TIMING.md](../technical/TIMING.md#approved-timer-clock-origins): server-process monotonic time for session deadlines, elapsed logical match time starting at 0 for gameplay/replay, separate playback clock, fractional-ms support; synchronization/rates/implementation/checks pending | All three |
| ✅ | Match update ordering and snapshot recovery | Approved by Bader on 2026-10-10 in [MATCH_SYNC.md](../technical/MATCH_SYNC.md#approved-match-update-ordering-and-snapshot-recovery): numbered full snapshots, apply once, ignore stale context, recover live state on the same healthy connection, and mark missed replay history incomplete; bounded recovery failure/actual loss uses existing manual policy. Schemas, extra events, exact recovery budgets, implementation, and checks remain pending | All three |
| ⬜ | Remaining ordering and clock synchronization | Input/request sequences, room revisions, and local-to-server clock estimation/messages/tolerances | All three |
| ✅ | Movement delivery | Approved by Bader on 2026-10-10: [TIMING.md policy](../technical/TIMING.md#approved-movement-delivery), immediate direction changes, 100 ms held-direction refresh, 500 ms stale-input stop without departure, validated fresh input, lifecycle cleanup, and key fallback. Implementation/timing checks pending; sequence fields and congestion budgets remain Open | Hussain + Qasim + Bader |
| ✅ | Server simulation interval | Approved by Bader on 2026-10-10: [TIMING.md policy](../technical/TIMING.md#approved-server-simulation-interval), 60 fixed steps per second (1,000/60 ms), tick-derived match time, due deadlines at the first eligible step, and separate rendering/network rates; implementation and profiling pending | All three |
| ✅ | Server catch-up and overload | Approved by Bader on 2026-10-10: [TIMING.md policy](../technical/TIMING.md#approved-server-catch-up-and-overload), five-step batches/5 ms shared work budget with fair rotation, retained pending work across passes, separate 1,000 ms emergency backlog cap, receipt-time input handling, independent session deadlines, and complete replay transitions. Implementation/profiling pending; capacity limits/feedback remain Open | All three |
| 📝 | Display smoothing and prediction | Review [MATCH_SYNC.md recommendation](../technical/MATCH_SYNC.md#movement-display-recommendation): immediate local movement prediction with server correction, buffered confirmed movement for others, authoritative hazards, bounded display work separate from replay, and lifecycle cleanup. Approval/browser/latency checks pending; schemas/helper signatures and budgets Open | All three |
| ✅ | Network publication and transition preservation | Approved by Bader on 2026-10-10: [MATCH_SYNC.md policy](../technical/MATCH_SYNC.md#network-publication-recommendation), routine complete snapshots every three steps (20/s), extra publications after important changes, one message per completed step at most, and ordered effect data for changes a final snapshot cannot represent; preserve catch-up history. Implementation/checks pending; exact schemas, backpressure, and resource budgets remain Open | All three |
| ⬜ | Module boundaries and signatures | Exact game-rule functions, their inputs/results, and browser network/screen interfaces using the coordinated application state | All three |
| ⬜ | Validation and resource limits | Maximum message size, request/input rate limits, and disconnection thresholds for invalid/abusive requests; lost-connection detection is separately Approved | Hussain + Qasim + Bader |
| ⬜ | Replay capture budget | Recording limits and expected supported match duration; behavior/message when a complete recording cannot be retained | Bader + Qasim + Hussain |

## 5. Shared artwork and screen presentation

Agree the brief/export settings before full asset production. Record answers in
[ASSETS.md](../art/ASSETS.md); map collision/layout decisions also belong in GAME_RULES.md.

| Status | Decision | Agreement or next decision | Discuss with |
| --- | --- | --- | --- |
| ✅ | Theme and asset scope/owners | Breaking Bad; five confirmed characters, two map settings, three themed pickups, and the three-person sprite split; see [ASSETS.md](../art/ASSETS.md). Detailed art/assignment/layout choices remain open below | All three; Bader coordinates |
| ✅ | Visual style, palette, and UI direction | Bader supplied Bombing Bad industrial neo-pixel art, exact base tokens, isometric DOM presentation, 16:9 composition, and top HUD on 2026-10-10; aligned with three lives, three confirmed pickups, both maps, and existing rules in [STYLE_GUIDE.md](../art/STYLE_GUIDE.md); implementation/visual checks pending | All three; Bader coordinates |
| ⬜ | Shared source reference and remaining character details | Choose a matching asset pack or AI sample reference, actual fonts, and remaining approved-roster outfit details before full production | All three; Bader coordinates |
| ✅ | Character assignment | Approved by Bader on 2026-10-10 in [ASSETS.md section 8](../art/ASSETS.md#8-approved-character-selection): automatic free-character assignment, optional lobby/countdown selection, no room duplicates, server-owned conflicts, match-start lock, and next-room preference fallback; implementation/checks pending. Visible identity uses nicknames/distinct characters with a separate Host label; P1–P4 badges are removed | Bader + Hussain |
| ⬜ | Viewport, scaling, and remaining display sizes | Section 7's frame sizes/anchors are approved; decide minimum viewport, uniform scaling/fallback, other HUD icon sizes, and exact RV display placement/export dimensions while the whole map remains visible; validate browser/device-pixel-ratio conditions | Bader + Qasim + Hussain |
| ✅ | Export and animation contract | Approved by Bader on 2026-10-10 in [ASSETS.md section 7](../art/ASSETS.md#7-approved-export-and-animation-contract): alpha PNGs, fixed frame boxes/ground anchors, four-direction static idle and two-frame walk, static bombs/pickups, two-frame flames, naming/metadata, and sample checks; files/integration/checks pending | All three |

## 6. Setup details, ownership, and delivery

Settle initial setup details when work starts; choose hosting before deployment.
Record setup choices in [ARCHITECTURE.md](../technical/ARCHITECTURE.md), real commands in
[README.md](../../README.md), and assignments/dates in
[PROJECT_PLAN.md](PROJECT_PLAN.md).

| Status | Decision | Agreement or next decision | Discuss with |
| --- | --- | --- | --- |
| ✅ | Technology and setup approach | JavaScript ES modules, Node.js 24 LTS, server ws/native browser WebSocket, Vite/npm, Git-pinned Rel3c, Node tests, and one in-memory server with the agreed development/deployment shape; see [ARCHITECTURE.md](../technical/ARCHITECTURE.md#confirmed-technology-and-setup). Exact pins/configuration/hosting remain open below | Bader + team |
| ⬜ | Exact version pins | Runtime patch, package-manager/tool versions, and framework commit to use | Bader + team |
| ⬜ | Runtime configuration and hosting | Development/server ports, necessary environment settings, and hosting provider | Bader + Hussain |
| ⬜ | Coding and shared-file ownership | Confirm proposed coding assignments and folder/module ownership, including who coordinates setup/shared interfaces and who reviews each task | All three |
| ⬜ | Calendar and capacity | Actual kickoff/deadline dates, available hours, milestone demonstration dates, and whether estimates fit available time including assets/replay | Bader + team |
| ⬜ | Review and daily coordination | Task board location, daily check-in time, and review/integration process | All three |
| ⬜ | Verification environments | Exact Chrome/Firefox versions and machines, minimum supported viewport, and representative four-player/live-replay profiling workload | All three; Bader coordinates |

Testing and asset preparation remain implementation tasks. Deferred bonus ideas
do not need decisions before the initial release and are kept in PRD/ASSETS.
