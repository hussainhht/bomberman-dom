import assert from "node:assert/strict";
import test from "node:test";
import { parseCommonMessage, type CommonMessage } from "../../src/shared/protocol/common.js";
import {
  createClockPingMessage,
  createClockPongMessage,
  isClockPingMessage,
  isClockPongMessage,
} from "../../src/shared/protocol/clock.js";

function parse(value: unknown): CommonMessage {
  const parsed = parseCommonMessage(JSON.stringify(value));
  assert.ok(parsed.ok);
  return parsed.message;
}

test("clock ping uses the common envelope and a request counter ID", () => {
  assert.ok(isClockPingMessage(parse(createClockPingMessage("req_7"))));
  assert.deepEqual(createClockPingMessage("req_7"), {
    protocolVersion: 1, type: "clock:ping", requestId: "req_7", payload: {},
  });
  for (const requestId of [undefined, null, "req_0", "req_01", "chat_1", 7, "req_9007199254740993"])
    assert.equal(isClockPingMessage(parse({ ...createClockPingMessage("req_1"), requestId })), false);
  assert.equal(isClockPingMessage(parse({ ...createClockPingMessage("req_1"), type: "clock:pong" })), false);
});

test("clock pong carries only ordered finite server-clock values", () => {
  const pong = createClockPongMessage("req_3", 1500.25, 1500.5);
  assert.ok(isClockPongMessage(parse(pong)));
  assert.ok(isClockPongMessage(parse(createClockPongMessage("req_3", 10, 10))));
  const invalid: unknown[] = [
    { receivedAtMs: 20, sentAtMs: 10 },
    { receivedAtMs: -1, sentAtMs: 10 },
    { receivedAtMs: "1", sentAtMs: 2 },
    { receivedAtMs: 1 },
    { sentAtMs: 1 },
    { receivedAtMs: null, sentAtMs: null },
  ];
  for (const payload of invalid)
    assert.equal(isClockPongMessage(parse({ ...pong, payload })), false);
  assert.equal(isClockPongMessage(parse({ ...pong, requestId: "bomb_1" })), false);
});
