import assert from "node:assert/strict";
import test from "node:test";
import { parseCommonMessage, type CommonMessage } from "../../src/shared/protocol/common.js";
import {
  createPlayerMoveMessage,
  hasMovementAuthorityClaims,
  isGameStartMessage,
  isGameUpdateMessage,
  isPlayerMoveMessage,
  MOVE_DIRECTIONS,
  playersInsideMap,
  readGameConfiguration,
  readGameStart,
  readGameUpdate,
  type GamePlayerState,
  type GameStartMessage,
  type GameUpdateMessage,
} from "../../src/shared/protocol/game.js";

const matchId = "match_44444444-4444-4444-8444-444444444444";
const roomId = "room_33333333-3333-4333-8333-333333333333";
const bader = "11111111-1111-4111-8111-111111111111";
const qasim = "22222222-2222-4222-8222-222222222222";

function wire(value: unknown): CommonMessage {
  const parsed = parseCommonMessage(JSON.stringify(value));
  assert.ok(parsed.ok);
  return parsed.message;
}
const player = (nickname: string, x: number, y: number): GamePlayerState => ({
  nickname, x, y, facing: "down", speedTilesPerSecond: 3,
  movement: { settledInputSeq: 0, acceptedInputSeq: 0, direction: "none", appliedAtMatchTimeMs: 0, expiresAtServerTimeMs: 500 },
});
const start = (): GameStartMessage => ({
  protocolVersion: 1, type: "game:start", roomId, matchId, seq: 0, tick: 0, matchTimeMs: 0,
  payload: {
    rulesVersion: "movement-slice-1",
    configuration: { matchLimitMs: 300000 },
    map: {
      settingId: "super_meth_lab", layoutId: "generic_pillars", columns: 5, rows: 5,
      walls: ["#####", "#...#", "#.#.#", "#...#", "#####"],
      blocks: [{ x: 3, y: 1 }],
      starts: { [bader]: { x: 1, y: 1 }, [qasim]: { x: 3, y: 3 } },
    },
    state: { players: { [bader]: player("Bader", 1.5, 1.5), [qasim]: player("Qasim", 3.5, 3.5) } },
  },
});
const update = (): GameUpdateMessage => ({
  protocolVersion: 1, type: "game:update", roomId, matchId, seq: 1, tick: 3, matchTimeMs: 50,
  payload: { state: { players: { [bader]: player("Bader", 1.65, 1.5), [qasim]: player("Qasim", 3.5, 3.5) } } },
});

test("movement request carries a match ID, a movement number and a direction only", () => {
  const request = createPlayerMoveMessage(matchId, 1, "right", "req_3");
  assert.deepEqual(request, {
    protocolVersion: 1, type: "player:move", requestId: "req_3", matchId, payload: { inputSeq: 1, direction: "right" },
  });
  assert.ok(isPlayerMoveMessage(wire(request)));
  for (const direction of MOVE_DIRECTIONS) assert.ok(isPlayerMoveMessage(wire(createPlayerMoveMessage(matchId, 2, direction, "req_4"))));
  // Harmless additive fields are tolerated; they never become part of the intention.
  assert.ok(isPlayerMoveMessage(wire({ ...request, clientLabel: "x", payload: { ...request.payload, clientLabel: "x" } })));
});

test("invalid movement shapes, directions, numbers and contexts are rejected", () => {
  const request = createPlayerMoveMessage(matchId, 1, "up", "req_3");
  for (const changed of [
    { type: "player:moved" }, { requestId: "req_0" }, { requestId: undefined }, { matchId: "match_1" },
    { matchId: roomId }, { matchId: undefined },
    ...["diagonal", "UP", "", null, 1, ["up"], undefined].map(direction => ({ payload: { inputSeq: 1, direction } })),
    ...["1", 0, -1, 1.5, null, undefined, 2 ** 53].map(inputSeq => ({ payload: { inputSeq, direction: "up" } })),
    { payload: { direction: "up" } }, { payload: { inputSeq: 1 } },
  ]) assert.equal(isPlayerMoveMessage(wire({ ...request, ...changed })), false, JSON.stringify(changed));
});

test("client claims about position, identity, timing, lives or victory are forbidden anywhere in the request", () => {
  const request = createPlayerMoveMessage(matchId, 1, "right", "req_3");
  assert.equal(hasMovementAuthorityClaims(wire(request)), false);
  const malicious = { ...request, payload: { ...request.payload, x: 999, y: 999 } };
  assert.equal(isPlayerMoveMessage(wire(malicious)), false);
  for (const key of ["playerId", "x", "y", "position", "cell", "lives", "damage", "winner", "speed", "velocity",
    "distance", "elapsedMs", "deltaMs", "tick", "matchTimeMs", "serverTimeMs", "timestamp", "settledInputSeq", "facing"]) {
    assert.equal(isPlayerMoveMessage(wire({ ...request, [key]: 1 })), false, `top-level ${key}`);
    assert.equal(isPlayerMoveMessage(wire({ ...request, payload: { ...request.payload, [key]: 1 } })), false, `payload ${key}`);
  }
  // A foreign player ID is a forbidden claim, not a way to address another player.
  assert.equal(isPlayerMoveMessage(wire({ ...request, payload: { ...request.payload, playerId: qasim } })), false);
});

test("game:start validates the map, roster and complete players, then normalizes into fresh copies", () => {
  const message = start();
  assert.ok(isGameStartMessage(wire(message)));
  const read = readGameStart(wire({
    ...message, extra: true,
    payload: { ...message.payload, extra: 1,
      state: { players: { [bader]: { ...message.payload.state.players[bader], extra: 1 }, [qasim]: message.payload.state.players[qasim] } } },
  }))!;
  assert.deepEqual(read, message);
  assert.notEqual(read.payload.map.blocks, message.payload.map.blocks);
  for (const changed of [
    { seq: 1 }, { tick: 1 }, { matchTimeMs: 1 }, { roomId: matchId }, { matchId: roomId }, { type: "game:update" },
  ]) assert.equal(isGameStartMessage(wire({ ...message, ...changed })), false, JSON.stringify(changed));
  const mapChange = (map: Record<string, unknown>) => ({ ...message, payload: { ...message.payload, map: { ...message.payload.map, ...map } } });
  for (const map of [
    { columns: 4 }, { rows: 6 }, { columns: 2 }, { settingId: "moon" }, { layoutId: "" },
    { walls: ["#####", "#...#", "#.#.#", "#...#", "####"] }, { walls: ["#####", "#...#", "#.x.#", "#...#", "#####"] },
    { blocks: [{ x: 0, y: 0 }] }, { blocks: [{ x: 1, y: 1 }, { x: 1, y: 1 }] }, { blocks: [{ x: 1.5, y: 1 }] }, { blocks: [{ x: 5, y: 1 }] },
    { starts: { [bader]: { x: 1, y: 1 } } }, { starts: { [bader]: { x: 0, y: 0 }, [qasim]: { x: 3, y: 3 } } },
    { starts: { [bader]: { x: 1, y: 1 }, "33333333-3333-4333-8333-333333333333": { x: 3, y: 3 } } },
  ]) assert.equal(isGameStartMessage(wire(mapChange(map))), false, JSON.stringify(map));
});

test("game:start must carry the match limit as a positive whole number of milliseconds, copied field by field", () => {
  const message = start();
  assert.equal(message.payload.configuration.matchLimitMs, 300_000);
  const withConfiguration = (configuration: unknown) => wire({ ...message, payload: { ...message.payload, configuration } });
  // Only the supported field survives normalization.
  assert.deepEqual(readGameStart(withConfiguration({ matchLimitMs: 300000, extra: true }))!.payload.configuration, { matchLimitMs: 300000 });
  assert.deepEqual(readGameConfiguration({ matchLimitMs: 1 }), { matchLimitMs: 1 });
  // A start without a usable limit is malformed: clients never invent their own deadline.
  for (const configuration of [
    undefined, null, {}, [], "300000", 300000, { matchLimitMs: 0 }, { matchLimitMs: -1 }, { matchLimitMs: 1.5 },
    { matchLimitMs: "300000" }, { matchLimitMs: null }, { matchLimitMs: 2 ** 53 }, { matchLimitMs: 1e999 }, { limit: 300000 },
  ]) assert.equal(isGameStartMessage(withConfiguration(configuration)), false, JSON.stringify(configuration));
  const { configuration: _omitted, ...withoutConfiguration } = message.payload;
  assert.equal(isGameStartMessage(wire({ ...message, payload: withoutConfiguration })), false);
  // An update never carries or changes the limit.
  assert.deepEqual(Object.keys(readGameUpdate(wire({ ...update(), payload: { state: update().payload.state, configuration: { matchLimitMs: 1 } } }))!.payload), ["state"]);
});

test("a client cannot supply or alter the match limit or configuration anywhere in a movement request", () => {
  const request = createPlayerMoveMessage(matchId, 1, "right", "req_3");
  for (const key of ["matchLimitMs", "matchLimit", "limitMs", "configuration", "config"]) {
    assert.equal(hasMovementAuthorityClaims(wire({ ...request, [key]: 1000 })), true, `top-level ${key}`);
    assert.equal(isPlayerMoveMessage(wire({ ...request, [key]: 1000 })), false, `top-level ${key}`);
    assert.equal(isPlayerMoveMessage(wire({ ...request, payload: { ...request.payload, [key]: { matchLimitMs: 1 } } })), false, `payload ${key}`);
  }
});

test("player state needs exact types, valid names, finite coordinates and ordered confirmation", () => {
  const base = update();
  const withPlayer = (changes: Record<string, unknown>) => wire({
    ...base, payload: { state: { players: { [bader]: { ...base.payload.state.players[bader], ...changes }, [qasim]: base.payload.state.players[qasim] } } },
  });
  assert.ok(isGameUpdateMessage(withPlayer({})));
  for (const changes of [
    { x: "1.5" }, { y: null }, { x: -1 }, { x: 1e999 }, { facing: "none" }, { facing: "diagonal" }, { nickname: "bad name!" },
    { nickname: "Qasim" }, { speedTilesPerSecond: 0 }, { speedTilesPerSecond: "3" },
    { movement: { ...player("", 0, 0).movement, direction: "diagonal" } },
    { movement: { ...player("", 0, 0).movement, settledInputSeq: 2, acceptedInputSeq: 1 } },
    { movement: { ...player("", 0, 0).movement, acceptedInputSeq: 1.5 } },
    { movement: { ...player("", 0, 0).movement, expiresAtServerTimeMs: -1 } },
    { movement: null },
  ]) assert.equal(isGameUpdateMessage(withPlayer(changes)), false, JSON.stringify(changes));
  assert.equal(isGameUpdateMessage(wire({ ...base, payload: { state: { players: {} } } })), false);
  assert.equal(isGameUpdateMessage(wire({ ...base, payload: { state: { players: { "not-a-uuid": player("Bader", 1, 1) } } } })), false);
  assert.equal(isGameUpdateMessage(wire({ ...base, seq: -1 })), false);
  assert.equal(isGameUpdateMessage(wire({ ...base, matchTimeMs: -1 })), false);
  assert.equal(isGameUpdateMessage(wire({ ...base, type: "game:start" })), false);
});

test("update normalization copies supported fields and bounds are checked against the known map", () => {
  const message = update();
  const read = readGameUpdate(wire({ ...message, extra: 1 }))!;
  assert.deepEqual(read, message);
  assert.equal(playersInsideMap(read.payload.state.players, 5, 5), true);
  const outside = structuredClone(read.payload.state.players);
  outside[bader]!.x = 5.5;
  assert.equal(playersInsideMap(outside, 5, 5), false);
});
