import { DEFAULT_MAP_SIZE, type MapSize } from "../shared/constants.js";
import { createRng } from "./seedGen.js";

export const MAP_WIDTH = DEFAULT_MAP_SIZE;
export const MAP_HEIGHT = DEFAULT_MAP_SIZE;
export const BLOCK_CHANCE = 0.7;
export const INITIAL_BOMB_RANGE = 1;
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 4;

export type Tile = "floor" | "wall" | "block";

/** Cell coordinates: origin top-left, x grows right, y grows down. */
export type Position = { x: number; y: number };

export type GameMap = {
  width: number;
  height: number;
  seed: number;
  /** Indexed tiles[y][x]. */
  tiles: Tile[][];
};

export type Spawn = { playerId: string; x: number; y: number };

/** Order in which joined players receive corners; two players start opposite. */
export function spawnCorners(size: MapSize): readonly Position[] {
  const edge = size - 2;
  return [
    { x: 1, y: 1 },
    { x: edge, y: edge },
    { x: edge, y: 1 },
    { x: 1, y: edge },
  ];
}

export const SPAWN_CORNERS: readonly Position[] = spawnCorners(DEFAULT_MAP_SIZE);

const DIRECTIONS: readonly Position[] = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
];

export function isFixedWall(x: number, y: number, size: MapSize = DEFAULT_MAP_SIZE): boolean {
  const border = x === 0 || y === 0 || x === size - 1 || y === size - 1;
  const pillar = x % 2 === 0 && y % 2 === 0;
  return border || pillar;
}

/** Each corner cell plus two cells along each adjoining edge stay block-free. */
export function getSafeCells(size: MapSize = DEFAULT_MAP_SIZE): Position[] {
  return spawnCorners(size).flatMap((corner) => {
    const dx = corner.x === 1 ? 1 : -1;
    const dy = corner.y === 1 ? 1 : -1;
    return [
      corner,
      { x: corner.x + dx, y: corner.y },
      { x: corner.x + 2 * dx, y: corner.y },
      { x: corner.x, y: corner.y + dy },
      { x: corner.x, y: corner.y + 2 * dy },
    ];
  });
}

export function generateMap(seed: number, size: MapSize = DEFAULT_MAP_SIZE): GameMap {
  const rng = createRng(seed);
  const safe = new Set(getSafeCells(size).map(({ x, y }) => key(x, y)));
  const tiles: Tile[][] = [];

  for (let y = 0; y < size; y++) {
    const row: Tile[] = [];
    for (let x = 0; x < size; x++) {
      if (isFixedWall(x, y, size)) {
        row.push("wall");
      } else if (safe.has(key(x, y))) {
        row.push("floor");
      } else {
        row.push(rng() < BLOCK_CHANCE ? "block" : "floor");
      }
    }
    tiles.push(row);
  }

  return { width: size, height: size, seed, tiles };
}

export function assignSpawns(playerIds: readonly string[], size: MapSize = DEFAULT_MAP_SIZE): Spawn[] {
  if (playerIds.length < MIN_PLAYERS || playerIds.length > MAX_PLAYERS) {
    throw new Error(`Expected ${MIN_PLAYERS}-${MAX_PLAYERS} players, got ${playerIds.length}`);
  }
  if (new Set(playerIds).size !== playerIds.length) {
    throw new Error("Duplicate player IDs");
  }

  const corners = spawnCorners(size);
  return playerIds.map((playerId, index) => {
    const corner = corners[index]!;
    return { playerId, x: corner.x, y: corner.y };
  });
}

export function getTile(map: GameMap, x: number, y: number): Tile | undefined {
  return map.tiles[y]?.[x];
}

/**
 * Whether a player standing on a bomb at `start` can walk to a cell outside its
 * blast. Flames stop at walls and at the first block. Fuse time is not modelled.
 */
export function hasEscapeRoute(map: GameMap, start: Position, range: number): boolean {
  const blast = new Set([key(start.x, start.y)]);
  for (const dir of DIRECTIONS) {
    for (let step = 1; step <= range; step++) {
      const x = start.x + dir.x * step;
      const y = start.y + dir.y * step;
      const tile = getTile(map, x, y);
      if (tile === undefined || tile === "wall") break;
      blast.add(key(x, y));
      if (tile === "block") break;
    }
  }

  const visited = new Set([key(start.x, start.y)]);
  const queue: Position[] = [start];
  while (queue.length > 0) {
    const current = queue.shift()!;
    if (!blast.has(key(current.x, current.y))) return true;
    for (const dir of DIRECTIONS) {
      const x = current.x + dir.x;
      const y = current.y + dir.y;
      if (getTile(map, x, y) !== "floor" || visited.has(key(x, y))) continue;
      visited.add(key(x, y));
      queue.push({ x, y });
    }
  }
  return false;
}

const TILE_CHARS: Record<Tile, string> = { wall: "#", block: "x", floor: "." };

export function mapToText(map: GameMap): string {
  return map.tiles.map((row) => row.map((tile) => TILE_CHARS[tile]).join("")).join("\n");
}

function key(x: number, y: number): string {
  return `${x},${y}`;
}
