import { headingsOf, type Direction, type Heading } from "../game/movement.js";

// Provisional lobby geometry. Rendering, server collision and cosmetic boarding
// routes share these footprints. Fractions of a tile, measured on the painting,
// so nobody walks over furniture or stops at something that is not drawn.
export type LobbyObjectKind = "wall" | "counter" | "booth" | "plant" | "rv" | "yard";
export interface LobbyObject {
  id: string; kind: LobbyObjectKind; x: number; y: number; width: number; height: number;
}
export interface LobbyPoint { x: number; y: number }

// Lobby-only composition: dining to the west, service to the east, then a
// compact RV forecourt. Combat grids and movement tuning are independent.
export const LOBBY_COLUMNS = 20;
export const LOBBY_ROWS = 10;
export const LOBBY_RESTAURANT_COLUMNS = 15;
export const LOBBY_EXIT = Object.freeze({ x: 14.25, y: 6.75 });
export const LOBBY_DOOR = Object.freeze({ x: 18.09, y: 4.95 });
export const LOBBY_APPROACH = Object.freeze({ x: LOBBY_DOOR.x, y: LOBBY_EXIT.y });
export const LOBBY_SPAWNS = Object.freeze([
  { x: 8.35, y: 5.4 }, { x: 11.55, y: 5.4 }, { x: 7.3, y: 9.15 }, { x: 11.4, y: 8.35 },
].map(point => Object.freeze(point)));

/** What a standing character covers on the floor, around the point between their feet. */
export const LOBBY_FEET = Object.freeze({ halfWidth: 0.27, above: 0.2, below: 0.06 });

// Pixel positions on the 1536 x 1024 dining room, 102.4 px per tile.
export const LOBBY_OBJECTS: readonly Readonly<LobbyObject>[] = Object.freeze(([
  { id: "wall-w", kind: "wall", x: 0, y: 0, width: 0.26, height: 10 },
  { id: "wall-s", kind: "wall", x: 0, y: 9.73, width: 15, height: 0.27 },
  { id: "wall-ne", kind: "wall", x: 14.77, y: 0, width: 0.23, height: 5.92 },
  { id: "wall-se", kind: "wall", x: 14.77, y: 7.48, width: 0.23, height: 2.52 },
  { id: "windows", kind: "wall", x: 0, y: 0, width: 7.35, height: 2.27 },
  { id: "plant-nw", kind: "plant", x: 0.3, y: 1.8, width: 0.68, height: 0.8 },
  { id: "plant-n", kind: "plant", x: 6.6, y: 1.8, width: 0.68, height: 0.8 },
  // Its leaves stand in front of the floor behind the pot.
  { id: "plant-sw", kind: "plant", x: 0.1, y: 8.4, width: 1.08, height: 1.42 },
  { id: "counter", kind: "counter", x: 7.33, y: 0, width: 7.67, height: 3.37 },
  ...[0.57, 3.74].flatMap((x, column) => [3, 6.22].map((y, row) => ({
    id: `booth-${column}-${row}`, kind: "booth" as const, x, y, width: 2.41, height: 2.24,
  }))),
  { id: "cooking-rv", kind: "rv", x: 15, y: 2, width: 5, height: 4 },
  { id: "yard-s", kind: "yard", x: 15, y: 7.5, width: 5, height: 2.5 },
] satisfies LobbyObject[]).map(object => Object.freeze(object)));

/** Ordinary walking stays inside. Boarding continues through the open doorway. */
const DOORWAY: Readonly<LobbyObject> = Object.freeze({ id: "doorway", kind: "wall", x: 14.95, y: 5, width: 5.05, height: 3 });
const EPSILON = 1e-9;

function blockers(boarding: boolean): readonly Readonly<LobbyObject>[] {
  return boarding ? LOBBY_OBJECTS : [...LOBBY_OBJECTS, DOORWAY];
}
const WALKING = blockers(false);
const BOARDING = blockers(true);

/** Whether the feet stay clear of everything on the straight line between two points on one axis. */
function clearWalk(from: LobbyPoint, to: LobbyPoint, objects: readonly Readonly<LobbyObject>[]): boolean {
  const left = Math.min(from.x, to.x) - LOBBY_FEET.halfWidth, right = Math.max(from.x, to.x) + LOBBY_FEET.halfWidth;
  const top = Math.min(from.y, to.y) - LOBBY_FEET.above, bottom = Math.max(from.y, to.y) + LOBBY_FEET.below;
  return left >= -EPSILON && top >= -EPSILON && right <= LOBBY_COLUMNS + EPSILON && bottom <= LOBBY_ROWS + EPSILON &&
    !objects.some(object => right > object.x + EPSILON && left < object.x + object.width - EPSILON &&
      bottom > object.y + EPSILON && top < object.y + object.height - EPSILON);
}

export function lobbyBodyFits(point: LobbyPoint, boarding = false): boolean {
  return clearWalk(point, point, boarding ? BOARDING : WALKING);
}

const STEPS: Record<Heading, LobbyPoint> = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };
/** Longest sideways step around the corner of a table while one key is held. */
const CORNER_SLIP = 0.3;

/** Walk up to `distance` and stop flush against the first thing in the way. */
function slide(from: LobbyPoint, heading: Heading, distance: number): LobbyPoint {
  const step = STEPS[heading];
  const target = { x: from.x + step.x * distance, y: from.y + step.y * distance };
  if (clearWalk(from, target, WALKING)) return target;
  let free = 0, blocked = distance;
  // Halving is exact enough here: 20 rounds leave less than a millionth of a tile.
  for (let round = 0; round < 20; round++) {
    const middle = (free + blocked) / 2;
    if (clearWalk(from, { x: from.x + step.x * middle, y: from.y + step.y * middle }, WALKING)) free = middle;
    else blocked = middle;
  }
  return { x: from.x + step.x * free, y: from.y + step.y * free };
}

/** One walking step in the lobby, shared by the server and offline games. */
export function moveInLobby(from: LobbyPoint, direction: Direction, distance: number): LobbyPoint {
  const [heading, second] = headingsOf(direction);
  if (!heading || distance <= 0) return { x: from.x, y: from.y };
  if (second) {
    const share = distance * Math.SQRT1_2;
    return slide(slide(from, heading, share), second, share);
  }
  const moved = slide(from, heading, distance);
  if (Math.abs(moved.x - from.x) + Math.abs(moved.y - from.y) > 1e-4) return moved;
  // Held against a corner: step around it, whichever side is nearer.
  const step = STEPS[heading];
  const sides: readonly Heading[] = step.x === 0 ? ["left", "right"] : ["up", "down"];
  for (let slip = 0.05; slip <= CORNER_SLIP + EPSILON; slip += 0.05) {
    for (const side of sides) {
      const beside = { x: from.x + STEPS[side].x * slip, y: from.y + STEPS[side].y * slip };
      if (clearWalk(from, beside, WALKING) && clearWalk(beside, { x: beside.x + step.x * 0.1, y: beside.y + step.y * 0.1 }, WALKING)) {
        return slide(from, side, Math.min(distance, slip));
      }
    }
  }
  return moved;
}

// Boarding follows a quarter-tile lattice. Distances to the exit are the same for
// everyone, so they are measured once.
const CELL = 0.25;
const COLUMNS = LOBBY_RESTAURANT_COLUMNS / CELL;
const at = (index: number): LobbyPoint => ({ x: (index % COLUMNS) * CELL, y: Math.floor(index / COLUMNS) * CELL });
const indexOf = (x: number, y: number) => Math.round(y / CELL) * COLUMNS + Math.round(x / CELL);
const NEIGHBOURS = [1, COLUMNS, -1, -COLUMNS] as const;
let exitDistances: Map<number, number> | undefined;

function distancesToExit(): Map<number, number> {
  if (exitDistances) return exitDistances;
  const start = indexOf(LOBBY_EXIT.x, LOBBY_EXIT.y);
  const distances = new Map([[start, 0]]);
  for (const index of distances.keys()) {
    const from = at(index);
    for (const offset of NEIGHBOURS) {
      const next = index + offset;
      const to = at(next);
      if (distances.has(next) || Math.abs(to.x - from.x) > CELL || to.y < 0 || to.y > LOBBY_ROWS || !clearWalk(from, to, WALKING)) continue;
      distances.set(next, distances.get(index)! + 1);
    }
  }
  return exitDistances = distances;
}

/** From where someone stands, around the furniture, out of the exit and into the RV. */
export function lobbyBoardingRoute(start: LobbyPoint): LobbyPoint[] {
  const distances = distancesToExit();
  let entry: { index: number; corner: LobbyPoint } | undefined;
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
    const index = indexOf((Math.round(start.x / CELL) + dx) * CELL, (Math.round(start.y / CELL) + dy) * CELL);
    const steps = distances.get(index);
    if (steps === undefined || (entry && steps >= distances.get(entry.index)!)) continue;
    const point = at(index);
    const corner = [{ x: point.x, y: start.y }, { x: start.x, y: point.y }]
      .find(turn => clearWalk(start, turn, WALKING) && clearWalk(turn, point, WALKING));
    if (corner) entry = { index, corner };
  }
  if (!entry) return [{ ...start }];
  const route = [{ ...start }, entry.corner];
  let index = entry.index;
  let heading: number = NEIGHBOURS[0];
  for (let left = distances.get(index)!; left > 0; left--) {
    // Keep going straight while that still gets closer.
    const next = [heading, ...NEIGHBOURS].find(offset => distances.get(index + offset) === left - 1)!;
    if (next !== heading || route.length === 2) route.push(at(index));
    heading = next;
    index += next;
  }
  return [...route, { ...LOBBY_EXIT }, { ...LOBBY_APPROACH }, { ...LOBBY_DOOR }];
}
