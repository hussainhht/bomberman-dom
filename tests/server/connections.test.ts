import assert from "node:assert/strict";
import crypto from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import test, { type TestContext } from "node:test";
import WebSocket, { type RawData } from "ws";
import { trackConnections } from "../../src/server/connections.js";
import { createGameWebSocketServer } from "../../src/server/realtime/transport.js";
import { isPlayerId, parseCommonMessage } from "../../src/shared/protocol/common.js";
import { isPlayerConnectedMessage, type PlayerConnectedMessage } from "../../src/shared/protocol/connection.js";
import { createRequestSender } from "../fixtures/legacy-requests.js";
import { isPlayerJoinMessage } from "../../src/shared/protocol/join.js";

async function fixture(t: TestContext) {
  const server = createServer((request, response) => {
    response.writeHead(404);
    response.end();
  });
  const transport = createGameWebSocketServer(server);
  const lines: string[] = [];
  const connections = trackConnections(transport, line => lines.push(line));
  const clients: WebSocket[] = [];
  const assignments = new Map<WebSocket, PlayerConnectedMessage>();
  t.after(async () => {
    for (const client of clients) client.terminate();
    for (const socket of transport.clients) socket.terminate();
    await new Promise<void>(resolve => transport.close(() => resolve()));
    await new Promise<void>(resolve => server.close(() => resolve()));
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address === "object");
  return {
    lines,
    connections,
    assignment(client: WebSocket) {
      const message = assignments.get(client);
      assert.ok(message);
      return message;
    },
    async connect(query = "") {
      const client = new WebSocket(`ws://127.0.0.1:${address.port}/ws${query}`);
      clients.push(client);
      // Listen before open: the server sends its assignment immediately.
      const received = once(client, "message");
      await once(client, "open");
      const [data, binary] = await received as [RawData, boolean];
      assert.equal(binary, false);
      const parsed = parseCommonMessage(data.toString());
      assert.ok(parsed.ok);
      assert.ok(isPlayerConnectedMessage(parsed.message));
      assignments.set(client, parsed.message);
      return client;
    },
    // The server logs a close after the client finishes its own handshake.
    async waitForLines(count: number) {
      while (lines.length < count) await new Promise(resolve => setImmediate(resolve));
    },
  };
}

test("logs a connection and its normal disconnection", { timeout: 3000 }, async t => {
  const { connect, connections, lines, waitForLines } = await fixture(t);
  const client = await connect();
  assert.equal(connections.size, 1);
  assert.match(lines[0] ?? "", /^\[ws\] connected: #1 \(.+, 1 open\)$/);

  client.close(1000);
  await waitForLines(2);
  assert.equal(lines[1], "[ws] disconnected: #1 (code 1000, 0 open)");
  assert.equal(connections.size, 0);
});

test("two simultaneous clients are logged independently", { timeout: 3000 }, async t => {
  const { connect, connections, assignment, lines, waitForLines } = await fixture(t);
  const first = await connect();
  const second = await connect();
  assert.match(lines[0] ?? "", /connected: #1 .*1 open/);
  assert.match(lines[1] ?? "", /connected: #2 .*2 open/);

  first.close(1000);
  await waitForLines(3);
  assert.equal(lines[2], "[ws] disconnected: #1 (code 1000, 1 open)");
  assert.equal(second.readyState, WebSocket.OPEN);
  assert.equal(connections.has(assignment(first).payload.playerId), false);
  assert.equal(connections.has(assignment(second).payload.playerId), true);
});

test("an oversized message is logged and does not stop the server", { timeout: 3000 }, async t => {
  const { connect, connections, lines, waitForLines } = await fixture(t);
  const oversized = await connect();
  oversized.send("x".repeat(8193));
  await waitForLines(3);
  assert.match(lines[1] ?? "", /^\[ws\] error: #1 \(.+\)$/);
  assert.match(lines[2] ?? "", /^\[ws\] disconnected: #1 \(code \d+, 0 open\)$/);
  assert.equal(connections.size, 0);

  const next = await connect();
  assert.match(lines[3] ?? "", /connected: #2 .*1 open/);
  assert.equal(next.readyState, WebSocket.OPEN);
});

test("two fresh connections receive distinct server UUIDs and transport-only records", { timeout: 3000 }, async t => {
  const { connect, connections, assignment } = await fixture(t);
  const first = await connect();
  const second = await connect();
  const firstId = assignment(first).payload.playerId;
  const secondId = assignment(second).payload.playerId;
  assert.ok(isPlayerId(firstId));
  assert.ok(isPlayerId(secondId));
  assert.notEqual(firstId, secondId);
  assert.equal(connections.size, 2);
  for (const id of [firstId, secondId]) {
    const connection = connections.get(id);
    assert.ok(connection);
    assert.equal(connection.playerId, id);
    assert.equal(connection.socket.readyState, WebSocket.OPEN);
    assert.deepEqual(Object.keys(connection).sort(), ["playerId", "socket"]);
    assert.ok(Object.isFrozen(connection));
  }
});

test("server crypto supplies identity before any request and client IDs cannot replace it", { timeout: 3000 }, async t => {
  const serverId = "11111111-1111-4111-8111-111111111111";
  const spoofedId = "22222222-2222-4222-8222-222222222222";
  const generate = t.mock.method(crypto, "randomUUID", () => serverId);
  const { connect, connections, assignment } = await fixture(t);
  const client = await connect(`?playerId=${spoofedId}`);
  assert.equal(generate.mock.callCount(), 1);
  assert.deepEqual(assignment(client), {
    protocolVersion: 1, type: "player:connected", payload: { playerId: serverId },
  });
  const connection = connections.get(serverId);
  assert.ok(connection);
  const received = once(connection.socket, "message");
  client.send(JSON.stringify({
    protocolVersion: 1, type: "player:connected", payload: { playerId: spoofedId, lives: 99 },
  }));
  await received;
  assert.equal(connections.get(serverId), connection);
  assert.equal(connections.has(spoofedId), false);
  assert.deepEqual(Object.keys(connection).sort(), ["playerId", "socket"]);
});

test("a generated UUID collision is retried without replacing a connection", { timeout: 3000 }, async t => {
  const ids = [
    "11111111-1111-4111-8111-111111111111",
    "11111111-1111-4111-8111-111111111111",
    "22222222-2222-4222-8222-222222222222",
  ] as const;
  let index = 0;
  const generate = t.mock.method(crypto, "randomUUID", () => {
    const id = ids[index++];
    assert.ok(id);
    return id;
  });
  const { connect, connections, assignment } = await fixture(t);
  const first = await connect();
  const original = connections.get(assignment(first).payload.playerId);
  const second = await connect();
  assert.equal(generate.mock.callCount(), 3);
  assert.equal(connections.size, 2);
  assert.equal(connections.get(ids[0]), original);
  assert.equal(assignment(second).payload.playerId, ids[2]);
});

test("abrupt departure releases identity and a fresh connection gets a new UUID", { timeout: 3000 }, async t => {
  const { connect, connections, assignment, waitForLines } = await fixture(t);
  const first = await connect();
  const oldId = assignment(first).payload.playerId;
  const oldSocket = connections.get(oldId)?.socket;
  assert.ok(oldSocket);
  first.terminate();
  await waitForLines(2);
  assert.equal(connections.size, 0);
  assert.equal(oldSocket.listenerCount("error"), 0);
  const second = await connect();
  assert.notEqual(assignment(second).payload.playerId, oldId);
  assert.equal(connections.size, 1);
});

test("join request reaches the existing transport without changing connection identity", { timeout: 3000 }, async t => {
  const { connect, connections, assignment } = await fixture(t);
  const client = await connect();
  const playerId = assignment(client).payload.playerId;
  const connection = connections.get(playerId);
  assert.ok(connection);
  const received = once(connection.socket, "message");
  assert.deepEqual(createRequestSender(client).join("Hussain"), { ok: true });
  const [data, binary] = await received as [RawData, boolean];
  assert.equal(binary, false);
  const parsed = parseCommonMessage(data.toString());
  assert.ok(parsed.ok && isPlayerJoinMessage(parsed.message));
  assert.deepEqual(parsed.message, {
    protocolVersion: 1, type: "player:join", requestId: "req_1", payload: { nickname: "Hussain" },
  });
  assert.equal(connections.get(playerId), connection);
  assert.equal(connections.size, 1);
  assert.deepEqual(Object.keys(connection).sort(), ["playerId", "socket"]);
});
