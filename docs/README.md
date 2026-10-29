# Project documentation

**Current visual direction — 2026-10-29:** Bader approved smooth 2D sprites and
[top-down presentation](art/STYLE_GUIDE.md#approved-top-down-presentation--2026-10-29).
Read the [top-down export migration](art/ASSETS.md#top-down-export-migration)
before producing new map/hazard/directional character assets. The existing
isometric renderer, source samples and dated checks do not establish top-down
implementation or acceptance; migration tasks are in the
[project plan](planning/PROJECT_PLAN.md#top-down-presentation-migration).

For Hussain's 2026-10-27 implementation and actual verification, read the
[networking/lobby handoff](technical/HUSSAIN_NETWORKING.md) and
[UI checks](technical/UI_CHECKS.md). They distinguish
shipped session/lobby code, opt-in full-rule adapters, provisional scene settings,
art samples and the remaining teammate/browser dependencies.

Start with the [requirements](product/PRD.md), then use the
[decision checklist](planning/OPEN_DECISIONS.md) to see what is approved, proposed,
provisional, or open. The [project plan](planning/PROJECT_PLAN.md) describes tasks,
Approved coding owners, dependencies, and completion checks. A Rel3c/Vite
client entry/lobby flow, local placeholder arena, Node HTTP/WebSocket startup,
Vite proxy and common-contract helpers exist, with experimental match/replay
integration. Complete gameplay/protocol and browser qualification remain pending. See the root [startup instructions](../README.md#run-the-frontend-shell).

The separate `?client=lobby` preview retains main's lobby/walking UI and uses
`/ws/lobby`; the default arena client uses `/ws`. Their rooms are independent.
See the [networking handoff](technical/HUSSAIN_NETWORKING.md) and
[lobby admission checks](technical/LOBBY_ADMISSION_CHECKS.md).

## Document authority

The user's current instructions govern the task. Assignment requirements are
recorded in PRD.md; detailed team decisions live in the subject source below.
Read the status on the specific section, not just its document title. Approved
means selected behavior, not implemented or Verified. Provisional conditions
still apply. Proposed/Open details must not become code defaults silently.

| Subject | Source of detailed decisions |
| --- | --- |
| Requirements R01–R14 and scope | [PRD.md](product/PRD.md) |
| Gameplay/maps/nicknames/chat | [GAME_RULES.md](product/GAME_RULES.md) |
| Entry, lobby, host, and connection recovery | [LOBBIES.md](product/LOBBIES.md) |
| Results/rematches/cleanup | [POST_MATCH.md](product/POST_MATCH.md) |
| Stack and dependency boundaries | [ARCHITECTURE.md](technical/ARCHITECTURE.md) |
| Application language and migration | [ARCHITECTURE.md](technical/ARCHITECTURE.md#approved-typescript-adoption) — Approved strict TypeScript; existing source migrated with separate browser/server checking |
| Coding/shared-file ownership | [ARCHITECTURE.md](technical/ARCHITECTURE.md#coding-ownership-recommendation) — Approved maintainers, reviewers, and integration responsibility |
| Daily coordination and review | [PROJECT_PLAN.md](planning/PROJECT_PLAN.md#daily-coordination-and-review-recommendation) — Proposed GitHub board, reviewed changes, and written daily updates |
| Game-rule function contract and module integration | [INTERFACES.md](technical/INTERFACES.md#game-rule-function-contract-recommendation) — Approved functions and separately Approved browser network/screen interfaces |
| Browser connection and screen interfaces | [INTERFACES.md](technical/INTERFACES.md#browser-connection-and-screen-interfaces-recommendation) — Approved session-owned connection, application subscriber, and Rel3c screen builders |
| Room chat contract and verification | [MESSAGES.md](technical/MESSAGES.md#c3-room-chat-contract), [CHAT_CHECKS.md](technical/CHAT_CHECKS.md) — user-authorized C3 schemas and scoped checks; team review pending |
| Movement slice contract and verification | [MESSAGES.md](technical/MESSAGES.md#implemented-movement-slice-c5), [MOVEMENT_CHECKS.md](technical/MOVEMENT_CHECKS.md) — user-authorized C5 schemas, server hookup and two-browser checks; team review pending |
| Request outcome responses | [MESSAGES.md](technical/MESSAGES.md#request-outcome-response-recommendation) — Approved correlated final outcomes and separate protocol errors |
| Movement and bomb requests | [MESSAGES.md](technical/MESSAGES.md#movement-and-bomb-request-recommendation) — Approved contexts, input fields, snapshot confirmation, and placement outcomes; implementation/checks pending |
| Chat delivery and joining history | [MESSAGES.md](technical/MESSAGES.md#chat-delivery-and-history-recommendation) — Approved room-scoped sends, canonical live messages, correlated outcomes, and a separate initial history batch; implementation/checks pending |
| Character selection requests | [MESSAGES.md](technical/MESSAGES.md#character-selection-request-recommendation) — Proposed room-scoped selection, atomic conflicts, correlated feedback, and authoritative roster fields; existing selection rules remain Approved |
| Host setting requests | [MESSAGES.md](technical/MESSAGES.md#host-setting-request-recommendation) — Approved separate map/visibility requests, authoritative shared settings, and correlated feedback; implementation/checks pending |
| Final match outcome | [MESSAGES.md](technical/MESSAGES.md#final-match-outcome-recommendation) — Proposed shared winner/draw record, exact reasons, frozen logical end time, and consistent results/replay data; gameplay outcome rules remain Approved |
| Lobby admission request | [MESSAGES.md](technical/MESSAGES.md#lobby-admission-request-recommendation) — Approved player:join modes, admission metadata, repeated-membership handling, and rejection codes; implementation/checks pending |
| Leave request | [MESSAGES.md](technical/MESSAGES.md#leave-request-recommendation) — Proposed room-scoped departure request, final feedback, and normal session closure; existing forfeiture/cleanup policies remain selected |
| Server connection and room capacity | [INTERFACES.md](technical/INTERFACES.md#server-connection-and-room-capacity-recommendation) — Approved process-wide ceilings, separate active/results headroom, atomic admission, clean refusal, and slot cleanup; implementation/testing pending |
| Slow-client outgoing buffer | [INTERFACES.md](technical/INTERFACES.md#slow-client-outgoing-buffer-recommendation) — Approved server send budget, isolated congestion closure, bounded cleanup, and manual feedback; implementation/traffic qualification pending |
| Shared message-validation strategy | [INTERFACES.md](technical/INTERFACES.md#message-validation-strategy-recommendation) — Approved validators/registry; event schemas and other resource limits remain pending |
| Incoming application-message rate | [INTERFACES.md](technical/INTERFACES.md#approved-incoming-message-rate) — Approved connection allowance, burst handling, and excessive-rate closure; implementation/testing pending |
| Completed request-cache bytes | [CONVENTIONS.md](technical/CONVENTIONS.md#completed-request-cache-byte-budget-recommendation) — Proposed retained-data budget alongside Approved count/lifetime and duplicate handling; approval/implementation/checks pending |
| Envelope/IDs/coordinate conventions | [CONVENTIONS.md](technical/CONVENTIONS.md) |
| Clock/input/simulation/heartbeat timing | [TIMING.md](technical/TIMING.md) |
| Publication/order/recovery and movement display | [MATCH_SYNC.md](technical/MATCH_SYNC.md) |
| Rel3c state and replay | [REPLAY.md](technical/REPLAY.md) |
| Artwork/export/selection | [ASSETS.md](art/ASSETS.md) |
| Palette/visual direction | [STYLE_GUIDE.md](art/STYLE_GUIDE.md) |

README, AGENTS, the checklist, and planning summaries point to these sources.
If they drift, correct the summary rather than changing the Approved behavior.
If two subject sources conflict, ask Bader before dependent implementation.
[MESSAGES.md](technical/MESSAGES.md) separates Approved common responses from
Proposed/Open request/entity schemas and examples;
a valid fixture does not make its fields or event names Approved.

## Task reading map

After reading AGENTS, README, and PRD, read the relevant sources and the task's
entry in PROJECT_PLAN. Follow linked dependencies; no need to load every detailed
contract into the same context for an unrelated change.

| Task | Read these sources | Check completion with |
| --- | --- | --- |
| Setup/dependencies | ARCHITECTURE's [selected setup](technical/ARCHITECTURE.md#confirmed-technology-and-setup), [TypeScript adoption](technical/ARCHITECTURE.md#approved-typescript-adoption), and PROJECT_PLAN's [first setup task](planning/PROJECT_PLAN.md#first-setup-task) | Exact pins, strict type checking, public Rel3c entry, clean-checkout startup, Node 24 and browser qualification |
| Movement/bombs/map rules | GAME_RULES [movement](product/GAME_RULES.md#4-approved-movement-and-controls), [gameplay](product/GAME_RULES.md#5-approved-bombs-lives-upgrades-and-outcomes), and [map rules](product/GAME_RULES.md#7-approved-map-rules-and-layout-direction); CONVENTIONS and TIMING | Supplied-time/seed fixtures, safe corners, agreed collisions/outcome, then integration |
| Lobby/chat/rematches | LOBBIES, GAME_RULES [nickname/chat](product/GAME_RULES.md#8-nickname-and-chat-decisions), POST_MATCH, CONVENTIONS, and TIMING heartbeat | Admission/conflicts/countdown/transfer/departure with separate clients |
| Transport/event validation | INTERFACES [module boundary](technical/INTERFACES.md#6-how-the-server-calls-game-rules), CONVENTIONS, TIMING, MATCH_SYNC, MESSAGES, and CONTRACT_CHECKS | Approved schemas/fixtures, context/phase validation, apply-once order and recovery |
| Arena/HUD/input/artwork | STYLE_GUIDE, ASSETS [exports](art/ASSETS.md#7-approved-export-and-animation-contract)/[selection](art/ASSETS.md#8-approved-character-selection), coordinates/input timing, MATCH_SYNC movement display, and pinned public Rel3c guide | Readable whole-map DOM display, alignment/input/lifecycle, browser profiling |
| Replay/results | REPLAY, MATCH_SYNC, POST_MATCH, PROJECT_PLAN [replay checks](planning/PROJECT_PLAN.md#8-replay-scope-and-checks), and pinned public Rel3c APIs | Complete offline capture, correct state/outcome, watchable controls and bounded resources |
| Decision/document change | Checklist row and its subject source | Approver/date/reason/impact, unchanged unrelated decisions, current links/examples |

Walter artwork is being rebuilt. The [cartoon southeast idle sample](../assets/source/players/walter-cartoon-se-idle-v3/SOURCE.md)
is a style/proportion reference; new top-down cardinal facings need review before
animation production. The earlier [missing four-facing source](../assets/source/players/walter-turnaround-v1/SOURCE.md)
remains an archival recovery record. Old Walter review URLs are retired.

## Document index

| Group | Document | Purpose |
| --- | --- | --- |
| Product | [PRD.md](product/PRD.md) | Requirements R01–R14, scope, and milestone gates |
| Product | [GAME_RULES.md](product/GAME_RULES.md) | Movement, maps, bombs, lives, upgrades, room admission, names, chat, and approved map selection/defaults/lock and RV scenery role |
| Product | [LOBBIES.md](product/LOBBIES.md) | Approved codes/allocation tuning, host/map controls, Los Pollos lobby, free walking/automatic RV boarding/departure timing, and manual recovery |
| Product | [POST_MATCH.md](product/POST_MATCH.md) | Results, returning opponents, replay access, and room cleanup |
| Technical | [ARCHITECTURE.md](technical/ARCHITECTURE.md) | Selected stack, planned code structure, boundaries, and setup tasks |
| Technical | [INTERFACES.md](technical/INTERFACES.md) | Contract entry point, module boundaries, validation/lifecycle, and integration review |
| Technical | [CONVENTIONS.md](technical/CONVENTIONS.md) | Approved envelope, identity, coordinates, and request/chat identifiers |
| Technical | [TIMING.md](technical/TIMING.md) | Approved clocks/input delivery/confirmation, stepping/catch-up, heartbeat, and browser clock alignment |
| Technical | [MATCH_SYNC.md](technical/MATCH_SYNC.md) | Approved publication/order/recovery and movement display |
| Technical | [MESSAGES.md](technical/MESSAGES.md) | Approved common responses, Proposed/Open payload/entity shapes, and illustrative JSON fixtures |
| Technical | [REPLAY.md](technical/REPLAY.md) | Rel3c capture/playback boundary, completeness, and Proposed compact capture/limits and partial playback |
| Technical | [CONTRACT_CHECKS.md](technical/CONTRACT_CHECKS.md) | Executable common formats, check evidence, and event-schema handoff |
| Technical | [ARENA_DISPLAY.md](technical/ARENA_DISPLAY.md) | Local placeholder arena, display boundaries, run/check instructions, and browser evidence |
| Technical | [MATCH_TIMER_DISPLAY.md](technical/MATCH_TIMER_DISPLAY.md) | Pure supplied-time calculation, Approved display round-up, formatting tests and authoritative-time/HUD/replay handoff |
| Technical | [MATCH_DISPLAY.md](technical/MATCH_DISPLAY.md) | Local A6 timer/results HUD, supplied finals, combined browser checks and authoritative integration handoff |
| Technical | [COMBAT_DISPLAY.md](technical/COMBAT_DISPLAY.md) | Supplied A6 combat display, original isolated evidence and combined font/Walter checks with integration limits |
| Technical | [KEYBOARD_INPUT.md](technical/KEYBOARD_INPUT.md) | Mock keyboard intentions, public input lifecycle, framework fix, checks, and session/rule handoffs |
| Technical | [CLIENT_FOUNDATION.md](technical/CLIENT_FOUNDATION.md) | Independent client prerequisites, section 2 evidence/dependencies, and session/capture handoff |
| Technical | [LOBBY_ADMISSION_CHECKS.md](technical/LOBBY_ADMISSION_CHECKS.md) | Implemented entry paths, protocol/client/server coverage, verification evidence, and limits |
| Technical | [MOVEMENT_CHECKS.md](technical/MOVEMENT_CHECKS.md) | C5 browser connection, movement hookup to Qasim's rules, evidence, and limits |
| Technical | [UI_CHECKS.md](technical/UI_CHECKS.md) | Entry/lobby/movement preview layout, browser interaction evidence and qualification limits |
| Planning | [PROJECT_PLAN.md](planning/PROJECT_PLAN.md) | Two-week tasks, Approved coding ownership, integration gates, and replay checks |
| Planning | [OPEN_DECISIONS.md](planning/OPEN_DECISIONS.md) | Decision checklist and shared status definitions |
| Technical | [FONT_INTEGRATION.md](technical/FONT_INTEGRATION.md) | Dated isolated font evidence and combined Walter/font validation with loading/fallback limits |
| Art | [FONT_ASSETS.md](art/FONT_ASSETS.md) | Preserved font originals, notices, manifests and preparation handoff |
| Art | [ASSETS.md](art/ASSETS.md) | Theme, sprite owners, approved export/animation and character-selection contracts, source records, and asset checklist |
| Art | [CHARACTER_REBUILD_REVIEW.md](art/CHARACTER_REBUILD_REVIEW.md) | Generated Jesse replacement candidate, opt-in arena preview, known gait issues, checks and pending style review |
| Art | [WALTER_SAMPLE_REVIEW.md](art/WALTER_SAMPLE_REVIEW.md) | Candidate reference, Walter preview links, provenance, checks and team review gate |
| Art | [WALTER_V2_REVIEW.md](art/WALTER_V2_REVIEW.md) | Separate opposing-gait candidate, preserved v1, runtime comparisons and re-review limits |
| Art | [WALTER_V3_REVIEW.md](art/WALTER_V3_REVIEW.md) | Six-frame candidate, metadata-based preview, legacy preservation, pose/cadence findings and production estimate |
| Art | [WALTER_V4_REVIEW.md](art/WALTER_V4_REVIEW.md) | Three-cell source refinement, preserved v1/v2/v3, native-motion comparison, new component checks and bounded re-review handoff |
| Art | [STYLE_GUIDE.md](art/STYLE_GUIDE.md) | Bombing Bad UI/art direction, palette, HUD, corrected generation prompts, and rendering constraints |

```text
docs/
├── README.md
├── product/
│   ├── PRD.md
│   ├── GAME_RULES.md
│   ├── LOBBIES.md
│   └── POST_MATCH.md
├── technical/
│   ├── ARCHITECTURE.md
│   ├── INTERFACES.md
│   ├── CONVENTIONS.md
│   ├── TIMING.md
│   ├── MATCH_SYNC.md
│   ├── MESSAGES.md
│   ├── REPLAY.md
│   ├── CONTRACT_CHECKS.md
│   ├── ARENA_DISPLAY.md
│   ├── KEYBOARD_INPUT.md
│   └── CLIENT_FOUNDATION.md
├── planning/
│   ├── PROJECT_PLAN.md
│   ├── OPEN_DECISIONS.md
│   └── MEETING_PREP.md        Local meeting notes; ignored by Git
└── art/
    ├── ASSETS.md
    └── STYLE_GUIDE.md
```

`planning/MEETING_PREP.md` is optional local meeting preparation and is not part
of a clean checkout. A future `planning/TEST_PLAN.md` will hold checks/results as
features arrive; that file has not been created.

Keep approved choices and pending recommendations in their subject document,
with explicit status. Update the checklist with a link to that source rather
than copying the full rule. Filenames describe subjects, not approval status.
The root [README](../README.md) covers project/setup status; root
[AGENTS.md](../AGENTS.md) contains development instructions.
