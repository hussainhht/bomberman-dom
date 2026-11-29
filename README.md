# Bombing Bad

A three-person Breaking Bad-themed multiplayer Bomberman-style browser game,
using [Rel3c](https://github.com/l3acler/Rel3c) and DOM rendering.

Bader selected smooth 2D sprites and a
[top-down view](docs/art/STYLE_GUIDE.md#approved-top-down-presentation--2026-10-29)
on 2026-10-29. Live, fixture and replay arenas now use a shared top-down placeholder grid;
[implementation and checks](docs/technical/TOP_DOWN_ARENA.md) record the working
sample dimensions and remaining visual/browser qualification. On 2026-10-30
Bader confirmed the generated smooth chibi look for **every asset**, including
characters/portraits, maps, lobby/RV, bombs/flames, pickups and UI. Follow the
[shared smooth direction](docs/art/STYLE_GUIDE.md#approved-smooth-art-direction-for-every-asset--2026-10-30)
and [asset checklist](docs/art/ASSETS.md). Walter's
[grounded breathing/blinking idle](docs/art/WALTER_IDLE_ANIMATION.md) is integrated; matching artwork
for the other groups, mixed-asset acceptance and browser/performance checks remain pending.

The default Rel3c client now provides nickname entry, Quick play, private lobby
creation, joining by code, a shared roster and chat. An experimental authoritative
match loop and replay components also exist, alongside the local arena/art
fixtures. Complete multiplayer, rules, browser and performance qualification and
final artwork remain pending. Decision approval does not mean verification.

The default lobby now has a [tile-based interactive Los Pollos world](docs/technical/INTERACTIVE_LOBBY.md),
real animated character sprites, server-owned walking/collision over `/ws`, and
shared-deadline RV boarding/departure into the existing real arena. Chat, room
codes/Copy, Host labels, countdown and Leave remain available. The layout is
provisional; the supplied [lobby asset pack](docs/technical/LOBBY_ASSET_INTEGRATION.md)
now replaces the prototype environment and RV with manifest-anchored PNG layers.
Full performance and cross-machine qualification
remain pending; the implementation record separates current checks from those gates.

The fullscreen lobby now has a 75/25 restaurant/forecourt composition: indoor
blue/red booths, dividers, cream tiles, a long service counter and a compact RV
bay. Its shared 20 × 10 lobby geometry supplies authoritative furniture collision
and exit routes; the separate preview and combat grids retain their dimensions.
The compact HUD, Host controls and acknowledged T/Enter/Escape chat are retained.
See the [restaurant redesign record](docs/technical/RESTAURANT_LOBBY.md) for files,
asset reuse, browser screenshots, performance measurements and remaining limits;
the [fullscreen record](docs/technical/FULLSCREEN_LOBBY.md) documents chat/focus ownership.

Open **http://127.0.0.1:5173/?client=lobby** to use the existing lobby interface and
choose a 15×15, 13×13, or 11×11 map before the countdown. This uses the same
`/ws` session as the multiplayer arena. When the server starts the match, the
browser shows the asset-backed arena and changes the URL to `/` without reloading
or losing room identity. The host can also choose the destination and room
visibility. The older movement-only preview is available at
**http://127.0.0.1:5173/?client=lobby-preview** and uses separate `/ws/lobby`
rooms. See the
[networking handoff](docs/technical/HUSSAIN_NETWORKING.md) and
[UI checks](docs/technical/UI_CHECKS.md) for the preview's earlier evidence.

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
[package.json](package.json). With Node 24.21.0 and npm 11.16.0 active, use PowerShell:

```powershell
node --version
npm --version
npm ci
```

In one terminal run `npm run dev:server`; in another run `npm run dev`.
Open **http://127.0.0.1:5173/?client=lobby** for the existing lobby entry and
room interface, now connected to the live arena session. Open
**http://127.0.0.1:5173/** for the arena client's other entry/lobby layout. Enter a nickname and
choose **Quick Play**, **Create Lobby**, or **Join Code**. Create Lobby starts a
private room; Quick Play assigns public rooms. Share the displayed six-letter
code to admit friends to the same room. The Host selects map size and destination
while waiting; the server locks both at countdown. Roster, Host and chat updates come from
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
The [Approved map sizes](docs/product/GAME_RULES.md#7-approved-map-rules-and-layout-direction)
are host-selectable 15×15, 13×13, and 11×11 including the border (Bader,
2026-11-07). The local fixture above remains 13×11; the live arena uses the
host-selected size. Browser fit and performance checks remain pending.
Both maps use their final [map pieces](docs/art/MAP_PIECES.md): matches and
replays select them from the map setting. Open
**http://127.0.0.1:5173/?fixture=arena&mapArt=desert_rv** or
**http://127.0.0.1:5173/?fixture=arena&mapArt=super_meth_lab** to preview one in
the arena fixture. Collision, seeded blocks and gameplay remain server-owned. The
live combat uses the host-selected size. The local fixture remains 13×11.
Native browser and performance qualification remain pending.
With a separate Playwright installation, `npm run test:browser:classic` checks
the preserved lobby interface, host map choices, and transition into the live arena.
See the [arena display record](docs/technical/ARENA_DISPLAY.md)
for the remaining fixture boundaries.

**Show combat samples** opens explicit step/reset examples for bombs, flames,
pickups, lives/protection and elimination. It works alongside the font and Walter
previews; Space remains a mock intention. See the [combat component and combined checks](docs/technical/COMBAT_DISPLAY.md#combined-main-workspace-integration--2026-10-16).
**Show match samples** opens supplied remaining-time, winner/draw and final-life
examples. **Next time** reaches zero and waits; result buttons select independent
final examples. See the [match display record](docs/technical/MATCH_DISPLAY.md).
Walter's old runtime and v1–v4 review sheets were removed from active use at
Bader's request on 2026-10-27. The newer
cartoon southeast idle sample
is a style/proportion reference. New
up/right/down/left idle samples
are prepared for top-down camera/style review before animation production. The earlier
[missing turnaround record](assets/source/players/walter-turnaround-v1/SOURCE.md)
remains an archival handoff. Walter now uses the
[animated smooth idle sheet](docs/art/WALTER_IDLE_ANIMATION.md) in live, fixture and replay
arena views. Preview each facing at
**http://127.0.0.1:5173/?art=walter-neckmask-v6&pose=idle&facing=down**
(change `facing` to `up`, `right`, `down` or `left`). The neck-mask v6 sheet has six breathing/blinking poses
per direction at 4× source density, plus continuous grounded upper-body motion.
Gus's original napkin/glasses idle promotion and complete walks
are recorded in the earlier package. His walk stays installed; the new parade-rest
set below replaces that eight-frame idle using the existing fixture/live/replay clocks; native browser/performance acceptance
remains pending. The other four characters have a new
[Gus-matched top-down walk review set](assets/source/players/roster-topdown-walk-v2/SOURCE.md).
The rebuilt walks are installed for all characters; Walter uses his new walk
during movement and keeps the selected breathing idle at rest. Jesse, Mike and
Hank initially received matching static neutral stands; Mike and Hank's unique idle behaviors
remain Open. Add `pose=walk` to the Walter preview URL to inspect its new walk.
A [standalone animated preview](http://127.0.0.1:5173/assets/review/walter-neckmask-idle-v6/down-large.webp) shows the front-facing idle loop. Recoverable old exports remain under
`assets/source/players/walter-retired-2026-10-27/`; old Walter review URLs are disabled.

The approved fonts are used by the fixture. Add **`typography=sample`** to
**http://127.0.0.1:5173/?fixture=arena&typography=sample** for static development
timer samples. See [font integration checks](docs/technical/FONT_INTEGRATION.md).

A [generated Jesse replacement candidate](docs/art/CHARACTER_REBUILD_REVIEW.md)
is available at **http://127.0.0.1:5173/?art=jesse-v1&pose=walk&facing=down**.
Its exported boxes/timing are checked; the walking source still repeats
anatomical phases and is not accepted final artwork. Normal roster assets are
preserved while sample-style feedback and gait correction remain pending.

Source edits reload through Vite; replaced app instances
are disposed before remounting. Vite proxies `/ws` and `/ws/lobby` to the Node backend on port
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

```powershell
$env:SERVER_PORT = "3001"
npm run dev:server
# Set the same SERVER_PORT in the frontend terminal, then:
$env:SERVER_PORT = "3001"
npm run dev
```

`SERVER_HOST` controls the backend bind address (default `127.0.0.1`); `SERVER_PORT`
also applies to `npm start` and the preview proxy. See the
[runtime configuration record](docs/technical/ARCHITECTURE.md#local-runtime-configuration)
for selected settings, scope, and verification.

Rel3c is installed from its Git repository at a full commit SHA through its
supported `Rel3c` entry. Exact pins, public API references, and setup
check evidence live in [ARCHITECTURE.md](docs/technical/ARCHITECTURE.md#frontend-framework-initialization).
`npm run check:dependencies` compares the installed Git revision with both project
manifests; check/build/dev/start run it automatically. If it reports stale
`node_modules`, run `npm ci`. Different Rel3c commits can all report version 0.1.0.
See the [replay performance investigation](reports/REPLAY_PERFORMANCE_FIX.md)
for the measured stale-install failure and reproduction commands.
The [Phase 2 performance report](reports/PERFORMANCE_PHASE_2.md) measures
the live arena, replay, and server timing with the corrected dependency.
The [Phase 3 stability report](reports/PHASE_3_STABILITY_REPORT.md) records the
server timing correction, replay workers, lobby fix, and qualification results.

With a separate Playwright installation and browser binaries, run the
[visual replay regression](tests/browser/replay.ts). It writes browser
screenshots and playback evidence to `test-results/replay-render/`.

```sh
npm run build
npm run test:browser:replay -- --mode=production --browser=chromium --map=desert_rv --length=short
```

Set `BROWSER_AUTOMATION_MODULE` to the absolute Playwright module path when it is
outside this project's module search path. Use `--mode=dev`, `--browser=firefox`,
`--map=super_meth_lab`, or `--length=full` for the other cases.

## Run the backend server

The startup commands above compose HTTP serving and the existing lobby/session
handlers on one transport. `npm run dev:server` watches the backend without
requiring a build; `npm start` serves the built frontend. Both provide `GET /health`
and `/ws`. The [room module](src/server/rooms.ts) handles room operations behind
the validated WebSocket boundary; there are no room HTTP endpoints. `tsx` runs
server/tests, Vite builds the browser code, and `npm run check` checks browser,
DOM-using client tests, and server projects separately.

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
the browser displays the existing movement integration board. The waiting view shows
the synchronized numeric countdown and server-accepted destination/visibility;
the current Host's controls follow the server phase. The Los Pollos/RV scene uses
provisional walking/layout and labelled artwork samples; final sprites, scene
review and current browser qualification remain pending.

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

Jesse's selected [restless idle and three fidgets](assets/source/players/jesse-idle-fidgets-v1/SOURCE.md)
are installed under `public/assets/players/jesse/`: weight shifts/toe taps,
beanie/collar tug, “Yo” hand flick and silver flip-phone check in four directions.
Fidgets play intermittently while idle and stop on movement/turning; visual and
native browser acceptance remain pending. Mike/Hank's unique idles remain Open.

Walter also has a [purity-check idle fidget](assets/source/players/walter-purity-idle-v1/SOURCE.md)
under `public/assets/players/walter_white/idle-purity.png`: flask/dropper, vapor
puff, three wrist circles, inspection/nod and stow in all four directions.
His selected breathing loop and walk are retained; the fidget stops on movement
or turning. Native visual/browser/performance acceptance remains pending.

Gus now uses [parade rest and three service fidgets](assets/source/players/gus-parade-idle-v2/SOURCE.md)
under `public/assets/players/gus/`: blue tie/nametag check, invisible-counter cloth
wipe/fold/stow, and the warm smile that vanishes on facing forward. Four-direction
animated previews and preserved earlier art are linked in the source record.
Movement interrupts a fidget. Native visual/browser/performance review is pending.

Gus's up/down idle views have a camera correction comparison
matching the elevated left/right reference; the top row is before and bottom
after, with columns up/right/down/left. Source records and pending native review
are in the [camera revision](assets/source/players/gus-parade-idle-v2/camera-match-v3/SOURCE.md).
