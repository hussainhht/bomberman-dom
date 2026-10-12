# Project documentation

Start with the [requirements](product/PRD.md), then use the
[decision checklist](planning/OPEN_DECISIONS.md) to see what is approved, proposed,
provisional, or open. The [project plan](planning/PROJECT_PLAN.md) describes tasks,
proposed owners, dependencies, and completion checks. A minimal Rel3c/Vite browser
shell, common-contract helpers, connection UUID assignment, and nickname-entry
request sending, server nickname admission, and room membership updates exist;
public/private/code entry and a basic waiting view with admission deadlines now
exist; full lobby scene/clock display/game protocol remain pending. See the
[lobby admission check record](technical/LOBBY_ADMISSION_CHECKS.md). See the root
[startup instructions](../README.md#run-the-frontend-shell).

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
| Envelope/IDs/coordinate conventions | [CONVENTIONS.md](technical/CONVENTIONS.md) |
| Clock/input/simulation/heartbeat timing | [TIMING.md](technical/TIMING.md) |
| Publication/order/recovery and movement display | [MATCH_SYNC.md](technical/MATCH_SYNC.md) |
| Rel3c state and replay | [REPLAY.md](technical/REPLAY.md) |
| Artwork/export/selection | [ASSETS.md](art/ASSETS.md) |
| Palette/visual direction | [STYLE_GUIDE.md](art/STYLE_GUIDE.md) |

README, AGENTS, the checklist, and planning summaries point to these sources.
If they drift, correct the summary rather than changing the Approved behavior.
If two subject sources conflict, ask Bader before dependent implementation.
[MESSAGES.md](technical/MESSAGES.md) contains Proposed schemas/examples;
a valid fixture does not make its fields or event names Approved.

## Task reading map

After reading AGENTS, README, and PRD, read the relevant sources and the task's
entry in PROJECT_PLAN. Follow linked dependencies; no need to load every detailed
contract into the same context for an unrelated change.

| Task | Read these sources | Check completion with |
| --- | --- | --- |
| Setup/dependencies | ARCHITECTURE's [selected setup](technical/ARCHITECTURE.md#confirmed-technology-and-setup) and PROJECT_PLAN's [first setup task](planning/PROJECT_PLAN.md#first-setup-task) | Exact pins, public Rel3c entry, clean-checkout startup, Node 24 and browser qualification |
| Movement/bombs/map rules | GAME_RULES [movement](product/GAME_RULES.md#4-approved-movement-and-controls), [gameplay](product/GAME_RULES.md#5-approved-bombs-lives-upgrades-and-outcomes), and [map rules](product/GAME_RULES.md#7-approved-map-rules-and-layout-direction); CONVENTIONS and TIMING | Supplied-time/seed fixtures, safe corners, agreed collisions/outcome, then integration |
| Lobby/chat/rematches | LOBBIES, GAME_RULES [nickname/chat](product/GAME_RULES.md#8-nickname-and-chat-decisions), POST_MATCH, CONVENTIONS, and TIMING heartbeat | Admission/conflicts/countdown/transfer/departure with separate clients |
| Transport/event validation | INTERFACES [module boundary](technical/INTERFACES.md#6-how-the-server-calls-game-rules), CONVENTIONS, TIMING, MATCH_SYNC, MESSAGES, and CONTRACT_CHECKS | Approved schemas/fixtures, context/phase validation, apply-once order and recovery |
| Arena/HUD/input/artwork | STYLE_GUIDE, ASSETS [exports](art/ASSETS.md#7-approved-export-and-animation-contract)/[selection](art/ASSETS.md#8-approved-character-selection), coordinates/input timing, MATCH_SYNC movement display, and pinned public Rel3c guide | Readable whole-map DOM display, alignment/input/lifecycle, browser profiling |
| Replay/results | REPLAY, MATCH_SYNC, POST_MATCH, PROJECT_PLAN [replay checks](planning/PROJECT_PLAN.md#8-replay-scope-and-checks), and pinned public Rel3c APIs | Complete offline capture, correct state/outcome, watchable controls and bounded resources |
| Decision/document change | Checklist row and its subject source | Approver/date/reason/impact, unchanged unrelated decisions, current links/examples |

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
| Technical | [MESSAGES.md](technical/MESSAGES.md) | Proposed payload/entity shapes and illustrative JSON fixtures |
| Technical | [REPLAY.md](technical/REPLAY.md) | Rel3c capture/playback boundary, completeness, and Proposed compact capture/limits and partial playback |
| Technical | [CONTRACT_CHECKS.md](technical/CONTRACT_CHECKS.md) | Executable common formats, check evidence, and event-schema handoff |
| Technical | [LOBBY_ADMISSION_CHECKS.md](technical/LOBBY_ADMISSION_CHECKS.md) | Implemented entry paths, protocol/client/server coverage, verification evidence, and limits |
| Planning | [PROJECT_PLAN.md](planning/PROJECT_PLAN.md) | Two-week tasks, proposed ownership, integration gates, and replay checks |
| Planning | [OPEN_DECISIONS.md](planning/OPEN_DECISIONS.md) | Decision checklist and shared status definitions |
| Art | [ASSETS.md](art/ASSETS.md) | Theme, sprite owners, approved export/animation and character-selection contracts, source records, and asset checklist |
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
│   └── CONTRACT_CHECKS.md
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
