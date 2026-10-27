import { movePlayer } from "../game/movement.js";
import type { LobbyMoveRequest, LobbyPosition } from "../shared/protocol/lobby-movement.js";
import type { Room } from "../shared/types.js";
import { getRoom } from "./rooms.js";

// User-authorized PROVISIONAL settings (2026-10-27). This empty gathering area
// is not a combat layout. Replace these settings after the team scene review.
export const DEFAULT_LOBBY_MOTION = Object.freeze({ columns: 12, rows: 8, speed: 3, stepMs: 50, maxCatchUpSteps: 5, queueLimit: 16 });
export type LobbyMotionConfig = { columns: number; rows: number; speed: number; stepMs: number; maxCatchUpSteps: number; queueLimit: number };
type Intent = LobbyMoveRequest["payload"] & { receivedAtMs: number };
type Member = { position: LobbyPosition; acceptedSeq: number; receivedAtMs: number; queue: Intent[] };
type Scene = { room: Room; atMs: number; members: Map<string, Member>; countdownDeadlineMs: number | null };

export function lobbyWalkingAllowed(room: Room, nowMs: number): boolean {
  return room.phase === "waiting" || (room.phase === "countdown" && room.deadlineMs !== null && nowMs < room.deadlineMs - 3000);
}

export function createLobbyMovement(settings: LobbyMotionConfig = DEFAULT_LOBBY_MOTION) {
  const config = Object.freeze({ ...settings });
  if (![config.columns, config.rows, config.queueLimit, config.maxCatchUpSteps].every(value => Number.isSafeInteger(value) && value > 0) ||
    config.columns < 10 || config.rows < 4 || config.columns > 64 || config.rows > 64 ||
    !Number.isFinite(config.speed) || config.speed <= 0 || !Number.isFinite(config.stepMs) || config.stepMs <= 0)
    throw new Error("Invalid lobby movement configuration");
  const scenes = new Map<string, Scene>();
  function sync(room: Room, nowMs: number): void {
    if (getRoom(room.id) !== room || room.players.length === 0 || (room.phase !== "waiting" && room.phase !== "countdown")) { scenes.delete(room.id); delete room.lobby; return; }
    let scene = scenes.get(room.id);
    if (!scene) { scene = { room, atMs: nowMs, members: new Map(), countdownDeadlineMs: null }; scenes.set(room.id, scene); }
    const deadline = room.phase === "countdown" ? room.deadlineMs : null;
    if (scene.countdownDeadlineMs !== null && deadline !== scene.countdownDeadlineMs) { stop(scene); scene.atMs = nowMs; }
    scene.countdownDeadlineMs = deadline;
    for (const id of scene.members.keys()) if (!room.players.some(player => player.id === id)) scene.members.delete(id);
    room.players.forEach((player, index) => {
      if (!scene!.members.has(player.id)) scene!.members.set(player.id, {
        position: { x: 1.5 + index * 2, y: 3.5, direction: "none", settledInputSeq: 0 },
        acceptedSeq: 0, receivedAtMs: nowMs, queue: [],
      });
    });
    room.lobby = { columns: config.columns, rows: config.rows, positions: Object.fromEntries([...scene.members].map(([id, member]) => [id, { ...member.position }])) };
  }
  function stop(scene: Scene) {
    for (const member of scene.members.values()) {
      member.position.direction = "none";
      member.position.settledInputSeq = member.acceptedSeq;
      member.queue.length = 0;
    }
  }
  return {
    sync,
    submit(playerId: string, message: LobbyMoveRequest, receivedAtMs: number): boolean {
      const room = getRoom(message.roomId);
      if (!room || !room.players.some(player => player.id === playerId) || !lobbyWalkingAllowed(room, receivedAtMs)) return false;
      sync(room, receivedAtMs);
      const member = scenes.get(room.id)!.members.get(playerId)!;
      if (message.payload.inputSeq <= member.acceptedSeq) return false;
      if (member.queue.length >= config.queueLimit) member.position.settledInputSeq = member.queue.shift()!.inputSeq;
      member.acceptedSeq = message.payload.inputSeq;
      member.receivedAtMs = receivedAtMs;
      member.queue.push({ ...message.payload, receivedAtMs });
      return true;
    },
    advance(nowMs: number): Room[] {
      const changed: Room[] = [];
      for (const [roomId, scene] of scenes) {
        const room = getRoom(roomId);
        if (!room || room !== scene.room || (room.phase !== "waiting" && room.phase !== "countdown")) { scenes.delete(roomId); if (room) delete room.lobby; continue; }
        const before = JSON.stringify(room.lobby);
        if (!lobbyWalkingAllowed(room, nowMs)) { stop(scene); scene.atMs = nowMs; }
        else {
          scene.atMs = Math.max(scene.atMs, nowMs - config.stepMs * config.maxCatchUpSteps);
          while (scene.atMs + config.stepMs <= nowMs) {
            for (const member of scene.members.values()) {
              if (nowMs >= member.receivedAtMs + 500) {
                member.position.direction = "none"; member.queue.length = 0; member.position.settledInputSeq = member.acceptedSeq;
              }
              while (member.queue[0] && member.queue[0].receivedAtMs <= scene.atMs) {
                const input = member.queue.shift()!;
                member.position.direction = input.direction; member.position.settledInputSeq = input.inputSeq;
              }
              const elapsedMs = Math.max(0, Math.min(config.stepMs, member.receivedAtMs + 500 - scene.atMs));
              const moved = movePlayer({
                movement: { x: member.position.x, y: member.position.y, bombExitCells: [] },
                direction: member.position.direction, speed: config.speed, elapsedMs,
                collision: { isSolid: (x, y) => x < 0 || y < 0 || x >= config.columns || y >= config.rows, hasBomb: () => false },
              });
              member.position.x = moved.movement.x; member.position.y = moved.movement.y;
            }
            scene.atMs += config.stepMs;
          }
        }
        sync(room, nowMs);
        if (JSON.stringify(room.lobby) !== before) changed.push(room);
      }
      return changed;
    },
    nextDeadlineMs(): number {
      let next = Infinity;
      for (const scene of scenes.values()) next = Math.min(next, scene.atMs + config.stepMs);
      return next;
    },
    get size() { return scenes.size; },
    dispose(): void { for (const scene of scenes.values()) delete scene.room.lobby; scenes.clear(); },
  };
}
export type LobbyMovement = ReturnType<typeof createLobbyMovement>;
