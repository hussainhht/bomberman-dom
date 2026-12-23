// Provisional lobby geometry. Rendering, server collision and cosmetic boarding
// routes share these footprints; object height never changes movement rules.
export type LobbyObjectKind = "wall" | "counter" | "booth" | "plant" | "rv";
export interface LobbyObject {
  id: string; kind: LobbyObjectKind; x: number; y: number; width: number; height: number;
  solid: boolean; elevation: number; label: string;
}
export type LobbyFloor = "restaurant" | "parking" | "approach";
export interface LobbyTile { id: string; x: number; y: number; floor: LobbyFloor; solid: boolean }
// Lobby-only composition: dining to the west, service to the east, then a
// compact RV forecourt. Combat grids and movement tuning are independent.
export const LOBBY_COLUMNS = 20;
export const LOBBY_ROWS = 10;
export const LOBBY_RESTAURANT_COLUMNS = 15;
export const LOBBY_EXIT = Object.freeze({ x: 14.5, y: 6.5 });
export const LOBBY_DOOR = Object.freeze({ x: 18.09, y: 4.95 });
export const LOBBY_APPROACH = Object.freeze({ x: LOBBY_DOOR.x, y: LOBBY_EXIT.y });
const crossingRow = Math.floor(LOBBY_EXIT.y);
export const LOBBY_SPAWNS = Object.freeze([
  { x: 8.35, y: 5.4 }, { x: 11.55, y: 5.4 }, { x: 7.3, y: 9.15 }, { x: 11.4, y: 8.35 },
].map(point => Object.freeze(point)));

// Footprints match the artwork in assets/source/environments/pollos-restaurant.
// The east doorway and the striped crossing share a single open row.
export const LOBBY_OBJECTS: readonly Readonly<LobbyObject>[] = Object.freeze(([
  { id: "wall-w", kind: "wall", x: 0, y: 0, width: 1, height: 10, solid: true, elevation: 24, label: "Restaurant wall" },
  { id: "windows", kind: "wall", x: 1, y: 0, width: 6, height: 2, solid: true, elevation: 24, label: "Dining room windows" },
  { id: "plant", kind: "plant", x: 6, y: 2, width: 1, height: 1, solid: true, elevation: 26, label: "Planter" },
  { id: "counter", kind: "counter", x: 7, y: 0, width: 8, height: 3, solid: true, elevation: 28, label: "Service counter" },
  ...[1, 4].flatMap((x, column) => [3, 6].map((y, row) => ({ id: `booth-${column}-${row}`, kind: "booth" as const, x, y, width: 2, height: 2, solid: true, elevation: 28, label: "Dining booth" }))),
  { id: "wall-ne", kind: "wall", x: 14, y: 3, width: 1, height: crossingRow - 3, solid: true, elevation: 24, label: "Exit wall" },
  { id: "wall-se", kind: "wall", x: 14, y: crossingRow + 1, width: 1, height: LOBBY_ROWS - crossingRow - 1, solid: true, elevation: 24, label: "Exit wall" },
  { id: "cooking-rv", kind: "rv", x: 15, y: 2, width: 5, height: 4, solid: true, elevation: 24, label: "The cooking RV" },
] satisfies LobbyObject[]).map(object => Object.freeze(object)));

// Existing cosmetic boarding is allowed through the exit into the forecourt;
// ordinary authoritative walking stays inside. No second simulation is added.
export function isLobbyBoardingSolid(x: number, y: number): boolean {
  return x < 0 || y < 0 || x >= LOBBY_COLUMNS || y >= LOBBY_ROWS ||
    (x >= LOBBY_RESTAURANT_COLUMNS && y !== crossingRow) || LOBBY_OBJECTS.some(object =>
    object.solid && x >= object.x && x < object.x + object.width && y >= object.y && y < object.y + object.height);
}
export function isLobbySolid(x: number, y: number): boolean {
  return x >= LOBBY_RESTAURANT_COLUMNS || isLobbyBoardingSolid(x, y);
}
export const LOBBY_TILES: readonly Readonly<LobbyTile>[] = Object.freeze(Array.from({ length: LOBBY_COLUMNS * LOBBY_ROWS }, (_, index) => {
  const x = index % LOBBY_COLUMNS, y = Math.floor(index / LOBBY_COLUMNS);
  return Object.freeze({ id: `floor-${x}-${y}`, x, y, floor: x < LOBBY_RESTAURANT_COLUMNS ? "restaurant" : y === crossingRow ? "approach" : "parking", solid: isLobbySolid(x, y) });
}));

export interface LobbyPoint { x: number; y: number }
import { BODY_HALF_SIZE } from "../game/movement.js";

// The lobby and combat use the same movement footprint.
export function lobbyBodyFits(point: LobbyPoint, isSolid = isLobbySolid): boolean {
  for (let y = Math.floor(point.y - BODY_HALF_SIZE + 1e-8); y <= Math.floor(point.y + BODY_HALF_SIZE - 1e-8); y++)
    for (let x = Math.floor(point.x - BODY_HALF_SIZE + 1e-8); x <= Math.floor(point.x + BODY_HALF_SIZE - 1e-8); x++)
      if (isSolid(x, y)) return false;
  return true;
}

// A small breadth-first route over clear tile centres. The first axis alignment
// is checked too, so off-centre avatars never cut across furniture on boarding.
export function lobbyBoardingRoute(start: LobbyPoint): LobbyPoint[] {
  const cell = { x: Math.floor(start.x), y: Math.floor(start.y) };
  const key = (p: LobbyPoint) => `${p.x},${p.y}`;
  const queue = [cell], previous = new Map<string, LobbyPoint | null>([[key(cell), null]]);
  let end: LobbyPoint | undefined;
  for (let i = 0; i < queue.length; i++) {
    const current = queue[i]!;
    if (current.x === Math.floor(LOBBY_APPROACH.x) && current.y === Math.floor(LOBBY_APPROACH.y)) { end = current; break; }
    for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
      const next = { x: current.x + dx!, y: current.y + dy! };
      if (!isLobbyBoardingSolid(next.x, next.y) && !previous.has(key(next))) { previous.set(key(next), current); queue.push(next); }
    }
  }
  if (!end) return [{ ...start }];
  const cells: LobbyPoint[] = [];
  for (let p: LobbyPoint | null = end; p; p = previous.get(key(p)) ?? null) cells.unshift({ x: p.x + 0.5, y: p.y + 0.5 });
  const centre = cells[0]!;
  const horizontal = { x: centre.x, y: start.y };
  const align = lobbyBodyFits(horizontal, isLobbyBoardingSolid) ? horizontal : { x: start.x, y: centre.y };
  return [{ ...start }, align, ...cells, { ...LOBBY_APPROACH }, { ...LOBBY_DOOR }];
}
