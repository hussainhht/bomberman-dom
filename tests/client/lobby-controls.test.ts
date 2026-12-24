import assert from "node:assert/strict";
import test from "node:test";
import { readySummary, waitLine } from "../../src/client/screens/lobby-controls.js";

test("Ready counts connected people only and says what the lobby waits for", () => {
  const me = { id: "a", isReady: true };
  assert.deepEqual(readySummary([me], "a"), { ready: 1, people: 1, mine: true, short: true });
  assert.equal(waitLine([me]), "WAITING FOR MORE CREW");
  const crew = [me, { id: "b" }, { id: "c", isAway: true }, { id: "bot", isBot: true, isReady: true }];
  assert.deepEqual(readySummary(crew, "b"), { ready: 1, people: 2, mine: false, short: false });
  assert.equal(waitLine(crew), "WAITING FOR 1 TO BE READY");
  assert.equal(waitLine([me, { id: "bot", isBot: true }]), "STARTING…");
});
