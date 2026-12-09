import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  BASE_SPEED_TILES_PER_SECOND,
  bodyOverlapsCell,
  getPathCells,
  grantBombExit,
  hurtboxOverlapsCell,
  HURTBOX_SIZE,
  BODY_SIZE,
  EARLY_TURN_BUFFER_MS,
  SOFT_ALIGN_MAX_OFFSET,
  movePlayer,
  type Direction,
  type MovementCollision,
  type MovementState,
} from "../../src/game/movement.js";
import {
  buildPlayerMovementSnapshot,
  isMovementInputExpired,
  MOVEMENT_INPUT_EXPIRY_MS,
  type PlayerMovementSnapshot,
} from "../../src/game/movementSnapshot.js";

const STEP_MS = 1000 / 60;
const NEAR = 1e-9;

/**
 * Hand-made grids: `#` wall, `x` block, `B` bomb on floor, `.` floor.
 * Anything outside the rows is solid, as the real lookup must behave.
 */
function gridCollision(rows: readonly string[]): MovementCollision {
  const at = (x: number, y: number): string | undefined => rows[y]?.[x];
  return {
    isSolid: (x, y) => {
      const c = at(x, y);
      return c === undefined || c === "#" || c === "x";
    },
    hasBomb: (x, y) => at(x, y) === "B",
  };
}

function at(x: number, y: number, bombExitCells: MovementState["bombExitCells"] = []): MovementState {
  return { x, y, bombExitCells };
}

function near(actual: number, expected: number, label = ""): void {
  assert.ok(Math.abs(actual - expected) < NEAR, `${label} expected ${expected}, got ${actual}`);
}

function deepFreeze<T>(value: T): T {
  if (typeof value === "object" && value !== null) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
}

const ROOM = ["#########", "#.......#", "#.......#", "#.......#", "#########"];
const PILLARS = ["#######", "#.....#", "#.#.#.#", "#.....#", "#######"];
const PILLARS_WITH_BLOCK = ["#######", "#.....#", "#.#.#.#", "#.#x#.#", "#.....#", "#######"];
const PILLARS_BLOCKED_LANE = ["#######", "#.....#", "#.#x#.#", "#.....#", "#######"];
const TURN_LANE = ["#######", "#.....#", "###.###", "#.....#", "#######"];

test("clear route: 100 ms covers 0.3 tile and 1000 ms covers exactly 3 tiles", () => {
  const collision = gridCollision(ROOM);

  const short = movePlayer({
    movement: at(1.5, 1.5),
    direction: "right",
    speed: BASE_SPEED_TILES_PER_SECOND,
    elapsedMs: 100,
    collision,
  });
  assert.equal(short.movement.x, 1.8);
  assert.equal(short.movement.y, 1.5);
  assert.deepEqual(short.path, [{ from: { x: 1.5, y: 1.5 }, to: { x: 1.8, y: 1.5 } }]);

  const long = movePlayer({
    movement: at(1.5, 1.5),
    direction: "right",
    speed: BASE_SPEED_TILES_PER_SECOND,
    elapsedMs: 1000,
    collision,
  });
  assert.equal(long.movement.x, 4.5);
  assert.equal(long.movement.y, 1.5);
});

test("all four cardinal directions move along their own axis", () => {
  const collision = gridCollision(ROOM);
  const expected: Record<Exclude<Direction, "none">, [number, number]> = {
    right: [5.5, 2.5],
    left: [3.5, 2.5],
    up: [4.5, 1.5],
    down: [4.5, 3.5],
  };
  for (const [direction, [x, y]] of Object.entries(expected) as [Exclude<Direction, "none">, [number, number]][]) {
    const result = movePlayer({ movement: at(4.5, 2.5), direction, speed: 1, elapsedMs: 1000, collision });
    near(result.movement.x, x, `${direction} x`);
    near(result.movement.y, y, `${direction} y`);
  }
});

test("zero elapsed time, zero speed and direction none leave the position unchanged", () => {
  const collision = gridCollision(ROOM);
  const start = at(2.3, 2.1);

  for (const input of [
    { direction: "right" as const, speed: 3, elapsedMs: 0 },
    { direction: "right" as const, speed: 0, elapsedMs: 500 },
    { direction: "none" as const, speed: 3, elapsedMs: 500 },
  ]) {
    const result = movePlayer({ movement: start, collision, ...input });
    assert.deepEqual(result.movement, start);
    assert.deepEqual(result.path, []);
  }
});

test("equal inputs give equal outputs and nothing supplied is mutated", () => {
  const collision = deepFreeze(gridCollision(PILLARS_WITH_BLOCK));
  const movement = deepFreeze(at(3.3, 1.5, [{ x: 3, y: 1 }]));
  const input = deepFreeze({
    movement,
    direction: "down" as const,
    speed: 3,
    elapsedMs: 200,
    collision,
  });

  const first = movePlayer(input);
  const second = movePlayer(input);

  assert.deepEqual(first, second);
  assert.notEqual(first.movement, movement);
  assert.deepEqual(movement, { x: 3.3, y: 1.5, bombExitCells: [{ x: 3, y: 1 }] });
});

test("invalid calls are contract errors", () => {
  const base = { movement: at(1.5, 1.5), direction: "right" as const, speed: 3, elapsedMs: 100, collision: gridCollision(ROOM) };
  assert.throws(() => movePlayer({ ...base, elapsedMs: -1 }), RangeError);
  assert.throws(() => movePlayer({ ...base, elapsedMs: Number.NaN }), RangeError);
  assert.throws(() => movePlayer({ ...base, speed: -3 }), RangeError);
  assert.throws(() => movePlayer({ ...base, speed: Number.POSITIVE_INFINITY }), RangeError);
  assert.throws(() => movePlayer({ ...base, direction: "diagonal" as Direction }), RangeError);
  assert.throws(() => movePlayer({ ...base, movement: at(Number.NaN, 1.5) }), RangeError);
});

test("walls stop the body flush against the cell edge in every direction", () => {
  const collision = gridCollision(ROOM);
  const run = (direction: Exclude<Direction, "none">) =>
    movePlayer({ movement: at(4.5, 2.5), direction, speed: 3, elapsedMs: 10_000, collision }).movement;

  near(run("right").x, 8 - 0.25, "right wall");
  near(run("left").x, 1 + 0.25, "left wall");
  near(run("up").y, 1 + 0.25, "top wall");
  near(run("down").y, 4 - 0.25, "bottom wall");
  near(run("right").y, 2.5, "perpendicular position untouched");
});

test("an intact block stops the body flush against its edge", () => {
  const collision = gridCollision(["#######", "#..x..#", "#######"]);
  const result = movePlayer({ movement: at(1.5, 1.5), direction: "right", speed: 3, elapsedMs: 5000, collision });
  near(result.movement.x, 3 - 0.25);
  assert.deepEqual(getPathCells(result.path), [
    { x: 1, y: 1 },
    { x: 2, y: 1 },
  ]);
});

test("the map bounds stop the body when the lookup treats outside cells as solid", () => {
  const collision = gridCollision(["...", "...", "..."]);
  const start = at(1.5, 1.5);
  near(movePlayer({ movement: start, direction: "right", speed: 3, elapsedMs: 5000, collision }).movement.x, 3 - 0.25);
  near(movePlayer({ movement: start, direction: "left", speed: 3, elapsedMs: 5000, collision }).movement.x, 0.25);
  near(movePlayer({ movement: start, direction: "up", speed: 3, elapsedMs: 5000, collision }).movement.y, 0.25);
  near(movePlayer({ movement: start, direction: "down", speed: 3, elapsedMs: 5000, collision }).movement.y, 3 - 0.25);
});

test("no tunnelling at high speed or with a very long elapsed time", () => {
  const collision = gridCollision(["#########", "#...#...#", "#########"]);
  const wallFace = 4 - 0.25;

  for (const { speed, elapsedMs } of [
    { speed: 1000, elapsedMs: 1000 },
    { speed: 4.8, elapsedMs: 60_000 },
    { speed: 3, elapsedMs: 1e9 },
  ]) {
    const result = movePlayer({ movement: at(1.5, 1.5), direction: "right", speed, elapsedMs, collision });
    near(result.movement.x, wallFace, `speed ${speed}`);
  }

  // The server's real cadence: repeated 1000/60 ms steps at the maximum upgraded speed.
  let movement = at(1.5, 1.5);
  for (let step = 0; step < 600; step++) {
    movement = movePlayer({ movement, direction: "right", speed: 4.8, elapsedMs: STEP_MS, collision }).movement;
    assert.ok(movement.x <= wallFace + NEAR, `step ${step} passed the wall at ${movement.x}`);
  }
  near(movement.x, wallFace);
});

test("a single high-speed step cannot skip a one-tile block either", () => {
  const collision = gridCollision(["######", "#.x..#", "######"]);
  const result = movePlayer({ movement: at(4.5, 1.5), direction: "left", speed: 500, elapsedMs: STEP_MS, collision });
  near(result.movement.x, 3 + 0.25);
});

test("a one-tile corridor is passable with the 0.5 movement body", () => {
  const vertical = gridCollision(["###", "#.#", "#.#", "#.#", "#.#", "###"]);
  const down = movePlayer({ movement: at(1.5, 1.5), direction: "down", speed: 3, elapsedMs: 1000, collision: vertical });
  assert.equal(down.movement.x, 1.5);
  assert.equal(down.movement.y, 4.5);

  const horizontal = gridCollision(["#######", "#.....#", "#######"]);
  const right = movePlayer({ movement: at(1.5, 1.5), direction: "right", speed: 3, elapsedMs: 1000, collision: horizontal });
  assert.equal(right.movement.x, 4.5);
});

test("corner assistance clears a near corner within the normal travel budget", () => {
  const collision = gridCollision(PILLARS);

  // The 0.5 body overlaps pillar (2,2) until its centre reaches x=3.25.
  const result = movePlayer({ movement: at(3.1, 1.5), direction: "down", speed: 3, elapsedMs: 200, collision });

  // Budget 0.6 = 0.25 to reach the face + 0.15 aligning + 0.2 forward.
  assert.equal(result.movement.x, 3.25);
  near(result.movement.y, 1.95);
  assert.equal(result.path.length, 3);
  near(result.path[0]!.to.y, 1.75);
  assert.equal(result.path[0]!.to.x, 3.1);
  assert.equal(result.path[1]!.to.x, 3.25);
  near(result.path[1]!.to.y, 1.75, "alignment keeps y");
  assert.equal(result.path[2]!.from.x, 3.25);
  near(result.path[2]!.to.y, 1.95);

  const total = result.path.reduce(
    (sum, seg) => sum + Math.abs(seg.to.x - seg.from.x) + Math.abs(seg.to.y - seg.from.y),
    0,
  );
  near(total, 0.6, "total distance equals the speed budget");
});

test("corner assistance also works horizontally and toward the other side", () => {
  const collision = gridCollision(PILLARS);

  const horizontal = movePlayer({ movement: at(1.5, 1.9), direction: "right", speed: 3, elapsedMs: 200, collision });
  assert.equal(horizontal.movement.y, 1.75);
  near(horizontal.movement.x, 1.95);

  const mirrored = movePlayer({ movement: at(3.9, 1.5), direction: "down", speed: 3, elapsedMs: 200, collision });
  assert.equal(mirrored.movement.x, 3.75);
  near(mirrored.movement.y, 1.95);
});

test("corner assistance clears a body-width catch without increasing travel", () => {
  const collision = gridCollision(PILLARS);
  const result = movePlayer({ movement: at(3.21, 1.5), direction: "down", speed: 3, elapsedMs: 200, collision });
  near(result.movement.x, 3.25);
  near(result.movement.y, 1.5 + 0.6 - (3.25 - 3.21));
  const distance = result.path.reduce((sum, segment) => sum + Math.abs(segment.to.x - segment.from.x) + Math.abs(segment.to.y - segment.from.y), 0);
  near(distance, 0.6);
});

test("corner assistance never crosses an obstacle", () => {
  // Corridor lane 3 is clear at row 2 but a block waits at (3,3).
  const result = movePlayer({
    movement: at(3.1, 1.5),
    direction: "down",
    speed: 3,
    elapsedMs: 1000,
    collision: gridCollision(PILLARS_WITH_BLOCK),
  });
  assert.equal(result.movement.x, 3.25);
  near(result.movement.y, 3 - 0.25);

  // Both lanes blocked: nothing to align toward.
  const blocked = movePlayer({
    movement: at(3.1, 1.5),
    direction: "down",
    speed: 3,
    elapsedMs: 1000,
    collision: gridCollision(PILLARS_BLOCKED_LANE),
  });
  assert.equal(blocked.movement.x, 3.1);
  near(blocked.movement.y, 1.75);

  // A bomb in the destination lane blocks assistance like any obstacle.
  const bomb = movePlayer({
    movement: at(3.1, 1.5),
    direction: "down",
    speed: 3,
    elapsedMs: 1000,
    collision: gridCollision(["#######", "#.....#", "#.#B#.#", "#.....#", "#######"]),
  });
  assert.equal(bomb.movement.x, 3.1);
});

test("corner assistance does not add speed: a short budget only partly aligns", () => {
  const collision = gridCollision(PILLARS);
  const result = movePlayer({ movement: at(3.05, 1.75), direction: "down", speed: 3, elapsedMs: 50, collision });

  near(result.movement.x, 3.2);
  near(result.movement.y, 1.75);
});

test("corner assistance stops when input stops and never applies to unobstructed travel", () => {
  const collision = gridCollision(PILLARS);

  const partial = movePlayer({ movement: at(3.05, 1.75), direction: "down", speed: 3, elapsedMs: 50, collision });
  const stopped = movePlayer({ movement: partial.movement, direction: "none", speed: 3, elapsedMs: 500, collision });
  assert.deepEqual(stopped.movement, partial.movement);
  assert.deepEqual(stopped.path, []);

  const free = movePlayer({ movement: at(1.5, 1.6), direction: "right", speed: 3, elapsedMs: 100, collision: gridCollision(ROOM) });
  assert.equal(free.movement.y, 1.6);
  assert.equal(free.movement.x, 1.8);
});

test("early perpendicular turn follows the previous heading and enters the opening", () => {
  const collision = gridCollision(TURN_LANE);
  let movement: MovementState = { ...at(2.95, 1.5), lastTravelDirection: "right",
    lastRequestedDirection: "right", turnBufferMs: 0 };
  let total = 0;
  for (let i = 0; i < 8; i++) {
    const result = movePlayer({ movement, direction: "down", speed: 3, elapsedMs: 25, collision });
    total += result.path.reduce((sum, segment) => sum + Math.abs(segment.to.x - segment.from.x) + Math.abs(segment.to.y - segment.from.y), 0);
    movement = result.movement;
  }
  assert.ok(movement.x >= 3.25 && movement.y > 1.5, JSON.stringify(movement));
  assert.ok(total <= 3 * 0.2 + NEAR, "turn and approach share the distance budget");
  assert.equal(movement.turnBufferMs, 0);
  assert.equal(EARLY_TURN_BUFFER_MS, 140);
});

test("buffered turn is stable across different logical step sizes", () => {
  const collision = gridCollision(TURN_LANE);
  const initial: MovementState = { ...at(2.95, 1.5), lastTravelDirection: "right",
    lastRequestedDirection: "right", turnBufferMs: 0 };
  const simulate = (stepMs: number) => {
    let movement = initial;
    for (let elapsed = 0; elapsed < 100; elapsed += stepMs) movement = movePlayer({ movement,
      direction: "down", speed: 3, elapsedMs: stepMs, collision }).movement;
    return movement;
  };
  const fine = simulate(10);
  const coarse = simulate(25);
  assert.ok(Math.abs(fine.x - coarse.x) <= 0.01 + NEAR, JSON.stringify({ fine, coarse }));
  assert.ok(Math.abs(fine.y - coarse.y) <= 0.01 + NEAR, JSON.stringify({ fine, coarse }));
});

test("an expired turn buffer stops at a closed passage; bombs do not create an opening", () => {
  for (const rows of [TURN_LANE.map(row => row.replace("###.###", "#######")),
    ["#######", "#.....#", "###B###", "#.....#", "#######"]]) {
    const collision = gridCollision(rows);
    let movement: MovementState = { ...at(2.95, 1.5), lastTravelDirection: "right",
      lastRequestedDirection: "right", turnBufferMs: 0 };
    for (let i = 0; i < 20; i++) movement = movePlayer({ movement, direction: "down", speed: 3,
      elapsedMs: 25, collision }).movement;
    assert.ok(movement.y <= 1.75 + NEAR);
    assert.equal(movement.turnBufferMs, 0);
    assert.ok(movement.x <= 2.95 + 3 * EARLY_TURN_BUFFER_MS / 1000 + NEAR);
  }
});

test("releasing input discards the buffered turn and previous travel heading", () => {
  const collision = gridCollision(TURN_LANE);
  const initial: MovementState = { ...at(2.95, 1.5), lastTravelDirection: "right",
    lastRequestedDirection: "right", turnBufferMs: 0 };
  const stopped = movePlayer({ movement: initial, direction: "none", speed: 3,
    elapsedMs: 25, collision }).movement;
  assert.equal(stopped.lastTravelDirection, "none");
  const next = movePlayer({ movement: stopped, direction: "down", speed: 3,
    elapsedMs: 100, collision }).movement;
  assert.equal(next.x, initial.x);
  assert.equal(next.turnBufferMs, 0);
});

test("soft alignment recenters a narrow corridor smoothly at base and upgraded speed", () => {
  const collision = gridCollision(["#######", "##.####", "##.####", "##.####", "##.####", "#######"]);
  assert.equal(SOFT_ALIGN_MAX_OFFSET, 0.16);
  for (const speed of [3, 3.45, 3.9, 4.8]) {
    let movement = at(2.62, 1.5);
    let previousX = movement.x;
    for (let i = 0; i < 24; i++) {
      const result = movePlayer({ movement, direction: "down", speed, elapsedMs: STEP_MS, collision });
      movement = result.movement;
      assert.ok(movement.x <= previousX + NEAR && movement.x >= 2.5 - NEAR);
      assert.ok(previousX - movement.x <= speed * STEP_MS / 1000 * 0.2 + NEAR);
      previousX = movement.x;
    }
    near(movement.x, 2.5);
    assert.ok(movement.y > 1.5);
  }
});

test("single-body terrain movement evaluates two paths independently", () => {
  const collision = gridCollision(ROOM);
  const a = movePlayer({ movement: at(2.5, 2.5), direction: "right", speed: 3, elapsedMs: 1000, collision });
  const b = movePlayer({ movement: at(4.5, 2.5), direction: "left", speed: 3, elapsedMs: 1000, collision });

  assert.equal(a.movement.x, 5.5);
  assert.equal(b.movement.x, 1.5);
  const shared = getPathCells(a.path).filter((cell) =>
    getPathCells(b.path).some((other) => other.x === cell.x && other.y === cell.y),
  );
  assert.ok(shared.length > 0, "their paths overlap");

  // This terrain-only call accepts any valid starting point on the clear grid.
  const together = at(3.5, 2.5);
  assert.equal(movePlayer({ movement: together, direction: "right", speed: 3, elapsedMs: 100, collision }).movement.x, 3.8);
});

test("bomb rule: the placer may walk out of a fresh bomb, then it blocks them", () => {
  const collision = gridCollision(["#########", "#B......#", "#.......#", "#########"]);
  const placer = grantBombExit(at(1.5, 1.5), { x: 1, y: 1 });
  assert.deepEqual(placer.bombExitCells, [{ x: 1, y: 1 }]);

  // Still overlapping the bomb cell after 0.3 tile: the allowance remains.
  const stepped = movePlayer({ movement: placer, direction: "right", speed: 3, elapsedMs: 100, collision });
  assert.equal(stepped.movement.x, 1.8);
  assert.deepEqual(stepped.movement.bombExitCells, [{ x: 1, y: 1 }]);

  // Body exactly touching the cell edge (x = 2.25) counts as fully clear.
  const cleared = movePlayer({ movement: stepped.movement, direction: "right", speed: 1, elapsedMs: 450, collision });
  near(cleared.movement.x, 2.25);
  assert.deepEqual(cleared.movement.bombExitCells, []);

  // A cleared player cannot re-enter.
  const back = movePlayer({ movement: cleared.movement, direction: "left", speed: 3, elapsedMs: 5000, collision });
  near(back.movement.x, 2.25);
});

test("bomb rule: a player still partly inside may step back until fully clear", () => {
  const collision = gridCollision(["#########", "#B......#", "#.......#", "#########"]);
  const placer = grantBombExit(at(1.5, 1.5), { x: 1, y: 1 });

  const half = movePlayer({ movement: placer, direction: "right", speed: 1, elapsedMs: 500, collision });
  near(half.movement.x, 2.0);
  assert.equal(half.movement.bombExitCells.length, 1);

  const back = movePlayer({ movement: half.movement, direction: "left", speed: 1, elapsedMs: 300, collision });
  near(back.movement.x, 1.7);
  assert.equal(back.movement.bombExitCells.length, 1);
});

test("bomb rule: other players cannot enter a bomb cell and bombs ahead block", () => {
  const collision = gridCollision(["#########", "#B......#", "#.......#", "#########"]);

  const other = movePlayer({ movement: at(4.5, 1.5), direction: "left", speed: 3, elapsedMs: 5000, collision });
  near(other.movement.x, 2.25);

  // An allowance covers only its own cell, not a neighbouring bomb.
  const twoBombs = gridCollision(["#########", "#BB.....#", "#.......#", "#########"]);
  const placer = grantBombExit(at(1.5, 1.5), { x: 1, y: 1 });
  const blocked = movePlayer({ movement: placer, direction: "right", speed: 3, elapsedMs: 5000, collision: twoBombs });
  near(blocked.movement.x, 2 - 0.25);

  // Vertical exit: the allowance works on either axis.
  const down = movePlayer({ movement: placer, direction: "down", speed: 3, elapsedMs: 5000, collision });
  near(down.movement.y, 3 - 0.25);
  assert.deepEqual(down.movement.bombExitCells, []);
});

test("bomb rule: only a body that overlaps the placement cell gets an allowance", () => {
  const apart = grantBombExit(at(3.5, 1.5), { x: 1, y: 1 });
  assert.deepEqual(apart.bombExitCells, []);

  // Body 1.25..1.75 touches column 2 only when x > 1.75.
  assert.equal(bodyOverlapsCell({ x: 1.5, y: 1.5 }, { x: 2, y: 1 }), false);
  assert.equal(bodyOverlapsCell({ x: 1.8, y: 1.5 }, { x: 2, y: 1 }), true);
  assert.equal(bodyOverlapsCell({ x: 1.75, y: 1.5 }, { x: 2, y: 1 }), false);

  const once = grantBombExit(at(1.5, 1.5), { x: 1, y: 1 });
  assert.deepEqual(grantBombExit(once, { x: 1, y: 1 }).bombExitCells, [{ x: 1, y: 1 }]);
});

test("movement and damage boxes stay centered and independent", () => {
  assert.equal(BODY_SIZE, 0.5);
  assert.equal(HURTBOX_SIZE, 0.7);
  const point = { x: 2.3, y: 1.5 };
  const cell = { x: 1, y: 1 };
  assert.equal(bodyOverlapsCell(point, cell), false);
  assert.equal(hurtboxOverlapsCell(point, cell), true);
  assert.deepEqual(grantBombExit(at(point.x, point.y), cell).bombExitCells, []);
});

test("path lists exactly the traversed cells, including a blocked stop", () => {
  const collision = gridCollision(ROOM);

  const clear = movePlayer({ movement: at(1.5, 1.5), direction: "right", speed: 3, elapsedMs: 1000, collision });
  assert.deepEqual(getPathCells(clear.path), [
    { x: 1, y: 1 },
    { x: 2, y: 1 },
    { x: 3, y: 1 },
    { x: 4, y: 1 },
  ]);

  // Stopping flush at the wall must not report the wall cell.
  const flush = movePlayer({ movement: at(1.5, 1.5), direction: "right", speed: 3, elapsedMs: 10_000, collision });
  assert.deepEqual(
    getPathCells(flush.path).map((c) => c.x),
    [1, 2, 3, 4, 5, 6, 7],
  );

  // No movement, no cells.
  assert.deepEqual(getPathCells(movePlayer({ movement: at(1.5, 1.5), direction: "none", speed: 3, elapsedMs: 100, collision }).path), []);

  // Corner assistance traces its alignment cells too.
  const assisted = movePlayer({ movement: at(3.1, 1.5), direction: "down", speed: 3, elapsedMs: 200, collision: gridCollision(PILLARS) });
  assert.deepEqual(getPathCells(assisted.path), [
    { x: 2, y: 1 },
    { x: 3, y: 1 },
    { x: 3, y: 2 },
  ]);
});

const fixtureUrl = new URL("../fixtures/movement-snapshot.json", import.meta.url);

test("movement snapshot fixture follows the worked example and round-trips through JSON", () => {
  const collision = gridCollision(ROOM);
  const moved = movePlayer({
    movement: at(1.5, 1.5),
    direction: "right",
    speed: BASE_SPEED_TILES_PER_SECOND,
    elapsedMs: 100,
    collision,
  });
  assert.equal(moved.movement.x, 1.8);
  assert.equal(moved.movement.y, 1.5);

  const snapshot = buildPlayerMovementSnapshot({
    position: moved.movement,
    facing: "down",
    direction: "right",
    settledInputSeq: 1,
    acceptedInputSeq: 1,
    appliedAtMatchTimeMs: 100,
    acceptedAtServerTimeMs: 100,
  });

  const fixture = JSON.parse(readFileSync(fixtureUrl, "utf8")) as PlayerMovementSnapshot;
  assert.deepEqual(snapshot, fixture);
  assert.deepEqual(JSON.parse(JSON.stringify(snapshot)), snapshot);
  assert.deepEqual(JSON.parse(JSON.stringify(fixture)), fixture);

  assert.equal(fixture.x, 1.8);
  assert.equal(fixture.y, 1.5);
  assert.equal(fixture.facing, "right");
  assert.equal(fixture.movement.appliedAtMatchTimeMs, 100);
  assert.equal(fixture.movement.expiresAtServerTimeMs, 600);
});

test("snapshot keeps match time and server-clock time in separate domains", () => {
  const snapshot = buildPlayerMovementSnapshot({
    position: { x: 1.8, y: 1.5 },
    facing: "down",
    direction: "right",
    settledInputSeq: 1,
    acceptedInputSeq: 1,
    appliedAtMatchTimeMs: 100,
    acceptedAtServerTimeMs: 1_000_100,
  });

  assert.equal(snapshot.movement.appliedAtMatchTimeMs, 100);
  assert.equal(snapshot.movement.expiresAtServerTimeMs, 1_000_100 + MOVEMENT_INPUT_EXPIRY_MS);
  assert.equal(MOVEMENT_INPUT_EXPIRY_MS, 500);
});

test("input expiry is exclusive before and inclusive at the 500 ms deadline; stopping keeps facing", () => {
  assert.equal(isMovementInputExpired(600, 599.9), false);
  assert.equal(isMovementInputExpired(600, 600), true);
  assert.equal(isMovementInputExpired(600, 601), true);

  const stopped = buildPlayerMovementSnapshot({
    position: { x: 1.8, y: 1.5 },
    facing: "right",
    direction: "none",
    settledInputSeq: 3,
    acceptedInputSeq: 3,
    appliedAtMatchTimeMs: 200,
    acceptedAtServerTimeMs: 200,
  });
  assert.equal(stopped.facing, "right");
  assert.equal(stopped.movement.direction, "none");
});
