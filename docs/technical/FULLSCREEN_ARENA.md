# Fullscreen combat arena

Bader approved the game-first live and replay composition on 2026-11-30. The
playable board takes the available browser content area at a uniform scale and
stays horizontally centered. It shows the full grid and its four corners. The
HUD uses the space beside the board when available and compact rows on narrow
viewports. The timer, inputs, and overlay text remain in screen space. The
viewport decision is recorded in the [style guide](../art/STYLE_GUIDE.md#approved-viewport-and-scaling).

## Live play

- The stage fits the selected map dimensions using the existing resize signal.
  Rel3c retains the board, terrain, and entity keys through resize and local
  overlays. Both maps use their existing terrain and sprites.
- Cards show portrait, nickname, character, hearts, bomb usage and capacity,
  range, speed, and status. Cyan marks the local player. The local connection
  state supplies **Disconnected**. Other clients receive an eliminated player
  state for departures through the existing authoritative match contract.
- The timer uses the confirmed match clock. It freezes during an authoritative
  pause or with the final publication. Controls reflect active play or spectating. Development hitboxes
  and same-keyboard tools remain in their development context.
- The configured chat key (T by default) opens the same room chat panel as the lobby. Closed chat shows confirmed
  room messages, including your own, as seven-second previews. Opening releases
  held gameplay keys and issues the existing sequenced stop when applicable.
  Enter sends through the existing session. The matching acknowledgement clears
  the draft and closes chat. Escape closes chat and preserves the draft. The
  input ignores submission during IME composition. After closing, movement
  needs a fresh press. Eliminated players and eligible players on Results can
  use the same room channel. [Shared chat implementation](ROOM_CHAT_UI.md)
- Escape opens the local menu over the live board. Settings, instructions, pause
  voting, and confirmed departure use the same screen and session.
  [In-game menu and multiplayer pause](IN_GAME_MENU.md)

## Match result and replay

The accepted terminal publication shows the winner or draw, its reason, final
lives, and frozen clock immediately. The centered card lightly dims the final
arena. Play Again shows a pending label until authoritative admission to the
shared Classic rematch lobby. Rejected requests stay on the result. Room
expiry or connection loss leaves the completed result and local replay available
and offers Leave Match for a fresh join. [Post-match policy](../product/POST_MATCH.md)

Watch Replay becomes available for the current match after its capture worker
finishes. The player sees preparation or an error while the existing playback
worker verifies and supplies frames. A separate fitted arena uses the recorded
roster, clock, and assets. Play/Pause, Restart, and Back to Results are available
offline. Leaving playback disposes its view and worker and restores results
focus. [Replay architecture](REPLAY.md)

## Implementation and checks

| Area | Files |
| --- | --- |
| Stage fit and HUD | [geometry.ts](../../src/client/arena/geometry.ts), [arena-stage.ts](../../src/client/screens/arena-stage.ts), [arena-stage.css](../../src/client/screens/arena-stage.css), [arena.ts](../../src/client/screens/arena.ts) |
| Chat and focus | [room-chat.ts](../../src/client/screens/room-chat.ts), [room-chat.css](../../src/client/screens/room-chat.css), [lobby.ts](../../src/client/screens/lobby.ts), [app.ts](../../src/client/app.ts), [state.ts](../../src/client/state.ts), [lifecycle.ts](../../src/client/session/lifecycle.ts) |
| Results and replay | [arena-results.ts](../../src/client/screens/arena-results.ts), [arena-results.css](../../src/client/screens/arena-results.css), [overlay.ts](../../src/client/replay/overlay.ts), [overlay.css](../../src/client/replay/overlay.css), [view.ts](../../src/client/replay/view.ts) |
| Browser acceptance | [fullscreen-arena.mjs](../../tests/browser/fullscreen-arena.mjs), [replay.ts](../../tests/browser/replay.ts) |

The Los Pollos panel and preview presentation are shared by lobby, arena, and
results. The stage, HUD, and result card use the lobby's dark plates, cyan
focus accents, and hazard-yellow primary actions. The screenshots below record
the original fullscreen arena rollout. Current chat screenshots are in the
[shared chat record](ROOM_CHAT_UI.md).

Set `BROWSER_AUTOMATION_MODULE` to an independently installed Playwright module
when it is outside Node's resolution path. `CHROME_EXECUTABLE` and
`FIREFOX_EXECUTABLE` can select installed binaries. Build before production runs.

```sh
npm run check
npm test
npm run build
node --import tsx tests/browser/fullscreen-arena.mjs --mode=production --browser=chromium --players=4 --map=super_meth_lab
npm run test:browser:replay -- --mode=production --browser=firefox --map=desert_rv
git diff --check
```

## Browser evidence

The browser checks use real WebSocket rooms on one Windows machine. They verify
the full board, all four corners, HUD clearance, no document scrolling, and
stable terrain nodes at 1024 × 576, 1280 × 720, 1366 × 768, 1920 × 1080,
2560 × 1440, 390 × 844, 1280 × 255, and 900 × 650. Opening chat releases the
held direction while the board bounds stay fixed. The checks also cover literal
text, IME, delivery, Escape, and fresh movement input.

In development and production, Chrome 158.0.8127.37 passed a four-client Super
Meth Lab match with overlapping explosions, damage, elimination, connection
loss, frozen results, room expiry, replay after expiry, and Leave. The production
run used the normal 60-second room lifetime. Firefox 157.0 passed a two-client
Desert RV match and shared rematch admission in both builds, including a held
request that kept results visible and rejected duplicate activation.
[Live browser measurements](evidence/fullscreen-arena/live-browser.json)

Four additional replay cases ran each browser and build across both maps.
Screenshot pixel checks verified painted terrain, walls, players, movement,
bombs, and flames. Playback checks also covered offline verification, pause,
restart, resize, Back and Escape, and worker disposal. The UI verification
checkout passed strict TypeScript, all 756 tests, and the standard Vite build
on Node 24.21.0 and npm 11.16.0. The combined working tree passed TypeScript
and the production build as well.

| View | Browser screenshot |
| --- | --- |
| Los Pollos reference | [Restaurant](evidence/fullscreen-arena/restaurant.jpg) |
| Super Meth Lab at 1280 × 720 | [Before](evidence/fullscreen-arena/before.png) · [Fullscreen](evidence/fullscreen-arena/after.png) |
| Two players | [Desert RV](evidence/fullscreen-arena/two-players.jpg) |
| Four players | [Super Meth Lab](evidence/fullscreen-arena/four-players.jpg) |
| Chat and spectating | [Chat open](evidence/fullscreen-arena/chat.jpg) · [Eliminated](evidence/fullscreen-arena/eliminated.jpg) |
| Results | [Final arena](evidence/fullscreen-arena/results.jpg) · [Rematch pending](evidence/fullscreen-arena/rematch-pending.jpg) |
| Connection and room | [Connection lost](evidence/fullscreen-arena/connection-lost.jpg) · [Room expired](evidence/fullscreen-arena/expired.jpg) |
| Replay | [Preparing](evidence/fullscreen-arena/replay-preparing.png) · [Active](evidence/fullscreen-arena/replay-active.png) · [Explosion](evidence/fullscreen-arena/replay-explosion.png) |
| Responsive examples | [1024 × 576](evidence/fullscreen-arena/gameplay-1024.jpg) · [390 × 844](evidence/fullscreen-arena/gameplay-390.jpg) · [2560 × 1440](evidence/fullscreen-arena/gameplay-2560.jpg) |

## Performance comparison

The existing browser performance harness ran two 30-second samples per build
with four Chrome 158 contexts at 1280 × 720, the 15 × 15 Super Meth Lab, and
capture enabled. It sends the same movement, bomb, and chat workload through
the normal socket on the Windows Ryzen 7 5700U host. Both builds used the same
base gameplay revision, `c0c707e`. All four samples recorded seven detonations,
including at least three in one publication, and zero page errors.
[Browser harness](../../scripts/perf/browser.mjs) · [Frame measurements](evidence/fullscreen-arena/performance.json)

| Build and sample | FPS | Median / p95 / p99 interval (ms) | Frames over 25 ms |
| --- | ---: | ---: | ---: |
| Before 1 | 55.70 | 16.7 / 16.9 / 50.0 | 37 |
| Before 2 | 54.47 | 16.7 / 17.0 / 49.8 | 38 |
| Fullscreen 1 | 49.29 | 16.7 / 33.4 / 83.3 | 156 |
| Fullscreen 2 | 48.76 | 16.7 / 33.4 / 98.7 | 141 |

The fullscreen build delivered the larger board with fewer DOM elements in
these samples. Frame pacing regressed in the first comparison. A later
baseline and exploratory CSS run both had a 33.3 ms median, a separate browser
cadence also observed in Phase 3. That pair could not validate a rendering fix
at the original cadence. The official R14 gate remains unmet. Native, stable
60 Hz profiling and cross-machine/browser-zoom qualification remain open.
[Phase 3 cadence measurements](../../reports/PHASE_3_STABILITY_REPORT.md#rendering-regression-check)
