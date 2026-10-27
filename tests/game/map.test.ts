import assert from "node:assert/strict";
import test from "node:test";
import {
  assignSpawns,
  generateMap,
  getSafeCells,
  hasEscapeRoute,
  INITIAL_BOMB_RANGE,
  isFixedWall,
  mapToText,
  MAP_HEIGHT,
  MAP_WIDTH,
  SPAWN_CORNERS,
  type GameMap,
} from "../../src/game/map.js";

const SEEDS = Array.from({ length: 500 }, (_, index) => index + 1);
const ids = [
  "6f1c2b8e-0d1a-4c3e-9a51-1f7c2d9e0a11",
  "a2b4c6d8-1e3f-4a5b-8c7d-9e0f1a2b3c4d",
  "0f9e8d7c-6b5a-4938-8271-605f4e3d2c1b",
  "5d4c3b2a-1908-4f7e-a6d5-c4b3a2918070",
];

function wallLayout(map: GameMap): boolean[][] {
  return map.tiles.map((row) => row.map((tile) => tile === "wall"));
}

test("map is 15 wide by 13 tall, indexed tiles[y][x], with a wall border", () => {
  const map = generateMap(1);

  assert.equal(map.width, MAP_WIDTH);
  assert.equal(map.height, MAP_HEIGHT);
  assert.equal(map.tiles.length, 13);
  for (const row of map.tiles) assert.equal(row.length, 15);

  for (let x = 0; x < MAP_WIDTH; x++) {
    assert.equal(map.tiles[0]?.[x], "wall");
    assert.equal(map.tiles[MAP_HEIGHT - 1]?.[x], "wall");
  }
  for (let y = 0; y < MAP_HEIGHT; y++) {
    assert.equal(map.tiles[y]?.[0], "wall");
    assert.equal(map.tiles[y]?.[MAP_WIDTH - 1], "wall");
  }
});

test("walls are the border plus pillars where x and y are both even, for every seed", () => {
  const expected = generateMap(1).tiles.map((row, y) => row.map((_, x) => isFixedWall(x, y)));
  const pillars = expected.flat().filter(Boolean).length - (2 * MAP_WIDTH + 2 * (MAP_HEIGHT - 2));
  assert.equal(pillars, 30);

  for (const seed of SEEDS) assert.deepEqual(wallLayout(generateMap(seed)), expected);
});

test("the same seed gives the same map; different seeds vary the blocks", () => {
  assert.deepEqual(generateMap(42), generateMap(42));

  const layouts = new Set(SEEDS.slice(0, 20).map((seed) => mapToText(generateMap(seed))));
  assert.ok(layouts.size > 1);
});

test("blocks appear only on non-wall cells and never on safe cells", () => {
  const safe = getSafeCells();
  assert.equal(safe.length, 20);

  for (const seed of SEEDS) {
    const map = generateMap(seed);
    for (const { x, y } of safe) assert.equal(map.tiles[y]?.[x], "floor", `seed ${seed} (${x},${y})`);
    map.tiles.forEach((row, y) =>
      row.forEach((tile, x) => {
        if (tile === "block") assert.equal(isFixedWall(x, y), false);
      }),
    );
  }
});

test("top-left safe area matches the documented cells", () => {
  assert.deepEqual(getSafeCells().slice(0, 5), [
    { x: 1, y: 1 },
    { x: 2, y: 1 },
    { x: 3, y: 1 },
    { x: 1, y: 2 },
    { x: 1, y: 3 },
  ]);
});

test("spawns use distinct corners in order and keep the given player IDs", () => {
  assert.deepEqual(assignSpawns(ids), [
    { playerId: ids[0], x: 1, y: 1 },
    { playerId: ids[1], x: 13, y: 11 },
    { playerId: ids[2], x: 13, y: 1 },
    { playerId: ids[3], x: 1, y: 11 },
  ]);

  for (const count of [2, 3, 4]) {
    const spawns = assignSpawns(ids.slice(0, count));
    assert.equal(new Set(spawns.map(({ x, y }) => `${x},${y}`)).size, count);
  }
});

test("spawns reject 1 or 5 players and duplicate IDs", () => {
  assert.throws(() => assignSpawns(ids.slice(0, 1)), /Expected 2-4 players/);
  assert.throws(() => assignSpawns([...ids, "extra"]), /Expected 2-4 players/);
  assert.throws(() => assignSpawns([ids[0]!, ids[0]!]), /Duplicate player IDs/);
});

test("every corner has an escape route from a first bomb, for many seeds", () => {
  for (const seed of SEEDS) {
    const map = generateMap(seed);
    for (const corner of SPAWN_CORNERS) {
      assert.ok(hasEscapeRoute(map, corner, INITIAL_BOMB_RANGE), `seed ${seed} corner (${corner.x},${corner.y})`);
    }
  }
});

test("escape check fails when the player is boxed in", () => {
  const map = generateMap(1);
  const boxed: GameMap = structuredClone(map);
  boxed.tiles[1]![3] = "block";
  boxed.tiles[3]![1] = "block";
  boxed.tiles[1]![2] = "block";
  boxed.tiles[2]![1] = "block";

  assert.equal(hasEscapeRoute(boxed, { x: 1, y: 1 }, INITIAL_BOMB_RANGE), false);
});

test("map survives a JSON round trip for game:start", () => {
  const map = generateMap(7);
  assert.deepEqual(JSON.parse(JSON.stringify(map)), map);
});
