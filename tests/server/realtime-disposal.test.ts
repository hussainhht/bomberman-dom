import assert from "node:assert/strict";
import { once } from "node:events";
import { test, type TestContext } from "node:test";
import { WebSocket, WebSocketServer } from "ws";
import { createGameOrchestrator } from "../../src/server/orchestrator.js";

async function connected(t: TestContext, seatHoldMs = 0, nowMs?: () => number) {
  const transport = new WebSocketServer({ host: "127.0.0.1", port: 0 });
  await once(transport, "listening");
  const address = transport.address();
  assert.ok(address && typeof address !== "string");
  const server = createGameOrchestrator(transport, { seatHoldMs, ...(nowMs ? { nowMs } : {}) });
  const url = `ws://127.0.0.1:${address.port}/ws`;
  const peer = new WebSocket(url);
  t.after(async () => {
    server.dispose();
    peer.terminate();
    for (const client of transport.clients) client.terminate();
    await new Promise<void>(resolve => transport.close(() => resolve()));
  });
  await once(peer, "open");
  const [socket] = transport.clients;
  assert.ok(socket);
  peer.send(JSON.stringify({
    protocolVersion: 1, type: "player:join", requestId: "req_1",
    payload: { nickname: "Host", mode: "create_lobby" },
  }));
  await once(peer, "message");
  assert.equal(server.getRooms().size, 1);
  return { transport, server, socket, peer, url };
}

test("disposing a live orchestrator detaches its handlers before transport shutdown", { timeout: 5_000 }, async t => {
  const { server, transport, socket } = await connected(t);
  server.dispose();
  server.dispose();
  assert.equal(transport.listenerCount("connection"), 0);
  assert.equal(socket.listenerCount("message"), 0);
  assert.equal(socket.listenerCount("pong"), 0);
  assert.equal(server.getRooms().size, 0);
  assert.equal(server.getMatchTiming().activeRooms, 0);
  socket.emit("error", new Error("receiver error during shutdown"));
  const closed = once(socket, "close");
  socket.terminate();
  await closed;
  assert.equal(socket.listenerCount("error"), 0);
});

test("a terminal socket error retires a seat immediately and close cannot release it twice", { timeout: 5_000 }, async t => {
  const { server, socket } = await connected(t);
  const closed = new Promise<void>(resolve => socket.once("close", () => resolve()));
  socket.emit("error", new Error("connection lost"));
  assert.equal(server.getRooms().size, 0);
  assert.equal(socket.listenerCount("message"), 0);
  assert.equal(socket.readyState, WebSocket.OPEN, "ws may still be sending its close status");
  socket.terminate();
  await closed;
  assert.equal(socket.listenerCount("error"), 0);
  assert.equal(server.getRooms().size, 0);
});

test("when the transport closes first, held seats and connection listeners are released", { timeout: 5_000 }, async t => {
  const { transport, server, socket, peer } = await connected(t, 60_000);
  const disconnected = once(socket, "close");
  peer.terminate();
  await disconnected;
  assert.equal(server.getRooms().size, 1);
  await new Promise<void>(resolve => transport.close(() => resolve()));
  assert.equal(server.getRooms().size, 0);
  assert.equal(transport.listenerCount("connection"), 0);
});

test("an error keeps the default seat hold, and the later close neither restarts nor drops it", { timeout: 5_000 }, async t => {
  const { server, socket, peer, url } = await connected(t, 30_000);
  const [room] = server.getRooms().values();
  const member = room!.players[0]!;
  const closed = new Promise<void>(resolve => socket.once("close", () => resolve()));
  socket.emit("error", new Error("connection lost"));
  assert.equal(member.away, true);
  const timer = member.awayTimer;
  assert.ok(timer);
  peer.terminate();
  await closed;
  assert.equal(member.awayTimer, timer);

  const back = new WebSocket(url);
  t.after(() => back.terminate());
  await once(back, "open");
  back.send(JSON.stringify({ protocolVersion: 1, type: "player:resume", requestId: "req_1", payload: { seatToken: member.seatToken } }));
  const [reply] = await once(back, "message");
  assert.equal(JSON.parse(String(reply)).payload.status, "accepted");
  assert.equal(member.away, false);
});

test("a failed connection that never finishes closing is still dropped by the heartbeat", { timeout: 5_000 }, async t => {
  let now = 0;
  t.mock.timers.enable({ apis: ["setInterval"] });
  const { transport, server, socket } = await connected(t, 0, () => now);
  // An oversized frame puts ws into this state: its close status is sent and nobody answers.
  t.mock.method(socket, "close", () => {});
  Object.defineProperty(socket, "readyState", { get: () => WebSocket.CLOSING });
  socket.emit("error", new Error("too large"));
  assert.equal(server.getRooms().size, 0);
  const terminate = t.mock.method(socket, "terminate");
  for (let second = 0; second < 15; second++) {
    now += 1_000;
    t.mock.timers.tick(1_000);
  }
  assert.equal(terminate.mock.callCount(), 1);
  assert.equal(transport.listenerCount("connection"), 1);
});
