import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import test, { type TestContext } from "node:test";
import WebSocket from "ws";
import { logConnections } from "../../src/server/connections.js";
import { createGameWebSocketServer } from "../../src/server/websocket.js";

async function fixture(t: TestContext) {
  const server = createServer((request, response) => {
    response.writeHead(404);
    response.end();
  });
  const transport = createGameWebSocketServer(server);
  const lines: string[] = [];
  logConnections(transport, line => lines.push(line));
  const clients: WebSocket[] = [];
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
    async connect() {
      const client = new WebSocket(`ws://127.0.0.1:${address.port}/ws`);
      clients.push(client);
      await once(client, "open");
      return client;
    },
    // The server logs a close after the client finishes its own handshake.
    async waitForLines(count: number) {
      while (lines.length < count) await new Promise(resolve => setImmediate(resolve));
    },
  };
}

test("logs a connection and its normal disconnection", { timeout: 3000 }, async t => {
  const { connect, lines, waitForLines } = await fixture(t);
  const client = await connect();
  assert.match(lines[0] ?? "", /^\[ws\] connected: #1 \(.+, 1 open\)$/);

  client.close(1000);
  await waitForLines(2);
  assert.equal(lines[1], "[ws] disconnected: #1 (code 1000, 0 open)");
});

test("two simultaneous clients are logged independently", { timeout: 3000 }, async t => {
  const { connect, lines, waitForLines } = await fixture(t);
  const first = await connect();
  const second = await connect();
  assert.match(lines[0] ?? "", /connected: #1 .*1 open/);
  assert.match(lines[1] ?? "", /connected: #2 .*2 open/);

  first.close(1000);
  await waitForLines(3);
  assert.equal(lines[2], "[ws] disconnected: #1 (code 1000, 1 open)");
  assert.equal(second.readyState, WebSocket.OPEN);
});

test("an oversized message is logged and does not stop the server", { timeout: 3000 }, async t => {
  const { connect, lines, waitForLines } = await fixture(t);
  const oversized = await connect();
  oversized.send("x".repeat(8193));
  await waitForLines(3);
  assert.match(lines[1] ?? "", /^\[ws\] error: #1 \(.+\)$/);
  assert.match(lines[2] ?? "", /^\[ws\] disconnected: #1 \(code \d+, 0 open\)$/);

  const next = await connect();
  assert.match(lines[3] ?? "", /connected: #2 .*1 open/);
  assert.equal(next.readyState, WebSocket.OPEN);
});
