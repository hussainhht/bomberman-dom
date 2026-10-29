import assert from "node:assert/strict";
import test from "node:test";
import { parseCommonMessage } from "../../src/shared/protocol/common.js";
import { createPlayerJoinMessage, createPrivateLobbyMessage, createJoinByCodeMessage, isLobbyAdmissionRequest } from "../../src/shared/protocol/join.js";
import { createRoomUpdateMessage, createSystemErrorMessage, isRoomUpdateMessage, isSystemErrorMessage } from "../../src/shared/protocol/room.js";

const id = "11111111-1111-4111-8111-111111111111";
const roomId = "room_22222222-2222-4222-8222-222222222222";
function parse(value: object) { const result = parseCommonMessage(JSON.stringify(value)); assert.ok(result.ok); return result.message; }

test("admission schemas use existing envelope/IDs and validate browser direction", () => {
  const requests = [createPlayerJoinMessage("Bader", "req_1"), createPrivateLobbyMessage("Qasim", "req_2"), createJoinByCodeMessage("Hussain", " kqmptr ", "req_3")];
  for (const request of requests) assert.ok(isLobbyAdmissionRequest(parse(request)));
  for (const type of ["room:create", "room:join"]) {
    for (const payload of [{}, { nickname: 1 }, { nickname: null }]) assert.equal(isLobbyAdmissionRequest(parse({ protocolVersion: 1, type, requestId: "req_1", payload })), false);
    assert.equal(isLobbyAdmissionRequest(parse({ protocolVersion: 1, type, requestId: "req_0", payload: { nickname: "Bader", code: "KQMPTR" } })), false);
  }
  for (const code of [undefined, 123, null, {}]) assert.equal(isLobbyAdmissionRequest(parse({ protocolVersion: 1, type: "room:join", requestId: "req_1", payload: { nickname: "Bader", code } })), false);
  for (const type of ["player:joined", "room:update", "system:error"]) assert.equal(isLobbyAdmissionRequest(parse({ protocolVersion: 1, type, requestId: "req_1", payload: { nickname: "Bader", code: "KQMPTR" } })), false);
});

test("room-update metadata rejects invalid code/visibility/Host/deadline and never accepts requests", () => {
  const message = createRoomUpdateMessage({ id: roomId, code: "KQMPTR", mapId: "super_meth_lab" as const, mapSize: 15, visibility: "private", hostPlayerId: id, deadlineMs: null,
    phase: "waiting", players: [{ id, nickname: "Bader" }] });
  assert.ok(isRoomUpdateMessage(parse(message)));
  for (const bad of [{ code: "kqmptr" }, { code: "ABC123" }, { visibility: "secret" }, { hostPlayerId: null },
    { hostPlayerId: roomId }, { deadlineMs: -1 }, { phase: "countdown" }, { phase: "playing", deadlineMs: 1000 }]) {
    assert.equal(isRoomUpdateMessage(parse({ ...message, payload: { ...message.payload, ...bad } })), false);
  }
  assert.equal(isRoomUpdateMessage(parse(createPrivateLobbyMessage("Bader", "req_1"))), false);
});

test("lobby error codes remain directionally validated correlated system:error messages", () => {
  for (const code of ["ROOM_RESERVED", "ROOM_CLOSED", "ROOM_NOT_FOUND", "INVALID_ROOM_CODE", "ROOM_CREATION_FAILED", "ALREADY_JOINED", "REQUEST_ID_CONFLICT", "RESULT_UNAVAILABLE"] as const) {
    const message = createSystemErrorMessage(code, "Readable feedback", "req_1");
    assert.ok(isSystemErrorMessage(parse(message))); assert.equal(isLobbyAdmissionRequest(parse(message)), false);
  }
});

test("version-1 legacy membership snapshots stay valid; lobby metadata is additive", () => {
  assert.ok(isRoomUpdateMessage(parse({ protocolVersion: 1, type: "room:update", roomId,
    payload: { phase: "waiting", players: [{ id, nickname: "Bader" }] } })));
});
