# Agent instructions — Bombing Bad

## Purpose and current state

Build a 2D multiplayer Bomberman-style browser game for Bader, Qasim, and Hussain.
Bader is the project lead and sets scope, priorities, and team decisions.
The repository has planning documents, standalone common-contract helpers, and a
minimal Git-pinned Rel3c/Vite browser shell with startup/build/test scripts.
It has a Node application server with HTTP/WebSocket startup and a Vite proxy,
connection identity, nickname admission, lobby entry, and room membership updates;
no playable game or complete protocol implementation.
TypeScript with strict checking is Approved; existing source, tests, and startup
have been migrated, with separate browser/server checker configurations.
Inspect the current tree before assuming this description is still accurate.
Minimal server/frontend startup has runtime/browser check evidence; game protocol,
multiplayer integration, and performance qualification remain work.

## Read for the task and resolve authority

- Read the root [README.md](README.md), [requirements](docs/product/PRD.md),
  and [documentation index](docs/README.md). Follow the index's task reading map
  to the relevant source sections, task, dependencies, and acceptance conditions.
- Use the [decision checklist](docs/planning/OPEN_DECISIONS.md) to locate decisions.
  Approved source sections govern behavior; summaries and illustrative fixtures
  do not override them. The checklist tracks status, not implementation.
- User instructions take precedence over document guidance. Distinguish assignment
  requirements, Approved team choices, Provisional policies, Proposed choices,
  and Open questions. A document labeled Mixed does not approve every section.
- If a summary conflicts with an Approved source, correct the summary. If subject
  sources conflict or consequential behavior is unresolved, ask Bader concisely
  while continuing independent work. Never silently select a proposed behavior.
- Follow the [architecture](docs/technical/ARCHITECTURE.md) for the selected stack
  and dependency boundaries. Its detailed application tree remains
  Proposed; coding/shared-file ownership is Approved. Actual files may implement
  only a small part of that tree.
- Complete authorized work. Milestones guide dependencies, not permission for
  routine edits. Use agreed boundaries and mocks to proceed independently;
  verify real integration at milestone gates before calling a feature complete.
- Keep detailed decisions in their subject source. Update the linked checklist
  when status changes; record approver/date, reason, impact, and pending checks.
  Avoid repeating changing tuning values in this file or the root README.
- Name tasks plainly: what to build, what the player sees, owner, reviewer,
  dependencies, and observable completion checks. Coding ownership is Approved
  in ARCHITECTURE.md; three people share integration and review.

## Product requirements and scope

- Use Rel3c for frontend lifecycle, state, DOM abstraction, routing where needed,
  and normal UI events. No substitute frontend/state framework.
- Render with DOM/CSS images. No canvas or WebGL, including hidden canvas or a
  library relying on either. Use the Approved top-down presentation in
  [STYLE_GUIDE.md](docs/art/STYLE_GUIDE.md#approved-top-down-presentation--2026-10-29);
  preserve logical gameplay axes. Earlier isometric assets/evidence are historical.
- Preserve PRD R01–R14: 2–4 players, distinct safe corner starts, three lives,
  nickname entry, shared waiting/countdown/player count, WebSocket chat, whole-map
  view, fixed walls/random blocks, required bombs/upgrades, elimination/outcome,
  and measured 60 FPS/no-frame-drop performance with proper requestAnimationFrame.
- [GAME_RULES.md](docs/product/GAME_RULES.md) owns movement, bomb/life/upgrade/
  outcome rules, map rules, nickname/chat policies, and active-match departures.
  Exact wall layouts were postponed by Bader; do not adopt their proposal.
- The lobby start policy is Provisional. Follow its join/leave rules and keep
  them independently testable; obtain evaluator clarification through Bader
  before R04 sign-off. Do not turn that requirement into approval for other tools.
- [LOBBIES.md](docs/product/LOBBIES.md) owns entry/codes/host controls, the Los Pollos
  free-walking/automatic RV boarding experience, and manual connection recovery.
  [POST_MATCH.md](docs/product/POST_MATCH.md) owns results/rematch/Leave/cleanup.
  Animation completion never starts or delays the authoritative match.
- Basic replay is user-selected scope owned by Bader. Additional replay controls,
  storage/sharing, chat playback, and bonus gameplay remain outside initial scope.

## Rel3c integration

- Inspect the selected dependency's public guide and exports before naming APIs.
  Do not invent React-like methods. Install through npm from
  [Rel3c's Git repository](https://github.com/l3acler/Rel3c) at an exact commit;
  record SHA and lockfile. Its current package identifier is Rel3c;
  verify the supported public entry. The optional sibling ../mini-framework
  checkout is a reference, not a portable dependency.
- Use the supported public entry. Never import runtime internals, mutate committed
  state, patch normal application DOM manually, or attach normal UI listeners
  outside the framework to bypass its lifecycle.
- Actions are synchronous transactions: normalize asynchronous results to supported
  serializable inputs. No Promises from actions. Keep events, sockets, DOM nodes,
  responses, and network effects outside recorded application state.
- Use stable entity keys and property bindings; reuse arena nodes. Simulation,
  transport, and display have separate schedules. Drive each elapsed simulation
  interval once; add no competing driver to an existing Rel3c simulation.
- Dispose scope-owned input handlers, sockets/subscriptions, timers, effects, and
  animations. Reset held keys on lost focus. A screen transition alone does not
  dispose a session-owned socket.
- Framework changes require that repository's AGENTS.md/public guide, a localized
  fix, guide updates, and relevant checks. Do not change internals to bypass integration.

## Gameplay, transport, and replay

- Use the Approved authoritative-server contract. Clients send intentions; the
  server validates and owns positions, collision, map randomness, bombs/timing,
  lives, pickups, countdown, and outcome. Identity comes from the connection,
  never client-supplied UUID/nickname/lives/victory claims.
- Follow [CONVENTIONS.md](docs/technical/CONVENTIONS.md),
  [TIMING.md](docs/technical/TIMING.md), and [MATCH_SYNC.md](docs/technical/MATCH_SYNC.md).
  [MESSAGES.md](docs/technical/MESSAGES.md) contains Proposed field examples.
  Common preflight success is not event validation or authorization; agree event
  schemas/allowed phases and resource budgets before wiring dispatch.
- Network publication is Approved in MATCH_SYNC.md: routine full snapshots every
  three simulation steps (20/s), extra publications for important changes, one
  publication per completed step at most, and preserved short-lived effects.
  Numeric tuning is unverified. Movement-only local prediction/reconciliation and
  remote interpolation are also Approved in MATCH_SYNC.md; keep display history
  outside replay, honor corrections and lifecycle cleanup, and verify jitter/control
  feel. Input ordering/confirmation is also Approved in TIMING.md: movement-only
  per-context counters and settled/effective movement in snapshots; bombs retain
  separate request-ID handling. Clock alignment is also Approved in TIMING.md.
- Use the [Approved TypeScript adoption](docs/technical/ARCHITECTURE.md#approved-typescript-adoption)
  for first-party client/server/shared code, tests, and executable configuration:
  ES modules, strict checking, shared types, and continued runtime validation.
  Run `npm run check` alongside focused tests and builds. Keep dependency
  internals unchanged and use Rel3c's public declarations.
- The Approved Node.js 24, ws/native WebSocket, Vite/npm, Git-pinned Rel3c, and
  Node test-runner setup needs no evaluator permission. Exact new TypeScript
  tooling pins and migration are recorded in ARCHITECTURE.md; full game
  Chrome/Firefox/Node 24 qualification remains work.
- Separate session, rules, transport, and presentation so rules can be tested
  without browser/socket dependencies. Seed authoritative random outcomes; supply
  external identities, normalized inputs, and logical time to deterministic rules.
  Rule actions read no ambient clock/randomness and perform no network effects.
- Validate message shape, allowable inputs, context, and ordering. Use Approved
  duplicate handling; never automatically resend bombs as new intentions.
  Keep histories/effects/queues bounded and enforce the eventual resource policy.
- Chat focus prevents gameplay shortcuts and clears held input. Render names/chat
  as text through Rel3c. Keep chat and local UI/network effects outside replay.
- Replay follows [REPLAY.md](docs/technical/REPLAY.md): initial authoritative data,
  ordered/timed updates, final outcome, compatible versions, and capture completeness.
  Local keys alone cannot reproduce a multiplayer match. Preserve IDs and state;
  verify offline map/players/bombs/pickups/lives/outcome against live results.
- Use public Rel3c capture/playback in a separate app/view. Pace bounded steps;
  run-to-end is not watchable playback. Put controls outside suppressed replay
  handlers. Check eviction/capture status and profile recording/playback.
  Do not recreate deferred replay spike/evaluation files.

## Theme and assets

- [ASSETS.md](docs/art/ASSETS.md) owns Approved roster/pickup appearances, artwork
  ownership, export/animation contract, selection, and source records.
  [STYLE_GUIDE.md](docs/art/STYLE_GUIDE.md) owns the shared visual reference/palette.
- Use the [Approved smooth direction for every asset](docs/art/STYLE_GUIDE.md#approved-smooth-art-direction-for-every-asset--2026-10-30),
  matching the generated chibi reference: all characters/portraits, maps and
  decoration, lobby/RV, bombs/flames, pickups/pedestals, hearts and UI artwork.
  Preserve antialiased contours and shading in export/display; new smooth assets
  must not use the old pixel-art palette reduction or pixelated CSS sampling.
  Archived pixel-art sources/prompts are provenance, not new production briefs.
- Source free assets online or generate with AI; do not plan manual drawing.
  Follow the Approved split: Bader characters, Qasim icons/equipment, Hussain map/
  lobby/RV artwork. Artwork ownership does not move map-generation rules from Qasim.
- Use placeholders while coding and review a small sample in the actual arena
  before full production. Follow retained frame/animation and viewport contracts;
  review top-down floor/wall/flame/pedestal boxes/anchors in
  [ASSETS.md](docs/art/ASSETS.md#top-down-export-migration) before new exports.
  Settle remaining reference/HUD/RV dimensions explicitly.
- Keep originals, prompts/tool information, sources/licenses, and attribution.
  Verify transparency, alignment, hazard visibility, character distinction,
  common style, and measured performance in Chrome/Firefox.
- Bonus ideas in ASSETS.md are unscheduled and their effects undecided. Do not add
  Lily of the Valley, Ricin, the Mercury replacement, or methylamine obstacles
  to implementation/art tasks without an inclusion decision. Preserve the current
  three pickup appearances/effects; no invented stronger explosions or poison rules.

## Shared work and verification

- Inspect git status before edits and preserve teammate/user work. Keep changes
  focused; avoid generated output, large dependencies, or framework duplication.
  Coordinate shared-file/interface changes and check real integration.
- Keep clean-checkout setup reproducible. Document commands only once they exist;
  no invented npm scripts or claims of a runnable game. Shared common helpers and
  real checks are documented in [CONTRACT_CHECKS.md](docs/technical/CONTRACT_CHECKS.md).
- Run focused checks for changed behavior; documentation edits need content/link
  checks. Run git diff --check. Repeat/broaden only for new changes, failures,
  or unresolved concerns. Verify contract fixtures without live sockets.
- Before submission, test separate clients, four players, cross-machine play,
  repeated matches, countdown/departures, rules/synchronization, replay, and cleanup.
- Test actual input/assets in Chrome and Firefox; qualify the selected Node 24
  runtime. Rel3c's Chrome report does not qualify Firefox or this game.
- Profile demanding four-player movement/explosions/chat and replay. Record the
  environment/workload, frame intervals/dropped frames, median/p95 work, paint/
  layout, and resource growth. Average FPS or Node-only timing is insufficient.
- A task is done when its integrated, reviewable acceptance conditions are verified
  and affected docs are current. Report real checks/results and material limits;
  never describe Proposed or unverified behavior as implemented/Verified.
