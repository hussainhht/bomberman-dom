# Fullscreen Los Pollos lobby

**Follow-up redesign:** The [restaurant redesign record](RESTAURANT_LOBBY.md)
supersedes this record's 12 × 8 geometry, outside booths, camera margins and
scenery composition. The chat, input, HUD and network ownership below remain
in use. Verification here describes the earlier implementation.

Implemented for the user's Option B request on 2026-11-09 on the `/` client
and `/ws` orchestrator. The 2026-11-30 consolidation kept this fullscreen
lobby path as Classic Lobby. The older movement-only prototype and its
development transport were retired from startup, and removed on 2026-12-31
(commit 3dbed29).

## Presentation and authority

The lobby owns the browser content viewport (`100dvh`). A screen-space HUD sits
above a single translated, uniformly scaled DOM world. `fitLobbyViewport` fits
the original 672 × 448 px floor (12 × 8 tiles at 56 px) with space for the HUD.
The application's existing, disposed `ResizeObserver` supplies dimensions;
the camera does no animation-frame layout measurements. Resizing changes only
the camera transform. Sprite feet, object ground anchors, depth ordering, RV
threshold/portal, logical positions and server collision are unchanged.

Decorative ground covers the viewport in world units. Repeating exterior,
service-yard and facade textures, unused booth/vent/light/plant/bin artwork,
curbs and road markings extend the scenery around the fixed floor. The southern
barrier and eastern curb distinguish the edge of the walking area. The RV exits
through the service lane. Decoration never enters the shared map, collision
query, movement snapshots or boarding routes. There is no scene-wide cover
image, independent axis stretching, canvas, new simulation driver or new artwork.

The existing manifest supplies PNG dimensions and anchors. Reused runtime images
remain under `public/assets/Bombing_Bad_Lobby_Asset_Pack/public/assets/lobby/`:
all previous floor/wall/furniture/detail and registered RV layers, plus
`booth-red`, `booth-yellow`, `kitchen-ventilation`, `industrial-light` and
`exterior-boundary`. Player sprite metadata and animation clocks are retained.

Room/Copy/visibility, crew count/countdown, destination and Host controls occupy
three compact HUD plates. Nicknames/Host labels remain over characters. Movement
and chat hints sit at the bottom. The existing same-keyboard testing controls
remain available under a collapsed Keyboard test menu. They no longer occupy a
permanent page band.

The preview already had Host map/visibility contracts, but the default
orchestrator did not handle them. The default now validates those existing
messages against connection-owned membership, current Host and phase/deadline.
Map selection locks at countdown and is passed to the existing match factory;
visibility affects real Quick Play admission. Rematches inherit the destination.
This does not implement the preview's map-size setting or change combat's 13 × 11
geometry, countdown policy, character assignment or match rules.

## Chat and input

The [shared room chat component](ROOM_CHAT_UI.md) now owns the Los Pollos
panel, previews, keyboard, and composer across the connected lobby, arena, and
results. This section records the original lobby behavior that the component
carries forward.

T opens/focuses chat, excluding editable fields, repeats, composition and browser
shortcuts. Before opening, both existing keyboard controllers clear held keys
and send the established sequenced stop while the old destination is usable.
While chat is open, gameplay shortcuts are suppressed even if the floor receives
focus. Closing requires fresh movement presses. Existing Rel3c semantic input
resets handle window blur/hidden tabs; the view resets input again on disposal.

Enter submits through the existing session/WebSocket owner. Shared Unicode/text
validation runs before sending; one pending correlated request prevents duplicate
sends. The draft clears and chat closes only after accepted `request:result`
with the matching request and room. Validation/rate/delivery failures keep the
draft and show feedback. A ten-second missing-confirmation timeout preserves the
draft and explains delivery uncertainty; it never automatically resends. Escape
closes without sending and retains the draft. IME composition Enter commits
normally without sending. Focus effects run outside rendering/native handlers;
focused composers/selectors are handed off before removal/disabling.

Closed chat has no history/composer DOM. Up to three live previews disappear
automatically after seven seconds, with a single view-owned timer. Open chat has
a scrollable history (the existing 100-message client limit), sender names and
safe DOM text. Incoming messages never take focus. The default server now reuses
the existing shared validation and per-connection three-token/two-second-refill
chat allowance from the preview. Room delivery and sender identity remain owned
by the socket. Switching rooms clears the previous room's chat history. No new
backend, transport, initial-history protocol or automatic reconnection is added.

Lobby scope disposal cancels preview/copy timers, scoped observers/scheduled
work and input; session exit/disposal cancels pending acknowledgement timers.
Retired chat outcomes are ignored through a bounded request-ID set, including
late rejections after leaving a room.
The existing server-deadline final three seconds still drive boarding/departure.
Only `game:start` enters combat, including with a composer open or a frozen tab.

## Files

- `src/client/screens/lobby.ts`, `lobby.css` own the HUD and playground scope.
  `room-chat.ts` and `room-chat.css` supply the shared chat UI. `lobby-world.ts`
  owns the playable scene.
- `src/client/screens/lobby-viewport.ts`, `lobby-environment.ts`: camera and
  decorative-only coverage.
- `src/client/app.ts`, `state.ts`, `input/rel3c.ts`: commands, plain UI state,
  screen ownership, editable detection and input/focus integration.
- `src/client/screens/screens.css`: remove the old lobby page panels.
- `src/client/session/lifecycle.ts`: correlated chat completion, settings,
  room-local history and pending-request cleanup.
- `src/server/orchestrator.ts`: reuse existing Host settings/chat helpers in
  the default server; pass the selected destination into match initialization.
- `tests/client/lobby-viewport.test.ts`, `lobby-integration.test.ts`,
  `session.test.ts`, `tests/browser/lobby-game.ts`: camera invariants, real
  transport/authority, delivery and browser interaction/regressions.

## Verification and limits

Checks use Node 24.21.0 / npm 11.16.0 and the built Node application on port 3099.
No dependency or lockfile changes are required. Test artifacts are ignored under
`test-results/`.

| Check actually executed | Result |
| --- | --- |
| `npm run check` | PASS, all three strict TypeScript projects |
| `tsx --test --test-concurrency=1 "tests/**/*.test.ts"` | PASS, 705 tests, no failures/skips |
| Focused session/lobby socket tests after the late-outcome guard | PASS, 14 tests |
| `npm run build` / `vite build` | PASS, 135 modules; no dependency changes |
| `npm run test:browser:lobby` | PASS, Chromium 151.0.7922.34, four real browser clients |
| `npm run test:browser:lobby -- --browser=firefox` | PASS, Firefox 157.0, four real browser clients |
| Direct development-app disposal through its existing public export | PASS: detached DOM, closed socket, no late movement after keys/resize, no browser errors |
| `git diff --check` / local Markdown link checks | PASS |

The default browser runs cover 1024 × 576, 1280 × 720, 1366 × 768, 1920 × 1080,
2560 × 1080, 600 × 900 and 390 × 844; viewport bounds/no scrolling, uniform camera,
stable tiles/props/avatar nodes, actual artwork loads, Copy in Chromium, Host map
and visibility changes, guest restrictions, countdown locking, four facings,
sequenced stops, T focus, preserved Escape drafts, validation/rate feedback,
repeated Enter, safe text, preview expiry, simulated composition, real shared
chat/movement, cancellation, reduced motion, clipped RV boarding, departure,
frozen-client catch-up in Chromium and real selected-map arena movement/bombs.
A composer remains focused during the authoritative match transition. Both
browsers finish with zero page/console errors. Screenshot inspection includes
desktop, FHD, ultrawide, portrait and open-chat/departure views.

Performance is not fully qualified. Chromium's two-second four-browser sample
had median 16.7 ms / p95 16.8 ms with no intervals over 25 ms. Concurrent
four-window headless Firefox samples remained variable (the final workflow
sample had median 50 ms, p95 116.66 ms). A separate four-player room with one
rendered Firefox client and three real socket clients measured median 16.66 ms,
p95 16.68 ms, with four of 117 intervals over 25 ms. These are different
workloads; neither proves sustained 60 FPS or cross-machine performance.
Static scenery is isolated for painting, and translucent shading is limited
to the edges. Diagnostic comparisons are retained separately from acceptance
measurements in `test-results/`.

At the time, `npm run test:browser` still exercised the preview, which the
2026-11-30 consolidation later retired. Its chat
separation assertion at `tests/browser/multiplayer.ts:112` fails at constrained
sizes. The same overlap was reproduced using all four original HEAD stylesheet
sources with unchanged preview JS/server: at 1366 × 650, log bottom 544.44 px,
composer top 531.78 px. This existing preview layout issue was not changed.
New lobby CSS uses a distinct decorative-environment class and scopes shared
chat classes to the fullscreen lobby to avoid affecting that preview.

The supported portrait
fallback fits the complete floor at a smaller scale and fills the remaining
height with the existing exterior tiles. The pack has no additional illustrated
restaurant panorama for that extra space. The original small RV-to-collider
compromise is retained; see [asset integration](LOBBY_ASSET_INTEGRATION.md).
Cross-machine, OS IME and sustained performance qualification remain separate
from same-machine browser checks and short display samples.
