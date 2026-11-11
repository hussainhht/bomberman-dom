// Provisional lobby geometry. Rendering, server collision and cosmetic boarding
// routes share these footprints; object height never changes movement rules.
export type LobbyObjectKind = "wall" | "counter" | "table" | "chair" | "plant" | "rv";
export interface LobbyObject {
  id: string; kind: LobbyObjectKind; x: number; y: number; width: number; height: number;
  solid: boolean; elevation: number; label: string;
}
export type LobbyFloor = "restaurant" | "parking" | "approach";
export interface LobbyTile { id: string; x: number; y: number; floor: LobbyFloor; solid: boolean }
export const LOBBY_COLUMNS = 12;
export const LOBBY_ROWS = 8;
export const LOBBY_DOOR = Object.freeze({ x: 9.5, y: 3.85 });
export const LOBBY_APPROACH = Object.freeze({ x: 9.5, y: 4.5 });
export const LOBBY_SPAWNS = Object.freeze([1.5, 3.5, 4.5, 6.5].map(x => Object.freeze({ x, y: 5.5 })));
export const LOBBY_OBJECTS: readonly Readonly<LobbyObject>[] = Object.freeze(([
  ...Array.from({ length: 8 }, (_, x) => ({ id: `wall-n-${x}`, kind: "wall" as const, x, y: 0, width: 1, height: 1, solid: true, elevation: 24, label: "Restaurant wall" })),
  ...Array.from({ length: 7 }, (_, i) => ({ id: `wall-w-${i}`, kind: "wall" as const, x: 0, y: i + 1, width: 1, height: 1, solid: true, elevation: 24, label: "Restaurant wall" })),
  { id: "counter", kind: "counter", x: 2, y: 1, width: 4, height: 1, solid: true, elevation: 22, label: "ORDER HERE" },
  { id: "table-west", kind: "table", x: 2, y: 3, width: 1, height: 1, solid: true, elevation: 18, label: "" },
  { id: "table-east", kind: "table", x: 5, y: 3, width: 1, height: 1, solid: true, elevation: 18, label: "" },
  { id: "seat-west", kind: "chair", x: 2, y: 4, width: 1, height: 1, solid: true, elevation: 10, label: "" },
  { id: "seat-east", kind: "chair", x: 5, y: 4, width: 1, height: 1, solid: true, elevation: 10, label: "" },
  { id: "plant", kind: "plant", x: 7, y: 1, width: 1, height: 1, solid: true, elevation: 26, label: "" },
  { id: "cooking-rv", kind: "rv", x: 8, y: 1, width: 3, height: 3, solid: true, elevation: 24, label: "THE COOKING RV" },
] satisfies LobbyObject[]).map(object => Object.freeze(object)));

export function isLobbySolid(x: number, y: number): boolean {
  return x < 0 || y < 0 || x >= LOBBY_COLUMNS || y >= LOBBY_ROWS || LOBBY_OBJECTS.some(object =>
    object.solid && x >= object.x && x < object.x + object.width && y >= object.y && y < object.y + object.height);
}
export const LOBBY_TILES: readonly Readonly<LobbyTile>[] = Object.freeze(Array.from({ length: LOBBY_COLUMNS * LOBBY_ROWS }, (_, index) => {
  const x = index % LOBBY_COLUMNS, y = Math.floor(index / LOBBY_COLUMNS);
  return Object.freeze({ id: `floor-${x}-${y}`, x, y, floor: x < 8 ? "restaurant" : y === 4 ? "approach" : "parking", solid: isLobbySolid(x, y) });
}));

export interface LobbyPoint { x: number; y: number }
import { BODY_HALF_SIZE } from "../game/movement.js";

// The lobby and combat use the same movement footprint.
export function lobbyBodyFits(point: LobbyPoint): boolean {
  for (let y = Math.floor(point.y - BODY_HALF_SIZE + 1e-8); y <= Math.floor(point.y + BODY_HALF_SIZE - 1e-8); y++)
    for (let x = Math.floor(point.x - BODY_HALF_SIZE + 1e-8); x <= Math.floor(point.x + BODY_HALF_SIZE - 1e-8); x++)
      if (isLobbySolid(x, y)) return false;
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
      if (!isLobbySolid(next.x, next.y) && !previous.has(key(next))) { previous.set(key(next), current); queue.push(next); }
    }
  }
  if (!end) return [{ ...start }];
  const cells: LobbyPoint[] = [];
  for (let p: LobbyPoint | null = end; p; p = previous.get(key(p)) ?? null) cells.unshift({ x: p.x + 0.5, y: p.y + 0.5 });
  const centre = cells[0]!;
  const horizontal = { x: centre.x, y: start.y };
  const align = lobbyBodyFits(horizontal) ? horizontal : { x: start.x, y: centre.y };
  return [{ ...start }, align, ...cells, { ...LOBBY_DOOR }];
}
