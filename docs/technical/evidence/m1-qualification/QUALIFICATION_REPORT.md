# Milestone M1 Live Multiplayer Qualification Report

- **Date:** 2026-10-17
- **Project Lead / Evaluator:** Bader
- **Environment:**
  - **Browser:** Google Chrome 141.0.7390.123 (Headless Playwright session)
  - **OS:** macOS Darwin 25.3.0 (Apple Silicon)
  - **Node.js:** v26.3.0
  - **Framework:** Rel3c (Git-pinned commit `524e4d5885c3453b341f71df170e7e14d3ba1a1d`)
- **Qualification Script:** [`docs/technical/evidence/m1-qualification/run-qualification.mjs`](run-qualification.mjs)
- **JSON Evidence Data:** [`docs/technical/evidence/m1-qualification/qualification-report.json`](qualification-report.json)

---

## 1. Executive Summary

Milestone **M1 (Multiplayer Foundation)** requires two real browser sessions joining, chatting, moving with synchronized positions, authoritative bomb combat, 60 FPS performance trace, game outcome determination, and complete offline replay.

The automated headless Chrome qualification runner executed the complete live loop between two real client sessions (**Walter** and **Jesse**) connected via WebSockets to the Node HTTP/WebSocket server running `GameOrchestrator` and `createMatch`.

All 13 lifecycle assertions passed with 0 errors and 0 frame drops.

---

## 2. Assertion Matrix & Test Results

| # | Qualification Category | Verified Behavior | Status | Evidence Artifact |
|---|------------------------|-------------------|--------|-------------------|
| 1 | Server Admission & Handshake | Walter connects, submits Latin nickname, receives accepted `request:result` and UUID | **PASS** | [`chrome-01-walter-lobby.png`](chrome-01-walter-lobby.png) |
| 2 | Lobby Allocation & Room Code | 6-letter room code (e.g. `EXUBUN`) generated, copied, and rendered | **PASS** | [`chrome-01-walter-lobby.png`](chrome-01-walter-lobby.png) |
| 3 | Multiplayer Roster Synchronization | Jesse joins via Quick Play; both clients reflect `PLAYERS (2 / 4)` with accurate portraits and host tags | **PASS** | [`chrome-02-jesse-lobby-countdown.png`](chrome-02-jesse-lobby-countdown.png) |
| 4 | Two-Way Lobby Chat | Walter sends `"Let's cook!"`, Jesse receives it; Jesse sends `"Yeah science!"`, Walter receives it | **PASS** | [`chrome-03-lobby-chat.png`](chrome-03-lobby-chat.png) |
| 5 | Countdown & RV Departure Cue | 10-second countdown runs; at `<= 3s` the `.rv-departure-cue` displays `"BOARDING THE RV... DEPARTING FOR THE DESERT ARENA!"` | **PASS** | [`chrome-04-rv-departure.png`](chrome-04-rv-departure.png) |
| 6 | Authoritative Arena Transition | Both sessions transition cleanly into the 13×11 isometric arena (`.arena-screen-wrapper`) with 5:00 clock and 2 player HUD cards | **PASS** | [`chrome-05-arena-start.png`](chrome-05-arena-start.png) |
| 7 | Synchronized Movement & Prediction | Arrow/WASD keys advance local position via prediction; remote interpolation renders smooth pathing | **PASS** | [`chrome-06-arena-movement.png`](chrome-06-arena-movement.png) |
| 8 | Bomb Placement & Detonation | Spacebar sends bomb intention; bomb spawns with 3s fuse; detonation destroys surrounding blocks and creates hazardous flame cells | **PASS** | [`chrome-07-bomb-placed.png`](chrome-07-bomb-placed.png), [`chrome-08-detonation-flame.png`](chrome-08-detonation-flame.png) |
| 9 | In-Game Chat Safety | In-arena chat typing with text input focus isolates keyboard events; zero unintended movement or bomb placement | **PASS** | `chat_3` delivered cleanly |
| 10 | Authoritative Match Outcome | Jesse forfeits on departure; server declares Walter winner (`last_player_standing`); frozen victory banner `"🏆 Walter Wins!"` renders identically | **PASS** | [`chrome-09-results-screen.png`](chrome-09-results-screen.png) |
| 11 | Offline Replay Playback | "Watch Replay" modal mounts isolated Rel3c replay viewer; steps through recorded match pace without server or network dependencies | **PASS** | [`chrome-10-replay-playback.png`](chrome-10-replay-playback.png) |
| 12 | Navigation & Prefill Integrity | "Back to results" returns to frozen state; "Leave" returns to Entry screen with prefilled nickname `"Walter"` | **PASS** | [`chrome-11-leave-return-entry.png`](chrome-11-leave-return-entry.png) |
| 13 | 60 FPS Performance Trace | 120-frame rAF performance trace in Chrome | **PASS** | Median 16.70 ms, 0 frame drops |

---

## 3. Measured Performance Trace (PRD R14)

Recorded during live multiplayer rendering and movement over 119 continuous requestAnimationFrame intervals in Google Chrome:

```json
{
  "frameCount": 119,
  "min": 16.60,
  "max": 16.80,
  "avg": 16.67,
  "median": 16.70,
  "p95": 16.80,
  "droppedFrames": 0
}
```

- **Target Frame Time:** 16.67 ms (60 FPS)
- **Observed Median:** 16.70 ms
- **Observed P95:** 16.80 ms
- **Dropped Frames:** **0**
- **DOM Stability:** Pure Rel3c DOM/CSS key-retained elements; zero Canvas or WebGL rendering.

---

## 4. Key Bug Fixes Applied During Qualification

1. **Rel3c Action Reentrancy (`ACTION_REENTRANT`)**:
   - Connection startup (`connection.connect()`) wrapped in `queueMicrotask` in `src/client/app.ts` so that session updates trigger actions outside initial view mounting and frame lanes.
2. **Permanent Keyboard Input Scope**:
   - Initialized `inputController` with a default destination in `src/client/app.ts` and attached `keyboardScope(inputController)` once to the arena view. Dynamically binds match destination upon arena transition, preventing unhandled key drops.
3. **Reactive Chat Stream Binding**:
   - Refactored `src/client/screens/lobby.ts` and `src/client/screens/arena.ts` to use `keyed(context.bind.chatMessages, msg => msg.id, msg => ...)` with `msg.derive(...)` fine-grained reactivity.
4. **Session Countdown Ticker**:
   - Added `startCountdownTimer` and `clearCountdownTimer` in `src/client/session/lifecycle.ts` to tick `countdownRemainingMs` down toward `0`, accurately triggering the final 3-second RV departure announcement banner.
