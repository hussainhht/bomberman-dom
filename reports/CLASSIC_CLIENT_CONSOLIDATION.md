# Classic Client Consolidation

Bombing Bad has one supported application at `/`. Classic Entry opens the tiled
Los Pollos lobby. The server starts the fullscreen arena over the same session.
Results offer Play Again, Watch Replay, and Leave Match. The 2026-11-30 decision
retired the alternate Modern Client and the old movement preview. [Client decision](../docs/technical/ARCHITECTURE.md#approved-single-classic-client)

## Previous and current structure

The first lobby and movement implementation supplied a standalone networking
and presentation prototype. When the live combat application took over the
root URL, the prototype moved to a preview with separate rooms. The
alternate entry and lobby were later wired into the live session to keep the
older roster and map controls available. This produced two live presentations
and a separate prototype. The alternate restaurant-art entry lived in
`classic-lobby.ts` despite its role as the Modern Client in the current
decision. [Networking history](../docs/technical/HUSSAIN_NETWORKING.md) · [Recovery audit](PROJECT_RECOVERY_AUDIT.md)

| Area | Before | After |
| --- | --- | --- |
| Bootstrap | `main.ts` selected the gameplay app, the separate lobby preview, or a local arena and art fixture | `main.ts` mounts the Classic gameplay app or an explicit local fixture |
| Entry and waiting room | `app.ts` selected either `entry.ts` and `lobby.ts` or the alternate screens in `classic-lobby.ts` | `entry.ts` and `lobby.ts` supply the single live entry and waiting room |
| Live navigation | The alternate branch reset its layout and URL at match start | Entry, lobby, arena and results stay on the root URL and use one session controller |
| Bookmarks | `client=lobby` selected the alternate screens and `client=lobby-preview` selected the prototype | Bootstrap removes the obsolete `client` parameter and keeps unrelated query parameters, including development fixture options |
| WebSocket runtime | `/ws` and `/ws/lobby` routed to separate handlers. The prototype used a separate adapter and singleton | `/ws` serves live play through the orchestrator. The session owns the connection. The optional same-keyboard testing helper opens a connection for its distinct test player |
| Chat, combat and replay | Both live entry paths reached the shared combat and replay code. The prototype carried separate state and UI | Classic uses the existing shared room chat, arena, results and worker-backed replay |

The application keeps its existing Rel3c package pin and public APIs.
Development and built preview forward `/ws` through Vite. Node serves that
endpoint directly with the production build. [Bootstrap](../src/client/main.ts) · [Client application](../src/client/app.ts) · [Server application](../src/server/application.ts) · [Vite proxy](../vite.config.ts)

## Removed files and migrated coverage

- The alternate screens and stylesheet were removed from
  `src/client/screens/classic-lobby.ts` and `src/client/styles.css`.
- The preview application and its screen/input wiring were removed from
  `src/client/lobby-preview.ts`, `src/client/screens/nickname.ts`,
  `src/client/screens/match-movement.ts`, and
  `src/client/gameplay/movement-input.ts`.
- The preview connection singleton and URL selector were removed from
  `src/client/network/connection.ts`. The adapter from
  `src/client/network/requests.ts` moved to the test fixtures for the legacy
  contract tests that still need it. [Legacy request fixture](../tests/fixtures/legacy-requests.ts)
- The preview scene and its frame sampler were removed from
  `src/client/screens/lobby-scene.ts`. The live lobby still uses
  `departurePresentation`. The preview countdown ticker was removed from
  `src/client/countdown.ts`. The surviving session uses the shared
  `remainingSeconds` helper.
- The singleton authoritative routing registry was removed from
  `src/client/network/authoritative.ts`. The standalone receiver still covers
  its contract. The shared chat stylesheet lost the retired waiting-lobby
  selector.
- The preview client suites in `tests/client/chat.test.ts`,
  `tests/client/lifecycle.test.ts`, `tests/client/lobby-connection.test.ts`,
  `tests/client/movement.test.ts`, and `tests/client/nickname.test.ts` were
  retired. Browser scripts target the live root entry, with a direct
  regression for obsolete bookmarks. Legacy server helpers still serve
  focused test coverage, and live socket coverage runs through the
  orchestrator. The surviving session now has direct checks for bounded and
  deduplicated chat history, rematch history reset, and countdown rounding.
  [Classic browser suite](../tests/browser/classic-lobby.ts) · [Live lobby integration suite](../tests/client/lobby-integration.test.ts) · [Live session tests](../tests/client/session.test.ts) · [Application routing tests](../tests/server/application-routing.test.ts)
- The alternate client's public copies of `public/assets/lobby/los_pollos_sample.png`
  and `public/assets/lobby/cooking_rv_sample.png` were removed. The byte-identical
  originals, prompts and hash record are retained under
  `assets/source/hussain/`. [Source record](../assets/source/hussain/SOURCE_RECORD.md)

## Shared behavior and resources

The root entry and tiled lobby keep their existing presentation. Host map size,
destination and visibility, authoritative lobby movement and boarding, room
chat, and all admission modes use the surviving session. The shared countdown
and lobby presentation helpers still support that flow. The runtime keeps
the tiled restaurant pack, RV layers, fonts, character art, both arena maps
and combat assets. [Lobby design](../docs/technical/RESTAURANT_LOBBY.md) · [Shared chat](../docs/technical/ROOM_CHAT_UI.md)

The shared combat path retains player collision, prediction and
reconciliation, server tick and publication scheduling, and keyed terrain
and entities. Rematch, disconnect and expiry follow the same session policy.
Offline playback still verifies and renders captured data with workers. The
arena and art fixtures remain available at their explicit development
queries. [Movement](../docs/technical/MOVEMENT_CHECKS.md) · [Timing](../docs/technical/TIMING.md) · [Fullscreen arena](../docs/technical/FULLSCREEN_ARENA.md) · [Replay](../docs/technical/REPLAY.md)

## Verification

Strict TypeScript checking, the production Vite build, and `git diff --check`
passed. Bundle and public asset scans confirmed removal of the preview route
and both illustrations. New links in the changed documentation resolved.

The full Node suite passed all 729 tests with
`npm test -- --test-concurrency=4`. A default-concurrency run alongside
other verification passed 728 of 729 cases. Its clock probe exceeded the
100 ms tolerance by 11.6 ms. The capped-concurrency run passed that probe.

| Browser and server | Map and players | Observed coverage |
| --- | --- | --- |
| Chrome 158 development | Desert RV, 2 | Root Classic entry, old bookmark normalization, preserved fixture queries, nickname input and validation, public and private admission, Host controls, lobby walking, chat preview, countdown, shared combat and results, replay, rematch, Leave, and explicit reconnect |
| Firefox 157 production | Super Meth Lab, 2 | Same Classic entry and lobby flow, map size and destination reaching combat, results, visible replay and rematch |
| Chrome 158 production | Super Meth Lab, 4 | Fullscreen board, shared chat, combat inputs, results, connection loss, room expiry, offline replay after expiry, and Leave |
| Firefox 157 development | Desert RV, 2 | Fullscreen board, shared chat in lobby, arena, and results, combat, Play Again, and one chat delivery in the new room |
| Firefox 157 production | Desert RV, 2 | Staged collision and pickup scenarios using connected browsers, with offline replay |
| Chrome 158 production | 5 clients | Private room admission, Unicode chat and room isolation, four-player arena, and explicit rejection of the fifth player |
| Firefox 157 development | 5 clients | Private room admission, exact Unicode chat and previews, lobby input, four-player arena, and explicit rejection of the fifth player |
| Chrome 158 production | 2 players | A seed-controlled speed pickup scenario exercised bomb placement, explosion, pickup, speed upgrade and removal |
| Chrome 158 production | Super Meth Lab, 4 | Staged contact under jitter, speed upgrades, rendered player separation, crossing after elimination, and offline replay |
| Chrome 158 production | Super Meth Lab, 2 | Two consecutive instrumented matches, retained replay during rematch, and offline replay after the final room expired |

The screenshot review confirmed the compact nickname card and tiled Los Pollos
room with Host controls. The route check confirmed one live `/ws` connection
per ordinary player session across healthy transitions. Separate fixture pages
opened without a game connection. Entry and lobby captures are in
`test-results/classic-dev-chrome-desert/` and
`test-results/classic-production-firefox-lab/`. [Root journey test](../tests/browser/classic-lobby.ts) · [Fullscreen test](../tests/browser/fullscreen-arena.mjs) · [Collision test](../tests/browser/player-collision.mjs)

The screenshot review also confirmed terrain in the Super Meth Lab results
overlay and the active Desert RV replay. The immediate transition captures
showed the board and player labels ahead of the remaining art. Local examples
are `test-results/shared-room-chat/production-chromium-4-super_meth_lab/results.jpg`
and `test-results/player-collision/production-firefox-2-desert_rv/04-offline-replay-contact.png`.
An earlier Chrome development collision run timed out at the staged jitter
contact step. The production run passed that case.

The restarted local development stack served Classic at the default URL and
accepted lobby creation through the Vite `/ws` proxy.

The repeated-match probe measured two pending animation-frame requests at
entry and results. Results stayed at 41 JavaScript listeners across rounds.
Leave returned to one document with 39 listeners and released all game
sockets and replay workers. The local evidence is in
`test-results/replay/phase3-classic-verify-2-lifecycle/`.

## Remaining qualification

The two instrumented Chrome rounds averaged 51.8 and 59.1 FPS. Long-duration
60 FPS and no-frame-drop qualification therefore remain open. The browser
runs used separate contexts on one machine. Cross-machine play and the R04
evaluator clarification also remain submission gates. Browser automation
requires a separate Playwright installation and browser binaries.
[Submission requirements](../docs/product/PRD.md#8-delivery-and-verification)
