import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { createPlayAgainRequest, isPlayAgainRequest, isRoomExpiredMessage, createRoomExpiredMessage } from "../../src/shared/protocol/lifecycle.js";
import { createLobbyMove, isLobbyMove, readLobbyPositions } from "../../src/shared/protocol/lobby-movement.js";
const roomId = "room_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const me = "11111111-1111-4111-8111-111111111111";
test("rematch and lobby intentions reject authority claims, invalid counters, directions and context", () => {
  const rematch = createPlayAgainRequest(roomId, "req_1"); assert.equal(isPlayAgainRequest(rematch), true);
  for (const key of ["playerId", "nickname", "destinationRoomId", "mapId", "lives", "roomId"])
    assert.equal(isPlayAgainRequest({ ...rematch, payload: { [key]: key === "lives" ? 99 : roomId } }), false);
  const move = createLobbyMove(roomId, 1, "right", "req_2"); assert.equal(isLobbyMove(move), true);
  for (const change of [{ inputSeq: 0 }, { inputSeq: NaN }, { direction: "diagonal" }, { x: 42 }, { playerId: me }])
    assert.equal(isLobbyMove({ ...move, payload: { ...move.payload, ...change } }), false);
  assert.equal(isRoomExpiredMessage(createRoomExpiredMessage(roomId)), true);
  assert.equal(isRoomExpiredMessage({ ...createRoomExpiredMessage(roomId), roomId: "bad" }), false);
});
test("lobby position decoding copies only supported data and requires the current exact roster", () => {
  const value = { columns: 12, rows: 8, positions: { [me]: { x: 1.5, y: 3.5, direction: "none", settledInputSeq: 2, private: "drop" } } };
  const read = readLobbyPositions(value, [me]); assert.ok(read);
  assert.equal(Object.hasOwn(read.positions[me]!, "private"), false);
  assert.equal(readLobbyPositions(value, []), undefined);
  value.positions[me]!.x = Infinity; assert.equal(readLobbyPositions(value, [me]), undefined);
});
test("map manifests keep approved boxes/anchors and mark every unproduced tile as a placeholder", async () => {
  for (const map of ["super_meth_lab", "desert_rv"]) {
    const path = new URL(`../../public/assets/arena/${map}/sprite.json`, import.meta.url);
    const manifest = JSON.parse(await readFile(path, "utf8")) as { mapId: string; tiles: Record<string, { file: unknown; frameWidthPx: number; frameHeightPx: number; anchorPx: { x: number; y: number }; status: string }> };
    assert.equal(manifest.mapId, map); assert.deepEqual(Object.keys(manifest.tiles), ["floor", "wall", "block"]);
    for (const [kind, tile] of Object.entries(manifest.tiles)) {
      assert.equal(tile.file, null); assert.equal(tile.status, "placeholder"); assert.equal(tile.frameWidthPx, 64);
      assert.equal(tile.frameHeightPx, kind === "floor" ? 32 : 64);
      assert.deepEqual(tile.anchorPx, { x: 32, y: kind === "floor" ? 16 : 48 });
    }
  }
});
