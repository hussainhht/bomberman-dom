import { LOBBY_COLUMNS, LOBBY_ROWS } from "../../shared/lobby-world.js";
import { LOBBY_TILE_PX } from "./lobby-art.js";
import { localPlay } from "../local/mode.js";
import { touchEnabled } from "../input/touch.js";

export const LOBBY_WORLD_WIDTH = LOBBY_COLUMNS * LOBBY_TILE_PX;
export const LOBBY_WORLD_HEIGHT = LOBBY_ROWS * LOBBY_TILE_PX;

// A camera, not a map resize. Reserve screen space for the independently sized
// HUD, then fit the complete authoritative floor and a small scenery margin.
// Extra aspect-ratio coverage extends the restaurant and the small forecourt.
export function fitLobbyViewport(width: number, height: number, local = localPlay, touch = touchEnabled) {
  const w = Math.max(1, Number.isFinite(width) ? width : 1);
  const h = Math.max(1, Number.isFinite(height) ? height : 1);
  // Reserve the wrapped local toolbar and the chat / leave strip at the bottom.
  const top = local ? (w < 520 ? 206 : w < 700 ? 120 : 86) : (w < 700 ? 164 : 88);
  const wide = touch && w >= 560 && w > h;
  const bottom = touch && !wide ? 222 : local || touch ? 56 : (h < 500 ? 42 : 38);
  const availableHeight = Math.max(1, h - top - bottom);
  const scale = Math.min(Math.max(1, w - (wide ? 324 : 24)) / (LOBBY_WORLD_WIDTH + 16), availableHeight / (LOBBY_WORLD_HEIGHT + 16));
  const left = (w - LOBBY_WORLD_WIDTH * scale) / 2;
  const y = top + (availableHeight - LOBBY_WORLD_HEIGHT * scale) / 2;
  return { scale, left, top: y, sceneryLeft: -left / scale, sceneryTop: -y / scale,
    sceneryWidth: w / scale, sceneryHeight: h / scale };
}
