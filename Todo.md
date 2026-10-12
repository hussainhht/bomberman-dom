# Phase 2 — Connection & Join Flow

## WebSocket Setup
Plain WebSocket, not Socket.IO: the Approved transport is `ws` on the server and the
browser's native `WebSocket` ([ARCHITECTURE.md](docs/technical/ARCHITECTURE.md#confirmed-technology-and-setup)).

- [x] Use the existing `ws` server dependency (nothing to install)
- [x] Use the browser's native `WebSocket` (no client package)
- [x] Attach the WebSocket server to the existing Node HTTP server
- [x] Confirm browser can connect to the server
- [x] Log connection/disconnection during development

## Player Connection
- [x] Generate a unique player ID with `crypto.randomUUID()`
- [x] Keep connection data separate from game/player state
- [x] Verify two browsers receive different player IDs

Verified 2026-10-12 with focused contract/server tests and separate headless Chrome
and Firefox sessions; see the [check record](docs/technical/ARCHITECTURE.md#player-connection-check).

## Nickname / Join
- [x] Create nickname screen using Rel3c
- [x] Add nickname input
- [x] Add Join button
- [x] Reject empty/whitespace-only nicknames
- [x] Send `player:join` to the server

Verified 2026-10-12 with client/contract tests, a live transport receipt test, and
native control interaction in headless Chrome and Firefox; see the
[check record](docs/technical/ARCHITECTURE.md#nickname-entry-and-outbound-join-check).

## Server Join Handling
- [x] Receive `player:join`
- [x] Validate the nickname on the server too
- [x] Create/find a room
- [x] Add the player using the existing `addPlayer()`
- [x] Reject join if the room already has 4 players
- [x] Return `playerId` and `roomId` to the client

## Room Updates
- [x] Emit `room:update` after a player joins
- [x] Emit `room:update` after a player leaves
- [x] Remove disconnected players from the room

Verified 2026-10-12 with contract/client/room tests, real WebSocket integration,
and separate headless Chrome/Firefox pages (four players plus fifth-player
routing and departures); see the
[check record](docs/technical/ARCHITECTURE.md#server-join-and-room-updates-check).
Quick Play skips full rooms; `addPlayer()` rejects a fifth member of a full target.

## Testing
- [ ] Test with one browser
- [ ] Test with two browsers
- [ ] Confirm unique IDs
- [ ] Confirm both players are in the same room
- [ ] Confirm empty nickname is rejected
- [ ] Confirm disconnect removes the player
- [ ] Run `npm test`
- [ ] Run `npm run check`
