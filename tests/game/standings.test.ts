import assert from "node:assert/strict";
import test from "node:test";
import { BOMB_FUSE_MS, createMatch, MATCH_LIMIT_MS, standInForPlayer, stepMatch, type MatchInput, type MatchState } from "../../src/game/match.js";
import { emptyMatchStats, rankStandings, type StandingEntry } from "../../src/shared/standings.js";

const entry = (playerId: string, eliminatedAtMs: number | null, extra: Partial<StandingEntry["stats"]> = {}): StandingEntry =>
  ({ playerId, nickname: playerId, characterId: "mike", livesLeft: eliminatedAtMs === null ? 1 : 0, stats: { ...emptyMatchStats(), eliminatedAtMs, ...extra } });
const places = (rows: { playerId: string; placement: number }[]) => rows.map(row => `${row.placement}:${row.playerId}`);

test("survival decides the place, never eliminations", () => {
  const rows = rankStandings([entry("early", 10_000, { eliminations: 3 }), entry("winner", null), entry("late", 50_000)], 60_000);
  assert.deepEqual(places(rows), ["1:winner", "2:late", "3:early"]);
  assert.deepEqual(rows.map(row => row.survivalMs), [60_000, 50_000, 10_000]);
});

test("players caught in the same moment are separated by what they achieved", () => {
  const rows = rankStandings([entry("winner", null), entry("a", 5_000), entry("b", 5_000, { eliminations: 1 }), entry("c", 1_000)], 5_000);
  assert.deepEqual(places(rows), ["1:winner", "2:b", "3:a", "4:c"]);
});

test("first place is never shared: lives, eliminations, crates and power-ups decide, then the earlier seat", () => {
  const first = (...entries: StandingEntry[]) => {
    const rows = rankStandings(entries, MATCH_LIMIT_MS);
    assert.deepEqual(rows.map(row => row.placement), entries.map((_, index) => index + 1));
    return rows[0]!.playerId;
  };
  assert.equal(first(entry("a", null), { ...entry("b", null), livesLeft: 2 }), "b");
  assert.equal(first(entry("a", null), entry("b", null, { eliminations: 1 })), "b");
  assert.equal(first(entry("a", null), entry("b", null, { cratesDestroyed: 1 })), "b");
  assert.equal(first(entry("a", null, { cratesDestroyed: 2 }), entry("b", null, { eliminations: 1 })), "b");
  assert.equal(first(entry("a", null), entry("b", null, { powerupsCollected: 1 })), "b");
  assert.equal(first(entry("a", 9_000), entry("b", 9_000), entry("c", 100)), "a");
});

test("leaving ranks below being eliminated at the same moment", () => {
  assert.deepEqual(places(rankStandings([entry("w", null), entry("left", 5_000, { departed: true }), entry("out", 5_000)], 5_000)), ["1:w", "2:out", "3:left"]);
});

function play(characters: number, setup: (state: MatchState) => void, inputs: MatchInput[][], until: (state: MatchState) => boolean) {
  let state = createMatch({ matchId: "m", blockDensity: 0, seeds: { map: 1, drops: 1 },
    roster: Array.from({ length: characters }, (_, i) => ({ id: `p${i}`, nickname: `P${i}`, characterId: "mike" })) });
  setup(state);
  for (let i = 0; i < 20_000 && !until(state); i++) state = stepMatch(state, { tick: state.tick + 1, inputs: inputs[i] ?? [] }).state;
  return state;
}

test("the match credits the bomb's owner and publishes the ranking with the outcome", () => {
  const state = play(2, match => {
    Object.assign(match.players.p1!, { x: 2.5, y: 1.5, lives: 1 });
    match.players.p0!.lives = 3;
  }, [[{ kind: "bomb", playerId: "p0", requestId: "req_1" }]], match => match.outcome !== null);
  assert.equal(state.outcome?.winnerPlayerId, "p0");
  const [first, second] = state.outcome!.standings!;
  assert.deepEqual([first!.playerId, first!.placement, first!.eliminations], ["p0", 1, 1]);
  assert.deepEqual([second!.playerId, second!.placement, second!.eliminations], ["p1", 2, 0]);
  assert.ok(second!.survivalMs >= BOMB_FUSE_MS && second!.survivalMs < BOMB_FUSE_MS + 100);
});

test("your own bomb is never an elimination, and one blast for the last two still has one winner", () => {
  const state = play(2, match => {
    match.players.p0!.lives = 1;
    Object.assign(match.players.p1!, { x: 2.5, y: 1.5, lives: 1 });
  }, [[{ kind: "bomb", playerId: "p0", requestId: "req_1" }]], match => match.outcome !== null);
  assert.deepEqual([state.outcome?.kind, state.outcome?.reason, state.outcome?.winnerPlayerId], ["winner", "no_survivors", "p0"]);
  assert.deepEqual(state.outcome!.standings!.map(row => [row.playerId, row.placement, row.eliminations]), [["p0", 1, 1], ["p1", 2, 0]]);
});

test("a player who left stays marked after a bot finished the match for them", () => {
  const start = createMatch({ matchId: "m", blockDensity: 0, roster: ["p0", "p1"].map(id => ({ id, nickname: id })) });
  Object.assign(start.players.p1!, { x: 2.5, y: 1.5, lives: 1 });
  let state = standInForPlayer(start, "p1");
  for (let i = 0; i < 1_000 && !state.outcome; i++) {
    state = stepMatch(state, { tick: state.tick + 1, inputs: i ? [] : [{ kind: "bomb", playerId: "p0", requestId: "req_1" }] }).state;
  }
  assert.equal(state.outcome?.winnerPlayerId, "p0");
  assert.equal(state.outcome!.standings![1]!.departed, true);
});
