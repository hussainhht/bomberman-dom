import type { MatchInput, MatchPlayerState, MatchState } from "../../game/match.js";
import type { Direction } from "../../game/movement.js";

const moves = [
  [1, 0, "right"], [0, 1, "down"], [-1, 0, "left"], [0, -1, "up"],
] as const;
type Cell = { x: number; y: number };
const tile = (p: Cell) => ({ x: Math.floor(p.x), y: Math.floor(p.y) });
const key = ({ x, y }: Cell) => Math.floor(y) * 100 + Math.floor(x);
const distance = (a: Cell, b: Cell) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

// Plan from visible terrain only. All movement, contact and damage still go through stepMatch.
export function botInputs(state: MatchState, player: MatchPlayerState): MatchInput[] {
  if (player.eliminated || state.tick % 4 !== 0) return [];
  const start = tile(player);
  const blocks = new Set(Object.values(state.blocks).map(key));
  const bombs = Object.values(state.bombs);
  const solid = new Set(bombs.map(key));
  const enemies = Object.values(state.players).filter(p => p !== player && !p.eliminated).map(tile);
  const occupied = new Set(enemies.map(key));
  const loot = new Map(Object.values(state.pickups).map(p => [key(p), p.kind]));
  const fire = new Set(Object.values(state.flames).flatMap(f => f.cells.map(key)));
  const danger = new Set(fire);
  function blast(origin: Cell, range: number) {
    const cells = new Set([key(origin)]);
    for (const [dx, dy] of moves) {
      for (let i = 1; i <= range; i++) {
        const x = Math.floor(origin.x) + dx * i, y = Math.floor(origin.y) + dy * i;
        if (state.map.walls[y]?.[x] !== ".") break;
        const id = key({ x, y });
        cells.add(id);
        if (blocks.has(id)) break;
      }
    }
    return cells;
  }
  for (const b of [...bombs, ...Object.values(state.warnings)]) {
    for (const id of blast(b, "range" in b ? b.range : 1)) danger.add(id);
  }

  const threatened = danger.has(key(start));
  const footprint = blast(start, player.flameRange);
  const target = [...footprint].some(id => blocks.has(id) || occupied.has(id));
  const canBomb = !threatened && target && player.placedBombs < player.bombCapacity;
  type Route = Cell & { steps: number; first: Direction };
  const queue: Route[] = [{ ...start, steps: 0, first: "none" }];
  const visited = new Set([key(start)]);
  let escape: Direction | undefined;
  let best = -Infinity;
  let direction: Direction = "none";
  for (const cell of queue) {
    const id = key(cell);
    if (!danger.has(id)) {
      if (!footprint.has(id) && cell.steps <= 5) escape ??= cell.first;
      const pickup = loot.get(id);
      const nearBlock = moves.some(([dx, dy]) => blocks.has(key({ x: cell.x + dx, y: cell.y + dy })));
      const nearest = Math.min(...enemies.map(enemy => distance(cell, enemy)), 100);
      const inRange = nearest <= player.flameRange &&
        enemies.some(enemy => (enemy.x === cell.x || enemy.y === cell.y) &&
          distance(cell, enemy) <= player.flameRange && blast(cell, player.flameRange).has(key(enemy)));
      const score = threatened ? -cell.steps :
        (pickup ? pickup === "poison" ? -15 : 9 : 0) + (nearBlock ? 4 : 0) +
        (inRange ? 8 : 0) - nearest * 0.85 - cell.steps * 0.6;
      if (score > best) { best = score; direction = cell.first; }
      if (threatened) break;
    }
    for (const [dx, dy, heading] of moves) {
      const x = cell.x + dx, y = cell.y + dy, next = key({ x, y });
      if (visited.has(next) || state.map.walls[y]?.[x] !== "." || blocks.has(next) ||
          solid.has(next) || occupied.has(next) || fire.has(next) || (!threatened && danger.has(next))) continue;
      visited.add(next);
      queue.push({ x, y, steps: cell.steps + 1, first: cell.steps ? cell.first : heading });
    }
  }
  const inputs: MatchInput[] = [];
  const playerId = player.id;
  const dx = player.x - start.x - 0.5, dy = player.y - start.y - 0.5;
  // Clear the edge of the last dangerous tile before stopping or turning.
  if (canBomb && escape) {
    // Two bodies can meet off-centre. Stop for the placement tick so the
    // bomb lands on the planned tile, then replan against its actual blast.
    inputs.push({ kind: "bomb", playerId, requestId: "req_" + (state.tick + 1) });
    direction = "none";
  } else if (Math.abs(dx) > 0.14 && direction !== "left" && direction !== "right") direction = dx > 0 ? "left" : "right";
  else if (Math.abs(dy) > 0.14 && direction !== "up" && direction !== "down") direction = dy > 0 ? "up" : "down";
  inputs.push({ kind: "move", playerId, direction, inputSeq: state.tick + 1 });
  return inputs;
}
