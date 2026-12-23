import assert from "node:assert/strict";
import test from "node:test";
import { createMatch, stepMatch } from "../../src/game/match.js";
import { botInputs } from "../../src/client/local/bots.js";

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
