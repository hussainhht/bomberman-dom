// Authoritative deterministic game rules for matches.
// Implements the Approved game-rule function contract from INTERFACES.md,
// GAME_RULES.md, and MATCH_SYNC.md:
// - Synchronous, deterministic functions: createMatch, stepMatch, getMatchSnapshot.
// - No ambient clock reads, Math.random(), sockets, DOM, or promises.
// - Pure inputs -> outputs.
// - Fixed 60-step/sec simulation (16.666ms per step).
// - Bomb fuses (3,000ms), flame lifetime (500ms), 5-minute match limit (300,000ms).
// - Pre-explosion terrain snapshot for same-step explosions and chain reactions.
// - In-place recovery with 1,500ms protection, 3 lives, elimination.
// - Seeded destructible blocks and 30% pickup drops with caps and nearest-center tie breaking.
// Provisional extras, requested in addition to those three upgrades:
// poison debuff, one death drop, a cosmetic bomb-capacity skin, and bomb rain.
// Overlapping flames still remove one life. Placed bombs stay on their cell.

import { movePlayer, type Point, type MovementCollision, type Direction } from "./movement-compat.js";
import type {
  AuthoritativePlayerRecord,
  AuthoritativeBombRecord,
  AuthoritativeFlameRecord,
  AuthoritativePickupRecord,
  AuthoritativeOutcomeRecord,
  AuthoritativeTransition,
  AuthoritativeWarningRecord,
} from "../client/arena/match-consumer.js";

export const COLUMNS = 13;
export const ROWS = 11;
export const STEP_INTERVAL_MS = 1000 / 60; // 16.6666... ms
export const BOMB_FUSE_MS = 3000;
export const FLAME_LIFETIME_MS = 500;
export const PROTECTION_DURATION_MS = 1500;
export const MATCH_LIMIT_MS = 300_000; // 5 minutes
export const POISON_DURATION_MS = 4_000;
export const POISON_SPEED_FACTOR = 0.85;
export const RAIN_INTERVAL_MS = 20_000;
export const RAIN_WARNING_MS = 1_500;
export const RAIN_COUNT = 3;
export const BOMB_RAIN_OWNER = "bomb_rain";

export type UpgradeKind = "bomb_capacity" | "flame_range" | "speed";
export type PickupKind = UpgradeKind | "poison";
export type CapacitySkin = "meth" | "fulminated_mercury";

export function speedFromLevel(level: number): number {
  return Math.round(3 * (1 + level * 0.15) * 100) / 100;
}

export function poisonedSpeed(level: number): number {
  return Math.round(speedFromLevel(level) * POISON_SPEED_FACTOR * 100) / 100;
}

export interface PendingDrop {
  blockId: string;
  cell: { x: number; y: number };
  kind: PickupKind;
  skin?: CapacitySkin | undefined;
}

export const CORNER_SPAWNS = [
  { corner: "top-left", col: 1, row: 1 },
  { corner: "bottom-right", col: 11, row: 9 },
  { corner: "top-right", col: 11, row: 1 },
  { corner: "bottom-left", col: 1, row: 9 },
] as const;

export const RESERVED_CORNER_LANES: Record<string, { x: number; y: number }[]> = {
  "top-left": [
    { x: 1, y: 1 }, { x: 2, y: 1 }, { x: 3, y: 1 }, { x: 1, y: 2 }, { x: 1, y: 3 },
  ],
  "top-right": [
    { x: 11, y: 1 }, { x: 10, y: 1 }, { x: 9, y: 1 }, { x: 11, y: 2 }, { x: 11, y: 3 },
  ],
  "bottom-left": [
    { x: 1, y: 9 }, { x: 2, y: 9 }, { x: 3, y: 9 }, { x: 1, y: 8 }, { x: 1, y: 7 },
  ],
  "bottom-right": [
    { x: 11, y: 9 }, { x: 10, y: 9 }, { x: 9, y: 9 }, { x: 11, y: 8 }, { x: 11, y: 7 },
  ],
};

export function isReservedCornerCell(x: number, y: number): boolean {
  for (const cells of Object.values(RESERVED_CORNER_LANES)) {
    if (cells.some((c) => c.x === x && c.y === y)) return true;
  }
  return false;
}

export function isWall(col: number, row: number): boolean {
  if (col <= 0 || col >= COLUMNS - 1 || row <= 0 || row >= ROWS - 1) return true;
  return col % 2 === 0 && row % 2 === 0;
}

export function cellCenter(col: number, row: number): Point {
  return { x: col + 0.5, y: row + 0.5 };
}

export function createStandardWalls(): string[] {
  const walls: string[] = [];
  for (let r = 0; r < ROWS; r++) {
    let rowStr = "";
    for (let c = 0; c < COLUMNS; c++) {
      rowStr += isWall(c, r) ? "#" : ".";
    }
    walls.push(rowStr);
  }
  return walls;
}

export function createPrng(seed: number) {
  let s = seed >>> 0;
  return function next(): number {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface MatchPlayerState extends AuthoritativePlayerRecord {
  characterId: string;
  heldDirection: Direction;
  lastMovementAtMs: number;
}

export interface MatchState {
  matchId: string;
  mapId: string;
  tick: number;
  matchTimeMs: number;
  map: {
    settingId: string;
    columns: number;
    rows: number;
    walls: string[];
    starts: Record<string, { x: number; y: number }>;
  };
  players: Record<string, MatchPlayerState>;
  blocks: Record<string, { id: string; x: number; y: number }>;
  bombs: Record<string, AuthoritativeBombRecord>;
  flames: Record<string, AuthoritativeFlameRecord>;
  pickups: Record<string, AuthoritativePickupRecord>;
  pendingDrops: Record<string, PendingDrop>;
  warnings: Record<string, AuthoritativeWarningRecord>;
  outcome: AuthoritativeOutcomeRecord | null;
  prngState: {
    dropSeed: number;
    bonusSeed: number;
  };
  counters: {
    bomb: number;
    flame: number;
    pickup: number;
    warning: number;
  };
}

export interface CreateMatchOptions {
  matchId: string;
  roster: { id: string; nickname: string; characterId?: string }[];
  mapId?: string;
  blockDensity?: number;
  seeds?: { map?: number; drops?: number };
}

export type MatchInput =
  | { kind: "departure"; playerId: string }
  | { kind: "move"; playerId: string; direction: "up" | "down" | "left" | "right" | "none"; inputSeq: number }
  | { kind: "bomb"; playerId: string; requestId: string };

export type InputResult =
  | { kind: "bomb"; requestId: string; status: "accepted"; data: { matchId: string; bombId: string } }
  | { kind: "bomb"; requestId: string; status: "rejected"; code: string; message: string }
  | { kind: "move"; playerId: string; status: "accepted"; inputSeq: number }
  | { kind: "move"; playerId: string; status: "rejected"; code: string; message: string };

export interface StepMatchResult {
  state: MatchState;
  inputResults: InputResult[];
  transitions: AuthoritativeTransition[];
}

const DEFAULT_CHARACTERS = ["walter_white", "jesse_s1", "mike", "hank", "gus_fring"] as const;

export function characterToAppearance(characterId: string): "walter" | "jesse" | "hank" | "gus" | "mike" {
  if (characterId.startsWith("jesse")) return "jesse";
  if (characterId.startsWith("mike")) return "mike";
  if (characterId.startsWith("hank")) return "hank";
  if (characterId.startsWith("gus")) return "gus";
  return "walter";
}

/**
 * Creates tick-0 authoritative match state.
 */
export function createMatch(options: CreateMatchOptions): MatchState {
  const mapId = options.mapId ?? "super_meth_lab";
  const mapSeed = options.seeds?.map ?? 12345;
  const dropSeed = options.seeds?.drops ?? 67890;
  const bonusSeed = (dropSeed ^ 0xA5A5A5A5) >>> 0;
  const blockDensity = options.blockDensity ?? 0.7;

  const mapPrng = createPrng(mapSeed);
  const walls = createStandardWalls();

  // 1. Assign corner starts
  const starts: Record<string, { x: number; y: number }> = {};
  const players: Record<string, MatchPlayerState> = {};

  options.roster.forEach((p, idx) => {
    const spawn = CORNER_SPAWNS[idx % CORNER_SPAWNS.length]!;
    const charId = p.characterId ?? DEFAULT_CHARACTERS[idx % DEFAULT_CHARACTERS.length]!;
    const appearance = characterToAppearance(charId);
    const center = cellCenter(spawn.col, spawn.row);

    starts[p.id] = { x: spawn.col, y: spawn.row };
    players[p.id] = {
      id: p.id,
      nickname: p.nickname,
      characterId: charId,
      appearance,
      x: center.x,
      y: center.y,
      facing: spawn.row <= 2 ? "down" : "up",
      lives: 3,
      eliminated: false,
      protectedUntilMs: 0,
      bombCapacity: 1,
      placedBombs: 0,
      flameRange: 1,
      speedTilesPerSecond: speedFromLevel(0),
      speedLevel: 0,
      poisonUntilMs: 0,
      collectedUpgrades: [],
      ackSeq: 0,
      heldDirection: "none",
      lastMovementAtMs: 0,
      bombExitAllowances: [],
    };
  });

  // 2. Generate blocks
  const blocks: Record<string, { id: string; x: number; y: number }> = {};
  let blockCounter = 0;

  for (let r = 1; r < ROWS - 1; r++) {
    for (let c = 1; c < COLUMNS - 1; c++) {
      if (isWall(c, r)) continue;
      if (isReservedCornerCell(c, r)) continue;

      if (mapPrng() < blockDensity) {
        blockCounter++;
        const id = `block_${blockCounter}`;
        blocks[id] = { id, x: c, y: r };
      }
    }
  }

  return {
    matchId: options.matchId,
    mapId,
    tick: 0,
    matchTimeMs: 0,
    map: {
      settingId: mapId,
      columns: COLUMNS,
      rows: ROWS,
      walls,
      starts,
    },
    players,
    blocks,
    bombs: {},
    flames: {},
    pickups: {},
    pendingDrops: {},
    warnings: {},
    outcome: null,
    prngState: {
      dropSeed,
      bonusSeed,
    },
    counters: {
      bomb: 0,
      flame: 0,
      pickup: 0,
      warning: 0,
    },
  };
}

/**
 * Advances the simulation by exactly one fixed 1,000/60-ms gameplay step.
 */
export function stepMatch(
  state: MatchState,
  stepData: { tick: number; inputs: MatchInput[] },
): StepMatchResult {
  // If match already ended, ignore inputs and keep state frozen
  if (state.outcome !== null) {
    return { state, inputResults: [], transitions: [] };
  }

  const nextTick = stepData.tick;
  const nextMatchTimeMs = Math.round(nextTick * STEP_INTERVAL_MS);
  const elapsedMs = nextMatchTimeMs - state.matchTimeMs;

  const transitions: AuthoritativeTransition[] = [];
  const inputResults: InputResult[] = [];

  // Clone reactive tables
  const players: Record<string, MatchPlayerState> = {};
  for (const [id, p] of Object.entries(state.players)) {
    players[id] = {
      ...p,
      bombExitAllowances: p.bombExitAllowances ? [...p.bombExitAllowances] : [],
      collectedUpgrades: p.collectedUpgrades ? [...p.collectedUpgrades] : [],
      path: undefined,
    };
  }

  const blocks: Record<string, { id: string; x: number; y: number }> = { ...state.blocks };
  const bombs: Record<string, AuthoritativeBombRecord> = { ...state.bombs };
  let flames: Record<string, AuthoritativeFlameRecord> = { ...state.flames };
  const pickups: Record<string, AuthoritativePickupRecord> = { ...state.pickups };
  const pendingDrops = { ...state.pendingDrops };
  const warnings = { ...state.warnings };
  const counters = { ...state.counters };

  const dropPrng = createPrng(state.prngState.dropSeed + nextTick);
  const bonusPrng = createPrng(state.prngState.bonusSeed + nextTick);

  // 1. Expire ended protection, poison, and flames
  for (const p of Object.values(players)) {
    if ((p.poisonUntilMs ?? 0) > 0 && nextMatchTimeMs >= (p.poisonUntilMs ?? 0)) {
      p.poisonUntilMs = 0;
      p.speedTilesPerSecond = speedFromLevel(p.speedLevel);
    }
  }
  for (const flame of Object.values(flames)) {
    if (nextMatchTimeMs >= flame.endsAtMs) {
      delete flames[flame.id];
    }
  }

  // 2. Apply departures and inputs/movement
  for (const input of stepData.inputs) {
    if (input.kind === "departure") {
      const p = players[input.playerId];
      if (p && !p.eliminated) {
        p.eliminated = true;
        p.lives = 0;
      }
    } else if (input.kind === "move") {
      const p = players[input.playerId];
      if (!p || p.eliminated) {
        inputResults.push({
          kind: "move",
          playerId: input.playerId,
          status: "rejected",
          code: "PLAYER_NOT_ACTIVE",
          message: "Player is eliminated or not in match.",
        });
        continue;
      }

      // Intentions update held control; message frequency never determines speed.
      if (!Number.isSafeInteger(input.inputSeq) || input.inputSeq <= (p.ackSeq ?? 0)) continue;
      p.ackSeq = input.inputSeq;
      p.heldDirection = input.direction;
      p.lastMovementAtMs = state.matchTimeMs;
      if (input.direction !== "none") p.facing = input.direction;

      inputResults.push({
        kind: "move",
        playerId: p.id,
        status: "accepted",
        inputSeq: input.inputSeq,
      });
    }
  }

  // Advance every active player exactly once, even on steps without messages.
  const collision: MovementCollision = {
    mapWidth: COLUMNS,
    mapHeight: ROWS,
    isBlocked: (col, row) => isWall(col, row) || Object.values(blocks).some(b => b.x === col && b.y === row),
    hasBomb: (col, row) => Object.values(bombs).some(b => Math.floor(b.x) === col && Math.floor(b.y) === row),
  };
  for (const p of Object.values(players)) {
    if (p.eliminated) { p.heldDirection = "none"; continue; }
    const expiresAtMs = p.lastMovementAtMs + 500;
    const movementMs = Math.max(0, Math.min(elapsedMs, expiresAtMs - state.matchTimeMs));
    const result = movePlayer({
      movement: { x: p.x, y: p.y, bombExitAllowances: p.bombExitAllowances ?? [] },
      direction: p.heldDirection,
      speed: p.speedTilesPerSecond,
      elapsedMs: movementMs,
      collision,
    });
    p.x = result.movement.x;
    p.y = result.movement.y;
    p.bombExitAllowances = [...(result.movement.bombExitAllowances ?? [])];
    p.path = result.path;
    if (nextMatchTimeMs >= expiresAtMs) p.heldDirection = "none";
  }

  // Bomb placement uses the position after this step's movement.
  for (const input of stepData.inputs) {
    if (input.kind === "bomb") {
      const p = players[input.playerId];
      if (!p || p.eliminated) {
        inputResults.push({
          kind: "bomb",
          requestId: input.requestId,
          status: "rejected",
          code: "PLAYER_NOT_ACTIVE",
          message: "Player is not active.",
        });
        continue;
      }

      if (p.placedBombs >= p.bombCapacity) {
        inputResults.push({
          kind: "bomb",
          requestId: input.requestId,
          status: "rejected",
          code: "BOMB_CAPACITY_REACHED",
          message: "Maximum simultaneous bomb capacity reached.",
        });
        continue;
      }

      const bombCellX = Math.floor(p.x);
      const bombCellY = Math.floor(p.y);

      if (isWall(bombCellX, bombCellY) || Object.values(blocks).some((b) => b.x === bombCellX && b.y === bombCellY)) {
        inputResults.push({
          kind: "bomb",
          requestId: input.requestId,
          status: "rejected",
          code: "BOMB_CELL_BLOCKED",
          message: "Cannot place bomb inside obstacle.",
        });
        continue;
      }

      if (
        Object.values(bombs).some((b) => Math.floor(b.x) === bombCellX && Math.floor(b.y) === bombCellY) ||
        Object.values(warnings).some((w) => w.x === bombCellX && w.y === bombCellY)
      ) {
        inputResults.push({
          kind: "bomb",
          requestId: input.requestId,
          status: "rejected",
          code: "BOMB_CELL_BLOCKED",
          message: "Bomb already placed at this cell.",
        });
        continue;
      }

      // Valid placement
      counters.bomb++;
      const bombId = `bomb_${counters.bomb}`;
      const poisoned = (p.poisonUntilMs ?? 0) > nextMatchTimeMs;
      bombs[bombId] = {
        id: bombId,
        ownerPlayerId: p.id,
        x: bombCellX,
        y: bombCellY,
        placedAtMs: nextMatchTimeMs,
        explodeAtMs: nextMatchTimeMs + BOMB_FUSE_MS,
        range: poisoned ? Math.max(1, p.flameRange - 1) : p.flameRange,
        stationary: true,
        source: "player",
      };

      p.placedBombs++;

      // Grant bomb exit allowance to overlapping players
      for (const other of Object.values(players)) {
        if (Math.abs(other.x - (bombCellX + 0.5)) < 0.85 && Math.abs(other.y - (bombCellY + 0.5)) < 0.85) {
          if (!other.bombExitAllowances) other.bombExitAllowances = [];
          if (!other.bombExitAllowances.includes(`${bombCellX},${bombCellY}`)) {
            other.bombExitAllowances.push(`${bombCellX},${bombCellY}`);
          }
        }
      }

      inputResults.push({
        kind: "bomb",
        requestId: input.requestId,
        status: "accepted",
        data: {
          matchId: state.matchId,
          bombId,
        },
      });
    }
  }

  // Due bomb-rain warnings become stationary bombs and explode in this step.
  for (const warning of Object.values(warnings)) {
    if (nextMatchTimeMs < warning.detonateAtMs) continue;
    delete warnings[warning.id];
    const occupied = Object.values(bombs).some((b) => Math.floor(b.x) === warning.x && Math.floor(b.y) === warning.y);
    if (occupied || isWall(warning.x, warning.y) || Object.values(blocks).some((b) => b.x === warning.x && b.y === warning.y)) {
      continue;
    }
    counters.bomb++;
    const bombId = `bomb_${counters.bomb}`;
    bombs[bombId] = {
      id: bombId,
      ownerPlayerId: BOMB_RAIN_OWNER,
      x: warning.x,
      y: warning.y,
      placedAtMs: nextMatchTimeMs,
      explodeAtMs: nextMatchTimeMs,
      range: 1,
      stationary: true,
      source: "rain",
    };
    for (const other of Object.values(players)) {
      if (Math.abs(other.x - (warning.x + 0.5)) < 0.85 && Math.abs(other.y - (warning.y + 0.5)) < 0.85) {
        if (!other.bombExitAllowances) other.bombExitAllowances = [];
        if (!other.bombExitAllowances.includes(bombId)) other.bombExitAllowances.push(bombId);
      }
    }
  }

  // 3. Calculate due bombs and chain reactions using pre-explosion terrain snapshot
  const initialBombsSnapshot = { ...bombs };
  const initialBlocksSnapshot = { ...blocks };

  const detonatingBombIds = new Set<string>();
  const bombQueue: string[] = [];

  // Due bombs by fuse
  for (const b of Object.values(initialBombsSnapshot)) {
    if (nextMatchTimeMs >= b.explodeAtMs) {
      detonatingBombIds.add(b.id);
      bombQueue.push(b.id);
    }
  }

  // Check bombs in active flames
  for (const b of Object.values(initialBombsSnapshot)) {
    if (!detonatingBombIds.has(b.id)) {
      const inFlame = Object.values(flames).some((f) =>
        f.cells.some((c) => c.x === Math.floor(b.x) && c.y === Math.floor(b.y)),
      );
      if (inFlame) {
        detonatingBombIds.add(b.id);
        bombQueue.push(b.id);
      }
    }
  }

  const destroyedBlockIds = new Set<string>();
  const newFlameCells: { x: number; y: number }[] = [];

  while (bombQueue.length > 0) {
    const bombId = bombQueue.shift()!;
    const bomb = initialBombsSnapshot[bombId]!;

    // Free capacity for a player's bomb. Rain bombs have no owner capacity.
    const owner = players[bomb.ownerPlayerId];
    if (owner && bomb.ownerPlayerId !== BOMB_RAIN_OWNER) {
      owner.placedBombs = Math.max(0, owner.placedBombs - 1);
    }
    delete bombs[bombId];

    const bx = Math.floor(bomb.x);
    const by = Math.floor(bomb.y);
    const thisBombFlameCells: { x: number; y: number }[] = [{ x: bx, y: by }];

    // 4 cardinal directions
    const dirs = [
      { dx: 0, dy: -1 },
      { dx: 0, dy: 1 },
      { dx: -1, dy: 0 },
      { dx: 1, dy: 0 },
    ];

    for (const d of dirs) {
      for (let dist = 1; dist <= bomb.range; dist++) {
        const cx = bx + d.dx * dist;
        const cy = by + d.dy * dist;

        if (isWall(cx, cy)) {
          break; // Wall stops ray
        }

        // Bomb cell stops ray and triggers chain
        const hitBomb = Object.values(initialBombsSnapshot).find(
          (otherB) => Math.floor(otherB.x) === cx && Math.floor(otherB.y) === cy,
        );
        if (hitBomb) {
          thisBombFlameCells.push({ x: cx, y: cy });
          if (!detonatingBombIds.has(hitBomb.id)) {
            detonatingBombIds.add(hitBomb.id);
            bombQueue.push(hitBomb.id);
          }
          break; // Bomb stops ray
        }

        // Intact block stops ray, gets destroyed
        const hitBlock = Object.values(initialBlocksSnapshot).find(
          (blk) => blk.x === cx && blk.y === cy,
        );
        if (hitBlock) {
          thisBombFlameCells.push({ x: cx, y: cy });
          if (!destroyedBlockIds.has(hitBlock.id)) {
            destroyedBlockIds.add(hitBlock.id);
          }
          break; // Block stops ray
        }

        thisBombFlameCells.push({ x: cx, y: cy });
      }
    }

    counters.flame++;
    const flameId = `flame_${counters.flame}`;
    flames[flameId] = {
      id: flameId,
      cells: thisBombFlameCells,
      startedAtMs: nextMatchTimeMs,
      endsAtMs: nextMatchTimeMs + FLAME_LIFETIME_MS,
    };

    transitions.push({
      kind: "detonation",
      matchTimeMs: nextMatchTimeMs,
      bombId,
      flameCells: thisBombFlameCells,
    });

    for (const cell of thisBombFlameCells) {
      newFlameCells.push(cell);
    }
  }

  // Remove destroyed blocks and roll for pickup drops
  for (const blkId of Array.from(destroyedBlockIds).sort()) {
    const blk = blocks[blkId];
    if (blk) {
      delete blocks[blkId];
      transitions.push({
        kind: "block_destroyed",
        matchTimeMs: nextMatchTimeMs,
        blockId: blkId,
      });

      // 30% drop chance per destroyed block. The three standard kinds stay equal.
      // A block that drops nothing can still hide a poison item.
      if (dropPrng() < 0.3) {
        const roll = dropPrng();
        const kind: UpgradeKind = roll < 0.333 ? "bomb_capacity" : roll < 0.666 ? "flame_range" : "speed";
        pendingDrops[blkId] = {
          blockId: blkId,
          cell: { x: blk.x, y: blk.y },
          kind,
          skin: kind === "bomb_capacity" && bonusPrng() < 0.5 ? "fulminated_mercury" : kind === "bomb_capacity" ? "meth" : undefined,
        };
      } else if (bonusPrng() < 0.12) {
        pendingDrops[blkId] = {
          blockId: blkId,
          cell: { x: blk.x, y: blk.y },
          kind: "poison",
        };
      }
    }
  }

  // 4. Resolve player damage
  const allActiveFlameCells: { x: number; y: number }[] = [];
  for (const f of Object.values(flames)) {
    for (const c of f.cells) {
      allActiveFlameCells.push(c);
    }
  }

  const eliminatedNow: string[] = [];
  for (const p of Object.values(players)) {
    if (p.eliminated) continue;

    // Check if player touched flame cell (at current pos or traversed path)
    const pointsToCheck: Point[] = [{ x: p.x, y: p.y }];
    if (p.path) {
      pointsToCheck.push(...p.path);
    }

    const touchesFlame = pointsToCheck.some((pt) =>
      allActiveFlameCells.some((fc) => Math.abs(pt.x - (fc.x + 0.5)) < 0.65 && Math.abs(pt.y - (fc.y + 0.5)) < 0.65),
    );

    if (touchesFlame) {
      if (nextMatchTimeMs >= p.protectedUntilMs) {
        p.lives = Math.max(0, p.lives - 1);
        p.protectedUntilMs = nextMatchTimeMs + PROTECTION_DURATION_MS;
        if (p.lives <= 0) {
          p.eliminated = true;
          p.lives = 0;
          eliminatedNow.push(p.id);
        }
      }
    }
  }

  for (const playerId of eliminatedNow.sort()) {
    const fallen = players[playerId];
    if (!fallen) continue;
    const bag = fallen.collectedUpgrades ?? [];
    if (bag.length === 0) continue;
    const index = Math.floor(bonusPrng() * bag.length);
    const kind = bag[index];
    if (!kind) continue;
    bag.splice(index, 1);
    fallen.collectedUpgrades = bag;
    if (kind === "bomb_capacity") fallen.bombCapacity = Math.max(1, fallen.bombCapacity - 1);
    else if (kind === "flame_range") fallen.flameRange = Math.max(1, fallen.flameRange - 1);
    else {
      fallen.speedLevel = Math.max(0, fallen.speedLevel - 1);
      fallen.speedTilesPerSecond = (fallen.poisonUntilMs ?? 0) > nextMatchTimeMs
        ? poisonedSpeed(fallen.speedLevel)
        : speedFromLevel(fallen.speedLevel);
    }
    const cell = { x: Math.floor(fallen.x), y: Math.floor(fallen.y) };
    if (isWall(cell.x, cell.y)) continue;
    const dropId = `death_${playerId}`;
    if (pendingDrops[dropId] || Object.values(pendingDrops).some((drop) => drop.cell.x === cell.x && drop.cell.y === cell.y)) continue;
    pendingDrops[dropId] = {
      blockId: dropId,
      cell,
      kind,
      skin: kind === "bomb_capacity" ? (bonusPrng() < 0.5 ? "fulminated_mercury" : "meth") : undefined,
    };
  }

  // 5. Burn pickups touching flames & reveal pending drops where flames are clear
  for (const [pickupId, pickup] of Object.entries(pickups)) {
    const isBurned = allActiveFlameCells.some((c) => c.x === pickup.x && c.y === pickup.y);
    if (isBurned) {
      delete pickups[pickupId];
    }
  }

  for (const [dropKey, drop] of Object.entries(pendingDrops)) {
    const isCoveredByFlame = allActiveFlameCells.some(
      (c) => c.x === drop.cell.x && c.y === drop.cell.y,
    );
    if (!isCoveredByFlame) {
      delete pendingDrops[dropKey];
      counters.pickup++;
      const pickupId = `pickup_${counters.pickup}`;
      pickups[pickupId] = {
        id: pickupId,
        x: drop.cell.x,
        y: drop.cell.y,
        kind: drop.kind,
        ...(drop.skin ? { skin: drop.skin } : {}),
      };
      transitions.push({
        kind: "pickup_spawned",
        matchTimeMs: nextMatchTimeMs,
        pickupId,
      });
    }
  }

  // 6. Resolve pickup collection
  for (const [pickupId, pickup] of Object.entries(pickups)) {
    const candidates = Object.values(players).filter(
      (p) => !p.eliminated && Math.abs(p.x - (pickup.x + 0.5)) < 0.7 && Math.abs(p.y - (pickup.y + 0.5)) < 0.7,
    );

    if (candidates.length > 0) {
      // Pick nearest to cell center, tie break by player ID
      const targetCenter = { x: pickup.x + 0.5, y: pickup.y + 0.5 };
      candidates.sort((a, b) => {
        const distA = Math.hypot(a.x - targetCenter.x, a.y - targetCenter.y);
        const distB = Math.hypot(b.x - targetCenter.x, b.y - targetCenter.y);
        if (Math.abs(distA - distB) > 0.001) return distA - distB;
        return a.id.localeCompare(b.id);
      });

      const collector = candidates[0]!;
      const gained = applyPickup(collector, pickup, nextMatchTimeMs);
      if (gained) {
        collector.collectedUpgrades = [...(collector.collectedUpgrades ?? []), gained];
      }

      delete pickups[pickupId];
      transitions.push({
        kind: "pickup_collected",
        matchTimeMs: nextMatchTimeMs,
        pickupId,
      });
    }
  }

  // 7. Evaluate outcome
  let outcome: AuthoritativeOutcomeRecord | null = null;
  const livingPlayers = Object.values(players).filter((p) => !p.eliminated);

  if (livingPlayers.length === 1 && Object.keys(players).length > 1) {
    outcome = {
      kind: "winner",
      winnerPlayerId: livingPlayers[0]!.id,
      reason: "last_player_standing",
      endedAtMatchTimeMs: nextMatchTimeMs,
    };
  } else if (livingPlayers.length === 0) {
    outcome = {
      kind: "draw",
      winnerPlayerId: null,
      reason: "no_survivors",
      endedAtMatchTimeMs: nextMatchTimeMs,
    };
  } else if (nextMatchTimeMs >= MATCH_LIMIT_MS) {
    if (livingPlayers.length === 1) {
      outcome = {
        kind: "winner",
        winnerPlayerId: livingPlayers[0]!.id,
        reason: "last_player_standing",
        endedAtMatchTimeMs: nextMatchTimeMs,
      };
    } else if (livingPlayers.length === 0) {
      outcome = {
        kind: "draw",
        winnerPlayerId: null,
        reason: "no_survivors",
        endedAtMatchTimeMs: nextMatchTimeMs,
      };
    } else {
      outcome = {
        kind: "draw",
        winnerPlayerId: null,
        reason: "time_limit",
        endedAtMatchTimeMs: nextMatchTimeMs,
      };
    }
  }

  if (
    outcome === null &&
    nextTick === state.tick + 1 &&
    Math.floor(nextMatchTimeMs / RAIN_INTERVAL_MS) > Math.floor(state.matchTimeMs / RAIN_INTERVAL_MS)
  ) {
    const openCells: { x: number; y: number }[] = [];
    for (let y = 1; y < ROWS - 1; y++) {
      for (let x = 1; x < COLUMNS - 1; x++) {
        if (isWall(x, y) || isReservedCornerCell(x, y)) continue;
        if (Object.values(blocks).some((block) => block.x === x && block.y === y)) continue;
        if (Object.values(bombs).some((bomb) => Math.floor(bomb.x) === x && Math.floor(bomb.y) === y)) continue;
        if (Object.values(warnings).some((warning) => warning.x === x && warning.y === y)) continue;
        if (Object.values(players).some((player) => !player.eliminated && Math.floor(player.x) === x && Math.floor(player.y) === y)) continue;
        openCells.push({ x, y });
      }
    }
    for (let i = openCells.length - 1; i > 0; i--) {
      const j = Math.floor(bonusPrng() * (i + 1));
      const swap = openCells[i]!;
      openCells[i] = openCells[j]!;
      openCells[j] = swap;
    }
    for (const cell of openCells.slice(0, RAIN_COUNT)) {
      counters.warning++;
      const warningId = `warn_${counters.warning}`;
      warnings[warningId] = {
        id: warningId,
        x: cell.x,
        y: cell.y,
        warnAtMs: nextMatchTimeMs,
        detonateAtMs: nextMatchTimeMs + RAIN_WARNING_MS,
      };
    }
  }

  const nextState: MatchState = {
    ...state,
    tick: nextTick,
    matchTimeMs: nextMatchTimeMs,
    players,
    blocks,
    bombs,
    flames,
    pickups,
    pendingDrops,
    warnings,
    outcome,
    prngState: {
      dropSeed: state.prngState.dropSeed + 1,
      bonusSeed: state.prngState.bonusSeed + 1,
    },
    counters,
  };

  return {
    state: nextState,
    inputResults,
    transitions,
  };
}

/**
 * Produces serializable display state snapshot at its completed tick/time.
 */
export function getMatchSnapshot(state: MatchState) {
  const blocksMap: Record<string, { x: number; y: number }> = {};
  for (const [id, blk] of Object.entries(state.blocks)) {
    blocksMap[id] = { x: blk.x, y: blk.y };
  }

  return {
    players: Object.fromEntries(Object.entries(state.players).map(([id, player]) => {
      const { heldDirection, lastMovementAtMs, ...display } = player;
      return [id, display];
    })),
    blocks: blocksMap,
    bombs: state.bombs,
    flames: state.flames,
    powerups: state.pickups,
    warnings: state.warnings,
    outcome: state.outcome,
  };
}

function applyPickup(
  collector: MatchPlayerState,
  pickup: AuthoritativePickupRecord,
  matchTimeMs: number,
): UpgradeKind | null {
  if (pickup.kind === "bomb_capacity") {
    const before = collector.bombCapacity;
    collector.bombCapacity = Math.min(5, collector.bombCapacity + 1);
    return collector.bombCapacity > before ? "bomb_capacity" : null;
  }
  if (pickup.kind === "flame_range") {
    const before = collector.flameRange;
    collector.flameRange = Math.min(6, collector.flameRange + 1);
    return collector.flameRange > before ? "flame_range" : null;
  }
  if (pickup.kind === "speed") {
    const before = collector.speedLevel;
    collector.speedLevel = Math.min(4, collector.speedLevel + 1);
    const poisoned = (collector.poisonUntilMs ?? 0) > matchTimeMs;
    collector.speedTilesPerSecond = poisoned ? poisonedSpeed(collector.speedLevel) : speedFromLevel(collector.speedLevel);
    return collector.speedLevel > before ? "speed" : null;
  }
  collector.poisonUntilMs = matchTimeMs + POISON_DURATION_MS;
  collector.speedTilesPerSecond = poisonedSpeed(collector.speedLevel);
  return null;
}
