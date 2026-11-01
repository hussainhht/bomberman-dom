/**
 * Terminal viewer for map generation and movement. Not part of the game.
 *
 *   npx tsx scripts/demo-map-movement.ts [seed]          interactive
 *   npx tsx scripts/demo-map-movement.ts [seed] --static print the map and a scripted walk
 *
 * Interactive keys: arrows / WASD = move 150 ms (0.45 tile), N = new seed,
 * 1-4 = switch to that corner, Q = quit.
 * Legend: # wall, x block, . floor, 1-4 player start corners, @ you.
 */

import { assignSpawns, generateMap, getTile, hasEscapeRoute, INITIAL_BOMB_RANGE, type GameMap } from "../src/game/map.js";
import {
  BASE_SPEED_TILES_PER_SECOND,
  movePlayer,
  type Direction,
  type MovementCollision,
  type MovementState,
} from "../src/game/movement.js";

const STEP_MS = 150;
const args = process.argv.slice(2);
const isStatic = args.includes("--static");
let seed = Number(args.find((a) => /^\d+$/.test(a)) ?? Math.floor(Math.random() * 1e9));

let map: GameMap;
let me: MovementState;
let corner = 0;
let lastMessage = "";

const spawns = assignSpawns(["p1", "p2", "p3", "p4"]);

function collisionFor(m: GameMap): MovementCollision {
  return {
    isSolid: (x, y) => {
      const tile = getTile(m, x, y);
      return tile === undefined || tile === "wall" || tile === "block";
    },
    hasBomb: () => false,
  };
}

function reset(): void {
  map = generateMap(seed);
  const s = spawns[corner]!;
  me = { x: s.x + 0.5, y: s.y + 0.5, bombExitCells: [] };
  lastMessage = "";
}

function render(): string {
  const rows = map.tiles.map((row, y) =>
    row
      .map((tile, x) => {
        if (Math.floor(me.x) === x && Math.floor(me.y) === y) return "@";
        const idx = spawns.findIndex((s) => s.x === x && s.y === y);
        if (idx >= 0) return String(idx + 1);
        return tile === "wall" ? "#" : tile === "block" ? "x" : ".";
      })
      .join(" "),
  );
  const escapes = spawns.map((s) => hasEscapeRoute(map, s, INITIAL_BOMB_RANGE));
  return [
    `seed ${seed}   corner escape routes: ${escapes.map((e, i) => `${i + 1}:${e ? "ok" : "NO"}`).join(" ")}`,
    "",
    ...rows,
    "",
    `position x=${me.x.toFixed(3)} y=${me.y.toFixed(3)}  cell (${Math.floor(me.x)}, ${Math.floor(me.y)})  speed ${BASE_SPEED_TILES_PER_SECOND} tiles/s`,
    lastMessage,
  ].join("\n");
}

function step(direction: Direction, ms = STEP_MS): void {
  const before = { x: me.x, y: me.y };
  const result = movePlayer({
    movement: me,
    direction,
    speed: BASE_SPEED_TILES_PER_SECOND,
    elapsedMs: ms,
    collision: collisionFor(map),
  });
  me = result.movement;
  const moved = Math.hypot(me.x - before.x, me.y - before.y);
  lastMessage = `${direction}: moved ${moved.toFixed(3)} tile${moved < 1e-9 ? " (blocked)" : ""}`;
}

reset();

if (isStatic) {
  console.log(render());
  const walk: Direction[] = ["right", "right", "right", "down", "down", "down", "left", "up"];
  for (const d of walk) step(d, 1000);
  console.log("\nAfter walking right x3, down x3, left, up for 1 s each:\n");
  console.log(render());
  process.exit(0);
}

if (!process.stdin.isTTY) {
  console.error("Interactive mode needs a real terminal. Use --static for a printout.");
  process.exit(1);
}

function draw(): void {
  process.stdout.write("\x1b[2J\x1b[H" + render() + "\n\nArrows/WASD move, N new seed, 1-4 corner, Q quit\n");
}

process.stdin.setRawMode(true);
process.stdin.resume();
process.stdin.setEncoding("utf8");
draw();

const KEYS: Record<string, Direction> = {
  "\x1b[A": "up",
  "\x1b[B": "down",
  "\x1b[C": "right",
  "\x1b[D": "left",
  w: "up",
  s: "down",
  d: "right",
  a: "left",
};

process.stdin.on("data", (key: string) => {
  const lower = key.toLowerCase();
  if (lower === "q" || key === "\x03") {
    process.stdout.write("\n");
    process.exit(0);
  }
  const dir = KEYS[key] ?? KEYS[lower];
  if (dir) step(dir);
  else if (lower === "n") {
    seed = Math.floor(Math.random() * 1e9);
    reset();
  } else if (/^[1-4]$/.test(lower)) {
    corner = Number(lower) - 1;
    reset();
  }
  draw();
});
