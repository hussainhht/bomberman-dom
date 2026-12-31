import assert from "node:assert/strict";
import test from "node:test";
import { validateChatText } from "../../src/shared/chat.js";
import { visibleCharacters, utf8Bytes } from "../../src/shared/text.js";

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
