import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import test, { type TestContext } from "node:test";
import WebSocket from "ws";
import { remainingSeconds } from "../../src/client/countdown.js";
import { createClockSync } from "../../src/client/network/clock.js";
import { createRequestSender } from "../fixtures/legacy-requests.js";
import { trackConnections } from "../../src/server/connections.js";
import { createGameWebSocketServer } from "../../src/server/realtime/transport.js";
import { parseCommonMessage, type CommonMessage } from "../../src/shared/protocol/common.js";
import { isClockPongMessage } from "../../src/shared/protocol/clock.js";
import { isLobbyRoomUpdateMessage, isPlayerJoinedMessage, isSystemErrorMessage } from "../../src/shared/protocol/room.js";

// Server session time is the real monotonic clock plus a test-controlled jump, so a
// 20-second wait can be crossed without sleeping while probes still see a live clock.
async function fixture(t: TestContext) {
  const server = createServer();
  const transport = createGameWebSocketServer(server);
  let jumpMs = 0;
  const serverNow = () => performance.now() + jumpMs;
  const connections = trackConnections(transport, () => {}, serverNow);
  const sockets: WebSocket[] = [];
  const syncs: { stop(): void }[] = [];
  t.after(async () => {
    for (const sync of syncs) sync.stop();
    const closing = [...transport.clients].map(socket => once(socket, "close"));
    for (const socket of sockets) socket.terminate();
    for (const socket of transport.clients) socket.terminate();
    await Promise.all(closing);
    await new Promise<void>(resolve => transport.close(() => resolve()));
    await new Promise<void>(resolve => server.close(() => resolve()));
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const { port } = address;

  // `origin` shifts this client's local monotonic clock, as a different page-load
  // time would: the client and server numbers share no origin.
  async function client(origin: number) {
    const socket = new WebSocket(`ws://127.0.0.1:${port}/ws`);
    sockets.push(socket);
    const local = () => performance.now() + origin;
    const sender = createRequestSender(socket as unknown as Parameters<typeof createRequestSender>[0]);
    const sync = createClockSync({ now: local, probe: () => sender.probe() });
    syncs.push(sync);
    const messages: CommonMessage[] = [];
    let room: CommonMessage | undefined;
    const waiters: (() => void)[] = [];
    socket.on("message", data => {
      const receivedAt = local();
      const parsed = parseCommonMessage(data.toString());
      assert.ok(parsed.ok);
      const message = parsed.message;
      if (isClockPongMessage(message)) {
        sync.receive(message.requestId, message.payload.receivedAtMs, message.payload.sentAtMs, receivedAt);
        return;
      }
      messages.push(message);
      if (isLobbyRoomUpdateMessage(message)) room = message;
      for (const wake of waiters.splice(0)) wake();
    });
    await once(socket, "open");
    sync.start();
    const until = async (done: () => boolean) => {
      const deadline = performance.now() + 4000;
      while (!done()) {
        assert.ok(performance.now() < deadline, "timed out waiting for the server");
        await new Promise<void>(resolve => { waiters.push(resolve); setTimeout(resolve, 20); });
      }
    };
    await until(() => messages.some(message => message.type === "player:connected"));
    await until(() => sync.serverTime() !== null);
    return {
      socket, sender, sync, local, messages, until,
      get room() { return room; },
      phase: () => (room?.payload.phase as string | undefined),
      deadline: () => (room?.payload.deadlineMs as number | null | undefined),
      count: () => (room?.payload.players as unknown[] | undefined)?.length ?? 0,
      code: () => room?.payload.code as string,
      join: async (nickname: string, code?: string) => {
        const before = messages.length;
        const result = code === undefined ? sender.join(nickname) : sender.joinByCode(nickname, code);
        assert.ok(result.ok);
        await until(() => messages.slice(before).some(m => isPlayerJoinedMessage(m) || isSystemErrorMessage(m)));
        const reply = messages.slice(before).find(m => isPlayerJoinedMessage(m) || isSystemErrorMessage(m))!;
        assert.ok(isPlayerJoinedMessage(reply), JSON.stringify(reply));
        await until(() => room !== undefined);
      },
    };
  }
  return { client, jump: (ms: number) => { jumpMs += ms; }, serverNow };
}

test("a clock probe is answered before joining, lands near the server clock, and creates no room or membership", { timeout: 5000 }, async t => {
  const { client, serverNow } = await fixture(t);
  const a = await client(0);
  // The browser's local origin differs from the server's, yet the estimate lands near the server clock.
  const estimate = a.sync.serverTime()!;
  assert.ok(Math.abs(estimate - serverNow()) < 100, `${estimate} vs ${serverNow()}`);
  assert.equal(a.room, undefined);
  // Probes shared the request counter; a later admission with a higher ID is still fresh.
  await a.join("Bader");
  assert.equal(a.count(), 1);
  assert.equal(a.phase(), "waiting");
  assert.equal(a.deadline(), null);
});

test("malformed or wrong-direction clock messages are rejected and cannot disturb the connection", { timeout: 5000 }, async t => {
  const { client } = await fixture(t);
  const a = await client(0);
  a.sync.stop();
  const before = a.messages.length;
  a.socket.send(JSON.stringify({ protocolVersion: 1, type: "clock:ping", requestId: "req_0", payload: {} }));
  a.socket.send(JSON.stringify({ protocolVersion: 1, type: "clock:ping", payload: {} }));
  a.socket.send(JSON.stringify({ protocolVersion: 1, type: "clock:pong", requestId: "req_9", payload: { receivedAtMs: 1, sentAtMs: 2 } }));
  await a.until(() => a.messages.length >= before + 3);
  assert.deepEqual(a.messages.slice(before).map(m => m.type), ["system:error", "system:error", "system:error"]);
  await a.join("Bader");
  assert.equal(a.count(), 1);
});

test("four clients with different local clock origins show the same countdown from one server deadline", { timeout: 15_000 }, async t => {
  const { client, serverNow } = await fixture(t);
  const origins = [0, 4_321_000, 90_000_000, 777];
  const [a, b, c, d] = await Promise.all(origins.map(origin => client(origin)));
  const players = [a!, b!, c!, d!];

  // One player: no timer.
  await a!.join("Bader");
  assert.equal(a!.phase(), "waiting"); assert.equal(a!.deadline(), null);
  const code = a!.code();

  // Second player starts the 20 s wait.
  await b!.join("Hussain", code);
  await a!.until(() => a!.count() === 2 && b!.count() === 2);
  const waitDeadline = a!.deadline()!;
  assert.equal(a!.phase(), "waiting");
  assert.equal(b!.deadline(), waitDeadline);
  assert.ok(waitDeadline - serverNow() > 19_000 && waitDeadline - serverNow() <= 20_000);

  // A third player does not move the original deadline.
  await new Promise(resolve => setTimeout(resolve, 150));
  await c!.join("Qasim", code);
  await a!.until(() => [a!, b!, c!].every(p => p.count() === 3));
  for (const p of [a!, b!, c!]) { assert.equal(p.deadline(), waitDeadline); assert.equal(p.phase(), "waiting"); }

  // A fourth during the wait starts the shared 10 s countdown now.
  const fourthAt = serverNow();
  await d!.join("Walter", code);
  await a!.until(() => players.every(p => p.count() === 4 && p.phase() === "countdown"));
  const deadline = a!.deadline()!;
  assert.ok(deadline >= fourthAt + 10_000 && deadline <= serverNow() + 10_000);
  for (const p of players) assert.equal(p.deadline(), deadline);
  assert.ok(players.every(p => p.code() === code));

  // Every client, despite its own origin, shows the same remaining time and tracks the server clock.
  for (const p of players) {
    const estimate = p.sync.serverTime()!;
    assert.ok(Math.abs(estimate - serverNow()) < 100, `estimate ${estimate} vs ${serverNow()}`);
  }
  const shown = players.map(p => remainingSeconds(deadline, p.sync.serverTime()!));
  assert.ok(Math.max(...shown) - Math.min(...shown) <= 1, `displayed ${shown}`);
  assert.ok(shown.every(seconds => seconds >= 9 && seconds <= 10), `displayed ${shown}`);
});

test("wait expiry with two players starts the countdown for both; the server, not a client, then starts the match", { timeout: 15_000 }, async t => {
  const { client, jump, serverNow } = await fixture(t);
  const a = await client(123), b = await client(5_000_000);
  await a.join("Bader");
  await b.join("Hussain", a.code());
  await a.until(() => a.count() === 2 && b.count() === 2);
  const waitDeadline = a.deadline()!;

  jump(waitDeadline - serverNow() + 1);
  await a.until(() => a.phase() === "countdown" && b.phase() === "countdown");
  // The countdown deadline is the wait deadline plus ten seconds, identical for both.
  assert.equal(a.deadline(), waitDeadline + 10_000);
  assert.equal(b.deadline(), waitDeadline + 10_000);
  assert.ok(remainingSeconds(a.deadline()!, a.sync.serverTime()!) >= 9);

  // A third arrival during the countdown is admitted and preserves the deadline.
  const c = await client(42);
  await c.join("Qasim", a.code());
  await a.until(() => a.count() === 3 && c.count() === 3);
  for (const p of [a, b, c]) assert.equal(p.deadline(), waitDeadline + 10_000);

  // With about seven seconds left, a fourth arrival fills the room but neither
  // resets the countdown to ten nor shortens it.
  jump(waitDeadline + 10_000 - serverNow() - 7000);
  const d = await client(7_000_000);
  await d.join("Walter", a.code());
  await a.until(() => [a, b, c, d].every(p => p.count() === 4));
  for (const p of [a, b, c, d]) { assert.equal(p.phase(), "countdown"); assert.equal(p.deadline(), waitDeadline + 10_000); }
  assert.ok(waitDeadline + 10_000 - serverNow() <= 7000);
  // The late arrival derives the CURRENT number from the same deadline (about 7),
  // not a fresh 10. Only its estimate is fresh: the test server's clock was jumped
  // after the earlier members last probed, so theirs lags until their next probe.
  const lateShown = remainingSeconds(d.deadline()!, d.sync.serverTime()!);
  const serverShown = remainingSeconds(d.deadline()!, serverNow());
  assert.ok(lateShown === 6 || lateShown === 7, `late joiner displayed ${lateShown}`);
  assert.ok(Math.abs(lateShown - serverShown) <= 1, `late joiner ${lateShown} vs server ${serverShown}`);

  // Reaching the deadline closes the room to the match; late join is refused.
  jump(waitDeadline + 10_000 - serverNow() + 1);
  await a.until(() => [a, b, c, d].every(p => p.phase() === "playing"));
  assert.equal(a.deadline(), null);
  const late = await client(0);
  const before = late.messages.length;
  assert.ok(late.sender.joinByCode("Late", a.code()).ok);
  await late.until(() => late.messages.length > before);
  const reply = late.messages.at(-1)!;
  assert.ok(isSystemErrorMessage(reply)); assert.equal(reply.payload.code, "ROOM_CLOSED");
  assert.equal(a.count(), 4);
});

test("a departure leaving two keeps the deadline; dropping below two cancels it and a new pair gets a fresh wait", { timeout: 15_000 }, async t => {
  const { client, jump, serverNow } = await fixture(t);
  const [a, b, c] = await Promise.all([client(1), client(2), client(3)]);
  await a.join("Bader"); await b.join("Hussain", a.code()); await c.join("Qasim", a.code());
  await a.until(() => [a, b, c].every(p => p.count() === 3));
  const waitDeadline = a.deadline()!;
  jump(waitDeadline - serverNow() + 1);
  await a.until(() => [a, b, c].every(p => p.phase() === "countdown"));
  const deadline = a.deadline()!;

  c.socket.close();
  await a.until(() => a.count() === 2 && b.count() === 2);
  assert.equal(a.phase(), "countdown"); assert.equal(a.deadline(), deadline); assert.equal(b.deadline(), deadline);

  b.socket.close();
  await a.until(() => a.count() === 1);
  assert.equal(a.phase(), "waiting"); assert.equal(a.deadline(), null);

  const d = await client(4);
  const joinedAt = serverNow();
  await d.join("Walter", a.code());
  await a.until(() => a.count() === 2);
  assert.equal(a.phase(), "waiting");
  assert.ok(a.deadline()! >= joinedAt + 19_000 && a.deadline()! <= serverNow() + 20_000);
  assert.notEqual(a.deadline(), waitDeadline);
});

test("clients cannot start the match or set a phase/deadline: forged messages change nothing", { timeout: 15_000 }, async t => {
  const { client } = await fixture(t);
  const [a, b, c, d, outsider] = await Promise.all([0, 11, 222, 3333, 44_444].map(origin => client(origin)));
  await a!.join("Bader");
  const code = a!.code();
  await b!.join("Hussain", code); await c!.join("Qasim", code); await d!.join("Walter", code);
  const members = [a!, b!, c!, d!];
  await a!.until(() => members.every(p => p.count() === 4 && p.phase() === "countdown"));
  const deadline = a!.deadline()!;
  const roomId = a!.room!.roomId as string;
  const updatesBefore = members.map(p => p.messages.filter(isLobbyRoomUpdateMessage).length);

  // Server-to-client events and invented start/finish commands are not client requests.
  const forged = [
    { type: "room:start", payload: {} },
    { type: "match:start", payload: { roomId } },
    { type: "countdown:finished", payload: { deadlineMs: 0, remainingSeconds: 0 } },
    { type: "lobby:countdown", payload: { deadlineMs: 1, phase: "playing" } },
    { type: "room:update", roomId, payload: { phase: "playing", deadlineMs: null, players: [] } },
  ].map(message => ({ protocolVersion: 1, ...message }));
  const errorsBefore = (p: typeof b) => p!.messages.filter(isSystemErrorMessage).length;
  const bBefore = errorsBefore(b), outsiderBefore = errorsBefore(outsider);
  for (const sender of [b!, outsider!]) for (const message of forged) sender.socket.send(JSON.stringify(message));
  await b!.until(() => errorsBefore(b) - bBefore === forged.length);
  await outsider!.until(() => errorsBefore(outsider) - outsiderBefore === forged.length);
  for (const sender of [b!, outsider!])
    for (const reply of sender.messages.filter(isSystemErrorMessage).slice(-forged.length)) assert.equal(reply.payload.code, "INVALID_MESSAGE");

  // Authority fields riding on a legitimate join are ignored. The full room sends
  // this outsider to a new lobby whose phase/deadline are the server's own.
  const joinAttempt = outsider!.messages.length;
  outsider!.socket.send(JSON.stringify({
    protocolVersion: 1, type: "player:join", requestId: "req_9001",
    payload: { nickname: "Mallory", phase: "playing", deadlineMs: 1, countdownDeadlineMs: 1, remainingSeconds: 0, hostPlayerId: "x" },
  }));
  await outsider!.until(() => outsider!.messages.slice(joinAttempt).some(isPlayerJoinedMessage));
  await outsider!.until(() => outsider!.count() === 1);
  assert.notEqual(outsider!.code(), code);
  assert.equal(outsider!.phase(), "waiting");
  assert.equal(outsider!.deadline(), null);

  await new Promise(resolve => setTimeout(resolve, 150));
  // The four members saw no publication at all and still share the original deadline.
  assert.deepEqual(members.map(p => p.messages.filter(isLobbyRoomUpdateMessage).length), updatesBefore);
  for (const p of members) { assert.equal(p.phase(), "countdown"); assert.equal(p.deadline(), deadline); assert.equal(p.count(), 4); }
});

test("two rooms keep separate codes, counts, and deadlines", { timeout: 15_000 }, async t => {
  const { client } = await fixture(t);
  const [a1, a2, b1, b2, b3] = await Promise.all([client(0), client(10), client(20), client(30), client(40)]);
  await a1.join("Bader");
  // Create a separate lobby by code-less private creation.
  const created = b1.sender.createLobby("Alpha");
  assert.ok(created.ok);
  await b1.until(() => b1.room !== undefined);
  assert.notEqual(b1.code(), a1.code());
  await a2.join("Hussain", a1.code());
  await b2.join("Beta", b1.code());
  await b3.join("Gamma", b1.code());
  await a1.until(() => a1.count() === 2 && b1.count() === 3);
  assert.equal(a1.count(), 2); assert.equal(b1.count(), 3);
  const roomA = a1.code(), roomB = b1.code();
  const deadlineA = a1.deadline();
  const updatesBefore = a1.messages.length;
  const extra = await client(50);
  await extra.join("Delta", roomB);
  await b1.until(() => b1.count() === 4 && b1.phase() === "countdown");
  await new Promise(resolve => setTimeout(resolve, 100));
  // Room A saw nothing from room B: same code, count, phase and deadline.
  assert.equal(a1.messages.length, updatesBefore);
  assert.equal(a1.code(), roomA); assert.equal(a1.count(), 2);
  assert.equal(a1.phase(), "waiting"); assert.equal(a1.deadline(), deadlineA);
  assert.equal(b1.code(), roomB);
});
