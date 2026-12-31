# Development guide

How to run, preview and check the project. To just play, see the
[README](../../README.md#quick-start-play-locally--lan). Start with the
[documentation index](../README.md), [AGENTS.md](../../AGENTS.md) and the
[decision checklist](../planning/OPEN_DECISIONS.md).

Application code, shared contracts and tests use strict TypeScript
([adoption decision](ARCHITECTURE.md#approved-typescript-adoption)). The client at
`/` is the only supported application
([client routing](ARCHITECTURE.md#approved-single-classic-client)).

Current screen records: [interactive lobby](INTERACTIVE_LOBBY.md),
[restaurant layout](RESTAURANT_LOBBY.md), [lobby art](LOBBY_ASSET_INTEGRATION.md),
[fullscreen lobby and chat](FULLSCREEN_LOBBY.md),
[fullscreen arena](FULLSCREEN_ARENA.md), [top-down arena](TOP_DOWN_ARENA.md)
and [in-game menu and pause](IN_GAME_MENU.md).

## Run the frontend shell

Use Git, Node.js from [.nvmrc](../../.nvmrc), and the npm version recorded in
[package.json](../../package.json). With Node 24.21.0 and npm 11.16.0 active, use PowerShell:

```powershell
node --version
npm --version
npm ci
```

In one terminal run `npm run dev:server`; in another run `npm run dev`.
Open **http://127.0.0.1:5173/** for Classic Entry. Enter a nickname and
choose **Quick Play**, **Create Lobby**, or **Join Code**. Create Lobby starts a
private room; Quick Play assigns public rooms. Friends join with the six-letter
code or the **Invite link** button. The Host selects map size and destination
while waiting; the server locks both at countdown. Roster, Host and chat updates come from
the server. The [lobby integration tests](../../tests/client/lobby-integration.test.ts)
exercise the real client connection/controller against the real server, including
private-room isolation, code admission, chat, rejection and departure. This does
not establish complete game or browser qualification.

## Preview pages and fixtures

Open **http://127.0.0.1:5173/?fixture=arena** for the local 13 × 11 placeholder
arena with two example players. **Show four players** adds a development
corner/crowd sample with Walter, Jesse, Hank, and Gus; **Show two players** restores
the original fixture. **Apply sample update** changes example positions/lives
(and clusters all four players in four-player mode);
**Reset sample** restores them. Click the arena and press **WASD/arrows** or
**Space** to see development mock intentions in the side panel. The text input
and mock context buttons exercise focus/reset behavior; keys do not move players
or place bombs. See the [keyboard fixture record](KEYBOARD_INPUT.md).
For this fixture alone, only `npm run dev` is needed.
Geometry/data are development examples, not production maps or wire schemas.
The [Approved map sizes](../product/GAME_RULES.md#7-approved-map-rules-and-layout-direction)
are host-selectable 15×15, 13×13, and 11×11 including the border (Bader,
2026-11-07). The local fixture above remains 13×11; the live arena uses the
host-selected size. Browser fit and performance checks remain pending.
Both maps use their final [map pieces](../art/MAP_PIECES.md): matches and
replays select them from the map setting. Open
**http://127.0.0.1:5173/?fixture=arena&mapArt=desert_rv** or
**http://127.0.0.1:5173/?fixture=arena&mapArt=super_meth_lab** to preview one in
the arena fixture. Collision, seeded blocks and gameplay remain server-owned. The
live combat uses the host-selected size. The local fixture remains 13×11.
Native browser and performance qualification remain pending.
With a separate Playwright installation, `npm run test:browser:classic` checks
the preserved lobby interface, host map choices, and transition into the live arena.
See the [arena display record](ARENA_DISPLAY.md)
for the remaining fixture boundaries.

**Show combat samples** opens explicit step/reset examples for bombs, flames,
pickups, lives/protection and elimination. It works alongside the font and Walter
previews; Space remains a mock intention. See the [combat component and combined checks](COMBAT_DISPLAY.md#combined-main-workspace-integration--2026-10-16).
**Show match samples** opens supplied remaining-time, winner/draw and final-life
examples. **Next time** reaches zero and waits; result buttons select independent
final examples. See the [match display record](MATCH_DISPLAY.md).
Walter uses the
[animated smooth idle sheet](../art/WALTER_IDLE_ANIMATION.md) in live, fixture and replay
arena views. Preview each facing at
**http://127.0.0.1:5173/?art=walter-neckmask-v6&pose=idle&facing=down**
(change `facing` to `up`, `right`, `down` or `left`; add `pose=walk` to inspect
the walk). A
[standalone animated preview](http://127.0.0.1:5173/assets/review/walter-neckmask-idle-v6/down-large.webp)
shows the front-facing idle loop. Old Walter review URLs are disabled; recoverable
old exports remain under `assets/source/players/walter-retired-2026-10-27/`.
The [missing turnaround record](../../assets/source/players/walter-turnaround-v1/SOURCE.md)
is an archival handoff.

The approved fonts are used by the fixture. Add **`typography=sample`** to
**http://127.0.0.1:5173/?fixture=arena&typography=sample** for static development
timer samples. See [font integration checks](FONT_INTEGRATION.md).

A [generated Jesse replacement candidate](../art/CHARACTER_REBUILD_REVIEW.md)
is available at **http://127.0.0.1:5173/?art=jesse-v1&pose=walk&facing=down**.
Its exported boxes/timing are checked; the walking source still repeats
anatomical phases and is not accepted final artwork.

## Character idle and walk art

The [top-down walk set](../../assets/source/players/roster-topdown-walk-v2/SOURCE.md)
is installed for all characters. Mike and Hank's unique idle behaviors remain
Open. Idle fidgets play intermittently and stop on movement or turning. Visual,
native browser and performance acceptance remain pending.

- Jesse: [restless idle and three fidgets](../../assets/source/players/jesse-idle-fidgets-v1/SOURCE.md)
  under `public/assets/players/jesse/`.
- Walter: [purity-check idle fidget](../../assets/source/players/walter-purity-idle-v1/SOURCE.md),
  `public/assets/players/walter_white/idle-purity.png`; breathing loop and walk retained.
- Gus: [parade rest and three service fidgets](../../assets/source/players/gus-parade-idle-v2/SOURCE.md)
  under `public/assets/players/gus/`, with an
  [up/down camera revision](../../assets/source/players/gus-parade-idle-v2/camera-match-v3/SOURCE.md).

## Effect images

The arena draws bombs, flames and the warning target from PNGs exported from
`assets/source/effects/*.svg` to `public/assets/effects/`. After editing a source,
regenerate them with a separate Playwright installation:

```powershell
$env:BROWSER_AUTOMATION_MODULE = "<absolute path to the Playwright module>"
node scripts/art/export-effects.mjs
```

`CHROME_EXECUTABLE` optionally selects the browser binary. See the
[board effect rules](COMBAT_DISPLAY.md#board-effects-in-the-live-arena).

## Build and checks

Source edits reload through Vite; replaced app instances are disposed before
remounting. Vite proxies `/ws` to the Node backend on port 3000. The backend
exposes `GET /health`. Stop both processes with Ctrl+C.

Full protocol and game qualification remain pending.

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
`npm run play` runs `npm run build` and then starts the server for the local
network (`--lan`).

## Environment variables

All three ports fail if occupied. Vite accepts `--port` overrides. No environment
file is loaded or needed.

| Variable | Meaning |
| --- | --- |
| `SERVER_HOST` | Backend bind address, default `127.0.0.1`. `--lan` (used by `npm run play`) defaults it to `0.0.0.0` |
| `SERVER_PORT` | Backend port, default 3000; also used by `npm start` and the preview proxy |
| `PORT` | Used when `SERVER_PORT` is unset, for hosting platforms |

To change the backend port, set `SERVER_PORT` on both development commands:

```powershell
$env:SERVER_PORT = "3001"
npm run dev:server
# Set the same SERVER_PORT in the frontend terminal, then:
$env:SERVER_PORT = "3001"
npm run dev
```

See the [runtime configuration record](ARCHITECTURE.md#local-runtime-configuration)
for selected settings, scope, and verification.

## Rel3c pin

Rel3c is installed from its Git repository at a full commit SHA through its
supported `Rel3c` entry. Exact pins, public API references, and setup
check evidence live in [ARCHITECTURE.md](ARCHITECTURE.md#frontend-framework-initialization).
`npm run check:dependencies` compares the installed Git revision with both project
manifests; check/build/dev/start run it automatically. If it reports stale
`node_modules`, run `npm ci`. Different Rel3c commits can all report version 0.1.0.
See the [replay performance investigation](../../reports/REPLAY_PERFORMANCE_FIX.md)
for the measured stale-install failure and reproduction commands.
The [Phase 2 performance report](../../reports/PERFORMANCE_PHASE_2.md) measures
the live arena, replay, and server timing with the corrected dependency.
The [Phase 3 stability report](../../reports/PHASE_3_STABILITY_REPORT.md) records the
server timing correction, replay workers, lobby fix, and qualification results.

## Compare two versions of the server

These scripts start their own servers on loopback and stop them again. Give them
a second checkout with its dependencies installed:

```sh
node --import tsx scripts/perf/express-differential.mjs <before> .
node --import tsx scripts/perf/express-load.mjs <before>,. 5 3 4,10,25,50 dist
node --expose-gc --import tsx scripts/perf/express-soak.mjs 15 . dist
```

The first replays the same requests and matches with supplied time and IDs, and
fails on any different byte or order, so it compares two checkouts whose rules are
the same. Since `cde7588` a joiner also receives the room's conversation so far, so a
comparison with an older commit differs exactly there. The second alternates both versions under
load while visitors keep loading the built page, and fails when a limit at the
top of the script is passed. Compared with `beb2931`, the version before Express, startup always fails by
about 0.35 s, so the command ends with an error. That is expected; look at the other rows. The third
repeats whole matches with four players, checks that no connection, room or timer is left, and fails if
memory keeps growing. `dist` also loads the built page, so run `npm run build` first. See the
[migration reports](../../reports/express-migration/13_FINAL_MIGRATION_REPORT.md).

## Browser tests

`package.json` lists `test:browser`, `test:browser:lobby`, `test:browser:classic`
and `test:browser:replay`. They need a separate Playwright installation and
browser binaries.

With a separate Playwright installation and browser binaries, run the
[visual replay regression](../../tests/browser/replay.ts). It writes browser
screenshots and playback evidence to `test-results/replay-render/`.

```sh
npm run build
npm run test:browser:replay -- --mode=production --browser=chromium --map=desert_rv --length=short
```

Set `BROWSER_AUTOMATION_MODULE` to the absolute Playwright module path when it is
outside this project's module search path. Use `--mode=dev`, `--browser=firefox`,
`--map=super_meth_lab`, or `--length=full` for the other cases.

`tests/browser/express-session.mjs` plays one complete session with four separate
players: lobby, chat, vote, match, results, replay, rematch and disconnect. It
starts its own server from the built page and checks that all four received the
same updates. Results go to `test-results/session-<engine>/`.

```sh
node --import tsx tests/browser/express-session.mjs --browser=firefox
```

## Run the backend server

`npm run dev:server` watches the backend without requiring a build; `npm start`
serves the built frontend. Both provide `GET /health` and `/ws`, and `tsx` runs
the server and tests. [Express](../../src/server/http/app.ts) answers ordinary
requests; the upgrade to `/ws` goes from the same Node server straight to
[`ws`](../../src/server/realtime/transport.ts). See the
[server module map](ARCHITECTURE.md#current-server-modules). `npm run check` checks browser, DOM-using client tests, and
server projects separately. The [orchestrator](../../src/server/orchestrator.ts) handles
room operations behind the validated WebSocket boundary. It assigns player
identity on admission and uses the connection to authorize room and match actions.
When a connection closes or stops answering heartbeats, it keeps the seat for a
while so the player can return.

Opening the page makes one live `/ws` connection for the session. Open the same
URL in separate browser sessions to play together. After a connection loss,
return to Classic Entry and click **Connect**.

Quick Play, Create Lobby and Join Code use the same `player:join` command and
confirmation path. Quick Play joins an eligible public room or creates one. A
rejected Join Code keeps the nickname and code drafts. Nickname conflicts are
local to the selected room. The server owns Host changes and deadlines; its
`game:start` opens the arena at the same URL on the same socket. Leave Lobby and
Leave Match (Leave Room on the ranking) return to Classic Entry. Play Again sends a rematch request. Watch
Replay opens the local recording.

The [live lobby integration tests](../../tests/client/lobby-integration.test.ts) and
[orchestrator tests](../../tests/server/orchestrator.test.ts) cover the active client
and server path. The [post-match policy](../product/POST_MATCH.md) describes
rematch admission, replay lifetime, and room cleanup.

After `npm ci`, the common-contract checks can also run on their own:

```sh
npx tsx --test tests/contracts/common.test.ts
```

See [CONTRACT_CHECKS.md](CONTRACT_CHECKS.md) for helper scope,
fixtures, check evidence, and the handoff for future approved event schemas.
