import assert from "node:assert/strict";
import test from "node:test";
import { MAP_SIZES } from "../../src/shared/constants.js";
import {
  assignSpawns,
  generateMap,
  getSafeCells,
  hasEscapeRoute,
  INITIAL_BOMB_RANGE,
  isFixedWall,
  mapToText,
  spawnCorners,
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

test("each choice is a square grid, indexed tiles[y][x], with a wall border", () => {
  for (const size of MAP_SIZES) {
    const map = generateMap(1, size);
    assert.equal(map.width, size);
    assert.equal(map.height, size);
    assert.equal(map.tiles.length, size);
    for (const row of map.tiles) assert.equal(row.length, size);
    for (let x = 0; x < size; x++) {
      assert.equal(map.tiles[0]?.[x], "wall");
      assert.equal(map.tiles[size - 1]?.[x], "wall");
    }
    for (let y = 0; y < size; y++) {
      assert.equal(map.tiles[y]?.[0], "wall");
      assert.equal(map.tiles[y]?.[size - 1], "wall");
    }
  }
  assert.notDeepEqual(generateMap(1, 15).tiles, generateMap(1, 13).tiles);
});

test("walls are the border plus pillars where x and y are both even, for every seed and size", () => {
  for (const size of MAP_SIZES) {
    const expected = generateMap(1, size).tiles.map((row, y) => row.map((_, x) => isFixedWall(x, y, size)));
    const border = 4 * (size - 1);
    const pillars = expected.flat().filter(Boolean).length - border;
    assert.equal(pillars, ((size - 3) / 2) ** 2);
    for (const seed of SEEDS) assert.deepEqual(wallLayout(generateMap(seed, size)), expected);
  }
});

test("the same seed and size give the same map; different seeds vary the blocks", () => {
  for (const size of MAP_SIZES) {
    assert.deepEqual(generateMap(42, size), generateMap(42, size));
    const layouts = new Set(SEEDS.slice(0, 20).map((seed) => mapToText(generateMap(seed, size))));
    assert.ok(layouts.size > 1, `size ${size}`);
  }
});

test("blocks appear only on non-wall cells and never on safe cells", () => {
  for (const size of MAP_SIZES) {
    const safe = getSafeCells(size);
    assert.equal(new Set(safe.map(({ x, y }) => `${x},${y}`)).size, 20);
    for (const seed of SEEDS) {
      const map = generateMap(seed, size);
      for (const { x, y } of safe) assert.equal(map.tiles[y]?.[x], "floor", `size ${size} seed ${seed} (${x},${y})`);
      map.tiles.forEach((row, y) =>
        row.forEach((tile, x) => {
          if (tile === "block") assert.equal(isFixedWall(x, y, size), false);
        }),
      );
    }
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
  assert.deepEqual(assignSpawns(ids, 15), [
    { playerId: ids[0], x: 1, y: 1 },
    { playerId: ids[1], x: 13, y: 13 },
    { playerId: ids[2], x: 13, y: 1 },
    { playerId: ids[3], x: 1, y: 13 },
  ]);
  assert.deepEqual(assignSpawns(ids.slice(0, 2), 11), [
    { playerId: ids[0], x: 1, y: 1 },
    { playerId: ids[1], x: 9, y: 9 },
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

test("every corner has an escape route from a first bomb, for many seeds and each size", () => {
  for (const size of MAP_SIZES) {
    for (const seed of SEEDS) {
      const map = generateMap(seed, size);
      for (const corner of spawnCorners(size)) {
        assert.ok(hasEscapeRoute(map, corner, INITIAL_BOMB_RANGE), `size ${size} seed ${seed} corner (${corner.x},${corner.y})`);
      }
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
