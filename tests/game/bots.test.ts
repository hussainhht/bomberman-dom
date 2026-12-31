import assert from "node:assert/strict";
import test from "node:test";
import { createMatch, stepMatch } from "../../src/game/match.js";
import { botInputs } from "../../src/game/bots.js";

const roster = ["human", "one", "two", "three"].map(id => ({ id, nickname: id }));

test("all three opponents move, plant bombs and escape the first blast", () => {
  let state = createMatch({ matchId: "local", roster, mapSize: 11, seeds: { map: 19, drops: 21 } });
  const planted = new Set<string>();
  const moved = new Set<string>();
  const initialBlocks = Object.keys(state.blocks).length;
  for (let tick = 1; tick <= 270; tick++) {
    const inputs = Object.values(state.players).slice(1).flatMap(player => botInputs(state, player));
    const result = stepMatch(state, { tick, inputs });
    for (const reply of result.inputResults) {
      if (reply.kind === "bomb" && reply.status === "accepted") planted.add(reply.playerId);
    }
    state = result.state;
    for (const player of Object.values(state.players)) {
      const spawn = state.map.starts[player.id]!;
      if (Math.floor(player.x) !== spawn.x || Math.floor(player.y) !== spawn.y) moved.add(player.id);
    }
  }
  assert.deepEqual(planted, new Set(["one", "two", "three"]));
  assert.deepEqual(moved, planted);
  assert.ok(Object.keys(state.blocks).length < initialBlocks);
  assert.ok(Object.values(state.players).every(p => p.lives === 3));
});

test("a trapped bot never plants a bomb without a safe exit", () => {
  const state = createMatch({ matchId: "local", roster, blockDensity: 0 });
  const bot = state.players.human!;
  state.blocks = { east: { id: "east", x: 2, y: 1 }, south: { id: "south", x: 1, y: 2 } };
  assert.equal(botInputs(state, bot).some(input => input.kind === "bomb"), false);
  bot.eliminated = true;
  assert.deepEqual(botInputs(state, bot), []);
});

test("the match ends when no person is left, and one last bot still wins", () => {
  const seats = roster.map(player => ({ ...player, bot: player.id !== "human" }));
  const finish = (out: string[], players = seats) => {
    let state = createMatch({ matchId: "local", roster: players, mapSize: 11 });
    for (const playerId of out) {
      Object.assign(state.players[playerId]!, { lives: 0, eliminated: true });
      state = stepMatch(state, { tick: state.tick + 1, inputs: [] }).state;
    }
    return state.outcome;
  };
  assert.equal(finish(["one", "two"]), null, "a person and a bot play on");
  const bots = finish(["human"])!;
  assert.deepEqual([bots.kind, bots.reason], ["winner", "only_bots_left"]);
  assert.equal(bots.winnerPlayerId, bots.standings![0]!.playerId);
  assert.deepEqual(bots.standings!.map(row => row.placement), [1, 2, 3, 4], "nobody shares first place");
  assert.equal(finish(["one", "two", "human"])!.winnerPlayerId, "three");
  assert.equal(finish(["human"], roster as never), null, "a match without bots is unchanged");
});
