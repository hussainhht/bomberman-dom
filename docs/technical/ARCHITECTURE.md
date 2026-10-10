# Project structure and how the parts work together

**Decision status:** Mixed — Approved authority/conventions/technology;
Proposed folder/module ownership; Open pins/configuration/hosting.
**Implementation status:** Not started; verification pending.
Use the [decision status guide](../planning/OPEN_DECISIONS.md#decision-status-guide) for labels.

Server authority, core multiplayer conventions, and the technology
choices below are confirmed. Folder/module ownership remains proposed. The game
has not been scaffolded; dependencies, startup scripts, and version pins have not
been installed or verified. The planned tree reflects the selected JavaScript/Vite setup.

The [confirmed interface decisions](INTERFACES.md#2-confirmed-decisions-and-remaining-conventions)
record server-generated UUID player/room IDs, `x`/`y` axes, millisecond timers,
server authority, and `namespace:event` naming. Bader confirmed them to prevent
different implementations from depending on incompatible formats. Payloads,
coordinate units, and remaining protocol details are still drafts.

## Confirmed technology and setup

**Approved by Bader on 2026-10-09.** Bader confirmed that the assignment does not
restrict these libraries/tools; separate evaluator permission for `ws` or Vite
is not required. The lobby-rule clarification in GAME_RULES.md remains separate.

| Part | Selected decision | Reason / implementation follow-up |
| --- | --- | --- |
| Language | JavaScript with ES modules for browser, server, game rules, and shared definitions | One language across the three development tracks; agree actual module signatures in INTERFACES.md |
| Backend runtime | Node.js 24 LTS | Pin an exact patch version in `.nvmrc` and declare the supported runtime in `package.json` during setup |
| Transport | `ws` on the Node server; native `WebSocket` in browsers | Use direct WebSocket messages following the agreed conventions; `ws` stays out of the browser bundle |
| Frontend framework | Rel3c installed through npm from `https://github.com/l3acler/Rel3c`, pinned to a full Git commit SHA | Its current package identifier is `mini-framework`; use the supported package entry, not runtime internals or a sibling-checkout path |
| Browser tooling | Vite with vanilla JavaScript | Serve browser modules/assets during development and build the frontend; Rel3c owns UI lifecycle/state/DOM/events |
| Dependency installation | npm with committed `package-lock.json` | Select exact dependency versions during setup and use locked installation from clean checkouts |
| Rule/server tests | Node's built-in test runner | Test DOM-independent rules and room transitions; real browser/multiplayer checks remain required |
| Initial server/storage | One authoritative Node process; room/session handling separate from gameplay rules; rooms and matches in memory | Keeps initial operation simple; server restart loses active rooms/matches, with no server-side persistence planned |
| Development connection | Vite serves the browser app and proxies `/ws` to Node | Browser connections use the frontend origin; choose/document actual ports and configuration during setup |
| Deployment shape | Node serves the built frontend and `/ws` from one origin on a host supporting a continuously running process and WebSockets | Hosting provider is still open; deployment/setup has not been verified |

**Version and compatibility follow-up:** Choose and record the exact Node patch,
Rel3c commit, npm version, and dependency versions in the setup change. Inspect
that framework commit's public guide and exports before integration. The local
Rel3c guide currently reports Node 26 verification; qualify the selected Node 24
runtime and check the game in Chrome/Firefox rather than assuming compatibility.
Framework/dependency updates must be reviewed and adopted deliberately by updating
pins and running affected checks.

**Impact:** Setup can proceed with the selected tools. Move the planned HTML entry
to the repository root for Vite; keep runtime assets in `public/assets` and source
art outside it. No application or setup commands are made available by this
planning decision. The initial setup task and its planned acceptance checks are
in [PROJECT_PLAN.md](../planning/PROJECT_PLAN.md#first-setup-task).

## 1. Suggested folder structure

Documentation uses the grouped layout below; see the [documentation index](../README.md).
Application, dependency, asset, and test files remain planned until their tasks
start. The future TEST_PLAN.md is also planned, not an existing test record.

```text
bomberman-dom/
├── README.md                  How to set up and run the project
├── AGENTS.md                  Instructions for coding agents
├── .gitignore
├── package.json               ES modules, runtime/dependencies, actual scripts at setup
├── package-lock.json          Committed npm dependency lockfile at setup
├── .nvmrc                     Exact Node 24 patch version at setup
├── vite.config.js             Browser build and /ws development proxy at setup
├── index.html                 Vite HTML entry loading src/client/main.js
│
├── docs/
│   ├── README.md              Documentation index and reading guide
│   ├── product/
│   │   ├── PRD.md             Requirements, scope, and acceptance conditions
│   │   ├── GAME_RULES.md      Detailed gameplay and session rules
│   │   ├── LOBBIES.md         Public/private lobbies, codes, and host proposals
│   │   └── POST_MATCH.md      Results, rematches, replay access, and cleanup
│   ├── technical/
│   │   ├── ARCHITECTURE.md    This structure and the selected stack
│   │   └── INTERFACES.md      Messages, shared data, and module boundaries
│   ├── planning/
│   │   ├── PROJECT_PLAN.md    Owners, tasks, dates, and completion checks
│   │   ├── OPEN_DECISIONS.md  Decision status guide and checklist
│   │   ├── MEETING_PREP.md    Optional local notes; ignored by Git
│   │   └── TEST_PLAN.md       Planned checks/results; not created yet
│   └── art/
│       ├── ASSETS.md          Sprite checklist, sources, and credits
│       └── STYLE_GUIDE.md     Bombing Bad UI/art direction and generation prompts
│
├── public/                    Static files served by Vite and copied to the build
│   ├── styles/
│   └── assets/
│       ├── players/
│       ├── arena/
│       ├── bombs/
│       ├── explosions/
│       ├── powerups/
│       └── ui/
│
├── assets/
│   └── source/                Original downloaded/AI images and editable files
│
├── src/
│   ├── client/                Code running in each player's browser
│   │   ├── main.js            Start Rel3c and connect the application parts
│   │   ├── state/             Rel3c state and actions for game/UI updates
│   │   ├── screens/
│   │   │   ├── nickname.js    Name text box and Join button
│   │   │   ├── waiting.js     Joined players and shared countdown
│   │   │   ├── game.js        Playable match screen
│   │   │   ├── results.js     Winner and Watch replay button
│   │   │   └── replay.js      Replay screen
│   │   ├── components/
│   │   │   └── chat.js        Chat message list, text box, and Send button
│   │   ├── rendering/         Display map, players, bombs, and other game objects
│   │   ├── input/             Keyboard controls and lost-focus handling
│   │   ├── network/           Connect to server; send/receive messages
│   │   └── replay/            Recording, playback timing, and controls
│   │
│   ├── game/                  Game rules; no browser screens or sockets
│   │   ├── match.js           Create/advance a match and return its information
│   │   ├── map.js             Walls, random blocks, and safe starts
│   │   ├── movement.js        Movement and collisions
│   │   ├── bombs.js           Bomb placement/timing and flame spread
│   │   ├── players.js         Lives, recovery, and elimination
│   │   └── powerups.js        Random drops and upgrade effects
│   │
│   ├── server/                Connect players and run authoritative matches
│   │   ├── main.js            Start the server
│   │   ├── connections.js     WebSocket connections and assigned player IDs
│   │   ├── rooms.js           Player groups, waiting, and countdown
│   │   ├── chat.js            Deliver messages within each match
│   │   └── matches.js         Call game rules and send results to browsers
│   │
│   └── shared/                Small definitions used by more than one part
│       ├── messages.js        Message names and common validation definitions
│       └── constants.js       Agreed common values; no duplicate rule authority
│
└── tests/
    ├── game/                  Rule checks without a browser/server
    ├── server/                Connections, rooms, chat, and timer checks
    ├── client/                Screens, keyboard, rendering, and replay checks
    ├── fixtures/              Small example maps, players, and messages
    └── helpers/               Temporary replacements used by development/tests
```

Create files when their task starts, rather than filling every folder with empty
files. Keep fixtures/helpers small. Generated build/test output is excluded by
the root .gitignore. Commit original assets, runtime sprites, source code,
documentation, and the chosen dependency lockfile.

This architecture document, [ASSETS.md](../art/ASSETS.md), and the draft
[INTERFACES.md](INTERFACES.md) exist under docs. [GAME_RULES.md](../product/GAME_RULES.md)
now records the selected provisional lobby policy; other gameplay rules remain
open except the bomb/life/upgrade/outcome and active-match departure rules
[approved on 2026-10-10](../product/GAME_RULES.md#5-approved-bombs-lives-upgrades-and-outcomes).
Movement/controls are also [approved](../product/GAME_RULES.md#4-approved-movement-and-controls);
[shared map rules and distinct layout directions](../product/GAME_RULES.md#7-approved-map-rules-and-layout-direction)
are approved too; exact wall layouts and remaining interface choices remain open.
[Room assignment and full-room behavior](../product/GAME_RULES.md#6-approved-room-assignment-and-full-room-behavior)
were approved on 2026-10-10; implementation and verification remain pending.
[Lobby discovery and codes](../product/LOBBIES.md) extend automatic assignment to
public Quick play and add server-controlled code joins for public/private
rooms. Every lobby shows a six-letter code; rematches get new codes and invite
links are deferred. Lookup/visibility payloads remain to be agreed.

The approved lobby is Los Pollos Hermanos. The current host chooses the map,
characters board the RV, it drives off, then the server initializes arena spawns;
see [LOBBIES.md](../product/LOBBIES.md#approved-los-pollos-hermanos-lobby-and-rv-departure).
Free lobby movement followed by automatic boarding is Approved; exact departure
timing remains Proposed. Agree the room/input
schemas before integration; keep cosmetic motion separate from authoritative
simulation and use the shared Rel3c lifecycle for the view transition.
`docs/planning/TEST_PLAN.md` remains a recommendation to prepare as features arrive.

## 2. Who owns each part

| Owner            | Main files/folders                                                                                             |
| ---------------- | -------------------------------------------------------------------------------------------------------------- |
| Bader (Player 1)  | Client startup/state coordination, game/results/replay screens, rendering, input, replay; public/assets/players and character originals |
| Qasim (Player 2) | Game rules in src/game and their tests; public/assets/bombs, explosions, powerups, ui, and their originals |
| Hussain (Player 3) | Server, client/network, nickname/waiting screens, chat component, connection/room tests; public/assets/arena and map originals |
| Shared agreement | src/shared, message/data examples, root setup, and interfaces between modules                                  |

Bader coordinates the shared state/action definitions. Hussain's screen modules
use the agreed Rel3c actions/context instead of creating a competing app lifecycle.
Coordinate changes to shared setup/definitions so two people do not silently
change the same interface differently.

The asset split is confirmed for the Breaking Bad theme. Each person prepares
their images and source records; Bader coordinates style and game-view integration.
Hussain's arena artwork is separate from Qasim's map-generation rules. Keep
originals in matching category folders under assets/source to avoid shared-file
conflicts. All three maintain their sections of docs/art/ASSETS.md.

The confirmed brief covers five characters, super meth lab and desert-with-cooking-RV
map settings, and the three themed pickups. Keep character identity separate from
player identity; the match still has 2–4 participants. Agree map identifiers,
layouts, selection/rotation, and selection request/update schemas before extending
message examples. Follow the approved ASSETS.md section 8 character assignment
rules. Include the chosen map and character appearances in initial match data
so live display and replay use the same assets. Lily of the Valley, the Fulminated
Mercury replacement bomb-pickup idea, Ricin as a poison power-up, and a methylamine
barrel obstacle are future considerations only; none has a planned module or message.

## 3. How a player action travels through the game

Example: a player presses a key to place a bomb.

1. Bader's input code recognizes the key and asks the connection code to send a request.
2. Hussain's connection code sends the request over WebSocket.
3. The server identifies the player and validates the request, then calls Qasim's rules.
4. Qasim's rules decide whether the bomb is allowed and update the match.
5. Hussain sends the updated match information to every connected player.
6. Bader applies the received information through Rel3c and displays the bomb.

The backend is one Node application with separate connection and game-rule modules.
The server decides positions, bombs, damage, power-ups, and outcomes. Browser
display/interpolation affects appearance, not authoritative results.

## 4. Rules that keep the structure manageable

- Game-rule code does not import browser UI or socket code. It accepts supplied
  inputs/time and returns information that can be tested independently.
- Server code calls the game rules. It does not duplicate collision or damage logic.
- Client code sends requests and displays results. It does not declare authoritative
  lives, pickups, or victories.
- Shared definitions contain small data/message conventions rather than UI,
  sockets, or a second copy of the game rules.
- Install Rel3c through npm from its Git repository at an exact commit and import
  the supported `mini-framework` package entry. A sibling checkout can be a local
  reference but cannot be the portable dependency. Record the chosen SHA at setup.
- Runtime sprite files are served from public/assets. Originals are kept outside
  the publicly served asset folder. Each asset owner maintains their category and
  source records in docs/art/ASSETS.md, following the visual brief in
  [STYLE_GUIDE.md](../art/STYLE_GUIDE.md).
- Replay uses recorded match updates in a separate view. It can reuse rendering,
  while playback controls remain outside the read-only replay app.
- Use the root `index.html` as Vite's entry and `public/` for static assets.
  Vite serves browser source modules during development and builds them for
  production; the Node deployment serves the built output. Exclude generated
  `dist/` output from version control and verify both development and built startup.
- Document the real startup commands, ports, and environment variables in README
  when setup exists. Add a shareable .env.example only for settings actually needed.

## 5. Essential next documents

| Document      | What to put in it                                                                                                                                                     | Owner / timing                                                                                          |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| [INTERFACES.md](INTERFACES.md) | Example movement/bomb/chat messages; joined-player and match-update data; IDs/coordinates/time units; how the server calls the game rules; error and cleanup behavior | Draft created for review; all three agree on Day 1; Bader maintains it, Qasim and Hussain supply examples |
| [GAME_RULES.md](../product/GAME_RULES.md) | Selected provisional lobby policy, approved movement/controls, bomb/life/upgrade/outcome/departure rules, room assignment/admission, shared map rules, and planned checks; record remaining decisions as agreed | Bader approved sections 4–7 on 2026-10-10; Qasim maintains gameplay and Hussain contributes sessions under the proposed coding split; evaluator clarification remains pending for lobby timing |
| [ASSETS.md](../art/ASSETS.md) | Confirmed Breaking Bad theme, shared style decisions, sprite owners/checklist, sizes/states, file paths, sources/credits or AI records, and status | Created; each owner maintains their groups, Bader coordinates; samples Day 4, required files Day 7 |
| [STYLE_GUIDE.md](../art/STYLE_GUIDE.md) | Bombing Bad industrial pixel-art palette, isometric DOM presentation, top HUD, corrected pickup mapping, and generation prompts | Bader supplied direction on 2026-10-10; all three review references, sample integration, dimensions, and performance before full production |
| `docs/planning/TEST_PLAN.md` (planned) | Map PRD requirements and replay scope to manual/automated checks; record browsers/machines, four-player tests, performance evidence, failures, and fixes | Each person adds checks as features arrive; use it together on Days 11–12 |

Keep these short and useful. PRD remains the product requirement reference;
PROJECT_PLAN remains the task/date reference; README remains the setup reference.
Record decisions/reasons in the relevant document rather than repeating the same
rule in several places. A separate contribution guide or decision-log folder can
wait until there is enough material to justify it.
