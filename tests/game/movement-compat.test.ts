import assert from "node:assert/strict";
import test from "node:test";
import {
  movePlayer,
  checkCollision,
  overlapsCell,
  BASE_SPEED_TILES_PER_SEC,
  BODY_SIZE,
  HALF_BODY,
  CORNER_ASSIST_THRESHOLD,
  type MovementCollision,
} from "../../src/game/movement-compat.js";

// Helper for empty corridor map: outer border walls, interior empty.
function createEmptyMap(): MovementCollision {
  return {
    mapWidth: 13,
    mapHeight: 11,
    isBlocked(col: number, row: number) {
      return col === 0 || col === 12 || row === 0 || row === 10;
    },
  };
}

// Helper with specific blocked cells
function createCustomMap(blocked: Set<string>, bombs?: Set<string>): MovementCollision {
  return {
    mapWidth: 13,
    mapHeight: 11,
    isBlocked(col: number, row: number) {
      if (col === 0 || col === 12 || row === 0 || row === 10) return true;
      return blocked.has(`${col},${row}`);
    },
    hasBomb(col: number, row: number) {
      return bombs ? bombs.has(`${col},${row}`) : false;
    },
  };
}

test("unobstructed cardinal movement covers 3 tiles in 1000ms at base speed", () => {
  const collision = createEmptyMap();
  const start = { x: 1.5, y: 1.5 };

  // Moving right for 1000ms
  const rightResult = movePlayer({
    movement: start,
    direction: "right",
    speed: BASE_SPEED_TILES_PER_SEC,
    elapsedMs: 1000,
    collision,
  });

  assert.equal(rightResult.movement.x, 4.5);
  assert.equal(rightResult.movement.y, 1.5);
  assert.equal(rightResult.path.length, 2);
  assert.deepEqual(rightResult.path[0], { x: 1.5, y: 1.5 });
  assert.deepEqual(rightResult.path[1], { x: 4.5, y: 1.5 });

  // Moving down for 1000ms
  const downResult = movePlayer({
    movement: rightResult.movement,
    direction: "down",
    speed: BASE_SPEED_TILES_PER_SEC,
    elapsedMs: 1000,
    collision,
  });

  assert.equal(downResult.movement.x, 4.5);
  assert.equal(downResult.movement.y, 4.5);

  // Moving left for 1000ms
  const leftResult = movePlayer({
    movement: downResult.movement,
    direction: "left",
    speed: BASE_SPEED_TILES_PER_SEC,
    elapsedMs: 1000,
    collision,
  });

  assert.equal(leftResult.movement.x, 1.5);
  assert.equal(leftResult.movement.y, 4.5);

  // Moving up for 1000ms
  const upResult = movePlayer({
    movement: leftResult.movement,
    direction: "up",
    speed: BASE_SPEED_TILES_PER_SEC,
    elapsedMs: 1000,
    collision,
  });

  assert.equal(upResult.movement.x, 1.5);
  assert.equal(upResult.movement.y, 1.5);
});

test("movement with direction 'none' or zero elapsedMs does not advance", () => {
  const collision = createEmptyMap();
  const start = { x: 1.5, y: 1.5 };

  const noneResult = movePlayer({
    movement: start,
    direction: "none",
    speed: 3.0,
    elapsedMs: 500,
    collision,
  });

  assert.equal(noneResult.movement.x, 1.5);
  assert.equal(noneResult.movement.y, 1.5);
  assert.deepEqual(noneResult.path, [{ x: 1.5, y: 1.5 }]);

  const zeroResult = movePlayer({
    movement: start,
    direction: "right",
    speed: 3.0,
    elapsedMs: 0,
    collision,
  });

  assert.equal(zeroResult.movement.x, 1.5);
  assert.equal(zeroResult.movement.y, 1.5);
});

test("movement stops at border walls and obstacles without penetrating", () => {
  // Border wall at col 0 (x spans [0, 1)).
  // Movement body is 0.7 wide; minimum x is 1 + 0.35 = 1.35.
  const collision = createEmptyMap();
  const start = { x: 1.5, y: 1.5 };

  // Try to move left by 2 tiles (towards border wall at col 0)
  const leftResult = movePlayer({
    movement: start,
    direction: "left",
    speed: 3.0,
    elapsedMs: 1000, // Budget 3.0 tiles
    collision,
  });

  assert.ok(Math.abs(leftResult.movement.x - 1.35) < 1e-6);
  assert.equal(leftResult.movement.y, 1.5);

  // Moving further left stays against the wall.
  const furtherLeft = movePlayer({
    movement: leftResult.movement,
    direction: "left",
    speed: 3.0,
    elapsedMs: 100,
    collision,
  });
  assert.ok(Math.abs(furtherLeft.movement.x - 1.35) < 1e-6);

  // Interior block at (3, 1): x spans [3, 4).
  const blocked = new Set<string>(["3,1"]);
  const mapWithBlock = createCustomMap(blocked);

  const blockResult = movePlayer({
    movement: { x: 1.5, y: 1.5 },
    direction: "right",
    speed: 3.0,
    elapsedMs: 1000, // Budget 3.0 tiles would reach 4.5
    collision: mapWithBlock,
  });

  assert.ok(Math.abs(blockResult.movement.x - 2.65) < 1e-6);
});

test("upgraded speed scales travel distance and respects collision", () => {
  const blocked = new Set<string>(["5,1"]);
  const collision = createCustomMap(blocked);

  // 4 upgrades (+60% = 4.8 tiles/s). 100ms budget = 0.48 tiles.
  const result = movePlayer({
    movement: { x: 1.5, y: 1.5 },
    direction: "right",
    speed: 4.8,
    elapsedMs: 100,
    collision,
  });

  assert.ok(Math.abs(result.movement.x - 1.98) < 1e-6);

  // Large step hits the block at (5, 1) and stops at 4.65.
  const bigStep = movePlayer({
    movement: { x: 1.5, y: 1.5 },
    direction: "right",
    speed: 4.8,
    elapsedMs: 1000,
    collision,
  });

  assert.ok(Math.abs(bigStep.movement.x - 4.65) < 1e-6);
});

test("corner assistance nudges only far enough to clear a blocked neighbour", () => {
  const blocked = new Set<string>(["1,2", "3,2"]);
  const collision = createCustomMap(blocked);

  const result = movePlayer({
    movement: { x: 2.9, y: 1.65 },
    direction: "down",
    speed: 3.0,
    elapsedMs: 100,
    collision,
  });

  assert.ok(Math.abs(result.movement.x - 2.65) < 1e-6);
  assert.ok(Math.abs(result.movement.y - 1.7) < 1e-6);
  assert.equal(result.path.length, 3);
  assert.deepEqual(result.path[0], { x: 2.9, y: 1.65 });
  assert.deepEqual(result.path[1], { x: 2.65, y: 1.65 });
});

test("corner assistance refuses a nudge from outside the opening's own cell", () => {
  const blocked = new Set<string>(["1,2", "3,2"]);
  const collision = createCustomMap(blocked);

  const result = movePlayer({
    movement: { x: 3.02, y: 1.65 },
    direction: "down",
    speed: 3.0,
    elapsedMs: 100,
    collision,
  });

  assert.equal(result.movement.x, 3.02);
  assert.equal(result.movement.y, 1.65);
});

test("corner assistance is rejected when destination corridor is also blocked", () => {
  // Destination corridor at col 2 is blocked by a block at (2, 2)
  const blocked = new Set<string>(["1,2", "2,2", "3,2"]);
  const collision = createCustomMap(blocked);

  const result = movePlayer({
    movement: { x: 2.9, y: 1.65 },
    direction: "down",
    speed: 3.0,
    elapsedMs: 100,
    collision,
  });

  // Cannot align because destination corridor (2, 2) is blocked
  assert.equal(result.movement.x, 2.9);
  assert.equal(result.movement.y, 1.65);
});

test("bomb-exit allowance allows player to walk off placed bomb and clears once exited", () => {
  const bombs = new Set<string>(["1,1"]);
  const collision = createCustomMap(new Set(), bombs);

  // Player placed a bomb at (1, 1). Player starts at center (1.5, 1.5).
  // Player has exit allowance for "1,1".
  const initialMovement = {
    x: 1.5,
    y: 1.5,
    bombExitAllowances: ["1,1"],
  };

  // Step 1: Move right towards cell (2, 1).
  // Player moves to x = 2.0. Left edge is 2.0 - 0.35 = 1.65 < 2.0 (still overlaps cell (1, 1)).
  const step1 = movePlayer({
    movement: initialMovement,
    direction: "right",
    speed: 3.0,
    elapsedMs: 166.666, // Budget 0.5 tiles -> reaches 2.0
    collision,
  });

  assert.ok(Math.abs(step1.movement.x - 2.0) < 1e-4);
  // Allowance should still be present because player overlaps cell (1, 1)
  assert.deepEqual(step1.movement.bombExitAllowances, ["1,1"]);

  // Step 2: Continue moving right to x = 2.5.
  // Left edge is 2.5 - 0.35 = 2.15 > 2.0 (fully cleared cell (1, 1)!).
  const step2 = movePlayer({
    movement: step1.movement,
    direction: "right",
    speed: 3.0,
    elapsedMs: 166.666, // Budget 0.5 tiles -> reaches 2.5
    collision,
  });

  assert.ok(Math.abs(step2.movement.x - 2.5) < 1e-4);
  // Allowance MUST now be cleared!
  assert.deepEqual(step2.movement.bombExitAllowances, []);

  // Step 3: Player tries to walk back left into the bomb cell (1, 1).
  // Bomb blocks movement at x = 2.0 + 0.35 = 2.35.
  const step3 = movePlayer({
    movement: step2.movement,
    direction: "left",
    speed: 3.0,
    elapsedMs: 333.333, // Budget 1.0 tile would reach 1.5
    collision,
  });

  assert.ok(Math.abs(step3.movement.x - 2.35) < 1e-4);
});

test("bomb without allowance blocks other players from entering", () => {
  const bombs = new Set<string>(["3,1"]);
  const collision = createCustomMap(new Set(), bombs);

  // Player at (2.0, 1.5) without allowance moves right towards bomb at (3, 1)
  const result = movePlayer({
    movement: { x: 2.0, y: 1.5 },
    direction: "right",
    speed: 3.0,
    elapsedMs: 500, // Budget 1.5 tiles
    collision,
  });

  assert.ok(Math.abs(result.movement.x - 2.65) < 1e-4);
});
