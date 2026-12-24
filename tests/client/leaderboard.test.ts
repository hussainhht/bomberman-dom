import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import type { StandingRecord } from "../../src/shared/standings.js";

// Node has no CSS loader; the component's stylesheet is irrelevant to these helpers.
registerHooks({
  load: (url, context, nextLoad) => url.endsWith(".css")
    ? { format: "module", source: "", shortCircuit: true }
    : nextLoad(url, context),
});
const { formatSurvival, headingParts, placementLabel, reasonText, splitStandings } =
  await import("../../src/client/screens/leaderboard.js");

const record = (playerId: string, placement: number): StandingRecord => ({
  playerId, placement, nickname: playerId.toUpperCase(), characterId: "mike", eliminations: 0,
  survivalMs: 0, livesLeft: 0, cratesDestroyed: 0, powerupsCollected: 0, departed: false,
});
const winner = { kind: "winner", winnerPlayerId: "a", reason: "last_player_standing" } as const;
const draw = { kind: "draw", winnerPlayerId: null, reason: "no_survivors" } as const;

test("survival time is whole seconds as m:ss", () => {
  assert.equal(formatSurvival(0), "0:00");
  assert.equal(formatSurvival(9999), "0:09");
  assert.equal(formatSurvival(61_000), "1:01");
  assert.equal(formatSurvival(300_000), "5:00");
  assert.equal(formatSurvival(-5), "0:00");
});

test("places read as ordinals", () => {
  assert.deepEqual([1, 2, 3, 4].map(placementLabel), ["1st", "2nd", "3rd", "4th"]);
});

test("a winner is showcased and leaves the rows in server order", () => {
  const standings = [record("a", 1), record("b", 2), record("c", 3)];
  const split = splitStandings(winner, standings);
  assert.deepEqual(split.showcase.map(r => r.playerId), ["a"]);
  assert.deepEqual(split.rows.map(r => r.playerId), ["b", "c"]);
  assert.deepEqual(headingParts(winner, standings), { name: "A", text: " wins" });
});

test("a draw showcases the tied first places and lists everybody", () => {
  const standings = [record("a", 1), record("b", 1), record("c", 3)];
  const split = splitStandings(draw, standings);
  assert.deepEqual(split.showcase.map(r => r.playerId), ["a", "b"]);
  assert.deepEqual(split.rows.map(r => r.playerId), ["a", "b", "c"]);
  assert.deepEqual(headingParts(draw, standings), { name: "", text: "Match draw" });
  assert.equal(reasonText(draw), "Nobody survived");
  assert.equal(reasonText({ ...draw, reason: "time_limit" }), "Time ran out");
});

test("a missing outcome or winner record never invents a winner", () => {
  const standings = [record("b", 1)];
  assert.deepEqual(splitStandings(null, standings).showcase, []);
  assert.deepEqual(splitStandings(winner, standings), { showcase: [], rows: standings });
  assert.equal(headingParts(winner, standings).text, "Match finished");
});
