import type { KeyboardHandler } from "Rel3c";
import { PLAYER_COLLISION_SIZE } from "../../game/player-collision.js";
import { BODY_SIZE } from "../../game/movement.js";
import { ARENA, TILE_SIZE } from "./geometry.js";
import type { FixtureEntity } from "./fixture.js";

/** Logical footprints, independent of sprite frames and cosmetic animation. */
export function hitboxStyle(entity: Readonly<FixtureEntity>, playerBodySize = PLAYER_COLLISION_SIZE) {
  const size = entity.kind === "player" ? playerBodySize : entity.kind === "pickup" ? 1.4 : 1;
  const center = entity.kind === "player" ? entity.collisionCenter ?? entity : entity;
  return {
    width: `${size * TILE_SIZE}px`,
    height: `${size * TILE_SIZE}px`,
    transform: `translate(${ARENA.originX + (center.x - size / 2) * TILE_SIZE}px, ${ARENA.originY + (center.y - size / 2) * TILE_SIZE}px)`,
    display: entity.kind === "player" && entity.eliminated ? "none" : "block",
  };
}

export const terrainHitboxSize = `${BODY_SIZE * TILE_SIZE}px`;

export function hitboxShortcut(toggle: () => void, forward?: KeyboardHandler): KeyboardHandler {
  return (key, event) => {
    const target = event.target;
    const editing = target instanceof Element && (target.closest("input, textarea, select, [contenteditable]") !== null);
    if (key.type === "keydown" && key.code === "KeyH" && !key.repeat && !key.isComposing
      && !key.ctrlKey && !key.altKey && !key.metaKey && !editing) {
      toggle();
      event.preventDefault();
      return;
    }
    forward?.(key, event);
  };
}
