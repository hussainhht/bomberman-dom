# Bombing Bad

A three-person Breaking Bad-themed multiplayer Bomberman-style browser game,
using [Rel3c](https://github.com/l3acler/Rel3c) and DOM rendering.

The game is not implemented yet. A minimal Rel3c browser shell, standalone
common-contract helpers, a WebSocket server factory, and a basic Node.js/TypeScript
HTTP server with in-memory room management exist. The running server does not yet
use the WebSocket factory; gameplay and artwork remain pending. Decision approval
does not mean implementation or verification.
The game is not implemented yet. A minimal Rel3c browser shell and standalone
common-contract helpers exist. The server, WebSocket integration, gameplay, and
artwork remain pending. Decision approval does not mean implementation or verification.

Start with the [documentation index and task reading map](docs/README.md).
Read [AGENTS.md](AGENTS.md) for development instructions and the
[decision checklist](docs/planning/OPEN_DECISIONS.md) for current approvals/open work.

| Need | Source |
| --- | --- |
| Requirements and acceptance R01–R14 | [PRD.md](docs/product/PRD.md) |
| Gameplay, map, nickname, and chat policies | [GAME_RULES.md](docs/product/GAME_RULES.md) |
| Entry, host controls, lobby, and manual recovery | [LOBBIES.md](docs/product/LOBBIES.md) |
| Results, rematches, and local replay lifetime | [POST_MATCH.md](docs/product/POST_MATCH.md) |
| Selected stack, setup tasks, and proposed module ownership | [ARCHITECTURE.md](docs/technical/ARCHITECTURE.md) |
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
npm run dev
```

Open **http://127.0.0.1:5173/**. The minimal page imports `createApp` from `Rel3c`
and mounts a DOM view. Source edits reload through Vite; replaced app instances
are disposed before remounting. Stop the server with Ctrl+C.

```sh
npm test
npm run build
npm run preview
```

Preview the built frontend at **http://127.0.0.1:4173/**. Preview is a local build
check; the production Node server and `/ws` proxy are not implemented yet. Both
ports fail visibly if occupied; override with `npm run dev -- --port 5174` or
`npm run preview -- --port 4174`. No environment file is needed for this shell.

Rel3c is installed from its Git repository at a full commit SHA through its
supported `Rel3c` entry. Exact pins, public API references, and setup
check evidence live in [ARCHITECTURE.md](docs/technical/ARCHITECTURE.md#frontend-framework-initialization).

## Run the backend server

After `npm ci`, run `npm start` to start the HTTP server on port 8080, or
`npm run dev:server` to restart it when source files change. `GET /health`
returns the server health; room operations currently use the module API
([rooms.ts](src/server/rooms.ts)) rather than HTTP endpoints. The server is
written in TypeScript and run with `tsx`; run `npm run check` for TypeScript
validation.

The [room checks](tests/server/rooms.test.ts) create a room directly, add one or
several players, remove a player, inspect stored state, and reject a fifth player
without changing the room. These checks do not verify browser or multiplayer
synchronization.

The standalone common-contract checks can also run without installed dependencies:

```sh
node --test tests/contracts/common.test.mjs
```

See [CONTRACT_CHECKS.md](docs/technical/CONTRACT_CHECKS.md) for helper scope,
fixtures, check evidence, and the handoff for future approved event schemas.
