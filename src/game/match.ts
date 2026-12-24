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
// - Seeded destructible blocks, player-count drop rates, weighted pickups, and nearest-center tie breaking.
// - Four finalized pickup identities; bomb rain remains a separate provisional extra.
// Overlapping flames still remove one life. Placed bombs stay on their cell.

import { movePlayers, type Point, type MovementCollision, type MovePlayerParams, type Direction } from "./movement-compat.js";
import { bodyOverlapsCell, headingsOf, occupiedCell, occupiesCell, travelFacing } from "./movement.js";
import { MOVEMENT_INPUT_EXPIRY_MS } from "./movementSnapshot.js";
import { type MapSize } from "../shared/constants.js";
import type {
  AuthoritativePlayerRecord,
  AuthoritativeBombRecord,
  AuthoritativeFlameRecord,
  AuthoritativePickupRecord,
  AuthoritativeOutcomeRecord,
  AuthoritativeTransition,
  AuthoritativeWarningRecord,
} from "../client/arena/match-consumer.js";
import { abilitySpeedFactor, clearEvidence, initialAbilityState, smokeOut, useAbility, type AbilityBoard, type AbilityRejection } from "./abilities.js";
import { ABILITY_TUNING, type AbilityEffectRecord } from "../shared/abilities.js";
import { DEFAULT_GAME_MODE, type GameMode } from "../shared/game-mode.js";
import { emptyMatchStats, rankStandings, type PlayerMatchStats } from "../shared/standings.js";

export const COLUMNS = 13;
export const ROWS = 11;
export const STEP_INTERVAL_MS = 1000 / 60; // 16.6666... ms
export const BOMB_FUSE_MS = 3000;
export const FLAME_LIFETIME_MS = 500;
export const PROTECTION_DURATION_MS = 1500;
export const MATCH_LIMIT_MS = 300_000; // 5 minutes
export const STARTING_LIVES = 3;
export const POISON_DURATION_MS = 4_000;
export const POISON_SPEED_FACTOR = 0.8;
export const BOMB_CAPACITY_MAX = 4;
export const FLAME_RANGE_MAX = 5;
export const SPEED_LEVEL_MAX = 2;
export const RAIN_INTERVAL_MS = 20_000;
export const RAIN_WARNING_MS = 1_500;
export const RAIN_COUNT = 3;
export const BOMB_RAIN_OWNER = "bomb_rain";

export type UpgradeKind = "bomb_capacity" | "flame_range" | "speed";
export type PickupKind = UpgradeKind | "poison";
export type CapacitySkin = "meth" | "fulminated_mercury";

const DROP_WEIGHTS: readonly { kind: PickupKind; weight: number }[] = [
  { kind: "bomb_capacity", weight: 30 },
  { kind: "flame_range", weight: 30 },
  { kind: "speed", weight: 20 },
  { kind: "poison", weight: 20 },
];

export function dropChanceForPlayerCount(count: number): number {
  return count === 2 ? 0.2 : count === 3 ? 0.25 : 0.3;
}

export function chooseDropKind(players: Record<string, MatchPlayerState>, roll: number): PickupKind {
  const living = Object.values(players).filter((player) => !player.eliminated);
  const eligible = DROP_WEIGHTS.filter(({ kind }) => kind === "poison" || living.some((player) =>
    kind === "bomb_capacity" ? player.bombCapacity < BOMB_CAPACITY_MAX
      : kind === "flame_range" ? player.flameRange < FLAME_RANGE_MAX
        : player.speedLevel < SPEED_LEVEL_MAX));
  const total = eligible.reduce((sum, entry) => sum + entry.weight, 0);
  let position = roll * total;
  for (const entry of eligible) {
    position -= entry.weight;
    if (position < 0) return entry.kind;
  }
  return eligible[eligible.length - 1]!.kind;
}

export function speedFromLevel(level: number): number {
  return Math.round(3 * (1 + level * 0.15) * 100) / 100;
}

export function poisonedSpeed(level: number): number {
  return Math.round(speedFromLevel(level) * POISON_SPEED_FACTOR * 100) / 100;
}

/** One place decides walking speed, so poison and abilities always combine the same way. */
export function currentSpeed(player: MatchPlayerState, matchTimeMs: number): number {
  const base = (player.poisonUntilMs ?? 0) > matchTimeMs ? poisonedSpeed(player.speedLevel) : speedFromLevel(player.speedLevel);
  const factor = abilitySpeedFactor(player, matchTimeMs);
  return factor === 1 ? base : Math.round(base * factor * 100) / 100;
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

export function cornerSpawns(columns: number, rows: number) {
  return [
    { corner: "top-left", col: 1, row: 1 },
    { corner: "bottom-right", col: columns - 2, row: rows - 2 },
    { corner: "top-right", col: columns - 2, row: 1 },
    { corner: "bottom-left", col: 1, row: rows - 2 },
  ] as const;
}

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

export function isReservedCornerCellForMap(x: number, y: number, columns: number, rows: number): boolean {
  return cornerSpawns(columns, rows).some(({ col, row }) =>
    (x === col && y === row) ||
    (y === row && (x === col + (col === 1 ? 1 : -1) || x === col + (col === 1 ? 2 : -2))) ||
    (x === col && (y === row + (row === 1 ? 1 : -1) || y === row + (row === 1 ? 2 : -2))));
}

export function isWall(col: number, row: number, columns = COLUMNS, rows = ROWS): boolean {
  if (col <= 0 || col >= columns - 1 || row <= 0 || row >= rows - 1) return true;
  return col % 2 === 0 && row % 2 === 0;
}

export function cellCenter(col: number, row: number): Point {
  return { x: col + 0.5, y: row + 0.5 };
}

export function createStandardWalls(columns = COLUMNS, rows = ROWS): string[] {
  const walls: string[] = [];
  for (let r = 0; r < rows; r++) {
    let rowStr = "";
    for (let c = 0; c < columns; c++) {
      rowStr += isWall(c, r, columns, rows) ? "#" : ".";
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
  movementExpiresAtServerTimeMs?: number | undefined;
}

export interface MatchState {
  matchId: string;
  gameMode: GameMode;
  mapId: string;
  tick: number;
  matchTimeMs: number;
  matchStartPlayerCount: number;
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
  /** Seats no person plays, including those a bot took over. Never published. */
  bots: readonly string[];
  /** Counts for the final ranking, and who lit each flame. Published only with the outcome. */
  stats: Record<string, PlayerMatchStats>;
  flameOwners: Record<string, string>;
  // Bad Blood only. Fakes and unopened crate contents stay on the server.
  effects: Record<string, AbilityEffectRecord>;
  decoys: Record<string, true>;
  hiddenDrops: Record<string, { kind: PickupKind }>;
  prngState: {
    dropSeed: number;
    bonusSeed: number;
  };
  counters: {
    bomb: number;
    flame: number;
    pickup: number;
    warning: number;
    effect: number;
  };
}

export interface CreateMatchOptions {
  matchId: string;
  gameMode?: GameMode;
  roster: { id: string; nickname: string; characterId?: string; bot?: boolean }[];
  mapId?: string;
  mapSize?: MapSize;
  blockDensity?: number;
  seeds?: { map?: number; drops?: number };
}

export type MatchInput =
  | { kind: "departure"; playerId: string }
  | { kind: "move"; playerId: string; direction: Direction; inputSeq: number; expiresAtServerTimeMs?: number }
  | { kind: "bomb"; playerId: string; requestId: string }
  | { kind: "ability"; playerId: string; requestId: string };

export type InputResult =
  | { kind: "bomb"; playerId: string; requestId: string; status: "accepted"; data: { matchId: string; bombId: string } }
  | { kind: "bomb"; playerId: string; requestId: string; status: "rejected"; code: string; message: string }
  | { kind: "ability"; playerId: string; requestId: string; status: "accepted"; data: { matchId: string; fakeBombId?: string } }
  | { kind: "ability"; playerId: string; requestId: string; status: "rejected"; code: AbilityRejection; message: string }
  | { kind: "move"; playerId: string; status: "accepted"; inputSeq: number }
  | { kind: "move"; playerId: string; status: "rejected"; code: string; message: string };

type MovementInterval = {
  startMs: number;
  endMs: number;
  // Clear stale control before draining past intervals after a catch-up delay.
  catchUpNowMs?: number;
};

export interface StepMatchResult {
  state: MatchState;
  inputResults: InputResult[];
  transitions: AuthoritativeTransition[];
  important: boolean;
}

function forfeitPlayer(player: MatchPlayerState | undefined, stats: MatchState["stats"], matchTimeMs: number): boolean {
  if (!player || player.eliminated) return false;
  player.eliminated = true;
  player.lives = 0;
  stats[player.id] = { ...(stats[player.id] ?? emptyMatchStats()), eliminatedAtMs: matchTimeMs, departed: true };
  return true;
}

/** Every finished match has exactly one winner: whoever the ranking puts first. */
function settleOutcome(reason: AuthoritativeOutcomeRecord["reason"] | null, players: MatchState["players"],
  stats: MatchState["stats"], matchTimeMs: number): AuthoritativeOutcomeRecord | null {
  if (!reason) return null;
  const standings = rankStandings(Object.values(players).map(player => ({
    playerId: player.id, nickname: player.nickname, characterId: player.characterId, livesLeft: player.lives,
    stats: stats[player.id] ?? emptyMatchStats(),
  })), matchTimeMs);
  const winner = standings[0];
  return { kind: winner ? "winner" : "draw", winnerPlayerId: winner?.playerId ?? null, reason, endedAtMatchTimeMs: matchTimeMs, standings };
}

function finishReason(players: MatchState["players"], bots: readonly string[], matchTimeMs: number): AuthoritativeOutcomeRecord["reason"] | null {
  const roster = Object.values(players);
  const survivors = roster.filter(player => !player.eliminated);
  if (survivors.length === 1 && (roster.length > 1 || matchTimeMs >= MATCH_LIMIT_MS)) return "last_player_standing";
  if (survivors.length === 0) return "no_survivors";
  if (matchTimeMs >= MATCH_LIMIT_MS) return "time_limit";
  // Bots can dodge each other for minutes. Nobody should have to wait for that.
  if (bots.length > 0 && survivors.every(player => bots.includes(player.id))) return "only_bots_left";
  return null;
}

/**
 * Someone left for good. A bot takes over their character where it stands, so the
 * match goes on for everyone else instead of ending under them.
 */
export function standInForPlayer(state: MatchState, playerId: string): MatchState {
  const player = state.players[playerId];
  if (!player || state.outcome || state.bots.includes(playerId)) return state;
  return {
    ...state,
    bots: [...state.bots, playerId],
    // Someone already out of lives keeps the result they earned.
    stats: player.eliminated ? state.stats : { ...state.stats, [playerId]: { ...(state.stats[playerId] ?? emptyMatchStats()), departed: true } },
  };
}

/** The player is back in their seat with a fresh connection, whose input numbers start again. */
export function returnPlayer(state: MatchState, playerId: string): MatchState {
  const player = state.players[playerId];
  if (!player) return state;
  const stats = state.stats[playerId];
  return {
    ...state,
    bots: state.bots.filter(id => id !== playerId),
    stats: stats?.departed ? { ...state.stats, [playerId]: { ...stats, departed: false } } : state.stats,
    players: { ...state.players, [playerId]: { ...player, ackSeq: 0, heldDirection: "none", lastTravelDirection: "none",
      lastRequestedDirection: "none", turnBufferMs: 0, movementExpiresAtServerTimeMs: undefined } },
  };
}

// Clear server-held control at the completed simulation boundary. Admit no old
// intention after resuming, including queued sequences discarded at the pause.
export function clearMatchMovement(state: MatchState, retiredSequences: ReadonlyMap<string, number>): MatchState {
  const players = Object.fromEntries(Object.entries(state.players).map(([id, player]) => [
    id,
    { ...player, heldDirection: "none" as const, lastTravelDirection: "none" as const, lastRequestedDirection: "none" as const,
      turnBufferMs: 0, movementExpiresAtServerTimeMs: undefined, path: undefined,
      ackSeq: Math.max(player.ackSeq ?? 0, retiredSequences.get(id) ?? 0) },
  ]));
  return { ...state, players };
}

// A departure during a pause changes membership and can settle the outcome
// without executing a gameplay tick or advancing any logical timers.
export function settleFrozenDepartures(state: MatchState, departedPlayerIds: readonly string[]): MatchState {
  if (state.outcome || departedPlayerIds.length === 0) return state;
  const players = { ...state.players };
  const stats = { ...state.stats };
  for (const id of departedPlayerIds) {
    const player = players[id];
    if (!player) continue;
    const departed = { ...player };
    if (forfeitPlayer(departed, stats, state.matchTimeMs)) players[id] = departed;
  }
  return { ...state, players, stats, outcome: settleOutcome(finishReason(players, state.bots, state.matchTimeMs), players, stats, state.matchTimeMs) };
}

const DEFAULT_CHARACTERS = [
  "walter_white",
  "jesse_s1",
  "mike",
  "hank",
  "gus_fring",
  "saul_goodman",
  "tuco",
  "skyler_white",
] as const;

export function characterToAppearance(
  characterId: string,
): "walter" | "jesse" | "hank" | "gus" | "mike" | "saul" | "tuco" | "skyler" {
  if (characterId.startsWith("jesse")) return "jesse";
  if (characterId.startsWith("mike")) return "mike";
  if (characterId.startsWith("hank")) return "hank";
  if (characterId.startsWith("gus")) return "gus";
  if (characterId.startsWith("saul")) return "saul";
  if (characterId.startsWith("tuco")) return "tuco";
  if (characterId.startsWith("skyler")) return "skyler";
  return "walter";
}

/**
 * Creates tick-0 authoritative match state.
 */
export function createMatch(options: CreateMatchOptions): MatchState {
  const mapId = options.mapId ?? "super_meth_lab";
  const columns = options.mapSize ?? COLUMNS;
  const rows = options.mapSize ?? ROWS;
  const mapSeed = options.seeds?.map ?? 12345;
  const dropSeed = options.seeds?.drops ?? 67890;
  const bonusSeed = (dropSeed ^ 0xA5A5A5A5) >>> 0;
  const blockDensity = options.blockDensity ?? 0.7;

  const gameMode = options.gameMode ?? DEFAULT_GAME_MODE;

  const mapPrng = createPrng(mapSeed);
  const walls = createStandardWalls(columns, rows);

  // 1. Assign corner starts
  const starts: Record<string, { x: number; y: number }> = {};
  const players: Record<string, MatchPlayerState> = {};

  options.roster.forEach((p, idx) => {
    const spawn = cornerSpawns(columns, rows)[idx % CORNER_SPAWNS.length]!;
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
      lives: STARTING_LIVES,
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
      lastTravelDirection: "none",
      lastRequestedDirection: "none",
      turnBufferMs: 0,
      lastMovementAtMs: 0,
      bombExitAllowances: [],
      ...(gameMode === "bad_blood" ? { ability: initialAbilityState(charId) } : {}),
    };
  });

  // 2. Generate blocks
  const blocks: Record<string, { id: string; x: number; y: number }> = {};
  let blockCounter = 0;

  for (let r = 1; r < rows - 1; r++) {
    for (let c = 1; c < columns - 1; c++) {
      if (isWall(c, r, columns, rows)) continue;
      if (isReservedCornerCellForMap(c, r, columns, rows)) continue;

      if (mapPrng() < blockDensity) {
        blockCounter++;
        const id = `block_${blockCounter}`;
        blocks[id] = { id, x: c, y: r };
      }
    }
  }

  // Classic rolls a crate's contents when it breaks. Bad Blood decides them now,
  // because Hank can look inside. The odds are the same.
  const hiddenDrops: MatchState["hiddenDrops"] = {};
  if (gameMode === "bad_blood") {
    const contents = createPrng((dropSeed ^ 0x5bd1e995) >>> 0);
    for (const id of Object.keys(blocks)) {
      if (contents() < dropChanceForPlayerCount(options.roster.length)) hiddenDrops[id] = { kind: chooseDropKind(players, contents()) };
    }
  }

  return {
    matchId: options.matchId,
    gameMode,
    mapId,
    tick: 0,
    matchTimeMs: 0,
    matchStartPlayerCount: options.roster.length,
    map: {
      settingId: mapId,
      columns,
      rows,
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
    bots: options.roster.filter(player => player.bot).map(player => player.id),
    stats: Object.fromEntries(options.roster.map(player => [player.id, emptyMatchStats()])),
    flameOwners: {},
    effects: {},
    decoys: {},
    hiddenDrops,
    prngState: {
      dropSeed,
      bonusSeed,
    },
    counters: {
      bomb: 0,
      flame: 0,
      pickup: 0,
      warning: 0,
      effect: 0,
    },
  };
}

/**
 * Advances the simulation by exactly one fixed 1,000/60-ms gameplay step.
 */
export function stepMatch(
  state: MatchState,
  stepData: { tick: number; inputs: MatchInput[]; movementInterval?: MovementInterval },
): StepMatchResult {
  // If match already ended, ignore inputs and keep state frozen
  if (state.outcome !== null) {
    return { state, inputResults: [], transitions: [], important: false };
  }

  const nextTick = stepData.tick;
  // Keep draft-1's tick-derived logical timestamps for rules and recordings.
  const nextMatchTimeMs = Math.round(nextTick * STEP_INTERVAL_MS);
  const elapsedMs = nextMatchTimeMs - state.matchTimeMs;
  const movementInterval = stepData.movementInterval;
  const expireMovementAtMs = movementInterval?.catchUpNowMs ?? movementInterval?.startMs;

  const transitions: AuthoritativeTransition[] = [];
  const inputResults: InputResult[] = [];
  let important = false;

  // Clone reactive tables
  const players: Record<string, MatchPlayerState> = {};
  for (const [id, p] of Object.entries(state.players)) {
    players[id] = {
      ...p,
      bombExitAllowances: p.bombExitAllowances ? [...p.bombExitAllowances] : [],
      collectedUpgrades: p.collectedUpgrades ? [...p.collectedUpgrades] : [],
      path: undefined,
      ...(p.ability ? { ability: { ...p.ability } } : {}),
    };
  }

  const blocks: Record<string, { id: string; x: number; y: number }> = { ...state.blocks };
  const bombs: Record<string, AuthoritativeBombRecord> = { ...state.bombs };
  let flames: Record<string, AuthoritativeFlameRecord> = { ...state.flames };
  const pickups: Record<string, AuthoritativePickupRecord> = { ...state.pickups };
  const pendingDrops = { ...state.pendingDrops };
  const warnings = { ...state.warnings };
  const counters = { ...state.counters };
  const stats: MatchState["stats"] = Object.fromEntries(Object.entries(state.stats).map(([id, entry]) => [id, { ...entry }]));
  const flameOwners = { ...state.flameOwners };
  const effects = { ...state.effects };
  const decoys = { ...state.decoys };

  const dropPrng = createPrng(state.prngState.dropSeed + nextTick);
  const bonusPrng = createPrng(state.prngState.bonusSeed + nextTick);

  // 1. Expire ended protection, poison, and flames
  for (const p of Object.values(players)) {
    if ((p.poisonUntilMs ?? 0) > 0 && nextMatchTimeMs >= (p.poisonUntilMs ?? 0)) {
      p.poisonUntilMs = 0;
      p.speedTilesPerSecond = currentSpeed(p, nextMatchTimeMs);
      important = true;
    }
    const ability = p.ability;
    if (ability) {
      if (ability.armedBombId && !bombs[ability.armedBombId]) ability.armedBombId = null;
      for (const timer of ["hasteUntilMs", "slowUntilMs", "surgeUntilMs"] as const) {
        if (ability[timer] > 0 && nextMatchTimeMs >= ability[timer]) {
          ability[timer] = 0;
          p.speedTilesPerSecond = currentSpeed(p, nextMatchTimeMs);
          important = true;
        }
      }
    }
    if (p.protectedUntilMs > state.matchTimeMs && p.protectedUntilMs <= nextMatchTimeMs) important = true;
  }
  for (const flame of Object.values(flames)) {
    if (nextMatchTimeMs >= flame.endsAtMs) {
      delete flames[flame.id];
      delete flameOwners[flame.id];
      important = true;
    }
  }
  for (const effect of Object.values(effects)) {
    if (nextMatchTimeMs < effect.endsAtMs) continue;
    delete effects[effect.id];
    important = true;
    if (effect.kind !== "delivery" || !effect.pickup) continue;
    counters.pickup++;
    const pickupId = `pickup_${counters.pickup}`;
    pickups[pickupId] = { id: pickupId, x: effect.x, y: effect.y, kind: effect.pickup,
      ...(effect.pickup === "bomb_capacity" ? { skin: "fulminated_mercury" as const } : {}) };
    transitions.push({ kind: "pickup_spawned", matchTimeMs: nextMatchTimeMs, pickupId });
  }

  // 2. Apply departures and inputs/movement
  for (const input of stepData.inputs) {
    if (input.kind === "departure") {
      if (forfeitPlayer(players[input.playerId], stats, nextMatchTimeMs)) important = true;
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
      const expiry = input.expiresAtServerTimeMs;
      const expired = expiry !== undefined && expireMovementAtMs !== undefined && expiry <= expireMovementAtMs;
      p.heldDirection = expired ? "none" : input.direction;
      p.lastMovementAtMs = state.matchTimeMs;
      p.movementExpiresAtServerTimeMs = expiry;
      p.facing = travelFacing(p.heldDirection, p.facing);

      inputResults.push({
        kind: "move",
        playerId: p.id,
        status: "accepted",
        inputSeq: input.inputSeq,
      });
    }
  }

  // Propose routes from the same pre-movement state, including stationary bodies.
  const collision: MovementCollision = {
    mapWidth: state.map.columns,
    mapHeight: state.map.rows,
    isBlocked: (col, row) => isWall(col, row, state.map.columns, state.map.rows) || Object.values(blocks).some(b => b.x === col && b.y === row),
    hasBomb: (col, row) => Object.values(bombs).some(b => Math.floor(b.x) === col && Math.floor(b.y) === row),
  };
  const movers: MatchPlayerState[] = [];
  const movementRequests: MovePlayerParams[] = [];
  for (const p of Object.values(players)) {
    if (p.eliminated || p.lives <= 0) { p.heldDirection = "none"; continue; }
    const serverExpiry = p.movementExpiresAtServerTimeMs;
    const logicalExpiry = p.lastMovementAtMs + MOVEMENT_INPUT_EXPIRY_MS;
    let movementMs = Math.max(0, Math.min(elapsedMs, logicalExpiry - state.matchTimeMs));
    let expiresThisStep = logicalExpiry <= nextMatchTimeMs;
    if (movementInterval && serverExpiry !== undefined) {
      const { startMs, endMs } = movementInterval;
      const expiredBeforeStep = serverExpiry <= (expireMovementAtMs ?? startMs);
      const activeMs = Math.max(0, Math.min(serverExpiry, endMs) - startMs);
      movementMs = expiredBeforeStep ? 0 : elapsedMs * activeMs / (endMs - startMs);
      expiresThisStep = expiredBeforeStep || serverExpiry <= endMs;
    }
    movers.push(p);
    movementRequests.push({
      movement: { x: p.x, y: p.y, bombExitAllowances: p.bombExitAllowances ?? [],
        lastTravelDirection: p.lastTravelDirection ?? "none",
        lastRequestedDirection: p.lastRequestedDirection ?? "none",
        turnBufferMs: p.turnBufferMs ?? 0,
      },
      direction: p.heldDirection,
      speed: p.speedTilesPerSecond,
      elapsedMs: movementMs,
      collision,
    });
    if (expiresThisStep) p.heldDirection = "none";
  }
  const resolvedMovement = movePlayers(movementRequests);
  for (let index = 0; index < movers.length; index++) {
    const p = movers[index]!;
    const result = resolvedMovement[index]!;
    const { direction } = movementRequests[index]!;
    const diagonal = headingsOf(direction).length > 1;
    if (diagonal) p.facing = travelFacing(direction, p.facing, { x: result.movement.x - p.x, y: result.movement.y - p.y });
    p.x = result.movement.x;
    p.y = result.movement.y;
    p.bombExitAllowances = [...(result.movement.bombExitAllowances ?? [])];
    p.lastTravelDirection = result.movement.lastTravelDirection;
    p.lastRequestedDirection = result.movement.lastRequestedDirection;
    p.turnBufferMs = result.movement.turnBufferMs;
    // A diagonal is displayed as one straight stretch, not as its tiny alternating steps.
    p.path = diagonal && result.path.length > 2 ? [result.path[0]!, result.path.at(-1)!] : result.path;
  }

  const bombRange = (p: MatchPlayerState) =>
    (p.poisonUntilMs ?? 0) > nextMatchTimeMs ? Math.max(1, p.flameRange - 1) : p.flameRange;
  const allowExit = (cell: { x: number; y: number }) => {
    const key = `${cell.x},${cell.y}`;
    for (const other of Object.values(players)) {
      if (!bodyOverlapsCell(other, cell)) continue;
      if (!other.bombExitAllowances) other.bombExitAllowances = [];
      if (!other.bombExitAllowances.includes(key)) other.bombExitAllowances.push(key);
    }
  };

  // Bomb placement uses the position after this step's movement.
  for (const input of stepData.inputs) {
    if (input.kind === "bomb") {
      const p = players[input.playerId];
      if (!p || p.eliminated) {
        inputResults.push({
          kind: "bomb",
          playerId: input.playerId,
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
          playerId: input.playerId,
          requestId: input.requestId,
          status: "rejected",
          code: "BOMB_CAPACITY_REACHED",
          message: "Maximum simultaneous bomb capacity reached.",
        });
        continue;
      }

      const { x: bombCellX, y: bombCellY } = occupiedCell(p);

      if (isWall(bombCellX, bombCellY, state.map.columns, state.map.rows) || Object.values(blocks).some((b) => b.x === bombCellX && b.y === bombCellY)) {
        inputResults.push({
          kind: "bomb",
          playerId: input.playerId,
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
          playerId: input.playerId,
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
      const surging = (p.ability?.surgeUntilMs ?? 0) > nextMatchTimeMs;
      if (surging) p.ability!.surgeUntilMs = 0;
      bombs[bombId] = {
        id: bombId,
        ownerPlayerId: p.id,
        x: bombCellX,
        y: bombCellY,
        placedAtMs: nextMatchTimeMs,
        explodeAtMs: nextMatchTimeMs + BOMB_FUSE_MS,
        range: bombRange(p) + (surging ? ABILITY_TUNING.blowoutRangeBonus : 0),
        stationary: true,
        source: "player",
        ...(surging ? { variant: "blowout" as const } : {}),
      };

      p.placedBombs++;
      important = true;

      allowExit({ x: bombCellX, y: bombCellY });

      inputResults.push({
        kind: "bomb",
        playerId: input.playerId,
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
    if (occupied || isWall(warning.x, warning.y, state.map.columns, state.map.rows) || Object.values(blocks).some((b) => b.x === warning.x && b.y === warning.y)) {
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
    allowExit(warning);
  }

  const breakBlock = (blockId: string, playerId: string | undefined) => {
    const block = blocks[blockId];
    if (!block) return;
    delete blocks[blockId];
    clearEvidence(effects, block);
    transitions.push({ kind: "block_destroyed", matchTimeMs: nextMatchTimeMs, blockId });
    const breaker = playerId === undefined ? undefined : stats[playerId];
    if (breaker) breaker.cratesDestroyed++;
    let kind: PickupKind | undefined;
    if (state.gameMode === "bad_blood") kind = state.hiddenDrops[blockId]?.kind;
    else if (dropPrng() < dropChanceForPlayerCount(state.matchStartPlayerCount)) kind = chooseDropKind(players, dropPrng());
    if (kind) pendingDrops[blockId] = {
      blockId, cell: { x: block.x, y: block.y }, kind,
      skin: kind === "bomb_capacity" ? "fulminated_mercury" : undefined,
    };
  };

  // Abilities act on this step's positions and new bombs, before anything explodes.
  const board: AbilityBoard = {
    now: nextMatchTimeMs, players, blocks, bombs, pickups, warnings, effects, decoys, counters,
    hiddenDrops: state.hiddenDrops,
    limits: { bombCapacity: BOMB_CAPACITY_MAX, flameRange: FLAME_RANGE_MAX, speedLevel: SPEED_LEVEL_MAX },
    bombFuseMs: BOMB_FUSE_MS,
    bombRange,
    isWall: (x, y) => isWall(x, y, state.map.columns, state.map.rows),
    allowExit,
    breakBlock,
    refreshSpeed: player => { player.speedTilesPerSecond = currentSpeed(player, nextMatchTimeMs); },
  };
  for (const input of stepData.inputs) {
    if (input.kind !== "ability") continue;
    const { playerId, requestId } = input;
    const result = useAbility(board, players[playerId]);
    if (result.ok) important = true;
    inputResults.push(result.ok
      ? { kind: "ability", playerId, requestId, status: "accepted", data: { matchId: state.matchId, ...(result.privateBombId ? { fakeBombId: result.privateBombId } : {}) } }
      : { kind: "ability", playerId, requestId, status: "rejected", code: result.code, message: result.message });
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

  // Each destroyed crate counts for the owner of the first bomb that reached it.
  const destroyedBlocks = new Map<string, string>();

  while (bombQueue.length > 0) {
    const bombId = bombQueue.shift()!;
    const bomb = initialBombsSnapshot[bombId]!;
    if (decoys[bombId]) {
      delete decoys[bombId];
      delete bombs[bombId];
      smokeOut(board, bomb);
      important = true;
      continue;
    }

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
      let burnsThrough = bomb.variant === "blowout" ? 1 : 0;
      for (let dist = 1; dist <= bomb.range; dist++) {
        const cx = bx + d.dx * dist;
        const cy = by + d.dy * dist;

        if (isWall(cx, cy, state.map.columns, state.map.rows)) {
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
          if (!destroyedBlocks.has(hitBlock.id)) destroyedBlocks.set(hitBlock.id, bomb.ownerPlayerId);
          if (burnsThrough-- > 0) continue;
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
    flameOwners[flameId] = bomb.ownerPlayerId;

    transitions.push({
      kind: "detonation",
      matchTimeMs: nextMatchTimeMs,
      bombId,
      flameCells: thisBombFlameCells,
    });
  }

  // Remove destroyed blocks and roll for pickup drops
  for (const blockId of [...destroyedBlocks.keys()].sort()) breakBlock(blockId, destroyedBlocks.get(blockId));

  // 4. Resolve player damage
  const allActiveFlameCells: { x: number; y: number }[] = [];
  for (const f of Object.values(flames)) {
    for (const c of f.cells) {
      allActiveFlameCells.push(c);
    }
  }

  for (const p of Object.values(players)) {
    if (p.eliminated) continue;

    // A player is in exactly one cell. A flame hurts only whoever stands in its cell.
    const touchesFlame = allActiveFlameCells.some(cell => occupiesCell(p, cell));

    if (touchesFlame) {
      if (nextMatchTimeMs >= p.protectedUntilMs) {
        p.lives = Math.max(0, p.lives - 1);
        p.protectedUntilMs = nextMatchTimeMs + PROTECTION_DURATION_MS;
        important = true;
        if (p.lives <= 0) {
          p.eliminated = true;
          p.lives = 0;
          stats[p.id]!.eliminatedAtMs = nextMatchTimeMs;
          const credited = creditElimination(p, flames, flameOwners, players);
          if (credited) stats[credited]!.eliminations++;
        }
      }
    }
  }

  // 5. Burn pickups touching flames & reveal pending drops where flames are clear
  for (const [pickupId, pickup] of Object.entries(pickups)) {
    const isBurned = allActiveFlameCells.some((c) => c.x === pickup.x && c.y === pickup.y);
    if (isBurned) {
      delete pickups[pickupId];
      important = true;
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
      (p) => !p.eliminated && occupiesCell(p, pickup),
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
        stats[collector.id]!.powerupsCollected++;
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
  const outcome = settleOutcome(finishReason(players, state.bots, nextMatchTimeMs), players, stats, nextMatchTimeMs);

  if (
    outcome === null &&
    nextTick === state.tick + 1 &&
    Math.floor(nextMatchTimeMs / RAIN_INTERVAL_MS) > Math.floor(state.matchTimeMs / RAIN_INTERVAL_MS)
  ) {
    const openCells: { x: number; y: number }[] = [];
    for (let y = 1; y < state.map.rows - 1; y++) {
      for (let x = 1; x < state.map.columns - 1; x++) {
        if (isWall(x, y, state.map.columns, state.map.rows) || isReservedCornerCellForMap(x, y, state.map.columns, state.map.rows)) continue;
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
      important = true;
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
    stats,
    flameOwners,
    effects,
    decoys,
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
    important,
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
      const { heldDirection, lastMovementAtMs, movementExpiresAtServerTimeMs, ...display } = player;
      return [id, display];
    })),
    blocks: blocksMap,
    bombs: state.bombs,
    flames: state.flames,
    powerups: state.pickups,
    warnings: state.warnings,
    // Absent in Classic, so its publications are unchanged.
    ...(state.gameMode === "bad_blood" ? { effects: state.effects } : {}),
    outcome: state.outcome,
  };
}

/**
 * The owner of the flame that took the last life. The newest flame wins when
 * several overlap. Your own bombs and bomb rain credit nobody.
 */
function creditElimination(victim: Point & { id: string }, flames: MatchState["flames"],
  owners: MatchState["flameOwners"], players: MatchState["players"]): string | null {
  let credited: { owner: string; startedAtMs: number } | null = null;
  for (const flame of Object.values(flames)) {
    const owner = owners[flame.id];
    if (!owner || owner === victim.id || !players[owner]) continue;
    if (credited && flame.startedAtMs <= credited.startedAtMs) continue;
    if (flame.cells.some(cell => occupiesCell(victim, cell))) credited = { owner, startedAtMs: flame.startedAtMs };
  }
  return credited?.owner ?? null;
}

function applyPickup(
  collector: MatchPlayerState,
  pickup: AuthoritativePickupRecord,
  matchTimeMs: number,
): UpgradeKind | null {
  if (pickup.kind === "bomb_capacity") {
    const before = collector.bombCapacity;
    collector.bombCapacity = Math.min(BOMB_CAPACITY_MAX, collector.bombCapacity + 1);
    return collector.bombCapacity > before ? "bomb_capacity" : null;
  }
  if (pickup.kind === "flame_range") {
    const before = collector.flameRange;
    collector.flameRange = Math.min(FLAME_RANGE_MAX, collector.flameRange + 1);
    return collector.flameRange > before ? "flame_range" : null;
  }
  if (pickup.kind === "speed") {
    const before = collector.speedLevel;
    collector.speedLevel = Math.min(SPEED_LEVEL_MAX, collector.speedLevel + 1);
    collector.speedTilesPerSecond = currentSpeed(collector, matchTimeMs);
    return collector.speedLevel > before ? "speed" : null;
  }
  collector.poisonUntilMs = matchTimeMs + POISON_DURATION_MS;
  collector.speedTilesPerSecond = currentSpeed(collector, matchTimeMs);
  return null;
}
