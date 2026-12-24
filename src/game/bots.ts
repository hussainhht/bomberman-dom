import type { MatchInput, MatchPlayerState, MatchState } from "./match.js";
import type { Direction } from "./movement.js";
import { abilityForCharacter, ABILITY_TUNING } from "../shared/abilities.js";
import type { BotDifficulty } from "../shared/bots.js";

const moves = [
  [1, 0, "right"], [0, 1, "down"], [-1, 0, "left"], [0, -1, "up"],
] as const;
type Cell = { x: number; y: number };
const tile = (p: Cell) => ({ x: Math.floor(p.x), y: Math.floor(p.y) });
const key = ({ x, y }: Cell) => Math.floor(y) * 100 + Math.floor(x);
const distance = (a: Cell, b: Cell) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

/** How long before the blast an easy bot notices somebody else's bomb. */
const EASY_NOTICE_MS = 1_500;

/** A repeatable choice from 0 to 1 that changes every `ticks`. Bots never use ambient randomness. */
function mood(state: MatchState, player: MatchPlayerState, ticks: number, salt: number): number {
  let hash = Math.imul(Math.floor(state.tick / ticks) + salt, 0x9e3779b1) ^ salt;
  for (let i = 0; i < player.id.length; i++) hash = Math.imul(hash ^ player.id.charCodeAt(i), 0x01000193);
  hash ^= hash >>> 15;
  return ((Math.imul(hash, 0x85ebca6b) >>> 8) & 0xffff) / 0x10000;
}

// Plan from visible terrain only. All movement, contact and damage still go through stepMatch.
export function botInputs(state: MatchState, player: MatchPlayerState, difficulty: BotDifficulty = "hard"): MatchInput[] {
  if (player.eliminated || state.tick % 4 !== 0) return [];
  const easy = difficulty === "easy";
  const start = tile(player);
  const blocks = new Set(Object.values(state.blocks).map(key));
  const bombs = Object.values(state.bombs);
  const solid = new Set(bombs.map(key));
  const enemies = Object.values(state.players).filter(p => p !== player && !p.eliminated).map(tile);
  const occupied = new Set(enemies.map(key));
  const loot = new Map(Object.values(state.pickups).map(p => [key(p), p.kind]));
  const fire = new Set(Object.values(state.flames).flatMap(f => f.cells.map(key)));
  const danger = new Set(fire);
  function blast(origin: Cell, range: number, pierce = 0) {
    const cells = new Set([key(origin)]);
    for (const [dx, dy] of moves) {
      let through = pierce;
      for (let i = 1; i <= range; i++) {
        const x = Math.floor(origin.x) + dx * i, y = Math.floor(origin.y) + dy * i;
        if (state.map.walls[y]?.[x] !== ".") break;
        const id = key({ x, y });
        cells.add(id);
        if (blocks.has(id) && through-- <= 0) break;
      }
    }
    return cells;
  }
  for (const b of [...bombs, ...Object.values(state.warnings)]) {
    if (easy && !("ownerPlayerId" in b && b.ownerPlayerId === player.id) &&
      ("explodeAtMs" in b ? b.explodeAtMs : b.detonateAtMs) - state.matchTimeMs > EASY_NOTICE_MS) continue;
    for (const id of blast(b, "range" in b ? b.range : 1, "variant" in b && b.variant === "blowout" ? 1 : 0)) danger.add(id);
  }

  const threatened = danger.has(key(start));
  const surging = (player.ability?.surgeUntilMs ?? 0) > state.matchTimeMs;
  const footprint = blast(start, player.flameRange + (surging ? ABILITY_TUNING.blowoutRangeBonus : 0), surging ? 1 : 0);
  const target = [...footprint].some(id => blocks.has(id) || occupied.has(id));
  const canBomb = !threatened && target && player.placedBombs < player.bombCapacity &&
    (!easy || mood(state, player, 90, 1) < 0.3);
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
        (easy ? 0 : (inRange ? 8 : 0) - nearest * 0.85) - cell.steps * 0.6 +
        // Without prey an easy bot drifts toward a corner it fancies for a while.
        (easy ? mood(state, player, 240, cell.x * 31 + cell.y) * 3 : 0);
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
  if (!easy && wantsAbility(state, player, { threatened, bombing: canBomb && escape !== undefined, blast })) {
    inputs.push({ kind: "ability", playerId, requestId: "req_" + (state.tick + 1) });
  }
  const dx = player.x - start.x - 0.5, dy = player.y - start.y - 0.5;
  // Clear the edge of the last dangerous tile before stopping or turning.
  if (canBomb && escape) {
    // Two bodies can meet off-centre. Stop for the placement tick so the
    // bomb lands on the planned tile, then replan against its actual blast.
    inputs.push({ kind: "bomb", playerId, requestId: "req_" + (state.tick + 1) });
    direction = "none";
  } else if (Math.abs(dx) > 0.14 && direction !== "left" && direction !== "right") direction = dx > 0 ? "left" : "right";
  else if (Math.abs(dy) > 0.14 && direction !== "up" && direction !== "down") direction = dy > 0 ? "up" : "down";
  // It also stops to look around now and then, when nothing is about to burn.
  if (easy && !threatened && Math.abs(dx) <= 0.14 && Math.abs(dy) <= 0.14 && mood(state, player, 45, 7) < 0.3) direction = "none";
  inputs.push({ kind: "move", playerId, direction, inputSeq: Math.max(state.tick, player.ackSeq ?? 0) + 1 });
  return inputs;
}

interface Situation {
  threatened: boolean;
  /** Placing a bomb here is useful and leaves a way out. */
  bombing: boolean;
  blast(origin: Cell, range: number): Set<number>;
}

// Bots press the same key as people, with the same cooldowns and refusals.
function wantsAbility(state: MatchState, player: MatchPlayerState, { threatened, bombing, blast }: Situation): boolean {
  const ability = player.ability;
  if (!ability) return false;
  const now = state.matchTimeMs;
  const reach = (other: Cell) => Math.hypot(other.x - player.x, other.y - player.y);
  const rivals = Object.values(state.players).filter(other => other.id !== player.id && !other.eliminated);
  const armed = ability.armedBombId ? state.bombs[ability.armedBombId] : undefined;
  if (armed) {
    const flames = blast(armed, armed.range);
    return !flames.has(key(tile(player))) && rivals.some(rival => flames.has(key(tile(rival))));
  }
  if (ability.usesLeft === 0 || now < ability.readyAtMs) return false;
  // Nobody presses the instant a dial fills, except to get out of trouble.
  if (!threatened && (state.tick / 4 + player.id.charCodeAt(0)) % 16 !== 0) return false;
  const nearest = Math.min(...rivals.map(reach), Infinity);
  switch (abilityForCharacter(player.characterId).id) {
    case "remote_reaction": return bombing && nearest <= 5;
    case "full_send": return threatened;
    case "quiet_cleanup": return threatened && Object.values(state.bombs).some(bomb =>
      bomb.explodeAtMs - now < 1_400 && reach({ x: bomb.x + 0.5, y: bomb.y + 0.5 }) <= ABILITY_TUNING.defuseRadius);
    case "search_warrant": return Object.values(state.blocks).filter(block =>
      reach({ x: block.x + 0.5, y: block.y + 0.5 }) <= ABILITY_TUNING.warrantRadius).length >= 4;
    case "house_special": return !threatened && nearest <= 4;
    case "fine_print": return !threatened;
    case "blowout": return bombing && nearest <= player.flameRange + 4;
    case "frozen_assets": return rivals.some(rival => reach(rival) <= ABILITY_TUNING.slowRadius
      && rival.protectedUntilMs <= now && (rival.ability?.slowImmuneUntilMs ?? 0) <= now);
  }
}
