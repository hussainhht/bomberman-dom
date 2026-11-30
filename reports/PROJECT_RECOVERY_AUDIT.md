# Bombing Bad (`bomberman-dom`): Project Recovery Audit

**2026-11-30 routing update:** The root Classic Client replaced the alternate
client and movement preview after this audit. [Consolidation report](CLASSIC_CLIENT_CONSOLIDATION.md)

| | |
|---|---|
| Audit date | 2026-11-26 (submission due in about 4 days) |
| Branch audited | `main` at `6ea4d36` (PR #9 merge, 2026-11-11), clean working tree |
| Machine | Windows 11, Node v22.19.0 / npm 10.9.3. `package.json` requires Node 24.x / npm 11.16.0 |
| Requested by | Git identity `hussainali7 <h.anwdry@gmail.com>` (Hussain; see §4.1) |
| Method | Read-only code reading, Git forensics, the official subject, automated tests, a real WebSocket protocol simulation with 2–4 bots, and Chromium browser runs. No source file was changed. |

Evidence labels used throughout:
- **[CODE]** read in source, with `file:line`.
- **[GIT]** Git object or commit hash.
- **[AUTO]** automated test or build that was actually run today.
- **[PROTO]** observed by our own WebSocket client script against the real server today.
- **[BROWSER]** observed in Chromium through Playwright today.
- **[DOC]** stated in project documentation.

Line numbers refer to `main` at `6ea4d36`.

---

## 1. Executive summary

**The game exists and a complete multiplayer match runs end to end:** nickname, lobby, chat, countdown, arena, bombs, lives, a winner, then rematch [PROTO][BROWSER]. Mandatory features have not disappeared. **It is not ready for evaluation**, because four official audit questions fail today and the frame rate is far below target.

| # | Finding | Severity | Evidence |
|---|---|---|---|
| 1 | **The arena runs at about 4–16 FPS in Chromium/Chrome and gets slower as the match goes on.** The CPU profile is dominated by the replay recorder re-serializing the whole recording on every update. Audit A18/A19 (60 FPS, no frame drops) fail. | **P0** | [BROWSER] §10.4; `src/client/replay/capture.ts:58-80` |
| 2 | **The lobby timing rule is wrong on the live server.** A 10 s countdown starts as soon as the 2nd player joins, with no 20 s wait and no 4-player trigger. Audit A07 and A09 fail. The correct logic exists only in the unused legacy `rooms.ts`. | **P0** | `src/server/orchestrator.ts:468-474`, `:102`; [PROTO]; `src/server/rooms.ts:22-23` |
| 3 | **The server match clock runs at about 2/3 speed on this Windows machine.** It runs one step per `setInterval` callback with no catch-up: 39.9 ticks/s measured, and the 3 s fuse takes about 4.4 s. | **P0/P1** | `src/server/orchestrator.ts:687-697`; [PROTO] |
| 4 | **Every match has the same block layout and the same drop sequence.** `createMatch` is called without seeds, so defaults 12345/67890 apply. The subject says blocks "are meant to be generated randomly". | **P1** | `src/server/orchestrator.ts:654-659`; `src/game/match.ts:248-249` |
| 5 | **There are two parallel server stacks.** `/ws` (orchestrator plus `game/match.ts`) is the real game. `/ws/lobby` (Hussain's original stack) is reachable by no browser client, and about 170 server tests target it. | P1 (risk) | `src/server/application.ts:115-134`; `src/client/network/connection.ts:315-319` |
| 6 | **Hussain's work was not deleted.** In merge `1cb5945` (Bader, 2026-10-27, landed via PR #5), the default client and server switched to Bader's router and orchestrator. Hussain's client and server stack were moved behind `?client=lobby-preview` and `/ws/lobby`. Hussain's lobby world, lobby art, clock sync and shared protocols are live. His live-path chat rate limit (`ee07e32`) exists only on the unmerged `feat/lopy` branch. | info | [GIT] §4–§6 |
| 7 | **Browser acceptance scripts all fail.** `?client=lobby`, the URL the README tells people to open, ignores typing in the nickname box. `npm test` passes 716/717 (one known load-sensitive flaky test). `npm run check` passes. | P1/P2 | [AUTO][BROWSER] §10 |

**Readiness at a glance** (both numbers are explained in §12):
- **Verified mandatory requirements completion:** 10 of 22 official functional audit questions are VERIFIED COMPLETE, which is **45%**. 4 fail outright, 5 are implemented but unverified, 3 are unknown or partial. Measured against the public 01-edu audit, not yet against the Reboot01 copy.
- **Actual tested functionality:** 25 of 35 runtime-tested behaviours passed, which is **71%**.

**Recovery is realistic in four days without a rewrite.** The four P0/P1 defects are localized, and the code to fix two of them already exists in the repo.

---

## 2. Current project architecture

### 2.1 Stack (as installed)

| Item | Version | Source |
|---|---|---|
| Language | TypeScript 5.9.3, strict, ES modules | `package.json:36`, `tsconfig.json` |
| Server | Node (engines 24.x) + `ws` 8.22.0, single process, in-memory rooms | `package.json:6-9,30` |
| Frontend framework | **Rel3c**, Git-pinned `l3acler/Rel3c#d67b477…`. Its LICENSE reads "Copyright (c) 2026 Bader Alafoo". It appears to be Bader's mini-framework. | `package.json:29`; `node_modules/Rel3c/LICENSE` |
| Rendering | DOM/CSS only. No `<canvas>`/WebGL in `src/`, `index.html`, `public/` or Rel3c (grep), and 0 canvas elements in the live DOM [BROWSER] | |
| Build / dev | Vite 8.3.4. The dev proxy forwards `/ws` and `/ws/lobby` to `127.0.0.1:3000` | `vite.config.ts:6-12` |
| Tests | `node:test` via `tsx --test "tests/**/*.test.ts"`. Browser scripts need a Playwright that is not a dependency | `package.json:20-23` |

### 2.2 Entry points
- **Browser:** `index.html:14` → `src/client/main.ts:13-27` routes on the query string:
  - `/` (default): `createClientApp` (`src/client/app.ts`), the **live game**.
  - `?client=lobby`: the same live app with the older "classic" lobby skin (`screens/classic-lobby.ts`). **The nickname box is broken today** [BROWSER].
  - `?client=lobby-preview`: Hussain's original client (`src/client/lobby-preview.ts`). **Mis-routed to `/ws`**, because `connection.ts:317` tests `client === "lobby"`.
  - `?fixture=arena`, `?art=…`, `?typography=sample`: local fixtures with no network.
  - All of these are imported statically, so fixture and preview code ship in production.
- **Server:** `src/server/main.ts` → `createApplication({ enableOrchestrator: true })`. It serves `GET /health`, the static `dist/`, and two WebSocket upgrades:
  - `/ws` → `GameOrchestrator` (`src/server/orchestrator.ts`), the **live path**.
  - `/ws/lobby` → `trackConnections` (`connections.ts`, `websocket.ts`, `rooms.ts`, `matches.ts`, `movement-match.ts`, `heartbeat.ts`, `chat.ts`), the **legacy path**. No browser client reaches it.
  - Default bind is `127.0.0.1:3000` (`src/server/config.ts:3-6`). **Cross-machine play needs `SERVER_HOST=0.0.0.0`.**

### 2.3 Client–server communication (live `/ws`)

The envelope is `{protocolVersion: 1, type: "ns:event", requestId?, payload}`. It is checked by `parseCommonMessage` on both sides (`orchestrator.ts:180`, `connection.ts:77`). The server is authoritative, and identity comes from the socket: a spoofed `playerId` in chat or bomb messages was ignored [PROTO].

| Direction | Messages |
|---|---|
| Client → server | `player:join {nickname, mode: quick_play/create_lobby/code/rematch}`, `chat:send`, `lobby:move`, `room:set-map`, `room:set-map-size`, `room:set-visibility`, `player:move {direction, inputSeq}` (held direction re-sent every 100 ms), `player:bomb`, `player:leave`, `clock:ping` |
| Server → client | `request:result`, `system:error`, `room:update`, `chat:message`, `game:start`, `game:update` (full snapshot every 3rd tick or on change), `game:end`, `clock:pong` |

- The match loop is one `setInterval(1000/60)` per room (`orchestrator.ts:687-689`) calling `stepMatch` (`src/game/match.ts`).
- Lobby walking has its own 33 ms interval (`orchestrator.ts:108-111`).
- There is **no heartbeat on `/ws`**; it exists only on `/ws/lobby` (`connections.ts:38-51`).

### 2.4 Architecture diagram

```mermaid
flowchart LR
  subgraph Browser["Browser — Vite bundle, Rel3c DOM only"]
    IDX[index.html] --> MAIN[client/main.ts router]
    MAIN -->|"/ (default)"| APP[client/app.ts createClientApp]
    MAIN -->|"?client=lobby (input broken)"| APP
    MAIN -->|"?client=lobby-preview (mis-routed)"| PREV[lobby-preview.ts + screens/nickname.ts<br/>Hussain's original client]
    MAIN -->|"?fixture / ?art"| FIX[arena/app.ts fixtures, no network]
    APP --> SESS[session/lifecycle.ts]
    APP --> INPUT[input/controller.ts + boundary.ts]
    APP --> KP[testing/same-keyboard.ts<br/>TESTING ONLY, shipped]
    APP --> RAF[rAF loop app.ts:205-263]
    SESS --> CONN[network/connection.ts createConnection]
    SESS --> MC[arena/match-consumer.ts]
    MC --> SYNC[arena/movement-sync.ts<br/>predict + interpolate]
    MC --> CAP[replay/capture.ts → Rel3c recorder<br/>HOT PATH, see §10.4]
    RAF -->|rebuilds whole scene each frame| STATE[state.ts]
    STATE --> SCREENS[screens/entry · lobby · classic-lobby · arena]
  end
  subgraph Node["Node process — src/server"]
    SMAIN[server/main.ts] --> APPS[application.ts<br/>/health + static dist]
    APPS -->|/ws| ORCH[orchestrator.ts<br/>rooms, codes, chat, 10 s countdown,<br/>rematch, 60 Hz setInterval]
    ORCH --> MATCH[game/match.ts<br/>bombs, blocks, power-ups, lives, outcome, bomb rain]
    MATCH --> MOVE[game/movement.ts via movement-compat.ts]
    ORCH --> LSTEP[lobby-movement.ts]
    APPS -->|/ws/lobby| LEG[connections.ts → websocket.ts → rooms.ts 20 s/10 s,<br/>chat.ts rate limit, heartbeat.ts,<br/>matches.ts → movement-match.ts movement only]
    DEAD[rule-session.ts, authoritative-delivery.ts<br/>tests only]
  end
  CONN <-->|ws /ws| ORCH
  KP <-->|2nd socket /ws| ORCH
  PREV -. "legacy messages sent to /ws, rejected or ignored" .-> ORCH
  LEG -. "no browser client connects" .- Browser
```

### 2.5 Duplicate, dead and conflicting modules

| Concern | Live implementation | Duplicate / legacy | Notes |
|---|---|---|---|
| WS server + room store + countdown | `orchestrator.ts` | `connections.ts` + `websocket.ts` + `rooms.ts` | Only `rooms.ts` has the 20 s/10 s rule, chat history, heartbeat and the approved nickname rules |
| Match engine | `game/match.ts` | `server/movement-match.ts` (`hasBomb: () => false`, line 77) + `matches.ts` | Legacy has no bombs and no `game:end` |
| Map generator / PRNG | `match.ts:135-311`, `createPrng` (`:156`) | `game/map.ts` + `seedGen.ts` | Escape-route tests in `tests/game/map.test.ts` cover the **unused** generator |
| Room codes | `orchestrator.ts:76-83` (`Math.random`) | `room-codes.ts` (`crypto.randomInt`) | |
| Nickname / chat validation | ad-hoc in `orchestrator.ts:253-267`, `:544-600` | `shared/nickname.ts`, `shared/chat.ts`, `server/chat.ts` | The live path uses the weaker checks |
| Browser connection | `connection.ts:27-159` | `connection.ts:161-546` (module singleton, preview only) | |
| Lobby UIs | `screens/entry.ts` + `lobby.ts` | `classic-lobby.ts`, `screens/nickname.ts` | three entry flows |
| Arena renderers | `screens/arena.ts` | `arena/screen.ts` (fixture), `replay/view.ts` | |
| Dead (tests only) | — | `server/rule-session.ts`, `server/authoritative-delivery.ts`, `shared/protocol/authority.ts`, `client/network/authoritative.ts` | |

Testing code ships in the live app:
- `testing/same-keyboard.ts`, marked "TESTING ONLY", is wired into `app.ts:106-124` and opens a second socket.
- "Same-keyboard mode is for local development testing only" appears on the entry and lobby screens (`entry.ts:33`).
- The H key toggles hitboxes (`arena/hitboxes.ts`).

Coding-rule issues against AGENTS.md:
- `screens/arena.ts:88-95` uses `document.getElementById` and writes `input.value` directly.
- `app.ts:253-254` uses an `as any` write.
- `game/match.ts:18-26` imports types from `client/arena/match-consumer.ts`, so the rules depend on the client.

---

## 3. Complete game lifecycle (as implemented on the live path)

| # | Step | What happens | Evidence | Status |
|---|---|---|---|---|
| 1 | Open `http://127.0.0.1:3000/` (after `npm run build && npm start`) | `main.ts` mounts `createClientApp`; the socket opens to `/ws`; the entry screen shows | `main.ts:20-29`; `app.ts:51-58` | Works [BROWSER] |
| 2 | Nickname | Client checks 1–16 characters (trimmed). Server trims and checks length 1–16 and case-insensitive room uniqueness. The approved Unicode policy in `shared/nickname.ts` is **not** used. | `orchestrator.ts:253-267,430-437` | Works [PROTO] (blank, 17 characters and duplicate rejected) |
| 3 | Quick Play / Create Lobby / Join Code | Quick Play takes the first public room with space or creates one. Create Lobby makes a private room. Code join uses 6 letters, case-insensitive. A 5th player gets `ROOM_FULL`; joining mid-match gets `MATCH_ALREADY_STARTED`. | `orchestrator.ts:331-410` | Works [PROTO] |
| 4 | Waiting lobby | Walkable Los Pollos scene with RV, "YOUR CREW · n / 4", code + Copy, host map (lab or desert) / size (15/13/11) / visibility, chat. Characters are assigned in join order (Walter, Jesse, Hank, Gus); Mike is never used. | `screens/lobby.ts:81-204`; `orchestrator.ts:74,211-231` | Works [PROTO][BROWSER] |
| 5 | Countdown | **A fixed 10 s countdown starts when the 2nd player joins.** 3rd and 4th joins keep the same deadline. Dropping below 2 players cancels it. The last 3 s play the RV boarding animation (display only). | `orchestrator.ts:102,468-474,835-842`; `lobby-movement.ts:14-16` | **Violates the subject** [PROTO] |
| 6 | Match start | `createMatch({matchId, roster, mapId, mapSize})` **without seeds**. Square map with the border plus even/even pillars (the same pattern for both map themes), 70% block density, reserved 2-cell corner lanes, corners in fixed order TL, BR, TR, BL. `game:start` reaches every client with an identical payload, about 1 ms apart. | `orchestrator.ts:641-690`; `match.ts:244-344` | Works, but the layout is fixed [PROTO] |
| 7 | Movement / collision | Continuous movement with corner assist. The server drops a held direction 500 ms after the last `player:move`. Local prediction + 50 ms remote interpolation. | `movement.ts:107-247`; `match.ts:437-467`; `arena/movement-sync.ts` | Works [PROTO]; **slow at runtime** (§10.3) |
| 8 | Bombs / explosions / blocks | 3 s fuse, capacity check, cardinal rays, same-step chains, the first block is destroyed and stops the ray, flames last 500 ms | `match.ts:470-727` | Works [PROTO] (block destroyed, capacity refused) |
| 9 | Power-ups | A destroyed block drops something with 20/25/30% chance for 2/3/4 players. Types: bomb_capacity +1 (max 4), flame_range +1 (max 5), speed +15% (max 2 levels), poison (team item, 4 s slow). | `match.ts:46-81,717-727,945-970` | Unit tests only; no drop happened in the live runs |
| 10 | Bomb rain (team extra) | Every 20 s, 3 warned bombs fall on random open cells. GAME_RULES.md:398 says it is outside the initial rules. | `match.ts:40-43,861-894` | Live [PROTO], needs a decision |
| 11 | Lives / damage / elimination | 3 lives. A hit costs 1 life and gives 1.5 s of protection in place. At 0 lives the player is eliminated and their input is rejected. A disconnect is an immediate forfeit. | `match.ts:275,729-754,409-419`; `orchestrator.ts:816-821` | Works [PROTO] (3→2→1→0, forfeit on terminate) |
| 12 | Outcome / timer | Last player standing wins. Zero alive, or several alive at 300,000 ms, is a draw. The HUD shows remaining time. | `match.ts:818-859`; `screens/arena.ts:136-139` | Winner verified [PROTO]; draws unit-tested only |
| 13 | Results | Banner plus panel with Play Again / Watch Replay / Leave. The room expires 60 s later. | `screens/arena.ts:294-389`; `orchestrator.ts:753-809` | Works [PROTO] |
| 14 | Rematch | `mode: rematch` puts everyone in the same new room with a new code | `orchestrator.ts:273-330,480-512` | Works [PROTO] |
| 15 | Leave | **Leave from the results screen does not send `player:leave`.** The server still links the socket to the finished room, so the next Quick Play, Create or Code join is treated as a rematch. | `app.ts:316-319` → `session/lifecycle.ts:483-511`; `orchestrator.ts:272-273` | **Bug** [CODE]. Only `leaveRoom()` (`lifecycle.ts:627-639`) sends `player:leave`. |
| 16 | Replay | Every `game:*` is recorded through Rel3c recording in memory and played back offline from the results panel | `replay/*`; `screens/arena.ts:403-470` | Present; UI not exercised today; **main FPS cost** |
| 17 | Reconnect | None. A lost socket only updates `connectionStatus`; `manualRecovery` is never called. Reloading the page is the only recovery. | `lifecycle.ts:646-650`; `connection.ts:59` | Not implemented (team policy is manual rejoin) |

---

## 4. Git history investigation

### 4.1 Identity of the requester
- The global git config is `hussainali7 <h.anwdry@gmail.com>`.
- Every commit created in this clone is hussainali7's, according to the reflog: `016cf78`, `da4c5ee`, `a1d2bab`, `f4f8f9e`, `400d171`, `2c5901e`, `ee07e32`, `ae43289`.
- The Gitea web identity "HUSSAIN ALI" merged PR #5.
- **Conclusion:** strong evidence that the requester is Hussain. The only ambiguity is that AI tools (Codex, T3 Code) also ran in this clone.

### 4.2 Repository state

| Item | Finding |
|---|---|
| Remote | `origin = https://learn.reboot01.com/git/balafoo/bomberman-dom.git` (Gitea). Last local fetch 2026-11-17 21:56 +0300. **No fetch was done during this audit**, so the remote may hold newer work. |
| Working tree | clean; nothing untracked; no stash; no tags |
| Local branches | `main` (= origin/main), `feat/lopy` (= origin/feat/lopy, **2 unmerged commits**), `feat/hussain-completion` (= origin/feat/websocet `da4c5ee`, fully in main) |
| Remote branches | `feat/add-map-movement`, `feat/gameplay-powerups`, `merge/final-art`: fully in main. `feat/arena-display` (`34d0b76`): 17 commits not ancestors of main, but their code reached main through the squash `7aac0bb` (§6). |
| Hidden refs | 6 × `refs/t3/orchestration-v2/checkpoints/*` (T3 Code, 2026-11-17/18). **All six trees equal main's tree `fd064f8`**, so they hold no unique work (verified with `git rev-parse <c>^{tree}`). One `refs/codex/turn-diffs/*` ref equals the tree of `a1d2bab`. |
| Reflog | 52 entries. The clone was made 2026-10-26. On 2026-10-27 Hussain fast-forwarded and pushed main. On 2026-11-07 `origin/feat/gameplay-powerups` was force-updated from `f5399c6` to `fde9e2d` (Qasim rebase). The last action, on 2026-11-17, was a pull to `6ea4d36`. |
| Unreachable objects | `f5399c6` (Qasim's pre-rebase commit) and about 54 staged drafts of Hussain's files from 2026-10-27, superseded by `016cf78`. They are recoverable with `git cat-file -p <blob>` **until `git gc` prunes them**. |
| Pull requests visible | #5 `7894bd2` (feat/arena-display, merged by HUSSAIN ALI 10-27), #6 `294e893` (feat/add-map-movement, Bader 10-27), #8 `e84ec06` (merge/final-art, Bader 11-06), #9 `6ea4d36` (feat/gameplay-powerups, Qasim 11-11). #1–#4 and #7 cannot be seen from Git; check the Gitea UI. Much of Hussain's work reached main by direct push or fast-forward, without a PR. |

### 4.3 Merges that changed what runs

| Merge | Author / date | Effect |
|---|---|---|
| `8ecb810` | Bader, 2026-10-11 | TypeScript migration merge. Replaced Hussain's simple HTTP `main.ts`/`config.ts` with `application.ts`/`readServerConfig` (`/health` kept). Pinned TS 5.9.3 instead of ^7. |
| `51a2cc5` | Bader, 2026-10-17 | Merged main into feat/websocet. **Hussain's side won** for `rooms.ts`/`types.ts`, and `trackConnections` was kept as the default. |
| **`1cb5945`** | Bader, 2026-10-27 22:22, reached main via PR #5 `7894bd2` | **This is where the default switched.** Hussain's client entry was moved verbatim from `src/client/main.ts` into a new file, `src/client/lobby-preview.ts`. The default became Bader's `createClientApp`. `server/main.ts` took Bader's `enableOrchestrator: true`. `application.ts` routes `/ws` → orchestrator and `/ws/lobby` → Hussain's `trackConnections`. Hussain's copies of `input/controller.ts` and `rel3c.ts` (themselves copies of Bader's `2796d1c`) lost to Bader's newer versions. The merge message says: "route the lobby preview to its own transport to prevent duplicate dispatch". |
| `62bf955` | Qasim, 2026-10-27 | Deleted Qasim's own early `docs/GAME_RULES.md` and `docs/INTERFACES.md` (superseded by `docs/product`, `docs/technical`) |
| `7894bd2`, `294e893`, `e84ec06`, `6ea4d36` | — | Result tree equals the PR branch tip; nothing was resolved in these merges |
| `b8636af` | Qasim, 2026-11-11 | Renamed the preview route to `?client=lobby-preview` and wired the classic lobby to `?client=lobby`. It did **not** update `connection.ts:317`, which mis-routes the preview. |

---

## 5. Team contribution timeline

| Period | Person | Main work (commits) |
|---|---|---|
| 10-08 → 10-10 | Bader | Planning docs, PRD, rules, lobbies, architecture, art contracts |
| 10-09 → 10-11 | Hussain | Project init, HTTP `/health`, basic rooms + tests (`87cf7ab`, `2a71575`, `4e4ee79`, `3303748`), JS→TS (`7734c1b`) |
| 10-10, 10-15 | Qasim | Seeded map generation (`8c12588`), movement/collision/snapshot (`c9b3943`) |
| 10-12 → 10-17 | Hussain (feat/websocet) | WebSocket server (`af97975`), UUID (`be5c81b`), nickname (`8d02ab7`, `35a2389`), rematch names (`18808fc`), admission (`3b9da64`), clock ping/pong (`c0e3807`), map/visibility controls (`40575f8`), chat + rate limit (`9415660`, `7e8678c`), 20 s/10 s countdown (`c0ce0be`), movement match (`a1b1dc7`), C6 match limit (`465b12c`) |
| 10-12 → 10-17 | Bader | Placeholder arena, keyboard intentions, combat/match simulation (`a556a40`), orchestrator (`0478334`), router (`b08113c`), replay (`ac83822`), rematch (`f044870`), M1 qualification (`a2a03f1`), roster art (`9b49a54`) |
| 10-27 | Hussain / Bader / Qasim | Hussain: authority delivery, heartbeat, lobby movement (`016cf78`), fast-forward of main. Bader: merge `1cb5945`. PR #5 and PR #6. |
| 10-29 → 11-06 | Bader | Smooth top-down art, character animation sources, final art + map pieces (`7aac0bb`, PR #8) |
| 10-30 → 11-11 | Qasim | Map size choice, power-ups, gameplay (`fde9e2d`), final power-up balance (`2f1974e`), classic lobby → live match (`b8636af`, PR #9) |
| 11-07 | Hussain (direct to main) | Interactive lobby world (`f4f8f9e`), lobby asset pack (`400d171`) |
| 11-09 | Hussain (**feat/lopy, unmerged**) | Live chat validation, rate limit and confirmation (`ee07e32`), restaurant/fullscreen lobby (`ae43289`) |
| after 11-11 | — | No human commits in this clone |

**Commit counts on main:** Bader 55, Hussain 32, Qasim 11.

**Current ownership at HEAD (`git blame`, src / tests lines):**

| Author | src | tests |
|---|---|---|
| Bader | 9,463 | 6,486 |
| Hussain | 6,666 | 8,290 |
| Qasim | 1,828 | 809 |

Caveat: raw blame over-credits Hussain by about 1,000 lines. Commit `bfa51af` contains byte-identical copies of 32 of Bader's files. Commit `a1b1dc7` contains copies of Qasim's `src/game/*` files and of Bader's input files. Contribution size is not a measure of value.

---

## 6. Missing or overwritten contributions

**Short answer: no committed feature has been lost.** Every file Hussain added on main still exists at HEAD, except his own deletions: his implementation report, the JS→TS renames, and the root tsconfigs moved to `config/`. What changed is **which implementation runs by default**, plus one **unmerged branch**.

| Original feature | Original paths | Author | Original commit | Last known working | Changed by | Kind | Recoverable? | Conflicts with current architecture? |
|---|---|---|---|---|---|---|---|---|
| Default browser client (nickname, lobby, chat, countdown, movement HUD) | `src/client/main.ts` (old entry), `screens/nickname.ts`, `countdown.ts`, `gameplay/movement-input.ts`, `screens/match-movement.ts` | Hussain | `8d02ab7` … `a1d2bab` | Unverified (`logs/final-tests.log` 501/501 on 10-27 predates `a1d2bab`) | `1cb5945` (Bader) via PR #5 | merge resolution, moved verbatim to `lobby-preview.ts` | Still on main. Original: `git show a1d2bab:src/client/main.ts` | Yes: a parallel client. It is now also mis-routed (`connection.ts:317`) |
| Server stack as the `/ws` handler (connections, admission, codes, chat history, heartbeat, **20 s/10 s countdown**, movement match) | `src/server/{connections,websocket,rooms,chat,heartbeat,room-codes,matches,movement-match}.ts` | Hussain | `af97975` … `016cf78` | Unverified for the browser. **Today [PROTO] confirmed `/ws/lobby` still does 20 s wait → 10 s countdown → start.** | `1cb5945` (Bader) | rerouted to `/ws/lobby` | On main | Duplicates the orchestrator. Its **countdown logic is the reference for fixing P0 #2.** |
| Live-path chat validation, rate limit (`CHAT_RATE_LIMITED`), client confirmation/timeout | `src/server/orchestrator.ts`, `session/lifecycle.ts`, `state.ts` | Hussain | `ee07e32` (feat/lopy) | Unverified (only local test-results from 11-09) | never merged | branch-only | `git show ee07e32 -- src/server/orchestrator.ts src/client/session/lifecycle.ts` | **Merging feat/lopy conflicts in 10 files** (orchestrator.ts has 6 hunks). Port the chat part by hand instead. |
| Restaurant / fullscreen lobby layout | `screens/lobby-environment.ts`, `lobby-viewport.ts`, `lobby.css`, `docs/technical/{FULLSCREEN,RESTAURANT}_LOBBY.md` | Hussain | `ee07e32`, `ae43289` | Screenshots in local `test-results/` (11-09) | never merged | branch-only | `git show ae43289:<path>` | Conflicts in `screens.css`, `lobby.ts` and `shared/lobby-world.ts` (body size). **Not needed for submission.** |
| Host map/visibility control in orchestrator | `orchestrator.ts` `handleLobbyControl` | Hussain (lopy) / Qasim (main) | `ee07e32` vs `b8636af` | — | duplicated on main by `b8636af` | parallel reimplementation | Main already has it, plus map size | Do not restore |
| C6 match limit + HUD | `server/movement-match.ts`, `screens/match-movement.ts` | Hussain | `465b12c` | — | Live uses `game/match.ts` (Bader `a556a40`) + `hud/match-timer.ts` (`4abc94d`) | parallel implementation | On main (preview only) | No action |
| Heartbeat / dead-peer detection | `server/heartbeat.ts` | Hussain | `016cf78` | Unit tests | never wired into the orchestrator | not ported | On main | Low risk to port (P2) |
| Implementation report | `HUSSAIN_IMPLEMENTATION_REPORT.md` | Hussain | `016cf78` | — | `da4c5ee` (Hussain himself) | deletion | `git show 016cf78:HUSSAIN_IMPLEMENTATION_REPORT.md` | No |
| Arena-display review art bundles + exporter scripts | `public/assets/review/**`, `assets/source/players/**`, `scripts/art/*.py` | Bader | `bf04e5d` … `63a925b` | — | left out of squash `7aac0bb` | curated exclusion | `git show 34d0b76:<path>` | Code (incl. the `34d0b76` remote-walk fix) is **already on main** |
| One-player countdown test edits | `tests/client/lobby-integration.test.ts`, `tests/server/orchestrator.test.ts` | Qasim | `f5399c6` | — | rebase → `fde9e2d` | rebase drop | `git show f5399c6` (local object only) | Marked TESTING ONLY; not needed |
| Qasim's early rules/interface docs | `docs/GAME_RULES.md`, `docs/INTERFACES.md` | Qasim | `c6a8f1c` | — | `62bf955` (Qasim) | replaced by `docs/product`, `docs/technical` | `git show 77f8da5:docs/GAME_RULES.md` | No |
| 10-27 staged drafts | connection.ts, nickname.ts, connections.ts, rule-session.ts, tests | Hussain | never committed | — | superseded by `016cf78` | never committed | `git cat-file -p <blob>`, **at risk from gc** | No |

---

## 7. Recoverable work worth considering (do not merge branches wholesale)

| Priority | What | Source | How | Why |
|---|---|---|---|---|
| **P0** | 20 s wait → 10 s countdown → 4-player immediate countdown state machine | `src/server/rooms.ts:22-23,229-241,389-412` (main) + `tests/server/lobby-countdown.test.ts` | Port the logic into `GameOrchestrator`. Do not reroute `/ws`. | Fixes audit A07/A09 with already-tested logic |
| P2 | Chat validation + rate limit on the live path | `ee07e32`: `validateChatText`, `createChatAllowance` in `orchestrator.ts` | Re-apply by hand on current main (about 50 lines) | Team-approved rule; prevents chat spam during evaluation |
| P2 | Chat history for late joiners | `rooms.ts` history functions | Port if time allows | Evaluators may chat before the 2nd user joins |
| P2 | Heartbeat on `/ws` | `server/heartbeat.ts` | Attach in the orchestrator | Half-open sockets keep ghost players |
| P3 (after submission) | Restaurant/fullscreen lobby | `ae43289` | Rebase later | Visual only; conflicts in 10 files |

---

## 8. Complete feature inventory

Columns:
- **Exists?** Y / P (partial) / N.
- **Works?** comes from runtime evidence where it exists; otherwise it says "code only".
- **Required?** is relative to the official subject.

| Feature | Exists | Works? | Where | Conflicting copies / history | Required? |
|---|---|---|---|---|---|
| Main menu / entry | Y | Yes on `/`; **broken on `?client=lobby`** (nickname input ignores typing) [BROWSER] | `screens/entry.ts`; `classic-lobby.ts` | 3 entry UIs | Yes (nickname page) |
| Player identification (nickname) | Y | Yes [PROTO]; weaker than the approved character rules | `orchestrator.ts:253-267,430-437` | `shared/nickname.ts` unused live | Yes |
| Quick Play | Y | Yes [PROTO]; buggy after results-screen Leave [CODE] | `orchestrator.ts:363-378` | `rooms.ts` legacy | Team feature |
| Public / private lobbies, codes | Y | Yes [PROTO] | `orchestrator.ts:331-410` | `room-codes.ts` legacy | Team feature |
| Matchmaking | P | First-fit public room only | `orchestrator.ts:363-378` | — | Not required |
| Player counter n/4 | Y | Yes [PROTO][BROWSER] | `screens/lobby.ts:157,165`; `classic-lobby.ts:124` | — | **Yes** |
| Lobby chat + in-match chat | Y | Yes [PROTO]; no rate limit; no history for late joiners [PROTO][BROWSER] | `orchestrator.ts:544-600`; `screens/arena.ts:317-350` | Legacy `chat.ts`, `rooms.ts`; feat/lopy | **Yes** |
| Game countdown (20 s/10 s) | P | **No**: 10 s at the 2nd join [PROTO] | `orchestrator.ts:468-474` | Correct in `rooms.ts` (legacy) | **Yes** |
| Game initialization / sync | Y | Yes; identical `game:start` to all 4 clients [PROTO] | `orchestrator.ts:641-690` | `movement-match.ts` legacy | Yes |
| Map generation (walls fixed, blocks random) | P | Walls fixed: yes. **Blocks identical every match** | `match.ts:135-311`; `orchestrator.ts:654` | `game/map.ts` (unused) | **Yes** |
| Safe corner spawns | Y | Corners verified [PROTO]; escape routes code + unit tests only | `match.ts:96-131,261,302` | `map.ts` `hasEscapeRoute` (unused) | **Yes** |
| Movement / collision | Y | Yes [PROTO]; **2/3 real speed on this machine** | `movement.ts`; `match.ts:437-467` | `movement-compat.ts` adapter (not a fork) | **Yes** |
| Bomb placement | Y | Yes; capacity enforced [PROTO] | `match.ts:470-561` | — | **Yes** |
| Explosions / chains | Y | Yes [PROTO]; chains unit-tested | `match.ts:593-704` | — | **Yes** |
| Destructible blocks | Y | Yes [PROTO] | `match.ts:706-715` | — | **Yes** |
| Power-ups (Bombs, Flames, Speed + Poison) | Y | Unit tests pass [AUTO]; no live drop observed | `match.ts:46-81,945-970` | AGENTS.md:47 forbids Lily/Mercury items "without an inclusion decision", but PRD.md:281 records the 2026-11-08 finalization | **Yes** (3 types) |
| Lives (3) / damage / protection | Y | Yes [PROTO] | `match.ts:275,729-754` | — | **Yes** |
| Elimination | Y | Yes [PROTO] | `match.ts:748-751` | — | **Yes** |
| Win / draw | Y | Winner yes [PROTO]; draws unit-tested only | `match.ts:818-859` | — | Yes (winner) |
| Game timer (5 min) | Y | Present; runs about 7.5 real minutes on this machine [PROTO-derived] | `match.ts:34`; `hud/match-timer.ts` | `movement-match.ts` (not enforced) | Team feature |
| Bomb rain | Y | Live [PROTO] | `match.ts:861-894` | GAME_RULES.md:398 says outside initial rules | No (team extra) |
| Disconnect handling | P | Lobby removal + match forfeit work [PROTO]; no heartbeat on `/ws` | `orchestrator.ts:811-846` | `heartbeat.ts` legacy | Not explicitly |
| Reconnection | N | — | `lifecycle.ts:646` never called | Preview has a Connect button | Not required |
| Rematch | Y | Yes [PROTO] | `orchestrator.ts:273-330,480-512` | `rooms.ts` legacy | Team feature |
| Game-over / results screen | Y | `game:end` verified [PROTO]; UI seen in M1 evidence only | `screens/arena.ts:294-389` | — | Yes (winner shown) |
| Replay | Y | Not exercised today; **main FPS cost** | `src/client/replay/*` | — | Team feature (Bader) |
| UI / art / animations | Y | Lobby renders at 60 FPS [BROWSER]; lobby container overflows the viewport by 10–19 px [BROWSER] | `screens/*`, `public/assets/**` | three lobby skins | No (polish) |
| Sound effects | N | — | none in `src/` | — | Not required |
| Performance | P | **Arena 4–16 FPS** [BROWSER] | `app.ts:205-263`; `match-consumer.ts:518-668` | — | **Yes** |
| Networking / validation | Y | Envelope + 8 KiB cap; identity from socket [PROTO]; no rate limits; unbounded input queue | `websocket.ts:53-61`; `orchestrator.ts:602-639` | Strong validators exist only on legacy path | Yes (WebSockets) |
| Same-keyboard 2nd player / hitboxes | Y | Shipped in production UI | `testing/same-keyboard.ts`; `app.ts:106-124` | marked TESTING ONLY | No; should be hidden |

---

## 9. Official requirements traceability matrix

### 9.1 Source of requirements
- **Official subject (01-edu public master):**
  - `https://github.com/01-edu/public/blob/master/subjects/bomberman-dom/README.md`
  - audit: `…/bomberman-dom/audit/README.md`
  - inherited principles: `…/subjects/make-your-game/README.md`
- Downloaded copies are in the audit scratchpad (`subject/subject.md`, `audit.md`, `mym.md`).
- **Limitation:** the Reboot01 copy on learn.reboot01.com needs a login and was **not compared**. Someone must diff the Reboot01 subject and audit pages against the quotes below before relying on these percentages.
- The team PRD `docs/product/PRD.md:185-200` (R01–R14) matches the subject closely. It is a translation, not the source.

### 9.2 Requirement classes
- **Mandatory (subject):**
  - own mini-framework, no canvas/WebGL (L23)
  - nickname page (L48)
  - waiting page with a counter up to 4 (L48)
  - 20 s / 10 s start rule (L50-51)
  - chat over WebSockets (L25)
  - 2–4 players (L31)
  - 3 lives (L32)
  - whole map visible (L36)
  - fixed walls + random blocks (L37-38)
  - safe starts in corners (L39-40)
  - random power-up drops of Bombs/Flames/Speed (L42-46)
  - last player standing (L7)
  - 60 FPS, no frame drops, proper rAF, measured (L18-21)
- **Evaluation criteria:** audit questions A01–A22 (functional) and AB1–AB6 (bonus), listed in §9.3.
- **Technical restrictions:**
  - only the team's mini-framework
  - WebSockets
  - `requestAnimationFrame`
  - "layers minimal but not zero" (make-your-game)
- **Bonus (subject L57-66):** Solo/Co-op AI; extra power-ups (Bomb Push, Bomb Pass, Block Pass, Detonator, 1 Up); drop a power-up on death; 2v2; ghost after death. **None is implemented.** Poison and bomb rain are team items, not the subject's bonus list.
- **Team-defined:**
  - Breaking Bad theme and art
  - Quick Play / private lobbies / codes
  - host map and size choice
  - interactive Los Pollos lobby + RV departure
  - 5-minute limit
  - 1.5 s protection
  - poison pickup
  - bomb rain
  - rematch
  - replay
  - clock sync
  - approved nickname and chat rules
- **Optional (not required):** Ready gate (proposed, `PLAYABLE_STATE_PLAN.md`; must not replace the 20 s/10 s rule), grid-stepper movement rewrite, exact per-map walls, reconnection, sound.

### 9.3 Matrix (official audit questions)

Status keys:
- **VC** VERIFIED COMPLETE (runtime evidence; Chromium only, same machine)
- **IBU** IMPLEMENTED BUT UNVERIFIED
- **PI** PARTIALLY IMPLEMENTED
- **BR** BROKEN
- **NI** NOT IMPLEMENTED
- **UNK** UNKNOWN

| ID | Requirement (exact audit text, abridged) | Source | Implementation | Test evidence | Status | Missing work | Pri | Effort |
|---|---|---|---|---|---|---|---|---|
| A01 | "Was the mini-framework the only technology/framework used… canvas or Web-GL are not allowed." | audit L5; subject L23 | Rel3c views (`app.ts`); no canvas (grep + live DOM) | [BROWSER] 0 canvas | IBU | Confirm with Reboot01 that Bader's Rel3c counts as the team's framework; have its repo link ready | P1 | 0.5 h |
| A02 | "Were you asked for a nickname?" | L9 | `screens/entry.ts`; `orchestrator.ts:253-267` | [PROTO][BROWSER] | **VC** | Firefox check | — | — |
| A03 | "…redirected to a waiting page presenting a player counter?" | L11 | `screens/lobby.ts:157,165`; `orchestrator.ts:514-542` | [PROTO] playerCount; [BROWSER] all clients showed 4 players | **VC** | Consider a larger counter | — | — |
| A04 | "…did you have access to a chat?" | L13 | `screens/lobby.ts:168-201`; `orchestrator.ts:544-600` | [PROTO][BROWSER] | **VC** | — | — | — |
| A05 | "Did the player counter increment by 1?" | L17 | `orchestrator.ts:449-477,823-844` | [PROTO] | **VC** | — | — | — |
| A06 | "…can all users chat with each other in real time (using websockets)?" | L19 | `orchestrator.ts:577-588`; native `WebSocket` (`connection.ts:63`) | [PROTO] 2–4 clients | **VC** | Cross-machine check | — | — |
| A07 | "Wait 20 seconds with two users… After 20 seconds, did you get 10 second game start countdown?" | L21-23; subject L50 | **10 s countdown at the 2nd join** (`orchestrator.ts:468-474`) | [PROTO] countdown at +10.0 s, start at +10.0 s; `orchestrator.test.ts:186` asserts the current behaviour | **BR** | Port the wait/countdown state machine from `rooms.ts`; publish the wait deadline; show "waiting Ns" in the lobby; update tests | **P0** | 3–5 h |
| A08 | "After the 10 seconds did the game start?" | L25 | `orchestrator.ts:471-473,641-690` | [PROTO] `game:start` 10,016 ms after the countdown began | **VC** (re-check after the A07 fix) | — | P0 | in A07 |
| A09 | "As soon as the fourth player entered, did you get 10 second game start countdown?" | L27-29; subject L51 | The 4th join keeps the existing deadline | [PROTO] `game:start` 5,466 ms after the 4th join | **BR** | Same fix as A07 | **P0** | in A07 |
| A10 | "…able to move and place bombs?" | L31 | `input/controller.ts`; `match.ts:437-561` | [PROTO][BROWSER] | **VC** (feel degraded by FPS and clock) | Re-check after the FPS and clock fixes | P1 | 0.5 h |
| A11 | "Can players see the whole map at once?" | L33 | `screens/arena.ts:71-76` fit | `tests/client/arena.test.ts:18` [AUTO]; arena visible [BROWSER], not measured at all sizes | IBU | Check 15×15 at 1366×768 and 1920×1080 | P1 | 0.5 h |
| A12 | Stand by own bomb: "Did you lose 1 of your 3 lives?" | L35-37 | `match.ts:275,729-754` | [PROTO] 3→2 | **VC** | — | — | — |
| A13 | "Try to lose all your 3 lives… not able to play anymore?" | L39-41 | `match.ts:748-751,409-419` | [PROTO] 1→0, `game:end`; post-end bomb `MATCH_NOT_ACTIVE`; unit tests for `PLAYER_NOT_ACTIVE` | **VC** | Browser check of the eliminated view in a 3–4 player match | — | — |
| A14 | Bomb next to another player: "Did the other player lose a life?" | L43-45 | same damage loop | `tests/game/match.test.ts:171` [AUTO] only | IBU | 2-browser check | P0 (verify) | 0.25 h |
| A15 | Bomb next to a block: "Did the block disappear?" | L47-49 | `match.ts:706-715` | [PROTO] `block_destroyed` seen by both clients | **VC** | — | — | — |
| A16 | "Did the power ups appear in place of some of the blocks?" | L51-53 | `match.ts:717-727,763-786` | `tests/game/powerups.test.ts` [AUTO] only | IBU | Live check. With 2 players only 20% of blocks drop, which may look sparse. Flames can burn revealed pickups. | P1 | 0.25 h |
| A17 | "…at least 3 types of power ups?" | L55 | 4 kinds, `match.ts:46-54,945-968` | `match.test.ts:339` [AUTO] | IBU | Make sure the icons are distinguishable | P0 (verify) | 0.25 h |
| A18 | "Does the game run without frame drops?" | L57-59 | rAF loop `app.ts:205-263` | [BROWSER] arena median 100–133 ms per frame | **BR** | Fix the replay-capture hot path and the per-frame scene rebuild; record a Performance trace | **P0** | 6–12 h |
| A19 | "Does the game run at or around 60fps?" | L61-63 | same | [BROWSER] 4–16 FPS | **BR** | same | **P0** | in A18 |
| A20 | "Is paint used as little as possible?" | L65-67 | transforms used; filters and box-shadows on some nodes (`arena/arena.css:86,108`) | none | UNK | Paint-flashing review | P2 | 1–2 h |
| A21 | "Are layers used as little as possible?" | L69-71 | `will-change` only on lobby avatars and the RV (`lobby-world.css:24,30`) | none | UNK | Layers panel review | P2 | 0.5 h |
| A22 | "Are layers being promoted properly?" | L73 | No promotion on moving arena players, bombs or flames | none | PI | Add `will-change: transform` to players only; verify | P1 | 0.5–1 h |
| AB1–AB5 | Bonus: AI, extra subject power-ups, death drop, 2v2, ghost | L77-85 | none (death drop explicitly absent, `match.test.ts:436`) | — | NI | Optional after the P0 items | P3 | 1.5–10 h each |
| AB6 | "Do you think in general this project is well done?" | L87 | Theme, art, lobby, replay, tests | — | UNK | Subjective | — | — |

**Mandatory subject items not covered by a single audit question:**

| ID | Requirement | Status | Evidence / gap | Pri | Effort |
|---|---|---|---|---|---|
| M06 | 2–4 players | **VC** | 4 clients [PROTO][BROWSER]; 5th gets `ROOM_FULL` | — | — |
| M09 | Walls always in the same place | **VC** | `match.ts:134-154` | — | — |
| M10 | Blocks "generated randomly" | **PI** | Fixed seeds (`orchestrator.ts:654`, `match.ts:248`). Fix: pass `crypto.randomInt` seeds | **P1** | 0.5–1 h |
| M11 | Safe starting positions | IBU | Reserved lanes `match.ts:126-131`; escape-route test only on the unused `map.ts` | P2 | 0.5 h |
| M12 | Corners | **VC** | [PROTO] opposite corners for 2 players, four corners for 4 | — | — |
| M18 | Proper rAF + measured performance | PI | rAF used; no current trace | P1 | in A18 |

---

## 10. Actual test results (executed 2026-11-26)

### 10.1 Automated [AUTO]

| Command | Result |
|---|---|
| `npm run check` | **Pass**, exit 0 (36.5 s) |
| `npm test` | **Exit 1: 717 tests, 716 pass, 1 fail** on two runs. The failure is `tests/client/combat-replay-integration.test.ts:14`, "four real clients share combat and reproduce the final world offline" (`Missing combat publication`, timeout). It passes alone (3/3) and with `--test-concurrency=1` (**717/717**). The same flake shows in the team's 2026-11-07 logs. Load-sensitive, not a new regression. |
| `vite build --outDir <scratch>` | **Pass**, no warnings. JS 361.5 kB (108.9 kB gzip), about 29 MB total, mostly art. The build also ships `build_assets.py`, `.md` files and the asset preview from `public/`. |
| `npm run check:pieces` | **Pass**, 16/16 |
| Repo `dist/` | **Stale** (built 2026-11-09, before `b8636af`). `npm start` serves the old bundle unless you rebuild. |

Test history from local logs:

| Date | Result |
|---|---|
| 10-27 | 501/501 |
| 11-06 | 684/686 |
| 11-07 | 694/695 (same flake) |
| 11-09 | 705/705 |
| today | 716/717 |

Most server tests exercise the legacy `/ws/lobby` stack, so their pass rate says little about the shipped `/ws` path: `lobby-countdown`, `countdown-sync`, `lobby-admission`, `lobby-controls`, `chat`, `matches`, `movement-match`.

### 10.2 Protocol simulation over `/ws` [PROTO]

A scratch script used the repo's `ws` package with 2–4 bots. Run 2 had **55 checks pass, 0 fail**.

Working:
- nickname rules
- quick play, create and code join (including a lowercase code)
- `ROOM_FULL` and `MATCH_ALREADY_STARTED`
- host-only, waiting-only lobby controls
- chat to every member
- spoofed identity ignored
- identical `game:start` to all clients
- movement
- bomb accept and capacity refusal
- block destruction
- lives 3→0 with 1.5 s protection
- `game:end` winner
- disconnect and `player:leave` forfeit
- rematch into a shared new room
- countdown cancel/restart below 2 players

Failing or gaps:
- **countdown rule (A07/A09)**
- **2/3-speed clock**
- no chat history for late joiners
- weaker nickname rules
- error codes differ from the shared contracts (`INVALID_MESSAGE` for a bad version, `INVALID_CODE`, `CHAT_TEXT_INVALID`)
- no power-up dropped in these runs (20% chance)

### 10.3 Server timing [PROTO]
- In a 3,010 ms wall-clock window: **120 ticks (39.9/s), match time +2,000 ms, 40 `game:update` (13.3/s instead of 20)**.
- Plain Node `setInterval(16.67)` fires 39.2 times a second on this machine.
- The bomb fuse took about 4.4 s of real time.
- The approved catch-up policy in TIMING.md is implemented only in the legacy `matches.ts`.
- Linux and macOS may hide this; that is not verified.

### 10.4 Browser [BROWSER]

The runs used Chromium through a Playwright found in another local project. Nothing was installed and the output went to the scratchpad. **Firefox could not be tested** (no Playwright Firefox build).

| Script / check | Result |
|---|---|
| `tests/browser/lobby-game.ts` | **Fail.** It looks for a "Desert RV" button, but the label is "Desert with Cooking RV" (stale since `b8636af`). With the label patched in a scratch copy, it still fails the layout check: `.lobby-container` overflows by 10–19 px at 1024×576, 1280×720 and 1920×1080 (this passed on 11-09). |
| `tests/browser/multiplayer.ts` | **Fail.** It waits for `player:connected`, which `/ws` never sends (because of the preview mis-route) |
| `tests/browser/classic-lobby.ts` | **Fail.** On `/?client=lobby` the nickname input stays `""` after typing or `fill`, so every join button stays disabled |
| Default `/` with 4 Chromium contexts | **Pass.** Create lobby, join by code, all 4 clients show 4 players and receive `game:start`, the arena appears, a bomb is accepted, no console or page errors, 0 canvas |

Frame rate:

| Situation | Result |
|---|---|
| Lobby | 60 FPS (median 16.7 ms) |
| Arena, headless Chromium | about **10 FPS** (median 100 ms) |
| Arena, headed Chrome with GPU | about **7.5 FPS** (median 133 ms) |
| Arena over one match | 16 FPS at 0 s, 6 FPS at 5 s, **4 FPS at 40 s** |

CPU profile: 92% scripting. The top costs are Rel3c `recording/recorder.js bytes()` (1,175 ms), `TextEncoder.encode` (785 ms) and `sha256`. `replay/capture.ts:58-80` records every `game:update` (and calls `recorder.getStatus()`), and the recorder re-serializes the whole growing recording. That fits the frame rate falling over time, and it is **the most likely primary blocker** (inferred from the profile; not tested with recording disabled). The per-frame full-scene rebuild is a second cost (`app.ts:235-260`, `match-consumer.ts:518-668`, `state.ts:189-194`); the team rates it "Critical" in `PLAYABLE_STATE_PLAN.md:91-110`. Slow frames also stretch the 100 ms held-key refresh to 180–290 ms.

### 10.5 Not tested
- Firefox, Edge
- cross-machine play
- Node 24
- live power-up pickup
- live draw outcomes
- 60 s room expiry
- replay UI
- Vite dev and preview modes
- long-run memory
- a full-length 60 FPS qualification
- the M1 qualification report (`docs/technical/evidence/m1-qualification/`) is from 2026-10-17, on a different Rel3c commit and Node v26, so it is **not current evidence**

---

## 11. Bugs and technical debt

| ID | Issue | Pri | Evidence |
|---|---|---|---|
| D01 | Arena 4–16 FPS; replay capture re-serializes on every update; full scene rebuilt every frame | **P0** | §10.4 |
| D02 | Live lobby timing has no 20 s wait or 4-player trigger | **P0** | `orchestrator.ts:468-474` |
| D03 | Match loop runs one step per `setInterval` with no catch-up, so the clock runs at 2/3 speed on Windows | **P0** (evaluators likely use similar machines) | `orchestrator.ts:687-697` |
| D04 | No per-match random seeds | P1 | `orchestrator.ts:654-659`; `match.ts:248-249` |
| D05 | Results-screen Leave does not send `player:leave`, so the next join becomes a rematch | P1 | `app.ts:316-319`; `orchestrator.ts:272-273` |
| D06 | `?client=lobby` nickname input broken; the README directs people there | P1 | [BROWSER]; `README.md:33,77` |
| D07 | Bomb rain live, against GAME_RULES.md:398. It can remove lives or blocks during evaluator checks. Needs a Bader decision. | P1 | `match.ts:861-894` |
| D08 | No layer promotion for moving arena entities | P1 | `arena/*.css` (no `will-change`) |
| D09 | Stale `dist/`; the server binds to 127.0.0.1 by default (cross-machine needs `SERVER_HOST=0.0.0.0`) | P1 (process) | §10.1; `config.ts:3-6` |
| D10 | Tests mostly cover the legacy stack; the live orchestrator has about 8 direct tests plus 5 integration tests | P1 (risk) | §10.1 |
| D11 | Live chat has no rate limit or history; nickname rules are weaker than approved | P2 | `orchestrator.ts:253-267,544-600` |
| D12 | All three browser scripts stale or failing; lobby container overflows the viewport by 10–19 px | P2 | §10.4 |
| D13 | Flaky combat-replay test makes `npm test` exit 1 under default parallelism | P2 | §10.1 |
| D14 | No heartbeat on `/ws`; unbounded input queue; one socket can join several rooms; no try/catch around the tick loop (one exception crashes the server) | P2 | `orchestrator.ts` |
| D15 | Testing UI (same-keyboard partner, disclaimers, H hitboxes) visible in production | P2 | `app.ts:106-124`; `entry.ts:33` |
| D16 | `?client=lobby-preview` mis-routed to `/ws`; the whole `/ws/lobby` stack is dead in practice but still ships | P2 | `connection.ts:317` |
| D17 | Duplicate implementations: 2 map generators, 2 PRNGs, 2 room-code generators, 2 validators, 3 lobby UIs, 3 arena renderers | P3 (post-submission) | §2.5 |
| D18 | Rules import client types (`match.ts:18-26`); `as any` write (`app.ts:253`); direct DOM write (`arena.ts:88-95`) | P3 | §2.5 |
| D19 | Spawn corners not shuffled; Mike never assigned; both map themes share one wall pattern | P3 | `match.ts:96-103,261`; `orchestrator.ts:74` |
| D20 | Node 22 installed vs Node 24 required | P2 | environment |

**Outdated documentation (fix after code, before submission):**
- `PRD.md:6` says "Implementation status: Not started".
- `PROJECT_PLAN.md:13-14,349-350` describes gameplay as pending.
- `GAME_RULES.md:28-38` says the 20 s/10 s rule is implemented. That is true only on the legacy path.
- `README.md:38-40,199-242` describes `/ws/lobby` and `player:connected` as live, plus a Connect button that is not on the live path.
- `ARCHITECTURE.md:150-152` calls `rooms.ts` a scaffold, and its tree at `:828-839` lists files that don't exist.
- `AGENTS.md:47` conflicts with PRD.md:281 on the Lily/Mercury items.
- `Todo.md` is tracked although `.gitignore:68` lists it, and it still plans Socket.IO.

**Do not rewrite.** Every defect above is localized; no evidence supports a rewrite.

---

## 12. Submission readiness assessment

### 12.1 Verified mandatory requirements completion: **45% (10 / 22)**
- **Denominator:** the 22 functional audit questions A01–A22 from the official 01-edu audit (§9.3). Bonus questions are excluded.
- **Numerator:** questions with runtime evidence today ([PROTO] and/or [BROWSER]) showing the behaviour works: A02, A03, A04, A05, A06, A08, A10, A12, A13, A15.
- **The rest:**
  - **BROKEN:** A07, A09, A18, A19
  - **IMPLEMENTED BUT UNVERIFIED:** A01, A11, A14, A16, A17
  - **UNKNOWN:** A20, A21
  - **PARTIAL:** A22
- **Caveats:**
  - "Verified" here means Chromium on one Windows machine with Node 22. Firefox and cross-machine play are untested.
  - The audit text comes from the 01-edu public master, not the Reboot01 copy.
- **If the 4 BROKEN items and the 5 unverified items are fixed and checked, the ceiling is 19/22.** The remaining 3 (paint and layers) need a DevTools review.

### 12.2 Actual tested functionality: **71% (25 / 35)**
- **Denominator:** every distinct behaviour actually exercised at runtime today.
- **Passed (25):**
  1. server start + `/health`
  2. `npm run check`
  3. production build
  4. `check:pieces`
  5. nickname validation
  6. Quick Play
  7. private lobby
  8. code join
  9. full-room rejection
  10. mid-match join rejection
  11. host lobby controls
  12. lobby walking
  13. chat delivery
  14. identity-spoof protection
  15. countdown cancel/restart
  16. `game:start` sync
  17. movement
  18. bomb placement + capacity
  19. block destruction
  20. lives + protection
  21. elimination + winner
  22. disconnect forfeit
  23. rematch
  24. lobby 60 FPS
  25. 4-client default browser flow
- **Failed (10):**
  1. `npm test` exit code (flaky test)
  2. 20 s/10 s countdown rule
  3. server tick rate / match clock
  4. arena FPS
  5. `?client=lobby` entry
  6. `lobby-game.ts`
  7. `multiplayer.ts`
  8. `classic-lobby.ts`
  9. chat history for late joiners
  10. lobby viewport fit
- Behaviours that were not executed are not counted (§10.5).

### 12.3 Verdict
- **Not submission-ready today.**
- Gameplay correctness is mostly in place. **The blockers are performance (A18/A19), lobby timing (A07/A09) and server timing**, plus fixed maps and process items (rebuild, bind address, browser coverage).
- All of these fit in the four-day plan below.

---

## 13. Four-day recovery plan

Owners follow the Approved ownership in `PRD.md:350-354`:
- Bader: display, replay, performance
- Qasim: rules
- Hussain: server, rooms, countdown, chat

Per AGENTS.md, Bader decides scope questions (bomb rain, Ready gate, Rel3c confirmation). Hours are focused estimates.

### Day 1: Thu 2026-11-27, P0 fixes in parallel

| Task | What the player sees when done | Owner | Reviewer | Depends on | Hours | Done when |
|---|---|---|---|---|---|---|
| T1 Diagnose FPS | — | Bader | Hussain | — | 2 | A temporary local build with replay capture disabled shows the arena FPS with and without capture (do not commit the toggle unless agreed) |
| T2 Lobby 20 s / 10 s rule in the orchestrator | The lobby shows "waiting for players Ns". 2–3 players: 20 s wait then 10 s countdown. A 4th player: immediate 10 s countdown. | **Hussain** | Bader | — | 3–5 | `orchestrator.test.ts` and `lobby-integration.test.ts` assert 2/3/4-player timing; [PROTO] rerun matches A07/A09 |
| T3 Tick catch-up accumulator | Bombs explode at 3 s real time; movement at 3 tiles/s | Hussain (or Qasim) | Qasim | — | 1–2 | Measured ≈ 60 ticks/s of match time per wall second on Windows; bounded batch (TIMING.md 5-step cap) |
| T4 Random seeds per match | Each new match has a different block layout | **Qasim** | Hussain | — | 0.5–1 | A test shows two matches get different seeds; escape-route test on `match.ts` for 15/13/11 |
| T5 Bomb-rain decision | — | Bader decides; Qasim implements | — | — | 0.5 | Off (or flagged off) for evaluation unless Bader keeps it |
| **Checkpoint (end of day):** `npm run check`, `npm test --test-concurrency=1`, 2-browser smoke from `npm run build && npm start` | | all | | | 0.5 | |

### Day 2: Fri 2026-11-28, performance and correctness

| Task | Owner | Reviewer | Depends on | Hours | Done when |
|---|---|---|---|---|---|
| T6 Fix the replay-capture hot path (e.g. avoid per-update `getStatus`/full re-serialization; capture deltas or throttle; or fix in Rel3c through its own AGENTS.md process) while keeping basic replay | **Bader** | Qasim | T1 | 4–6 | Arena ≥ 55–60 FPS for a full match in Chrome; replay still plays |
| T7 Per-frame scene work: only changed entities, static walls once, layer promotion on players only | Bader | Hussain | T6 | 3–5 | Chrome Performance trace with 4 players + bombs + chat recorded and saved |
| T8 Results-screen Leave sends `player:leave` | Hussain | Bader | — | 0.5–1 | Leave → Quick Play lands in a fresh room (test) |
| T9 Port the chat validation + rate limit from `ee07e32` by hand (no branch merge) | Hussain | Qasim | T2 | 1–2 | `CHAT_RATE_LIMITED` test on `/ws` |
| T10 Fix or retire `?client=lobby`, and update the 3 browser scripts (label, layout overflow, endpoint) | Qasim | Hussain | — | 2–3 | `npm run test:browser:lobby` passes with a Playwright install |
| **Checkpoint:** FPS trace reviewed; full test suite; 4-browser match | all | | | 1 | |

### Day 3: Sat 2026-11-29, integration and evaluation rehearsal

| Task | Owner | Hours | Done when |
|---|---|---|---|
| T11 Full audit walkthrough A01–A22 in **Chrome and Firefox**, 2 and 4 players, **two machines** (`SERVER_HOST=0.0.0.0`, fresh `npm run build`) | all three | 3–4 | Each audit question has an observed result and a screenshot |
| T12 Paint-flashing and layer review (A20–A22) | Bader | 1–2 | Notes and screenshots |
| T13 Fix defects found in T11 | owner by area | 4 | Re-run the failing questions |
| T14 Run check and test on **Node 24** | Hussain | 0.5 | Both pass |
| T15 Confirm Rel3c acceptance and the Reboot01 subject text | Bader | 0.5 | Answer recorded |

### Day 4: Sun 2026-11-30, freeze and submit
- **Code freeze by midday.** Only P0 fixes after that.
- Update README run instructions (`npm ci`, `npm run build`, `npm start`, `SERVER_HOST`, the correct URL) and the stale statuses in §11. About 1–2 h, Hussain + Qasim.
- Hide the same-keyboard and testing UI in the production build, only if it is safe. About 1 h, Bader.
- Final clean-checkout setup on a second machine and a dry-run of the evaluation. About 2 h, all.
- Keep 3–4 h of buffer.

### Parallelization and dependencies
- **Day 1:** T1, T2, T3 and T4 are independent.
- **Day 2:** T6 → T7 is Bader's chain. T8, T9 and T10 run in parallel.
- **Day 3:** T11 needs T2–T7 merged. Integration happens through small PRs to `main`, one per task, reviewed by the listed reviewer.

### Preserve; do not touch now
- Art, assets and source records.
- The `merge/final-art` and `feat/arena-display` branches.
- The `/ws/lobby` legacy stack: leave it as it is; deleting it is post-submission cleanup.
- The `feat/lopy` branch: do **not** merge it (10 conflicts); keep it for later.
- Docs restructuring.
- The movement grid-stepper rewrite.
- Replacing the 20 s/10 s rule with a Ready gate: this would fail A07/A09.

### Postpone until after submission
- Bonus items: death drop, 1 Up, Bomb Pass, AI, 2v2, ghost.
- Restaurant lobby (`ae43289`).
- Reconnection.
- Unifying duplicate modules.
- Mike character, spawn shuffle, per-map walls.
- Sound.

---

## 14. Recommended next actions (in order)
1. **Team call today (15 min)** to agree on this plan:
   - Bader decides bomb rain and confirms Rel3c acceptance.
   - Someone opens the Reboot01 subject and audit pages and diffs them against §9.
2. **Hussain:** T2 lobby timing (port from your own `rooms.ts`), then T3 tick catch-up.
3. **Bader:** T1 FPS diagnosis with capture disabled. This decides how big T6 is.
4. **Qasim:** T4 random seeds, then T10 browser scripts and the `?client=lobby` input.
5. Before any `git gc`, decide whether the unreachable 10-27 drafts or `f5399c6` matter. Probably not, since they are superseded.
6. Always demo from a fresh `npm run build`. The current `dist/` is stale.

---

## 15. Unknowns and investigation limitations
- **Official requirements:** we used the 01-edu public master. The Reboot01 version was not accessible (login required), so the percentages in §12 are provisional until it is compared.
- **Remote state:** no `git fetch` was performed. Branches, PRs and teammates' newer pushes after 2026-11-17 21:56 are unknown. PRs #1–#4 and #7 cannot be seen from Git; check the Gitea UI.
- **Browsers:** Chromium only. No Firefox build was available. Playwright came from another local project folder (nothing installed). No cross-machine test.
- **Node:** tested on v22.19.0, not the required v24.
- **Performance:** short same-machine samples, not certification. The replay-recorder root cause is inferred from a CPU profile and was not confirmed by disabling capture, because that needs a code change.
- **Live paths not exercised:** power-up pickup, draw outcomes, the replay UI, the 60 s room expiry, Vite dev mode.
- **Side effects of the audit (none affect source or history):**
  - `git merge-tree --write-tree` (used to test feat/lopy conflicts) wrote about 81 loose, unreferenced objects into `.git/objects`. No ref, index or working file changed, and `git gc` removes them.
  - `.git/FETCH_HEAD` was rewritten at 14:50 by an external tool (likely IDE auto-fetch), not by the audit.
  - The public subject files were downloaded with a generic client; no project data was sent.
  - All servers started during the audit were stopped. Four pre-existing `node start.mjs` processes from 2026-11-23 were left running; they were not started by this audit.
- **Attribution:** contribution statistics are approximate (copy commits skew blame) and say nothing about the value of anyone's work.
- **Working files:** raw investigator reports, logs, scripts and screenshots are in the session scratchpad, not in the repo.
