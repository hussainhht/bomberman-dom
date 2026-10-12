# Bombing Bad

A three-person Breaking Bad-themed multiplayer Bomberman-style browser game,
using [Rel3c](https://github.com/l3acler/Rel3c) and DOM rendering.

The game is not implemented yet. A minimal Rel3c browser shell, standalone
common-contract helpers, a WebSocket server factory, and a basic Node.js/TypeScript
HTTP server with in-memory room management exist. The running server attaches the
WebSocket factory at `/ws` and the browser opens one connection, receives its
server-generated UUID, and logs it during development. A Rel3c nickname screen
can join an in-memory waiting room with server nickname validation and room-scoped
membership updates. Waiting UI, countdowns, gameplay, and artwork remain pending.
Decision approval does not mean
implementation or verification.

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

Open **http://127.0.0.1:5173/**. The page uses the existing Rel3c app to show a
controlled nickname input, Join button, and feedback. Source edits reload through
Vite; replaced app instances
are disposed before remounting. Stop the server with Ctrl+C.

```sh
npm test
npm run build
npm run preview
```

Preview the built frontend at **http://127.0.0.1:4173/**. Preview is a local build
check that proxies `/ws` to the Node server on port 8080; the production Node server
that serves the built frontend is not implemented yet. Both
ports fail visibly if occupied; override with `npm run dev -- --port 5174` or
`npm run preview -- --port 4174`. No environment file is needed for this shell.

Rel3c is installed from its Git repository at a full commit SHA through its
supported `Rel3c` entry. Exact pins, public API references, and setup
check evidence live in [ARCHITECTURE.md](docs/technical/ARCHITECTURE.md#frontend-framework-initialization).

## Run the backend server

After `npm ci`, run `npm start` to start the HTTP server on port 8080, or
`npm run dev:server` to restart it when source files change. `GET /health`
returns the server health; room operations currently use the module API
([rooms.ts](src/server/rooms.ts)) rather than HTTP endpoints. All source, test,
and configuration files are TypeScript: `tsx` runs the server and tests, Vite
compiles the browser code, and `npm run check` runs the TypeScript type check.

To see a WebSocket connection, run `npm start` and `npm run dev` in separate
terminals and open **http://127.0.0.1:5173/**. Vite forwards `/ws` to the Node server,
whose terminal prints `[ws] connected: #1 (...)` and `[ws] disconnected: #1 (...)`;
the number only labels log lines and is not a player ID. The development browser
console prints `[ws] connected`, `[ws] connection error`, and `[ws] disconnected`.
After connection, the development console also prints `[ws] playerId = <uuid>`.
The server first sends the connection assignment
[`player:connected`](docs/technical/MESSAGES.md#connection-identity-assignment).
Its registry contains `{ playerId, socket }` records separate from rooms/gameplay;
close removes room membership and the record and clears the browser's retained IDs. Open two separate
browser sessions to see different IDs. The browser does not reconnect
automatically; recovery is manual by Approved policy.

With the backend running, enter a nickname and press Join (or Enter). Blank or
whitespace-only drafts show feedback and send nothing; a nonblank draft sends
one [`player:join` request](docs/technical/MESSAGES.md#implemented-nickname-entry-request)
on the existing socket. The draft remains visible on validation/send failure.
The server validates/normalizes the nickname and selects the oldest waiting room
with a free slot, or creates one. It calls the existing `addPlayer()` with the
connection's UUID, then sends `player:joined` followed by `room:update` to room
members. Names are unique within the selected room; conflicts preserve the draft
and do not reroute. Full rooms are skipped by Quick Play. Explicit `player:leave`
and socket close remove membership, publish the remaining roster, and delete an
empty waiting room. The nickname screen displays success/failure feedback; a
waiting screen and timers are excluded from this slice.

Exact messages and limitations are recorded in
[MESSAGES.md](docs/technical/MESSAGES.md#implemented-room-membership-messages);
automated and browser evidence is in
[ARCHITECTURE.md](docs/technical/ARCHITECTURE.md#server-join-and-room-updates-check).

The [room checks](tests/server/rooms.test.ts) create a room directly, add one or
several players, remove a player, inspect stored state, and reject a fifth player
without changing the room. The [join integration checks](tests/server/join.test.ts)
also exercise real sockets, room isolation, repeated joins, and departure cleanup.

After `npm ci`, the common-contract checks can also run on their own:

```sh
npx tsx --test tests/contracts/common.test.ts
```

See [CONTRACT_CHECKS.md](docs/technical/CONTRACT_CHECKS.md) for helper scope,
fixtures, check evidence, and the handoff for future approved event schemas.
