import assert from "node:assert/strict";
import test from "node:test";
import { CHAT_TEXT_FEEDBACK, validateChatText } from "../../src/shared/chat.js";
import { visibleCharacters, utf8Bytes } from "../../src/shared/text.js";
import { parseCommonMessage, type CommonMessage } from "../../src/shared/protocol/common.js";
import { createChatMessage, createChatResult, createChatSendMessage, isChatHistory, isChatMessage, isChatResult, isChatSendMessage, type ChatEntry } from "../../src/shared/protocol/chat.js";
import { createPlayerJoinedMessage, isPlayerJoinedMessage } from "../../src/shared/protocol/room.js";

const playerId = "11111111-1111-4111-8111-111111111111";
const roomId = "room_22222222-2222-4222-8222-222222222222";
const entry: ChatEntry = { messageId: "chat_1", playerId, nickname: "بدر_2.-", text: "Hello مرحبا 👩‍🔬", serverTimeMs: 0 };
function wire(value: unknown): CommonMessage {
  const parsed = parseCommonMessage(JSON.stringify(value));
  assert.ok(parsed.ok);
  return parsed.message;
}

test("chat request validates only supported intention fields; no authority claims/coercions", () => {
  const request = createChatSendMessage("hello", "req_1");
  assert.ok(isChatSendMessage(wire(request)));
  assert.ok(isChatSendMessage(wire({ ...request, extra: true, payload: { text: "hello", extra: true } })));
  for (const changed of [
    { requestId: "req_01" }, { type: "chat:message" }, { payload: {} },
    ...[null, 42, [], {}].map(text => ({ payload: { text } })),
  ]) assert.equal(isChatSendMessage(wire({ ...request, ...changed })), false);
  for (const key of ["nickname", "playerId", "senderId", "roomId", "messageId", "timestamp", "serverTimeMs", "seq", "order"]) {
    assert.equal(isChatSendMessage(wire({ ...request, [key]: "forged" })), false);
    assert.equal(isChatSendMessage(wire({ ...request, payload: { text: "hello", [key]: "forged" } })), false);
  }
});

for (const count of [199, 200, 201]) test(`chat visible boundary ${count}`, () => {
  const text = "x".repeat(count);
  assert.equal(visibleCharacters(text), count);
  assert.deepEqual(validateChatText(text), count <= 200 ? { ok: true, text } : { ok: false, code: "CHAT_TOO_LONG" });
});
for (const bytes of [799, 800, 801]) test(`chat byte boundary ${bytes} with only one/two graphemes`, () => {
  const text = (bytes % 2 ? "x" : "xx") + "\u0301".repeat(Math.floor((bytes - 1) / 2));
  assert.equal(Buffer.byteLength(text, "utf8"), bytes);
  assert.equal(utf8Bytes(text), bytes);
  assert.ok(visibleCharacters(text) <= 2);
  assert.deepEqual(validateChatText(text), bytes <= 800 ? { ok: true, text } : { ok: false, code: "CHAT_TOO_MANY_BYTES" });
});
for (const text of ["مرحبا", "hello بدر 123", "😀".repeat(200), "👩‍🔬", "می‌روم", "<script>alert(1)</script>", "<img src=x onerror=alert(1)>"]) {
  test(`ordinary Unicode/punctuation remains literal: ${text.slice(0, 35)}`, () => assert.deepEqual(validateChatText(text), { ok: true, text }));
}
test("emoji joining can exceed bytes without exceeding the grapheme limit", () => {
  const text = "👩‍🔬".repeat(100);
  assert.equal(visibleCharacters(text), 100);
  assert.deepEqual(validateChatText(text), { ok: false, code: "CHAT_TOO_MANY_BYTES" });
  assert.deepEqual(validateChatText("😀".repeat(201)), { ok: false, code: "CHAT_TOO_LONG" });
});
test("normalization is NFC, collapsed whitespace, and rejects controls/invalid Unicode/invisible-only input", () => {
  assert.deepEqual(validateChatText(" \tCafe\u0301\r\n  مرحبا\u2028! "), { ok: true, text: "Café مرحبا !" });
  for (const text of ["", " \t\n ", "\u0301", "\u200c\u200d"])
    assert.deepEqual(validateChatText(text), { ok: false, code: "CHAT_EMPTY" });
  for (const text of ["a\u0000", "a\u202e", "a\u2066", "a\u200b", "a\ufeff", "\ud800", "\udc00"])
    assert.deepEqual(validateChatText(text), { ok: false, code: "CHAT_INVALID_TEXT" });
});
test("delivered entries, private acceptance/rejection, and bounded ordered admission history share the contract", () => {
  assert.ok(isChatMessage(wire(createChatMessage(roomId, entry))));
  const result = createChatResult("req_12", { status: "accepted", data: { roomId, messageId: "chat_1" } });
  assert.ok(isChatResult(wire(result)));
  assert.equal(result.requestId, "req_12");
  for (const code of [...Object.keys(CHAT_TEXT_FEEDBACK), "INVALID_REQUEST", "NOT_IN_ROOM", "CHAT_RATE_LIMITED", "CHAT_ID_EXHAUSTED"]) {
    assert.ok(isChatResult(wire({ ...result, payload: { status: "rejected", code, message: "Try again." } })));
  }
  const joined = createPlayerJoinedMessage(playerId, roomId, "req_1", [entry]);
  assert.ok(isPlayerJoinedMessage(wire(joined)));
  assert.ok(isChatHistory([]));
  assert.ok(isChatHistory([entry, { ...entry, messageId: "chat_10" }]));
  for (const history of [[entry, entry], [{ ...entry, messageId: "chat_2" }, entry], [{ ...entry, text: "  hello " }], Array(101).fill(entry)]) {
    assert.equal(isChatHistory(history), false);
    assert.equal(isPlayerJoinedMessage(wire({ ...joined, payload: { playerId, chatHistory: history } })), false);
  }
  for (const payload of [
    { status: "accepted", data: {} },
    { status: "accepted", data: { roomId, messageId: "chat_1" }, code: "CHAT_EMPTY" },
    { status: "rejected", code: "CHAT_EMPTY", message: "Empty", data: {} },
    { status: "rejected", code: "MYSTERY", message: "Unknown" },
    { status: "rejected", code: "CHAT_EMPTY", message: "" },
  ]) assert.equal(isChatResult(wire({ ...result, payload })), false);
  joined.payload.chatHistory![0]!.text = "changed";
  assert.notEqual(entry.text, "changed");
});
