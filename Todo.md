
# Bomberman DOM — TODO

## Day 1 — Backend Foundation

### Setup

- [X] Initialize Node.js project with `npm init -y`
- [X] Install TypeScript development dependencies
  - [X] `typescript`
  - [X] `tsx`
  - [X] `@types/node`
- [X] Create `tsconfig.json`
- [X] Configure `package.json`
  - [X] `"type": "module"`
  - [X] Add `dev` script
  - [X] Add `start` script
  - [X] Add `check` script
- [X] Create `src/server/main.ts`

---

### HTTP Server

- [X] Create a basic Node.js HTTP server
- [X] Run the server on port `8080`
- [X] Add `GET /health`
- [X] Return JSON response:

```json
{
  "status": "ok"
}
```

- [X] Test with:

```bash
curl http://localhost:8080/health
```

---

### Server Configuration

- [X] Create:

```text
src/server/config.ts
```

- [X] Move server constants such as `PORT` into `config.ts`

---

### Shared Types

- [X] Create:

```text
src/shared/types.ts
```

- [X] Define `Player`
- [X] Define `Room`
- [X] Define `RoomPhase`

Suggested room phases:

```text
waiting
countdown
playing
finished
```

---

### Room Management

- [X] Create:

```text
src/server/rooms.ts
```

- [X] Create an in-memory room store using `Map`
- [X] Implement `createRoom()`
- [X] Implement `getRoom()`ٍ
- [X] Implement `addPlayer()`
- [X] Implement `removePlayer()`
- [X] Prevent more than 4 players from joining a room

---

### Basic Testing

- [ ] Create a room manually
- [ ] Add one player
- [ ] Add multiple players
- [ ] Remove a player
- [ ] Verify the room state updates correctly
- [ ] Verify a fifth player cannot join

---

### Team Agreements

- [ ] Agree on player ID format
- [ ] Agree on room ID format
- [ ] Agree on position format
  - [ ] `x / y`
  - [ ] or `row / column`
- [ ] Agree on game time unit
- [ ] Agree that the server is authoritative
- [ ] Agree on basic message naming conventions

Example future messages:

```text
player:move
player:bomb
chat:send
player:join
player:leave
```

Do not implement WebSockets yet.

---

### Project Checks

- [ ] Run TypeScript check:

```bash
npm run check
```

- [ ] Make sure `node_modules/` is inside `.gitignore`
- [ ] Check Git status:

```bash
git status
```

- [ ] Check formatting/errors:

```bash
git diff --check
```

---

### End of Day 1

Day 1 is complete when:

- [ ] `npm run dev` starts the backend
- [ ] `GET /health` returns `200 OK`
- [ ] Rooms can be created
- [ ] Players can be added and removed
- [ ] Rooms support a maximum of 4 players
- [ ] Shared TypeScript types exist
- [ ] `npm run check` passes
- [ ] Changes are committed

Suggested commit:

```bash
git add .
git commit -m "setup Node TypeScript backend foundation"
```

---

## Do Not Start Yet

Leave these for the next stages:

- [ ] Socket.IO / WebSockets
- [ ] Chat
- [ ] Lobby countdown
- [ ] Game loop
- [ ] Movement synchronization
- [ ] Bomb synchronization
- [ ] Database
