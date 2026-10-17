// Continuous cardinal movement and collision calculation for Bomberman-DOM.
// Pure deterministic function shared between server simulation and client prediction.
// No side effects, ambient clock reads, or mutable module state.

export type Direction = "up" | "down" | "left" | "right" | "none";

export interface Point {
  x: number;
  y: number;
}

export interface PlayerMovementState {
  x: number;
  y: number;
  bombExitAllowances?: readonly string[];
}

export interface MovementCollision {
  mapWidth?: number;
  mapHeight?: number;
  isBlocked: (col: number, row: number) => boolean;
  hasBomb?: (col: number, row: number) => boolean;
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
export const BODY_SIZE = 0.7;
export const HALF_BODY = 0.35;
export const CORNER_ASSIST_THRESHOLD = 0.2;
export const DEFAULT_MAP_WIDTH = 13;
export const DEFAULT_MAP_HEIGHT = 11;
const EPSILON = 1e-7;

/**
 * Checks if a player's 0.7 x 0.7 collision body at (x, y) collides with map bounds,
 * solid obstacles (walls, blocks), or bombs without an active exit allowance.
 */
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

  return false;
}

/**
 * Checks whether the player's 0.7 x 0.7 collision body overlaps cell (col, row).
 */
export function overlapsCell(x: number, y: number, col: number, row: number): boolean {
  const minX = x - HALF_BODY;
  const maxX = x + HALF_BODY;
  const minY = y - HALF_BODY;
  const maxY = y + HALF_BODY;

  return (
    maxX > col + EPSILON &&
    minX < col + 1 - EPSILON &&
    maxY > row + EPSILON &&
    minY < row + 1 - EPSILON
  );
}

/**
 * Sweeps along a straight cardinal direction by up to maxDistance.
 * Stops cleanly at cell boundaries or obstacles without penetrating.
 */
function sweepStraight(
  startX: number,
  startY: number,
  dx: number,
  dy: number,
  maxDistance: number,
  collision: MovementCollision,
  exitAllowances?: readonly string[],
): { endX: number; endY: number; traveled: number; blocked: boolean } {
  let currX = startX;
  let currY = startY;
  let remaining = maxDistance;

  const mapWidth = collision.mapWidth ?? DEFAULT_MAP_WIDTH;
  const mapHeight = collision.mapHeight ?? DEFAULT_MAP_HEIGHT;

  while (remaining > EPSILON) {
    let stepDist = remaining;

    if (dx > 0) {
      // Moving right
      const rightEdge = currX + HALF_BODY;
      const boundary = Math.ceil(rightEdge + EPSILON);
      const distToBoundary = boundary - rightEdge;
      const distToMap = mapWidth - rightEdge;
      const limit = Math.min(distToBoundary, distToMap);
      stepDist = Math.min(stepDist, limit);
    } else if (dx < 0) {
      // Moving left
      const leftEdge = currX - HALF_BODY;
      const boundary = Math.floor(leftEdge - EPSILON);
      const distToBoundary = leftEdge - boundary;
      const distToMap = leftEdge;
      const limit = Math.min(distToBoundary, distToMap);
      stepDist = Math.min(stepDist, limit);
    } else if (dy > 0) {
      // Moving down
      const bottomEdge = currY + HALF_BODY;
      const boundary = Math.ceil(bottomEdge + EPSILON);
      const distToBoundary = boundary - bottomEdge;
      const distToMap = mapHeight - bottomEdge;
      const limit = Math.min(distToBoundary, distToMap);
      stepDist = Math.min(stepDist, limit);
    } else if (dy < 0) {
      // Moving up
      const topEdge = currY - HALF_BODY;
      const boundary = Math.floor(topEdge - EPSILON);
      const distToBoundary = topEdge - boundary;
      const distToMap = topEdge;
      const limit = Math.min(distToBoundary, distToMap);
      stepDist = Math.min(stepDist, limit);
    }

    if (stepDist <= EPSILON) {
      return { endX: currX, endY: currY, traveled: maxDistance - remaining, blocked: true };
    }

    const nextX = currX + dx * stepDist;
    const nextY = currY + dy * stepDist;

    if (checkCollision(nextX, nextY, collision, exitAllowances)) {
      return { endX: currX, endY: currY, traveled: maxDistance - remaining, blocked: true };
    }

    currX = nextX;
    currY = nextY;
    remaining -= stepDist;
  }

  return { endX: currX, endY: currY, traveled: maxDistance - remaining, blocked: false };
}

/**
 * Calculates one bounded movement segment using the approved collision body,
 * cardinal movement, corner assistance, and bomb-exit allowances.
 *
 * Signature per INTERFACES.md:
 * movePlayer({ movement, direction, speed, elapsedMs, collision }) -> { movement, path }
 */
export function movePlayer({
  movement,
  direction,
  speed,
  elapsedMs,
  collision,
}: MovePlayerParams): MovePlayerResult {
  const startX = movement.x;
  const startY = movement.y;
  const initialAllowances = movement.bombExitAllowances ?? [];

  if (direction === "none" || elapsedMs <= 0 || speed <= 0) {
    // Check if allowances changed even when stopped
    const updatedAllowances = filterBombExitAllowances(startX, startY, initialAllowances);
    return {
      movement: {
        x: startX,
        y: startY,
        bombExitAllowances: updatedAllowances,
      },
      path: [{ x: startX, y: startY }],
    };
  }

  const totalBudget = (speed * elapsedMs) / 1000;
  let dx = 0;
  let dy = 0;

  switch (direction) {
    case "up":
      dy = -1;
      break;
    case "down":
      dy = 1;
      break;
    case "left":
      dx = -1;
      break;
    case "right":
      dx = 1;
      break;
  }

  const path: Point[] = [{ x: startX, y: startY }];

  // 1. First attempt straight movement in requested direction
  const straight = sweepStraight(startX, startY, dx, dy, totalBudget, collision, initialAllowances);
  let currX = straight.endX;
  let currY = straight.endY;

  if (straight.traveled > EPSILON) {
    path.push({ x: currX, y: currY });
  }

  let remainingBudget = totalBudget - straight.traveled;

  // 2. Corner assistance if blocked and remaining budget exists
  if (straight.blocked && remainingBudget > EPSILON) {
    if (direction === "up" || direction === "down") {
      // Perpendicular axis is X
      const corridorCol = Math.round(currX - 0.5);
      const targetCenterlineX = corridorCol + 0.5;
      const offset = targetCenterlineX - currX;

      if (Math.abs(offset) <= CORNER_ASSIST_THRESHOLD && Math.abs(offset) > EPSILON) {
        // Destination corridor check: at target centerline, is the requested direction clear?
        const canEnterTarget =
          !checkCollision(targetCenterlineX, currY, collision, initialAllowances) &&
          !checkCollision(targetCenterlineX, currY + dy * 0.1, collision, initialAllowances);

        if (canEnterTarget) {
          const alignDx = offset > 0 ? 1 : -1;
          const alignDist = Math.min(remainingBudget, Math.abs(offset));
          const alignSweep = sweepStraight(
            currX,
            currY,
            alignDx,
            0,
            alignDist,
            collision,
            initialAllowances,
          );

          if (alignSweep.traveled > EPSILON) {
            currX = alignSweep.endX;
            currY = alignSweep.endY;
            path.push({ x: currX, y: currY });
            remainingBudget -= alignSweep.traveled;

            // Travel forward in requested direction with remaining budget
            if (remainingBudget > EPSILON) {
              const forwardSweep = sweepStraight(
                currX,
                currY,
                0,
                dy,
                remainingBudget,
                collision,
                initialAllowances,
              );
              if (forwardSweep.traveled > EPSILON) {
                currX = forwardSweep.endX;
                currY = forwardSweep.endY;
                path.push({ x: currX, y: currY });
                remainingBudget -= forwardSweep.traveled;
              }
            }
          }
        }
      }
    } else if (direction === "left" || direction === "right") {
      // Perpendicular axis is Y
      const corridorRow = Math.round(currY - 0.5);
      const targetCenterlineY = corridorRow + 0.5;
      const offset = targetCenterlineY - currY;

      if (Math.abs(offset) <= CORNER_ASSIST_THRESHOLD && Math.abs(offset) > EPSILON) {
        // Destination corridor check: at target centerline, is the requested direction clear?
        const canEnterTarget =
          !checkCollision(currX, targetCenterlineY, collision, initialAllowances) &&
          !checkCollision(currX + dx * 0.1, targetCenterlineY, collision, initialAllowances);

        if (canEnterTarget) {
          const alignDy = offset > 0 ? 1 : -1;
          const alignDist = Math.min(remainingBudget, Math.abs(offset));
          const alignSweep = sweepStraight(
            currX,
            currY,
            0,
            alignDy,
            alignDist,
            collision,
            initialAllowances,
          );

          if (alignSweep.traveled > EPSILON) {
            currX = alignSweep.endX;
            currY = alignSweep.endY;
            path.push({ x: currX, y: currY });
            remainingBudget -= alignSweep.traveled;

            // Travel forward in requested direction with remaining budget
            if (remainingBudget > EPSILON) {
              const forwardSweep = sweepStraight(
                currX,
                currY,
                dx,
                0,
                remainingBudget,
                collision,
                initialAllowances,
              );
              if (forwardSweep.traveled > EPSILON) {
                currX = forwardSweep.endX;
                currY = forwardSweep.endY;
                path.push({ x: currX, y: currY });
                remainingBudget -= forwardSweep.traveled;
              }
            }
          }
        }
      }
    }
  }

  // 3. Update bomb-exit allowances: remove any bomb cell fully cleared by collision body
  const updatedAllowances = filterBombExitAllowances(currX, currY, initialAllowances);

  return {
    movement: {
      x: currX,
      y: currY,
      bombExitAllowances: updatedAllowances,
    },
    path,
  };
}

function filterBombExitAllowances(
  x: number,
  y: number,
  allowances: readonly string[],
): string[] {
  const result: string[] = [];
  for (const item of allowances) {
    const [cStr, rStr] = item.split(",");
    const col = Number.parseInt(cStr ?? "", 10);
    const row = Number.parseInt(rStr ?? "", 10);
    if (!Number.isFinite(col) || !Number.isFinite(row)) {
      continue;
    }
    if (overlapsCell(x, y, col, row)) {
      result.push(item);
    }
  }
  return result;
}
