import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { parseCommonMessage } from "../../src/shared/protocol/common.js";
import { createPlayerConnectedMessage, isPlayerConnectedMessage } from "../../src/shared/protocol/connection.js";

const fixtures: { accepted: unknown[]; rejected: unknown[] } = JSON.parse(
  readFileSync(new URL("../fixtures/contracts/connection.json", import.meta.url), "utf8"),
);

test("connection assignment uses the existing envelope and unprefixed UUID", () => {
  const playerId = "11111111-1111-4111-8111-111111111111";
  assert.deepEqual(createPlayerConnectedMessage(playerId), fixtures.accepted[0]);
});

for (const [index, fixture] of fixtures.accepted.entries()) {
  test(`accepts connection assignment fixture ${index + 1}`, () => {
    const parsed = parseCommonMessage(JSON.stringify(fixture));
    assert.ok(parsed.ok);
    assert.ok(isPlayerConnectedMessage(parsed.message));
  });
}

for (const [index, fixture] of fixtures.rejected.entries()) {
  test(`rejects connection assignment fixture ${index + 1}`, () => {
    const parsed = parseCommonMessage(JSON.stringify(fixture));
    assert.equal(parsed.ok && isPlayerConnectedMessage(parsed.message), false);
  });
}
