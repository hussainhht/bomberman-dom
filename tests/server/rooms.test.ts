import assert from "node:assert/strict";
import test from "node:test";
import { addPlayer, createRoom, getRoom, removePlayer } from "../../src/server/rooms.js";
import type { Player } from "../../src/shared/types.js";

const players: Player[] = [
  { id: "player-1", nickname: "Bader" },
  { id: "player-2", nickname: "Player Two" },
  { id: "player-3", nickname: "Player Three" },
  { id: "player-4", nickname: "Player Four" },
];
const firstPlayer = players[0]!;

// Each case uses its own room because the store persists within this process.
test("create a room manually through the room API", () => {
  const room = createRoom("basic-create");

  assert.deepEqual(room, { id: "basic-create", players: [], phase: "waiting" });
  assert.deepEqual(getRoom(room.id), room);
});

test("add one player", () => {
  const room = createRoom("basic-one");

  const updated = addPlayer(room.id, firstPlayer);

  assert.deepEqual(updated.players, [firstPlayer]);
  assert.deepEqual(getRoom(room.id)?.players, [firstPlayer]);
});

test("add multiple players up to four", () => {
  const room = createRoom("basic-multiple");

  for (const [index, player] of players.entries()) {
    const updated = addPlayer(room.id, player);
    assert.equal(updated.players.length, index + 1);
    assert.deepEqual(getRoom(room.id)?.players, players.slice(0, index + 1));
  }
});

test("remove a player and preserve the remaining players", () => {
  const room = createRoom("basic-remove");
  for (const player of players) addPlayer(room.id, player);

  const updated = removePlayer(room.id, firstPlayer.id);

  assert.deepEqual(updated.players, players.slice(1));
  assert.deepEqual(getRoom(room.id)?.players, players.slice(1));

  // Leaving frees a slot for another player.
  assert.equal(addPlayer(room.id, { id: "replacement", nickname: "Replacement" }).players.length, 4);
});

test("stored room state follows joins and leaves without affecting another room", () => {
  const room = createRoom("basic-state");
  const otherRoom = createRoom("basic-isolated");
  addPlayer(room.id, firstPlayer);
  assert.deepEqual(getRoom(room.id), {
    id: room.id,
    players: [firstPlayer],
    phase: "waiting",
  });

  removePlayer(room.id, firstPlayer.id);

  assert.deepEqual(getRoom(room.id), { id: room.id, players: [], phase: "waiting" });
  assert.deepEqual(getRoom(otherRoom.id), { id: otherRoom.id, players: [], phase: "waiting" });
});

test("reject a fifth player without changing the full room", () => {
  const room = createRoom("basic-full");
  for (const player of players) addPlayer(room.id, player);
  const before = structuredClone(getRoom(room.id));

  assert.throws(
    () => addPlayer(room.id, { id: "player-5", nickname: "Player Five" }),
    { message: "Room is full" },
  );

  assert.deepEqual(getRoom(room.id), before);
  assert.equal(getRoom(room.id)?.players.length, 4);
});
