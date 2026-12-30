import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import test, { type TestContext } from "node:test";
import WebSocket from "ws";
import { trackConnections } from "../../src/server/connections.js";
import { createGameWebSocketServer } from "../../src/server/realtime/transport.js";
import { createChatAllowance, checkChatAllowance } from "../../src/server/chat.js";
import { applyRoomDeadlines, deleteRoom, departPlayer, finishRoom, getChatHistory, getRoom, getRoomByPlayer, joinRematch } from "../../src/server/rooms.js";
import { createChatSendMessage, isChatMessage, isChatResult } from "../../src/shared/protocol/chat.js";
import { createJoinByCodeMessage, createPrivateLobbyMessage } from "../../src/shared/protocol/join.js";
import { createClockPingMessage } from "../../src/shared/protocol/clock.js";
import { createRoomUpdateMessage, isPlayerJoinedMessage, isSystemErrorMessage } from "../../src/shared/protocol/room.js";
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
  return { client, at: (value: number) => { time = value; }, rooms, connections };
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
  for (let i = 1; i <= 150; i++) {
    f.at(i * 2000); status(await a.chat(`message ${i}`), "accepted"); await a.next("chat:message");
    if ([100, 101, 102, 150].includes(i)) {
      const retained = getChatHistory(room.id);
      assert.equal(retained.length, 100);
      assert.deepEqual(retained.map(entry => entry.messageId), Array.from({ length: 100 }, (_, index) => `chat_${i - 99 + index}`));
    }
  }
  const history = getChatHistory(room.id);
  assert.equal(history.length, 100); assert.equal(history[0]!.messageId, "chat_51"); assert.equal(history.at(-1)!.messageId, "chat_150");
  for (const invalid of ["", "x".repeat(201), "x" + "\u0301".repeat(400)]) status(await a.chat(invalid), "rejected");
  const malformedId = a.id(); a.send({ protocolVersion: 1, type: "chat:send", requestId: malformedId, payload: {} });
  status(await a.next("request:result", malformedId), "rejected", "INVALID_REQUEST");
  assert.deepEqual(getChatHistory(room.id), history);
  history[0]!.text = "mutated copy"; assert.equal(getChatHistory(room.id)[0]!.text, "message 51");
  const keeper = await f.client();
  assert.deepEqual((await keeper.join("Jesse", room.code)).payload.chatHistory, getChatHistory(room.id));
  await a.close();
  const replacement = await f.client(); const replayed = await replacement.join("Walter", room.code);
  assert.equal(replayed.payload.chatHistory?.length, 100);
  assert.equal(replayed.payload.chatHistory![0]!.playerId, a.playerId);
  assert.notEqual(replacement.playerId, a.playerId);
  assert.equal(keeper.messages.filter(m => m.type === "player:joined").length, 1);
  status(await replacement.chat("new sender"), "accepted");
  const live = await replacement.next("chat:message"); assert.equal(live.payload.messageId, "chat_151");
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

test("waiting/countdown/playing/results chat uses membership; expiry revokes access and destroys history at exactly 60 seconds", { timeout: 5000 }, async t => {
  const f = await fixture(t), a = await f.client(), b = await f.client(), outsider = await f.client();
  const joined = await a.join("Walter"); const room = getRoom(joined.roomId)!;
  await b.join("Jesse", room.code);
  for (const [time, phase] of [[0, "waiting"], [20_000, "countdown"], [30_000, "playing"]] as const) {
    f.at(time);
    status(await a.chat(phase), "accepted");
    const delivered = await a.next("chat:message");
    assert.deepEqual(await b.next("chat:message"), delivered);
    assert.equal(room.phase, phase);
    assert.equal(delivered.payload.nickname, "Walter");
  }
  finishRoom(room.id, 30_000);
  f.at(89_999); status(await b.chat("last results message"), "accepted");
  const final = await b.next("chat:message"); assert.deepEqual(await a.next("chat:message"), final);
  assert.equal(room.phase, "finished"); assert.equal(getChatHistory(room.id).length, 4);
  f.at(90_000); status(await a.chat("after expiry"), "rejected", "NOT_IN_ROOM");
  assert.equal(getRoom(room.id), undefined); assert.equal(getRoomByPlayer(a.playerId), undefined);
  assert.equal(getRoomByPlayer(b.playerId), undefined); assert.deepEqual(getChatHistory(room.id), []);
  status(await b.chat("expired too"), "rejected", "NOT_IN_ROOM");
  status(await outsider.chat("never joined"), "rejected", "NOT_IN_ROOM"); await outsider.barrier();
  assert.equal(outsider.messages.some(message => message.type === "chat:message"), false);
  assert.equal(a.messages.filter(message => message.type === "chat:message").length, 4);
  assert.equal(b.messages.filter(message => message.type === "chat:message").length, 4);
});

test("two simultaneous rooms isolate both live directions and late histories; removed senders and host transfer cannot relabel history", { timeout: 5000 }, async t => {
  const f = await fixture(t), a = await f.client(), b = await f.client(), c = await f.client(), d = await f.client();
  const joinedA = await a.join("Walter"), joinedB = await c.join("Mike");
  const roomA = getRoom(joinedA.roomId)!, roomB = getRoom(joinedB.roomId)!;
  await b.join("Jesse", roomA.code); await d.join("Hank", roomB.code);
  // Unknown sender text is ignored; it cannot impersonate another participant.
  const requestId = a.id(); a.send({ ...createChatSendMessage("hello B", requestId), payload: { text: "hello B", sender: "Mike" } });
  status(await a.next("request:result", requestId), "accepted");
  const messageA = await a.next("chat:message"); assert.deepEqual(await b.next("chat:message"), messageA);
  assert.equal(messageA.payload.playerId, a.playerId); assert.equal(messageA.payload.nickname, "Walter");
  status(await c.chat("hello D"), "accepted");
  const messageB = await c.next("chat:message"); assert.deepEqual(await d.next("chat:message"), messageB);
  const lateA = await f.client(), lateB = await f.client();
  const historyA = (await lateA.join("Late A", roomA.code)).payload.chatHistory!;
  const historyB = (await lateB.join("Late B", roomB.code)).payload.chatHistory!;
  assert.deepEqual(historyA, [{ ...messageA.payload, serverTimeMs: 0 }]);
  assert.deepEqual(historyB, [{ ...messageB.payload, serverTimeMs: 0 }]);
  const stored = getChatHistory(roomA.id);
  // Exercise a live connected socket whose authoritative membership was removed.
  departPlayer(a.playerId, 0);
  assert.equal(roomA.hostPlayerId, b.playerId);
  status(await a.chat("removed sender"), "rejected", "NOT_IN_ROOM");
  status(await b.chat("new host"), "accepted"); await b.next("chat:message"); await lateA.next("chat:message");
  await a.barrier(); await c.barrier(); await d.barrier();
  assert.equal(a.messages.filter(message => message.type === "chat:message").length, 1);
  for (const member of [c, d, lateB]) assert.equal(member.messages.filter(message => message.type === "chat:message" && message.roomId === roomA.id).length, 0);
  assert.deepEqual(getChatHistory(roomA.id)[0], stored[0]);
  const snapshot = createRoomUpdateMessage(roomA); snapshot.payload.players.reverse();
  assert.deepEqual(getChatHistory(roomA.id)[0], stored[0]);
  assert.deepEqual(getChatHistory(roomB.id), historyB);
  await b.close(); await lateA.close();
  assert.equal(getRoom(roomA.id), undefined); assert.deepEqual(getChatHistory(roomA.id), []);
});

test("late rematch return receives only destination history, while source results and rate state stay independent", { timeout: 5000 }, async t => {
  const f = await fixture(t), a = await f.client(), b = await f.client(); const joined = await a.join("Walter");
  const source = getRoom(joined.roomId)!; await b.join("Jesse", source.code);
  f.at(30_000); status(await a.chat("old room"), "accepted"); await a.next("chat:message"); await b.next("chat:message");
  finishRoom(source.id, 30_000);
  const original = getChatHistory(source.id);
  const destination = joinRematch(a.playerId, 30_000, () => "room_88888888-8888-4888-8888-888888888888"); f.rooms.add(destination.id);
  assert.deepEqual(getChatHistory(destination.id), []);
  status(await a.chat("destination only"), "accepted"); await a.next("chat:message");
  status(await b.chat("staying on results"), "accepted"); await b.next("chat:message");
  assert.equal(getChatHistory(source.id)[0]!.messageId, original[0]!.messageId);
  assert.deepEqual(getChatHistory(source.id).map(entry => entry.text), ["old room", "staying on results"]);
  assert.deepEqual(getChatHistory(destination.id).map(entry => entry.text), ["destination only"]);
  assert.equal(joinRematch(b.playerId, 30_000, () => { throw new Error("must reuse destination"); }), destination);
  assert.equal(getRoom(source.id), undefined); assert.deepEqual(getChatHistory(source.id), []);
  const retained = getChatHistory(destination.id);
  assert.deepEqual(retained.map(entry => entry.messageId), ["chat_1"]);
  assert.equal(retained[0]!.playerId, a.playerId);
  status(await b.chat("returned"), "accepted"); const live = await b.next("chat:message"); await a.next("chat:message");
  assert.equal(live.roomId, destination.id); assert.equal(live.payload.messageId, "chat_2");
  applyRoomDeadlines(90_000); assert.equal(getRoom(destination.id), destination);
});

test("deterministic chat rate limits with supplied time (scenarios A–H): burst, boundaries, fractions, cap, room/phase independence, invalid text immunity", { timeout: 5000 }, async t => {
  // --- Unit verification of core rate limit logic ---
  const bucket = createChatAllowance();
  assert.equal(bucket.allowance(10_000), 3);
  assert.equal(checkChatAllowance(bucket, 10_000), true); // #1
  assert.equal(bucket.allowance(10_000), 2);
  assert.equal(checkChatAllowance(bucket, 10_000), true); // #2
  assert.equal(bucket.allowance(10_000), 1);
  assert.equal(checkChatAllowance(bucket, 10_000), true); // #3
  assert.equal(bucket.allowance(10_000), 0);
  assert.equal(checkChatAllowance(bucket, 10_000), false); // #4: rate limited

  // Negative/backwards time does not grant extra tokens
  assert.equal(checkChatAllowance(bucket, 5_000), false);
  assert.equal(bucket.allowance(5_000), 0);

  // Fractional refill: at +1000 ms (t=11000), +0.5 allowance; cannot permit send
  assert.equal(bucket.allowance(11_000), 0.5);
  assert.equal(checkChatAllowance(bucket, 11_000), false);

  // 1,999 ms boundary (t=11999)
  assert.equal(bucket.allowance(11_999), 1999 / 2000);
  assert.equal(checkChatAllowance(bucket, 11_999), false);

  // 2,000 ms boundary (t=12000): exactly one send succeeds
  assert.equal(bucket.allowance(12_000), 1.0);
  assert.equal(checkChatAllowance(bucket, 12_000), true);
  assert.equal(bucket.allowance(12_000), 0);
  assert.equal(checkChatAllowance(bucket, 12_000), false);

  // Capacity cap: after long idle period, restores to 3, never 4, 5, or 100
  assert.equal(bucket.allowance(1_000_000), 3);
  assert.equal(checkChatAllowance(bucket, 1_000_000), true);
  assert.equal(checkChatAllowance(bucket, 1_000_000), true);
  assert.equal(checkChatAllowance(bucket, 1_000_000), true);
  assert.equal(checkChatAllowance(bucket, 1_000_000), false);

  // --- Real WebSocket fixture verification with supplied time ---
  const f = await fixture(t);
  const a = await f.client(), b = await f.client();
  f.at(10_000);
  const joined = await a.join("Walter");
  const room = getRoom(joined.roomId)!;
  await b.join("Jesse", room.code);

  // Scenario G: Invalid/rejected messages do NOT consume rate allowance or alter rate state
  const invalidTexts: [string, string][] = [
    ["", "CHAT_EMPTY"],
    ["   ", "CHAT_EMPTY"],
    ["a\u202e", "CHAT_INVALID_TEXT"],
    ["x".repeat(201), "CHAT_TOO_LONG"],
    ["x" + "\u0301".repeat(400), "CHAT_TOO_MANY_BYTES"],
  ];
  for (const [badText, code] of invalidTexts) {
    status(await a.chat(badText), "rejected", code);
  }
  // Verify no messages delivered or stored from invalid texts
  assert.equal(a.messages.filter(m => m.type === "chat:message").length, 0);
  assert.equal(b.messages.filter(m => m.type === "chat:message").length, 0);
  assert.deepEqual(getChatHistory(room.id), []);

  // Scenario A: Initial burst at t = 10000
  f.at(10_000);
  status(await a.chat("valid 1"), "accepted");
  await a.next("chat:message"); await b.next("chat:message");
  status(await a.chat("valid 2"), "accepted");
  await a.next("chat:message"); await b.next("chat:message");
  status(await a.chat("valid 3"), "accepted");
  const third = await a.next("chat:message"); await b.next("chat:message");
  assert.equal(third.payload.messageId, "chat_3");

  // Send valid message #4 -> RATE LIMITED
  const limited4 = await a.chat("valid 4");
  status(limited4, "rejected", "CHAT_RATE_LIMITED");

  // Scenario H: Rate-limited message behavior
  // - message not stored
  // - message not broadcast
  // - history unchanged
  // - no authoritative chat message created
  assert.equal(a.messages.filter(m => m.type === "chat:message").length, 3);
  assert.equal(b.messages.filter(m => m.type === "chat:message").length, 3);
  assert.equal(getChatHistory(room.id).length, 3);

  // Scenario D: Fractional refill check at t = 11000 (+1000 ms, +0.5 allowance)
  f.at(11_000);
  status(await a.chat("valid at 11000"), "rejected", "CHAT_RATE_LIMITED");
  assert.equal(getChatHistory(room.id).length, 3);

  // Scenario B: 1,999 ms boundary at t = 11999
  f.at(11_999);
  status(await a.chat("valid at 11999"), "rejected", "CHAT_RATE_LIMITED");
  assert.equal(getChatHistory(room.id).length, 3);

  // Scenario C: 2,000 ms boundary at t = 12000
  // Exactly one new send may succeed
  f.at(12_000);
  status(await a.chat("valid at 12000"), "accepted");
  const fourth = await a.next("chat:message"); await b.next("chat:message");
  assert.equal(fourth.payload.messageId, "chat_4");
  // Next immediate send at 12000 fails (no second token yet)
  status(await a.chat("second at 12000"), "rejected", "CHAT_RATE_LIMITED");
  assert.equal(getChatHistory(room.id).length, 4);

  // Exhaust allowance completely: at 14000 (1 token), spend it
  f.at(14_000);
  status(await a.chat("valid at 14000"), "accepted");
  await a.next("chat:message"); await b.next("chat:message");
  status(await a.chat("exhausted at 14000"), "rejected", "CHAT_RATE_LIMITED");

  // Scenario F: No reset on room change / phase changes
  // Advance to countdown at t = 30000
  f.at(30_000); applyRoomDeadlines(30_000); assert.equal(room.phase, "countdown");
  status(await a.chat("countdown 1"), "accepted"); await a.next("chat:message"); await b.next("chat:message");
  status(await a.chat("countdown 2"), "accepted"); await a.next("chat:message"); await b.next("chat:message");
  status(await a.chat("countdown 3"), "accepted"); await a.next("chat:message"); await b.next("chat:message");
  status(await a.chat("countdown 4"), "rejected", "CHAT_RATE_LIMITED");
  f.at(30_500); status(await a.chat("countdown too soon"), "rejected", "CHAT_RATE_LIMITED");

  // Advance to playing at t = 40000
  f.at(40_000); applyRoomDeadlines(40_000); assert.equal(room.phase, "playing");
  status(await a.chat("playing 1"), "accepted"); await a.next("chat:message"); await b.next("chat:message");
  status(await a.chat("playing 2"), "accepted"); await a.next("chat:message"); await b.next("chat:message");
  status(await a.chat("playing 3"), "accepted"); await a.next("chat:message"); await b.next("chat:message");
  status(await a.chat("playing 4"), "rejected", "CHAT_RATE_LIMITED");
  f.at(40_500); status(await a.chat("playing too soon"), "rejected", "CHAT_RATE_LIMITED");

  // Advance to finished / results via finishRoom
  finishRoom(room.id, 40_500); assert.equal(room.phase, "finished");
  f.at(41_000); // 500 ms after last spend
  status(await a.chat("finished too soon"), "rejected", "CHAT_RATE_LIMITED");

  // Rematch room transfer at t = 41000
  const destination = joinRematch(a.playerId, 41_000, () => "room_99999999-9999-4999-8999-999999999999");
  f.rooms.add(destination.id);
  // Still at 41000: moving to new room MUST NOT reset rate allowance
  status(await a.chat("destination immediate"), "rejected", "CHAT_RATE_LIMITED");

  // But after refill at t = 42500 (2000 ms since 40500), exactly one send succeeds in destination!
  f.at(42_500);
  status(await a.chat("destination at refill"), "accepted");
  const destMsg = await a.next("chat:message");
  assert.equal(destMsg.roomId, destination.id);
  assert.equal(destMsg.payload.messageId, "chat_1");
  status(await a.chat("destination second at 42500"), "rejected", "CHAT_RATE_LIMITED");

  // Scenario E: Capacity cap after long idle period
  f.at(200_000);
  // Exactly 3 messages succeed, 4th fails
  status(await a.chat("cap 1"), "accepted"); await a.next("chat:message");
  status(await a.chat("cap 2"), "accepted"); await a.next("chat:message");
  status(await a.chat("cap 3"), "accepted"); await a.next("chat:message");
  status(await a.chat("cap 4"), "rejected", "CHAT_RATE_LIMITED");
});
