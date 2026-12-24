// Presentation coordinates only. Logical positions always remain in tile units.
export const STAGE = { width: 1280, height: 720, hud: 96, chat: 288 } as const;
// Working sample dimensions, pending mixed-art/browser review; not production exports.
export const TILE_SIZE = 44;
export const ARENA = { width: 992, height: 624, originX: 280, originY: 92 } as const;

interface ViewportSize { width: number; height: number }
interface BoardSize { columns: number; rows: number }

/** Fit the full logical board, with room for unscaled HUD and controls. */
export function fitArenaViewport(viewport: ViewportSize, map: BoardSize, playerCount = 4, touch = false) {
  const width = Math.max(1, viewport.width);
  const height = Math.max(1, viewport.height);
  const boardWidth = Math.max(1, map.columns) * TILE_SIZE;
  const boardHeight = Math.max(1, map.rows) * TILE_SIZE;
  if (touch) {
    // Match the compact roster and pad in touch.css. On a wide screen the
    // thumbs can stay beside the board, leaving its entire height available.
    const wide = width >= 560 && width > height;
    const margin = wide ? 166 : 6;
    const top = wide ? 54 : 54 + (playerCount > 2 ? 2 : 1) * 54;
    const bottom = wide ? 6 : 174;
    const available = Math.max(1, height - top - bottom);
    const scale = Math.min(Math.max(1, width - margin * 2) / boardWidth, available / boardHeight);
    return {
      mode: wide ? "sides" as const : "grid" as const,
      scale, boardWidth, boardHeight, left: (width - boardWidth * scale) / 2,
      top: top + (available - boardHeight * scale) / 2,
    };
  }
  const margin = width < 700 ? 8 : 14;
  const clockHeight = 60;
  const footerHeight = Math.min(44, height * 0.22);
  const heightLimit = Math.max(1, height - clockHeight - footerHeight);
  const sideSpace = (width - Math.min(width - margin * 2, heightLimit * boardWidth / boardHeight)) / 2;
  const mode = sideSpace >= 188 && height >= 234 ? "sides" : width >= 640 ? "rows" : "grid";
  const hudRows = mode === "sides" ? 0 : mode === "grid" && playerCount > 2 ? 2 : 1;
  const topInset = Math.min(clockHeight + hudRows * 65, height * 0.75);
  const availableHeight = height - topInset - footerHeight;
  const scale = Math.min(Math.max(1, width - margin * 2) / boardWidth, availableHeight / boardHeight);
  return {
    mode, scale, boardWidth, boardHeight,
    left: (width - boardWidth * scale) / 2,
    top: topInset + (availableHeight - boardHeight * scale) / 2,
  };
}

export type ArenaViewportFit = ReturnType<typeof fitArenaViewport>;

export function arenaBoardStyle(fit: ArenaViewportFit) {
  return {
    "--arena-origin-x": `${ARENA.originX}px`,
    "--arena-origin-y": `${ARENA.originY}px`,
    "--arena-scale": String(fit.scale),
    width: `${fit.boardWidth}px`,
    height: `${fit.boardHeight}px`,
    transform: `translate(${fit.left}px, ${fit.top}px) scale(${fit.scale})`,
  };
}

/** Keep the complete selected map inside the existing arena viewport. */
export function arenaMapScale(rows: number): number {
  return Math.min(1, (ARENA.height - 24) / (ARENA.originY + rows * TILE_SIZE));
}
export const FRAMES = {
  floor: { width: TILE_SIZE, height: TILE_SIZE, anchorX: TILE_SIZE / 2, anchorY: TILE_SIZE / 2 },
  obstacle: { width: TILE_SIZE, height: TILE_SIZE, anchorX: TILE_SIZE / 2, anchorY: TILE_SIZE / 2 },
  bomb: { width: 48, height: 48, anchorX: 24, anchorY: 40 },
  flame: { width: TILE_SIZE, height: TILE_SIZE, anchorX: TILE_SIZE / 2, anchorY: TILE_SIZE / 2 },
  pickup: { width: 32, height: 40, anchorX: 16, anchorY: 32 },
  player: { width: 48, height: 64, anchorX: 24, anchorY: 56 },
} as const;

export interface Point { x: number; y: number }

export function project({ x, y }: Readonly<Point>): Point {
  return { x: x * TILE_SIZE, y: y * TILE_SIZE };
}

export function cellCenter(column: number, row: number): Point {
  return { x: column + 0.5, y: row + 0.5 };
}

export function framePosition(point: Readonly<Point>, frame: keyof typeof FRAMES): Point {
  const ground = project(point);
  const anchor = FRAMES[frame];
  return {
    x: ARENA.originX + ground.x - anchor.anchorX,
    y: ARENA.originY + ground.y - anchor.anchorY,
  };
}

export function frameTransform(point: Readonly<Point>, frame: keyof typeof FRAMES): string {
  const { x, y } = framePosition(point, frame);
  return `translate(${x}px, ${y}px)`;
}

export function fitStage(width: number, height: number, stageHeight: number = STAGE.height) {
  const scale = Math.min(width / STAGE.width, height / stageHeight, 2);
  return {
    scale,
    left: (width - STAGE.width * scale) / 2,
    top: (height - stageHeight * scale) / 2,
    small: width < 1024 || height < 576,
  };
}

// Back-to-front ground depth, then layer and stable ID for coincident entities.
// Sprite height never changes the logical depth. CSS uses this DOM order.
export function compareDepth(
  a: Readonly<Point & { id: string; kind: string }>,
  b: Readonly<Point & { id: string; kind: string }>,
): number {
  return a.y - b.y
    || displayLayer(a.kind) - displayLayer(b.kind)
    || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

// Name placement is presentation only. Offset leaders start above the player's
// fixed frame; their endpoints never change the logical center or ground anchor.
export function namePlacement(point: Readonly<Point>, offset: Readonly<Point> = { x: 0, y: 0 }, clearance = 60) {
  const ground = project(point);
  const start = { x: ARENA.originX + ground.x, y: ARENA.originY + ground.y - clearance };
  return {
    x: start.x + offset.x, y: start.y + offset.y,
    startX: start.x, startY: start.y,
    length: Math.hypot(offset.x, offset.y), angle: Math.atan2(offset.y, offset.x),
  };
}

// Ground hazards sit beneath solids/players at an equal footprint. The normal
// ground-depth ordering still applies; this is presentation, not collision Z.
function displayLayer(kind: string): number {
  return kind === "flame" ? 0 : kind === "player" ? 2 : kind === "effect" ? 3 : 1;
}

export function entityFrame(kind: "wall" | "block" | "player" | "bomb" | "flame" | "pickup" | "warning" | "effect"): keyof typeof FRAMES {
  if (kind === "warning") return "bomb";
  if (kind === "effect") return "floor";
  return kind === "wall" || kind === "block" ? "obstacle" : kind;
}

export const DIRECTION_ROWS: Record<string, number> = {
  up: 0,
  right: 1,
  down: 2,
  left: 3,
};

export function getPlayerSpritePosition(player: {
  appearance?: string | undefined;
  facing?: "up" | "right" | "down" | "left" | undefined;
  moving?: boolean | undefined;
  eliminated?: boolean | undefined;
  frame?: number | undefined;
  idleAnimation?: "base" | "beanie" | "yo" | "phone" | "purity" | "tie" | "wipe" | "smile" | undefined;
}): string {
  const row = DIRECTION_ROWS[player.facing ?? "down"] ?? 2;
  // Selected animated idles have their own sheet bounds; walks remain six frames.
  const animate = player.appearance === "walter" || player.appearance === "gus" || player.appearance === "jesse"
    ? !player.eliminated : player.moving;
  const frame = player.frame ?? 0;
  const columns = !player.moving && player.appearance === "gus"
    ? player.idleAnimation === "wipe" ? 12 : player.idleAnimation === "tie" ? 8 : player.idleAnimation === "smile" ? 6 : 4
    : !player.moving && player.appearance === "walter" && player.idleAnimation === "purity" ? 24
    : !player.moving && player.appearance === "jesse" && (player.idleAnimation === "beanie" || player.idleAnimation === "phone") ? 8 : 6;
  const col = animate && Number.isInteger(frame) && frame >= 0 && frame < columns ? frame : 0;
  return `${-col * 48}px ${-row * 64}px`;
}
