import assert from "node:assert/strict";
import test from "node:test";
import { nicknameKey, validateNickname } from "../../src/shared/nickname.js";

test("normalizes Unicode nicknames without deleting unsupported characters", () => {
  for (const nickname of ["Bader", "Hussain", "Qasim", "Bader2", "Bader A", "بدر", "عبدالله", "李", "A_1-."]) {
    assert.deepEqual(validateNickname(nickname), { ok: true, nickname });
  }
  assert.deepEqual(validateNickname("  Bader\u00a0 \u2003A  "), { ok: true, nickname: "Bader A" });
  assert.deepEqual(validateNickname(" Jose\u0301 "), { ok: true, nickname: "José" });
  assert.equal(nicknameKey("  BADER   A "), nicknameKey("Bader A"));
});

test("rejects blanks, unsupported characters, controls, formatting and malformed Unicode", () => {
  for (const draft of ["", " ", "     ", "\t", "A\tB", "A\n", "A\rB", "A\u2028B", "A\u2029B",
    "<script>", "😀", "...", "_-", "\u0301", "A\0", "A\u202e", "A\u2066", "A\u200d", "A\ufeff", "A\ud800", "\udc00B"]) {
    assert.equal(validateNickname(draft).ok, false, JSON.stringify(draft));
  }
});

test("enforces independent grapheme and normalized UTF-8 byte limits without truncation", () => {
  assert.equal(validateNickname("a".repeat(16)).ok, true);
  assert.equal(validateNickname("a".repeat(17)).ok, false);
  // One letter + combining marks is one visible grapheme. 16 * 6 = 96 bytes.
  const cluster = "ب\u0651\u0652";
  assert.equal(new TextEncoder().encode(cluster.repeat(16)).byteLength, 96);
  assert.equal(validateNickname(cluster.repeat(16)).ok, true);
  assert.equal(validateNickname(cluster.repeat(15) + cluster + "\u0653").ok, false);
  assert.equal(validateNickname("e\u0301".repeat(16)).ok, true);
});
