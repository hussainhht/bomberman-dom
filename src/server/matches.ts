import crypto from "node:crypto";
import { MAX_PLAYERS } from "../shared/constants.js";
import type { GameUpdateMessage, PlayerMoveMessage } from "../shared/protocol/game.js";
import type { Room } from "../shared/types.js";
import type { Connection } from "./connections.js";
import { createMovementMatch, type MovementDisposition, type MovementMatch } from "./movement-match.js";
import { send } from "./websocket.js";
import { deleteRoom } from "./rooms.js";

// Approved TIMING.md catch-up limits: one driver, at most five fixed steps per room per
// pass (one step per due room per round), and a 5 ms simulation-work budget per pass.
export const MAX_STEPS_PER_ROOM_PER_PASS = 5;
export const PASS_WORK_BUDGET_MS = 5;

export type MovementSubmission =
  | MovementDisposition
  | { status: "ignored"; reason: "no_match" | "wrong_match" };
export type MatchDeparture = { playerId: string; roomId: string; matchId: string; serverTimeMs: number };

export type MatchManagerOptions = {
  connections: ReadonlyMap<string, Connection>;
  // Server-process monotonic clock shared with rooms and chat.
  nowMs?: () => number;
  // Work clock for the per-pass budget only; never feeds the rules.
  workMs?: () => number;
  createMatchId?: () => string;
  createSeed?: () => number;
  log?: (line: string) => void;
  // Tests drive passes by hand with supplied time instead of the timer.
  autoSchedule?: boolean;
  onDeparture?: (departure: MatchDeparture) => void;
};

// Owns the room -> match registry, the single fixed-step driver, and publication.
// Matches are created from the server's final room roster; a client can only submit
// movement intentions, and identity always comes from the caller's connection.
export function createMatchManager(options: MatchManagerOptions) {
  const {
    connections,
    nowMs = () => performance.now(),
    workMs = () => performance.now(),
    createMatchId = () => `match_${crypto.randomUUID()}`,
    createSeed = () => crypto.randomBytes(4).readUInt32BE(0),
    log = () => {},
    autoSchedule = true,
  } = options;
  const byRoom = new Map<string, MovementMatch>();
  const byPlayer = new Map<string, MovementMatch>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let rotation = 0;
  let disposed = false;

  // Every recipient in the match's own room receives the same serialized message.
  function publish(match: MovementMatch, message: object): void {
    const text = JSON.stringify(message);
    for (const id of match.participantIds()) {
      if (!match.isActive(id)) continue;
      const peer = connections.get(id);
      if (peer) send(peer.socket, text);
    }
  }

  function retire(match: MovementMatch, reason: string): void {
    if (byRoom.get(match.roomId) === match) byRoom.delete(match.roomId);
    for (const id of match.participantIds()) if (byPlayer.get(id) === match) byPlayer.delete(id);
    log(`[match] ended: ${match.matchId} (${reason}, tick ${match.tick}, ${byRoom.size} active)`);
    if (byRoom.size === 0) {
      clearTimeout(timer);
      timer = undefined;
    }
  }

  // Idempotent: called after every published room snapshot, starts the room's match
  // once when its phase becomes "playing". room:update always precedes game:start.
  function ensureStarted(room: Room): void {
    if (disposed || room.phase !== "playing" || byRoom.has(room.id)) return;
    if (room.players.length < 2 || room.players.length > MAX_PLAYERS) return;
    if (room.players.some((player) => byPlayer.has(player.id))) {
      // A player still belongs to an earlier match (rematch lifecycle is C7): never
      // start a second match for them, and say so rather than failing silently.
      log(`[match] not started: room ${room.id} has a player still in another match`);
      return;
    }
    const match = createMovementMatch({
      matchId: createMatchId(),
      roomId: room.id,
      settingId: room.mapId,
      mapSize: room.mapSize,
      players: room.players.map((player) => ({ id: player.id, nickname: player.nickname })),
      seed: createSeed(),
      startedAtMs: nowMs(),
    });
    byRoom.set(room.id, match);
    for (const id of match.participantIds()) byPlayer.set(id, match);
    log(`[match] started: ${match.matchId} (room ${room.id}, ${room.players.length} players, ${byRoom.size} active)`);
    publish(match, match.startMessage());
    schedule();
  }

  function submitMovement(playerId: string, message: PlayerMoveMessage, receivedAtMs: number): MovementSubmission {
    const match = byPlayer.get(playerId);
    if (!match) return { status: "ignored", reason: "no_match" };
    if (message.matchId !== match.matchId) return { status: "ignored", reason: "wrong_match" };
    return match.submit(playerId, message.payload, receivedAtMs);
  }

  // Disconnect or leave: input stops at once. Forfeiture and outcomes belong to C7.
  function handleDeparture(playerId: string): void {
    const match = byPlayer.get(playerId);
    if (!match) return;
    match.depart(playerId);
    byPlayer.delete(playerId);
    options.onDeparture?.({ playerId, roomId: match.roomId, matchId: match.matchId, serverTimeMs: nowMs() });
    if (match.activeCount() === 0) {
      retire(match, "all players departed");
      deleteRoom(match.roomId);
    }
  }

  // One scheduler pass: cap each backlog and expire stale input once, then run due
  // steps in fair rounds, checking the shared work budget between steps.
  function runPass(): void {
    const matches = [...byRoom.values()];
    if (matches.length === 0) return;
    const now = nowMs();
    const startedWork = workMs();
    const first = rotation++ % matches.length;
    const order = [...matches.slice(first), ...matches.slice(0, first)];
    for (const match of order) match.beginPass(now);
    for (let round = 0; round < MAX_STEPS_PER_ROOM_PER_PASS; round++) {
      let progressed = false;
      for (const match of order) {
        if (!match.hasDue(now)) continue;
        const message: GameUpdateMessage | undefined = match.stepOnce(now);
        progressed = true;
        if (message) publish(match, message);
        if (workMs() - startedWork >= PASS_WORK_BUDGET_MS) return;
      }
      if (!progressed) return;
    }
  }

  function schedule(): void {
    if (!autoSchedule || disposed || timer !== undefined || byRoom.size === 0) return;
    const now = nowMs();
    let delay = Number.POSITIVE_INFINITY;
    for (const match of byRoom.values()) delay = Math.min(delay, match.nextDueAtMs() - now);
    // A zero delay yields to the event loop and revisits any retained backlog.
    timer = setTimeout(() => {
      timer = undefined;
      runPass();
      schedule();
    }, Math.max(0, Math.ceil(delay)));
    timer.unref();
  }

  return {
    ensureStarted,
    submitMovement,
    handleDeparture,
    // Full-rule delivery uses this after the authoritative engine ends combat.
    // The caller supplies the final result; retiring never calculates one.
    stopRoom(roomId: string): void { const match = byRoom.get(roomId); if (match) retire(match, "authoritative completion"); },
    runPass,
    matchForRoom: (roomId: string) => byRoom.get(roomId),
    matchForPlayer: (playerId: string) => byPlayer.get(playerId),
    get activeMatches() {
      return byRoom.size;
    },
    dispose(): void {
      disposed = true;
      clearTimeout(timer);
      timer = undefined;
      byRoom.clear();
      byPlayer.clear();
    },
  };
}

export type MatchManager = ReturnType<typeof createMatchManager>;
