# Bombing Bad

**Decision status:** Mixed — Approved choices plus Provisional, Proposed, and Open details.
**Implementation status:** Not started; verification pending.

A three-person project to build a Breaking Bad-themed multiplayer Bomberman-style DOM game using
[Rel3c](https://github.com/l3acler/Rel3c).

Browse the [documentation index](docs/README.md) for product rules, technical
contracts, task planning, and artwork. Project documents are grouped under `docs/`.

The [UI and art style guide](docs/art/STYLE_GUIDE.md) aligns Bader's Bombing Bad
brief with the agreed characters, both maps, three power-ups, three lives, and
Rel3c DOM rendering. Viewport/scaling and visual checks remain pending.
The [asset export/animation contract](docs/art/ASSETS.md#7-approved-export-and-animation-contract)
was approved on 2026-10-10: alpha PNGs, shared frame sizes/ground anchors, and
small sprite sheets. Artwork preparation and integration have not started.

[Character selection](docs/art/ASSETS.md#8-approved-character-selection) was
approved on 2026-10-10: automatic free-character assignment, optional lobby changes,
and no duplicate characters within a room. Choices lock when play starts;
implementation and checks are pending.

[Map selection](docs/product/GAME_RULES.md#9-map-selection-and-rv-decisions)
is host-controlled, as approved on 2026-10-10, including in shared rematch lobbies.
Defaults and lock timing are Approved: new rooms start with the lab, rematches
retain the previous setting, and map choices lock at countdown start. The
non-interactive desert RV role remains Proposed; exact layouts/export remain Open.

The [Los Pollos Hermanos lobby and RV departure](docs/product/LOBBIES.md#approved-los-pollos-hermanos-lobby-and-rv-departure)
are approved: an Among Us-style gathering scene, creator/current-host map choice,
characters boarding the RV, driving away, then spawning in the selected arena.
Free lobby walking followed by automatic boarding is approved. Departure during
the final 3,000 ms of countdown remains a timing recommendation; exact layout,
movement tuning/schemas, assets, and implementation remain pending.

The project is currently in planning. Start with the [draft PRD](docs/product/PRD.md) for
requirements, acceptance conditions, open decisions, proposed ownership, and
milestone gates. Review it as a team before treating proposed decisions as agreed.

[Starting-corner assignment](docs/product/GAME_RULES.md#10-approved-starting-corner-assignment)
was approved on 2026-10-10: random opposite corners for two players and shuffled
distinct corners for three/four, selected once by the server and captured for replay.
Implementation and integration checks remain pending.

Review of the [exact wall-layout proposal](docs/product/GAME_RULES.md#11-exact-wall-layout-recommendation)
was postponed by Bader on 2026-10-10; approval and playtesting remain pending.

[Chat rules](docs/product/GAME_RULES.md#approved-room-chat-rules) were approved on
2026-10-10: one shared room channel including eliminated players, 200 visible
characters/800 bytes per message, the latest 100 messages, and three quick sends
followed by one every 2,000 ms. Rematches use their new room's history; gameplay
shortcuts are disabled while typing. Schemas, implementation, and checks remain pending.

[Message encoding/version handling](docs/technical/INTERFACES.md#approved-message-encoding-and-protocol-version)
was approved on 2026-10-10: one JSON object per WebSocket text message, required
`protocolVersion: 1`, `type`, and object `payload`. Unsupported versions get a
refresh/update notice; missing or malformed versions get an invalid-message error.
Reject before changing state. Event/entity schemas and implementation remain pending.

[ID formats](docs/technical/INTERFACES.md#approved-player-room-match-and-entity-id-formats)
were approved on 2026-10-10: UUID v4 players/rooms/matches, `room_`/`match_`
prefixes, and numbered bomb/flame/pickup IDs scoped to each match. IDs stay stable
through updates/replay and are never reused within a match. Request/chat IDs
are separately Approved below; entity schemas, implementation, and verification
remain pending.

[Timer clock origins](docs/technical/INTERFACES.md#approved-timer-clock-origins)
were approved on 2026-10-10: server-process monotonic time for lobby/session
deadlines and elapsed match time starting at 0 for gameplay/replay, both in
milliseconds with fractional values allowed. Playback has its own clock;
synchronization algorithms, step rates, implementation, and checks remain pending.

The [match ordering/recovery policy](docs/technical/INTERFACES.md#approved-match-update-ordering-and-snapshot-recovery)
was approved by Bader on 2026-10-10. It
uses numbered full snapshots, applies each once, and ignores stale context. A
valid newer snapshot restores live state after a gap on the same connection;
missing initial data requests a complete baseline. Missed history marks replay
incomplete. Actual loss or bounded recovery failure uses the existing manual
policy. This supersedes the earlier unapproved close-on-every-gap proposal.
Extra event names, schemas, exact recovery budgets, implementation, and checks
remain pending.

Implementation and run instructions will be added when the first playable slice exists.

Use the [development decision checklist](docs/planning/OPEN_DECISIONS.md) to see approved
choices marked ✅, proposals marked 📝, open choices marked ⬜, and the provisional
lobby policy marked 🟨. The [status guide](docs/planning/OPEN_DECISIONS.md#decision-status-guide)
separates decision approval from implementation and verification.

The [coordinate contract](docs/technical/INTERFACES.md#approved-coordinate-units-and-anchors)
was approved by Bader on 2026-10-10. It
uses tile units, player-center positions, integer map/entity cells, and browser-only
isometric projection/scaling with the approved artwork anchors. Exact entity
schemas, implementation, and browser/replay checks remain pending.

The [request/chat identifier contract](docs/technical/INTERFACES.md#approved-request-and-chat-identifiers)
was approved by Bader on 2026-10-10: connection-scoped `req_N` and room-scoped
`chat_N` counters, one execution
for a duplicate request, and chat history/live merging without duplicate entries.
Exact response schemas, numeric cache budgets, implementation, and checks remain pending.

[Lobby discovery and codes](docs/product/LOBBIES.md) were approved on 2026-10-10:
Quick play, Create lobby, Join by code, and Copy code; every lobby shows its
six-letter code, public rooms accept automatic/code joins, and private rooms
accept code joins. Codes stay stable for a room; rematches get new codes.
Invite links and searchable/browsable public lobby lists are deferred.
The four entry actions remain the approved initial scope; implementation/checks
remain pending.

[Nickname uniqueness](docs/product/GAME_RULES.md#approved-nickname-uniqueness) is
Approved: compare names within each room ignoring case/extra spaces, preserve the
draft on conflicts without rerouting, and protect names for eligible rematch
returnees. Nickname format/editing is also Approved: 1–16 visible characters,
Unicode letters/numbers plus spaces/underscore/hyphen/period, and fixed names
until Leave/new entry. Visible identity uses nicknames and distinct characters,
with a separate Host label; P1–P4 badges are removed. Implementation/checks remain pending.

[Host controls](docs/product/LOBBIES.md#approved-host-controls) were approved on
2026-10-10: first member hosts, host-only Public/Private switch and map choice,
automatic transfer on departure, and first rematch arrival hosts. Map selection
is recorded in [GAME_RULES.md section 9](docs/product/GAME_RULES.md#9-map-selection-and-rv-decisions);
defaults/lock timing are Approved; RV role, allocation tuning, and protocol details remain pending.

The [post-match flow](docs/product/POST_MATCH.md) records the Approved direction: Play again
keeps returning players together, basic replay is in scope, and Leave releases
membership/closes the connection, returns to prefilled nickname entry, and preserves
local replay. The shared rematch lobby policy is Approved, including returning-player
reservations and inherited public/private visibility. Room transition/reset is
also Approved, including session identity retention and fresh gameplay state.
Finished-room cleanup/replay integration is also Approved: delete the server room
after 60 seconds or when empty while preserving local results/replay.
Implementation/checks are pending; remaining protocol schemas are Open.
[Heartbeat and disconnect detection](docs/technical/INTERFACES.md#approved-heartbeat-and-disconnect-detection)
is Approved: server ping/pong checks with a 10-second response window, immediate
known-close handling, and fresh probes after prolonged server stalls.
[Manual connection recovery](docs/product/LOBBIES.md#approved-connection-recovery)
is Approved: preserve nickname/code drafts, require explicit rejoining with a new
UUID, and defer automatic reconnection/session restoration.

[Movement and controls](docs/product/GAME_RULES.md#4-approved-movement-and-controls)
were approved by Bader on 2026-10-10. The rules and initial tuning values are
recorded there; implementation and playtesting remain pending.
The [movement-delivery policy](docs/technical/INTERFACES.md#approved-movement-delivery)
is Approved: immediate direction changes, 100 ms held-direction refresh, and a
500 ms stale-input stop without removing the player. Implementation and timing
checks are pending.
The [server simulation interval](docs/technical/INTERFACES.md#approved-server-simulation-interval)
is Approved: 60 fixed gameplay steps per second. Network publication, display
smoothing, and catch-up policy remain separate decisions; implementation and
profiling are pending.
The [catch-up/overload recommendation](docs/technical/INTERFACES.md#server-catch-up-and-overload-recommendation)
proposes at most five steps per room/pass and a shared 5 ms work budget, followed
by yielding. Excess elapsed time is discarded without advancing match time; long
stalls can slow gameplay while session deadlines continue. Approval/checks pending.

[Shared map rules and distinct layout directions](docs/product/GAME_RULES.md#7-approved-map-rules-and-layout-direction)
were approved on 2026-10-10: 13 × 11, about 70% blocks in eligible cells, and
four reserved corner escape areas. Each map can have its own fixed wall pattern.
Exact wall layouts, RV behavior, and playtesting remain pending.

**Technology choices approved by Bader on 2026-10-09:** JavaScript ES modules,
Node.js 24 LTS, `ws` on the server/native browser `WebSocket`, Rel3c pinned to a
Git commit, Vite for browser development/builds, npm with a committed lockfile,
and Node's built-in rule/server test runner. The assignment permits these tools.
The [architecture](docs/technical/ARCHITECTURE.md#confirmed-technology-and-setup) records
the setup/deployment decisions and remaining version/compatibility tasks.
The stack is selected but not installed; startup commands do not exist yet.

The [game rules](docs/product/GAME_RULES.md) record Bader's selected provisional lobby
policy: wait 20 seconds from the second arrival, then count down ten seconds;
four arrivals during the wait begin the countdown sooner. The full join/leave
rules and planned checks are recorded there. Evaluator confirmation is pending.

[Room assignment and full-room behavior](docs/product/GAME_RULES.md#6-approved-room-assignment-and-full-room-behavior)
were approved by Bader on 2026-10-10: Quick play assigns the oldest eligible
public lobby or creates another; a fifth automatic arrival waits elsewhere.
Explicit code joins report fullness instead. Deadline checks, duplicate joins,
and empty-lobby cleanup are agreed; implementation and verification remain pending.

**Gameplay approved by Bader on 2026-10-10:**
[GAME_RULES.md](docs/product/GAME_RULES.md#5-approved-bombs-lives-upgrades-and-outcomes)
records the initial bomb/upgrade settings, blocking and chain reactions, in-place
damage protection, same-step winner/draw resolution, and active-match forfeiture
with no reconnect/grace period. These rules are agreed but unimplemented/untested;
exact map wall layouts and remaining session/protocol details are still open.

Agent development instructions are in [AGENTS.md](AGENTS.md).

The [two-week project plan](docs/planning/PROJECT_PLAN.md) explains each person's tasks, how to
check them, artwork ownership, and the working game expected by each deadline.

The [asset checklist](docs/art/ASSETS.md) records the confirmed theme and sprite split:
Bader prepares characters, Qasim prepares icons/equipment, and Hussain prepares
map artwork. It includes the five confirmed characters, super meth lab and desert
with the cooking RV, and the three themed pickups. Future ideas include Lily of
the Valley, Fulminated Mercury as a possible replacement bomb-capacity pickup,
Ricin as a possible poison power-up, and a methylamine barrel obstacle.
The visual direction is recorded in STYLE_GUIDE.md and the export/animation
contract is approved in ASSETS.md. Source references, viewport/scaling, remaining
HUD/RV sizes, and RV role still need agreement. Character selection
is approved in ASSETS.md section 8.

The [architecture](docs/technical/ARCHITECTURE.md) records the confirmed server-authority
approach and technology/setup choices, and proposes folder/module ownership.

The [interfaces](docs/technical/INTERFACES.md) records confirmed multiplayer conventions and
draft message payloads, module boundaries, and replay/cleanup expectations.
The [internal player identity lifecycle](docs/technical/INTERFACES.md#approved-internal-player-identity-lifecycle)
is Approved: server-issued UUIDs identify connection senders, persist across
healthy-connection rematches, and differ for fresh manual joins. Names/characters
are display data; each match resets gameplay and has its own identity. Visible
badge removal is Approved; automatic recovery/session restoration is deferred.
Server-generated UUID player/room IDs, `x`/`y` axes, millisecond timers, server
authority, and `namespace:event` naming are agreed; no protocol is implemented yet.
