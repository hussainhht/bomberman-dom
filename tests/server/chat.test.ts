import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import test, { type TestContext } from "node:test";
import WebSocket from "ws";
import { trackConnections } from "../../src/server/connections.js";
import { createGameWebSocketServer } from "../../src/server/websocket.js";
import { createChatAllowance } from "../../src/server/chat.js";
import { deleteRoom, finishRoom, getChatHistory, getRoom, joinRematch } from "../../src/server/rooms.js";
import { createChatSendMessage, isChatMessage, isChatResult } from "../../src/shared/protocol/chat.js";
import { createJoinByCodeMessage, createPrivateLobbyMessage } from "../../src/shared/protocol/join.js";
import { createClockPingMessage } from "../../src/shared/protocol/clock.js";
import { isPlayerJoinedMessage, isSystemErrorMessage } from "../../src/shared/protocol/room.js";
import { parseCommonMessage, type CommonMessage } from "../../src/shared/protocol/common.js";

async function fixture(t: TestContext) {
  let time = 0;
  const server = createServer(), transport = createGameWebSocketServer(server);
  const connections = trackConnections(transport, () => {}, () => time);
  const rooms = new Set<string>();
  t.after(async () => {
    const closed = [...transport.clients].map(socket => once(socket, "close"));
    for (const socket of transport.clients) socket.terminate();
    await Promise.all(closed);
    for (const id of rooms) deleteRoom(id);
    await new Promise<void>(resolve => transport.close(() => resolve()));
    await new Promise<void>(resolve => server.close(() => resolve()));
  });
  server.listen(0, "127.0.0.1"); await once(server, "listening");
  const address = server.address(); assert.ok(address && typeof address !== "string");
  const port = address.port;
  async function client() {
    const socket = new WebSocket(`ws://127.0.0.1:${port}/ws`);
    const messages: CommonMessage[] = [], queue: CommonMessage[] = [];
    let waiting: { predicate: (message: CommonMessage) => boolean; resolve: (message: CommonMessage) => void } | undefined;
    socket.on("message", data => {
      const parsed = parseCommonMessage(data.toString()); assert.ok(parsed.ok);
      messages.push(parsed.message);
      if (waiting?.predicate(parsed.message)) { const w = waiting; waiting = undefined; w.resolve(parsed.message); }
      else queue.push(parsed.message);
    });
    const next = (type: string, requestId?: string) => {
      const predicate = (m: CommonMessage) => m.type === type && (requestId === undefined || m.requestId === requestId);
      const index = queue.findIndex(predicate);
      if (index >= 0) return Promise.resolve(queue.splice(index, 1)[0]!);
      assert.equal(waiting, undefined);
      return new Promise<CommonMessage>(resolve => { waiting = { predicate, resolve }; });
    };
    await once(socket, "open"); const identity = await next("player:connected");
    const playerId = identity.payload.playerId as string;
    let counter = 1;
    return {
      socket, playerId, next, messages,
      id: () => `req_${counter++}`,
      send(message: object) { socket.send(JSON.stringify(message)); },
      async join(nickname: string, code?: string) {
        const id = `req_${counter++}`;
        socket.send(JSON.stringify(code ? createJoinByCodeMessage(nickname, code, id) : createPrivateLobbyMessage(nickname, id)));
        const joined = await next("player:joined", id); assert.ok(isPlayerJoinedMessage(joined));
        await next("room:update"); rooms.add(joined.roomId);
        return joined;
      },
      async chat(text: string) {
        const id = `req_${counter++}`;
        socket.send(JSON.stringify(createChatSendMessage(text, id)));
        const result = await next("request:result", id); assert.ok(isChatResult(result));
        return result;
      },
      async barrier() {
        const id = `req_${counter++}`;
        socket.send(JSON.stringify(createClockPingMessage(id))); await next("clock:pong", id);
      },
      async close() {
        const closed = once(connections.get(playerId)!.socket, "close"); socket.close(); await closed;
      },
    };
  }
  return { client, at: (value: number) => { time = value; }, rooms };
}
function status(result: CommonMessage, expected: "accepted" | "rejected", code?: string) {
  assert.ok(isChatResult(result)); assert.equal(result.payload.status, expected);
  if (code) { assert.equal(result.payload.status, "rejected"); if (result.payload.status === "rejected") assert.equal(result.payload.code, code); }
}

test("bucket has an exact burst/refill, fractional accumulation, cap, and independent sessions", () => {
  const bucket = createChatAllowance();
  assert.deepEqual(Array.from({ length: 4 }, () => bucket.spend(0)), [true, true, true, false]);
  for (let at = 1; at < 2000; at++) assert.equal(bucket.spend(at), false);
  assert.equal(bucket.spend(2000), true); assert.equal(bucket.spend(2000), false);
  assert.equal(bucket.spend(3999), false); assert.equal(bucket.spend(4000), true);
  assert.equal(bucket.spend(10_000), true); assert.equal(bucket.spend(10_000), true);
  assert.equal(bucket.spend(10_000), true); assert.equal(bucket.spend(10_000), false);
  assert.equal(createChatAllowance().spend(10_000), true);
});

test("two independent clients receive one authoritative room message; another private/public room receives none", { timeout: 5000 }, async t => {
  const f = await fixture(t), a = await f.client(), b = await f.client(), other = await f.client();
  const joined = await a.join("Walter"); const room = getRoom(joined.roomId)!;
  await b.join("بدر_2.-", room.code); const foreign = await other.join("Walter");
  status(await a.chat("hello"), "accepted");
  const first = await a.next("chat:message"); assert.ok(isChatMessage(first));
  assert.deepEqual(await b.next("chat:message"), first);
  assert.equal(first.roomId, room.id); assert.equal(first.payload.nickname, "Walter"); assert.equal(first.payload.playerId, a.playerId);
  assert.equal(first.payload.text, "hello"); assert.equal(first.serverTimeMs, 0);
  assert.deepEqual(getChatHistory(room.id), [{ ...first.payload, serverTimeMs: 0 }]);
  room.visibility = "public";
  status(await b.chat("مرحبا 👩‍🔬"), "accepted");
  await a.next("chat:message"); await b.next("chat:message"); await other.barrier();
  assert.equal(other.messages.some(m => m.type === "chat:message"), false);
  assert.deepEqual(getChatHistory(foreign.roomId), []);
});

test("authoritative failures, spoofed fields and malformed requests never spend an allowance or create history", { timeout: 5000 }, async t => {
  const f = await fixture(t), a = await f.client();
  status(await a.chat("before join"), "rejected", "NOT_IN_ROOM");
  const joined = await a.join("Walter");
  const invalid: [string, string][] = [[" ", "CHAT_EMPTY"], ["x".repeat(201), "CHAT_TOO_LONG"], ["x" + "\u0301".repeat(400), "CHAT_TOO_MANY_BYTES"], ["a\u202e", "CHAT_INVALID_TEXT"]];
  for (const [text, code] of invalid) status(await a.chat(text), "rejected", code);
  for (const payload of [{}, { text: 42 }, { text: "hello", nickname: "Jesse" }, { text: "hello", roomId: joined.roomId }, { text: "hello", playerId: a.playerId }]) {
    const id = a.id(); a.send({ protocolVersion: 1, type: "chat:send", requestId: id, payload });
    status(await a.next("request:result", id), "rejected", "INVALID_REQUEST");
  }
  for (const change of [{ requestId: "req_0" }, { protocolVersion: 2 }, { type: "chat:message" }]) {
    a.send({ ...createChatSendMessage("hi", a.id()), ...change });
    assert.ok(isSystemErrorMessage(await a.next("system:error")));
  }
  assert.deepEqual(getChatHistory(joined.roomId), []);
  assert.equal(a.messages.some(m => m.type === "chat:message"), false);
  for (let i = 1; i <= 3; i++) {
    const result = await a.chat("accepted " + i); status(result, "accepted");
    assert.equal(result.payload.status, "accepted");
    if (result.payload.status === "accepted") assert.equal(result.payload.data.messageId, `chat_${i}`);
    await a.next("chat:message");
  }
  status(await a.chat("fourth"), "rejected", "CHAT_RATE_LIMITED");
  assert.equal(getChatHistory(joined.roomId).length, 3);
});

test("supplied time and duplicate requests enforce refill without extra broadcasts/IDs or repeated failed operations", { timeout: 5000 }, async t => {
  const f = await fixture(t), a = await f.client(); const joined = await a.join("Walter");
  const id = a.id(); const request = createChatSendMessage(" hello\t ", id);
  a.send(request); const accepted = await a.next("request:result", id); status(accepted, "accepted"); await a.next("chat:message");
  a.send({ ...request, payload: { text: "hello", extra: "ignored" } }); assert.deepEqual(await a.next("request:result", id), accepted);
  a.send({ ...request, payload: { text: "different" } }); const conflict = await a.next("system:error", id);
  assert.ok(isSystemErrorMessage(conflict)); assert.equal(conflict.payload.code, "REQUEST_ID_CONFLICT");
  status(await a.chat("second"), "accepted"); await a.next("chat:message");
  status(await a.chat("third"), "accepted"); await a.next("chat:message");
  const limitedId = a.id(); const limited = createChatSendMessage("fourth", limitedId);
  a.send(limited); const rejected = await a.next("request:result", limitedId); status(rejected, "rejected", "CHAT_RATE_LIMITED");
  f.at(1999); status(await a.chat("too early"), "rejected", "CHAT_RATE_LIMITED");
  f.at(2000); a.send(limited); assert.deepEqual(await a.next("request:result", limitedId), rejected);
  status(await a.chat("at refill"), "accepted"); const fourth = await a.next("chat:message"); assert.equal(fourth.payload.messageId, "chat_4");
  status(await a.chat("no second token"), "rejected", "CHAT_RATE_LIMITED");
  assert.deepEqual(getChatHistory(joined.roomId).map(m => m.messageId), ["chat_1", "chat_2", "chat_3", "chat_4"]);
  f.at(30_000); a.send(request); const expired = await a.next("system:error", id);
  assert.ok(isSystemErrorMessage(expired)); assert.equal(expired.payload.code, "RESULT_UNAVAILABLE");
  assert.equal(a.messages.filter(m => m.type === "chat:message").length, 4);
});

test("server enforces normalized grapheme/byte boundaries, Arabic, emoji and literal markup", { timeout: 5000 }, async t => {
  const f = await fixture(t), a = await f.client(); const joined = await a.join("Walter");
  const accepted = ["x".repeat(199), "x".repeat(200), "x" + "\u0301".repeat(399), "xx" + "\u0301".repeat(399), "😀".repeat(200), "مرحبا", "Hello بدر", "<script>alert(1)</script>", "<img src=x onerror=alert(1)>"];
  for (const [index, text] of accepted.entries()) {
    f.at(index * 2000); status(await a.chat(text), "accepted");
    assert.equal((await a.next("chat:message")).payload.text, text);
  }
  assert.equal(getChatHistory(joined.roomId).length, accepted.length);
});

test("history is capped, ordered numerically, sent privately at admission, and keeps historical sender identity", { timeout: 5000 }, async t => {
  const f = await fixture(t), a = await f.client(); const joined = await a.join("Walter"); const room = getRoom(joined.roomId)!;
  // A one-member waiting room has no deadline, so history can fill without
  // changing authoritative phase or bypassing ordinary admission rules.
  for (let i = 1; i <= 103; i++) { f.at(i * 2000); status(await a.chat(`message ${i}`), "accepted"); await a.next("chat:message"); }
  const history = getChatHistory(room.id);
  assert.equal(history.length, 100); assert.equal(history[0]!.messageId, "chat_4"); assert.equal(history.at(-1)!.messageId, "chat_103");
  history[0]!.text = "mutated copy"; assert.equal(getChatHistory(room.id)[0]!.text, "message 4");
  const keeper = await f.client();
  assert.equal((await keeper.join("Jesse", room.code)).payload.chatHistory?.length, 100);
  await a.close();
  const replacement = await f.client(); const replayed = await replacement.join("Walter", room.code);
  assert.equal(replayed.payload.chatHistory?.length, 100);
  assert.equal(replayed.payload.chatHistory![0]!.playerId, a.playerId);
  assert.notEqual(replacement.playerId, a.playerId);
  assert.equal(keeper.messages.filter(m => m.type === "player:joined").length, 1);
  status(await replacement.chat("new sender"), "accepted");
  const live = await replacement.next("chat:message"); assert.equal(live.payload.messageId, "chat_104");
  assert.equal(live.payload.playerId, replacement.playerId);
  await keeper.next("chat:message");
  deleteRoom(room.id); assert.deepEqual(getChatHistory(room.id), []);
  status(await replacement.chat("expired"), "rejected", "NOT_IN_ROOM");
});

test("playing/results members share chat; new rematch history is empty and same-session transfer preserves allowance", { timeout: 5000 }, async t => {
  const f = await fixture(t), a = await f.client(), b = await f.client(); const joined = await a.join("Walter");
  const source = getRoom(joined.roomId)!; await b.join("Jesse", source.code);
  f.at(30_000);
  status(await a.chat("playing"), "accepted"); await a.next("chat:message"); await b.next("chat:message"); assert.equal(source.phase, "playing");
  finishRoom(source.id, 30_000);
  for (const text of ["results one", "results two"]) { status(await a.chat(text), "accepted"); await a.next("chat:message"); await b.next("chat:message"); }
  const originalHistory = getChatHistory(source.id);
  assert.throws(() => joinRematch(a.playerId, 30_000, () => source.id));
  assert.deepEqual(getChatHistory(source.id), originalHistory);
  assert.ok(source.players.some(player => player.id === a.playerId));
  const destination = joinRematch(a.playerId, 30_000, () => "room_99999999-9999-4999-8999-999999999999"); f.rooms.add(destination.id);
  assert.deepEqual(getChatHistory(destination.id), []); assert.equal(getChatHistory(source.id).length, 3);
  status(await a.chat("no reset"), "rejected", "CHAT_RATE_LIMITED");
  f.at(32_000); status(await a.chat("new room"), "accepted");
  const live = await a.next("chat:message"); assert.equal(live.roomId, destination.id); assert.equal(live.payload.messageId, "chat_1");
  await b.barrier(); assert.equal(b.messages.filter(m => m.type === "chat:message").length, 3);
  assert.equal(getChatHistory(source.id).length, 3);
});
