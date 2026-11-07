import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { createApp } from "Rel3c";
import { createNicknameScreen } from "../../src/client/screens/nickname.js";
import { createRequestSender } from "../../src/client/network/requests.js";
import { connect, disconnect, sendChat, subscribeRoomMessages } from "../../src/client/network/connection.js";
import { createChatMessage, createChatResult, type ChatEntry, type ChatRejectionCode } from "../../src/shared/protocol/chat.js";
import { createPlayerConnectedMessage } from "../../src/shared/protocol/connection.js";
import { createPlayerJoinedMessage, createRoomUpdateMessage, createSystemErrorMessage, type RoomServerMessage } from "../../src/shared/protocol/room.js";
import type { Room } from "../../src/shared/types.js";

const playerId = "11111111-1111-4111-8111-111111111111";
const roomId = "room_22222222-2222-4222-8222-222222222222";
const otherRoomId = "room_33333333-3333-4333-8333-333333333333";
const room: Room = { id: roomId, code: "KQMPTR", visibility: "private", mapId: "super_meth_lab", mapSize: 15, hostPlayerId: playerId, players: [{ id: playerId, nickname: "بدر_2.-" }], phase: "waiting", deadlineMs: null };
const entry = (n: number, text = `message ${n}`): ChatEntry => ({ messageId: `chat_${n}`, playerId, nickname: "بدر_2.-", text, serverTimeMs: n });

test("chat uses the shared request counter, sends intentions only, bounds pending work, and never retries", () => {
  const sent: string[] = [];
  const transport = { readyState: WebSocket.OPEN as number, send: (value: string) => { sent.push(value); } };
  const sender = createRequestSender(transport);
  sender.join("Walter"); sender.probe();
  assert.deepEqual(sender.chat(" \t", roomId), { ok: false, reason: "CHAT_EMPTY" });
  assert.deepEqual(sender.chat("hello", roomId), { ok: true, requestId: "req_3" });
  assert.deepEqual(JSON.parse(sent[2]!), { protocolVersion: 1, type: "chat:send", requestId: "req_3", payload: { text: "hello" } });
  assert.deepEqual(sender.chat("duplicate click", roomId), { ok: false, reason: "chat_pending" });
  assert.equal(sender.settleChat("req_99", roomId), false);
  assert.equal(sender.settleChat("req_3", otherRoomId), false);
  assert.deepEqual(sender.chat("next room", otherRoomId), { ok: true, requestId: "req_4" });
  assert.equal(sender.settleChat("req_4", otherRoomId), true);
  transport.readyState = WebSocket.CLOSED;
  assert.deepEqual(sender.chat("kept", otherRoomId), { ok: false, reason: "not_connected" });
  assert.equal(sent.length, 4);
  const failing = createRequestSender({ readyState: WebSocket.OPEN, send() { throw new Error("private error"); } });
  assert.deepEqual(failing.chat("kept", roomId), { ok: false, reason: "send_failed" });
  assert.deepEqual(failing.chat("not stuck pending", roomId), { ok: false, reason: "send_failed" });
});

test("Rel3c chat retains authoritative order, caps 100 entries, ignores duplicates/old rooms, and clears history on transfer/leave", t => {
  const app = createApp(createNicknameScreen(() => ({ ok: true })));
  t.after(() => app.dispose());
  app.actions.loadChatHistory({ roomId, messages: [entry(4), entry(10)] }); app.actions.showRoom(room);
  app.actions.loadChatHistory({ roomId, messages: [entry(4)] });
  assert.deepEqual(app.state.chat.messages.map(e => e.messageId), ["chat_4", "chat_10"]);
  app.actions.receiveChat(createChatMessage(roomId, entry(9)));
  app.actions.receiveChat(createChatMessage(otherRoomId, entry(11)));
  for (let i = 11; i <= 115; i++) app.actions.receiveChat(createChatMessage(roomId, entry(i)));
  assert.equal(app.state.chat.messages.length, 100);
  assert.equal(app.state.chat.messages[0]!.messageId, "chat_16");
  assert.equal(app.state.chat.messages.at(-1)!.messageId, "chat_115");
  app.actions.receiveChat(createChatMessage(roomId, entry(115)));
  assert.equal(app.state.chat.messages.length, 100);
  app.actions.showRoom({ ...room, id: otherRoomId });
  app.actions.receiveChat(createChatMessage(roomId, entry(116)));
  assert.equal(app.state.chat.messages.length, 0);
  app.actions.receiveChat(createChatMessage(otherRoomId, entry(1)));
  app.actions.editChat("unfinished draft"); app.actions.exitRoom("Disconnected");
  assert.equal(app.state.chat.messages.length, 0); assert.equal(app.state.chat.draft, "unfinished draft"); assert.equal(app.state.chat.pending, null);
});

test("only a correlated acceptance clears the submitted draft; failures, pending delivery, and newer edits preserve text", t => {
  const app = createApp(createNicknameScreen(() => ({ ok: true })));
  t.after(() => app.dispose()); app.actions.showRoom(room);
  const text = "<img src=x onerror=alert(1)>";
  app.actions.editChat(text); app.actions.chatPending({ requestId: "req_2", draft: text });
  assert.equal(app.state.chat.messages.length, 0);
  app.actions.settleChat(createChatResult("req_1", { status: "accepted", data: { roomId, messageId: "chat_1" } }));
  assert.equal(app.state.chat.pending?.requestId, "req_2");
  app.actions.settleChat(createChatResult("req_2", { status: "rejected", code: "CHAT_RATE_LIMITED", message: "Wait a moment." }));
  assert.equal(app.state.chat.draft, text); assert.equal(app.state.chat.pending, null);
  assert.equal(app.state.chat.feedback, "Wait a moment.");
  app.actions.chatPending({ requestId: "req_3", draft: text });
  app.actions.receiveChat(createChatMessage(roomId, entry(1, text)));
  assert.equal(app.state.chat.draft, text); // A delivery is not an acknowledgement.
  app.actions.settleChat(createChatResult("req_3", { status: "accepted", data: { roomId, messageId: "chat_1" } }));
  assert.equal(app.state.chat.draft, ""); assert.equal(app.state.chat.messages[0]!.text, text);
  app.actions.editChat("submitted"); app.actions.chatPending({ requestId: "req_4", draft: "submitted" }); app.actions.editChat("newer edit");
  app.actions.settleChat(createChatResult("req_4", { status: "accepted", data: { roomId, messageId: "chat_2" } }));
  assert.equal(app.state.chat.draft, "newer edit");
  app.actions.chatPending({ requestId: "req_5", draft: "newer edit" });
  app.actions.rejectChatProtocol({ requestId: "req_5", message: "Result unavailable." });
  assert.equal(app.state.chat.pending, null); assert.equal(app.state.chat.draft, "newer edit");
  app.actions.focusChat(true); app.actions.exitRoom("Left"); assert.equal(app.state.chat.focused, false);
});

class FakeSocket extends EventTarget {
  static OPEN = 1;
  static instances: FakeSocket[] = [];
  readyState = 1;
  sent: string[] = [];
  constructor(readonly url: string) { super(); FakeSocket.instances.push(this); }
  send(message: string) { this.sent.push(message); }
  receive(message: unknown) { this.dispatchEvent(new MessageEvent("message", { data: JSON.stringify(message) })); }
  close() { this.readyState = 3; this.dispatchEvent(Object.assign(new Event("close"), { code: 1000 })); }
}
function socketFixture(t: TestContext) {
  const original = globalThis.WebSocket, location = Object.getOwnPropertyDescriptor(globalThis, "location");
  globalThis.WebSocket = FakeSocket as unknown as typeof WebSocket;
  Object.defineProperty(globalThis, "location", { configurable: true, value: { protocol: "http:", host: "localhost:5173" } });
  FakeSocket.instances = [];
  t.after(() => {
    disconnect(); globalThis.WebSocket = original;
    if (location) Object.defineProperty(globalThis, "location", location); else Reflect.deleteProperty(globalThis, "location");
  });
  connect(); const socket = FakeSocket.instances[0]!;
  socket.receive(createPlayerConnectedMessage(playerId));
  return socket;
}

test("session adapter normalizes history/live/results, filters foreign/stale messages, and shares its one socket", t => {
  const socket = socketFixture(t), received: RoomServerMessage[] = [];
  t.after(subscribeRoomMessages(message => received.push(message)));
  assert.deepEqual(sendChat("unjoined"), { ok: false, reason: "not_in_room" });
  socket.receive(createPlayerJoinedMessage(playerId, roomId, "req_10", [entry(1)]));
  socket.receive(createRoomUpdateMessage(room));
  const first = received[0]!; assert.equal(first.type, "player:joined");
  if (first.type === "player:joined") assert.deepEqual(first.payload.chatHistory, [entry(1)]);
  socket.receive(createPlayerJoinedMessage(playerId, roomId, "req_10", [entry(1)]));
  assert.equal(received.length, 2);
  socket.receive(createChatMessage(otherRoomId, entry(2)));
  socket.receive({ ...createChatMessage(roomId, entry(2)), payload: { ...entry(2), extra: "ignored" } });
  const live = received.at(-1)!; assert.deepEqual(live, createChatMessage(roomId, entry(2)));
  assert.equal(received.length, 3);
  const sent = sendChat("hello"); assert.ok(sent.ok);
  socket.receive(createChatResult("req_999", { status: "accepted", data: { roomId, messageId: "chat_3" } }));
  assert.equal(received.length, 3);
  // A forged/delayed foreign-context success cannot consume the pending slot.
  socket.receive(createChatResult(sent.requestId, { status: "accepted", data: { roomId: otherRoomId, messageId: "chat_3" } }));
  assert.equal(received.length, 3);
  assert.deepEqual(sendChat("still pending"), { ok: false, reason: "chat_pending" });
  socket.receive(createChatResult(sent.requestId, { status: "accepted", data: { roomId, messageId: "chat_3" } }));
  assert.equal(received.length, 4);
  socket.receive(createChatResult(sent.requestId, { status: "accepted", data: { roomId, messageId: "chat_3" } }));
  assert.equal(received.length, 4);
  const second = sendChat("kept"); assert.ok(second.ok);
  socket.receive(createSystemErrorMessage("RESULT_UNAVAILABLE", "Unavailable.", second.requestId));
  assert.ok(sendChat("next").ok);
  const oldLength = received.length;
  disconnect(); connect();
  socket.receive(createChatMessage(roomId, entry(100)));
  assert.equal(received.length, oldLength);
  assert.equal(FakeSocket.instances.length, 2);
});

test("client keeps exactly messages 1–100, 2–101, and 51–150 without duplicate history/live entries", t => {
  const app = createApp(createNicknameScreen(() => ({ ok: true })));
  t.after(() => app.dispose());
  const history = Array.from({ length: 100 }, (_, i) => entry(i + 1));
  app.actions.loadChatHistory({ roomId, messages: history }); app.actions.showRoom(room);
  assert.equal(app.state.chat.messages.length, 100);
  app.actions.receiveChat(createChatMessage(roomId, entry(100)));
  assert.equal(app.state.chat.messages.length, 100);
  for (let n = 101; n <= 150; n++) {
    app.actions.receiveChat(createChatMessage(roomId, entry(n)));
    assert.equal(app.state.chat.messages.length, 100);
    assert.deepEqual(app.state.chat.messages.map(message => message.messageId),
      Array.from({ length: 100 }, (_, i) => `chat_${n - 99 + i}`));
  }
  app.actions.loadChatHistory({ roomId, messages: history });
  assert.equal(app.state.chat.messages[0]!.messageId, "chat_51");
  assert.equal(app.state.chat.messages.at(-1)!.messageId, "chat_150");
});

const rejectionCodes: ChatRejectionCode[] = ["CHAT_RATE_LIMITED", "CHAT_EMPTY", "CHAT_TOO_LONG", "CHAT_TOO_MANY_BYTES", "CHAT_INVALID_TEXT", "INVALID_REQUEST", "NOT_IN_ROOM", "CHAT_ID_EXHAUSTED"];
for (const code of rejectionCodes) test(`${code} preserves the submitted draft/history and permits a manual edited retry`, t => {
  const app = createApp(createNicknameScreen(() => ({ ok: true })));
  t.after(() => app.dispose());
  app.actions.loadChatHistory({ roomId, messages: [entry(1)] }); app.actions.showRoom(room);
  const draft = "hello guys";
  app.actions.editChat(draft); app.actions.chatPending({ requestId: "req_2", draft });
  assert.equal(app.state.chat.draft, draft);
  app.actions.settleChat(createChatResult("req_2", { status: "rejected", code, message: "Please edit or retry manually." }));
  assert.equal(app.state.chat.draft, draft); assert.equal(app.state.chat.pending, null);
  assert.deepEqual(app.state.chat.messages, [entry(1)]);
  app.actions.editChat("edited retry"); app.actions.chatPending({ requestId: "req_3", draft: "edited retry" });
  app.actions.settleChat(createChatResult("req_3", { status: "accepted", data: { roomId, messageId: "chat_2" } }));
  assert.equal(app.state.chat.draft, "");
});

test("pending/uncertain delivery keeps draft/history through phase changes without automatic send or retry", t => {
  const sends: string[] = [];
  const transport = { readyState: WebSocket.OPEN, send(message: string) { sends.push(message); } };
  const sender = createRequestSender(transport);
  const app = createApp(createNicknameScreen(() => ({ ok: true })));
  t.after(() => app.dispose());
  app.actions.loadChatHistory({ roomId, messages: [entry(1)] }); app.actions.showRoom(room);
  app.actions.editChat("uncertain draft"); const sent = sender.chat(app.state.chat.draft, roomId); assert.ok(sent.ok);
  app.actions.chatPending({ requestId: sent.requestId, draft: app.state.chat.draft });
  for (const phase of ["countdown", "playing", "finished"] as const) {
    app.actions.showRoom({ ...room, phase, deadlineMs: phase === "countdown" ? 10_000 : null });
    app.actions.receiveChat(createChatMessage(roomId, entry(2)));
    assert.equal(app.state.chat.draft, "uncertain draft");
    assert.equal(app.state.chat.pending?.requestId, sent.requestId);
    assert.deepEqual(sender.chat("not an automatic retry", roomId), { ok: false, reason: "chat_pending" });
  }
  assert.equal(sends.length, 1);
  app.actions.exitRoom("Connection ended");
  assert.equal(app.state.chat.draft, "uncertain draft"); assert.equal(app.state.chat.pending, null);
  assert.equal(app.state.chat.messages.length, 0); assert.equal(sends.length, 1);
});

test("history stores sender text independently of current roster order, departure and Host transfer", t => {
  const app = createApp(createNicknameScreen(() => ({ ok: true })));
  t.after(() => app.dispose());
  const otherId = "44444444-4444-4444-8444-444444444444";
  const messages = [entry(1, "hello"), { ...entry(2, "ready"), playerId: otherId, nickname: "Jesse" }];
  app.actions.loadChatHistory({ roomId, messages });
  app.actions.showRoom({ ...room, players: [...room.players, { id: otherId, nickname: "Jesse" }] });
  app.actions.showRoom({ ...room, players: [{ id: otherId, nickname: "Jesse" }, ...room.players] });
  assert.deepEqual(app.state.chat.messages, messages);
  app.actions.showRoom({ ...room, hostPlayerId: otherId, players: [{ id: otherId, nickname: "Jesse" }] });
  assert.deepEqual(app.state.chat.messages, messages);
  assert.equal(app.state.chat.messages[0]!.nickname, "بدر_2.-");
});

test("chat transition reducer preserves old history before confirmation/failure, then applies only destination history", t => {
  // This tests the chat boundary; the checkout has no Play again wire/UI.
  const app = createApp(createNicknameScreen(() => ({ ok: true })));
  t.after(() => app.dispose());
  app.actions.loadChatHistory({ roomId, messages: [entry(1)] }); app.actions.showRoom({ ...room, phase: "finished" });
  app.actions.editChat("results draft");
  for (const feedback of ["Play again pending", "Admission failed"]) {
    app.actions.showFeedback(feedback);
    assert.equal(app.state.room?.id, roomId); assert.deepEqual(app.state.chat.messages, [entry(1)]);
  }
  const destination = [{ ...entry(1, "already in rematch"), nickname: "Jesse" }];
  app.actions.loadChatHistory({ roomId: otherRoomId, messages: destination });
  app.actions.showRoom({ ...room, id: otherRoomId });
  app.actions.receiveChat(createChatMessage(roomId, entry(2, "late source message")));
  app.actions.receiveChat(createChatMessage(otherRoomId, destination[0]!));
  app.actions.receiveChat(createChatMessage(otherRoomId, entry(2, "new destination message")));
  assert.deepEqual(app.state.chat.messages.map(message => message.text), ["already in rematch", "new destination message"]);
  assert.equal(app.state.chat.draft, "results draft");
  app.actions.showRoom({ ...room, id: "room_55555555-5555-4555-8555-555555555555" });
  assert.equal(app.state.chat.messages.length, 0);
});

test("retired socket chat/history/results cannot populate a fresh session's room", t => {
  const old = socketFixture(t); const received: RoomServerMessage[] = [];
  t.after(subscribeRoomMessages(message => received.push(message)));
  old.receive(createPlayerJoinedMessage(playerId, roomId, "req_1", [entry(1)]));
  old.receive(createRoomUpdateMessage(room)); const pending = sendChat("old pending"); assert.ok(pending.ok);
  disconnect(); connect(); const fresh = FakeSocket.instances[1]!;
  fresh.receive(createPlayerConnectedMessage(playerId));
  fresh.receive(createPlayerJoinedMessage(playerId, otherRoomId, "req_1"));
  fresh.receive(createRoomUpdateMessage({ ...room, id: otherRoomId }));
  const before = received.length;
  old.receive(createChatMessage(roomId, entry(2)));
  old.receive(createPlayerJoinedMessage(playerId, roomId, "req_1", [entry(1)]));
  old.receive(createChatResult(pending.requestId, { status: "accepted", data: { roomId, messageId: "chat_2" } }));
  fresh.receive(createChatMessage(roomId, entry(3)));
  assert.equal(received.length, before);
  fresh.receive(createChatMessage(otherRoomId, entry(1, "fresh")));
  const delivered = received.at(-1)!;
  assert.equal(delivered.type, "chat:message");
  if (delivered.type === "chat:message") assert.equal(delivered.roomId, otherRoomId);
});
