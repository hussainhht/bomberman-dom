# Bombing Bad

A three-person Breaking Bad-themed multiplayer Bomberman-style browser game,
using [Rel3c](https://github.com/l3acler/Rel3c) and DOM rendering.

The game is not implemented yet. A minimal Rel3c browser shell, standalone
common-contract helpers, and a Node HTTP/WebSocket server with a Vite proxy and
in-memory room management exist. The running server attaches the WebSocket
factory at `/ws` and the browser opens one connection, receives its
server-generated UUID, and logs it during development. A Rel3c entry screen supports public Quick play, private lobby creation, and
joining a public/private lobby by its six-letter code. The basic waiting view shows
the authoritative code, visibility, Host, roster/count and phase. Server admission
processes provisional wait/countdown deadlines. Room chat now has an authoritative
message list, Send/Enter input, bounded joining history, validation and rate limits;
see the [C3 checks](docs/technical/CHAT_CHECKS.md). Gameplay, the full lobby scene,
and artwork remain pending. The waiting page includes the numeric countdown,
Host label/transfer, and host-only map/visibility controls. The lobby message
shapes are user-authorized stand-ins, not Approved schemas (see the
[message record](docs/technical/MESSAGES.md)). Decision approval does not mean
implementation or verification.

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
Open **http://127.0.0.1:5173/**. The page uses the existing Rel3c app to show
controlled nickname/code inputs, Quick play, Create lobby, Join by code, and
feedback. Source edits reload through Vite; replaced app instances are disposed
before remounting. Vite proxies `/ws` to the Node backend on port 8080. The
backend exposes `GET /health`. Stop both processes with Ctrl+C. Only lobby
admission, host map/visibility controls, room chat and Leave are dispatched; gameplay events are not.

```sh
npm run check
npm test
npm run build
npm run preview
```

`npm run preview` checks the build on **http://127.0.0.1:4173/**; its `/ws` proxy
needs a running backend on port 8080. The current backend does not serve the built
frontend: the production Node server that serves it is not implemented yet. Tests
include local socket checks and require permission to bind loopback ports.
Hosting/deployment remain undecided. Both Vite ports fail if occupied; override
with `npm run dev -- --port 5174` or `npm run preview -- --port 4174`. No
environment file is loaded or needed.

The backend port is fixed at 8080 in [config.ts](src/server/config.ts). The
Approved [runtime configuration](docs/technical/ARCHITECTURE.md#local-runtime-configuration)
(`SERVER_HOST`/`SERVER_PORT`, default port 3000, Node serving the built frontend)
is not implemented by the current backend.

Rel3c is installed from its Git repository at a full commit SHA through its
supported `Rel3c` entry. Exact pins, public API references, and setup
check evidence live in [ARCHITECTURE.md](docs/technical/ARCHITECTURE.md#frontend-framework-initialization).

## Run the backend server

After `npm ci`, run `npm start` to start the HTTP server on port 8080, or
`npm run dev:server` to restart it when source files change. `GET /health`
returns the server health; room operations currently use the module API
([rooms.ts](src/server/rooms.ts)) rather than HTTP endpoints. All source, test,
and configuration files are TypeScript: `tsx` runs the server and tests, Vite
compiles the browser code, and `npm run check` runs the browser and server
TypeScript type checks.

To see a WebSocket connection, run `npm run dev:server` and `npm run dev` in separate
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

With the backend running, enter a nickname and choose **Quick play**, **Create
lobby**, or enter a code and choose **Join by code**. Enter in the nickname form
runs Quick play; Enter in the code form targets that code. Blank nicknames send
nothing. Quick play keeps the existing `player:join`; private creation and code
joining reuse the same socket/counter and the existing acknowledgement/error/update
mechanisms. The server chooses the oldest eligible public room, or creates one.
Private rooms stay out of Quick play. Explicit code failures keep both drafts and
never route to another room. Nickname conflicts remain local to the selected room.

Successful admission displays the waiting lobby from `room:update`: a "Waiting for
players" heading, `Players n / 4`, every member's nickname as text with a Host badge
on the current Host and `Waiting...` for open seats, plus code/Copy code, visibility
and phase. Leave closes the session;
**Connect** explicitly opens a fresh connection while preserving drafts. No
automatic reconnect is added. Initial/transfer Host and due admission deadlines
are server-owned. Countdown expiry closes admission and marks the room playing;
the browser explains that gameplay is still pending. The basic waiting view shows
the synchronized numeric countdown and server-accepted destination/visibility;
the current Host's controls follow the server phase. The full Los Pollos scene
remains pending.

Exact [lobby messages](docs/technical/MESSAGES.md#implemented-lobby-entry-paths),
[implementation/check evidence](docs/technical/LOBBY_ADMISSION_CHECKS.md), and
remaining limits are recorded in the documentation. Existing Join/Leave and
room-membership checks continue alongside the new lobby/code tests.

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
