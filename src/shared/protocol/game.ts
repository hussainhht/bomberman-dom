import type { Direction } from "../../game/movement.js";
import type { Facing, MovementConfirmation } from "../../game/movementSnapshot.js";
import { MAX_PLAYERS, isMapId, type MapId } from "../constants.js";
import { nicknameKey, validateNickname } from "../nickname.js";
import {
  isCounterId,
  isMatchId,
  isMilliseconds,
  isPlayerId,
  isRoomId,
  isSequence,
  PROTOCOL_VERSION,
  type CommonMessage,
} from "./common.js";

// Movement slice of the match protocol (C5) plus the Approved match limit (C6). The
// event names and fields follow the Proposed examples in MESSAGES.md; the user-authorized
// slices implement movement and the limit only, so bombs, flames, lives, pickups, block
// changes and outcomes are absent and not claimed. Those need Qasim's B3-B6 rule output.

export const MOVE_DIRECTIONS = ["up", "down", "left", "right", "none"] as const satisfies readonly Direction[];
export type MoveDirection = (typeof MOVE_DIRECTIONS)[number];
const FACINGS = ["up", "down", "left", "right"] as const satisfies readonly Facing[];

export const isMoveDirection = (value: unknown): value is MoveDirection =>
  MOVE_DIRECTIONS.some((direction) => direction === value);
const isFacing = (value: unknown): value is Facing => FACINGS.some((facing) => facing === value);
export const isInputSeq = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 1;

// ---- Browser -> server: movement intention -------------------------------------

export type PlayerMoveMessage = {
  protocolVersion: typeof PROTOCOL_VERSION;
  type: "player:move";
  requestId: string;
  matchId: string;
  payload: { inputSeq: number; direction: MoveDirection };
};

// Client claims about identity, position, timing or outcomes. The sender comes from
// the connection and every result from the server, so a request carrying any of these
// is rejected rather than having the claim silently ignored (INTERFACES.md strategy).
const movementAuthorityFields = [
  "playerId", "senderId", "id", "nickname", "hostPlayerId", "roomId",
  "x", "y", "position", "cell", "column", "row", "path", "facing",
  "lives", "damage", "pickup", "pickups", "winner", "winnerPlayerId", "victory", "outcome",
  "matchLimitMs", "matchLimit", "limitMs", "configuration", "config",
  "speed", "speedTilesPerSecond", "velocity", "distance", "elapsedMs", "deltaMs", "dt",
  "tick", "seq", "matchTimeMs", "serverTimeMs", "timestamp", "time",
  "settledInputSeq", "acceptedInputSeq", "movement",
] as const;

export function hasMovementAuthorityClaims(message: CommonMessage): boolean {
  return movementAuthorityFields.some((key) => Object.hasOwn(message, key) || Object.hasOwn(message.payload, key));
}

export function createPlayerMoveMessage(
  matchId: string,
  inputSeq: number,
  direction: MoveDirection,
  requestId: string,
): PlayerMoveMessage {
  return {
    protocolVersion: PROTOCOL_VERSION,
    type: "player:move",
    requestId,
    matchId,
    payload: { inputSeq, direction },
  };
}

// After common preflight. Shape only: membership, match context, phase and sequence
// admission are the server's separate checks.
export function isPlayerMoveMessage(message: CommonMessage): message is PlayerMoveMessage {
  return (
    message.type === "player:move" &&
    isCounterId(message.requestId, "req") &&
    isMatchId(message.matchId) &&
    isInputSeq(message.payload.inputSeq) &&
    isMoveDirection(message.payload.direction) &&
    !hasMovementAuthorityClaims(message)
  );
}

// ---- Server -> browsers: match start and updates --------------------------------

export type GamePlayerState = {
  nickname: string;
  x: number;
  y: number;
  facing: Facing;
  speedTilesPerSecond: number;
  movement: MovementConfirmation;
};
export type GamePlayers = Record<string, GamePlayerState>;
export type GameCell = { x: number; y: number };
export type GameMapData = {
  settingId: MapId;
  layoutId: string;
  columns: number;
  rows: number;
  // One string per row: "#" fixed wall, "." anything else. Blocks are separate.
  walls: string[];
  blocks: GameCell[];
  starts: Record<string, GameCell>;
};
// Initial match configuration, owned by the server's rules. The limit is logical match
// time starting at arena time 0 (GAME_RULES.md five-minute limit); the field name is a
// scoped implemented choice because MESSAGES.md leaves it Open.
export type GameConfiguration = { matchLimitMs: number };
export type GameStartMessage = {
  protocolVersion: typeof PROTOCOL_VERSION;
  type: "game:start";
  roomId: string;
  matchId: string;
  seq: 0;
  tick: 0;
  matchTimeMs: 0;
  payload: { rulesVersion: string; configuration: GameConfiguration; map: GameMapData; state: { players: GamePlayers } };
};
export type GameUpdateMessage = {
  protocolVersion: typeof PROTOCOL_VERSION;
  type: "game:update";
  roomId: string;
  matchId: string;
  seq: number;
  tick: number;
  matchTimeMs: number;
  payload: { state: { players: GamePlayers } };
};
export type GameServerMessage = GameStartMessage | GameUpdateMessage;

const MAX_MAP_SIDE = 64;
const object = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const isCoordinate = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0;

export function copyGamePlayerState(state: GamePlayerState): GamePlayerState {
  const { movement } = state;
  return {
    nickname: state.nickname,
    x: state.x,
    y: state.y,
    facing: state.facing,
    speedTilesPerSecond: state.speedTilesPerSecond,
    movement: {
      settledInputSeq: movement.settledInputSeq,
      acceptedInputSeq: movement.acceptedInputSeq,
      direction: movement.direction,
      appliedAtMatchTimeMs: movement.appliedAtMatchTimeMs,
      expiresAtServerTimeMs: movement.expiresAtServerTimeMs,
    },
  };
}

// Dictionary keys are player UUIDs; each value is checked and copied field by field,
// so unknown additive fields never enter the returned data.
export function readGamePlayers(value: unknown): GamePlayers | undefined {
  if (!object(value)) return undefined;
  const keys = Object.keys(value);
  if (keys.length === 0 || keys.length > MAX_PLAYERS) return undefined;
  const players: GamePlayers = {};
  const names = new Set<string>();
  for (const id of keys) {
    const player = value[id];
    if (!isPlayerId(id) || !object(player) || !object(player.movement)) return undefined;
    const { nickname, x, y, facing, speedTilesPerSecond, movement } = player;
    const name = typeof nickname === "string" ? validateNickname(nickname) : undefined;
    if (
      !name?.ok ||
      name.nickname !== nickname ||
      names.has(nicknameKey(name.nickname)) ||
      !isCoordinate(x) ||
      !isCoordinate(y) ||
      !isFacing(facing) ||
      typeof speedTilesPerSecond !== "number" ||
      !Number.isFinite(speedTilesPerSecond) ||
      speedTilesPerSecond <= 0
    )
      return undefined;
    const { settledInputSeq, acceptedInputSeq, direction, appliedAtMatchTimeMs, expiresAtServerTimeMs } = movement;
    if (
      !isSequence(settledInputSeq) ||
      !isSequence(acceptedInputSeq) ||
      settledInputSeq > acceptedInputSeq ||
      !isMoveDirection(direction) ||
      !isMilliseconds(appliedAtMatchTimeMs) ||
      !isMilliseconds(expiresAtServerTimeMs)
    )
      return undefined;
    names.add(nicknameKey(name.nickname));
    players[id] = copyGamePlayerState({
      nickname: name.nickname,
      x,
      y,
      facing,
      speedTilesPerSecond,
      movement: { settledInputSeq, acceptedInputSeq, direction, appliedAtMatchTimeMs, expiresAtServerTimeMs },
    });
  }
  return players;
}

// A positive whole number of logical milliseconds; anything else is not a usable limit.
export function readGameConfiguration(value: unknown): GameConfiguration | undefined {
  if (!object(value)) return undefined;
  const { matchLimitMs } = value;
  return Number.isSafeInteger(matchLimitMs) && (matchLimitMs as number) > 0
    ? { matchLimitMs: matchLimitMs as number }
    : undefined;
}

function readCell(value: unknown, columns: number, rows: number): GameCell | undefined {
  if (!object(value)) return undefined;
  const { x, y } = value;
  if (!Number.isInteger(x) || !Number.isInteger(y)) return undefined;
  const cellX = x as number;
  const cellY = y as number;
  return cellX >= 0 && cellX < columns && cellY >= 0 && cellY < rows ? { x: cellX, y: cellY } : undefined;
}

export function readGameMap(value: unknown, playerIds: ReadonlySet<string>): GameMapData | undefined {
  if (!object(value)) return undefined;
  const { settingId, layoutId, columns, rows, walls, blocks, starts } = value;
  if (
    !isMapId(settingId) ||
    typeof layoutId !== "string" ||
    layoutId.length < 1 ||
    layoutId.length > 40 ||
    !Number.isInteger(columns) ||
    !Number.isInteger(rows) ||
    (columns as number) < 3 ||
    (rows as number) < 3 ||
    (columns as number) > MAX_MAP_SIDE ||
    (rows as number) > MAX_MAP_SIDE ||
    !Array.isArray(walls) ||
    walls.length !== rows ||
    !Array.isArray(blocks) ||
    !object(starts)
  )
    return undefined;
  const width = columns as number;
  const height = rows as number;
  const rowsOut: string[] = [];
  for (const row of walls) {
    if (typeof row !== "string" || row.length !== width || !/^[#.]+$/.test(row)) return undefined;
    rowsOut.push(row);
  }
  const blocksOut: GameCell[] = [];
  const seen = new Set<string>();
  for (const entry of blocks) {
    const cell = readCell(entry, width, height);
    const key = cell ? `${cell.x},${cell.y}` : "";
    if (!cell || seen.has(key) || rowsOut[cell.y]![cell.x] === "#") return undefined;
    seen.add(key);
    blocksOut.push(cell);
  }
  const startKeys = Object.keys(starts);
  if (startKeys.length !== playerIds.size) return undefined;
  const startsOut: Record<string, GameCell> = {};
  for (const id of startKeys) {
    const cell = readCell(starts[id], width, height);
    if (!playerIds.has(id) || !cell || rowsOut[cell.y]![cell.x] === "#") return undefined;
    startsOut[id] = cell;
  }
  return { settingId, layoutId, columns: width, rows: height, walls: rowsOut, blocks: blocksOut, starts: startsOut };
}

// Bounds check against the map the receiver already holds; never clamps a bad position.
export function playersInsideMap(players: GamePlayers, columns: number, rows: number): boolean {
  return Object.values(players).every(({ x, y }) => x <= columns && y <= rows);
}

function isContext(message: CommonMessage): boolean {
  return isRoomId(message.roomId) && isMatchId(message.matchId) && isSequence(message.seq) &&
    isSequence(message.tick) && isMilliseconds(message.matchTimeMs);
}

export function readGameStart(message: CommonMessage): GameStartMessage | undefined {
  if (message.type !== "game:start" || !isContext(message)) return undefined;
  if (message.seq !== 0 || message.tick !== 0 || message.matchTimeMs !== 0) return undefined;
  const { rulesVersion, configuration, map, state } = message.payload;
  if (typeof rulesVersion !== "string" || rulesVersion.length < 1 || rulesVersion.length > 40 || !object(state)) return undefined;
  const config = readGameConfiguration(configuration);
  const players = readGamePlayers(state.players);
  if (!config || !players) return undefined;
  const mapData = readGameMap(map, new Set(Object.keys(players)));
  if (!mapData) return undefined;
  return {
    protocolVersion: PROTOCOL_VERSION,
    type: "game:start",
    roomId: message.roomId as string,
    matchId: message.matchId as string,
    seq: 0,
    tick: 0,
    matchTimeMs: 0,
    payload: { rulesVersion, configuration: config, map: mapData, state: { players } },
  };
}

export function readGameUpdate(message: CommonMessage): GameUpdateMessage | undefined {
  if (message.type !== "game:update" || !isContext(message)) return undefined;
  const { state } = message.payload;
  if (!object(state)) return undefined;
  const players = readGamePlayers(state.players);
  if (!players) return undefined;
  return {
    protocolVersion: PROTOCOL_VERSION,
    type: "game:update",
    roomId: message.roomId as string,
    matchId: message.matchId as string,
    seq: message.seq as number,
    tick: message.tick as number,
    matchTimeMs: message.matchTimeMs as number,
    payload: { state: { players } },
  };
}

export const isGameStartMessage = (message: CommonMessage): message is GameStartMessage =>
  readGameStart(message) !== undefined;
export const isGameUpdateMessage = (message: CommonMessage): message is GameUpdateMessage =>
  readGameUpdate(message) !== undefined;
