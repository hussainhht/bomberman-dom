# Agent instructions — Bomberman DOM

## Purpose and current state

Build a 2D multiplayer Bomberman-style browser game for a three-person team,
using Bader's Rel3c framework. Bader is the user and project lead and sets
priorities, scope, and team decisions.

The repository currently contains planning documents. It does not yet contain
a playable game, a selected backend, an installed
Rel3c dependency, or application startup/test scripts. Inspect the current tree
before assuming that this description remains accurate.

## Read first and keep decisions explicit

- Read [PRD.md](PRD.md) for requirements, acceptance conditions R01–R14,
  open decisions, visual deliverables, and milestones M0–M4.
- Read [README.md](README.md) for current setup and project status.
- Read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for proposed file ownership,
  dependency boundaries, and the essential supporting documents. Its tree describes
  planned files, not an implemented scaffold or a confirmed backend choice.
- Read [PROJECT_PLAN.md](PROJECT_PLAN.md) for the two-week timeline, parallel owners,
  proposed interfaces, and mock/harness strategy. Work against agreed boundaries
  without waiting for another owner's unfinished implementation; verify real
  integration at the milestone gates before calling a feature complete.
- Follow the user's current instructions. Distinguish assignment requirements,
  confirmed user/team decisions, proposals, and unresolved questions.
- The PRD is a draft. Do not describe proposed architecture, theme, role assignments,
  or gameplay rules as approved or implemented. Basic replay is confirmed planned
  scope owned by Bader; it has not been implemented.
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
- Provide nickname entry, waiting lobby/player counter, shared countdown, and
  WebSocket chat.
- Show the entire playable map. Walls have fixed positions; destructible blocks
  are randomized. Every corner needs a usable escape route for an initial bomb.
- Implement bomb-capacity, flame-range, and speed power-ups with synchronized
  random spawn/pickup outcomes.
- Preserve the assignment's 60 FPS/no-frame-drop target, proper
  requestAnimationFrame use, and measured performance.
- Exactly-two-player start behavior and the origin of the 20-second waiting
  period remain unresolved. Obtain evaluator clarification through the project
  lead; keep any provisional policy identified and independently testable.
- Theme selection and sprite preparation are project tasks. The theme and art
  style are still open; do not invent a final design decision.
- Basic post-match replay is user-selected scope. Additional replay controls,
  storage/sharing, and assignment bonus modes remain outside the initial plan.

## Rel3c integration

- Inspect the actual dependency's public guide and exports before using an API.
  Do not assume React-like behavior or invent Rel3c methods.
- Rel3c's repository is https://github.com/l3acler/Rel3c. A sibling checkout at
  `../mini-framework` may be available as an optional local reference,
  not a portable production dependency. Document setup and pin the chosen version.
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

- Follow the recorded architecture decision. The current proposal is an
  authoritative server with DOM-independent shared gameplay rules; backend
  language and transport dependencies remain open.
- Under that architecture, clients send intentions; the server validates them and
  owns movement/collision, map generation, bomb timing, damage, pickups, countdown,
  and match outcome. Do not accept client-supplied lives or victory as authoritative.
- Agree coordinate conventions, stable player/entity IDs, message schemas, order,
  tick/time units, and versions before integrating independently developed modules.
- Keep room/session handling, gameplay rules, transport, and presentation separated
  enough to test behavior without a browser or live socket.
- Random outcomes must originate from the agreed authority. For replayable
  simulation, use controlled seeded randomness and logical time; represent external
  values as inputs rather than ambient reads inside actions.
- Keep network side effects outside deterministic actions. Validate message shape
  and allowable input, and handle joins/leaves according to recorded policies.
- Chat focus must prevent gameplay shortcuts. Render player-provided nickname/chat
  content as text and bound retained chat history.
- Specify respawn/protection, bomb collision, blast blocking, chain reactions,
  simultaneous final deaths, and disconnects explicitly before implementing those
  behaviors. Keep visual animation independent from collision/damage timing.

## Theme and sprite work

- Source sprites from free online assets or generate them with AI, as the user
  specified. Do not plan manual drawing. Finding, preparing, checking, and integrating
  assets remain explicit tasks with owners and dates.
- Keep sourcing/generation of the whole set under one person to preserve a
  consistent theme. Bader is the named owner. Other teammates may suggest references/review samples,
  but should not independently source separate sprite groups. Use placeholders
  so their implementation work continues without waiting for final images.
- Use an agreed visual brief: theme, references, palette, art style, characters,
  arena appearance, and interface direction.
- Track asset tasks with an owner, milestone, dimensions, format, required states,
  and status. Include search/download or AI generation, file preparation, integration,
  and visual review in estimates.
- Agree tile display size, source resolution, scaling, transparency, file naming,
  sprite-sheet layout, and animation timing before producing the full set.
- Cover players with four distinguishable variants; floor, walls, blocks, bombs,
  explosions, three power-ups, life indicators, and relevant interface styling.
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
