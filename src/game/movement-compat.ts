// Compatibility boundary for the arena/combat movement shape. Both clients and
// server paths use the same swept movement rules in movement.ts.
import {
  movePlayer as moveCanonicalPlayer, movePlayers as moveCanonicalPlayers,
  bodyOverlapsCell, playerBodiesOverlap, CORNER_ASSIST_MAX_OFFSET, BODY_SIZE as MOVEMENT_BODY_SIZE, BODY_HALF_SIZE,
  type Direction, type Heading, type MovePlayerInput, type MovePlayerResult as CanonicalMovePlayerResult,
} from "./movement.js";

// Continuous movement and collision calculation for Bomberman-DOM.
// Pure deterministic function shared between server simulation and client prediction.
// No side effects, ambient clock reads, or mutable module state.

export type { Direction, Heading } from "./movement.js";

export interface Point {
  x: number;
  y: number;
}

export interface PlayerMovementState {
  x: number;
  y: number;
  bombExitAllowances?: readonly string[];
  lastTravelDirection?: Heading | "none";
  lastRequestedDirection?: Direction;
  turnBufferMs?: number;
}

export interface MovementCollision {
  mapWidth?: number;
  mapHeight?: number;
  isBlocked: (col: number, row: number) => boolean;
  hasBomb?: (col: number, row: number) => boolean;
  /** Stationary combat players for local prediction. Excludes the mover. */
  playerBodies?: readonly Point[];
}

export interface MovePlayerParams {
  movement: PlayerMovementState;
  direction: Direction;
  speed: number;
  elapsedMs: number;
  collision: MovementCollision;
}

export interface MovePlayerResult {
  movement: PlayerMovementState;
  path: Point[];
}

export const BASE_SPEED_TILES_PER_SEC = 3.0;
export const BODY_SIZE = MOVEMENT_BODY_SIZE;
export const HALF_BODY = BODY_HALF_SIZE;
export const CORNER_ASSIST_THRESHOLD = CORNER_ASSIST_MAX_OFFSET;
export const DEFAULT_MAP_WIDTH = 13;
export const DEFAULT_MAP_HEIGHT = 11;
const EPSILON = 1e-7;

export function checkCollision(
  x: number,
  y: number,
  collision: MovementCollision,
  exitAllowances?: readonly string[],
): boolean {
  const mapWidth = collision.mapWidth ?? DEFAULT_MAP_WIDTH;
  const mapHeight = collision.mapHeight ?? DEFAULT_MAP_HEIGHT;

  const minX = x - HALF_BODY;
  const maxX = x + HALF_BODY;
  const minY = y - HALF_BODY;
  const maxY = y + HALF_BODY;

  // Map boundary check:
  if (minX < 0 || maxX > mapWidth || minY < 0 || maxY > mapHeight) {
    return true;
  }

  const colMin = Math.floor(minX + EPSILON);
  const colMax = Math.floor(maxX - EPSILON);
  const rowMin = Math.floor(minY + EPSILON);
  const rowMax = Math.floor(maxY - EPSILON);

  for (let r = rowMin; r <= rowMax; r++) {
    for (let c = colMin; c <= colMax; c++) {
      if (c < 0 || c >= mapWidth || r < 0 || r >= mapHeight) {
        return true;
      }
      if (collision.hasBomb?.(c, r)) {
        const bombKey = `${c},${r}`;
        const hasAllowance = exitAllowances && exitAllowances.includes(bombKey);
        if (!hasAllowance) {
          return true;
        }
      } else if (collision.isBlocked(c, r)) {
        return true;
      }
    }
  }

  return collision.playerBodies?.some(body => playerBodiesOverlap({ x, y }, body)) ?? false;
}

export function overlapsCell(x: number, y: number, col: number, row: number): boolean {
  return bodyOverlapsCell({ x, y }, { x: col, y: row });
}

export function movePlayer(input: MovePlayerParams): MovePlayerResult {
  const canonical = toCanonicalInput(input);
  const bodies = input.collision.playerBodies;
  const result = bodies?.length ? moveCanonicalPlayers([canonical], bodies)[0]! : moveCanonicalPlayer(canonical);
  return toCompatResult(input.movement, result);
}

/** Simultaneous movement of the active combat participants. */
export function movePlayers(inputs: readonly MovePlayerParams[]): MovePlayerResult[] {
  return moveCanonicalPlayers(inputs.map(toCanonicalInput))
    .map((result, index) => toCompatResult(inputs[index]!.movement, result));
}

function toCanonicalInput(input: MovePlayerParams): MovePlayerInput {
  const { movement, collision } = input;
  const width = collision.mapWidth ?? DEFAULT_MAP_WIDTH;
  const height = collision.mapHeight ?? DEFAULT_MAP_HEIGHT;
  const bombExitCells = (movement.bombExitAllowances ?? []).flatMap(key => {
    const [x, y] = key.split(",").map(Number);
    return x !== undefined && y !== undefined && Number.isInteger(x) && Number.isInteger(y) ? [{ x, y }] : [];
  });
  return {
    ...input,
    movement: { x: movement.x, y: movement.y, bombExitCells,
      ...(movement.lastTravelDirection !== undefined ? { lastTravelDirection: movement.lastTravelDirection } : {}),
      ...(movement.lastRequestedDirection !== undefined ? { lastRequestedDirection: movement.lastRequestedDirection } : {}),
      ...(movement.turnBufferMs !== undefined ? { turnBufferMs: movement.turnBufferMs } : {}),
    },
    collision: {
      isSolid: (x, y) => x < 0 || y < 0 || x >= width || y >= height || collision.isBlocked(x, y),
      hasBomb: (x, y) => collision.hasBomb?.(x, y) ?? false,
    },
  };
}

function toCompatResult(movement: PlayerMovementState, result: CanonicalMovePlayerResult): MovePlayerResult {
  return {
    movement: {
      x: result.movement.x,
      y: result.movement.y,
      bombExitAllowances: result.movement.bombExitCells.map(cell => `${cell.x},${cell.y}`),
      ...(movement.lastTravelDirection !== undefined ? {
        lastTravelDirection: result.movement.lastTravelDirection,
        lastRequestedDirection: result.movement.lastRequestedDirection,
        turnBufferMs: result.movement.turnBufferMs,
      } : {}),
    },
    path: [{ x: movement.x, y: movement.y }, ...result.path.map(segment => segment.to)],
  };
}
