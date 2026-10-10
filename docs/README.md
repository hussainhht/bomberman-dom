# Project documentation

Start with the [requirements](product/PRD.md), then use the
[decision checklist](planning/OPEN_DECISIONS.md) to see what is approved, proposed,
provisional, or open. The [project plan](planning/PROJECT_PLAN.md) describes tasks,
proposed owners, dependencies, and completion checks. The game is not implemented yet.

| Group | Document | Purpose |
| --- | --- | --- |
| Product | [PRD.md](product/PRD.md) | Requirements R01–R14, scope, and milestone gates |
| Product | [GAME_RULES.md](product/GAME_RULES.md) | Movement, maps, bombs, lives, upgrades, room admission, names, chat, and approved map selection/defaults/lock and proposed RV role |
| Product | [LOBBIES.md](product/LOBBIES.md) | Approved codes, host/map controls, Los Pollos lobby, free walking/automatic RV boarding, and manual recovery; proposed exact departure timing |
| Product | [POST_MATCH.md](product/POST_MATCH.md) | Results, returning opponents, replay access, and room cleanup |
| Technical | [ARCHITECTURE.md](technical/ARCHITECTURE.md) | Selected stack, planned code structure, boundaries, and setup tasks |
| Technical | [INTERFACES.md](technical/INTERFACES.md) | Shared IDs, coordinates, messages, state, module boundaries, and replay contract |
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
│   └── INTERFACES.md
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
