import assert from "node:assert/strict";
import { EventEmitter, once } from "node:events";
import { test, type TestContext } from "node:test";
import { WebSocket, WebSocketServer } from "ws";
import { createGameOrchestrator } from "../../src/server/orchestrator.js";
import { createPeers } from "../../src/server/realtime/peers.js";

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

/** Answers like ws, but can be told to close in the middle of a send. */
class FakeSocket extends EventEmitter {
  readyState: number = WebSocket.OPEN;
  readonly sent: any[] = [];
  closeOn: ((message: any) => boolean) | undefined;
  ping(): void {}
  terminate(): void {
    if (this.readyState === WebSocket.CLOSED) return;
    this.readyState = WebSocket.CLOSED;
    this.emit("close");
  }
  send(text: string): void {
    const message = JSON.parse(text);
    this.sent.push(message);
    if (this.closeOn?.(message)) this.terminate();
  }
  say(type: string, payload: object, fields: object = {}): void {
    this.emit("message", Buffer.from(JSON.stringify({ protocolVersion: 1, type, payload, ...fields })));
  }
}

/** A server without a network. Its host has a private lobby open. */
function fakeLobby(t: TestContext) {
  let now = 1_000;
  t.mock.timers.enable({ apis: ["setInterval", "setTimeout"] });
  const transport = new EventEmitter();
  const server = createGameOrchestrator(transport as WebSocketServer, {
    nowMs: () => now, workMs: () => 0, autoScheduleMatches: false, lobbyWaitMs: 0, countdownDurationMs: 100, seatHoldMs: 0,
  });
  t.after(() => server.dispose());
  const connect = () => {
    const socket = new FakeSocket();
    transport.emit("connection", socket);
    return socket;
  };
  const host = connect();
  host.say("player:join", { nickname: "Host", mode: "create_lobby" }, { requestId: "req_1" });
  const seat = host.sent.find(message => message.type === "request:result").payload.data;
  const join = (i: number) => {
    const guest = connect();
    guest.say("player:join", { nickname: `Guest ${i + 1}`, mode: "code", code: seat.roomCode }, { requestId: "req_1" });
    return guest;
  };
  return {
    server, connect, host, seat, join,
    countDown() { for (let i = 0; i < 5; i++) { now += 100; t.mock.timers.tick(100); } },
    step() { now += 20; server.runMatchTimingPass(); },
  };
}

/** The host plays on with a bot, or with the given number of friends. */
function fakeMatch(t: TestContext, friends = 0) {
  const { server, connect, host, seat, join, countDown, step } = fakeLobby(t);
  const guests = Array.from({ length: friends || 1 }, (_, i) => join(i));
  countDown();
  const start = host.sent.find(message => message.type === "game:start");
  assert.ok(start, "the match is running");
  if (!friends) guests[0]!.terminate(); // A bot takes over, so the room now lives as long as the host does.
  assert.equal(server.getRooms().size, 1);
  return { server, connect, host, guests, seat, matchId: start.matchId as string, step };
}

test("a connection that closes while it gets its seat back ends the room, not the server", t => {
  const { server, connect, seat } = fakeMatch(t);
  const back = connect();
  back.closeOn = message => message.type === "game:start";
  back.say("player:resume", { seatToken: seat.seatToken }, { requestId: "req_1" });
  assert.equal(back.readyState, WebSocket.CLOSED);
  assert.equal(server.getRooms().size, 0);
});

test("a connection that closes while its bomb is answered ends the room, not the server", t => {
  const { server, host, seat, matchId, step } = fakeMatch(t);
  host.closeOn = message => message.type === "request:result" && message.requestId === "req_7";
  host.say("player:bomb", {}, { requestId: "req_7", roomId: seat.roomId, matchId });
  for (let i = 0; i < 40 && host.readyState === WebSocket.OPEN; i++) step();
  assert.equal(host.readyState, WebSocket.CLOSED);
  assert.equal(server.getRooms().size, 0);
});

test("connections that close as an elimination voids their pause vote end the room, not the server", t => {
  const { server, host, guests, seat, matchId, step } = fakeMatch(t, 2);
  const about = { roomId: seat.roomId, matchId };
  host.say("game:pause-request", {}, { requestId: "req_7", ...about });
  assert.equal(host.sent.at(-1).payload.status, "accepted");
  const [room] = server.getRooms().values();
  Object.assign(room!.match!.players[room!.players[2]!.id]!, { lives: 0, eliminated: true });
  for (const socket of [host, ...guests]) {
    socket.closeOn = message => message.type === "game:pause-state" && message.payload.pause.reason === "roster_changed";
  }
  host.say("player:bomb", {}, { requestId: "req_8", ...about }); // Makes the next step one that checks the vote.
  for (let i = 0; i < 40 && host.readyState === WebSocket.OPEN; i++) step();
  assert.deepEqual([host, ...guests].map(socket => socket.readyState), [WebSocket.CLOSED, WebSocket.CLOSED, WebSocket.CLOSED]);
  assert.equal(server.getRooms().size, 0);
});

test("a room that empties while its match starts leaves no match running", t => {
  const { server, host, join, countDown } = fakeLobby(t);
  const guest = join(0);
  for (const socket of [host, guest]) socket.closeOn = message => message.type === "game:start";
  countDown();
  assert.deepEqual([host.readyState, guest.readyState], [WebSocket.CLOSED, WebSocket.CLOSED]);
  assert.equal(server.getRooms().size, 0);
  assert.equal(server.getMatchTiming().activeRooms, 0);
});

test("a host who is lost while letting someone in does not seat them in a closed room", t => {
  const { server, connect, host, seat } = fakeLobby(t);
  const guest = connect();
  guest.say("player:join", { nickname: "Guest", mode: "room", roomId: seat.roomId }, { requestId: "req_1" });
  const { joinRequests } = host.sent.filter(message => message.type === "room:update").at(-1).payload;
  host.closeOn = message => message.requestId === "req_2";
  host.say("room:answer-join", { joinRequestId: joinRequests[0].id, accept: true }, { requestId: "req_2", roomId: seat.roomId });
  assert.equal(host.readyState, WebSocket.CLOSED);
  assert.equal(server.getRooms().size, 0);
  const answers = guest.sent.filter(message => message.type === "request:result").map(message => message.payload.code);
  assert.deepEqual(answers, ["ROOM_NOT_FOUND"]);
});

test("someone who is lost while the room opens to everyone does not get a seat", t => {
  const { server, connect, host, seat } = fakeLobby(t);
  const [first, second] = [connect(), connect()];
  first.say("player:join", { nickname: "First", mode: "room", roomId: seat.roomId }, { requestId: "req_1" });
  second.say("player:join", { nickname: "Second", mode: "room", roomId: seat.roomId }, { requestId: "req_1" });
  first.closeOn = message => { if (message.type === "request:result") second.terminate(); return false; };
  host.say("room:set-visibility", { visibility: "public" }, { requestId: "req_2", roomId: seat.roomId });
  assert.equal(second.readyState, WebSocket.CLOSED);
  assert.deepEqual(server.getRooms().get(seat.roomId)!.players.map(({ nickname }) => nickname), ["Host", "First"]);
  first.terminate();
  host.terminate();
  assert.equal(server.getRooms().size, 0);
});

test("a closed connection is forgotten", t => {
  const transport = new EventEmitter();
  const peers = createPeers(transport as WebSocketServer, {
    nowMs: () => 0, join: socket => ({ socket }), receive: () => {}, leave: () => {}, closed: () => {},
  });
  t.after(() => peers.dispose());
  const sockets = [new FakeSocket(), new FakeSocket(), new FakeSocket()];
  for (const socket of sockets) transport.emit("connection", socket);
  assert.equal([...peers.all()].length, 3);
  sockets[0]!.terminate();
  sockets[2]!.emit("error", new Error("lost"));
  sockets[2]!.terminate();
  assert.deepEqual([...peers.all()].map(peer => peer.socket), [sockets[1]]);
});

test("a connection the heartbeat has given up on is not listened to any more", t => {
  let now = 0;
  t.mock.timers.enable({ apis: ["setInterval"] });
  const transport = new EventEmitter();
  const heard: string[] = [];
  const peers = createPeers(transport as WebSocketServer, {
    nowMs: () => now, join: socket => ({ socket }), receive: (_peer, text) => heard.push(text), leave: () => heard.push("left"), closed: () => {},
  });
  t.after(() => peers.dispose());
  const socket = new FakeSocket();
  transport.emit("connection", socket);
  now = 9_999; // It has never answered the first ping.
  t.mock.timers.tick(1_000);
  socket.emit("message", Buffer.from("in time"));
  now = 10_000;
  socket.emit("message", Buffer.from("too late"));
  assert.deepEqual(heard, ["in time", "left"]);
});
