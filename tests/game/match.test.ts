import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createMatch,
  stepMatch,
  getMatchSnapshot,
  isWall,
  isReservedCornerCell,
  COLUMNS,
  ROWS,
  BOMB_FUSE_MS,
  PROTECTION_DURATION_MS,
} from "../../src/game/match.js";

test("createMatch initializes tick-0 map, opposite corner spawns for two players, and safe reserved lanes", () => {
  const match = createMatch({
    matchId: "match_11111111-1111-4111-8111-111111111111",
    roster: [
      { id: "p1", nickname: "Walter", characterId: "walter_white" },
      { id: "p2", nickname: "Jesse", characterId: "jesse_s1" },
    ],
    seeds: { map: 42, drops: 100 },
  });

  assert.equal(match.tick, 0);
  assert.equal(match.matchTimeMs, 0);
  assert.equal(match.outcome, null);
  assert.equal(match.map.columns, COLUMNS);
  assert.equal(match.map.rows, ROWS);

  // Player 1 at top-left (1.5, 1.5), Player 2 at bottom-right (11.5, 9.5)
  const p1 = match.players["p1"];
  const p2 = match.players["p2"];
  assert.ok(p1 && p2);
  assert.equal(p1.x, 1.5);
  assert.equal(p1.y, 1.5);
  assert.equal(p1.lives, 3);
  assert.equal(p1.bombCapacity, 1);
  assert.equal(p1.placedBombs, 0);
  assert.equal(p1.flameRange, 1);
  assert.equal(p1.speedTilesPerSecond, 3);
  assert.equal(p1.eliminated, false);

  assert.equal(p2.x, 11.5);
  assert.equal(p2.y, 9.5);
  assert.equal(p2.lives, 3);

  // Blocks must never spawn on walls or in reserved corner lanes
  for (const block of Object.values(match.blocks)) {
    assert.equal(isWall(block.x, block.y), false, `Block at wall ${block.x},${block.y}`);
    assert.equal(isReservedCornerCell(block.x, block.y, COLUMNS, ROWS), false, `Block in corner ${block.x},${block.y}`);
  }
});

test("selected lobby sizes initialize and step a complete authoritative combat map", () => {
  for (const mapSize of [15, 13, 11] as const) {
    const match = createMatch({
      matchId: `match_${mapSize}`,
      mapSize,
      roster: [{ id: "p1", nickname: "Walter" }, { id: "p2", nickname: "Jesse" }],
      seeds: { map: 42, drops: 100 },
    });
    assert.equal(match.map.columns, mapSize);
    assert.equal(match.map.rows, mapSize);
    assert.equal(match.map.walls.length, mapSize);
    assert.ok(match.map.walls.every(row => row.length === mapSize));
    assert.equal(match.players.p2?.x, mapSize - 1.5);
    assert.equal(match.players.p2?.y, mapSize - 1.5);
    for (const block of Object.values(match.blocks)) {
      assert.equal(isWall(block.x, block.y, mapSize, mapSize), false);
      assert.equal(isReservedCornerCell(block.x, block.y, mapSize, mapSize), false);
    }
    const stepped = stepMatch(match, { tick: 1, inputs: [{ kind: "bomb", playerId: "p2", requestId: `bomb_${mapSize}` }] });
    assert.equal(stepped.inputResults[0]?.status, "accepted");
    assert.ok(Object.values(stepped.state.bombs).some(bomb => bomb.x === mapSize - 2 && bomb.y === mapSize - 2));
  }
});

test("every size and seed gives a fair, repeatable map: fixed pillars, four corners and a way out of the first bomb", () => {
  const roster = ["a", "b", "c", "d"].map(id => ({ id, nickname: id }));
  for (const size of [15, 13, 11] as const) {
    const layouts = new Set<string>();
    for (let seed = 1; seed <= 60; seed++) {
      const create = () => createMatch({ matchId: "map", mapSize: size, roster, seeds: { map: seed, drops: 1 } });
      const { map, blocks, players } = create();
      assert.deepEqual(create().blocks, blocks, "the same seed gives the same map");
      map.walls.forEach((row, y) => [...row].forEach((tile, x) => assert.equal(tile === "#",
        x === 0 || y === 0 || x === size - 1 || y === size - 1 || (x % 2 === 0 && y % 2 === 0), `${size}: ${x},${y}`)));
      const blocked = new Set(Object.values(blocks).map(({ x, y }) => `${x},${y}`));
      layouts.add([...blocked].join(" "));
      const free = (x: number, y: number) => map.walls[y]![x] === "." && !blocked.has(`${x},${y}`);
      const starts = Object.values(players).map(({ x, y }) => ({ x: x - 0.5, y: y - 0.5 }));
      assert.deepEqual(starts, [{ x: 1, y: 1 }, { x: size - 2, y: size - 2 }, { x: size - 2, y: 1 }, { x: 1, y: size - 2 }]);
      for (const start of starts) {
        // Around one corner: out of the bomb's row and column, or two cells along either lane.
        const inward = (value: number) => (value === 1 ? 1 : -1);
        const [dx, dy] = [inward(start.x), inward(start.y)];
        assert.ok(free(start.x, start.y) && free(start.x + dx, start.y) && free(start.x + 2 * dx, start.y)
          && free(start.x, start.y + dy) && free(start.x, start.y + 2 * dy), `size ${size} seed ${seed}`);
      }
    }
    assert.ok(layouts.size > 50, "different seeds give different maps");
  }
});

test("stepMatch advances player movement and confirms inputSeq", () => {
  const match = createMatch({
    matchId: "match_test",
    roster: [{ id: "p1", nickname: "Walter" }],
    seeds: { map: 123 },
  });

  // Step 1: move right
  const result = stepMatch(match, {
    tick: 1,
    inputs: [{ kind: "move", playerId: "p1", direction: "right", inputSeq: 101 }],
  });

  const p1 = result.state.players["p1"]!;
  assert.ok(p1.x > 1.5, "Player should have moved right");
  assert.equal(p1.ackSeq, 101);
  assert.equal(result.inputResults.length, 1);
  assert.equal(result.inputResults[0]!.kind, "move");
  assert.equal(result.inputResults[0]!.status, "accepted");
});

test("combat steps retain an early turn until the open passage is reached", () => {
  let state = createMatch({ matchId: "match_turn", roster: [{ id: "p1", nickname: "Walter" }],
    seeds: { map: 7 } });
  state.map.walls = ["#######", "#.....#", "###.###", "#.....#", "#######"];
  state.map.columns = 7;
  state.map.rows = 5;
  state.blocks = {};
  const player = state.players.p1!;
  player.x = 2.95;
  player.y = 1.5;
  player.heldDirection = "right";
  player.lastTravelDirection = "right";
  player.lastRequestedDirection = "right";
  for (let tick = 1; tick <= 9; tick++) state = stepMatch(state, { tick,
    inputs: tick === 1 ? [{ kind: "move", playerId: "p1", direction: "down", inputSeq: 1 }] : [] }).state;
  assert.ok(state.players.p1!.x >= 3.25);
  assert.ok(state.players.p1!.y > 1.5);
  const snapshot = getMatchSnapshot(state).players.p1!;
  assert.equal(snapshot.lastRequestedDirection, "down");
  assert.equal(snapshot.turnBufferMs, 0);
});

test("stepMatch places bombs, enforces capacity, detonates at fuse expiry, and clears blocks", () => {
  let state = createMatch({
    matchId: "match_test",
    roster: [{ id: "p1", nickname: "Walter" }],
    seeds: { map: 999 },
  });

  // Place bomb at tick 1
  let step = stepMatch(state, {
    tick: 1,
    inputs: [{ kind: "bomb", playerId: "p1", requestId: "req_bomb_1" }],
  });
  state = step.state;

  assert.equal(step.inputResults.length, 1);
  assert.equal(step.inputResults[0]!.kind, "bomb");
  assert.equal(step.inputResults[0]!.status, "accepted");
  assert.equal(state.players["p1"]!.placedBombs, 1);
  assert.equal(Object.keys(state.bombs).length, 1);

  // Attempting second bomb must be rejected for capacity
  step = stepMatch(state, {
    tick: 2,
    inputs: [{ kind: "bomb", playerId: "p1", requestId: "req_bomb_2" }],
  });
  state = step.state;
  assert.equal(step.inputResults[0]!.status, "rejected");
  if (step.inputResults[0]!.status === "rejected") {
    assert.equal(step.inputResults[0]!.code, "BOMB_CAPACITY_REACHED");
  }

  // Fast forward until fuse expiry (BOMB_FUSE_MS = 3,000ms => tick 180)
  const fuseTick = Math.ceil(BOMB_FUSE_MS / (1000 / 60)) + 2;
  step = stepMatch(state, { tick: fuseTick, inputs: [] });
  state = step.state;

  // Bomb should have detonated
  assert.equal(Object.keys(state.bombs).length, 0);
  assert.equal(state.players["p1"]!.placedBombs, 0, "Capacity should be freed");
  assert.ok(Object.keys(state.flames).length > 0, "Flames should be spawned");

  // Detonation transition was emitted
  const detTransition = step.transitions.find((t) => t.kind === "detonation");
  assert.ok(detTransition);
});

for (const startingLives of [3, 1]) {
  test(`a bomb damages all four exposed players including its dropper (${startingLives} starting lives)`, () => {
    let state = createMatch({
      matchId: "match_self_damage",
      roster: [
        { id: "p1", nickname: "Walter" },
        { id: "p2", nickname: "Jesse" },
        { id: "p3", nickname: "Hank" },
        { id: "p4", nickname: "Gus" },
      ],
      seeds: { map: 42 },
    });
    // The dropper and one overlapping player occupy the bomb cell;
    // the other two stand in its unobstructed cardinal blast cells.
    const positions = [[1.5, 1.5], [2.5, 1.5], [1.5, 2.5], [1.5, 1.5]] as const;
    Object.values(state.players).forEach((player, index) => {
      [player.x, player.y] = positions[index]!;
      player.lives = startingLives;
    });

    const placement = stepMatch(state, {
      tick: 1,
      inputs: [{ kind: "bomb", playerId: "p1", requestId: "req_self_damage" }],
    });
    state = placement.state;
    assert.equal(placement.inputResults[0]?.status, "accepted");
    const bomb = Object.values(state.bombs)[0]!;
    assert.equal(bomb.ownerPlayerId, "p1");
    assert.ok(state.players["p1"]!.bombExitAllowances?.includes(`${bomb.x},${bomb.y}`));

    // Advance every simulation interval through the real fuse deadline.
    while (state.matchTimeMs < bomb.explodeAtMs) {
      for (const player of Object.values(state.players)) {
        assert.equal(player.lives, startingLives, "No damage before detonation");
      }
      state = stepMatch(state, { tick: state.tick + 1, inputs: [] }).state;
    }

    assert.equal(Object.keys(state.bombs).length, 0);
    const snapshot = getMatchSnapshot(state);
    for (const player of Object.values(snapshot.players)) {
      assert.equal(player.lives, startingLives - 1, `${player.id} takes one hit`);
      assert.equal(player.eliminated, startingLives === 1);
      assert.equal(player.protectedUntilMs, state.matchTimeMs + PROTECTION_DURATION_MS);
    }

    if (startingLives === 1) {
      assert.equal(snapshot.outcome?.kind, "winner");
      assert.equal(snapshot.outcome?.reason, "no_survivors");
      assert.equal(snapshot.outcome?.winnerPlayerId, "p1", "the bomb's owner is credited with the others");
    } else {
      assert.equal(snapshot.outcome, null);
      state = stepMatch(state, { tick: state.tick + 1, inputs: [] }).state;
      assert.ok(Object.keys(state.flames).length > 0);
      for (const player of Object.values(state.players)) {
        assert.equal(player.lives, 2, "Protection prevents repeated flame damage");
      }
    }
  });
}

test("chain reactions trigger adjacent bombs immediately in the same step", () => {
  let state = createMatch({
    matchId: "match_chain",
    roster: [
      { id: "p1", nickname: "Walter" },
      { id: "p2", nickname: "Jesse" },
    ],
    seeds: { map: 55 },
  });

  // Give players 2 capacity and place two adjacent bombs at (1, 1) and (2, 1)
  state.players["p1"]!.bombCapacity = 2;
  state.players["p2"]!.bombCapacity = 2;

  // Step 1: place bomb 1 at (1, 1)
  let step = stepMatch(state, {
    tick: 1,
    inputs: [{ kind: "bomb", playerId: "p1", requestId: "req_1" }],
  });
  state = step.state;

  // Move p2 to (2, 1) and place bomb 2
  state.players["p2"]!.x = 2.5;
  state.players["p2"]!.y = 1.5;
  step = stepMatch(state, {
    tick: 2,
    inputs: [{ kind: "bomb", playerId: "p2", requestId: "req_2" }],
  });
  state = step.state;

  assert.equal(Object.keys(state.bombs).length, 2);

  // Set bomb 1 to explode now
  const b1 = Object.values(state.bombs).find((b) => b.x === 1 && b.y === 1)!;
  b1.explodeAtMs = 100;

  step = stepMatch(state, { tick: 6, inputs: [] });
  state = step.state;

  // Both bombs must have detonated via chain reaction
  assert.equal(Object.keys(state.bombs).length, 0);
  assert.equal(step.transitions.filter((t) => t.kind === "detonation").length, 2);
});

test("damage reduces lives by 1, grants 1500ms protection, and 3rd hit eliminates", () => {
  let state = createMatch({
    matchId: "match_damage",
    roster: [
      { id: "p1", nickname: "Walter" },
      { id: "p2", nickname: "Jesse" },
    ],
    seeds: { map: 10 },
  });

  // Spawn active flame at (1, 1) where p1 is located
  state.flames["flame_test"] = {
    id: "flame_test",
    cells: [{ x: 1, y: 1 }],
    startedAtMs: 100,
    endsAtMs: 600,
  };

  // Step 1: p1 takes hit 1
  let step = stepMatch(state, { tick: 10, inputs: [] });
  state = step.state;

  const p1 = state.players["p1"]!;
  assert.equal(p1.lives, 2, "First hit loses 1 life");
  assert.ok(p1.protectedUntilMs > state.matchTimeMs, "Should have protection");

  // Step 2: during protection, p1 in flame takes no additional damage
  step = stepMatch(state, { tick: 15, inputs: [] });
  state = step.state;
  assert.equal(state.players["p1"]!.lives, 2, "Protected player takes no damage");

  // Hit 2 after protection expires
  state.players["p1"]!.protectedUntilMs = 0;
  state.flames["flame_2"] = {
    id: "flame_2",
    cells: [{ x: 1, y: 1 }],
    startedAtMs: 1000,
    endsAtMs: 1500,
  };
  step = stepMatch(state, { tick: 70, inputs: [] });
  state = step.state;
  assert.equal(state.players["p1"]!.lives, 1, "Second hit loses 1 life");

  // Hit 3 eliminates p1
  state.players["p1"]!.protectedUntilMs = 0;
  state.flames["flame_3"] = {
    id: "flame_3",
    cells: [{ x: 1, y: 1 }],
    startedAtMs: 2000,
    endsAtMs: 2500,
  };
  step = stepMatch(state, { tick: 130, inputs: [] });
  state = step.state;

  assert.equal(state.players["p1"]!.lives, 0);
  assert.equal(state.players["p1"]!.eliminated, true);

  // Jesse is the last player standing, so Jesse wins!
  assert.ok(state.outcome);
  assert.equal(state.outcome?.kind, "winner");
  assert.equal(state.outcome?.winnerPlayerId, "p2");
  assert.equal(state.outcome?.reason, "last_player_standing");
});

test("pickup collection applies bomb capacity, flame range, and speed upgrades with caps", () => {
  let state = createMatch({
    matchId: "match_pickups",
    roster: [{ id: "p1", nickname: "Walter" }],
    seeds: { map: 1 },
  });

  // Spawn a bomb capacity pickup at (2, 1) and move player onto it
  state.pickups["pick_1"] = {
    id: "pick_1",
    x: 2,
    y: 1,
    kind: "bomb_capacity",
  };

  state.players["p1"]!.x = 2.5;
  state.players["p1"]!.y = 1.5;

  let step = stepMatch(state, { tick: 1, inputs: [] });
  state = step.state;

  assert.equal(state.players["p1"]!.bombCapacity, 2);
  assert.equal(Object.keys(state.pickups).length, 0);
  assert.ok(step.transitions.some((t) => t.kind === "pickup_collected"));

  // Speed pickup upgrades speedLevel and speedTilesPerSecond (+15%)
  state.pickups["pick_speed"] = {
    id: "pick_speed",
    x: 2,
    y: 1,
    kind: "speed",
  };

  step = stepMatch(state, { tick: 2, inputs: [] });
  state = step.state;

  assert.equal(state.players["p1"]!.speedLevel, 1);
  assert.equal(state.players["p1"]!.speedTilesPerSecond, 3.45);

  state.pickups["pick_range"] = { id: "pick_range", x: 2, y: 1, kind: "flame_range" };
  step = stepMatch(state, { tick: 3, inputs: [] });
  state = step.state;
  assert.equal(state.players["p1"]!.flameRange, 2);

  state.players["p1"]!.bombCapacity = 4;
  state.players["p1"]!.flameRange = 5;
  state.players["p1"]!.speedLevel = 2;
  state.pickups["pick_cap"] = { id: "pick_cap", x: 2, y: 1, kind: "bomb_capacity", skin: "fulminated_mercury" };
  step = stepMatch(state, { tick: 4, inputs: [] });
  state = step.state;
  assert.equal(state.players["p1"]!.bombCapacity, 4, "Capacity cap consumes the pickup without an extra bomb");
  assert.equal(state.players["p1"]!.collectedUpgrades?.includes("bomb_capacity"), true);
});

test("poison slows movement and shortens the next bomb without removing the upgrade", () => {
  let state = createMatch({
    matchId: "match_poison",
    roster: [{ id: "p1", nickname: "Walter" }],
    seeds: { map: 1, drops: 1 },
  });
  state.players["p1"]!.x = 2.5;
  state.players["p1"]!.y = 1.5;
  state.players["p1"]!.flameRange = 3;
  state.pickups["pick_poison"] = { id: "pick_poison", x: 2, y: 1, kind: "poison" };

  let step = stepMatch(state, { tick: 1, inputs: [] });
  state = step.state;
  assert.equal(state.players["p1"]!.flameRange, 3);
  assert.equal(state.players["p1"]!.speedTilesPerSecond, 2.4);
  assert.ok((state.players["p1"]!.poisonUntilMs ?? 0) > state.matchTimeMs);

  step = stepMatch(state, {
    tick: 2,
    inputs: [{ kind: "bomb", playerId: "p1", requestId: "req_poison_bomb" }],
  });
  state = step.state;
  const bomb = Object.values(state.bombs)[0]!;
  assert.equal(bomb.range, 2, "Poison lowers placed range by 1 and never below 1");
  assert.equal(bomb.stationary, true);
  assert.equal(bomb.x, 2);
  assert.equal(bomb.y, 1);

  step = stepMatch(state, {
    tick: 3,
    inputs: [{ kind: "move", playerId: "p1", direction: "right", inputSeq: 1 }],
  });
  state = step.state;
  const moved = state.players["p1"]!.x;
  assert.equal(Object.values(state.bombs)[0]!.x, 2, "A placed bomb stays on its cell");
  assert.ok(moved > 2.5);

  state.players["p1"]!.poisonUntilMs = state.matchTimeMs;
  step = stepMatch(state, { tick: 4, inputs: [] });
  assert.equal(step.state.players["p1"]!.speedTilesPerSecond, 3);
  assert.equal(step.state.players["p1"]!.flameRange, 3);
});

test("a fatal hit retains final stats without a death drop and overlapping flames still deal one hit", () => {
  let state = createMatch({
    matchId: "match_death_drop",
    roster: [
      { id: "p1", nickname: "Walter" },
      { id: "p2", nickname: "Jesse" },
    ],
    seeds: { map: 3, drops: 3 },
  });
  const p1 = state.players["p1"]!;
  p1.lives = 1;
  p1.bombCapacity = 2;
  p1.collectedUpgrades = ["bomb_capacity"];
  state.flames["flame_a"] = { id: "flame_a", cells: [{ x: 1, y: 1 }], startedAtMs: 0, endsAtMs: 5000 };
  state.flames["flame_b"] = { id: "flame_b", cells: [{ x: 1, y: 1 }], startedAtMs: 0, endsAtMs: 5000 };

  const step = stepMatch(state, { tick: 1, inputs: [] });
  state = step.state;
  assert.equal(state.players["p1"]!.lives, 0);
  assert.equal(state.players["p1"]!.eliminated, true);
  assert.equal(state.players["p1"]!.bombCapacity, 2);
  assert.equal(Object.keys(state.pendingDrops).length, 0);
  assert.equal(state.players["p2"]!.lives, 3);
});

test("bomb rain warns on open cells, then detonates those stationary bombs", () => {
  let state = createMatch({
    matchId: "match_rain",
    roster: [
      { id: "p1", nickname: "Walter" },
      { id: "p2", nickname: "Jesse" },
    ],
    seeds: { map: 8, drops: 8 },
  });

  for (let tick = 1; tick <= 1200; tick++) {
    state = stepMatch(state, { tick, inputs: [] }).state;
  }
  const warnings = Object.values(state.warnings);
  assert.equal(warnings.length, 3);
  for (const warning of warnings) {
    assert.equal(isWall(warning.x, warning.y), false);
    assert.equal(isReservedCornerCell(warning.x, warning.y, COLUMNS, ROWS), false);
    assert.ok(warning.detonateAtMs > state.matchTimeMs);
  }
  assert.equal(state.players["p1"]!.lives, 3);

  while (state.matchTimeMs < warnings[0]!.detonateAtMs) {
    state = stepMatch(state, { tick: state.tick + 1, inputs: [] }).state;
  }
  assert.equal(Object.keys(state.warnings).length, 0);
  assert.ok(Object.keys(state.flames).length > 0);
  assert.equal(state.players["p1"]!.lives, 3);
  assert.equal(state.players["p2"]!.lives, 3);
});

test("the 5-minute limit still names one winner", () => {
  let state = createMatch({
    matchId: "match_timeout",
    roster: [
      { id: "p1", nickname: "Walter" },
      { id: "p2", nickname: "Jesse" },
    ],
    seeds: { map: 1 },
  });

  // 300,000ms = step 18,000
  const step = stepMatch(state, { tick: 18000, inputs: [] });
  state = step.state;

  assert.ok(state.outcome);
  assert.equal(state.outcome?.kind, "winner");
  assert.equal(state.outcome?.winnerPlayerId, state.outcome?.standings?.[0]?.playerId);
  assert.deepEqual(state.outcome?.standings?.map(row => row.placement), [1, 2]);
  assert.equal(state.outcome?.reason, "time_limit");
  assert.equal(state.players["p1"]!.lives, 3);
  assert.equal(state.players["p2"]!.lives, 3);
  assert.equal(Object.keys(state.warnings).length, 0, "A jumped deadline does not retroactively drop bomb rain");
});

test("getMatchSnapshot formats complete serializable state for consumer", () => {
  const match = createMatch({
    matchId: "match_snap",
    roster: [{ id: "p1", nickname: "Walter" }],
    seeds: { map: 1 },
  });

  const snapshot = getMatchSnapshot(match);
  assert.ok(snapshot.players["p1"]);
  assert.ok(typeof snapshot.blocks === "object");
  assert.ok(typeof snapshot.bombs === "object");
  assert.ok(typeof snapshot.flames === "object");
  assert.ok(typeof snapshot.powerups === "object");
  assert.equal(snapshot.outcome, null);
});


function movementMatch() {
  return createMatch({ matchId: "held-movement", blockDensity: 0,
    roster: [{ id: "p1", nickname: "One" }, { id: "p2", nickname: "Two" }] });
}

test("combat holds movement between 100 ms refreshes at three tiles per second", () => {
  let state = movementMatch();
  for (let tick = 1; tick <= 60; tick++) {
    const before = state.players.p1!.x;
    state = stepMatch(state, { tick, inputs: tick % 6 === 1
      ? [{ kind: "move", playerId: "p1", direction: "right", inputSeq: tick }] : [] }).state;
    assert.ok(state.players.p1!.x > before, `continuous progress on step ${tick}`);
  }
  assert.ok(Math.abs(state.players.p1!.x - 4.5) < 1e-9);
});

test("movement stops immediately, turns on new input and expires without refresh", () => {
  let state = movementMatch();
  state = stepMatch(state, { tick: 1, inputs: [{ kind: "move", playerId: "p1", direction: "right", inputSeq: 1 }] }).state;
  state = stepMatch(state, { tick: 2, inputs: [{ kind: "move", playerId: "p1", direction: "down", inputSeq: 2 }] }).state;
  assert.equal(state.players.p1!.x, 1.551);
  assert.ok(state.players.p1!.y > 1.5);
  const stopped = { x: state.players.p1!.x, y: state.players.p1!.y };
  state = stepMatch(state, { tick: 3, inputs: [{ kind: "move", playerId: "p1", direction: "none", inputSeq: 3 }] }).state;
  state = stepMatch(state, { tick: 4, inputs: [] }).state;
  assert.deepEqual({ x: state.players.p1!.x, y: state.players.p1!.y }, stopped);

  state = movementMatch();
  for (let tick = 1; tick <= 60; tick++) {
    state = stepMatch(state, { tick, inputs: tick === 1
      ? [{ kind: "move", playerId: "p1", direction: "right", inputSeq: 1 }] : [] }).state;
    if (tick === 30) assert.equal(state.players.p1!.heldDirection, "none");
  }
  assert.ok(Math.abs(state.players.p1!.x - 3) < 1e-9, "only 500 ms of travel allowed");
});

test("multiple intentions cannot multiply travel and stale counters cannot restart it", () => {
  let state = movementMatch();
  state = stepMatch(state, { tick: 1, inputs: Array.from({ length: 20 }, (_, index) => ({
    kind: "move" as const, playerId: "p1", direction: "right" as const, inputSeq: index + 1,
  })) }).state;
  assert.ok(Math.abs(state.players.p1!.x - 1.551) < 1e-9);
  state = stepMatch(state, { tick: 2, inputs: [{ kind: "move", playerId: "p1", direction: "none", inputSeq: 21 }] }).state;
  state = stepMatch(state, { tick: 3, inputs: [{ kind: "move", playerId: "p1", direction: "right", inputSeq: 20 }] }).state;
  assert.ok(Math.abs(state.players.p1!.x - 1.551) < 1e-9);
});

test("bomb placer can leave its cell continuously but cannot re-enter the bomb", () => {
  let state = movementMatch();
  state = stepMatch(state, { tick: 1, inputs: [{ kind: "bomb", playerId: "p1", requestId: "bomb_1" }] }).state;
  assert.deepEqual(state.players.p1!.bombExitAllowances, ["1,1"]);
  for (let tick = 2; tick <= 21; tick++) {
    state = stepMatch(state, { tick, inputs: tick === 2
      ? [{ kind: "move", playerId: "p1", direction: "right", inputSeq: 1 }] : [] }).state;
  }
  assert.ok(state.players.p1!.x >= 2.49);
  assert.deepEqual(state.players.p1!.bombExitAllowances, []);
  for (let tick = 22; tick <= 30; tick++) {
    state = stepMatch(state, { tick, inputs: tick === 22
      ? [{ kind: "move", playerId: "p1", direction: "left", inputSeq: 2 }] : [] }).state;
  }
  assert.ok(state.players.p1!.x >= 2.35 - 1e-9);
});

test("a flame hurts only the player whose own cell it is in", () => {
  const livesAt = (x: number, y: number) => {
    const state = movementMatch();
    Object.assign(state.players.p1!, { x, y });
    state.flames.edge = { id: "edge", cells: [{ x: 2, y: 1 }], startedAtMs: 0, endsAtMs: 500 };
    return stepMatch(state, { tick: 1, inputs: [] }).state.players.p1!.lives;
  };
  assert.equal(livesAt(2.99, 1.5), 2, "still inside the burning cell");
  assert.equal(livesAt(3.01, 1.5), 3, "one step out is safe, even with the body over the edge");
  assert.equal(livesAt(1.99, 1.5), 3);
  assert.equal(livesAt(2.5, 2.01), 3);
});

test("a pickup belongs to the player whose cell it is in", () => {
  const collected = (x: number) => {
    const state = movementMatch();
    Object.assign(state.players.p1!, { x, y: 1.5 });
    state.pickups.near = { id: "near", x: 2, y: 1, kind: "speed" };
    return Object.keys(stepMatch(state, { tick: 1, inputs: [] }).state.pickups).length === 0;
  };
  assert.equal(collected(1.95), false);
  assert.equal(collected(2.05), true);
});
