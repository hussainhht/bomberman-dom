import assert from "node:assert/strict";
import test from "node:test";
import { addPlayer, createRoom, deleteEmptyRoom, findAvailableRoom, getRoom, getRoomByPlayer, removePlayer } from "../../src/server/rooms.js";
import type { Player } from "../../src/shared/types.js";

const players: Player[] = [
  { id: "player-1", nickname: "Bader" },
  { id: "player-2", nickname: "Player Two" },
  { id: "player-3", nickname: "Player Three" },
  { id: "player-4", nickname: "Player Four" },
];
const firstPlayer = players[0]!;

// The authoritative store enforces one membership across rooms. Release each
// test's members/room so the shared IDs and selection checks remain independent.
test.afterEach(() => {
  for (const id of ["basic-create", "basic-one", "basic-multiple", "basic-remove", "basic-state", "basic-isolated", "basic-full", "old", "new", "closed"]) {
    const room = getRoom(id);
    if (!room) continue;
    for (const player of [...room.players]) removePlayer(id, player.id);
    room.phase = "waiting";
    deleteEmptyRoom(id);
  }
});
test("create a room manually through the room API", () => {
  const room = createRoom("basic-create");

  assert.deepEqual(room, { id: "basic-create", code: room.code, mapId: "super_meth_lab", mapSize: 15, visibility: "public", hostPlayerId: null, deadlineMs: null, players: [], phase: "waiting" });
  assert.deepEqual(getRoom(room.id), room);
});

test("selection uses creation order and skips full/closed rooms", () => {
  const old = createRoom("old");
  const newer = createRoom("new");
  const closed = createRoom("closed");
  closed.phase = "playing";
  assert.equal(findAvailableRoom(), old);
  for (const player of players) addPlayer(old.id, player);
  assert.equal(findAvailableRoom(), newer);
});

test("membership and normalized nickname conflicts leave state unchanged", () => {
  const room = createRoom("old");
  const other = createRoom("new");
  addPlayer(room.id, firstPlayer);
  assert.equal(getRoomByPlayer(firstPlayer.id), room);
  assert.throws(() => addPlayer(room.id, firstPlayer), /Player already exists/);
  assert.throws(() => addPlayer(other.id, firstPlayer), /Player already exists/);
  assert.throws(() => addPlayer(room.id, { id: "different", nickname: "  BADER " }), /nickname is already in use/);
  assert.deepEqual(room.players, [firstPlayer]);
  assert.deepEqual(other.players, []);
  // The same display name remains available in a different room.
  addPlayer(other.id, { id: "different", nickname: "Bader" });
});

test("departure cleanup deletes only an empty waiting room and is repeatable", () => {
  const room = createRoom("old");
  addPlayer(room.id, firstPlayer);
  deleteEmptyRoom(room.id);
  assert.equal(getRoom(room.id), room);
  removePlayer(room.id, firstPlayer.id);
  deleteEmptyRoom(room.id);
  deleteEmptyRoom(room.id);
  assert.equal(getRoom(room.id), undefined);
  assert.equal(getRoomByPlayer(firstPlayer.id), undefined);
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
    id: room.id, code: room.code, mapId: "super_meth_lab", mapSize: 15, visibility: "public", hostPlayerId: firstPlayer.id, deadlineMs: null,
    players: [firstPlayer],
    phase: "waiting",
  });

  removePlayer(room.id, firstPlayer.id);

  assert.deepEqual(getRoom(room.id), { id: room.id, code: room.code, mapId: "super_meth_lab", mapSize: 15, visibility: "public", hostPlayerId: null, deadlineMs: null, players: [], phase: "waiting" });
  assert.deepEqual(getRoom(otherRoom.id), { id: otherRoom.id, code: otherRoom.code, mapId: "super_meth_lab", mapSize: 15, visibility: "public", hostPlayerId: null, deadlineMs: null, players: [], phase: "waiting" });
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
