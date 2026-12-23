import { LOBBY_COLUMNS, LOBBY_ROWS, LOBBY_SPAWNS, type LobbyPoint } from "../../shared/lobby-world.js";
import { LOBBY_TILE_PX } from "./lobby-art.js";
import { localPlay } from "../local/mode.js";

export const LOBBY_WORLD_WIDTH = LOBBY_COLUMNS * LOBBY_TILE_PX;
export const LOBBY_WORLD_HEIGHT = LOBBY_ROWS * LOBBY_TILE_PX;

// Cover the viewport with one undistorted scene. Only pan on a cropped axis,
// keeping the player in view without ever revealing space outside the artwork.
export function fitLobbyViewport(width: number, height: number, local = localPlay, player: LobbyPoint = LOBBY_SPAWNS[0]!) {
  const w = Math.max(1, Number.isFinite(width) ? width : 1);
  const h = Math.max(1, Number.isFinite(height) ? height : 1);
  const header = local ? (w < 520 ? 206 : w < 700 ? 132 : 86) : 0;
  const visible = Math.max(1, h - header);
  const scale = Math.max(w / LOBBY_WORLD_WIDTH, visible / LOBBY_WORLD_HEIGHT);
  const offset = (span: number, world: number, tile: number) =>
    Math.max(span - world * scale, Math.min(0, span / 2 - tile * LOBBY_TILE_PX * scale));
  return {
    scale, left: offset(w, LOBBY_WORLD_WIDTH, player.x),
    top: header + offset(visible, LOBBY_WORLD_HEIGHT, player.y),
  };
}
