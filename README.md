# Bombing Bad

A *Breaking Bad*–themed, **2–4 player real-time multiplayer Bomberman** browser game built for the **Reboot01** `bomberman-dom` assignment.

Rendered **exclusively with DOM and CSS** using [**Rel3c**](https://github.com/l3acler/Rel3c) (no `<canvas>`, no WebGL), powered by an **authoritative Node.js + WebSocket server** and **deterministic TypeScript game rules**.

[![TypeScript](https://img.shields.io/badge/TypeScript-5.9.3-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Node.js](https://img.shields.io/badge/Node.js-24.21.0-339933?logo=node.js&logoColor=white)](.nvmrc)
[![Rel3c](https://img.shields.io/badge/Framework-Rel3c-0E5E4B)](https://github.com/l3acler/Rel3c)
[![Vite](https://img.shields.io/badge/Bundler-Vite_8.3.7-646CFF?logo=vite&logoColor=white)](https://vite.dev/)
[![Express](https://img.shields.io/badge/HTTP-Express_5.3.0-000000?logo=express&logoColor=white)](https://expressjs.com/)
[![WebSocket](https://img.shields.io/badge/Transport-WebSocket_(ws_8.23.4)-222222)](#tech-stack)
[![DOM Rendering](https://img.shields.io/badge/Rendering-DOM_%2F_CSS_Only-E34F26)](#architecture)

![Four players in the Super Meth Lab arena while bombs go off](docs/images/gameplay.jpg)

---

## Project Origin & Affiliation

| | |
| --- | --- |
| **Program** | [Reboot01](https://learn.reboot01.com) — `bomberman-dom` team project |
| **Primary Repository** | [`learn.reboot01.com/git/balafoo/bomberman-dom`](https://learn.reboot01.com/git/balafoo/bomberman-dom) |
| **Public Mirror** | [`github.com/hussainhht/bomberman-dom`](https://github.com/hussainhht/bomberman-dom) |
| **Team** | **Bader Alafoo** (Project Lead) · **Qasim Alnashaba** · **Hussain Ali** |
| **Status** | Playable local/LAN release merged to `main`; full R01–R14 qualification and internet hosting remain open |

> **Design note:** The project follows documented team decision statuses (*Approved*, *Provisional*, *Proposed*, *Open*). Where a feature is provisional or proposed (noted below), it is tracked in [OPEN_DECISIONS.md](docs/planning/OPEN_DECISIONS.md).

---

## Table of Contents

- [Features](#features)
- [Tech Stack](#tech-stack)
- [Architecture](#architecture)
- [Quick Start (Play Locally / LAN)](#quick-start-play-locally--lan)
- [Controls](#controls)
- [Rules in Short](#rules-in-short)
- [Play Over the Internet](#play-over-the-internet)
- [Development & Verification](#development--verification)
- [Project Structure](#project-structure)
- [Verification Status](#verification-status)
- [Team & Ownership](#team--ownership)
- [Documentation](#documentation)
- [Art, Audio & Licenses](#art-audio--licenses)

---

## Features

### Multiplayer & Lobby
- **2–4 player real-time rooms** with **Quick Play** (public matchmaking) and **Create Lobby** (private rooms).
- **6-letter room codes** and one-click **Invite links** *(Proposed)* pointing to a reachable LAN address resolved from the host's routing table.
- **Remembered player nicknames** *(Proposed)* for quick re-entry.
- **Map vote** *(Proposed)* during the countdown: everyone picks one of three arena cards. The host sets the size in the lobby.
  - **Maps:** *Super Meth Lab*, *Desert with Cooking RV*, *A1A Car Wash*, *Old Joe's Junkyard*, *Midnight Freight*, *The Money Stash* and *The Laundry*
  - **Arena sizes:** `15×15`, `13×13`, or `11×11` (square grids including borders)
- **Two game modes** *(Proposed)* picked by the host: **Classic**, and **Bad Blood** with one signature ability per character.
- **Bots** *(Proposed)*: **Play vs Bots** starts a solo game against three of them, easy or hard. A host can also fill a room, for example two friends and two bots.
- **Open lobbies** *(Proposed)* on the start screen, with their mode and a search. Public rooms take you in at once; a private room's host answers your request.
- **Refresh-safe** *(Proposed)*: a refresh or a lost connection brings you back to the same lobby, match or results. Each has its own address, for example `/match/ABCDEF`.
- **Nobody ends your game** *(Proposed)*: when someone leaves, a bot takes over their character and the match goes on.
- **Live WebSocket room chat** across the lobby, combat arena, and results screens.
- **Server heartbeat & disconnect detection** so dropped players are noticed rather than left as ghosts.
- **Provisional lobby timer:** A second player starts a one-minute wait, followed by a 10-second countdown. A fourth player, or everyone pressing **Ready**, starts the countdown at once. The assignment asks for 20 seconds; see [GAME_RULES.md](docs/product/GAME_RULES.md#13-proposed-update-2026-12-24).

### Gameplay
- **Pure DOM/CSS top-down arena** with preloaded map art, PNG-exported bomb/flame effects, and zero `<canvas>` or WebGL usage.
- **Smooth illustrated *Breaking Bad* roster** — **Walter White**, **Jesse**, **Gus**, **Mike**, **Hank**, **Saul**, **Tuco**, and **Skyler** — with directional walking sheets and custom idle animations (Walter purity check, Jesse restless fidgets, Gus parade rest & service fidgets).
- **Fresh seeded maps per match** with fixed indestructible walls, randomized destructible crates, and guaranteed safe corner spawns.
- **Bombs & chain reactions** with a 3-second fuse, 4-directional blast propagation, and 500 ms flame lifetime.
- **4 pickups:** Bomb Capacity (`+1` bomb), Flame Range (`+1` reach, up to 5), Speed (up to level 2), and Poison (4 s slow to `0.8×`).
- **Provisional Bomb Rain:** Every 20 seconds, 3 marked cells receive a 1.5 s warning before falling bombs drop.
- **Match events** *(Proposed)*: snow, dust or a blue shower in 70% of matches, at random times. They look different and change no rule.
- **Consensual multiplayer pause voting**, in-game menu, **remappable controls**, and toggleable sound.

### Audio, Results & Replay
- **Synthesized Web Audio SFX** *(Proposed)* — bomb placement, explosions, pickups, poison, damage, elimination, countdown ticks, and win and lose fanfares generated directly in the browser with no audio asset downloads.
- **Victory scene** *(Proposed)* with its own choreography for each of the eight characters, then a **server-computed ranking** with medals, survival time and eliminations.
- **Instant rematch** (*Play Again*) that keeps the group and the mode together.
- **Offline Replay Viewer** powered by Rel3c and **Web Workers** for lossless match capture and playback (play/pause, restart, return to results) without needing a live server.

---

## Tech Stack

| Layer | Technology | Details |
| --- | --- | --- |
| **Language** | TypeScript `5.9.3` | `strict: true`, ES modules; separate `tsconfig` checks for client, client tests, and server |
| **Frontend Framework** | [Rel3c](https://github.com/l3acler/Rel3c) | Git-pinned commit `d67b47759843bae998599505c12cc1b64350e8e0`; owns state, lifecycle, DOM, and events |
| **Rendering** | DOM & CSS only | Top-down illustrated sprites, PNG effect assets, CSS animations tuned to avoid extra layer splits; **no Canvas/WebGL** |
| **Audio** | Web Audio API and HTML audio | Synthesized game cues and a locally hosted menu theme that loops without a gap and ends on a musical note when a game starts |
| **Typography** | Self-hosted WOFF2 (OFL) | *Black Ops One*, *DSEG7 Classic*, *Noto Sans*, and *Noto Sans Arabic* |
| **Backend Runtime** | Node.js `24.21.0` LTS | Pinned in [.nvmrc](.nvmrc); serves built frontend and WebSocket endpoint from one origin |
| **HTTP** | Express `5.3.0` | Health check, invite address and the built page, on the same Node server and port as `/ws` |
| **Transport** | `ws` `8.23.4` + native `WebSocket` | Authoritative JSON messages over `/ws` with runtime schema validation |
| **Build & Tooling** | Vite `8.3.7`, `tsx` `4.23.15`, npm `11.16.0` | Fast HMR dev server with `/ws` proxy; single-command LAN production launch |
| **Testing** | Node Test Runner (`node:test`) | 91 `*.test.ts` files run via `tsx --test` + separate Playwright browser & replay suites |
| **Background Workers** | Web Workers | Off-main-thread lossless replay capture and playback |

---

## Architecture

The project keeps **authoritative server orchestration**, **pure deterministic game rules**, and a **single Rel3c browser client** cleanly separated:

```mermaid
flowchart LR
    subgraph Client["Browser Client (Rel3c · DOM/CSS Only)"]
        UI["Entry · Lobby · Arena · Results"]
        Audio["Web Audio Synth"]
        Input["Keyboard Input & Settings"]
        Worker["Replay Capture & Playback Workers"]
    end

    subgraph Server["Node.js 24 Server (Authoritative)"]
        HTTP["Express (page · /health · /share-origin)"]
        WS["WebSocket Transport (/ws)"]
        Orch["Orchestrator · Rooms · Chat · Heartbeat"]
        Rules["Deterministic Game Rules (src/game)"]
    end

    HTTP -->|"Built page"| UI
    UI <-->|"Validated JSON envelopes (namespace:event)"| WS
    Input --> UI
    UI --> Audio
    UI <--> Worker
    WS <--> Orch
    Orch -->|"Seeded PRNG · Inputs · Logical Time"| Rules
```

### Key Engineering Choices
- **Authoritative server:** Clients send *intentions* only; player identity, room authority, and validation always derive from the WebSocket connection.
- **Deterministic, pure rules (`src/game/`):** Seeded randomness, supplied identities, inputs, and logical time — no DOM, network, or ambient clock dependencies, making rules straightforward to unit-test.
- **Dual clock model:** A monotonic server clock (`serverTimeMs`) drives lobby waits, countdowns, chat limits, pause votes, and room cleanup; each match owns a separate logical clock (`matchTimeMs`) starting at `0` with a fixed `1000 / 60 ms` (60 Hz) simulation step.
- **Single Rel3c client at `/`:** Entry, Lobby, Arena, Results, and Offline Replay share one session controller and one `/ws` connection.
- **Runtime validation (`src/shared/protocol/`):** Every inbound/outbound message envelope is checked synchronously at runtime (strict TypeScript types do not replace validation).
- **No automatic bomb resends:** Bomb placement requests are sent once to prevent unintended double-placements on reconnect or jitter.

---

## Quick Start (Play Locally / LAN)

### Prerequisites
- **Git**, **npm** (`11.16.0`), and **Node.js** (version in [.nvmrc](.nvmrc), currently `24.21.0`).
- Players use a **keyboard**, or the on-screen pad on a phone.

### Run
```sh
npm ci
npm run play
```

1. Open **http://127.0.0.1:3000** on the computer running the server.
2. Enter a nickname and press **Create Lobby** (or **Quick Play** for a public room).
3. Press **Invite link** and share the link with friends on the **same Wi-Fi**. They can also find your lobby in the list on the start screen.
4. Friends open the link, enter a nickname, and join automatically.
   - *Tip:* If their page does not load, allow **Node.js** through your firewall.
   - *Solo check:* Open the invite link in a second browser window to test a 2-player match locally.
   - Press **Ready** in each window to start without the one-minute wait.
5. Press `Ctrl+C` in the terminal to stop the server.

### Play with bots

- **On your own:** enter a nickname and press **Play vs Bots**. The match runs in
  your browser, so it works even when the server is down.
- **With friends:** the host sets **Bots** to 0–3 and their level in the lobby. A
  person who joins a full room takes a bot's seat.

---

## Controls

| Key | Action |
| --- | --- |
| `W` `A` `S` `D` or Arrow Keys | Move. Hold two for a diagonal |
| `Space` | Place a bomb |
| `E` | Use your ability (Bad Blood) |
| `T` | Open chat |
| `Escape` | Menu (settings, key remapping, sound toggle, help, pause vote) |

---

## Rules in Short

- Each player starts with **3 lives**. Any blast hurts — **including your own** — but only in the tile you stand in.
- After losing a life, players recover in place with **1.5 seconds** of damage protection.
- Matches last up to **5 minutes** (`300,000 ms`). The last player standing wins. If time runs out or everyone falls, the best ranked player wins, so there is always **one winner**.
- Bombs detonate after **3 seconds** in four directions (flames last **0.5 seconds**) and trigger **chain reactions**.
- Destroyed crates drop **Bomb Capacity**, **Flame Range**, **Speed**, or **Poison** (4 s slow to `0.8×`).
- Every **20 seconds**, 3 marked cells receive **falling bombs** after a 1.5 s warning *(provisional extra)*.
- In **Bad Blood**, each character has one ability with a cooldown; see [GAME_MODES.md](docs/product/GAME_MODES.md).
- After a match ends, players can **Play Again** or **Watch Replay**.

See [GAME_RULES.md](docs/product/GAME_RULES.md) for the complete specification.

---

## Play Over the Internet

### Solo play on GitHub Pages

Run `npm ci` and `npm run play:pages`, then open **http://127.0.0.1:4180/**.
Choose a nickname and character. **Enter Lobby** opens the restaurant with
three bots. Walk around, choose the map size and bot level, and press **Start** when ready. Then
pick one of the three arena cards.
**Quick Start** on the first screen skips the lobby. Each browser has its own lobby.
The lobby looks the same as an online room, without the room code. The camera follows
you on smaller screens. Press **Esc** or tap the gear in the top left plate to open
sound and display settings, change key bindings or leave the lobby.
Press **T** to chat and **Enter** to send. Mention Jesse, Hank or Gus to
choose who replies. The bots use local Arabic and English phrases and can
answer questions about their position, lives and the current map.
The browser runs the match, results, rematches and replay. **Help** on the
start screen shows the controls, rules and pickups. **Sound** controls both
the music and game effects. Music loops on the start screen after your first
interaction. When you enter the lobby or start a match it plays its ending
and stops. It starts again on the start screen with sound on.

On phones, hold an arrow to move in the lobby or arena, slide to turn and lift
to stop. Slide between two arrows for a diagonal. Tap the yellow bomb with your other thumb to plant one while moving.
The speech bubble opens lobby chat and **Menu** opens match controls.
The lobby pad floats over the floor. In landscape combat the pad moves beside the board.

`npm run build:pages` writes the static site to `dist-pages/` with relative asset paths.
To publish from GitHub, push the source and [workflow](.github/workflows/pages.yml)
to the default branch. In **Settings → Pages**, select **GitHub Actions** as the
source. In **Actions → Publish browser game**, choose **Run workflow**.
Run it again whenever you want to publish a new build.

### Online multiplayer

`npm run play` binds to your local network for LAN play. Hosting multiplayer on the internet requires a platform that runs a continuous Node.js process with WebSocket support:

```sh
npm ci
npm run build
SERVER_HOST=0.0.0.0 PORT=3000 npm start
```

The server reads its bind address from `SERVER_HOST` (default `127.0.0.1`) and its port from `SERVER_PORT` or `PORT` (default `3000`). Hosting provider selection remains an [open decision](docs/planning/OPEN_DECISIONS.md#6-setup-details-ownership-and-delivery), and no public internet deployment has been verified yet.

---

## Development & Verification

Run the server and Vite frontend in two terminals during development, then open **http://127.0.0.1:5173**:

```sh
npm run dev:server   # Authoritative Node/WebSocket server (tsx watch)
npm run dev          # Vite dev server with /ws proxy
```

### Available npm Scripts

| Command | Purpose |
| --- | --- |
| `npm run check:dependencies` | Verify pinned dependencies (runs automatically before `check`, `build`, `dev`, `start`) |
| `npm run check` | Run all three strict TypeScript checks (`client`, `client-tests`, `server`) |
| `npm test` | Run all Node unit & integration tests (`tests/**/*.test.ts`) |
| `npm run build` | Build production frontend into `dist/` with Vite |
| `npm run preview` | Preview the built frontend with Vite |
| `npm start` | Start the Node server against the built frontend |
| `npm run play` | Build frontend and launch server with `--lan` for local network play |
| `npm run test:browser` | Run multiplayer browser check (requires separate Playwright install) |
| `npm run test:browser:lobby` | Run lobby-to-game browser check |
| `npm run test:browser:classic` | Run Classic Lobby → Arena → Rematch browser suite |
| `npm run test:browser:replay` | Run offline replay browser suite |
| `npm run check:pieces` | Validate map tile art pieces |

Before sharing changes:

```sh
npm run check
npm test
npm run build
```

See [DEVELOPMENT.md](docs/technical/DEVELOPMENT.md) for preview fixtures (`?fixture=arena`), environment variables, and regenerating effect PNGs.

---

## Project Structure

```text
bomberman-dom/
├── src/
│   ├── client/              # Single Rel3c browser client (DOM/CSS only)
│   │   ├── arena/           # Top-down renderer, animations, preloading, effects CSS
│   │   ├── audio/           # Synthesized Web Audio SFX engine
│   │   ├── hud/             # Match timer & HUD helpers
│   │   ├── input/           # Keyboard intentions, focus handling, remappable settings
│   │   ├── network/         # WebSocket session, authoritative sync, clock alignment
│   │   ├── replay/          # Lossless capture/playback + Web Workers & overlay UI
│   │   ├── screens/         # Entry, Lobby, Arena, Menu, Room Chat, Results
│   │   ├── session/         # Connection/session lifecycle controller
│   │   ├── victory/         # Victory scene: timeline, camera, one performance per character
│   │   └── invite.ts        # Room invite link parsing & generation
│   ├── game/                # Pure deterministic rules, map gen, swept movement, collisions, abilities
│   ├── server/              # Authoritative server: Express for HTTP, ws for play, rooms, matches, fixed step
│   └── shared/              # Constants, nickname/room-code rules, protocol validators
├── tests/                   # 92 *.test.ts suites + Playwright browser & replay harnesses
├── public/assets/           # Served runtime sprites, map pieces, effects PNGs, OFL fonts
├── assets/source/           # Source SVGs, generation prompts, metadata & archival art records
├── scripts/                 # Dependency check, map-piece checker, art export & perf scripts
├── config/                  # Separate tsconfig files (client, client-tests, server)
├── docs/                    # PRD, rules, architecture, protocol contracts, art guides & plans
└── AGENTS.md                # Contributor/agent authority & hard constraints
```

---

## Verification Status

Recorded checks from **2026-12-24** (Windows 11, Node `22.19.0`; the project targets Node 24):

- **Passed:** `888 / 888` Node unit and integration tests.
- **Passed:** All three strict TypeScript checks (`client`, `client-tests`, `server`) and both production builds.
- **Passed in Chromium 159:** the classic lobby, restaurant lobby, in-game menu, two- and four-player fullscreen arena, multiplayer, collision and short replay browser suites. The classic lobby suite also passed in **Firefox 159**.
- **Checked in Chromium 159 with two pages:** asking to join, refresh in the lobby, match and results, a dropped connection, Ready, diagonal movement, and playing on after the other person left. The menu music ran 36 s without a silent moment and faded out on its ending.
- **Failing before and after the 2026-12-24 updates:** `player-contact-visual.mjs`, which expects one particular crate layout.
- **Known limit:** a local match that runs the full five minutes exceeds the replay recording limit, in both modes. Online matches fit.
- **Comparison note:** Frame pacing in Chromium 159 (1 rendering client + 3 scripted players) matched the previous build (**56 vs. 54 FPS**, measured before the lobby list and diagonal movement) while other heavy processes occupied most of the CPU.
- **Still unchecked:** Idle-machine 60 FPS profiling, cross-machine LAN play across separate computers, listening to synthesized sound by ear, and public internet deployment.

---

## Team & Ownership

Coding and asset ownership follow [ARCHITECTURE.md](docs/technical/ARCHITECTURE.md#approved-coding-and-shared-file-ownership):

| Area | Primary Maintainer |
| --- | --- |
| Project coordination, Rel3c client, arena/results/replay UI, input, root build config, character art | **Bader Alafoo** |
| Deterministic game rules (`src/game/`), movement & collision, shared constants, equipment/UI art | **Qasim Alnashaba** |
| Authoritative server (`src/server/`), networking/rooms/chat, protocol validators, lobby/entry UI, map & lobby art | **Hussain Ali** |

---

## Documentation

| Subject | Document |
| --- | --- |
| Documentation index & task map | [docs/README.md](docs/README.md) |
| Requirements & acceptance (R01–R14) | [PRD.md](docs/product/PRD.md) |
| Complete gameplay rules | [GAME_RULES.md](docs/product/GAME_RULES.md) |
| Lobby, admission & post-match | [LOBBIES.md](docs/product/LOBBIES.md), [POST_MATCH.md](docs/product/POST_MATCH.md) |
| Architecture, stack & ownership | [ARCHITECTURE.md](docs/technical/ARCHITECTURE.md) |
| Development & preview fixtures | [DEVELOPMENT.md](docs/technical/DEVELOPMENT.md) |
| Contracts, timing, sync & replay | [INTERFACES.md](docs/technical/INTERFACES.md), [TIMING.md](docs/technical/TIMING.md), [REPLAY.md](docs/technical/REPLAY.md) |
| Project plan & open decisions | [PROJECT_PLAN.md](docs/planning/PROJECT_PLAN.md), [OPEN_DECISIONS.md](docs/planning/OPEN_DECISIONS.md) |
| Visual style guide | [STYLE_GUIDE.md](docs/art/STYLE_GUIDE.md) |

---

## Art, Audio & Licenses

- Artwork sources, generation prompts, and licenses are recorded in [ASSETS.md](docs/art/ASSETS.md).
- Self-hosted fonts and their SIL Open Font License notices are documented in [FONT_ASSETS.md](docs/art/FONT_ASSETS.md).
- Game effects are synthesized in [sound.ts](src/client/audio/sound.ts). The original menu cue, *Desert Run*, ships as a local MP3. See its [source and production notes](assets/source/audio/SOURCE.md).
