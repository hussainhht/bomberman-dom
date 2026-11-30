import { playerBodiesMayContact, playerBodySegmentBlocked, resolvePlayerPaths, type PlayerPath } from "./player-collision.js";

export { PLAYER_COLLISION_SIZE, playerBodiesOverlap, playerBodyPathBlocked } from "./player-collision.js";

/**
 * Comments added by AI for documentation purposes....
 * 
 * Authoritative movement and collision for one player body (task B2).
 *
 * Pure, synchronous and deterministic: no DOM, sockets, clocks, randomness or
 * Promises. It never mutates its input and does not know the map size; the
 * caller supplies collision answers. Behaviour follows GAME_RULES.md sections 4
 * and 5 and the coordinate convention approved on origin/feat/arena-display
 * (tile units, `x`/`y` = centre of the body, cell (c, r) covers [c, c+1) x [r, r+1)).
 *
 * The exported types are PROPOSED, pending agreement with Bader and Hussain.
 */

export type Direction = "up" | "down" | "left" | "right" | "none";

/** Integer cell: column `x`, row `y`. */
export type Cell = { x: number; y: number };

/** A point in tile units. */
export type Point = { x: number; y: number };

/**
 * Proposed movement state of one player.
 * - `x`, `y`: centre of the movement body, in tile units.
 * - `bombExitCells`: cells holding a bomb that this player may still walk out
 *   of. An entry exists only while the body overlaps that cell; it is dropped
 *   once the body fully clears it and cannot be re-entered.
 */
export type MovementState = {
  x: number;
  y: number;
  bombExitCells: readonly Cell[];
  /** Last direction that advanced the player; used only for an early perpendicular turn. */
  lastTravelDirection?: Direction;
  lastRequestedDirection?: Direction;
  turnBufferMs?: number;
};

/**
 * Proposed collision lookup, supplied by the caller (server rules or browser
 * prediction). Arguments are integer cell indexes.
 * - `isSolid`: walls, intact blocks and anything outside the map. It MUST return
 *   true for out-of-bounds cells; movement does not know the grid size.
 * - `hasBomb`: a bomb occupies the cell. Bombs block everyone except a player
 *   holding an exit allowance for that cell.
 * Combat player bodies are handled separately along the terrain-safe paths.
 */
export type MovementCollision = {
  isSolid(cellX: number, cellY: number): boolean;
  hasBomb(cellX: number, cellY: number): boolean;
};

/** One straight stretch the body centre actually travelled. */
export type PathSegment = { from: Point; to: Point };

export type MovePlayerInput = {
  movement: MovementState;
  direction: Direction;
  /** Tiles per second. */
  speed: number;
  /** Logical time to simulate, in milliseconds. Any non-negative value. */
  elapsedMs: number;
  collision: MovementCollision;
};

export type MovePlayerResult = {
  movement: MovementState;
  /** Empty when the body did not move. */
  path: PathSegment[];
};

// Both boxes share the logical player centre. Art, shadows and head overhang
// never enlarge the movement footprint.
export const BODY_SIZE = 0.5;
export const BODY_HALF_SIZE = BODY_SIZE / 2;
export const HURTBOX_SIZE = 0.7;
export const HURTBOX_HALF_SIZE = HURTBOX_SIZE / 2;
export const BASE_SPEED_TILES_PER_SECOND = 3;
// Maximum sideways distance actually travelled to clear a corridor entrance.
export const CORNER_ASSIST_MAX_OFFSET = 0.2;
export const SOFT_ALIGN_MAX_OFFSET = 0.16;
export const SOFT_ALIGN_BUDGET_FRACTION = 0.2;
export const EARLY_TURN_BUFFER_MS = 140;
export const EARLY_TURN_MAX_APPROACH = 0.42;
export const EARLY_TURN_LOOKAHEAD = 0.75;

/** Absorbs floating-point noise when deciding which cells the body overlaps. */
const EPSILON = 1e-9;

type Axis = "x" | "y";
type Sign = 1 | -1;

const MOVES: Record<Exclude<Direction, "none">, { axis: Axis; sign: Sign }> = {
  up: { axis: "y", sign: -1 },
  down: { axis: "y", sign: 1 },
  left: { axis: "x", sign: -1 },
  right: { axis: "x", sign: 1 },
};

/**
 * Move one body for `elapsedMs` of logical time. The body is swept cell by cell
 * along its direction, so no speed or elapsed value can skip a wall, block or
 * bomb. Corner assistance (section 4 of GAME_RULES.md) spends the distance
 * budget on alignment first and on travel afterwards.
 */
export function movePlayer(input: MovePlayerInput): MovePlayerResult {
  return moveAlongTerrain(input);
}

function moveAlongTerrain(
  input: MovePlayerInput,
  participants?: readonly MovePlayerInput[],
  stationaryBodies?: readonly Point[],
): MovePlayerResult {
  const { movement, direction, speed, elapsedMs, collision } = input;
  assertValidInput(movement, direction, speed, elapsedMs);

  let pos: Point = { x: movement.x, y: movement.y };
  let exits = overlappingCells(pos, movement.bombExitCells);
  let { lastTravelDirection, turnBufferMs } = beginSteering(movement, direction);
  const finish = (): MovePlayerResult => ({
    movement: {
      x: pos.x, y: pos.y, bombExitCells: exits,
      ...(movement.lastRequestedDirection !== undefined || movement.lastTravelDirection !== undefined
        ? { lastRequestedDirection: direction, lastTravelDirection, turnBufferMs } : {}),
    },
    path,
  });
  const path: PathSegment[] = [];

  const budget = (speed * elapsedMs) / 1000;
  if (direction === "none" || budget <= 0) {
    return finish();
  }

  const blocksCell = (cellX: number, cellY: number): boolean =>
    collision.isSolid(cellX, cellY) ||
    (collision.hasBomb(cellX, cellY) && !exits.some((c) => c.x === cellX && c.y === cellY));

  // `landOn` finishes exactly at a safe corridor edge after a free sweep.
  const travel = (axis: Axis, sign: Sign, distance: number, landOn?: number): Slide => {
    const result = slide(axis, sign, distance, pos, blocksCell);
    const value = landOn !== undefined && !result.blocked ? landOn : result.value;
    const next: Point = axis === "x" ? { x: value, y: pos.y } : { x: pos.x, y: value };
    recordSegment(path, pos, next);
    pos = next;
    exits = overlappingCells(pos, exits);
    return result;
  };

  const { axis, sign } = MOVES[direction];
  const across: Axis = axis === "x" ? "y" : "x";

  // In a constrained lane, spend a small part of the same distance budget on
  // recentering. No correction is made in open space or beyond the near-center band.
  const center = Math.floor(pos[across]) + 0.5;
  const centerOffset = center - pos[across];
  let alignSpent = 0;
  if (Math.abs(centerOffset) > EPSILON && Math.abs(centerOffset) <= SOFT_ALIGN_MAX_OFFSET &&
    (cellBlocked(axis, Math.floor(pos[axis]), Math.floor(pos[across]) - 1, blocksCell) &&
      cellBlocked(axis, Math.floor(pos[axis]), Math.floor(pos[across]) + 1, blocksCell))) {
    const amount = Math.min(Math.abs(centerOffset), budget * SOFT_ALIGN_BUDGET_FRACTION);
    const alignSign = centerOffset > 0 ? 1 : -1;
    const target = pos[across] + alignSign * amount;
    // Optional recentering must not prevent a clear heading out of player contact.
    const destination = across === "x" ? { x: target, y: pos.y } : { x: pos.x, y: target };
    if (!participants?.some(other => other !== input && playerBodySegmentBlocked(pos, destination, other.movement)) &&
      !stationaryBodies?.some(body => playerBodySegmentBlocked(pos, destination, body))) {
      const aligned = travel(across, alignSign, amount);
      alignSpent = Math.abs(aligned.value - startOf(movement, across));
    }
  }

  const preview = slide(axis, sign, budget - alignSpent, pos, blocksCell);
  const turnLookahead = turnBufferMs > 0
    ? slide(axis, sign, Math.max(budget - alignSpent, EARLY_TURN_LOOKAHEAD), pos, blocksCell) : preview;
  const previewLanes = laneRange(pos[across]);
  const cornerTarget = turnLookahead.blocked && cellBlocked(axis, turnLookahead.enterIndex, previewLanes.lo, blocksCell)
    ? previewLanes.hi + BODY_HALF_SIZE : previewLanes.lo + 1 - BODY_HALF_SIZE;
  const clearableCorner = turnLookahead.blocked && previewLanes.hi - previewLanes.lo === 1 &&
    cellBlocked(axis, turnLookahead.enterIndex, previewLanes.lo, blocksCell) !==
      cellBlocked(axis, turnLookahead.enterIndex, previewLanes.hi, blocksCell) &&
    Math.abs(pos[across] - cornerTarget) <= CORNER_ASSIST_MAX_OFFSET + EPSILON;
  const priorMove = lastTravelDirection !== "none" ? MOVES[lastTravelDirection] : undefined;
  const approachFirst = turnLookahead.blocked && turnBufferMs > 0 &&
    (!clearableCorner || (priorMove?.sign ?? 0) * (cornerTarget - pos[across]) > 0) &&
    lastTravelDirection !== "none" && MOVES[lastTravelDirection].axis !== axis &&
    Math.abs(turnLookahead.value - pos[axis]) <= EARLY_TURN_LOOKAHEAD + EPSILON;
  const first = approachFirst ? { ...turnLookahead, value: pos[axis] } : travel(axis, sign, budget - alignSpent);
  let requestedPassageOpen = !first.blocked;
  let remaining = Math.max(0, budget - alignSpent - Math.abs(first.value - startOf(movement, axis)));

  if (first.blocked && remaining > EPSILON) {
    const lanes = laneRange(pos[across]);
    if (lanes.hi - lanes.lo === 1) {
      const loBlocked = cellBlocked(axis, first.enterIndex, lanes.lo, blocksCell);
      const hiBlocked = cellBlocked(axis, first.enterIndex, lanes.hi, blocksCell);
      // Assistance needs exactly one clear lane at the blocked entrance.
      if (loBlocked !== hiBlocked) {
        // Move only far enough for the movement body to clear the blocked
        // neighbour. Full recentering adds sideways travel and feels sticky.
        const target = loBlocked ? lanes.hi + BODY_HALF_SIZE : lanes.lo + 1 - BODY_HALF_SIZE;
        const offset = Math.abs(pos[across] - target);
        if (offset <= CORNER_ASSIST_MAX_OFFSET + EPSILON) {
          const alignDistance = Math.min(offset, remaining);
          const alignSign: Sign = target > pos[across] ? 1 : -1;
          const fullyAligned = alignDistance >= offset;
          const aligned = travel(across, alignSign, alignDistance, fullyAligned ? target : undefined);
          remaining -= Math.abs(aligned.value - (axis === "x" ? movement.y : movement.x)) - alignSpent;
          if (!aligned.blocked && fullyAligned && remaining > EPSILON) {
            const before = pos[axis];
            travel(axis, sign, remaining);
            if (Math.abs(pos[axis] - before) > EPSILON) requestedPassageOpen = true;
          }
        }
      }
    }
  }

  // An early perpendicular press remains the requested direction. While its
  // entrance is closed, continue the previous heading for a short, bounded
  // distance, probing the requested passage after each collision-safe sweep.
  if (!requestedPassageOpen &&
    turnBufferMs > 0 && lastTravelDirection !== "none" &&
    MOVES[lastTravelDirection].axis !== axis && remaining > EPSILON) {
    const prior = MOVES[lastTravelDirection];
    const approachBudget = Math.min(remaining, speed * Math.min(turnBufferMs, elapsedMs) / 1000, EARLY_TURN_MAX_APPROACH);
    let approached = 0;
    while (approached + EPSILON < approachBudget) {
      const step = Math.min(0.01, approachBudget - approached);
      const before = pos[prior.axis];
      travel(prior.axis, prior.sign, step);
      const actual = Math.abs(pos[prior.axis] - before);
      approached += actual;
      if (actual + EPSILON < step) break;
      const probe = slide(axis, sign, EARLY_TURN_LOOKAHEAD, pos, blocksCell);
      if (!probe.blocked) {
        const beforeTurn = pos[axis];
        travel(axis, sign, remaining - approached);
        if (Math.abs(pos[axis] - beforeTurn) > EPSILON) requestedPassageOpen = true;
        break;
      }
    }
  }
  if (requestedPassageOpen && Math.abs(pos[axis] - startOf(movement, axis)) > EPSILON) {
    lastTravelDirection = direction;
    turnBufferMs = 0;
  } else if (Math.abs(pos[across] - startOf(movement, across)) > EPSILON && turnBufferMs === 0) {
    lastTravelDirection = direction;
  }
  turnBufferMs = Math.max(0, turnBufferMs - elapsedMs);
  return finish();
}

/** Propose terrain-safe routes, then sweep the combat bodies simultaneously. */
export function movePlayers(inputs: readonly MovePlayerInput[], stationaryBodies: readonly Point[] = []): MovePlayerResult[] {
  if (!playersMayContact(inputs, stationaryBodies)) return inputs.map(movePlayer);

  const results = inputs.map(input => moveAlongTerrain(input, inputs, stationaryBodies));
  const paths: PlayerPath[] = inputs.map((input, index) => ({
    origin: input.movement,
    path: results[index]!.path,
    speed: input.speed,
  }));
  for (const origin of stationaryBodies) paths.push({ origin, path: [], speed: 0 });

  const stops = resolvePlayerPaths(paths);
  for (let index = 0; index < stops.length; index++) {
    const stop = stops[index];
    if (!stop) continue;
    const input = inputs[index]!;
    const proposal = results[index]!;
    const path = proposal.path.slice(0, stop.segment);
    recordSegment(path, proposal.path[stop.segment]!.from, stop.point);

    let exits = overlappingCells(input.movement, input.movement.bombExitCells);
    for (const { to } of path) exits = overlappingCells(to, exits);
    const movement: MovementState = { ...proposal.movement, ...stop.point, bombExitCells: exits };
    if (movement.lastTravelDirection !== undefined && input.direction !== "none") {
      const steering = beginSteering(input.movement, input.direction);
      const { axis, sign } = MOVES[input.direction];
      const travelled = path.some(({ from, to }) => sign * (to[axis] - from[axis]) > EPSILON);
      movement.lastTravelDirection = travelled || (path.length > 0 && steering.turnBufferMs === 0)
        ? input.direction : steering.lastTravelDirection;
      movement.turnBufferMs = travelled ? 0 : Math.max(0, steering.turnBufferMs - input.elapsedMs);
    }
    results[index] = { movement, path };
  }
  return results;
}

function playersMayContact(inputs: readonly MovePlayerInput[], stationaryBodies: readonly Point[]): boolean {
  for (let index = 0; index < inputs.length; index++) {
    const a = inputs[index]!;
    const aTravel = a.direction === "none" ? 0 : a.speed * a.elapsedMs / 1000;
    for (let otherIndex = index + 1; otherIndex < inputs.length; otherIndex++) {
      const b = inputs[otherIndex]!;
      const bTravel = b.direction === "none" ? 0 : b.speed * b.elapsedMs / 1000;
      if (playerBodiesMayContact(a.movement, b.movement, aTravel + bTravel)) return true;
    }
    if (stationaryBodies.some(body => playerBodiesMayContact(a.movement, body, aTravel))) return true;
  }
  return false;
}

function beginSteering(movement: MovementState, direction: Direction): {
  lastTravelDirection: Direction;
  turnBufferMs: number;
} {
  const lastTravelDirection = movement.lastTravelDirection ?? "none";
  if (direction === "none") return { lastTravelDirection: "none", turnBufferMs: 0 };
  let turnBufferMs = movement.turnBufferMs ?? 0;
  if (movement.lastRequestedDirection !== undefined && movement.lastRequestedDirection !== "none" &&
    direction !== movement.lastRequestedDirection) {
    const previous = lastTravelDirection === "none" ? undefined : MOVES[lastTravelDirection];
    turnBufferMs = previous && previous.axis !== MOVES[direction].axis ? EARLY_TURN_BUFFER_MS : 0;
  }
  return { lastTravelDirection, turnBufferMs };
}

/** Whether the body centred on `point` overlaps `cell` with positive area. */
export function bodyOverlapsCell(point: Point, cell: Cell): boolean {
  return (
    point.x + BODY_HALF_SIZE > cell.x + EPSILON &&
    point.x - BODY_HALF_SIZE < cell.x + 1 - EPSILON &&
    point.y + BODY_HALF_SIZE > cell.y + EPSILON &&
    point.y - BODY_HALF_SIZE < cell.y + 1 - EPSILON
  );
}

/** The preserved 0.7-tile damage footprint, independent of movement clearance. */
export function hurtboxOverlapsCell(point: Point, cell: Cell): boolean {
  return point.x + HURTBOX_HALF_SIZE > cell.x + EPSILON &&
    point.x - HURTBOX_HALF_SIZE < cell.x + 1 - EPSILON &&
    point.y + HURTBOX_HALF_SIZE > cell.y + EPSILON &&
    point.y - HURTBOX_HALF_SIZE < cell.y + 1 - EPSILON;
}

/** Swept hurtbox contact along the server's axis-aligned movement path. */
export function hurtboxPathTouchesCell(path: readonly Point[], cell: Cell): boolean {
  for (let i = 0; i < path.length; i++) {
    const from = path[i]!;
    const to = path[i + 1] ?? from;
    if (Math.max(from.x, to.x) + HURTBOX_HALF_SIZE > cell.x + EPSILON &&
      Math.min(from.x, to.x) - HURTBOX_HALF_SIZE < cell.x + 1 - EPSILON &&
      Math.max(from.y, to.y) + HURTBOX_HALF_SIZE > cell.y + EPSILON &&
      Math.min(from.y, to.y) - HURTBOX_HALF_SIZE < cell.y + 1 - EPSILON) return true;
  }
  return false;
}

/**
 * Give a player the right to walk out of a bomb just placed on `cell`, if their
 * body overlaps it. The bomb rules (B3) call this once per player at placement.
 * Players that do not overlap the cell get no allowance and can never enter it.
 */
export function grantBombExit(movement: MovementState, cell: Cell): MovementState {
  const copy = movement.bombExitCells.map((c) => ({ x: c.x, y: c.y }));
  const already = copy.some((c) => c.x === cell.x && c.y === cell.y);
  if (!already && bodyOverlapsCell(movement, cell)) copy.push({ x: cell.x, y: cell.y });
  return { x: movement.x, y: movement.y, bombExitCells: copy };
}

/**
 * Cells the movement body overlapped (positive area) along `path`, sorted by
 * row then column. Damage checks use the independent swept hurtbox instead.
 */
export function getPathCells(path: readonly PathSegment[]): Cell[] {
  const seen = new Map<string, Cell>();
  for (const { from, to } of path) {
    const xs = cellSpan(Math.min(from.x, to.x) - BODY_HALF_SIZE, Math.max(from.x, to.x) + BODY_HALF_SIZE);
    const ys = cellSpan(Math.min(from.y, to.y) - BODY_HALF_SIZE, Math.max(from.y, to.y) + BODY_HALF_SIZE);
    for (let y = ys.lo; y <= ys.hi; y++) {
      for (let x = xs.lo; x <= xs.hi; x++) seen.set(`${x},${y}`, { x, y });
    }
  }
  return [...seen.values()].sort((a, b) => a.y - b.y || a.x - b.x);
}

type Slide = { value: number; blocked: boolean; enterIndex: number };

/**
 * Slide the body along one axis by up to `distance`, stopping flush against the
 * first blocking cell. Only cells the leading edge newly enters are tested, so a
 * body that already overlaps a cell (for example a bomb it may leave) can walk off.
 */
function slide(
  axis: Axis,
  sign: Sign,
  distance: number,
  pos: Point,
  blocksCell: (cellX: number, cellY: number) => boolean,
): Slide {
  const along = pos[axis];
  const lanes = laneRange(pos[axis === "x" ? "y" : "x"]);
  const edge = along + sign * BODY_HALF_SIZE;
  const targetEdge = edge + sign * distance;
  let boundary = sign > 0 ? Math.ceil(edge - EPSILON) : Math.floor(edge + EPSILON);

  for (;;) {
    const crosses = sign > 0 ? targetEdge > boundary : targetEdge < boundary;
    if (!crosses) return { value: along + sign * distance, blocked: false, enterIndex: -1 };

    const enterIndex = sign > 0 ? boundary : boundary - 1;
    for (let lane = lanes.lo; lane <= lanes.hi; lane++) {
      if (cellBlocked(axis, enterIndex, lane, blocksCell)) {
        const flush = boundary - sign * BODY_HALF_SIZE;
        const value = sign > 0 ? Math.max(along, flush) : Math.min(along, flush);
        return { value, blocked: true, enterIndex };
      }
    }
    boundary += sign;
  }
}

function cellBlocked(
  axis: Axis,
  alongIndex: number,
  laneIndex: number,
  blocksCell: (cellX: number, cellY: number) => boolean,
): boolean {
  return axis === "x" ? blocksCell(alongIndex, laneIndex) : blocksCell(laneIndex, alongIndex);
}

/** Inclusive range of cell indexes a body centred at `center` overlaps on one axis. */
function laneRange(center: number): { lo: number; hi: number } {
  return cellSpan(center - BODY_HALF_SIZE, center + BODY_HALF_SIZE);
}

function cellSpan(min: number, max: number): { lo: number; hi: number } {
  return { lo: Math.floor(min + EPSILON), hi: Math.max(Math.floor(min + EPSILON), Math.ceil(max - EPSILON) - 1) };
}

function overlappingCells(point: Point, cells: readonly Cell[]): Cell[] {
  return cells.filter((cell) => bodyOverlapsCell(point, cell)).map((cell) => ({ x: cell.x, y: cell.y }));
}

function startOf(movement: MovementState, axis: Axis): number {
  return axis === "x" ? movement.x : movement.y;
}

function recordSegment(path: PathSegment[], from: Point, to: Point): void {
  if (from.x === to.x && from.y === to.y) return;
  path.push({ from: { x: from.x, y: from.y }, to: { x: to.x, y: to.y } });
}

function assertValidInput(
  movement: MovementState,
  direction: Direction,
  speed: number,
  elapsedMs: number,
): void {
  if (!Number.isFinite(movement.x) || !Number.isFinite(movement.y)) {
    throw new RangeError("movement position must be finite");
  }
  if (direction !== "none" && !Object.hasOwn(MOVES, direction)) {
    throw new RangeError(`unknown direction: ${String(direction)}`);
  }
  if (!Number.isFinite(speed) || speed < 0) throw new RangeError("speed must be finite and >= 0");
  if (!Number.isFinite(elapsedMs) || elapsedMs < 0) throw new RangeError("elapsedMs must be finite and >= 0");
}
