import { ARENA, FRAMES, TILE_SIZE, frameTransform, namePlacement, type Point } from "./geometry.js";
import type { FixtureEntity, FixturePlayer } from "./fixture.js";

// At contact the centres are 30.8 logical pixels apart. The two largest
// opposing opaque sprite overhangs occupy 42.25 pixels before scaling.
export const COMBAT_PLAYER_ART_SCALE = 0.72;
export const COMBAT_PLAYER_ART_ORIGIN = `${FRAMES.player.anchorX}px ${FRAMES.player.anchorY}px`;
const MAX_LABEL_WIDTH = 116;
const LABEL_GAP = 4;
const LABEL_CLEARANCE = 45;
const ART_HALF_WIDTH = 16;
const ART_TOP = 40;
const ART_BOTTOM = 6;

// "ELIMINATED" and "PROTECTED" need this much room under a short name.
const STATUS_LABEL_WIDTH = 74;

export function combatLabelWidth(player: Readonly<Pick<FixturePlayer, "name" | "eliminated" | "protected">>): number {
  const minimum = player.eliminated || player.protected ? STATUS_LABEL_WIDTH : 44;
  return Math.min(MAX_LABEL_WIDTH, Math.max(minimum, 12 + 13 * player.name.length));
}

function labelHeight(player: Readonly<FixturePlayer>): number {
  return player.eliminated || player.protected ? 32 : 22;
}

export function combatPlayerTransform(point: Readonly<Point>): string {
  return `${frameTransform(point, "player")} scale(${COMBAT_PLAYER_ART_SCALE})`;
}

export function combatNamePlacement(player: Readonly<FixturePlayer>) {
  const placement = namePlacement(player, player.nameOffset, LABEL_CLEARANCE);
  if (!player.nameOffset) return placement;
  const { x, y } = placement;
  const groundX = placement.startX;
  const groundY = placement.startY + LABEL_CLEARANCE;
  const half = combatLabelWidth(player) / 2;
  const top = y - labelHeight(player);
  let startX = groundX;
  let startY = groundY - ART_TOP;
  if (top >= groundY + ART_BOTTOM) {
    startY = groundY + ART_BOTTOM;
  } else if (y > groundY - ART_TOP) {
    startX += Math.sign(x - groundX) * ART_HALF_WIDTH;
    startY = Math.max(groundY - ART_TOP, Math.min(groundY + ART_BOTTOM, (top + y) / 2));
  }
  const dx = Math.max(x - half, Math.min(x + half, startX)) - startX;
  const dy = Math.max(top, Math.min(y, startY)) - startY;
  return { x, y, startX, startY, length: Math.hypot(dx, dy), angle: Math.atan2(dy, dx) };
}

/** Place at most four bounded label slots using the same coordinates as the board. */
export function placeCombatLabels(entities: FixtureEntity[], firstPlayer: number, columns: number, rows: number): void {
  const players = entities.slice(firstPlayer).filter((entity): entity is FixturePlayer => entity.kind === "player")
    .sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  const maxY = ARENA.originY + rows * TILE_SIZE - LABEL_GAP;
  const taken = players.map(player => {
    const x = ARENA.originX + player.x * TILE_SIZE;
    const y = ARENA.originY + player.y * TILE_SIZE;
    // Envelope of the scaled character and shadow around its ground anchor.
    return { left: x - ART_HALF_WIDTH, right: x + ART_HALF_WIDTH, top: y - ART_TOP, bottom: y + ART_BOTTOM };
  });

  for (const player of players) {
    const half = combatLabelWidth(player) / 2;
    const height = labelHeight(player);
    const minX = ARENA.originX + LABEL_GAP + half;
    const maxX = ARENA.originX + columns * TILE_SIZE - LABEL_GAP - half;
    const minY = ARENA.originY + LABEL_GAP + height;
    const startX = ARENA.originX + player.x * TILE_SIZE;
    const startY = ARENA.originY + player.y * TILE_SIZE - LABEL_CLEARANCE;
    let x = Math.max(minX, Math.min(maxX, startX));
    let y = Math.max(minY, Math.min(maxY, startY));
    const clear = (center: number, bottom: number) => !taken.some(slot =>
      center + half + LABEL_GAP > slot.left && center - half - LABEL_GAP < slot.right &&
      bottom + LABEL_GAP > slot.top && bottom - height - LABEL_GAP < slot.bottom);
    if (!clear(x, y)) {
      // A closest clear slot lies at the preferred coordinate or along an
      // edge of a body or label. Prefer short offsets on the same line.
      const xs = [x];
      const ys = [y];
      for (const slot of taken) {
        xs.push(slot.left - half - LABEL_GAP, slot.right + half + LABEL_GAP);
        ys.push(slot.top - LABEL_GAP, slot.bottom + height + LABEL_GAP);
      }
      let cost = Infinity;
      for (const bottom of ys) {
        if (bottom < minY || bottom > maxY) continue;
        for (const left of xs) {
          const distance = Math.abs(startX - left) + 1.5 * Math.abs(startY - bottom);
          if (left < minX || left > maxX || distance >= cost || !clear(left, bottom)) continue;
          cost = distance;
          x = left;
          y = bottom;
        }
      }
    }
    taken.push({ left: x - half, right: x + half, top: y - height, bottom: y });
    if (x !== startX || y !== startY) player.nameOffset = { x: x - startX, y: y - startY };
  }
}
