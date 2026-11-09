import { LOBBY_COLUMNS, LOBBY_ROWS } from "../../shared/lobby-world.js";
import { LOBBY_TILE_PX } from "./lobby-art.js";

export const LOBBY_WORLD_WIDTH = LOBBY_COLUMNS * LOBBY_TILE_PX;
export const LOBBY_WORLD_HEIGHT = LOBBY_ROWS * LOBBY_TILE_PX;

// A camera, not a map resize. Reserve screen space for the independently sized
// HUD, then fit the complete authoritative floor and a small scenery margin.
// Extra aspect-ratio coverage belongs to the repeating decorative backlot.
export function fitLobbyViewport(width: number, height: number) {
  const w = Math.max(1, Number.isFinite(width) ? width : 1);
  const h = Math.max(1, Number.isFinite(height) ? height : 1);
  const top = w < 700 ? 164 : 104;
  const bottom = h < 500 ? 42 : 64;
  const availableHeight = Math.max(1, h - top - bottom);
  const scale = Math.min(Math.max(1, w - 32) / (LOBBY_WORLD_WIDTH + 56), availableHeight / (LOBBY_WORLD_HEIGHT + 28));
  const left = (w - LOBBY_WORLD_WIDTH * scale) / 2;
  const y = top + (availableHeight - LOBBY_WORLD_HEIGHT * scale) / 2;
  return { scale, left, top: y, sceneryLeft: -left / scale, sceneryTop: -y / scale,
    sceneryWidth: w / scale, sceneryHeight: h / scale };
}
