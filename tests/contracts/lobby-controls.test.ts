import assert from "node:assert/strict";
import test from "node:test";
import { MAP_IDS, MAP_SIZES, ROOM_VISIBILITIES } from "../../src/shared/constants.js";
import { createMapSizeMessage, createVisibilityMessage, isLobbyControlMessage } from "../../src/shared/protocol/lobby-controls.js";
import type { CommonMessage } from "../../src/shared/protocol/common.js";

const roomId = "room_22222222-2222-4222-8222-222222222222";
const playerId = "11111111-1111-4111-8111-111111111111";
const map = { protocolVersion: 1, type: "room:set-map", roomId, requestId: "req_2", payload: { mapId: "desert_rv" } } as const;
const visibility = createVisibilityMessage(roomId, "private", "req_3");

test("shared map/visibility requests use the version-1 envelope and canonical IDs", () => {
  for (const id of MAP_IDS) assert.ok(isLobbyControlMessage({ ...map, payload: { mapId: id } }));
  for (const size of MAP_SIZES) assert.ok(isLobbyControlMessage(createMapSizeMessage(roomId, size, "req_1")));
  assert.equal(isLobbyControlMessage({ ...createMapSizeMessage(roomId, 15, "req_1"), payload: { mapSize: 12 } }), false);
  assert.equal(isLobbyControlMessage({ ...createMapSizeMessage(roomId, 15, "req_1"), payload: { mapSize: "15" } }), false);
  for (const value of ROOM_VISIBILITIES) assert.ok(isLobbyControlMessage(createVisibilityMessage(roomId, value, "req_1")));
  assert.ok(isLobbyControlMessage({ ...map, clientLabel: "ignored" }));
});

test("invalid/missing control values, context and identity claims are rejected", () => {
  const invalid: CommonMessage[] = [
    ...[{}, { mapId: null }, { mapId: "lab" }, { mapId: 1 }, { mapId: "DESERT_RV" }].map(payload => ({ ...map, payload })),
    ...[{}, { visibility: "secret" }, { visibility: null }, { visibility: true }].map(payload => ({ ...visibility, payload })),
    { ...map, roomId: undefined }, { ...map, roomId: "KQMPTR" }, { ...map, requestId: "req_0" },
    { ...map, type: "room:update" }, { ...map, type: "request:result" },
  ];
  for (const value of invalid) assert.equal(isLobbyControlMessage(value), false, JSON.stringify(value));
  for (const key of ["playerId", "hostPlayerId", "nickname", "host", "isHost"]) {
    assert.equal(isLobbyControlMessage({ ...map, [key]: playerId }), false);
    assert.equal(isLobbyControlMessage({ ...map, payload: { ...map.payload, [key]: playerId } }), false);
  }
});
