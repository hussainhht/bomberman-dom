import assert from "node:assert/strict";
import test from "node:test";
import {
  createMatch,
  speedFromLevel,
  SPEED_LEVEL_MAX,
  stepMatch,
  type MatchInput,
  type MatchState,
} from "../../src/game/match.js";
import type { Direction, Point } from "../../src/game/movement.js";

const PLAYER_SIZE = 0.7;
const TOLERANCE = 1e-9;

function near(actual: number, expected: number) {
  assert.ok(Math.abs(actual - expected) <= TOLERANCE, `expected ${expected}, got ${actual}`);
}

function separated(state: MatchState) {
  const active = Object.values(state.players).filter(player => !player.eliminated && player.lives > 0);
  for (const [index, a] of active.entries()) {
    for (const b of active.slice(index + 1)) {
      assert.ok(Math.abs(a.x - b.x) >= PLAYER_SIZE - TOLERANCE || Math.abs(a.y - b.y) >= PLAYER_SIZE - TOLERANCE,
        `tick ${state.tick}: ${a.id} (${a.x}, ${a.y}) overlaps ${b.id} (${b.x}, ${b.y})`);
    }
  }
}

function createScenario(positions: Record<string, Point>, reverse = false): MatchState {
  const ids = Object.keys(positions);
  const state = createMatch({ matchId: "player-collision", blockDensity: 0,
    roster: ids.map(id => ({ id, nickname: id, characterId: "walter_white" })) });
  if (reverse) state.players = Object.fromEntries(Object.entries(state.players).reverse());
  for (const [id, pos] of Object.entries(positions)) Object.assign(state.players[id]!, pos);
  separated(state);
  return state;
}

function move(playerId: string, direction: Direction, inputSeq = 1): MatchInput {
  return { kind: "move", playerId, direction, inputSeq };
}

function advance(state: MatchState, ...inputs: MatchInput[]): MatchState {
  const next = stepMatch(state, { tick: state.tick + 1, inputs }).state;
  separated(next);
  for (const [id, player] of Object.entries(next.players)) {
    const previous = state.players[id]!;
    const path = player.path ?? [];
    let travel = 0;
    if (path.length) {
      assert.deepEqual(path[0], { x: previous.x, y: previous.y });
      assert.deepEqual(path.at(-1), { x: player.x, y: player.y });
      for (let index = 1; index < path.length; index++) {
        const from = path[index - 1]!;
        const to = path[index]!;
        assert.ok(from.x === to.x || from.y === to.y, `${id} has a non-cardinal segment`);
        travel += Math.abs(from.x - to.x) + Math.abs(from.y - to.y);
      }
    } else {
      assert.equal(player.x, previous.x);
      assert.equal(player.y, previous.y);
    }
    const budget = previous.speedTilesPerSecond * (next.matchTimeMs - state.matchTimeMs) / 1000;
    assert.ok(travel <= budget + TOLERANCE, `${id} used ${travel} of ${budget} movement on tick ${next.tick}`);
  }
  return next;
}

test("a stationary protected player stops a mover at contact and cannot be pushed", () => {
  let state = createScenario({ a: { x: 2.4, y: 1.5 }, b: { x: 3.35, y: 1.5 } });
  state.players.b!.protectedUntilMs = 1500;
  for (let tick = 1; tick <= 60; tick++) {
    state = advance(state, ...(tick % 6 === 1 ? [move("a", "right", tick)] : []));
    assert.equal(state.players.b!.x, 3.35);
    assert.equal(state.players.b!.lives, 3);
    if (tick >= 6) near(state.players.a!.x, 2.65);
  }
  state = advance(state, move("a", "left", 61));
  near(state.players.a!.x, 2.65 - 0.051);
  near(state.players.b!.x, 3.35);
});

test("exact edge contact permits parallel movement past a stationary player", () => {
  let state = createScenario({ a: { x: 2.5, y: 1.5 }, b: { x: 3.5, y: 2.2 } });
  for (let tick = 1; tick <= 30; tick++) state = advance(state, ...(tick === 1 ? [move("a", "right")] : []));
  near(state.players.a!.x, 4);
  near(state.players.b!.x, 3.5);
});

test("maximum upgraded speed preserves symmetric head-on contact across repeated fixed steps", () => {
  let state = createScenario({ a: { x: 2.5, y: 1.5 }, b: { x: 4.5, y: 1.5 } });
  for (const player of Object.values(state.players)) {
    player.speedLevel = SPEED_LEVEL_MAX;
    player.speedTilesPerSecond = speedFromLevel(SPEED_LEVEL_MAX);
  }
  state = advance(state, move("a", "right"), move("b", "left"));
  near(state.players.a!.x, 2.5 + 0.017 * speedFromLevel(SPEED_LEVEL_MAX));
  for (let tick = 2; tick <= 60; tick++) {
    state = advance(state, ...(tick % 6 === 1 ? [move("a", "right", tick), move("b", "left", tick)] : []));
    if (tick >= 10) {
      near(state.players.a!.x, 3.15);
      near(state.players.b!.x, 3.85);
    }
  }
});

test("a single swept step cannot swap players even with enough travel to cross both starts", () => {
  const initial = createScenario({ a: { x: 2.5, y: 1.5 }, b: { x: 4.5, y: 1.5 } });
  initial.players.a!.speedTilesPerSecond = 180;
  initial.players.b!.speedTilesPerSecond = 180;
  const state = advance(initial, move("a", "right"), move("b", "left"));
  near(state.players.a!.x, 3.15);
  near(state.players.b!.x, 3.85);
});

test("players can follow at contact in the same direction within their own budgets", () => {
  let state = createScenario({ a: { x: 2.5, y: 1.5 }, b: { x: 3.2, y: 1.5 } });
  for (let tick = 1; tick <= 30; tick++) {
    state = advance(state, ...(tick === 1 ? [move("a", "right"), move("b", "right")] : []));
    near(state.players.b!.x - state.players.a!.x, PLAYER_SIZE);
  }
  near(state.players.a!.x, 4);
  near(state.players.b!.x, 4.7);
});

test("perpendicular movers trying to share a destination stop and can depart after changing direction", () => {
  let state = createScenario({ a: { x: 2.4, y: 3.5 }, b: { x: 3.5, y: 2.4 } });
  for (let tick = 1; tick <= 20; tick++) state = advance(state, ...(tick === 1 ? [move("a", "right"), move("b", "down")] : []));
  near(state.players.a!.x, 2.8);
  near(state.players.b!.y, 2.8);
  state = advance(state, move("a", "left", 2), move("b", "up", 2));
  assert.ok(state.players.a!.x < 2.8);
  assert.ok(state.players.b!.y < 2.8);
});

test("three players contesting a corridor stay in order and cannot move the stationary middle player", () => {
  let state = createScenario({ a: { x: 1.8, y: 1.5 }, b: { x: 3.2, y: 1.5 }, c: { x: 4.6, y: 1.5 } });
  for (let tick = 1; tick <= 25; tick++) state = advance(state, ...(tick === 1 ? [move("a", "right"), move("c", "left")] : []));
  near(state.players.a!.x, 2.5);
  near(state.players.b!.x, 3.2);
  near(state.players.c!.x, 3.9);
});

test("four converging players resolve identically across repeats and reversed insertion and input order", () => {
  const positions = { a: { x: 2.4, y: 3.5 }, b: { x: 3.5, y: 2.4 }, c: { x: 4.6, y: 3.5 }, d: { x: 3.5, y: 4.6 } };
  function run(reverse: boolean) {
    let state = createScenario(positions, reverse);
    const snapshots: MatchState[] = [];
    for (let tick = 1; tick <= 35; tick++) {
      const inputs = tick % 6 === 1 ? [move("a", "right", tick), move("b", "down", tick),
        move("c", "left", tick), move("d", "up", tick)] : [];
      state = advance(state, ...(reverse ? inputs.reverse() : inputs));
      snapshots.push(state);
    }
    near(state.players.a!.x, 2.8);
    near(state.players.b!.y, 2.8);
    near(state.players.c!.x, 4.2);
    near(state.players.d!.y, 4.2);
    return snapshots;
  }
  const first = run(false);
  assert.deepEqual(run(false), first);
  assert.deepEqual(run(true), first);
});

test("a leading player blocked by the map wall or by a block cannot be pushed or crossed", () => {
  let wall = createScenario({ a: { x: 2.1, y: 1.5 }, b: { x: 1.35, y: 1.5 } });
  let block = createScenario({ a: { x: 2.4, y: 1.5 }, b: { x: 3.15, y: 1.5 } });
  block.blocks.block = { id: "block", x: 4, y: 1 };
  for (let tick = 1; tick <= 25; tick++) {
    wall = advance(wall, ...(tick === 1 ? [move("a", "left"), move("b", "left")] : []));
    block = advance(block, ...(tick === 1 ? [move("a", "right"), move("b", "right")] : []));
  }
  near(wall.players.b!.x, 1.35);
  near(wall.players.a!.x, 2.05);
  near(block.players.b!.x, 3.65);
  near(block.players.a!.x, 2.95);
});

test("players cannot push a lead player through a placed bomb", () => {
  let state = createScenario({ a: { x: 3.9, y: 1.5 }, b: { x: 4.65, y: 1.5 }, c: { x: 5.5, y: 1.5 } });
  state = advance(state, { kind: "bomb", playerId: "c", requestId: "place" });
  for (let tick = 2; tick <= 20; tick++) state = advance(state, ...(tick === 2 ? [move("a", "right"), move("b", "right")] : []));
  near(state.players.a!.x, 3.95);
  near(state.players.b!.x, 4.65);
  near(state.players.c!.x, 5.5);
  assert.equal(Object.keys(state.bombs).length, 1);
  assert.deepEqual(state.players.b!.bombExitAllowances, []);
});

test("player blocking preserves the bomb owner's exit allowance until the owner actually clears the cell", () => {
  let state = createScenario({ a: { x: 2.5, y: 1.5 }, b: { x: 3.85, y: 1.5 } });
  state = advance(state, { kind: "bomb", playerId: "a", requestId: "place" });
  for (let tick = 2; tick <= 20; tick++) state = advance(state, ...(tick === 2 ? [move("a", "right")] : []));
  near(state.players.a!.x, 3.15);
  assert.deepEqual(state.players.a!.bombExitAllowances, ["2,1"]);
  for (let tick = 21; tick <= 33; tick++) state = advance(state, ...(tick === 21 ? [move("a", "right", 2), move("b", "right")] : []));
  assert.ok(state.players.a!.x > 3.35);
  assert.deepEqual(state.players.a!.bombExitAllowances, []);
  for (let tick = 34; tick <= 56; tick++) state = advance(state, ...(tick === 34 ? [move("a", "left", 3)] : []));
  near(state.players.a!.x, 3.35);
});

test("corner assistance stops at a player before traversing the turn and resumes when clear", () => {
  let state = createScenario({ a: { x: 3.15, y: 1.65 }, b: { x: 3.88, y: 1.65 } });
  for (let tick = 1; tick <= 10; tick++) state = advance(state, ...(tick === 1 ? [move("a", "down")] : []));
  near(state.players.a!.x, 3.18);
  near(state.players.a!.y, 1.65);
  for (let tick = 11; tick <= 20; tick++) state = advance(state, ...(tick === 11 ? [move("b", "right")] : []));
  near(state.players.a!.x, 3.35);
  assert.ok(state.players.a!.y > 1.65);
});

test("an occupied soft-alignment path leaves clear movement in the requested direction available", () => {
  const initial = createScenario({ a: { x: 4.9, y: 3.64 }, b: { x: 5.31, y: 2.94 } });
  const state = advance(initial, move("a", "left"));
  near(state.players.a!.x, 4.849);
  near(state.players.a!.y, 3.64);
  near(state.players.b!.x, 5.31);
  near(state.players.b!.y, 2.94);
});

test("damage elimination and forfeiture remove collision on subsequent movement", () => {
  const positions = { a: { x: 2.8, y: 1.5 }, b: { x: 3.5, y: 1.5 }, c: { x: 5.5, y: 3.5 } };
  let damaged = createScenario(positions);
  damaged.players.b!.lives = 1;
  damaged.flames.fatal = { id: "fatal", cells: [{ x: 3, y: 1 }], startedAtMs: 0, endsAtMs: 18 };
  damaged.players.a!.protectedUntilMs = 100;
  damaged = advance(damaged, move("a", "right"));
  assert.equal(damaged.players.b!.eliminated, true);
  near(damaged.players.a!.x, 2.8);
  for (let tick = 2; tick <= 20; tick++) damaged = advance(damaged);
  assert.ok(damaged.players.a!.x > damaged.players.b!.x);

  let forfeited = createScenario(positions);
  forfeited = advance(forfeited, move("a", "right"), { kind: "departure", playerId: "b" });
  assert.equal(forfeited.players.b!.eliminated, true);
  near(forfeited.players.a!.x, 2.851);
});

test("an unexpected overlap does not deepen, teleport a player, or prevent a normal exit", () => {
  const initial = createScenario({ a: { x: 2.5, y: 1.5 }, b: { x: 3.5, y: 1.5 } });
  initial.players.a!.x = 3.1;
  let state = stepMatch(initial, { tick: 1, inputs: [move("a", "right")] }).state;
  near(state.players.a!.x, 3.1);
  near(state.players.b!.x, 3.5);
  state = stepMatch(state, { tick: 2, inputs: [move("a", "left", 2)] }).state;
  near(state.players.a!.x, 3.052);
  for (let tick = 3; tick <= 8; tick++) state = stepMatch(state, { tick, inputs: [] }).state;
  separated(state);
  near(state.players.b!.x, 3.5);
});

test("both destinations start with separated bodies on every supported map size", () => {
  for (const mapId of ["super_meth_lab", "desert_rv"]) {
    for (const mapSize of [11, 13, 15] as const) {
      for (const count of [2, 3, 4]) {
        separated(createMatch({ matchId: "spawn-check", mapId, mapSize,
          roster: Array.from({ length: count }, (_, index) => ({ id: `p${index}`, nickname: `Player${index}` })) }));
      }
    }
  }
});
