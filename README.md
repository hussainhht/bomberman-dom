# Bomberman DOM

A three-person project to build a multiplayer Bomberman-style DOM game using
[Rel3c](https://github.com/l3acler/Rel3c).

The project has a basic Node.js/TypeScript HTTP server, in-memory room management,
and seeded map generation for the game rules. There is no playable game, browser UI, WebSocket transport, or Rel3c dependency yet.
Start with the [draft PRD](PRD.md) for
requirements, acceptance conditions, open decisions, proposed ownership, and
milestone gates. Review it as a team before treating proposed decisions as agreed.

Install the development dependencies with `npm install`. Run `npm start` to start
the server on port 8080, or `npm run dev` to restart it when source files change.
`GET /health` returns the server health; room operations currently use the module
API rather than HTTP endpoints.

Run `npm test` for the [basic room checks](tests/server/rooms.test.ts): create a
room directly, add one or multiple players, remove a player, inspect stored state,
and reject a fifth player without changing the room. It also runs the
[map checks](tests/game/map.test.ts): grid size, fixed walls, seeded blocks, safe
corners, spawns, and an escape route from every corner. Run `npm run check` for
TypeScript validation. These checks do not verify browser or multiplayer synchronization.

Agent development instructions are in [AGENTS.md](AGENTS.md).

The [two-week project plan](PROJECT_PLAN.md) explains each person's tasks, how to
check them, artwork ownership, and the working game expected by each deadline.

The [draft architecture](docs/ARCHITECTURE.md) proposes the folder structure,
file ownership, how player actions reach the server, and the next essential documents.

The [game rules](docs/GAME_RULES.md) record the implemented map layout. The
[interfaces](docs/INTERFACES.md) record the shared ID, position, time, and message conventions.
