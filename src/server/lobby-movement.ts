import { movePlayer, type Direction } from "../game/movement.js";
import { lobbyPatrol } from "../game/lobby-patrol.js";
import type { LobbyMoveRequest, LobbyPosition, LobbyPositions } from "../shared/protocol/lobby-movement.js";
import { getRoom } from "./rooms.js";
import { LOBBY_COLUMNS, LOBBY_ROWS, type LobbyPoint } from "../shared/lobby-world.js";

// User-authorized provisional gathering geometry/tuning, separate from combat.
export const DEFAULT_LOBBY_MOTION = Object.freeze({ columns: LOBBY_COLUMNS, rows: LOBBY_ROWS, speed: 3, stepMs: 1000 / 30, maxCatchUpSteps: 5, queueLimit: 16 });
export type LobbyMotionConfig = { columns: number; rows: number; speed: number; stepMs: number; maxCatchUpSteps: number; queueLimit: number };
type Intent = LobbyMoveRequest["payload"] & { receivedAtMs: number };
type Member = { slot: number; bot: boolean; position: LobbyPosition; acceptedSeq: number; receivedAtMs: number; queue: Intent[] };
export interface MovementRoom { id: string; phase: string; players: readonly { id: string }[]; bots?: readonly { id: string }[]; lobby?: LobbyPositions }
type Scene<R> = { room: R; atMs: number; steps: number; members: Map<string, Member>; countdownDeadlineMs: number | null };

export function lobbyWalkingAllowed(room: { phase: string; deadlineMs: number | null }, nowMs: number): boolean {
  return room.phase === "waiting" || (room.phase === "countdown" && room.deadlineMs !== null && nowMs < room.deadlineMs - 3000);
}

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

// Registry adapter keeps the preview and the real-game orchestrator on the same
// sequenced movement engine without transferring ownership of either room store.
export function createLobbyStepper<R extends MovementRoom>(settings: LobbyMotionConfig, registry: {
  getRoom(id: string): R | undefined; deadline(room: R): number | null;
  /** Walk up to `distance` tiles and stop at whatever is in the way. */
  move(from: LobbyPoint, direction: Direction, distance: number): LobbyPoint;
  spawn(index: number): LobbyPoint;
}) {
  const config = Object.freeze({ ...settings });
  if (![config.columns, config.rows, config.queueLimit, config.maxCatchUpSteps].every(value => Number.isSafeInteger(value) && value > 0) ||
    config.columns < 10 || config.rows < 4 || config.columns > 64 || config.rows > 64 ||
    !Number.isFinite(config.speed) || config.speed <= 0 || !Number.isFinite(config.stepMs) || config.stepMs <= 0)
    throw new Error("Invalid lobby movement configuration");
  const scenes = new Map<string, Scene<R>>();
  const allowed = (room: R, nowMs: number) => lobbyWalkingAllowed({ phase: room.phase, deadlineMs: registry.deadline(room) }, nowMs);
  function sync(room: R, nowMs: number): void {
    if (registry.getRoom(room.id) !== room || room.players.length === 0 || (room.phase !== "waiting" && room.phase !== "countdown")) { scenes.delete(room.id); delete room.lobby; return; }
    let scene = scenes.get(room.id);
    if (!scene) { scene = { room, atMs: nowMs, steps: 0, members: new Map(), countdownDeadlineMs: null }; scenes.set(room.id, scene); }
    const deadline = room.phase === "countdown" ? registry.deadline(room) : null;
    if (scene.countdownDeadlineMs !== null && deadline !== scene.countdownDeadlineMs) { stop(scene); scene.atMs = nowMs; }
    scene.countdownDeadlineMs = deadline;
    const { members } = scene;
    const bots = room.bots ?? [];
    const seats = [...room.players, ...bots];
    for (const id of members.keys()) if (!seats.some(seat => seat.id === id)) members.delete(id);
    seats.forEach((seat, index) => {
      if (members.has(seat.id)) return;
      // Someone who replaces a bot must not stand inside another member.
      const taken = new Set([...members.values()].map(member => member.slot));
      let slot = 0;
      while (taken.has(slot)) slot++;
      members.set(seat.id, {
        slot, bot: index >= room.players.length,
        position: { ...registry.spawn(slot), direction: "none", settledInputSeq: 0 },
        acceptedSeq: 0, receivedAtMs: nowMs, queue: [],
      });
    });
    room.lobby = { columns: config.columns, rows: config.rows, positions: Object.fromEntries([...members].map(([id, member]) => [id, { ...member.position }])) };
  }
  function stop(scene: Scene<R>) {
    for (const member of scene.members.values()) {
      member.position.direction = "none";
      member.position.settledInputSeq = member.acceptedSeq;
      member.queue.length = 0;
    }
  }
  return {
    sync,
    submit(playerId: string, message: LobbyMoveRequest, receivedAtMs: number): boolean {
      const room = registry.getRoom(message.roomId);
      if (!room || !room.players.some(player => player.id === playerId) || !allowed(room, receivedAtMs)) return false;
      sync(room, receivedAtMs);
      const member = scenes.get(room.id)!.members.get(playerId)!;
      if (message.payload.inputSeq <= member.acceptedSeq) return false;
      if (member.queue.length >= config.queueLimit) member.position.settledInputSeq = member.queue.shift()!.inputSeq;
      member.acceptedSeq = message.payload.inputSeq;
      member.receivedAtMs = receivedAtMs;
      member.queue.push({ ...message.payload, receivedAtMs });
      if (message.payload.direction === "none") {
        member.queue.length = 0;
        member.position.direction = "none";
        member.position.settledInputSeq = member.acceptedSeq;
      }
      return true;
    },
    advance(nowMs: number): R[] {
      const changed: R[] = [];
      for (const [roomId, scene] of scenes) {
        const room = registry.getRoom(roomId);
        if (!room || room !== scene.room || (room.phase !== "waiting" && room.phase !== "countdown")) { scenes.delete(roomId); if (room) delete room.lobby; continue; }
        const before = JSON.stringify(room.lobby);
        if (!allowed(room, nowMs)) { stop(scene); scene.atMs = nowMs; }
        else {
          scene.atMs = Math.max(scene.atMs, nowMs - config.stepMs * config.maxCatchUpSteps);
          while (scene.atMs + config.stepMs <= nowMs) {
            for (const member of scene.members.values()) {
              if (member.bot) member.position.direction = lobbyPatrol(member.slot, Math.round(scene.steps * config.stepMs * 60 / 1000));
              else if (nowMs >= member.receivedAtMs + 500) {
                member.position.direction = "none"; member.queue.length = 0; member.position.settledInputSeq = member.acceptedSeq;
              }
              while (member.queue[0] && member.queue[0].receivedAtMs <= scene.atMs) {
                const input = member.queue.shift()!;
                member.position.direction = input.direction; member.position.settledInputSeq = input.inputSeq;
              }
              const elapsedMs = member.bot ? config.stepMs : Math.max(0, Math.min(config.stepMs, member.receivedAtMs + 500 - scene.atMs));
              const { x, y, direction } = member.position;
              const moved = registry.move({ x, y }, direction, config.speed * elapsedMs / 1000);
              member.position.x = moved.x; member.position.y = moved.y;
            }
            scene.atMs += config.stepMs;
            scene.steps++;
          }
        }
        sync(room, nowMs);
        if (JSON.stringify(room.lobby) !== before) changed.push(room);
      }
      return changed;
    },
    /** A new connection numbers its inputs from the start again. */
    restart(roomId: string, playerId: string): void {
      const member = scenes.get(roomId)?.members.get(playerId);
      if (member) Object.assign(member, { acceptedSeq: 0, queue: [], position: { ...member.position, direction: "none", settledInputSeq: 0 } });
    },
    nextDeadlineMs(): number {
      let next = Infinity;
      for (const scene of scenes.values()) next = Math.min(next, scene.atMs + config.stepMs);
      return next;
    },
    get size() { return scenes.size; },
    forget(roomId: string): void { const scene = scenes.get(roomId); if (scene) delete scene.room.lobby; scenes.delete(roomId); },
    dispose(): void { for (const scene of scenes.values()) delete scene.room.lobby; scenes.clear(); },
  };
}
export type LobbyMovement = ReturnType<typeof createLobbyMovement>;
