import { TILE_SIZE, type ArenaViewportFit, type Point } from "../arena/geometry.js";
import { COMBAT_PLAYER_ART_SCALE, COMBAT_PLAYER_GROUND_OFFSET } from "../arena/combat-presentation.js";

/** A sprite frame is 64 logical pixels tall. */
const FRAME_HEIGHT = 64;

/**
 * Where the camera ends its move. The winner's feet land on a fixed mark in the
 * viewport, at the size the performer is drawn, so the board sprite and the
 * performer change places without a jump.
 */
export function victoryCamera(viewport: { width: number; height: number }, fit: ArenaViewportFit, winner: Readonly<Point> | null) {
  const performerHeight = Math.round(Math.max(96, Math.min(viewport.height * 0.34, viewport.width * 0.44)));
  const scale = Math.max(fit.scale, performerHeight / (FRAME_HEIGHT * COMBAT_PLAYER_ART_SCALE));
  const mark = { x: viewport.width / 2, y: viewport.height * 0.67 };
  const from = `translate(${fit.left}px, ${fit.top}px) scale(${fit.scale})`;
  const to = winner
    ? `translate(${mark.x - winner.x * TILE_SIZE * scale}px, ${mark.y - (winner.y + COMBAT_PLAYER_GROUND_OFFSET) * TILE_SIZE * scale}px) scale(${scale})`
    : from;
  return { performerHeight, mark, from, to };
}
