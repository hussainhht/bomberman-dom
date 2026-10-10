# Agent instructions — Bomberman DOM

## Purpose and current state

Build a 2D multiplayer Bomberman-style browser game for a three-person team,
using Bader's Rel3c framework. Bader is the user and project lead and sets
priorities, scope, and team decisions.

The repository currently contains planning documents. Bader has selected the
JavaScript ES-module/Node.js 24 backend and `ws`/Vite/npm setup recorded in
docs/technical/ARCHITECTURE.md. It does not yet contain a playable game, installed
Rel3c dependency, concrete version pins, or application startup/test scripts.
Inspect the current tree before assuming that this description remains accurate.

## Read first and keep decisions explicit

- Use [docs/README.md](docs/README.md) to find product, technical, planning, and
  art documents. Keep this instruction file and the project README at the root.
- Read [PRD.md](docs/product/PRD.md) for requirements, acceptance conditions R01–R14,
  open decisions, visual deliverables, and milestones M0–M4.
- Read [README.md](README.md) for current setup and project status.
- Read [docs/technical/ARCHITECTURE.md](docs/technical/ARCHITECTURE.md) for proposed file ownership,
  dependency boundaries, and the essential supporting documents. Its tree describes
  planned application files, not an implemented scaffold; document locations
  reflect the current layout. Its technology/setup choices are
  confirmed; folder/module ownership remains proposed.
- Read [docs/technical/INTERFACES.md](docs/technical/INTERFACES.md) for confirmed multiplayer conventions,
  proposed payloads, module boundaries, and remaining protocol decisions.
- Read [docs/product/GAME_RULES.md](docs/product/GAME_RULES.md) for the selected provisional lobby
  policy, approved section 4 movement/controls, section 5 gameplay/departure rules,
  section 6 room assignment/admission, section 7 shared map rules, and
  section 9's Approved host map choice/defaults/lock and Proposed RV role.
- Read [PROJECT_PLAN.md](docs/planning/PROJECT_PLAN.md) for the two-week timeline, parallel owners,
  proposed interfaces, and mock/harness strategy. Work against agreed boundaries
  without waiting for another owner's unfinished implementation; verify real
  integration at the milestone gates before calling a feature complete.
- Read [docs/art/ASSETS.md](docs/art/ASSETS.md) for the confirmed theme, sprite owners,
  shared visual decisions, approved section 7 export/animation contract,
  approved section 8 character selection, and asset checklist.
- Read [docs/art/STYLE_GUIDE.md](docs/art/STYLE_GUIDE.md) for Bader's Bombing Bad
  industrial neo-pixel palette, isometric DOM presentation, 16:9/top-HUD direction,
  corrected generation prompts, and remaining viewport/scaling and HUD/RV choices.
- Follow the user's current instructions. Distinguish assignment requirements,
  confirmed user/team decisions, proposals, and unresolved questions.
- The PRD is a draft. The Breaking Bad theme and three-person sprite split are
  confirmed team decisions. Server authority, UUID player/room IDs, x/y axes,
  millisecond timers, and namespace:event naming are also confirmed in INTERFACES.md.
  JavaScript ES modules, Node.js 24 LTS, server `ws`/native browser WebSocket,
  Vite, npm with a lockfile, Git-pinned Rel3c, and Node's built-in rule/server test
  runner are approved. The assignment permits these dependencies/tools; do not
  request evaluator permission for them. Exact pins and compatibility checks
  remain setup tasks. Bader approved GAME_RULES.md section 5's bomb/life/upgrade /
  outcome rules and active-match forfeiture/no-reconnect policy on 2026-10-10.
  Do not describe remaining architecture/gameplay proposals or coding assignments
  as approved, or any planned behavior as implemented. Basic replay is confirmed planned
  scope owned by Bader; it has not been implemented.
- Movement and controls were approved by Bader on 2026-10-10 in
  docs/product/GAME_RULES.md: continuous cardinal movement, WASD/arrows, Space once per
  press, last-pressed held-key priority, 3 tiles/second base speed, a centered
  0.7-tile square collision body, player pass-through, and server-controlled
  corner assistance up to 0.2 tile within the normal distance/collision budget.
  These are approved initial rules/settings, with playtesting and implementation
  still pending. Network coordinate units/anchors are Approved in INTERFACES.md:
  tile units, fractional collision-body centers, integer entity cells, and
  browser-only isometric projection using the Approved artwork anchors.
  Rates, schemas, and implementation checks remain separate pending work.
- Complete the requested task. Milestones guide dependencies; they do not prevent
  directly requested work or require additional permission for routine edits.
- For consequential unresolved behavior, ask a concise clarification and continue
  independent work. Record reasonable implementation assumptions explicitly when
  the task permits them. Do not silently reinterpret an assignment ambiguity.
- Keep relevant requirements and decisions current when scope changes. Record the
  reason and impact; avoid rewriting unrelated planning content.
- Write task plans in plain language: name what to build, what the player sees,
  who owns it, and how to check completion. Explain technical terms when needed;
  avoid unexplained shorthand such as "lobby/countdown, connection states."

## Required product constraints

- Use Rel3c for frontend lifecycle, state, DOM abstraction, routing where needed,
  and normal UI event handling. No substitute frontend/state framework.
- The game is 2D and uses DOM rendering. No canvas or WebGL, including hidden
  canvas rendering or a rendering library that relies on either.
- Support 2–4 players, distinct corner starts, three lives per player, elimination,
  and a consistent last-player-standing outcome.
- Follow the Approved randomized server-owned corner assignment in GAME_RULES.md
  section 10: opposite corners for two players and shuffled distinct corners for
  three/four, independent of host/characters/lobby positions. Capture the
  initial mapping for replay; preserve four safe starting areas and in-place recovery.
  Section 11 proposes exact lab/desert wall grids; their approval and actual
  escape/balance checks remain pending.
- Provide nickname entry, waiting lobby/player counter, shared countdown, and
  WebSocket chat.
- Bader approved an Among Us-style Los Pollos Hermanos waiting scene, creator/
  current-host map choice, characters boarding the cooking RV, the vehicle
  driving away, then server-assigned arena corner spawns. Follow LOBBIES.md.
  Free lobby walking followed by automatic boarding is Approved; no boarding/
  readiness input is required. Exact movement tuning/schemas and the proposed
  final-3,000-ms countdown departure remain pending. Do not let client animation
  completion start/delay the
  authoritative match or silently change countdown admission/cancellation rules.
- Show the entire playable map. Walls have fixed positions; destructible blocks
  are randomized. Every corner needs a usable escape route for an initial bomb.
- Bader approved shared map rules and distinct layout directions on 2026-10-10
  in docs/product/GAME_RULES.md section 7: 13 × 11 including a solid outer border, about
  70% blocks in eligible cells initially, and all four corner starts reserved
  with two clear cells along both inward directions, even for smaller matches.
  Each map has its own fixed wall pattern across matches. The lab direction is
  regular pillars/narrower corridors; the desert direction is staggered obstacle
  groups/more open routes. Exact wall-cell lists, selection/rotation, RV role,
  tile pixel/source sizes, and actual escape/balance checks remain pending.
- Implement bomb-capacity, flame-range, and speed power-ups with synchronized
  random spawn/pickup outcomes.
- Preserve the assignment's 60 FPS/no-frame-drop target, proper
  requestAnimationFrame use, and measured performance.
- Bader selected a provisional lobby policy on 2026-10-09 in docs/product/GAME_RULES.md:
  start the 20-second wait at the second arrival, then a ten-second countdown
  with two/three players, or sooner when four arrive during the wait. Follow its
  join/leave rules. Evaluator confirmation of the assignment's two-player start
  and waiting-period interpretation remains unresolved; obtain it through the
  project lead before R04 sign-off and keep the policy independently testable.
- The confirmed theme is Breaking Bad. Sprite preparation is a project task.
  The five character appearances, two map settings, and three power-up appearances
  are confirmed in docs/art/ASSETS.md. Bader supplied the visual direction and
  palette in docs/art/STYLE_GUIDE.md. Export sizes/anchors, PNG sheet format,
  directions/states, and initial animation timing are approved in ASSETS.md
  section 7, and character selection/no room duplicates are approved in section 8.
  Source references, viewport/scaling, remaining HUD/RV sizes, fonts,
  exact map wall layouts, and
  RV display/export details remain open. GAME_RULES.md section 9 records Approved
  host map choice, lab default for new rooms, previous setting for rematches, and
  map-change lock at countdown start; an outside-grid non-interactive RV remains Proposed. LOBBIES.md's first-member host,
  host-only visibility control, transfer to earliest remaining admission, and
  first rematch arrival as host are Approved. Isometric presentation uses DOM/CSS;
  it adds no WebGL pipeline, match time limit, extra lives, or bonus pickup mechanics.
- Basic post-match replay is user-selected scope. Additional replay controls,
  storage/sharing, and assignment bonus modes remain outside the initial plan.

## Rel3c integration

- Inspect the actual dependency's public guide and exports before using an API.
  Do not assume React-like behavior or invent Rel3c methods.
- Rel3c's repository is https://github.com/l3acler/Rel3c. A sibling checkout at
  `../mini-framework` may be available as an optional local reference,
  not a portable production dependency. Install through npm from the Git
  repository at an exact commit; record the SHA and lockfile during setup.
  Its current package identifier is `mini-framework`; verify the selected commit's
  supported public entry. Qualify Node 24 and Chrome/Firefox during integration.
- Import from the supported public entry. Do not import runtime internals, mutate
  committed state, manually patch normal application DOM, or install normal UI
  listeners outside the framework to bypass its lifecycle.
- Actions are synchronous transactions. Normalize asynchronous results into
  supported serializable inputs before committing them; do not return Promises
  from action bodies. Keep native events, sockets, DOM nodes, and responses outside
  recorded application state.
- Use keyed entities and property-level bindings. Reuse arena/entity nodes instead
  of reconstructing the whole map for each update.
- Simulation, network delivery, and display updates have separate schedules.
  Do not drive the same elapsed simulation interval twice or add competing drivers
  for a simulation already driven by Rel3c.
- Dispose view-owned input handlers, sockets/subscriptions, timers, effects, and
  animations when their scope ends. Reset held gameplay keys on lost focus.
- For framework changes, read that repository's own AGENTS.md and documentation,
  keep the fix localized, update its public guide, and run relevant verification.
  Do not alter framework internals merely to avoid integrating its public API.

## Gameplay and networking

- Follow the confirmed authoritative-server decision and conventions in
  docs/technical/INTERFACES.md. DOM-independent shared gameplay rules remain the proposed
  module structure. The selected backend uses JavaScript ES modules on Node.js 24
  with `ws`; browsers use native WebSocket. Agree actual module signatures and
  protocol details before integration. Follow the approved setup/deployment shape
  in docs/technical/ARCHITECTURE.md: Vite proxies `/ws` during development; one Node process
  serves the built frontend and WebSockets in deployment, with in-memory rooms/matches.
- Under that architecture, clients send intentions; the server validates them and
  owns movement/collision, map generation, bomb timing, damage, pickups, countdown,
  and match outcome. Do not accept client-supplied lives or victory as authoritative.
- Follow Approved ID formats in INTERFACES.md: server-generated UUID v4 players
  (unprefixed), rooms (`room_<uuid>`), and matches (`match_<uuid>`); numbered
  `bomb_1`/`flame_1`/`pickup_1` entities scoped to their match, stable and never
  reused within it. Generate UUIDs outside deterministic rule actions; keep entity
  counters in rule state and preserve IDs in replay. Use x/y with a top-left origin
  (x right, y down), ms timers, and namespace:event names. Nicknames are never IDs.
  Follow Approved coordinate units/anchors and request/chat identifiers in INTERFACES.md:
  req_N counters are per connection and persist through healthy rematches;
  chat_N counters are server-issued per room. Duplicate requests never repeat
  side effects or refresh held input; stale IDs remain rejected after result
  eviction. Agree payloads, numeric cache budgets,
  order, synchronization, and tick rates before integrating modules. Follow
  Approved timer clock origins in INTERFACES.md: monotonic server-process time
  for session deadlines, logical match time starting at 0 for combat, and a
  separate replay playback clock. Milliseconds may contain fractions; rules
  receive supplied time, and clients never drive authority. Follow the
  Approved JSON text-message envelope in INTERFACES.md: `protocolVersion: 1`,
  `type`, and object `payload`; validate before dispatch. Unsupported versions
  show a refresh/update notice, while malformed versions get invalid-message
  feedback. Payload schemas, error events, and implementation remain pending.
- Follow INTERFACES.md's Approved internal identity lifecycle: derive the sender
  from the connection, retain the player UUID across healthy-connection rematches,
  and issue a new UUID for a fresh manual join. Names/characters are display data;
  UUID knowledge grants no ownership. Automatic recovery and session restoration
  are deferred under LOBBIES.md's Approved manual recovery policy. Visible P1–P4 badge removal is Approved; use nicknames/distinct characters and a separate Host label.
- Keep room/session handling, gameplay rules, transport, and presentation separated
  enough to test behavior without a browser or live socket.
- Follow GAME_RULES.md section 6's approved automatic room assignment: oldest
  eligible waiting/countdown room or a new lobby. Apply due deadlines before
  selection, commit admission synchronously, preserve one membership on repeated
  joins, and delete empty pre-match rooms/timers. A fifth arrival goes elsewhere;
  playing/results rooms stay closed. Resource limits and protocol fields remain
  separate decisions. Follow Approved manual
  recovery in LOBBIES.md: preserve nickname/code drafts, require explicit fresh
  joins, restore no old membership, and keep local completed results/replay.
  Follow the approved policies in docs/product/POST_MATCH.md for shared rematches,
  membership transfer/reset, Leave, and finished-room cleanup: expire server rooms
  after 60,000 ms or when empty, preserve local results/replay, and keep destination
  references bounded to the rematch room's lifetime. Results connection loss offers
  nickname entry for a fresh connection; automatic reconnect is deferred.
- Random outcomes must originate from the agreed authority. For replayable
  simulation, use controlled seeded randomness and logical time; represent external
  values as inputs rather than ambient reads inside actions.
- Keep network side effects outside deterministic actions. Validate message shape
  and allowable input, and handle joins/leaves according to recorded policies.
- Follow GAME_RULES.md section 8's Approved room-local nickname comparison,
  conflict feedback without rerouting, membership-bound name claims, and protected
  rematch names. Nickname format/editing is Approved: 1–16 visible characters and
  at most 96 UTF-8 bytes, Unicode letters/marks/numbers plus space/underscore/
  hyphen/period, at least one letter/number, rejection of invalid characters, and
  fixed names until Leave/new entry. Visible P1–P4 badges and their number-allocation/reservation rules are removed.
- Follow Approved room chat rules in GAME_RULES.md section 8: shared room chat
  including eliminated/results members, 200 graphemes/800 UTF-8 bytes per message,
  three-message burst then one allowance per 2,000 ms, and latest 100 messages.
  Keep the allowance across same-connection room changes; new rooms have separate
  histories. Chat focus clears held input and prevents gameplay shortcuts. Render
  names/messages as text through Rel3c; keep chat outside replay. Schemas and
  implementation/verification remain pending.
- Follow GAME_RULES.md section 5's approved bomb collision, blast/chain rules,
  in-place recovery/protection, seeded upgrades, same-step outcomes, and active-match
  forfeiture with no reconnect/grace period. Apply its processing order; keep visual
  animation independent from collision/damage timing. Movement follows approved
  section 4; map layouts, protocol details, network rates, and catch-up policy
  remain separate pending decisions. Approval is not evidence of implementation or verification.

- Follow the Approved server simulation interval in INTERFACES.md: 60 fixed steps
  per second, exactly 1,000/60 ms each, with tick-derived match time and due
  gameplay deadlines handled at step boundaries. Keep server/network/display
  schedules separate. Implementation, profiling, and catch-up policy remain pending.
- Follow Approved movement delivery in INTERFACES.md: immediate direction changes,
  100 ms held-direction refresh, and a 500 ms stale-input stop that preserves
  membership/lives. Clear held input and refresh timers on scope/phase changes;
  bomb requests never refresh automatically. Keyboard fallback is Approved;
  input sequence fields, congestion limits, and implementation/checks remain pending.
- Follow the Approved heartbeat/detection policy in INTERFACES.md section 7: server
  ping/pong probes, next probe 5,000 ms after a matching response, 10,000 ms response
  window, immediate known-close handling, and one departure path. Re-probe after
  prolonged server-maintenance stalls; keep detection outside replay/actions.
  Implementation and real-network timing verification remain pending.

## Theme and sprite work

- Source sprites from free online assets or generate them with AI, as the user
  specified. Do not plan manual drawing. Finding, preparing, checking, and integrating
  assets remain explicit tasks with owners and dates.
- Follow the confirmed split: Bader (Player 1) owns character sprites; Qasim
  (Player 2) owns icons, equipment, bombs, explosions, power-ups, and interface
  images; Hussain (Player 3) owns map artwork, including floor, wall, and block tiles.
  Map artwork ownership does not move map-generation/collision rules from Qasim.
- Coordinate one shared Breaking Bad visual brief: references, palette, art style,
  characters, arena appearance, and interface direction. Each owner sources/prepares
  their group and updates its records in docs/art/ASSETS.md. Bader coordinates consistency
  and game-view integration. Use placeholders so coding continues independently.
- Track asset tasks with an owner, milestone, dimensions, format, required states,
  and status. Include search/download or AI generation, file preparation, integration,
  and visual review in estimates.
- Follow the approved docs/art/ASSETS.md section 7 frame sizes, anchors,
  transparency/PNG format, file naming, sheet layout, and animation timing.
  Agree a shared sample reference and remaining viewport/scaling and HUD/RV sizes;
  review samples in the actual arena before producing the full set.
- Prepare Walter White (the cook), Jesse (Season 1), Mike, Hank (short-sleeve
  shirt), and Gus Fring (yellow suit, no jacket). Five character options do not
  change the 2–4-player limit. Follow ASSETS.md section 8: automatically assign
  a free character, allow lobby/countdown changes, prohibit room duplicates,
  lock at match start, and use the outgoing character as a next-room preference
  when free. Use unique nicknames/distinct characters and a separate Host label; selection schemas remain open.
- Prepare both super meth lab and desert-with-cooking-RV map artwork. Each
  playable map must preserve fixed walls, random blocks, and safe corner starts.
  Follow approved host map choice/defaults/countdown-start lock; confirm exact
  layouts and RV collision behavior before coding those details.
- Hussain also prepares the approved Los Pollos lobby environment and departure
  RV/door scenery; Bader reuses approved character walk sheets and coordinates
  the game-view handoff, and Qasim prepares interface icons. Source/generate
  assets as planned; agree scene geometry, frame boxes/anchors, viewport fit,
  movement/timing, and production estimates. Los Pollos is a lobby, not a third
  combat map; the lobby departure applies to both arena destinations.
- Power-up appearances are confirmed: bomb capacity uses a bomb with a small
  piece of meth, speed uses blue meth, and flame range uses chili powder meth.
  Preserve their required gameplay effects. Placed bombs and explosions are
  separate sprite groups. Bonus designs will be decided later.
- Lily of the Valley is a future poison-themed item idea only. Its gameplay effect
  is undecided; do not add it to current deliverables, assign work, or invent
  mechanics until the user/team chooses to include it.
- Fulminated Mercury is a future replacement idea for the bomb-capacity pickup's
  theme/appearance. Keep the current bomb-with-small-meth-piece appearance until
  the team adopts the replacement. Do not schedule production or invent stronger
  explosions/damage; the required upgrade effect remains +1 simultaneous bomb capacity.
- Ricin is a future poison power-up idea with a tentative cigarette-themed icon.
  A honey-labelled methylamine barrel is a future map-obstacle idea. Their visuals,
  poison mechanics, and barrel collision/destructibility remain undecided; do not
  add either to scheduled artwork or implementation until inclusion is agreed.
- Cover floor, walls, blocks, bombs, explosions, life indicators, and interface
  styling alongside the confirmed character and power-up designs.
- Use placeholders while gameplay progresses. Check a small sample set in the
  actual arena before completing all assets. Verify readability at the intended
  viewport, animation alignment, player identity, and hazard visibility.
- Retain editable/source assets where available and record external asset sources,
  licenses, and required attribution. Display sprites with DOM images/CSS through
  Rel3c. Choose animation complexity that fits the measured performance budget.
- Prefer a matching asset pack or one shared AI style reference. For downloaded
  assets, verify usage terms at the original source when selecting them. For AI
  assets, preserve prompts/tool information and original outputs; check transparency,
  scale, framing, and consistency before integrating them.

## Replay: Bader's planned feature

- The user has added basic replay to their tasks: latest completed match in the
  current browser session, watch, play/pause, restart, and back to results.
- Do not recreate the deferred replay spike/evaluation files. Adding replay to the
  task plan does not mean implementing the game before implementation is requested.
- Record initial match data and normalized authoritative updates with match time
  and order. Local keys alone cannot reproduce other players' actions. Keep chat,
  local UI controls, and network effects outside recorded match state.
- Use public Rel3c recording/replay APIs and a separate playback app/view. Provide
  bounded time-paced stepping; synchronous run-to-end is not watchable playback.
- Place controls outside the replay app's suppressed event handlers. Bind replay
  actions to replay state and keep raw socket side effects out of actions/views.
- Default recent recording evicts older history; session mode can stop at limits.
  Check capture completeness/status and preserve compatible schema/framework versions.
- Verify replay without a live server and compare map, players, bombs, pickups,
  lives, and outcome. Profile recording/playback with representative match duration.
- Keep timeline seeking, speed controls, replay downloads/uploads, a library, and
  chat playback outside the initial scope. Preserve Days 11–14 for checks/fixes.

## Working in the shared repository

- Inspect git status before edits and preserve existing teammate/user work.
- Make small, task-focused changes. Avoid unrelated refactors, generated output,
  large dependencies, or framework/vendor duplication without a concrete need.
- Each task should have an owner, reviewer, dependencies, and observable acceptance
  condition. Coordinate shared-file/interface changes; do not assume one person
  owns every integration task or that a fourth artist is available.
- Introduce architecture/task/asset documents when needed and link them from the
  README. Keep decisions discoverable without duplicating conflicting sources.
- Keep setup reproducible from a clean checkout. Document real commands as they
  become available; do not invent npm scripts or claim a game is runnable yet.

## Verification and definition of done

- Run focused tests appropriate to changed behavior. Prioritize gameplay rules,
  lobby transitions, synchronization, replay correctness, and lifecycle cleanup.
  Documentation-only edits need content/link checks rather than new code tests.
- Verify synchronized behavior with separate client sessions, including four
  players and cross-machine testing before submission. Check map, bombs, pickups,
  lives, countdown, disconnects, and outcome.
- Test actual UI/input and sprites in Chrome and Firefox. Rel3c's documented
  Chrome qualification does not establish Firefox support for the game.
- Profile demanding four-player movement, overlapping explosions, chat, and
  repeated matches. Record environment/workload, frame intervals, dropped frames,
  and relevant median/p95 work timing. Average FPS or Node timing alone is inadequate.
- Check browser paint/layout and resource growth. Bound histories/effects and
  verify cleanup across matches. Browser background-tab behavior does not determine
  authoritative server progress.
- Run `git diff --check` after changes. Once relevant checks pass, repeat or broaden
  them only when new changes, failures, or unresolved concerns warrant it.
- A task is done when integrated and reviewable, its acceptance conditions are
  verified, and affected documentation is current. Report what changed, checks
  actually run, results, and material limitations. Never present proposed or
  unverified behavior as complete.
