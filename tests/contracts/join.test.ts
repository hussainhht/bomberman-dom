import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { parseCommonMessage } from "../../src/shared/protocol/common.js";
import { createPlayerJoinMessage, hasNicknameText, isPlayerJoinMessage } from "../../src/shared/protocol/join.js";

const fixtures: { accepted: unknown[]; rejected: unknown[] } = JSON.parse(
  readFileSync(new URL("../fixtures/contracts/join.json", import.meta.url), "utf8"),
);

test("nickname-entry request uses the common envelope and no client-chosen player identity", () => {
  assert.deepEqual(createPlayerJoinMessage("Bader", "req_1"), fixtures.accepted[0]);
  for (const nickname of ["", " ", "     ", "\t", "   \t   "]) assert.equal(hasNicknameText(nickname), false);
  for (const nickname of ["Bader", "Hussain", "Qasim", "بدر"]) assert.equal(hasNicknameText(nickname), true);
  // Full format/normalization limits belong to the next authoritative task.
  assert.equal(hasNicknameText("Bader".repeat(10)), true);
});

for (const [index, fixture] of fixtures.accepted.entries()) {
  test(`accepts outbound join fixture ${index + 1}`, () => {
    const parsed = parseCommonMessage(JSON.stringify(fixture));
    assert.ok(parsed.ok);
    assert.ok(isPlayerJoinMessage(parsed.message));
  });
}

for (const [index, fixture] of fixtures.rejected.entries()) {
  test(`rejects outbound join fixture ${index + 1}`, () => {
    const parsed = parseCommonMessage(JSON.stringify(fixture));
    assert.equal(parsed.ok && isPlayerJoinMessage(parsed.message), false);
  });
}
