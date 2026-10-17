# Bombing Bad

A three-person Breaking Bad-themed multiplayer Bomberman-style browser game,
using [Rel3c](https://github.com/l3acler/Rel3c) and DOM rendering.

The default Rel3c client now provides nickname entry, Quick play, private lobby
creation, joining by code, a shared roster and chat. An experimental authoritative
match loop and replay components also exist, alongside the local arena/art
fixtures. Complete multiplayer, rules, browser and performance qualification and
final artwork remain pending. Decision approval does not mean verification.

TypeScript with strict checking is now the Approved language for application
code, shared contracts, and tests. Existing source and startup have been migrated;
`npm run check` checks browser and server code separately. See the [adoption decision and migration task](docs/technical/ARCHITECTURE.md#approved-typescript-adoption).
The commands below describe the current implementation.

Start with the [documentation index and task reading map](docs/README.md).
Read [AGENTS.md](AGENTS.md) for development instructions and the
[decision checklist](docs/planning/OPEN_DECISIONS.md) for current approvals/open work.

| Need | Source |
| --- | --- |
| Requirements and acceptance R01–R14 | [PRD.md](docs/product/PRD.md) |
| Gameplay, map, nickname, and chat policies | [GAME_RULES.md](docs/product/GAME_RULES.md) |
| Entry, host controls, lobby, and manual recovery | [LOBBIES.md](docs/product/LOBBIES.md) |
| Results, rematches, and local replay lifetime | [POST_MATCH.md](docs/product/POST_MATCH.md) |
| Selected stack, setup tasks, and Approved coding ownership | [ARCHITECTURE.md](docs/technical/ARCHITECTURE.md) |
| Common formats, timing, synchronization, messages, and replay | [INTERFACES.md](docs/technical/INTERFACES.md) |
| Tasks, dependencies, milestone gates, and reviewers | [PROJECT_PLAN.md](docs/planning/PROJECT_PLAN.md) |
| Artwork owners, export contract, and source records | [ASSETS.md](docs/art/ASSETS.md) |
| Visual reference, palette, HUD, and DOM presentation | [STYLE_GUIDE.md](docs/art/STYLE_GUIDE.md) |

## Run the frontend shell

Use Git, Node.js from [.nvmrc](.nvmrc), and the npm version recorded in
[package.json](package.json). With nvm installed:

```sh
nvm install
nvm use
npm install --global npm@11.16.0
npm ci
```

In one terminal run `npm run dev:server`; in another run `npm run dev`.
Open **http://127.0.0.1:5173/** for the live entry screen. Enter a nickname and
choose **Quick Play**, **Create Lobby**, or **Join Code**. Create Lobby starts a
private room; Quick Play assigns public rooms. Share the displayed six-letter
code to admit friends to the same room. Roster, Host and chat updates come from
the server. The [lobby integration tests](tests/client/lobby-integration.test.ts)
exercise the real client connection/controller against the real server, including
private-room isolation, code admission, chat, rejection and departure. This does
not establish complete game or browser qualification.

Open **http://127.0.0.1:5173/?fixture=arena** for the local 13 × 11 placeholder
arena with two example players. **Show four players** adds a development
corner/crowd sample with Walter, Jesse, Hank, and Gus; **Show two players** restores
the original fixture. **Apply sample update** changes example positions/lives
(and clusters all four players in four-player mode);
**Reset sample** restores them. Click the arena and press **WASD/arrows** or
**Space** to see development mock intentions in the side panel. The text input
and mock context buttons exercise focus/reset behavior; keys do not move players
or place bombs. See the [keyboard fixture record](docs/technical/KEYBOARD_INPUT.md).
For this fixture alone, only `npm run dev` is needed.
Geometry/data are development examples, not production maps or wire schemas.
See the [arena display record](docs/technical/ARENA_DISPLAY.md) for boundaries and checks.
**Show combat samples** opens explicit step/reset examples for bombs, flames,
pickups, lives/protection and elimination. It works alongside the font and Walter
previews; Space remains a mock intention. See the [combat component and combined checks](docs/technical/COMBAT_DISPLAY.md#combined-main-workspace-integration--2026-10-16).
**Show match samples** opens supplied remaining-time, winner/draw and final-life
examples. **Next time** reaches zero and waits; result buttons select independent
final examples. See the [match display record](docs/technical/MATCH_DISPLAY.md).
An opt-in [Walter/reference review](docs/art/WALTER_SAMPLE_REVIEW.md) is available
at **http://127.0.0.1:5173/?art=walter-v1&pose=walk&facing=down**. It animates
one candidate sprite in place; it is not approved final artwork or gameplay.
Compare the separate [Walter v2 gait candidate](docs/art/WALTER_V2_REVIEW.md)
at **http://127.0.0.1:5173/?art=walter-v2&pose=walk&facing=down**; v1 remains available.
The [six-frame Walter v3 candidate](docs/art/WALTER_V3_REVIEW.md) is at
**http://127.0.0.1:5173/?art=walter-v3&pose=walk&facing=down**. It preserves both
older previews; source gait polish and team review remain pending.
The bounded [Walter v4 pose candidate](docs/art/WALTER_V4_REVIEW.md) is at
**http://127.0.0.1:5173/?art=walter-v4&pose=walk&facing=down**; it changes only
three frame-4 cells and retains unresolved visual findings for independent review.
The approved fonts are now used by this fixture. Add **`typography=sample`** to
any preview URL to show two fixed development timer samples, for example
**http://127.0.0.1:5196/?art=walter-v4&pose=walk&facing=down&typography=sample**
when using the combined-review server. These are static typography examples,
not a match clock. See [combined font/art checks](docs/technical/FONT_INTEGRATION.md#combined-arena-validation--2026-10-16).

Source edits reload through Vite; replaced app instances
are disposed before remounting. Vite proxies `/ws` to the Node backend on port
3000. The backend exposes `GET /health`. Stop both processes with Ctrl+C.
Lobby and experimental match dispatch are implemented; full protocol and game qualification remain pending.

```sh
npm run check
npm test
npm run build
npm start
```

After stopping the development backend, open **http://127.0.0.1:3000/** for the
built frontend and `/ws` served by Node from one origin. `npm start` requires a
build and closes HTTP/WebSocket resources on Ctrl+C or SIGTERM. Tests include
local socket checks and require permission to bind loopback ports.

`npm run preview` optionally checks the build on **http://127.0.0.1:4173/**;
its `/ws` proxy needs a running backend. Hosting/deployment remain undecided.
All three ports fail if occupied. Vite accepts `--port` overrides. No environment
file is loaded or needed. To change the backend port, set `SERVER_PORT` on both
development commands, for example:

```sh
SERVER_PORT=3001 npm run dev:server
SERVER_PORT=3001 npm run dev
```

`SERVER_HOST` controls the backend bind address (default `127.0.0.1`); `SERVER_PORT`
also applies to `npm start` and the preview proxy. See the
[runtime configuration record](docs/technical/ARCHITECTURE.md#local-runtime-configuration)
for selected settings, scope, and verification.

Rel3c is installed from its Git repository at a full commit SHA through its
supported `Rel3c` entry. Exact pins, public API references, and setup
check evidence live in [ARCHITECTURE.md](docs/technical/ARCHITECTURE.md#frontend-framework-initialization).

After `npm ci`, the common-contract checks can also run on their own:

```sh
npx tsx --test tests/contracts/common.test.ts
```

See [CONTRACT_CHECKS.md](docs/technical/CONTRACT_CHECKS.md) for helper scope,
fixtures, check evidence, and the handoff for future approved event schemas.
