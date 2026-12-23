import assert from "node:assert/strict";
import test from "node:test";
import { createLocalLobby } from "../../src/client/local/lobby.js";
import { lobbyBodyFits } from "../../src/shared/lobby-world.js";

test("local lobby walks the crew, rejects stale input and stops expired movement", () => {
  const roster = ["human", "one", "two", "three"].map(id => ({ id, nickname: id, characterId: id }));
  const lobby = createLocalLobby(roster, 0);
  const positions = lobby.positions.positions;
  const initial = structuredClone(positions);
  lobby.move({ direction: "left", inputSeq: 2 }, 0);
  lobby.move({ direction: "right", inputSeq: 1 }, 20);
  for (let time = 50; time <= 600; time += 50) lobby.advance(time);
  const stopped = positions.human!;
  assert.ok(stopped.x < initial.human!.x);
  assert.equal(stopped.settledInputSeq, 2);
  assert.equal(stopped.direction, "none");
  const moved = new Set<string>();
  for (let time = 650; time <= 8000; time += 50) {
    lobby.advance(time);
    for (const { id } of roster.slice(1)) {
      assert.ok(lobbyBodyFits(positions[id]!));
      if (positions[id]!.direction !== "none") moved.add(id);
    }
  }
  assert.equal(moved.size, 3);
  assert.deepEqual(positions.human, stopped);
});
