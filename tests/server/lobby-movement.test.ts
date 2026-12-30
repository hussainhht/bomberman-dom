import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_LOBBY_MOTION } from "../../src/server/lobby-movement.js";
import { createLobbyMovement } from "../../src/server/lobby-preview.js";
import { addPlayer, createRoom, deleteRoom, removePlayer } from "../../src/server/rooms.js";
import { createLobbyMove } from "../../src/shared/protocol/lobby-movement.js";
const id = "11111111-1111-4111-8111-111111111111";
test("lobby movement reuses collision, respects receipt order and bounds, stops stale input, and resets on departure cancellation", t => {
  const room = createRoom("room_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
  addPlayer(room.id, { id, nickname: "Hussain" }, 0);
  addPlayer(room.id, { id: "22222222-2222-4222-8222-222222222222", nickname: "Bader" }, 0);
  const motion = createLobbyMovement({ ...DEFAULT_LOBBY_MOTION, speed: 10 }); motion.sync(room, 0);
  t.after(() => { motion.dispose(); deleteRoom(room.id); });
  assert.equal(motion.submit("foreign", createLobbyMove(room.id, 1, "left", "req_1"), 0), false);
  assert.equal(motion.submit(id, createLobbyMove(room.id, 1, "left", "req_1"), 40), true);
  motion.advance(50); assert.equal(room.lobby!.positions[id]!.x, 1.5); // not before receipt
  for (let at = 100; at <= 450; at += 50) motion.advance(at);
  assert.ok(Math.abs(room.lobby!.positions[id]!.x - 0.35) < 0.00001); // movement body boundary
  assert.equal(motion.submit(id, createLobbyMove(room.id, 1, "right", "req_2"), 450), false);
  motion.advance(600); assert.equal(room.lobby!.positions[id]!.direction, "none");
  room.phase = "countdown"; room.deadlineMs = 10_000; motion.sync(room, 600);
  motion.submit(id, createLobbyMove(room.id, 2, "right", "req_3"), 600); motion.advance(650);
  removePlayer(room.id, "22222222-2222-4222-8222-222222222222", 700); motion.sync(room, 700);
  const x = room.lobby!.positions[id]!.x; motion.advance(800);
  assert.equal(room.lobby!.positions[id]!.x, x); assert.equal(room.lobby!.positions[id]!.direction, "none");
  deleteRoom(room.id); motion.advance(1000); assert.equal(motion.size, 0); assert.equal(motion.nextDeadlineMs(), Infinity);
});
test("invalid provisional configuration fails without creating a scene", () => {
  for (const config of [{ ...DEFAULT_LOBBY_MOTION, speed: NaN }, { ...DEFAULT_LOBBY_MOTION, stepMs: 0 }, { ...DEFAULT_LOBBY_MOTION, columns: 2 }])
    assert.throws(() => createLobbyMovement(config));
});
