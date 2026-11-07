import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { parseCommonMessage } from "../../src/shared/protocol/common.js";
import { createPlayerJoinedMessage, createRoomUpdateMessage, createSystemErrorMessage, isPlayerJoinedMessage, isPlayerLeaveMessage, isRoomUpdateMessage, isSystemErrorMessage } from "../../src/shared/protocol/room.js";
import type { Room } from "../../src/shared/types.js";

const fixtures: { accepted: unknown[]; rejected: unknown[] } = JSON.parse(
  readFileSync(new URL("../fixtures/contracts/room.json", import.meta.url), "utf8"),
);
const validators = [isPlayerJoinedMessage, isPlayerLeaveMessage, isRoomUpdateMessage, isSystemErrorMessage];
for (const [index, fixture] of fixtures.accepted.entries()) {
  test(`accepts membership fixture ${index + 1}`, () => {
    const parsed = parseCommonMessage(JSON.stringify(fixture));
    assert.ok(parsed.ok && validators.some(validate => validate(parsed.message)));
  });
}
for (const [index, fixture] of fixtures.rejected.entries()) {
  test(`rejects membership fixture ${index + 1}`, () => {
    const parsed = parseCommonMessage(JSON.stringify(fixture));
    assert.equal(parsed.ok && validators.some(validate => validate(parsed.message)), false);
  });
}
test("serialization copies only public room membership and keeps snapshots independent", () => {
  const room: Room = { id: "room_33333333-3333-4333-8333-333333333333", phase: "waiting", code: "KQMPTR", mapId: "super_meth_lab" as const, mapSize: 15, visibility: "public", hostPlayerId: "11111111-1111-4111-8111-111111111111", deadlineMs: null, players: [
    { id: "11111111-1111-4111-8111-111111111111", nickname: "بدر" },
  ] };
  const message = createRoomUpdateMessage(room);
  assert.deepEqual(message, fixtures.accepted[1]);
  assert.deepEqual(createPlayerJoinedMessage(room.players[0]!.id, room.id, "req_1"), fixtures.accepted[0]);
  assert.deepEqual(createSystemErrorMessage("INVALID_NICKNAME", "Enter a nickname before joining.", "req_1"), fixtures.accepted[3]);
  room.players[0]!.nickname = "Changed";
  room.players.push({ id: "22222222-2222-4222-8222-222222222222", nickname: "Qasim" });
  assert.deepEqual(message, fixtures.accepted[1]);
});

test("rejects duplicate members, normalized duplicate names and oversized member lists", () => {
  const first = { id: "11111111-1111-4111-8111-111111111111", nickname: "Bader" };
  const cases = [
    [first, first],
    [first, { id: "22222222-2222-4222-8222-222222222222", nickname: "bader" }],
    Array.from({ length: 5 }, (_, index) => ({ id: `${index + 1}1111111-1111-4111-8111-111111111111`, nickname: `Name${index}` })),
  ];
  for (const players of cases) {
    const parsed = parseCommonMessage(JSON.stringify({ protocolVersion: 1, type: "room:update", roomId: "room_33333333-3333-4333-8333-333333333333", payload: { phase: "waiting", code: "KQMPTR", mapId: "super_meth_lab" as const, visibility: "public", hostPlayerId: first.id, deadlineMs: null, players } }));
    assert.ok(parsed.ok);
    assert.equal(isRoomUpdateMessage(parsed.message), false);
  }
});
