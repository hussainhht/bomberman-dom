import { lobbyPatrol } from "../game/lobby-patrol.js";
import type { LobbyMoveRequest, LobbyPosition } from "../shared/protocol/lobby-movement.js";
import { LOBBY_COLUMNS, LOBBY_ROWS, LOBBY_SPAWNS, moveInLobby } from "../shared/lobby-world.js";
import type { ServerRoom } from "./room.js";

// User-authorized provisional gathering tuning, separate from combat.
export const LOBBY_STEP_MS = 1000 / 30;
const TILES_PER_SECOND = 3;
const MAX_CATCH_UP_STEPS = 5;
const MAX_QUEUED_INPUTS = 16;
const INPUT_EXPIRY_MS = 500;
/** Everyone stands still while the last seconds are shown. */
const LOCKED_BEFORE_START_MS = 3000;

type LobbyRoom = Pick<ServerRoom, "id" | "phase" | "players" | "bots" | "lobby" | "countdownEndsAtMs">;
type Member = {
  slot: number; bot: boolean; position: LobbyPosition;
  acceptedSeq: number; receivedAtMs: number; queue: (LobbyMoveRequest["payload"] & { receivedAtMs: number })[];
};
type Scene<Room> = { room: Room; atMs: number; steps: number; members: Map<string, Member>; countdownEndsAtMs: number | undefined };

const isLobby = ({ phase }: LobbyRoom): boolean => phase === "waiting" || phase === "countdown";
const mayWalk = ({ phase, countdownEndsAtMs }: LobbyRoom, nowMs: number): boolean =>
  phase === "waiting" || (phase === "countdown" && countdownEndsAtMs !== undefined && nowMs < countdownEndsAtMs - LOCKED_BEFORE_START_MS);

function stop({ members }: Scene<unknown>): void {
  for (const member of members.values()) stand(member);
}

function stand(member: Member): void {
  member.position.direction = "none";
  member.position.settledInputSeq = member.acceptedSeq;
  member.queue.length = 0;
}

/** Walking around before the match. The sole writer of `room.lobby`; the caller supplies the clock. */
export function createLobbyMovement<Room extends LobbyRoom>(getRoom: (id: string) => Room | undefined) {
  const scenes = new Map<string, Scene<Room>>();

  function sync(room: Room, nowMs: number): void {
    if (getRoom(room.id) !== room || room.players.length === 0 || !isLobby(room)) { scenes.delete(room.id); delete room.lobby; return; }
    let scene = scenes.get(room.id);
    if (!scene) { scene = { room, atMs: nowMs, steps: 0, members: new Map(), countdownEndsAtMs: undefined }; scenes.set(room.id, scene); }
    const countdownEndsAtMs = room.phase === "countdown" ? room.countdownEndsAtMs : undefined;
    if (scene.countdownEndsAtMs !== undefined && countdownEndsAtMs !== scene.countdownEndsAtMs) { stop(scene); scene.atMs = nowMs; }
    scene.countdownEndsAtMs = countdownEndsAtMs;
    const { members } = scene;
    const seats = [...room.players, ...room.bots];
    for (const id of members.keys()) if (!seats.some(seat => seat.id === id)) members.delete(id);
    seats.forEach((seat, index) => {
      if (members.has(seat.id)) return;
      // Someone who replaces a bot must not stand inside another member.
      const taken = new Set([...members.values()].map(member => member.slot));
      let slot = 0;
      while (taken.has(slot)) slot++;
      const { x, y } = LOBBY_SPAWNS[slot % LOBBY_SPAWNS.length]!;
      members.set(seat.id, {
        slot, bot: index >= room.players.length,
        position: { x, y, direction: "none", settledInputSeq: 0 },
        acceptedSeq: 0, receivedAtMs: nowMs, queue: [],
      });
    });
    room.lobby = { columns: LOBBY_COLUMNS, rows: LOBBY_ROWS, positions: Object.fromEntries([...members].map(([id, member]) => [id, { ...member.position }])) };
  }

  function step(scene: Scene<Room>, nowMs: number): void {
    for (const member of scene.members.values()) {
      if (member.bot) member.position.direction = lobbyPatrol(member.slot, Math.round(scene.steps * LOBBY_STEP_MS * 60 / 1000));
      else if (nowMs >= member.receivedAtMs + INPUT_EXPIRY_MS) stand(member);
      while (member.queue[0] && member.queue[0].receivedAtMs <= scene.atMs) {
        const input = member.queue.shift()!;
        member.position.direction = input.direction;
        member.position.settledInputSeq = input.inputSeq;
      }
      const elapsedMs = member.bot ? LOBBY_STEP_MS : Math.max(0, Math.min(LOBBY_STEP_MS, member.receivedAtMs + INPUT_EXPIRY_MS - scene.atMs));
      const { x, y, direction } = member.position;
      const moved = moveInLobby({ x, y }, direction, TILES_PER_SECOND * elapsedMs / 1000);
      member.position.x = moved.x;
      member.position.y = moved.y;
    }
    scene.atMs += LOBBY_STEP_MS;
    scene.steps++;
  }

  return {
    /** Brings the positions in line with who sits in the room now. */
    sync,
    submit(playerId: string, message: LobbyMoveRequest, receivedAtMs: number): boolean {
      const room = getRoom(message.roomId);
      if (!room || !room.players.some(player => player.id === playerId) || !mayWalk(room, receivedAtMs)) return false;
      sync(room, receivedAtMs);
      const member = scenes.get(room.id)!.members.get(playerId)!;
      if (message.payload.inputSeq <= member.acceptedSeq) return false;
      if (member.queue.length >= MAX_QUEUED_INPUTS) member.position.settledInputSeq = member.queue.shift()!.inputSeq;
      member.acceptedSeq = message.payload.inputSeq;
      member.receivedAtMs = receivedAtMs;
      member.queue.push({ ...message.payload, receivedAtMs });
      if (message.payload.direction === "none") stand(member);
      return true;
    },
    /** Returns the rooms where something is different now. */
    advance(nowMs: number): Room[] {
      const changed: Room[] = [];
      for (const [roomId, scene] of scenes) {
        const room = getRoom(roomId);
        if (!room || room !== scene.room || !isLobby(room)) { scenes.delete(roomId); if (room) delete room.lobby; continue; }
        const before = JSON.stringify(room.lobby);
        if (mayWalk(room, nowMs)) {
          scene.atMs = Math.max(scene.atMs, nowMs - LOBBY_STEP_MS * MAX_CATCH_UP_STEPS);
          while (scene.atMs + LOBBY_STEP_MS <= nowMs) step(scene, nowMs);
        } else {
          stop(scene);
          scene.atMs = nowMs;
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
    forget(roomId: string): void {
      const scene = scenes.get(roomId);
      if (scene) delete scene.room.lobby;
      scenes.delete(roomId);
    },
    dispose: () => scenes.clear(),
  };
}
