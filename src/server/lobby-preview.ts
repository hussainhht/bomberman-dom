// The older room store's lobby walk. The live server uses createLobbyStepper with its own rooms.
import { movePlayer } from "../game/movement.js";
import { createLobbyStepper, DEFAULT_LOBBY_MOTION, type LobbyMotionConfig } from "./lobby-movement.js";
import { getRoom } from "./rooms.js";

export function createLobbyMovement(settings: LobbyMotionConfig = { ...DEFAULT_LOBBY_MOTION, columns: 12, rows: 8 }) {
  // The historical preview retains its empty bounds and sample slots; applying
  // furniture to its old isometric background would create invisible blockers.
  const collision = { isSolid: (x: number, y: number) => x < 0 || y < 0 || x >= settings.columns || y >= settings.rows, hasBomb: () => false };
  return createLobbyStepper(settings, { getRoom, deadline: room => room.deadlineMs, spawn: index => ({ x: 1.5 + index * 2, y: 3.5 }),
    move: (from, direction, distance) => movePlayer({
      movement: { ...from, bombExitCells: [] }, direction, speed: distance, elapsedMs: 1000, collision,
    }).movement,
  });
}

export type LobbyMovement = ReturnType<typeof createLobbyMovement>;
