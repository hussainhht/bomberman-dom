import assert from "node:assert/strict";
import test from "node:test";
import { MAP_IDS, MAP_SIZES, ROOM_VISIBILITIES } from "../../src/shared/constants.js";
import { createMapChoiceMessage, createMapSizeMessage, createVisibilityMessage, createLobbyControlResult, isLobbyControlMessage, isLobbyControlResult } from "../../src/shared/protocol/lobby-controls.js";
import { createRoomUpdateMessage, isLobbyRoomUpdateMessage, isRoomUpdateMessage } from "../../src/shared/protocol/room.js";
import type { CommonMessage } from "../../src/shared/protocol/common.js";

const roomId = "room_22222222-2222-4222-8222-222222222222";
const playerId = "11111111-1111-4111-8111-111111111111";
const map = createMapChoiceMessage(roomId, "desert_rv", "req_2");
const visibility = createVisibilityMessage(roomId, "private", "req_3");

test("shared map/visibility requests use the version-1 envelope and canonical IDs", () => {
  for (const id of MAP_IDS) assert.ok(isLobbyControlMessage(createMapChoiceMessage(roomId, id, "req_1")));
  for (const size of MAP_SIZES) assert.ok(isLobbyControlMessage(createMapSizeMessage(roomId, size, "req_1")));
  assert.equal(isLobbyControlMessage({ ...createMapSizeMessage(roomId, 15, "req_1"), payload: { mapSize: 12 } }), false);
  assert.equal(isLobbyControlMessage({ ...createMapSizeMessage(roomId, 15, "req_1"), payload: { mapSize: "15" } }), false);
  for (const value of ROOM_VISIBILITIES) assert.ok(isLobbyControlMessage(createVisibilityMessage(roomId, value, "req_1")));
  assert.ok(isLobbyControlMessage({ ...map, clientLabel: "ignored" }));
  assert.equal(map.protocolVersion, 1);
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

test("control results validate both final branches and reject contradictory or unknown data", () => {
  const accepted = createLobbyControlResult("req_2");
  const rejected = createLobbyControlResult("req_3", { code: "FORBIDDEN_AUTHORITY", message: "Only the Host." });
  assert.ok(isLobbyControlResult(accepted)); assert.ok(isLobbyControlResult(rejected));
  for (const bad of [
    { ...accepted, requestId: null }, { ...accepted, type: "room:set-map" },
    ...[{ status: "accepted" }, { status: "accepted", data: null }, { status: "accepted", data: [] },
      { status: "accepted", data: { mapId: "desert_rv" } }, { ...accepted.payload, code: "INVALID_REQUEST" },
      { status: "rejected", code: "INVALID_REQUEST", message: "" }, { ...rejected.payload, data: {} },
      { status: "rejected", code: "BOGUS", message: "No" }].map(payload => ({ ...accepted, payload })),
  ]) assert.equal(isLobbyControlResult(bad), false);
});

test("map state is copied into full room updates; invalid map IDs cannot enter clients", () => {
  const room = { id: roomId, code: "KQMPTR", visibility: "public" as const, mapId: "desert_rv" as const, mapSize: 13 as const,
    hostPlayerId: playerId, phase: "waiting" as const, deadlineMs: null, players: [{ id: playerId, nickname: "Bader" }] };
  const message = createRoomUpdateMessage(room);
  assert.ok(isLobbyRoomUpdateMessage(message));
  assert.equal(message.payload.mapId, "desert_rv");
  assert.equal(message.payload.mapSize, 13);
  assert.equal(isRoomUpdateMessage({ ...message, payload: { ...message.payload, mapId: "random" } }), false);
  assert.equal(isRoomUpdateMessage({ ...message, payload: { ...message.payload, mapSize: 12 } }), false);
  assert.equal(isLobbyRoomUpdateMessage({ ...message, payload: { ...message.payload, mapSize: undefined } }), false);
  const { mapId: _map, ...legacy } = message.payload;
  assert.ok(isRoomUpdateMessage({ ...message, payload: legacy }));
  assert.equal(isLobbyRoomUpdateMessage({ ...message, payload: legacy }), false);
});
