import assert from "node:assert/strict";
import test from "node:test";
import {
  createIntentionCommandDestination,
  createRequestIdAllocator,
  type ConnectionSender,
  type ControlContext,
} from "../../src/client/input/boundary.js";
import type { CommonMessage } from "../../src/shared/protocol/common.js";

function mockConnection(): { sender: ConnectionSender; sent: CommonMessage[]; status: "idle" | "connecting" | "open" | "closed" | "disposed" } {
  const sent: CommonMessage[] = [];
  const state = {
    status: "open" as "idle" | "connecting" | "open" | "closed" | "disposed",
    sent,
    sender: {
      send(message: CommonMessage) {
        if (state.status !== "open") return { ok: false as const, kind: "not_open" };
        sent.push(message);
        return { ok: true as const };
      },
      getStatus() {
        return state.status;
      },
    },
  };
  return state;
}

test("request ID allocator produces sequential connection-scoped req_N identifiers", () => {
  const allocator = createRequestIdAllocator();
  assert.equal(allocator.current(), 0);
  assert.equal(allocator.next(), "req_1");
  assert.equal(allocator.next(), "req_2");
  assert.equal(allocator.next(), "req_3");
  assert.equal(allocator.current(), 3);

  // Manual reconnect resets allocator
  allocator.reset();
  assert.equal(allocator.current(), 0);
  assert.equal(allocator.next(), "req_1");
});

test("lobby context sends player:move with roomId and inputSeq; suppresses bombs", () => {
  const conn = mockConnection();
  const allocator = createRequestIdAllocator();
  const errors: string[] = [];
  const context: ControlContext = { kind: "room", roomId: "room_11111111-1111-4111-8111-111111111111" };

  const destination = createIntentionCommandDestination({
    context,
    connection: conn.sender,
    requestAllocator: allocator,
    onLocalError: err => errors.push(err),
  });

  assert.equal(destination.contextId, context.roomId);
  assert.equal(destination.combat, false);
  assert.equal(destination.usable(), true);

  // Send movement
  destination.commands.move("right", 1);
  assert.equal(conn.sent.length, 1);
  assert.deepEqual(conn.sent[0], {
    protocolVersion: 1,
    type: "player:move",
    requestId: "req_1",
    roomId: context.roomId,
    payload: { direction: "right", inputSeq: 1 },
  });

  // Attempt bomb in lobby: blocked locally, consumes no requestId, sends nothing
  destination.commands.bomb();
  assert.equal(conn.sent.length, 1);
  assert.deepEqual(errors, ["bomb_not_permitted_in_lobby"]);
  assert.equal(allocator.current(), 1);

  // Send stop
  destination.commands.move("none", 2);
  assert.equal(conn.sent.length, 2);
  assert.deepEqual(conn.sent[1], {
    protocolVersion: 1,
    type: "player:move",
    requestId: "req_2",
    roomId: context.roomId,
    payload: { direction: "none", inputSeq: 2 },
  });
});

test("arena match context sends player:move with matchId, and player:bomb with matchId and empty payload", () => {
  const conn = mockConnection();
  const allocator = createRequestIdAllocator();
  const context: ControlContext = { kind: "match", matchId: "match_22222222-2222-4222-8222-222222222222" };

  const destination = createIntentionCommandDestination({
    context,
    connection: conn.sender,
    requestAllocator: allocator,
  });

  assert.equal(destination.contextId, context.matchId);
  assert.equal(destination.combat, true);
  assert.equal(destination.usable(), true);

  // Move right seq 1
  destination.commands.move("right", 1);
  assert.equal(conn.sent.length, 1);
  assert.deepEqual(conn.sent[0], {
    protocolVersion: 1,
    type: "player:move",
    requestId: "req_1",
    matchId: context.matchId,
    payload: { direction: "right", inputSeq: 1 },
  });

  // Fresh bomb press: uses req_2, has matchId, payload is {}, NO inputSeq
  destination.commands.bomb();
  assert.equal(conn.sent.length, 2);
  assert.deepEqual(conn.sent[1], {
    protocolVersion: 1,
    type: "player:bomb",
    requestId: "req_2",
    matchId: context.matchId,
    payload: {},
  });

  // Held-direction refresh: uses req_3, inputSeq is 2
  destination.commands.move("right", 2);
  assert.equal(conn.sent.length, 3);
  assert.deepEqual(conn.sent[2], {
    protocolVersion: 1,
    type: "player:move",
    requestId: "req_3",
    matchId: context.matchId,
    payload: { direction: "right", inputSeq: 2 },
  });
});

test("unusable connection reports not_open and does not dispatch to socket", () => {
  const conn = mockConnection();
  conn.status = "closed";
  const allocator = createRequestIdAllocator();
  const errors: string[] = [];
  const context: ControlContext = { kind: "match", matchId: "match_22222222-2222-4222-8222-222222222222" };

  const destination = createIntentionCommandDestination({
    context,
    connection: conn.sender,
    requestAllocator: allocator,
    onLocalError: err => errors.push(err),
  });

  assert.equal(destination.usable(), false);
  destination.commands.move("up", 1);
  assert.equal(conn.sent.length, 0);
  assert.deepEqual(errors, ["not_open"]);
});
