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
 * - `x`, `y`: centre of the 0.7-tile body, in tile units.
 * - `bombExitCells`: cells holding a bomb that this player may still walk out
 *   of. An entry exists only while the body overlaps that cell; it is dropped
 *   once the body fully clears it and cannot be re-entered.
 */
export type MovementState = {
  x: number;
  y: number;
  bombExitCells: readonly Cell[];
};

/**
 * Proposed collision lookup, supplied by the caller (server rules or browser
 * prediction). Arguments are integer cell indexes.
 * - `isSolid`: walls, intact blocks and anything outside the map. It MUST return
 *   true for out-of-bounds cells; movement does not know the grid size.
 * - `hasBomb`: a bomb occupies the cell. Bombs block everyone except a player
 *   holding an exit allowance for that cell.
 * Other players are deliberately absent: players pass through each other.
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

export const BODY_SIZE = 0.7;
export const BODY_HALF_SIZE = BODY_SIZE / 2;
export const BASE_SPEED_TILES_PER_SECOND = 3;
export const CORNER_ASSIST_MAX_OFFSET = 0.2;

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
  const { movement, direction, speed, elapsedMs, collision } = input;
  assertValidInput(movement, direction, speed, elapsedMs);

  let pos: Point = { x: movement.x, y: movement.y };
  let exits = overlappingCells(pos, movement.bombExitCells);

  const budget = (speed * elapsedMs) / 1000;
  if (direction === "none" || budget <= 0) {
    return { movement: { x: pos.x, y: pos.y, bombExitCells: exits }, path: [] };
  }

  const blocksCell = (cellX: number, cellY: number): boolean =>
    collision.isSolid(cellX, cellY) ||
    (collision.hasBomb(cellX, cellY) && !exits.some((c) => c.x === cellX && c.y === cellY));

  const path: PathSegment[] = [];
  // `landOn` replaces the computed end value when the body is meant to finish
  // exactly on a corridor centreline; it is only honoured if the slide was free.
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

  const first = travel(axis, sign, budget);
  let remaining = Math.max(0, budget - Math.abs(first.value - startOf(movement, axis)));

  if (first.blocked && remaining > EPSILON) {
    const lanes = laneRange(pos[across]);
    if (lanes.hi - lanes.lo === 1) {
      const loBlocked = cellBlocked(axis, first.enterIndex, lanes.lo, blocksCell);
      const hiBlocked = cellBlocked(axis, first.enterIndex, lanes.hi, blocksCell);
      // Assistance needs exactly one clear lane at the blocked entrance.
      if (loBlocked !== hiBlocked) {
        const center = (loBlocked ? lanes.hi : lanes.lo) + 0.5;
        const offset = Math.abs(pos[across] - center);
        if (offset <= CORNER_ASSIST_MAX_OFFSET + EPSILON) {
          const alignDistance = Math.min(offset, remaining);
          const alignSign: Sign = center > pos[across] ? 1 : -1;
          const fullyAligned = alignDistance >= offset;
          const aligned = travel(across, alignSign, alignDistance, fullyAligned ? center : undefined);
          remaining -= alignDistance;
          if (!aligned.blocked && fullyAligned && remaining > EPSILON) {
            travel(axis, sign, remaining);
          }
        }
      }
    }
  }

  return { movement: { x: pos.x, y: pos.y, bombExitCells: exits }, path };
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
 * Cells the body overlapped (positive area) along `path`, sorted by row then
 * column. A later damage check can intersect this with active flame cells.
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
