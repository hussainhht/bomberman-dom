# Shared room chat

Bader approved the Los Pollos chat as the reference for connected screens on
2026-11-30. Classic Lobby, the fullscreen arena, and eligible
results all mount [room-chat.ts](../../src/client/screens/room-chat.ts) with
[room-chat.css](../../src/client/screens/room-chat.css). The panel, composer,
history, message rows, close and send buttons, key hint, and notification style
come from that component. The arena uses its existing board gutter for placement.

## Preview and input behavior

- With chat closed, the latest three server-confirmed messages can appear in the
  bottom-left preview, including the local player's messages. Each shows the
  sender and literal message text and fades over its seven-second lifetime.
  A single timer removes expired rows. Reduced-motion mode keeps the text steady
  and removes it at the same deadline.
- The preview is pointer-transparent and leaves focus and held gameplay input
  alone. When the player opens chat, the existing sequenced stop releases held
  keys and the composer receives focus. Previews are hidden while the composer
  is open. Confirmed messages still enter the feed, and closing chat reveals
  any remaining previews at their current age.
- The configured chat binding (T by default) opens chat and suppresses the opening key's repeats. Enter submits, Escape
  closes, and Send and Close use the same handlers. IME composition and editing
  shortcuts keep their normal behavior. Closing returns focus to the lobby
  floor, arena, pause overlay, or result. The next move needs a fresh press.
  The same chat and previews continue through voting, freeze, and resume.
  [Keyboard priority and settings](IN_GAME_MENU.md#keyboard-and-settings)
- The existing acknowledged send clears the draft after acceptance. Validation,
  rate limiting, rejection feedback, and the pending timeout remain in the
  existing [session and transport](CHAT_CHECKS.md) behavior.

## Lifetime and ownership

[ClientSessionController](../../src/client/session/lifecycle.ts) owns the one
socket subscription, ordered 100-message history, room filtering, and send
correlation. Chat-only deliveries update the chat field without copying or
replacing the lobby roster or arena scene. The shared component observes that
history within the current screen scope and keys rows by message ID.

History follows a healthy room into combat and results. Entry to a new screen
baselines its preview cursor at the current history. Eliminated players and
connected results participants keep access while their room membership is valid.
Rematch transfer clears the old history, draft, and previews. Leaving,
disconnecting, and expiry remove the online controls and cancel preview work.
Replay has its own offline scope.

The arena-specific panel and CSS, composer-only wrapper, and split lobby/match
UI actions were removed. The socket, chat validation, and gameplay and replay
drivers continue through their existing owners.

## Verification

The [browser acceptance](../../tests/browser/fullscreen-arena.mjs) sends real
WebSocket chat during a held move in the lobby and arena. In combat the receiver
places a server-confirmed bomb while the preview is visible. It checks the
seven-second fade, history, one delivery after rematch, matching computed panel
styles, and stable scene nodes and bounds. Result chat, elimination, disconnect,
expiry, replay, and Leave use those same browser sessions.

| View | Screenshots |
| --- | --- |
| Original lobby and arena panels | [Lobby before](evidence/shared-room-chat/lobby-before.png) · [Arena before](evidence/fullscreen-arena/chat.jpg) |
| Shared panel in the lobby and arena | [Lobby open](evidence/shared-room-chat/lobby-chat-open.jpg) · [Arena open](evidence/shared-room-chat/arena-chat-open.jpg) |
| Incoming messages while chat is closed | [Lobby preview](evidence/shared-room-chat/lobby-chat-preview.jpg) · [Arena preview and bomb](evidence/shared-room-chat/arena-chat-preview.jpg) |
| Results | [Results chat open](evidence/shared-room-chat/results-chat-open.jpg) |

Chrome 158.0.8127.37 passed the four-player Super Meth Lab cases in development
and production. The production run exercised the normal 60-second room expiry.
Firefox 157.0 passed the two-player Desert RV cases, including results chat and
shared rematch admission, in development and production. The separate Classic
connected-lobby browser regression passed on Chrome with the production build.
[Browser results](evidence/shared-room-chat/browser.json)

TypeScript, 786 automated tests, and the production Vite build passed under
Node 24.21.0 and npm 11.16.0. Browser checks used local sessions on one machine.
The prior [R14 performance gate](FULLSCREEN_ARENA.md#performance-comparison)
remains open.

```sh
npm run check
npm test
npm run build
node --import tsx tests/browser/fullscreen-arena.mjs --mode=production --browser=chromium --players=4
node --import tsx tests/browser/fullscreen-arena.mjs --mode=dev --browser=firefox --players=2
git diff --check
```

### Sender preview regression

The 2026-11-30 regression uses separate browser contexts connected to the same
server. In both lobby and combat it checks that the sender can press Escape
after the server delivers their message, that every participant sees the
exchange once and in order, and that each preview expires independently while
both messages stay in history. The test delays the sender's acknowledgement to
keep the composer open for Escape and forwards the confirmed room message normally.

Production Chromium 159.0.8154.6 passed with two and four players on one machine.
Production Firefox passed the two-player lobby and arena chat checks. The
broader Firefox run later timed out waiting for bomb readiness in combat.
TypeScript, all 729 automated tests, and the production build passed under
Node 24.21.0 and npm 11.16.0.
