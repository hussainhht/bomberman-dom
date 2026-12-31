import { MAX_PLAYERS } from "../shared/constants.js";
import { DEFAULT_GAME_MODE } from "../shared/game-mode.js";
import { createMapVote } from "../shared/map-vote.js";
import type { ServerRoom } from "./room.js";

/** When a room's match begins: the wait for more people, then the shared countdown with its map vote. */
export function createRoomStart({ lobbyWaitMs, countdownDurationMs, nowMs, createSeed, countdownBegan, countdownEnded }: {
  lobbyWaitMs: number;
  countdownDurationMs: number;
  nowMs(): number;
  createSeed(): number;
  /** Only after the wait: whoever changes the room itself announces the result. */
  countdownBegan(room: ServerRoom): void;
  countdownEnded(room: ServerRoom): void;
}) {
  function cancel(room: ServerRoom): void {
    clearTimeout(room.waitTimer);
    clearTimeout(room.countdownTimer);
    room.waitTimer = undefined;
    room.waitEndsAtMs = undefined;
    room.countdownTimer = undefined;
    room.countdownEndsAtMs = undefined;
    room.mapVote = undefined;
  }

  function beginCountdown(room: ServerRoom): void {
    cancel(room);
    room.phase = "countdown";
    // The countdown locks the mode, chosen or not.
    room.gameMode ??= DEFAULT_GAME_MODE;
    room.countdownEndsAtMs = nowMs() + countdownDurationMs;
    room.mapVote = createMapVote(createSeed(), room.countdownEndsAtMs);
    room.countdownTimer = setTimeout(() => countdownEnded(room), countdownDurationMs);
  }

  return {
    cancel,
    /**
     * GAME_RULES section 1: wait from the second arrival, count down at once for four
     * or when every connected person is ready. Bots fill seats but never start a room
     * by themselves: someone alone with bots has to press Ready.
     */
    schedule(room: ServerRoom): void {
      if (room.phase !== "waiting") return;
      const seats = room.players.length + room.bots.length;
      const present = room.players.filter(member => !member.away);
      const everyoneReady = seats >= 2 && present.length > 0 && present.every(member => member.ready);
      if (everyoneReady || (room.players.length >= 2 && (seats >= MAX_PLAYERS || lobbyWaitMs <= 0))) {
        beginCountdown(room);
      } else if (room.players.length >= 2 && room.waitEndsAtMs === undefined) {
        room.waitEndsAtMs = nowMs() + lobbyWaitMs;
        room.waitTimer = setTimeout(() => {
          beginCountdown(room);
          countdownBegan(room);
        }, lobbyWaitMs);
      }
    },
  };
}
