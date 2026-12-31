# Development decision checklist

**2026-10-27 implementation note:** See [Hussain's handoff](../technical/HUSSAIN_NETWORKING.md)
for heartbeat, deadline/order,
rematch/expiry and provisional lobby work. The user's provisional geometry/layout
authorization is not Bader approval. Schema/resource tuning, shared art review,
evaluator clarification and integrated browser/gameplay gates remain Open.

<a id="one-owner--2026-12-31"></a>

**One owner since 2026-12-31:** One person now continues this project alone and
makes every decision. Nothing waits for Bader's approval or a teammate's review
any more, even where an older passage or an owner and reviewer column still says
so. Past approvals, names and dates stay as the record of who decided what.
Rows marked 📝 that say "Implemented" are in the game and stay there; the mark
only means that no final choice was written down. The assignment's own
requirements still apply, such as the 20 s wait in R04.

**Updated:** 2026-12-31. Keep approved and unresolved initial-release decisions
visible here. Existing proposals are starting points, not approvals.

**Decision status:** Mixed — 83 Approved, 1 Provisional, 9 Proposed, and 8 Open decisions (83/101 approved).
**Implementation status:** The Classic Client uses one live session for entry,
lobby, combat and results, and plays completed recordings locally. Full
protocol, gameplay and integration qualification remains pending.

## Decision status guide

Use the same labels in every planning document. Filenames and document titles
describe the subject, not whether every choice inside is approved.

| Mark | Decision status | Count | Meaning |
| --- | --- | --- | --- |
| ✅ | Approved | 83 | Bader/team chose this behavior; record approver and date where known |
| 🟨 | Provisional | 1 | Selected for development with an explicit condition still to resolve |
| 📝 | Proposed | 9 | A concrete recommendation exists but has not been approved |
| ⬜ | Open | 8 | A choice still needs to be made; options or partial recommendations may exist |
| **Total** | | **101** | **83 Approved** across sections 1–6 (18 pending resolution) |

### Approved decision count by section

- **Section 1 (Movement and playable maps):** 6 approved / 7 tracked (1 proposed)
- **Section 2 (Bombs, lives, upgrades, and outcomes):** 9 approved / 9 tracked (100% approved)
- **Section 3 (Rooms, player names, chat, and results):** 21 approved / 25 tracked (1 provisional, 2 proposed, 1 open)
- **Section 4 (Shared data and update timing):** 34 approved / 41 tracked (5 proposed, 2 open)
- **Section 5 (Shared artwork and screen presentation):** 7 approved / 10 tracked (1 proposed, 2 open)
- **Section 6 (Setup details, ownership, and delivery):** 6 approved / 10 tracked (1 proposed, 3 open)

**Mixed** in a document header means it contains decisions with different statuses;
each section/table identifies which choices are Approved, Provisional, Proposed,
or Open. “Confirmed” and “agreed” mean Approved, not implemented. Assignment
requirements are requirements, rather than team proposals awaiting approval.

Keep **Implementation status** separate: Not started, In progress, or Implemented.
Record verification separately as Pending or Verified with evidence. A check mark
approves a choice; it never marks implementation or testing complete. In this
repository, the startup, lobby, and game suites cover their recorded scenarios.
Full protocol and integration verification remains pending. Historical
connection-only transport checks are recorded in
[ARCHITECTURE.md](../technical/ARCHITECTURE.md#player-connection-check).
Standalone common-contract helpers have separate implementation/check evidence in
[CONTRACT_CHECKS.md](../technical/CONTRACT_CHECKS.md); they do not complete a gameplay
or integrated-protocol decision.

**Maintainer:** the project owner.
Discussion coordinators below follow the former coding split; individual
behavior/schema choices retain their separate statuses. Record each approved choice, date, reason, and impact
in its source document, then mark its row ✅ here. Keep remaining details in
separate 📝 or ⬜ rows instead of checking a partly resolved decision. This checklist
is current when its marks match the decisions in the linked source documents.

## 1. Movement and playable maps

Agree these before map implementation. Record answers in
[GAME_RULES.md](../product/GAME_RULES.md); coordinate position data with
[INTERFACES.md](../technical/INTERFACES.md).

| Status | Decision | Agreement or next decision | Discuss with |
| --- | --- | --- | --- |
| ✅ | Movement and controls | Bader approved cardinal movement, key priority and base speed on 2026-10-10. The user directed solid 0.7-tile player contact on 2026-11-30 to prevent combat players passing through one another. The 2026-11-07 terrain tuning keeps its 0.5-tile footprint, 0.7-tile damage hurtbox and bounded assistance. The contact rule affects authoritative movement, prediction and debugging. Bader's terrain tuning review, native play feel and cross-machine checks remain pending. See [movement rules](../product/GAME_RULES.md#4-approved-movement-and-controls) | Bader + Qasim |
| ✅ | Shared map rules and distinct layout direction | Approved on 2026-10-10: about 70% blocks in eligible cells, four reserved corner starts with two-cell inward clear lanes, and different fixed wall patterns per map. Bader retained the pre-match host choice of 15×15, 13×13, or 11×11 (default 15×15) on 2026-11-07, superseding the 2026-11-02 fixed 15×13 decision; see [GAME_RULES.md section 7](../product/GAME_RULES.md#7-approved-map-rules-and-layout-direction). The selected size now reaches live combat; exact per-map walls and browser/performance checks remain pending | Qasim + Bader + Hussain |
| 📝 | Exact per-map wall layouts | Review [GAME_RULES.md section 11](../product/GAME_RULES.md#11-exact-wall-layout-recommendation): regular lab pillars and staggered desert groups; historical 13×11 grids need revision for each selected size, with clear corner reservations and connected fixed geometry. Bader postponed review on 2026-10-10; approval/playtesting pending | Qasim + Bader + Hussain |
| ✅ | Starting-corner assignment | Approved by Bader on 2026-10-10: server-seeded assignment independent of host/character/lobby position; opposite corners for two players, shuffled distinct corners for three/four; fresh rematch assignment, stable initial mapping, and replay capture; see [GAME_RULES.md section 10](../product/GAME_RULES.md#10-approved-starting-corner-assignment); implementation/checks pending | Qasim + Hussain + Bader |
| ✅ | Host map choice | Approved by Bader on 2026-10-10: current host chooses super meth lab or desert; server validates/publishes the setting; replaces random-only selection/forced rematch alternation in [GAME_RULES.md section 9](../product/GAME_RULES.md#9-map-selection-and-rv-decisions); lobby controls implemented/checked in [control evidence](../technical/LOBBY_ADMISSION_CHECKS.md#host-label-and-host-only-lobby-controls); gameplay/replay pending | All three |
| ✅ | Map defaults and lock timing | Approved by Bader on 2026-10-10: lab default for new rooms, previous setting as rematch default, and lock when ten-second countdown starts; see [section 9](../product/GAME_RULES.md#host-map-choice-and-defaults); lobby/default/lock and rematch-API checks passed in [control evidence](../technical/LOBBY_ADMISSION_CHECKS.md#host-label-and-host-only-lobby-controls); gameplay integration pending | All three |
| ✅ | RV gameplay role | Approved by Bader on 2026-10-10: [section 9's scenery policy](../product/GAME_RULES.md#cooking-rv-as-scenery), non-interactive outside-grid RV with no movement/blast blocking or hazard/HUD occlusion. Artwork/implementation/checks pending; exact RV display placement/export remain Open | All three |

## 2. Bombs, lives, upgrades, and outcomes

Approved by Bader on 2026-10-10. Full rules, reasons, initial settings, and planned
checks are in [GAME_RULES.md section 5](../product/GAME_RULES.md#5-approved-bombs-lives-upgrades-and-outcomes).

| Status | Decision | Agreement or next decision | Discuss with |
| --- | --- | --- | --- |
| ✅ | Bomb starting values | Approved fuse/flame duration, initial capacity, and initial range | Qasim + team |
| ✅ | Bomb collision | Overlapping players can leave a new bomb; once clear, they cannot re-enter | Qasim + Bader |
| ✅ | Blast blocking and chain reactions | Approved wall/block/bomb blocking, immediate chains, and one pre-explosion layout per step | Qasim + team |
| ✅ | Damage and recovery | One qualifying hit removes one life; recover in place with timed protection; third life loss eliminates. Bader clarified on 2026-10-17 that blasts also damage their dropper; see [damage rules and focused coverage](../product/GAME_RULES.md#damage-recovery-and-elimination). Full integration qualification remains pending | Qasim + team |
| ✅ | Upgrade balance | Initial Approved balance is superseded by the user's finalized 2026-11-08 powerup request: 20/25/30% player-count drops, 30/30/20/20 weighted four-type pool, caps 4/5/2, and 4-second −20% poison. Reason: finalized balance and theme; impact: rules, client pickup appearance, docs, and tests. Pending: cross-machine/browser qualification. See [GAME_RULES.md](../product/GAME_RULES.md#upgrade-spawning-and-effects). | Qasim + team |
| ✅ | Simultaneous final deaths | Decide the result after all same-step damage/departures: one survivor wins, zero survivors means a draw | Qasim + team |
| ✅ | Match time limit | Approved by Bader on 2026-10-10: five minutes of logical arena time, server-owned HUD timing, early survivor outcomes, final-step precedence, time-expired draw with multiple survivors, frozen final state, fresh rematch clock, and replay capture; display round-up Approved on 2026-10-16; see [GAME_RULES.md](../product/GAME_RULES.md#approved-five-minute-match-limit). Pure display helpers Node-checked; rule/server/HUD/replay integration and browser checks pending | Qasim + Hussain + Bader |
| ✅ | Consensual multiplayer pause | Authorized in the 2026-12-03 in-game menu request so all eligible players can agree to a temporary break. Freezes logical combat and preserves the five-minute limit, chat, departures and other rooms. See the [rule](../product/GAME_RULES.md#consensual-multiplayer-pause) and [verification record](../technical/IN_GAME_MENU.md#verification) for initial tuning and qualification. Exact wire fields are scoped to this implementation | Bader + Hussain + Qasim |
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
| ✅ | Host controls and transfer | Approved by Bader on 2026-10-10: first member hosts, host-only Public/Private switch and map choice, transfer to earliest remaining admission, unchanged timers/codes, and first rematch arrival hosts; see [LOBBIES.md](../product/LOBBIES.md#approved-host-controls); map defaults/lock are separately Approved in GAME_RULES.md section 9; initial/transfer Host and visibility/map controls implemented/checked in [control evidence](../technical/LOBBY_ADMISSION_CHECKS.md#host-label-and-host-only-lobby-controls); full lobby/gameplay integration pending | Hussain + Bader + Qasim |
| ✅ | Code allocation tuning | Approved by Bader on 2026-10-10: [bounded allocation policy](../product/LOBBIES.md#approved-code-allocation-tuning), at most 16 candidates total, atomic unique code/room creation, clean failure with explicit retry, preserved old membership/results on rematch failure, and request deduplication. Implemented/checked for admission and server rematch API; [evidence](../technical/LOBBY_ADMISSION_CHECKS.md); full rematch UI/protocol pending; other numeric budgets and protocol fields remain Open | Hussain + Bader + Qasim |
| ✅ | Public lobby-list scope | Approved by Bader on 2026-10-10: defer a searchable/browsable list; keep Quick play/Create lobby/Join by code/Copy code for the initial release; see [LOBBIES.md](../product/LOBBIES.md#approved-public-lobby-list-scope); implementation/checks pending | Hussain + Bader + Qasim |
| ✅ | Rejoining and connection failure | Approved by Bader on 2026-10-10: explicit manual rejoining with preserved nickname/code drafts, new UUIDs, normal code admission, and deferred automatic reconnection/session restoration; see [LOBBIES.md](../product/LOBBIES.md#approved-connection-recovery). Active-match forfeiture/no reconnect and manual results fallback remain Approved; schemas/implementation/checks pending | Hussain + Bader + Qasim |
| ✅ | Heartbeat and disconnect detection | Approved by Bader on 2026-10-10; [TIMING.md](../technical/TIMING.md#approved-heartbeat-and-disconnect-detection). Connected to the live `/ws` orchestrator 2026-12-23. Implemented 2026-10-27 with supplied-time and real-loopback ping/pong/timeout checks; [handoff](../technical/HUSSAIN_NETWORKING.md). Cross-machine/load timing and full-rule forfeiture integration remain pending; congestion budgets remain Open | Hussain + Qasim + Bader |
| ✅ | Unique nickname requirement | Bader requires no duplicate nicknames on 2026-10-10; see [section 8](../product/GAME_RULES.md#8-nickname-and-chat-decisions). Scope/comparison are separately Approved below | Hussain + Bader |
| ✅ | Visible player identification | Approved by Bader on 2026-10-10: remove P1–P4 badges; use unique nicknames/distinct characters plus a separate Host label and keep internal UUIDs. Supersedes the previous badge display decision; see [GAME_RULES.md](../product/GAME_RULES.md#approved-visible-player-identification); implementation/checks pending | All three |
| ✅ | Nickname uniqueness scope and comparison | Approved by Bader on 2026-10-10 under [the policy](../product/GAME_RULES.md#approved-nickname-uniqueness). Room-local normalized conflicts, membership-owned names, protected eligible rematch names, atomic transfer, and departure/expiry/deletion release implemented/checked at the server/API boundary by the user-authorized 2026-10-12 task; [evidence](../technical/ARCHITECTURE.md#membership-and-rematch-nickname-claims-check). C2/C7 protocol/UI integration remains pending | Hussain + Bader; Qasim reviews rematches |
| ✅ | Nickname format and editing | Approved by Bader on 2026-10-10; [section 8](../product/GAME_RULES.md#8-nickname-and-chat-decisions) governs the rules. Server normalization/format/limits and feedback with retained drafts implemented/checked by the user-authorized 2026-10-12 slice; [evidence](../technical/ARCHITECTURE.md#server-join-and-room-updates-check). Rematch integration remains pending | Hussain + Bader |
| ✅ | Chat rules | Approved by Bader on 2026-10-10 under the [room chat rules](../product/GAME_RULES.md#approved-room-chat-rules). Bader selected the Los Pollos panel and closed-chat previews for all connected gameplay screens on 2026-11-30. The [shared UI record](../technical/ROOM_CHAT_UI.md) covers the common panel, lobby-to-arena history, and fresh history per rematch. C3 schemas retain their [existing review status](../technical/CHAT_CHECKS.md). Cross-machine performance qualification remains open | Hussain + Bader, with Qasim reviewing isolation |
| ✅ | Post-match group direction | Bader established on 2026-10-10 that Play again keeps returning players in the same lobby; see [POST_MATCH.md](../product/POST_MATCH.md#approved-direction). Basic replay is also approved separately below | Hussain + Bader + Qasim |
| ✅ | Post-match Leave | Approved by Bader on 2026-10-10: release membership, close the session connection, return to nickname entry with the previous name prefilled, and preserve local replay; see [POST_MATCH.md](../product/POST_MATCH.md#approved-direction); implementation/checks pending | Hussain + Bader |
| ✅ | Shared rematch lobby policy | Approved by Bader on 2026-10-10: create one shared new lobby; reserve eligible returning players' seats until decisions/60 seconds; inherit visibility; keep provisional lobby timing; explicitly offer Find a new game when unavailable; see [POST_MATCH.md](../product/POST_MATCH.md#approved-shared-rematch-lobby-policy); implementation/checks pending | Hussain + Bader + Qasim |
| ✅ | Room transition and reset | Approved by Bader on 2026-10-10: transfer one membership after validation, confirm before switching screens, handle duplicate/pending/failed admissions, retain nickname/connection/player UUID, reset live state and new-match settings, preserve completed results/replay; see [POST_MATCH.md](../product/POST_MATCH.md#approved-room-transition-and-reset); implementation/checks pending | Hussain + Bader + Qasim |
| ✅ | Finished-room lifetime and replay integration | Approved by Bader on 2026-10-10; [POST_MATCH.md](../product/POST_MATCH.md#approved-finished-room-lifetime-and-replay-integration). Wire transfer/expiry/healthy late-return cleanup implemented and checked 2026-10-27 using authoritative fixtures; full rule outcomes, results/replay UI and browser integration remain pending; [handoff](../technical/HUSSAIN_NETWORKING.md) | Hussain + Bader + Qasim |
| 📝 | Game modes, abilities, victory scene and ranking | Implemented 2026-12-24 on request: Classic stays unchanged; the host can pick Bad Blood with one ability per character; a local victory scene and a server-computed ranking replace the results card; see [GAME_MODES.md](../product/GAME_MODES.md). Pending: approval of rules, names and tuning, a balance playtest, and cross-machine checks | Bader + Qasim + Hussain |
| 📝 | Playing with bots | Implemented 2026-12-24 on request: **Play vs Bots** starts a solo game in the browser; a host can add up to three server-run bots to a room with two or more people; a match ends when only bots are left. The PRD had deferred AI and solo play. See [GAME_MODES.md](../product/GAME_MODES.md#playing-with-bots). Pending: approval and a playtest of bot difficulty | Bader + Qasim + Hussain |
| 📝 | Arena chosen by vote only | Implemented 2026-12-24 on request: the lobby's arena list was removed because the [map vote](../product/GAME_MODES.md#map-vote) already decides. Would replace the Approved host map choice of 2026-10-10. The host keeps the map size | Bader + Hussain |
| 📝 | Three original maps | Implemented 2026-12-24 on request: *Midnight Freight*, *The Money Stash* and *The Laundry* join the random map vote; see [MAP_PIECES.md](../art/MAP_PIECES.md#maps-drawn-in-code). Pending: approval of the look. Their wall layout is the shared one, since exact layouts stay postponed | Bader + Hussain |
| 📝 | One minute wait and Ready | Implemented 2026-12-24 on Hussain's request: the wait is 60 s, and the countdown starts sooner when everyone presses Ready. **The assignment says 20 s**, so R04 needs an answer; the value is one server option. See [LOBBIES.md](../product/LOBBIES.md#ready-and-the-wait) | Bader + Hussain |
| 📝 | Room list and join requests | Implemented 2026-12-24 on Hussain's request: the start screen lists and searches open rooms; a private room's host answers requests. Would replace the Approved deferral of a public list. See [LOBBIES.md](../product/LOBBIES.md#room-list-and-join-requests) | Bader + Hussain |
| 📝 | Returning after a refresh or lost connection | Implemented 2026-12-24 on Hussain's request: a seat is held, the page reconnects by itself, and the address names the lobby, match or results. Would replace the Approved manual rejoining and no active-match reconnect. See [LOBBIES.md](../product/LOBBIES.md#returning-to-a-seat) | Bader + Hussain + Qasim |
| 📝 | Leaving never ends the game for others | Implemented 2026-12-24 on Hussain's request: a bot takes over the character, and finished rooms stay open until the last person leaves. Would replace the Approved forfeit and the 60 s room expiry. See [GAME_RULES.md](../product/GAME_RULES.md#13-proposed-update-2026-12-24) and [POST_MATCH.md](../product/POST_MATCH.md) | Bader + Hussain + Qasim |
| 📝 | Diagonal movement and damage by tile | Implemented 2026-12-24 on Hussain's request: two keys move diagonally; one 0.7-tile body; a flame hurts only in the tile a player stands in. Would replace parts of the Approved movement and damage rules. See [GAME_RULES.md](../product/GAME_RULES.md#13-proposed-update-2026-12-24) | Bader + Qasim + Hussain |
| 📝 | One winner per match | Implemented 2026-12-24 on Hussain's request: places are never shared, so there are no draws. Would replace the Approved draw outcomes. See [GAME_RULES.md](../product/GAME_RULES.md#13-proposed-update-2026-12-24) | Bader + Qasim |
| 📝 | Bot difficulty and random match events | Implemented 2026-12-24 on Hussain's request: easy and hard bots; weather in 70% of matches at random times. See [GAME_MODES.md](../product/GAME_MODES.md#difficulty) | Bader + Qasim + Hussain |
| 📝 | Invite links and remembered nickname | Implemented 2026-12-23: the lobby **Invite link** button copies `<address>/?room=CODE`, opening it prefills the room code (Join stays explicit), and the nickname is remembered on the device. Would replace the invite-link deferral in [LOBBIES.md](../product/LOBBIES.md#approved-code-policy) | Bader + Hussain |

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
| ✅ | Coordinate units and anchors | Approved by Bader on 2026-10-10 in [CONVENTIONS.md](../technical/CONVENTIONS.md#approved-coordinate-units-and-anchors): tile units, fractional collision-body center coordinates, integer cell indices, server center-to-cell bomb placement, and browser-only top-down conversion/scaling per Bader’s 2026-10-29 view revision; authoritative tile units/centers retained, revised footprint anchors and renderer checks pending | Bader + Qasim; Hussain reviews delivery |
| ✅ | Message encoding and protocol version | Approved by Bader on 2026-10-10: [JSON text messages with version 1/type/object payload](../technical/CONVENTIONS.md#approved-message-encoding-and-protocol-version), validation before dispatch, refresh notice for unsupported versions, and invalid-message errors for malformed versions; schemas/implementation/checks pending | All three |
| ⬜ | Message and entity data | Remaining per-event payload fields/directions; map/player/bomb/flame/pickup/outcome schemas and success data/codes. Common request outcomes, lobby admission, movement/bomb, chat, and host-setting contracts are Approved. Review the [Leave request recommendation](../technical/MESSAGES.md#leave-request-recommendation) within this existing decision: room-scoped request, unchanged already-released departure, private final feedback, and normal session closure; approval/implementation/checks pending. Shared catalog IDs are Approved | All three |
| ✅ | Movement and bomb request contracts | Approved by Bader on 2026-10-12: [MESSAGES.md contract](../technical/MESSAGES.md#movement-and-bomb-request-recommendation), room/match-scoped held direction plus inputSeq, empty supported bomb payload, snapshot movement success confirmation, correlated rejection feedback, bomb placement results, and per-event rejection codes. Remaining snapshots/lobby geometry/resource budgets/implementation/checks pending | Hussain + Qasim + Bader |
| ✅ | Chat delivery and joining history | Approved by Bader on 2026-10-12: [MESSAGES.md contract](../technical/MESSAGES.md#chat-delivery-and-history-recommendation), current-room text requests, canonical sender/text/time records, correlated accepted/rejected outcomes, one private initial history batch before live delivery, and bounded duplicate-free display. The separate C3 preview implements a different history/admission shape; Approved-contract alignment and integrated checks remain pending | Hussain + Bader + Qasim |
| 📝 | Character selection request contract | Review [MESSAGES.md recommendation](../technical/MESSAGES.md#character-selection-request-recommendation): room-scoped player:select-character with one catalog ID, deadline/availability checks, atomic switch, private outcomes/domain codes, authoritative roster, and pending feedback. Existing selection rules are Approved; wire approval/room snapshot/implementation/browser checks pending | Hussain + Bader + Qasim |
| ✅ | Host setting request contracts | Approved by Bader on 2026-10-12. Separate room-scoped map/visibility intentions, required setting fields, current-host/deadline checks, correlated outcomes/domain codes, revised shared settings, and pending UI without optimistic state changes. Classic Lobby uses the live controls. Full contract alignment remains pending. [Message contract](../technical/MESSAGES.md#host-setting-request-recommendation) | Hussain + Bader + Qasim |
| 📝 | Final match outcome record | Review [MESSAGES.md recommendation](../technical/MESSAGES.md#final-match-outcome-recommendation): one final-state record with winner/draw kind, UUID/null winner, fixed reason codes, actual frozen logical end time, valid branch/state combinations, and shared results/replay use. Outcome/timeout rules remain Approved; record fields/approval/implementation/integration checks pending | Qasim + Hussain + Bader |
| ✅ | Request outcome responses | Approved by Bader on 2026-10-11: [MESSAGES.md contract](../technical/MESSAGES.md#request-outcome-response-recommendation), private request:result with req_N correlation/final accepted or rejected branches, separate system:error protocol failures, stable duplicate outcomes, and no automatic resend. Per-event data/codes/implementation/checks remain pending | Hussain + Bader + Qasim |
| ✅ | Lobby admission request and response data | Approved by Bader on 2026-10-12: [MESSAGES.md contract](../technical/MESSAGES.md#lobby-admission-request-recommendation), explicit Quick play/private creation/code modes, validated nickname/code, server-owned identity and five success metadata fields through request:result, fixed-name/repeated-membership handling, and join-specific rejection codes. Room snapshot/resource-policy/validators/dispatch/browser checks pending | Hussain + Bader + Qasim |
| ✅ | Shared character, map, and power-up IDs | Approved by Bader on 2026-10-10: [CONVENTIONS.md catalog](../technical/CONVENTIONS.md#approved-shared-character-map-and-power-up-ids), fixed lowercase IDs, one shared catalog, unknown-value rejection, stable IDs across artwork/label changes, and replay preservation. Catalog/validators/integration/checks pending; payload fields remain Open/Proposed | All three |
| ✅ | Player, room, match, and entity ID formats | Approved by Bader on 2026-10-10: [UUID v4 players/rooms/matches](../technical/CONVENTIONS.md#approved-player-room-match-and-entity-id-formats), room_/match_ prefixes, per-match numbered bomb/flame/pickup IDs, stable lifetime/no reuse within a match, and replay capture; implementation/checks pending | All three |
| ✅ | Request and chat message identifiers | Approved by Bader on 2026-10-10 in [CONVENTIONS.md](../technical/CONVENTIONS.md#approved-request-and-chat-identifiers): connection-scoped req_N, room-scoped chat_N, one execution for duplicate requests, stale-request rejection after result eviction, and bounded history/live deduplication; admission duplicate handling is implemented/checked with the [Approved result retention](../technical/CONVENTIONS.md#implemented-admission-result-retention); C3 chat now reuses that registry under its [scoped contract/checks](../technical/CHAT_CHECKS.md); gameplay schemas and other budgets remain pending | All three |
| ✅ | Timer clock origins | Approved by Bader on 2026-10-10 in [TIMING.md](../technical/TIMING.md#approved-timer-clock-origins): server-process monotonic time for session deadlines, elapsed logical match time starting at 0 for gameplay/replay, separate playback clock, fractional-ms support; synchronization/rates/implementation/checks pending | All three |
| ✅ | Match update ordering and snapshot recovery | Approved by Bader on 2026-10-10 in [MATCH_SYNC.md](../technical/MATCH_SYNC.md#approved-match-update-ordering-and-snapshot-recovery): numbered full snapshots, apply once, ignore stale context, recover live state on the same healthy connection, and mark missed replay history incomplete; bounded recovery failure/actual loss uses existing manual policy. Schemas, extra events, exact recovery budgets, implementation, and checks remain pending | All three |
| ✅ | Movement input ordering and confirmation | Approved by Bader on 2026-10-10: [TIMING.md policy](../technical/TIMING.md#input-ordering-and-confirmation-recommendation), movement-only counters per player/lobby-or-match context, stale rejection, server receipt/processing order, settled movement plus effective direction in shared snapshots, and separate request-ID handling for bombs. Implementation/checks pending; exact fields/queue budgets Open | All three |
| ✅ | Room-update revisions | Approved by Bader on 2026-10-10: [MATCH_SYNC.md policy](../technical/MATCH_SYNC.md#room-update-revision-recommendation), server-owned per-room revisions on changed full snapshots, stale/duplicate rejection, direct forward-gap application, private resend reuse, and reset for a new room. Implementation/checks pending; schemas/lobby publication rate/budgets Open | All three |
| ✅ | Clock synchronization | Approved by Bader on 2026-10-10: [TIMING.md policy](../technical/TIMING.md#browser-clock-alignment-recommendation), four-timestamp offset/delay estimates over the existing socket, bounded recent low-delay samples, calibration/refresh, server-owned countdown deadlines, and separate logical match time/replay. Waiting-page countdown display implemented and checked on 2026-10-14 ([record](../technical/LOBBY_ADMISSION_CHECKS.md#waiting-page-player-count-room-code-and-countdown)); arena snapshot anchors, input expiry, RV cue and measured accuracy under controlled latency remain pending. Room revisions are separately Approved | All three |
| ✅ | Movement delivery | Approved by Bader on 2026-10-10: [TIMING.md policy](../technical/TIMING.md#approved-movement-delivery), immediate direction changes, 100 ms held-direction refresh, 500 ms stale-input stop without departure, validated fresh input, lifecycle cleanup, and key fallback. Implementation/timing checks pending; sequence fields and congestion budgets remain Open | Hussain + Qasim + Bader |
| ✅ | Server simulation interval | Approved by Bader on 2026-10-10: [TIMING.md policy](../technical/TIMING.md#approved-server-simulation-interval), 60 fixed steps per second (1,000/60 ms), tick-derived match time, due deadlines at the first eligible step, and separate rendering/network rates; implementation and profiling pending | All three |
| ✅ | Server catch-up and overload | Approved by Bader on 2026-10-10: [TIMING.md policy](../technical/TIMING.md#approved-server-catch-up-and-overload), five-step batches/5 ms shared work budget with fair rotation, retained pending work across passes, separate 1,000 ms emergency backlog cap, receipt-time input handling, independent session deadlines, and complete replay transitions. Implementation/profiling pending; connection/room capacity is separately Approved, further overload feedback remains Open | All three |
| ✅ | Display smoothing and prediction | Approved by Bader on 2026-10-10: [MATCH_SYNC.md policy](../technical/MATCH_SYNC.md#movement-display-recommendation), movement-only local prediction with server correction, buffered confirmed movement for others, authoritative hazards, bounded display work separate from replay, and lifecycle cleanup. Implementation/browser/latency checks pending; numeric tuning is unverified, and schemas/helper signatures/budgets remain pending | All three |
| ✅ | Network publication and transition preservation | Approved by Bader on 2026-10-10: [MATCH_SYNC.md policy](../technical/MATCH_SYNC.md#network-publication-recommendation), routine complete snapshots every three steps (20/s), extra publications after important changes, one message per completed step at most, and ordered effect data for changes a final snapshot cannot represent; preserve catch-up history. Implementation/checks pending; exact schemas, backpressure, and resource budgets remain Open | All three |
| 📝 | Snapshot recovery timeout and retry budget | Review [MATCH_SYNC.md recommendation](../technical/MATCH_SYNC.md#snapshot-recovery-budget-recommendation): 2,000-ms wait, one fresh-correlated retry, 4,000-ms total episode, immediate definitive-failure handling, and Approved manual recovery on failure. Applies only when a usable match baseline must be requested; no automatic reconnect. Approval/schema/browser/transport checks pending | Hussain + Bader + Qasim |
| ✅ | Game-rule function contract | Approved by Bader on 2026-10-11: [INTERFACES.md contract](../technical/INTERFACES.md#game-rule-function-contract-recommendation), create/step/snapshot functions plus shared movement, supplied clocks/seeded state, immutable inputs, and rule/transport separation. Schemas/seed format/implementation/integration checks remain pending | Qasim + Hussain + Bader |
| ✅ | Browser network/screen interfaces | Approved by Bader on 2026-10-11: [INTERFACES.md contract](../technical/INTERFACES.md#browser-connection-and-screen-interfaces-recommendation), one session-owned connection with explicit connect/send/subscribe/getStatus/dispose, one application-owned subscriber, and Rel3c screen builders using command callbacks. Healthy screen changes retain sockets; manual rejoining creates a fresh session. Schemas/implementation/browser checks remain pending | All three |
| ✅ | Client request size | Approved by Bader on 2026-10-10: [INTERFACES.md policy](../technical/INTERFACES.md#client-request-size-recommendation), inclusive 8 KiB UTF-8 whole-message maximum (smaller valid requests allowed), before parsing/registration, fragment-aware receiver enforcement, browser send prevention, and oversize closure with existing departure rules. Implementation/transport checks pending; other resource budgets remain Open | Hussain + Qasim + Bader |
| ✅ | Shared message-validation strategy | Approved by Bader on 2026-10-11: [INTERFACES.md strategy](../technical/INTERFACES.md#message-validation-strategy-recommendation), one shared TypeScript event registry and pure runtime validators, strict supported-field checks, harmless-extra-field compatibility, forbidden authority checks, normalized data, and separate server authorization. Existing source is migrated; schemas/implementation/browser/integration checks remain pending | Hussain + Qasim + Bader |
| ✅ | Server connection and room capacity | Approved by Bader on 2026-10-12: [INTERFACES.md policy](../technical/INTERFACES.md#server-connection-and-room-capacity-recommendation), initial 32 WebSocket sessions, 8 active rooms, and 16 total retained rooms per Node process; bounded results/rematch headroom, atomic capacity checks, clean refusal without eviction, preserved rematch/results on creation failure, and explicit manual retries. Event codes/implementation/profile checks pending; other resource budgets retain their separate statuses | Hussain + Bader + Qasim |
| ✅ | Incoming application-message rate | Approved by Bader on 2026-10-11: [INTERFACES.md policy](../technical/INTERFACES.md#approved-incoming-message-rate), per-connection bucket refilling 60 messages per 1,000 ms, storing at most 120, checked before parsing/registration for all complete application messages including invalid/duplicate input; exhaustions close with 1008 through existing departure/manual recovery. Healthy rematches retain allowance; normal chat rejection remains separate. Implementation/legitimate-burst/browser/transport checks pending | Hussain + Bader + Qasim |
| ⬜ | Remaining resource limits | Review of the [32 WebSocket data frames per message proposal](../technical/INTERFACES.md#websocket-message-fragment-limit-recommendation) deferred by Bader on 2026-10-12; retain the pinned ws default for now and prioritize multiplayer contracts/gameplay. The custom setting remains unapproved; transport/browser checks pending. Approved by Bader on 2026-10-12: [slow-client outgoing buffer](../technical/INTERFACES.md#slow-client-outgoing-buffer-recommendation), initial configurable 256 KiB per connection, shared pre-send guard, isolated 1013 congestion closure, 1,000-ms deadline after the disconnect decision, and existing departure/manual recovery; send-path/transport/browser/traffic checks pending. Other server-message/per-event/aggregate-byte/connection-attempt/HTTP/receiver-buffer/pending-timeout limits remain Open. Completed-cache bytes are separately Proposed; incoming rate, client size, disconnect detection, completed-result count/lifetime, and pending-request count are separately Approved. Keep subdecisions under this row without increasing the tracked total | Hussain + Qasim + Bader |
| ✅ | WebSocket message compression | Approved by Bader on 2026-10-10: [ARCHITECTURE.md policy](../technical/ARCHITECTURE.md#approved-websocket-compression-policy). Configuration factory implemented with explicit permessage-deflate disablement; [Node 24/ws 8.22.0 and Chrome/Firefox handshake/text checks passed](../technical/ARCHITECTURE.md#compression-and-byte-limit-checks). Application startup/proxy are implemented in the [runtime setup](../technical/ARCHITECTURE.md#local-runtime-configuration); real protocol integration, bandwidth/performance profiling, and other budgets remain pending | Hussain + Bader + Qasim |
| ✅ | Completed request-result retention | Approved by Bader on 2026-10-11: [CONVENTIONS.md policy](../technical/CONVENTIONS.md#approved-completed-request-result-retention), retain at most 256 completed records per connection for less than 30,000 ms after completion, evict oldest completions first, and never repeat an expired operation. Keep pending records separate and retain the greatest-seen counter across healthy rematches. Scoped lobby dispatch implements count/lifetime retention; integrated checks pending; pending-request count and incoming rate are separately Approved, completed-cache byte ceiling separately Proposed, and other resource limits pending | Hussain + Bader + Qasim |
| 📝 | Completed request-cache byte budget | Review [CONVENTIONS.md recommendation](../technical/CONVENTIONS.md#completed-request-cache-byte-budget-recommendation): at most 2 MiB accounted completed-record data per connection alongside 256 records/30,000 ms, charge complete retained JSON UTF-8 bytes plus 128 per record, evict oldest completions, leave individually oversized outcomes uncached without changing gameplay, and retain greatest-seen IDs. Approval/accounting/availability/heap/integration checks pending; pending/outgoing work need separate bounds | Hussain + Bader + Qasim |
| ✅ | Pending request capacity | Approved by Bader on 2026-10-11: [CONVENTIONS.md policy](../technical/CONVENTIONS.md#approved-pending-request-capacity), at most 32 unfinished requests per connection, no extra slot for duplicates, immediate completed rejection at capacity without dispatch/automatic resend, release on settlement, and existing lifecycle cleanup. Implementation/checks pending; byte/rate/operation-timeout/queue limits remain Open | Hussain + Qasim + Bader |
| ✅ | Lossless local replay capture | Approved by Bader on 2026-11-27, conditional on state-equality and old-recording compatibility checks; [selected representation](../technical/REPLAY.md#approved-local-lossless-capture--2026-11-27). Reason: measured full-snapshot growth threatens five-minute capture at 64 MiB. Impact: local field patches retain every publication/time/transition; wire protocol and canonical framework format remain unchanged. Exact checkpoint comparisons implemented; full-length browser, compatibility and memory qualification are recorded in the performance report and remain pending until verified | Bader + Qasim + Hussain |
| 📝 | Replay resource budgets and partial access | Review [REPLAY.md recommendation](../technical/REPLAY.md#replay-capture-limits-recommendation): non-evicting session capture without a duration cutoff, initial 64 MiB/100,000-slot budgets, and labelled partial playback only for a valid resource-limited prefix. Preserve the previous complete replay and live play/results. Representation approval above does not approve every budget/access recommendation; profiling and those decisions remain pending | Bader + Qasim + Hussain |

## 5. Shared artwork and screen presentation

**2026-11-02 organic stone approval and full-set follow-up:** Bader approved
the [v4 organic exterior silhouette](../../assets/source/maps/desert-north-connections-v4/SOURCE.md#subsequent-approval-and-full-set-authorization--2026-11-02),
then authorized inner-border cleanup and direct production of the complete
47-state set. The [full-set subject record](../../assets/source/maps/desert-stone-47-v2/SOURCE.md)
owns the generation/export method and actual checks. This approval covers the
organic silhouette, not every new variant or runtime/performance sign-off.
Hussain owns artwork; Bader reviews the delivered set.

**Earlier 2026-11-02 North Edge connection proof:** Bader approved the new horizontal
North Edge strip as seamlessly tiling, and requested only the connecting NE
corner, center and east edge in a 2×2 test. The [source record](../../assets/source/maps/desert-north-edge-repeat-v1/SOURCE.md#subsequent-visual-approval--2026-11-02)
records this limited selection. Connecting-tile approval, full-set production
and runtime/browser qualification remain pending.

**2026-11-02 desert stone follow-up:** Bader clarified that each cell must select
its own PNG from the sixteen cardinal connection variants, like a RuleTile.
The [subject record](../art/ASSETS.md#desert-connected-stone-preview--2026-11-02)
links the independent generated images, fixture/live/replay selection and
all-state preview. Atlas cropping, replacement material and group stretching
were initially rejected and superseded. Bader subsequently accepted the
assembled 3×3 sample after in-game review and requested the remaining stone
artwork; the [subject record](../art/ASSETS.md#desert-connected-stone-preview--2026-11-02)
owns that visual approval and the 47-state artwork expansion. This updates
the selected art reference, not collision or map rules. Independent seam/browser acceptance remains pending;
map layouts and collisions are unchanged.

Agree the brief/export settings before full asset production. Record answers in
[ASSETS.md](../art/ASSETS.md); map collision/layout decisions also belong in GAME_RULES.md.

Bader requested Walter's smooth sprite height:width ratio of 2:1 on 2026-10-29;
the [proportion decision and v2 sample](../art/STYLE_GUIDE.md#smooth-2d-sprite-direction--2026-10-29)
are recorded in the style guide. The generated sample is approximately 2.01:1;
sample acceptance and runtime export remain pending.

Bader also requested a more cartoonish Walter on 2026-10-29. The
v3 sample and source record
follow that earlier direction; the newer chibi set below now supplies the style basis.

**2026-10-30 refinement:** Bader selected a chibi top-down Walter and reiterated
the 1:2 width:height target. See the [character direction](../art/STYLE_GUIDE.md#chibi-walter-direction--2026-10-30)
and new chibi idle set.
Bader then requested left/right/back views; those candidates are prepared from
the down-view reference. Bader subsequently requested the
[chibi idle export/integration](../art/WALTER_CHIBI_IDLE.md), now prepared from
v1 up/down and v2 profiles with common boxes/anchors, then recreated as a fresh
smooth v3 atlas at
Bader's request. The static idle contract remains unchanged. Cross-view proportions,
mixed-asset acceptance, walking and browser/performance checks remain pending.

**2026-10-30 all-asset confirmation:** Bader approved the generated smooth look
for every asset group. The [subject decision](../art/STYLE_GUIDE.md#approved-smooth-art-direction-for-every-asset--2026-10-30)
names the chibi v1 up/down and v2 profile source set, per-asset treatment and
export/display requirements. Reason: one coherent illustrated game. Impact:
matching smooth replacements for the remaining roster/portraits, maps, lobby/RV,
equipment/hazards, pickups/pedestals and UI; older pixel sources remain historical.
Owners/reviewers remain unchanged. Mixed-asset delivery, open dimensions and
Chrome/Firefox/performance checks remain pending in the
[migration tasks](PROJECT_PLAN.md#smooth-asset-migration--2026-10-30).

**2026-10-30 pixelation correction:** Bader reported that the recreated Walter
sprite was still pixelated. The [density correction](../art/ASSETS.md#smooth-raster-density-correction--2026-10-30)
retains the 48 × 64 CSS frame and 24/56 anchor, exports directly from the original
atlas at 4× raster density, and removes forced pixelated CSS sampling. Format 1
adds optional `sourcePixelRatio` (older assets default to 1). Owner: Bader;
reviewers: Qasim and Hussain. Export/type/build checks are recorded; rendered
Chrome/Firefox, DPR/zoom and performance qualification remain pending.

| Status | Decision | Agreement or next decision | Discuss with |
| --- | --- | --- | --- |
| ✅ | Theme and asset scope/owners | Breaking Bad; five confirmed characters, two map settings, three themed pickups, and the three-person sprite split; see [ASSETS.md](../art/ASSETS.md). Detailed art/assignment/layout choices remain open below | All three; Bader coordinates |
| ✅ | Visual style, palette, and UI direction | Bader approved smooth/top-down on 2026-10-29 and confirmed the [generated smooth look for every asset](../art/STYLE_GUIDE.md#approved-smooth-art-direction-for-every-asset--2026-10-30) on 2026-10-30. Generated chibi v1 up/down and v2 profiles supply the style basis for all characters/portraits, maps, lobby/RV, bombs/flames, pickups/pedestals, hearts and UI. Palette, 16:9/top-HUD, exports and gameplay remain selected; full artwork/renderer migration and verification remain pending | All three; Bader coordinates |
| ⬜ | Matching mixed-asset reference pack acceptance | Style basis selected above. Prepare samples from all owners using the generated chibi sources and current smooth briefs; compare the assembled pack under the Approved mixed-sample workflow and record acceptance in ASSETS.md before full-set production. Older pixel/isometric records remain historical. Final camera consistency, open footprint/HUD/RV dimensions and visual/performance qualification remain pending | All three; Bader coordinates |
| ✅ | Shared art sourcing and sample review | Approved by Bader on 2026-10-11: [ASSETS.md workflow](../art/ASSETS.md#approved-shared-art-sourcing-and-sample-review), AI generation as primary source using one shared reference/base prompt, existing three-owner split, mixed-sample DOM review before full production, recorded provenance, and matched/licensed downloads as fallback. Selected chibi style basis follows the 2026-10-30 confirmation; matching samples/tools/browser review pending; follow confirmed character appearances and keep HUD/RV details Open | Bader + Qasim + Hussain |
| ✅ | Character assignment | Approved by Bader on 2026-10-10 in [ASSETS.md section 8](../art/ASSETS.md#8-approved-character-selection): automatic free-character assignment, optional lobby/countdown selection, no room duplicates, server-owned conflicts, match-start lock, and next-room preference fallback; implementation/checks pending. Visible identity uses nicknames/distinct characters with a separate Host label; P1–P4 badges are removed | Bader + Hussain |
| ✅ | Viewport and uniform scaling | Revised by Bader on 2026-11-30 under the [STYLE_GUIDE.md policy](../art/STYLE_GUIDE.md#approved-viewport-and-scaling) to prioritize the whole board and contextual controls. Live and replay fill the browser content area with uniform board fit and floating HUD. The FHD primary and 1024 × 576 support targets carry forward from 2026-10-11. See the [fullscreen arena record](../technical/FULLSCREEN_ARENA.md) for evidence and pending zoom, device-pixel-ratio, cross-machine, and performance qualification | Bader + Hussain + Qasim |
| ✅ | UI typography and font delivery | Approved by Bader on 2026-10-11: [STYLE_GUIDE.md policy](../art/STYLE_GUIDE.md#approved-typography-and-font-delivery), Noto Sans/Noto Sans Arabic body text, Black Ops One large fixed headings, DSEG7 Classic timer digits, self-hosted WOFF2 and usable fallback, source/license records, and Arabic/mixed-text review. [Reviewed font sources](../art/FONT_ASSETS.md) and [combined arena component evidence](../technical/FONT_INTEGRATION.md#combined-arena-validation--2026-10-16) recorded; live/replay/full browser/performance/team acceptance remains pending | Bader + Hussain + Qasim |
| ⬜ | Remaining HUD and RV display/export sizes | Review replacement top-down floor/wall/flame/pedestal sizes/anchors in [ASSETS.md](../art/ASSETS.md#top-down-export-migration), plus HUD icons, card/font metrics and RV placement/export bounds against the retained stage composition before full production | Bader + Qasim + Hussain |
| ✅ | Export and animation contract | Initial contract Approved on 2026-10-10 and [six-frame walk revision](../art/ASSETS.md#approved-six-frame-walk-revision) on 2026-10-15. Bader’s 2026-10-29 [top-down revision](../art/ASSETS.md#top-down-export-migration) retains formats, four cardinal directions, static idle, six-frame walk and timing; replacement floor/wall/flame/pedestal footprint boxes/anchors remain Open. Earlier Walter exports stay retired; smooth/cartoon southeast samples are style references, with new four-cardinal idle candidates prepared for camera/style/proportion review before animation production. Historical [v3](../art/WALTER_V3_REVIEW.md)/[v4](../art/WALTER_V4_REVIEW.md) evidence and the [capacity estimate](PROJECT_PLAN.md#six-frame-production-capacity-estimate) do not qualify the new view. Mixed-asset acceptance, full runtime migration and browser/performance checks remain pending | All three |
| 📝 | Synthesized sound effects | Implemented 2026-12-23: sounds are generated with WebAudio (no audio files), on by default, with a toggle on the entry screen, lobby and in-game settings. Cues follow confirmed scenes and never change the match | Bader |

**2026-10-30 Walter animated idle:** Bader explicitly requested slight movement,
breathing and blinking, superseding Walter's previous static-idle scope. See
[ASSETS.md's subject decision](../art/ASSETS.md#walter-breathingblinking-idle-revision--2026-10-30)
and [current implementation/checks](../art/WALTER_IDLE_ANIMATION.md). Reason: a living
2D-game idle. Impact: six poses per facing at retained 4× density/anchors,
optional per-frame durations, shared display timing and replay freeze/restart.
Owner: Bader; reviewers: Qasim and Hussain. Other characters keep their scope.
Native loop polish, Chrome/Firefox, mixed-asset and performance checks remain pending.

**Continuous idle bob — Bader, 2026-10-30:** Add constant slight vertical motion
to Walter's breathing/blinking idle. [ASSETS.md](../art/ASSETS.md#walter-breathingblinking-idle-revision--2026-10-30)
and the [implementation record](../art/WALTER_IDLE_ANIMATION.md) describe the
display-only body transform, initial amplitude/period and replay behavior.
Logical ground/shadow/collision stay fixed. Owner: Bader; reviewers: Qasim and
Hussain. No new driver/network rule or character ability is introduced; actual
browser/native-motion and performance review remain pending.

**Animation quality feedback — 2026-10-30:** Bader rejected the faint idle/hover
pass as underwhelming. The [current grounded implementation](../art/WALTER_IDLE_ANIMATION.md)
replaces whole-body translation with a separate neutral soles layer and continuous
upper-body breathing/lean, retaining the generated blink poses and shared clocks.
A large front-facing preview is provided. This is implementation work under the
existing idle request; final visual acceptance and actual browser/performance
qualification remain pending. Owner: Bader; reviewers: Qasim and Hussain.

**Walter gas mask — Bader, 2026-10-30:** Approved cosmetic appearance request;
[ASSETS.md](../art/ASSETS.md#walter-gas-mask-appearance--2026-10-30) owns the decision.
Bader subsequently supplied a reference and corrected the mask to a grey
respirator with pink cartridges hanging around the neck below the beard, with
no head harness. All four idle facings now use v6 sources, retaining blink/breathing,
export and gameplay contracts. Owner: Bader; reviewers: Qasim and Hussain.
Final visual acceptance and browser/performance review remain pending.

**Unique character idles — recorded 2026-10-31:** Bader requested unique idle
animations for each character and selected Gus's napkin wipe/fold/tuck followed
by glasses adjustment first. The [subject decision](../art/ASSETS.md#approved-character-specific-idle-animations)
supersedes the static-only restriction for the other roster members. Scope and
Gus behavior are Approved. Jesse's restless base plus beanie/collar tug, Yo flick
and silver flip-phone fidgets are Approved by Bader (2026-10-31), as detailed in
[ASSETS.md](../art/ASSETS.md#approved-jesse-restless-idle-and-secondary-fidgets--2026-10-31).
Mike/Hank's exact behaviors remain Open; Jesse visual/browser acceptance is pending.
The Gus candidate/export record
provides generated review files; visual acceptance, integration and browser/
performance checks remain pending. Owner: Bader; reviewers: Qasim and Hussain.

**Gus camera/walk follow-up — recorded 2026-10-31:** Bader accepted the higher
left/right idle camera and requested top-down Gus walks in all four directions.
The [asset source](../art/ASSETS.md#characters--bader) records that scope and the
[current walk package](../../assets/source/players/gus-topdown-walk-v3/SOURCE.md).
Generated review/export checks pass; final gait/proportion acceptance, game
integration and browser/performance checks remain pending. This selects a Gus
camera reference, not a numeric camera default for every asset.
Bader subsequently accepted the right walk and requested its exact horizontal
mirror for left; this Gus-specific selection is recorded in the same package.
Bader then extended that exact per-frame mirror instruction to Walter, Jesse,
Mike and Hank; the [subject decision](../art/ASSETS.md#approved-right-to-left-walk-mirrors--2026-10-31)
and derived package
record the scope, preservation checks and remaining integration/visual limits.
Bader then requested installing finished Gus and rebuilding the other four
walks to his top-down camera/alternating-arm reference. The
Gus promotion record
and [new walk-review set](../../assets/source/players/roster-topdown-walk-v2/SOURCE.md)
record implemented presentation/artifact checks and remaining native/visual gates.

## 6. Setup details, ownership, and delivery

Settle initial setup details when work starts; choose hosting before deployment.
Record setup choices in [ARCHITECTURE.md](../technical/ARCHITECTURE.md), real commands in
[README.md](../../README.md), and assignments/dates in
[PROJECT_PLAN.md](PROJECT_PLAN.md).

| Status | Decision | Agreement or next decision | Discuss with |
| --- | --- | --- | --- |
| ✅ | Technology and setup approach | TypeScript ES modules (replacing JavaScript on 2026-10-11), Node.js 24 LTS, server ws/native browser WebSocket, Vite/npm, Git-pinned Rel3c, Node tests, and one in-memory server with the agreed development/deployment shape; see [ARCHITECTURE.md](../technical/ARCHITECTURE.md#confirmed-technology-and-setup). Existing runtime pins/local configuration are separately Approved below; TypeScript tooling/migration checked for existing source; hosting Open | Bader + team |
| ✅ | Application language and strict checking | Approved by Bader on 2026-10-11: [ARCHITECTURE.md TypeScript adoption](../technical/ARCHITECTURE.md#approved-typescript-adoption), strict TypeScript for first-party client/server/shared code, tests, and executable configuration, shared types, public Rel3c declarations, and separate type checking with runtime validators retained. Existing source/tests/configuration migrated; exact tooling pins, strict checks, 65 tests, clean installation, build, and minimal Chrome/Firefox startup are recorded in ARCHITECTURE.md. Full game qualification remains pending; other file formats and stack baseline remain selected | Bader + Qasim + Hussain |
| ✅ | Exact version pins | Approved by Bader on 2026-10-11: Node/npm/Vite/Rel3c/ws baseline in [ARCHITECTURE.md](../technical/ARCHITECTURE.md#approved-runtime-and-dependency-pins). **Accepted by the project owner on 2026-12-31:** Express 5.3.0, ws 8.23.4 and Vite 8.3.7, requested on 2026-12-30; [reason, impact and checks](../technical/ARCHITECTURE.md#express-and-security-pins--2026-12-30). Implemented in setup files/lockfile; clean installation and startup/transport checks passed. Bader approved publishing/adopting the localized Rel3c fallback-key reset fix on 2026-10-15; the historical pin and evidence are in that source. On 2026-11-01 Bader selected the published recorder fix for adoption; [current pin/checks and the missing fallback-key-fix limitation](../technical/ARCHITECTURE.md#published-recorder-fix-adoption--2026-11-01) are recorded separately. New TypeScript/declaration tooling pins and check evidence are recorded in the adoption setup; teammate review and full game qualification remain pending | Bader + team |
| ✅ | Local runtime configuration | Approved by Bader on 2026-10-11: ports/environment, Node startup/shutdown, built serving, and Vite `/ws` proxy. The 2026-11-30 client consolidation removed the separate preview route from runtime. Earlier startup evidence applies to its recorded workload. Teammate review and full game qualification remain pending. [Runtime setup and checks](../technical/ARCHITECTURE.md#local-runtime-configuration) | Bader + Hussain |
| ✅ | Sole supported client | Approved by Bader on 2026-11-30 to remove duplicate presentation and routing. Classic at `/` owns entry and lobby and uses the existing shared arena, results, replay and `/ws` session. Old client-selection links open Classic, and arena/art fixtures remain available. Full submission qualification remains pending. [Client decision](../technical/ARCHITECTURE.md#approved-single-classic-client) | Bader |
| ⬜ | Hosting and deployment configuration | Select a host supporting a continuous Node process and WebSockets, then define TLS/proxy/process/environment setup and verify real deployment. Local-network play now works through `npm run play` (2026-12-23); internet hosting stays Open. Local runtime configuration and the single-origin deployment shape are separately Approved | Bader + Hussain |
| ✅ | Coding and shared-file ownership | Approved by Bader on 2026-10-11: [ARCHITECTURE.md contract](../technical/ARCHITECTURE.md#coding-ownership-recommendation), Bader client/game/replay/root setup, Qasim rules/shared gameplay values, Hussain server/network/lobby/chat/protocol, named reviewers, coordinated shared-file edits, and each owner responsible for real integration. Capacity/task handoff/integration checks pending; sprite ownership remains Approved | All three |
| ⬜ | Calendar and capacity | Actual kickoff/deadline dates, available hours, milestone demonstration dates, and whether estimates fit available time including assets/replay | Bader + team |
| 📝 | Review and daily coordination | Review [PROJECT_PLAN.md recommendation](PROJECT_PLAN.md#daily-coordination-and-review-recommendation): one GitHub Issues/Project board, four task columns, small reviewed branches/changes, acceptance evidence before Done, and asynchronous daily completed/next/blocker updates. Bader postponed review on 2026-10-11; keep unapproved. Approval/real board URL/access/adoption checks pending; milestone dates/capacity remain Open | All three |
| ⬜ | Verification environments | Exact Chrome/Firefox versions and machines, minimum supported viewport, and representative four-player/live-replay profiling workload | All three; Bader coordinates |

Testing and asset preparation remain implementation tasks. Deferred bonus ideas
do not need decisions before the initial release and are kept in PRD/ASSETS.

**Walter purity-check idle — Approved by Bader, 2026-10-31:** add flask/reagent
puff, three wrist circles, meniscus inspection, small nod and stow, retaining
breathing between fidgets. Detailed selection, ownership and verification limits
live in [ASSETS.md](../art/ASSETS.md#approved-walter-purity-check-idle--2026-10-31).
Native visual/browser/performance acceptance remains pending; no game-rule change.

**Gus parade-rest/service idle replacement — Approved by Bader, 2026-10-31:**
replace the napkin/glasses loop with hands-behind-back parade rest, blue tie/
nametag check, invisible-counter cloth wipe/fold/stow and disarming smile.
Detailed behavior/export/ownership and pending visual/browser checks live in
[ASSETS.md](../art/ASSETS.md#approved-gus-parade-rest-and-service-fidgets--2026-10-31).
No new gameplay/transport/replay field or physical counter is selected.

**Gus up/down camera correction — Approved by Bader, 2026-10-31:** match the
overhead/top-down tilt of the existing side idle views, across base and three
fidgets. Preserve side row pixels and logical axes. Detailed scope/references and
review limits remain in [ASSETS.md](../art/ASSETS.md#approved-gus-parade-rest-and-service-fidgets--2026-10-31).

### Final maps — 2026-11-06

Bader selected the [map pieces](../art/MAP_PIECES.md) as the final desert and super
meth lab art. Reason: they are the chosen look. Impact: both are `live` in matches and
replays; the contour renderer, spline samples and arena RV are not merged. Pending:
Firefox, live/replay and performance checks.

### Desert spline sample — 2026-11-03

Bader authorized a desert/RV sample using repeating fill plus a perimeter strip,
with in-game review before expanding production. See the
[sample scope in ASSETS.md](../art/ASSETS.md#desert-spline-artwork-experiment--2026-11-03)
and its linked source/check record. Bader visually accepted the sample and authorized map integration on
2026-11-03. Shared live/fixture/replay terrain rendering is implemented; native
browser/hazard/performance qualification remains pending. Freeform gameplay collision and a production map layout have
not been selected by this experiment.

**Camera refinement — Approved by Bader, 2026-11-03:** Keep the map top-down,
with visible tops and front faces on objects. The
[style decision](../art/STYLE_GUIDE.md#approved-overhead-map-with-front-facing-object-depth--2026-11-03)
owns this elevated orthogonal direction. Desert walls and crate placeholders
are updated; grid/collision remain unchanged. Exact heights and native browser/
hazard/performance qualification remain pending.

**Outside-map blocky mountain — Authorized by Bader, 2026-11-03:** use angular
stepped mountain scenery outside the desert arena. See the
[asset decision](../art/ASSETS.md#desert-spline-artwork-experiment--2026-11-03)
and linked mountain record for appearance, placement, actual checks and remaining
native browser/performance review. This adds decoration, not gameplay elevation
or a collider; existing map-rule ownership and layout decisions remain unchanged.

**Mountain placement withdrawn — Bader, 2026-11-03:** The result did not match
Bader’s intent. Mountain and extra sand apron removed from fixture/live/replay
arena views. This supersedes the placement entry above; no mountain placement
is currently accepted. Source records and the isolated study are retained.
