import { lobbyPatrol } from "../../game/lobby-patrol.js";
import { movePlayer } from "../../game/movement.js";
import { isLobbySolid, LOBBY_COLUMNS, LOBBY_ROWS, LOBBY_SPAWNS } from "../../shared/lobby-world.js";
import type { LobbyMoveRequest, LobbyPositions } from "../../shared/protocol/lobby-movement.js";

type Member = { id: string; nickname: string; characterId: string };
const stepMs = 1000 / 60;
const collision = { isSolid: isLobbySolid, hasBomb: () => false };

export function createLocalLobby(roster: Member[], now: number) {
  const positions: LobbyPositions = {
    columns: LOBBY_COLUMNS, rows: LOBBY_ROWS,
    positions: Object.fromEntries(roster.map(({ id }, index) => [id, {
      ...LOBBY_SPAWNS[index]!, direction: "none", settledInputSeq: 0,
    }])),
  };
  let tick = 0, last = now, expires = now;
  let input: LobbyMoveRequest["payload"] = { direction: "none", inputSeq: 0 };
  return {
    roster, positions,
    move(next: LobbyMoveRequest["payload"], received: number) {
      if (next.inputSeq <= input.inputSeq) return;
      input = next;
      expires = received + 500;
    },
    advance(time: number) {
      let changed = false;
      last = Math.max(last, time - stepMs * 5);
      while (last + stepMs <= time) {
        last += stepMs;
        tick++;
        roster.forEach(({ id }, index) => {
          const p = positions.positions[id]!;
          const direction = index ? lobbyPatrol(index, tick) : last < expires ? input.direction : "none";
          const settledInputSeq = index ? 0 : input.inputSeq;
          if (direction === "none" && p.direction === direction && p.settledInputSeq === settledInputSeq) return;
          const { movement } = movePlayer({
            movement: { x: p.x, y: p.y, bombExitCells: [] }, direction,
            speed: 3, elapsedMs: stepMs, collision,
          });
          positions.positions[id] = { x: movement.x, y: movement.y, direction, settledInputSeq };
          changed = true;
        });
      }
      return changed;
    },
  };
}
