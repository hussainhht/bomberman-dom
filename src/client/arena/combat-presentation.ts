import { ARENA, FRAMES, frameTransform, project, type Point } from "./geometry.js";
import type { FixtureEntity, FixturePlayer } from "./fixture.js";

/**
 * A character occupies the box around its logical centre. The feet stand near the
 * bottom of that box, so what is drawn is what an explosion in the box reaches.
 */
export const COMBAT_PLAYER_GROUND_OFFSET = 0.35;
// At contact the centres are 30.8 logical pixels apart. The two largest
// opposing opaque sprite overhangs occupy 42.25 pixels before scaling.
export const COMBAT_PLAYER_ART_SCALE = 0.72;
export const COMBAT_PLAYER_ART_ORIGIN = `${FRAMES.player.anchorX}px ${FRAMES.player.anchorY}px`;
const MAX_LABEL_WIDTH = 108;
const LABEL_HEIGHT = 15;
/** Just above the hair of the scaled character. */
const LABEL_CLEARANCE = 22;

export function combatPlayerTransform(point: Readonly<Point>): string {
  return `${frameTransform({ x: point.x, y: point.y + COMBAT_PLAYER_GROUND_OFFSET }, "player")} scale(${COMBAT_PLAYER_ART_SCALE})`;
}

/** An estimate wide enough for the 12px name font. It only decides when two names would overlap. */
export function combatLabelWidth(player: Readonly<Pick<FixturePlayer, "name">>): number {
  return Math.min(MAX_LABEL_WIDTH, 10 + 7.5 * player.name.length);
}

/** Middle of the name's lower edge. */
export function combatNamePosition(player: Readonly<FixturePlayer>): Point {
  const ground = project(player);
  return {
    x: ARENA.originX + ground.x,
    y: ARENA.originY + ground.y - LABEL_CLEARANCE - (player.nameLift ?? 0) * LABEL_HEIGHT,
  };
}

/** Names stay above their own head. One that would cover another name moves up a line. */
export function placeCombatLabels(entities: FixtureEntity[], firstPlayer: number): void {
  const players = entities.slice(firstPlayer).filter((entity): entity is FixturePlayer => entity.kind === "player")
    .sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  const placed: Array<Point & { width: number }> = [];
  for (const player of players) {
    const width = combatLabelWidth(player);
    const overlaps = ({ x, y }: Point) => placed.some(other =>
      Math.abs(other.x - x) < (other.width + width) / 2 && Math.abs(other.y - y) < LABEL_HEIGHT);
    for (let lift = 1; lift <= players.length && overlaps(combatNamePosition(player)); lift++) player.nameLift = lift;
    placed.push({ ...combatNamePosition(player), width });
  }
}
