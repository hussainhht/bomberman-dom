# Project structure and how the parts work together

**Status:** Proposal for the first meeting. The folders/files below are planned;
the game has not been scaffolded. The tree uses JavaScript filenames to illustrate
the structure. Confirm the backend language and setup before creating server files.

## 1. Suggested folder structure

```text
bomberman-dom/
├── README.md                  How to set up and run the project
├── AGENTS.md                  Instructions for coding agents
├── PRD.md                     What the game must do
├── PROJECT_PLAN.md            Owners, tasks, dates, and completion checks
├── .gitignore
├── package.json               Commands/dependencies when JavaScript setup is chosen
├── package-lock.json          Pinned dependency versions if npm is chosen
│
├── docs/
│   ├── ARCHITECTURE.md         This structure and the agreed technical approach
│   ├── INTERFACES.md           Message examples, game information, and function boundaries
│   ├── GAME_RULES.md           Detailed rules and clarified start behavior
│   ├── ASSETS.md               Theme, sprite checklist, source links, and credits
│   └── TEST_PLAN.md            Checks and results before submission
│
├── public/                    Files served to the browser
│   ├── index.html             Page that loads the Rel3c application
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

This architecture document, [GAME_RULES.md](GAME_RULES.md), and
[INTERFACES.md](INTERFACES.md) exist so far. The other
listed documents are recommendations to prepare as the relevant decisions are made.
The game rules are written in TypeScript (`src/game/*.ts`), matching the server setup.

## 2. Who owns each part

| Owner | Main files/folders |
| --- | --- |
| Bader | Client startup/state coordination, game/results/replay screens, rendering, input, replay; asset lead and arena/bomb/explosion sprites |
| qalnasha | Game rules in src/game and their tests; power-up and interface/HUD sprites |
| hussainali7 | Server, client/network, nickname/waiting screens, chat component, and connection/room tests; character sprites |
| Shared agreement | src/shared, message/data examples, root setup, and interfaces between modules |

Bader coordinates the shared state/action definitions. hussainali7's screen modules
use the agreed Rel3c actions/context instead of creating a competing app lifecycle.
Coordinate changes to shared setup/definitions so two people do not silently
change the same interface differently.

## 3. How a player action travels through the game

Example: a player presses a key to place a bomb.

1. Bader's input code recognizes the key and asks the connection code to send a request.
2. hussainali7's connection code sends the request over WebSocket.
3. The server identifies the player and validates the request, then calls qalnasha's rules.
4. qalnasha's rules decide whether the bomb is allowed and update the match.
5. hussainali7 sends the updated match information to every connected player.
6. Bader applies the received information through Rel3c and displays the bomb.

The backend is one application with separate connection and game-rule modules.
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
- Rel3c is a pinned dependency accessed through its public entry. Agree the actual
  installation method; the sibling framework checkout is not sufficient portable setup.
- Runtime sprite files are served from public/assets. Originals are kept outside
  the publicly served asset folder; each asset owner adds their files and source
  records, and Bader keeps the combined set consistent.
- Replay uses recorded match updates in a separate view. It can reuse rendering,
  while playback controls remain outside the read-only replay app.
- Confirm how the development/build server serves public files and browser source
  modules. Do not assume that index.html can import unserved source paths.
- Document the real startup commands, ports, and environment variables in README
  when setup exists. Add a shareable .env.example only for settings actually needed.

## 5. Essential next documents

| Document | What to put in it | Owner / timing |
| --- | --- | --- |
| INTERFACES.md | Example movement/bomb/chat messages; joined-player and match-update data; IDs/coordinates/time units; how the server calls the game rules; error and cleanup behavior | All three agree on Day 1; Bader maintains it, qalnasha/hussainali7 supply examples |
| GAME_RULES.md | Map dimensions, controls, bomb timing/range, collisions/blast blocking, lives/recovery, upgrade behavior, disconnect/outcome policies, and clarified lobby timing | qalnasha maintains gameplay; hussainali7 contributes lobby/session rules; agree details before their tasks |
| ASSETS.md | Chosen theme/style, required sprite list, image sizes/states, file paths, source/license/credits, or AI tool/prompts; ready/missing status | Bader starts it when theme is chosen; each asset owner records their group; samples Day 4, complete set Day 7 |
| TEST_PLAN.md | Map PRD requirements and replay scope to manual/automated checks; record browsers/machines, four-player tests, performance evidence, failures, and fixes | Each person adds checks as features arrive; use it together on Days 11–12 |

Keep these short and useful. PRD remains the product requirement reference;
PROJECT_PLAN remains the task/date reference; README remains the setup reference.
Record decisions/reasons in the relevant document rather than repeating the same
rule in several places. A separate contribution guide or decision-log folder can
wait until there is enough material to justify it.
