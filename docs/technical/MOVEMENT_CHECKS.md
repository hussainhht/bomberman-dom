# C5 browser connection and movement hookup: implementation and checks

**Date:** 2026-10-17. **Owner:** Hussain. **Reviewers:** Bader and Qasim; team
review pending. **Authorization:** the user's scoped C5 task. The working tree was
clean on `feat/websocet` before edits. No bombs, explosions, upgrades, lives,
outcomes, replay, artwork, RV animation, prediction/interpolation or new
dependencies were added. The movement event schemas below are implemented under
that authorization, not formally approved; see
[MESSAGES.md](MESSAGES.md#implemented-movement-slice-c5).

## What exists now

```text
Bader's input controller -> connection.sendMovement -> WebSocket "player:move"
  -> server identifies the connection's player -> admission (shape, claims, match, sequence)
  -> fixed 1,000/60 ms step -> Qasim's movePlayer on the generated map
  -> buildPlayerMovementSnapshot -> "game:update" to every member of that room
  -> client validation -> Rel3c action -> keyed DOM
```

| Piece | Where | Notes |
| --- | --- | --- |
| Movement rules | [movement.ts](../../src/game/movement.ts), [map.ts](../../src/game/map.ts), [movementSnapshot.ts](../../src/game/movementSnapshot.ts), [seedGen.ts](../../src/game/seedGen.ts) | Qasim's modules, used unchanged through `generateMap`, `assignSpawns`, `movePlayer`, `buildPlayerMovementSnapshot` and the 500 ms expiry helpers. The adapter contains no wall, block, corner-assistance, speed or body-size logic |
| Input controller | [controller.ts](../../src/client/input/controller.ts), [rel3c.ts](../../src/client/input/rel3c.ts) | Bader's modules, unchanged |
| Server adapter | [movement-match.ts](../../src/server/movement-match.ts) | Per-match admission, fixed steps, snapshots. Reads no clock or randomness: server-process time and the seed are supplied |
| Manager and driver | [matches.ts](../../src/server/matches.ts) | Room-to-match registry, one fixed-step driver, room-isolated publication, departure hook |
| Dispatch | [websocket.ts](../../src/server/websocket.ts), [connections.ts](../../src/server/connections.ts) | `player:move` joins the existing request registry; a playing room's first published `room:update` starts its match |
| Wire shapes | [game.ts](../../src/shared/protocol/game.ts) | Shared validators and explicit copies used by both sides |
| Browser socket | [connection.ts](../../src/client/network/connection.ts), [requests.ts](../../src/client/network/requests.ts) | The session's one socket; `sendMovement`, per-match `inputSeq`, match context and handler detachment |
| Input wiring | [movement-input.ts](../../src/client/gameplay/movement-input.ts) | Connects the controller to `sendMovement`; one registered owner that chat focus can clear |
| Placeholder view | [match-movement.ts](../../src/client/screens/match-movement.ts) | Plain-data `match` slice, keyed players, and a text/board readout. Bader's arena display replaces the board |

Qasim's and Bader's modules were not on this branch. Merging
`origin/feat/add-map-movement` or `origin/feat/arena-display` whole conflicts in
documentation, `package.json`, `tsconfig.json` and `src/client/main.ts`, so only the
needed files were copied byte for byte from `fe7153b` and `2796d1c` (with their own
tests). Keep them identical to the teammates' versions so the eventual merge is clean.

## Browser connection lifecycle

- **Connect:** `connect()` is idempotent; there is one socket per page session and
  screens, re-renders and the lobby-to-match change never open or close it.
- **Send:** only `sendMovement(direction)` reaches the wire for movement. It needs a
  current match, an open socket and a valid direction, allocates the next `req_N` and
  `inputSeq` only when the message is actually sent, and never queues or retries.
- **Receive:** frames pass the common preflight, then the shared validator. A
  `game:start` is accepted once, for the joined room, naming this player. A
  `game:update` needs the current room and match, a greater `seq`, a nondecreasing
  tick and match time, exactly the match's players, and positions inside the map.
  Accepted data is copied field by field before subscribers or Rel3c see it.
- **State boundary:** sockets, events, timers and callbacks stay in modules and
  closures. `NicknameState.match` holds plain serializable data; the action guards
  reject native events, promises and sockets (tested).
- **Dispose:** `disconnect()` removes the open/error/message/close handlers
  immediately, clears match and room context and closes the socket. A natural close
  detaches the same way. The movement panel's scope owns its controller, refresh timer
  and input-owner registration; it releases them (sending one stop) when the match
  view goes away, and never touches the socket.

## Movement request and server rules

```json
{ "protocolVersion": 1, "type": "player:move", "requestId": "req_7",
  "matchId": "match_…", "payload": { "inputSeq": 4, "direction": "right" } }
```

- Identity is the connection's. A request carrying any position, identity, timing,
  lives, outcome or confirmation claim (top level or payload) is rejected with
  `system:error` `INVALID_MESSAGE`. Harmless additive fields are ignored.
- Valid requests register their `req_N` in the existing per-connection registry. A
  duplicate is silent and never renews freshness; a reused ID with different content
  is `REQUEST_ID_CONFLICT`. Movement has no response message.
- Requests for no match, another match, an older or equal `inputSeq`, or a departed
  player are ignored without changing direction or expiry.
- Admission only queues the intention (bounded to 16 per player; the oldest is
  coalesced and settled). Each fixed step applies intentions received before it began,
  limits movement to the 500 ms expiry, and calls `movePlayer` for `1000/60` ms.
  Nothing moves on message arrival.
- Catch-up follows TIMING.md: at most five steps per room per pass, one step per due
  room per round, a 5 ms work budget, a 60-step (1,000 ms) backlog cap that discards
  only the oldest whole steps without advancing logical time, and input expired as of
  the pass time is cleared before any backlog runs.
- A routine `game:update` is published after every third completed step
  (20 per second) with one increasing `seq`; the identical serialized text goes to
  each member of that room only.

## Evidence

All commands ran from the repository root on Node v24.18.0.

| Check | Result |
| --- | --- |
| `npm run check` | Passed (client, client tests, server projects) |
| `npm test` | 461 tests passed, 0 failed (414 after copying in the teammates' modules and their 50 tests, before new tests) |
| `npm run build` | Passed |
| `git diff --check` | Clean |
| New tests | `tests/contracts/game.test.ts` (6), `tests/server/movement-match.test.ts` (18), `tests/server/matches.test.ts` (8), `tests/server/movement-sync.test.ts` (2, real sockets), `tests/client/movement.test.ts` (13) |
| Existing tests changed | Three client state expectations gained `match: null`; one lobby-control test now reads the `game:start` that follows the `playing` snapshot |
| Stability | The real-socket and manager files passed in four consecutive runs |

The movement-match tests drive Qasim's rules with supplied time only (no sleeping): they
compare the adapter with direct `movePlayer` calls, check free movement (100 ms gives
x = 1.8, 1,000 ms gives three tiles), flush stops at a wall, a block and the map edge,
corner assistance, packet-count independence, immediate direction changes, 100 ms
refresh, the 500 ms stop and resume, duplicate and stale numbers, departure, publication
cadence, confirmation fields, the backlog cap and the intent bound.

### Real browsers

Server: `npm run build`, then `npm start` (127.0.0.1:3000, built frontend and `/ws`).
Each browser used its own context or session, hence its own socket and clock origin. A
private lobby was created in one browser and joined by code in the other; the real
20 s wait and 10 s countdown then started the match (about 32 s).
Scripts were run from the session scratchpad and are not committed. Both scripts were
rerun on the final build after the last browser-side edit, and both passed in full.

| Run | Browsers | Result |
| --- | --- | --- |
| 1 | Chrome (Playwright, `channel="chrome"`, headless) as Walter and as Jesse, two contexts | 33 of 33 checks passed on the final execution. An earlier execution of the same script failed 3 checks that were faults in the script's instrumentation (Playwright delivers frame events only while pumped, and one check counted refreshes sent before a click landed), not in the product; it was corrected and rerun in full |
| 2 | Chrome as Walter, Firefox 157.0.1 (geckodriver, headless) as Jesse | 18 of 18 checks passed |

Observed in both runs:

- **Request:** the sending page's frames were `player:move` with `inputSeq` 1, 2, 3, …
  and directions `right … right none`; keys exactly `protocolVersion`, `type`,
  `requestId`, `matchId`, `payload{inputSeq, direction}`; no coordinate or player ID
  text. In-page send times showed the first send immediately and then 100–101 ms
  refreshes in Chrome (and 100–109 ms in Firefox).
- **Server calculation:** the page displayed exactly the last server-published number.
  Holding `d` for 0.55 s moved Walter from x = 1.5 to 3.15, which is 3 tiles per second
  of server time, although the browser sent no distance or time.
- **Receipt:** both browsers received byte-identical `game:start` frames and
  byte-identical `game:update` frames for every shared `seq` (23 shared updates for the
  first move in the Chrome run, 45 across the Firefox run), and displayed identical
  coordinates for both players after Walter's moves, Jesse's moves and the collisions.
- **Collisions:** holding toward a generated block stopped flush at the block cell
  (x = cell − 0.35, that is 3.65 or 5.65 depending on the generated map); the border walls stopped at
  1.35, and the bottom wall at y = 11.65 in the Firefox run. Both browsers agreed each time
  while the key stayed held and kept refreshing.
- **Forged input:** through each page's real socket, `x/y`, `playerId`, timing and
  distance claims each returned `system:error` `INVALID_MESSAGE`; no position changed
  and nobody teleported.
- **Stop safety:** chat focus (both engines) and a window `blur` event (Chrome) each sent
  `none` and stopped the refresh; typing WASD into the chat box sent nothing (Chrome).
- **Disposal and cleanup:** leaving while holding a key sent a `none` and then no further
  movement frames (both engines); the leaver's page returned to the entry form with no board. The remaining
  browser kept receiving updates showing the departed player stopped. The server logged
  `[match] ended … (all players departed … 0 active)` for each match.

## Limits and open items

- **Map size:** Qasim's `generateMap` makes a 15 × 13 grid including the border. The
  Approved [GAME_RULES.md section 7](../product/GAME_RULES.md#7-approved-map-rules-and-layout-direction)
  and [CONVENTIONS.md](CONVENTIONS.md#approved-coordinate-units-and-anchors) say 13 × 11
  including the border. The adapter reads the generated dimensions and does not choose;
  Qasim and Bader should reconcile before art and layouts are fixed. The layout is a
  placeholder pillar grid (`generic_pillars`); the room's chosen setting is only passed
  through as `settingId`.
- **Spawns:** `assignSpawns` gives corners in join order. The Approved shuffled
  assignment for three and four players ([section 10](../product/GAME_RULES.md#10-approved-starting-corner-assignment))
  is not implemented in the rule module yet.
- **Slice contents:** `game:update` carries `players` only. Blocks are sent once in
  `game:start`; bombs, flames, pickups, lives, outcomes and the match limit belong to
  C6 and later. Until then a client must not read an omitted dictionary as removal.
- **Expiry edge:** the pass that finds an input expired at the exact 500 ms boundary
  clears it before running the step that ends there, so an unrefreshed hold travels at
  most one step (0.05 tile) short of 1.5 tiles. This applies the Approved "clear input
  expired as of current server time" literally.
- **Start delay:** the room flips to `playing` on the existing once-per-second
  maintenance or on the next admission-related request, so the match starts up to a
  second after the countdown reaches zero. The phase logic is unchanged.
- **Departures:** a departed player's input stops and their body stays; forfeiture,
  winners and the "playing room with no players" record are C7. A match ends only when
  its last connected player leaves.
- **Hidden tab:** the hidden-document reset reaches the controller through the same
  Rel3c reset path as window blur (tested at the controller level and with a `blur`
  event in Chrome), but a real hidden tab was not exercised in these headless runs.
- **Not covered:** movement rate limiting, slow-client back-pressure and per-message
  work budgets (resource policy is Open); prediction and interpolation (Approved,
  separate task); four-player and cross-machine runs; latency and jitter tests; frame
  timing, p95 work or any 60 FPS claim; headed browsers. The placeholder board shows
  the 20 Hz snapshots directly.
- **Process note:** the geckodriver started for the Firefox run (snap-confined) could
  not be stopped from the agent shell and may still be listening on port 4466.
