import assert from "node:assert/strict";
import test from "node:test";
import { remainingSeconds } from "../../src/client/countdown.js";

test("remaining seconds round up from the server deadline and clamp at zero", () => {
  assert.equal(remainingSeconds(130_000, 120_000), 10);
  assert.equal(remainingSeconds(130_000, 120_001), 10);
  assert.equal(remainingSeconds(130_000, 129_000), 1);
  assert.equal(remainingSeconds(130_000, 129_999), 1);
  assert.equal(remainingSeconds(130_000, 130_000), 0);
  assert.equal(remainingSeconds(130_000, 140_000), 0);
});
