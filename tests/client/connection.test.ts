import assert from "node:assert/strict";
import test from "node:test";
import {
  createConnection,
  type BrowserConnection,
  type ConnectionNotification,
} from "../../src/client/network/connection.js";
import type { CommonMessage } from "../../src/shared/protocol/common.js";

class MockWebSocket {
  static instances: MockWebSocket[] = [];
  url: string;
  readyState = 0; // CONNECTING
  sent: string[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;

  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSING = 2;
  static readonly CLOSED = 3;

  readonly CONNECTING = 0;
  readonly OPEN = 1;
  readonly CLOSING = 2;
  readonly CLOSED = 3;

  constructor(url: string) {
    this.url = url;
    MockWebSocket.instances.push(this);
  }

  send(data: string) {
    this.sent.push(data);
  }

  close() {
    this.readyState = MockWebSocket.CLOSED;
    this.onclose?.();
  }

  simulateOpen() {
    this.readyState = MockWebSocket.OPEN;
    this.onopen?.();
  }

  simulateMessage(data: string) {
    this.onmessage?.({ data });
  }

  simulateClose() {
    this.readyState = MockWebSocket.CLOSED;
    this.onclose?.();
  }
}

test("connection starts idle and progresses through connecting to open", () => {
  MockWebSocket.instances = [];
  const notifications: ConnectionNotification[] = [];
  const conn = createConnection({
    url: "ws://127.0.0.1:3000/ws",
    WebSocketImpl: MockWebSocket as unknown as typeof WebSocket,
  });

  assert.equal(conn.getStatus(), "idle");
  const unsubscribe = conn.subscribe(n => notifications.push(n));

  conn.connect();
  assert.equal(conn.getStatus(), "connecting");
  assert.equal(MockWebSocket.instances.length, 1);
  const ws = MockWebSocket.instances[0]!;

  // Repeated connect() while connecting does nothing
  conn.connect();
  assert.equal(MockWebSocket.instances.length, 1);

  // Simulate socket open
  ws.simulateOpen();
  assert.equal(conn.getStatus(), "open");

  // Notifications received
  assert.deepEqual(notifications, [
    { kind: "status", status: "connecting" },
    { kind: "status", status: "open" },
  ]);

  unsubscribe();
  conn.dispose();
});

test("inbound messages are parsed and notified to subscribers; invalid messages notify invalid_message", () => {
  MockWebSocket.instances = [];
  const notifications: ConnectionNotification[] = [];
  const conn = createConnection({
    url: "ws://127.0.0.1:3000/ws",
    WebSocketImpl: MockWebSocket as unknown as typeof WebSocket,
  });

  conn.subscribe(n => notifications.push(n));
  conn.connect();
  const ws = MockWebSocket.instances[0]!;
  ws.simulateOpen();
  notifications.length = 0;

  // Valid message
  const valid = JSON.stringify({
    protocolVersion: 1,
    type: "room:update",
    payload: { phase: "waiting" },
  });
  ws.simulateMessage(valid);
  assert.equal(notifications.length, 1);
  assert.deepEqual(notifications[0], {
    kind: "message",
    message: {
      protocolVersion: 1,
      type: "room:update",
      payload: { phase: "waiting" },
    },
  });

  // Invalid message (bad JSON)
  ws.simulateMessage("malformed { json");
  assert.equal(notifications.length, 2);
  assert.deepEqual(notifications[1], {
    kind: "invalid_message",
    direction: "inbound",
  });

  // Invalid message (wrong protocol version)
  ws.simulateMessage(JSON.stringify({ protocolVersion: 99, type: "test", payload: {} }));
  assert.equal(notifications.length, 3);
  assert.deepEqual(notifications[2], {
    kind: "invalid_message",
    direction: "inbound",
  });

  conn.dispose();
});

test("outbound messages enforce 8 KiB byte cap and open status", () => {
  MockWebSocket.instances = [];
  const conn = createConnection({
    url: "ws://127.0.0.1:3000/ws",
    WebSocketImpl: MockWebSocket as unknown as typeof WebSocket,
  });

  const message: CommonMessage = {
    protocolVersion: 1,
    type: "player:move",
    requestId: "req_1",
    roomId: "room_11111111-1111-4111-8111-111111111111",
    payload: { direction: "up", inputSeq: 1 },
  };

  // Send while not open
  assert.deepEqual(conn.send(message), { ok: false, kind: "not_open" });

  conn.connect();
  const ws = MockWebSocket.instances[0]!;
  ws.simulateOpen();

  // Send valid message
  assert.deepEqual(conn.send(message), { ok: true });
  assert.equal(ws.sent.length, 1);
  assert.equal(JSON.parse(ws.sent[0]!).type, "player:move");

  // Send oversized message (> 8192 bytes)
  const hugePayload = "x".repeat(8200);
  const oversizedMessage: CommonMessage = {
    protocolVersion: 1,
    type: "chat:send",
    requestId: "req_2",
    roomId: "room_11111111-1111-4111-8111-111111111111",
    payload: { text: hugePayload },
  };
  const result = conn.send(oversizedMessage);
  assert.deepEqual(result, { ok: false, kind: "oversized_message" });
  // Verify oversized message was never sent to socket
  assert.equal(ws.sent.length, 1);

  conn.dispose();
});

test("connection disposal closes socket, stops listeners, and prevents further sending", () => {
  MockWebSocket.instances = [];
  const notifications: ConnectionNotification[] = [];
  const conn = createConnection({
    url: "ws://127.0.0.1:3000/ws",
    WebSocketImpl: MockWebSocket as unknown as typeof WebSocket,
  });

  conn.subscribe(n => notifications.push(n));
  conn.connect();
  const ws = MockWebSocket.instances[0]!;
  ws.simulateOpen();

  conn.dispose();
  assert.equal(conn.getStatus(), "disposed");
  assert.equal(ws.readyState, MockWebSocket.CLOSED);

  // Late message or send after disposal
  const message: CommonMessage = {
    protocolVersion: 1,
    type: "player:move",
    requestId: "req_1",
    payload: {},
  };
  assert.deepEqual(conn.send(message), { ok: false, kind: "not_open" });

  // Notifications received include disposed
  assert.equal(notifications.at(-1)?.kind, "status");
  assert.equal((notifications.at(-1) as { status: string }).status, "disposed");
});

test("explicit disconnect retires the socket and connect opens a fresh one without adding subscribers", t => {
  MockWebSocket.instances = [];
  const notifications: ConnectionNotification[] = [];
  const conn = createConnection({
    url: "ws://127.0.0.1:3000/ws",
    WebSocketImpl: MockWebSocket as unknown as typeof WebSocket,
  });
  t.after(() => conn.dispose());
  conn.subscribe(notification => notifications.push(notification));
  conn.connect();
  const original = MockWebSocket.instances[0]!;
  original.simulateOpen();
  const lateMessage = original.onmessage;

  conn.disconnect();
  conn.disconnect();
  assert.equal(conn.getStatus(), "closed");
  assert.equal(original.readyState, MockWebSocket.CLOSED);
  assert.equal(original.onmessage, null);
  assert.equal(original.onclose, null);
  assert.equal(MockWebSocket.instances.length, 1);

  conn.connect();
  const fresh = MockWebSocket.instances[1]!;
  fresh.simulateOpen();
  const message = { protocolVersion: 1, type: "room:update", payload: {} };
  lateMessage?.({ data: JSON.stringify(message) });
  fresh.simulateMessage(JSON.stringify(message));
  assert.deepEqual(notifications, [
    { kind: "status", status: "connecting" }, { kind: "status", status: "open" },
    { kind: "status", status: "closed" }, { kind: "status", status: "connecting" },
    { kind: "status", status: "open" }, { kind: "message", message },
  ]);
});
