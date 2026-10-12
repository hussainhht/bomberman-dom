import type { Player, Room } from "../shared/types.js";
import { MAX_PLAYERS } from "../shared/constants.js";
import { nicknameKey, validateNickname } from "../shared/nickname.js";

const RESULTS_LIFETIME_MS = 60_000;

type Rematch = {
  sourceRoomId: string;
  deadlineMs: number;
  reservationsExpired: boolean;
  // Accepted server roster entries, never nickname text supplied by a returnee.
  // After the deadline these only identify late eligible returns, not claims.
  pendingPlayers: Map<string, Player>;
  destinationId: string | undefined;
};
type RoomState = {
  room: Room;
  finished?: Rematch;
  rematch?: Rematch;
};

// Membership and the room-owned reservation are the only nickname owners.
// Lifecycle metadata stays server-only and never changes the wire Room shape.
const rooms = new Map<string, RoomState>();

export function createRoom(id: string): Room {
  if (rooms.has(id)) {
    throw new Error("Room already exists");
  }

  const room: Room = {
    id,
    players: [],
    phase: "waiting",
  };

  rooms.set(id, { room });

  return room;
}

export function getRoom(id: string): Room | undefined {
  return rooms.get(id)?.room;
}

export function getRoomByPlayer(playerId: string): Room | undefined {
  for (const { room } of rooms.values()) {
    if (room.players.some((player) => player.id === playerId)) return room;
  }
  return undefined;
}

// Map insertion order is the server's creation order. Only waiting rooms accept
// admission in this slice; countdown eligibility belongs to later lobby work.
export function findAvailableRoom(nowMs = 0): Room | undefined {
  applyRoomDeadlines(nowMs);
  for (const state of rooms.values()) {
    const { room } = state;
    if (
      room.phase === "waiting" &&
      room.players.length + reservedPlayers(state, nowMs).length < MAX_PLAYERS
    )
      return room;
  }
  return undefined;
}

export function deleteEmptyRoom(roomId: string): void {
  const room = getRoom(roomId);
  if (room && room.phase !== "playing" && room.players.length === 0)
    deleteRoom(roomId);
}

function reservedPlayers(state: RoomState, nowMs: number): Player[] {
  const rematch = state.rematch;
  return rematch && !rematch.reservationsExpired && nowMs < rematch.deadlineMs
    ? [...rematch.pendingPlayers.values()]
    : [];
}

function checkAdmission(state: RoomState, player: Player, nowMs: number): void {
  const { room } = state;
  if (room.phase !== "waiting")
    throw new Error("Room is not accepting players");
  const reservations = reservedPlayers(state, nowMs);
  const key = nicknameKey(player.nickname);
  if (
    [...room.players, ...reservations].some(
      (owner) => owner.id !== player.id && nicknameKey(owner.nickname) === key,
    )
  )
    throw new Error("That nickname is already in use. Choose another.");

  if (
    room.players.length + reservations.filter((p) => p.id !== player.id).length >=
    MAX_PLAYERS
  )
    throw new Error("Room is full");
}

export function addPlayer(roomId: string, player: Player, nowMs = 0): Room {
  applyRoomDeadlines(nowMs);
  const state = rooms.get(roomId);
  if (!state) throw new Error("Room not found");
  if (getRoomByPlayer(player.id)) {
    throw new Error("Player already exists");
  }
  const name = validateNickname(player.nickname);
  if (!name.ok) throw new Error(name.message);
  const accepted = { id: player.id, nickname: name.nickname };
  checkAdmission(state, accepted, nowMs);
  state.room.players.push(accepted);
  // An ordinary fresh admission abandons any old pending return, even after
  // results expiry. The rematch operation below preserves the accepted name.
  releaseReturnEligibility(player.id);
  return state.room;
}

export function removePlayer(roomId: string, playerId: string): Room {
  const room = getRoom(roomId);

  if (!room) {
    throw new Error("Room not found");
  }

  if (room.players.some((player) => player.id === playerId)) {
    room.players = room.players.filter((player) => player.id !== playerId);
    releaseReturnEligibility(playerId);
  }

  return room;
}

function releaseReturnEligibility(playerId: string): void {
  for (const state of rooms.values()) {
    state.finished?.pendingPlayers.delete(playerId);
    state.rematch?.pendingPlayers.delete(playerId);
  }
}

// Leave/close must release pending eligibility even after results membership
// has expired. Callers supply the authenticated connection identity.
export function departPlayer(playerId: string): Room | undefined {
  const room = getRoomByPlayer(playerId);
  releaseReturnEligibility(playerId);
  if (!room) return undefined;
  removePlayer(room.id, playerId);
  deleteEmptyRoom(room.id);
  return room;
}

function dropRoom(roomId: string): void {
  const state = rooms.get(roomId);
  if (!state) return;
  if (state.rematch) state.rematch.destinationId = undefined;
  state.room.players = [];
  rooms.delete(roomId);
}

// Explicit deletion cancels unused reservations. Expiry below preserves only
// the bounded late-return reference owned by a still-existing destination.
export function deleteRoom(roomId: string): void {
  const state = rooms.get(roomId);
  if (!state) return;
  state.finished?.pendingPlayers.clear();
  dropRoom(roomId);
}

export function applyRoomDeadlines(nowMs: number): void {
  for (const [roomId, state] of rooms) {
    for (const rematch of [state.finished, state.rematch]) {
      if (rematch && nowMs >= rematch.deadlineMs)
        rematch.reservationsExpired = true;
    }
    if (state.finished && nowMs >= state.finished.deadlineMs)
      dropRoom(roomId);
  }
}

// Called by the authoritative outcome boundary, with supplied monotonic time.
// Eliminated players still on the roster remain eligible; departures do not.
export function finishRoom(roomId: string, nowMs: number): Room {
  applyRoomDeadlines(nowMs);
  const state = rooms.get(roomId);
  if (!state) throw new Error("Room not found");
  if (state.finished) return state.room; // Repeated completion never extends it.
  if (state.room.phase !== "playing") throw new Error("Room is not playing");
  state.room.phase = "finished";
  state.finished = {
    sourceRoomId: roomId,
    deadlineMs: nowMs + RESULTS_LIFETIME_MS,
    reservationsExpired: false,
    pendingPlayers: new Map(state.room.players.map((p) => [p.id, { ...p }])),
    destinationId: undefined,
  };
  deleteEmptyRoom(roomId);
  return state.room;
}

// No client-selected destination or nickname. Resolve the pending return from
// authoritative rooms, validate first, then commit both memberships together.
// The transport supplies identity and generated IDs outside these operations.
export function joinRematch(
  playerId: string,
  nowMs: number,
  allocateRoomId: () => string,
): Room {
  applyRoomDeadlines(nowMs);
  const current = getRoomByPlayer(playerId);
  if (current && rooms.get(current.id)?.rematch && current.phase !== "finished")
    return current;

  let rematch: Rematch | undefined;
  for (const state of rooms.values()) {
    const candidate = state.finished ?? state.rematch;
    if (candidate?.pendingPlayers.has(playerId)) {
      rematch = candidate;
      break;
    }
  }
  const player = rematch?.pendingPlayers.get(playerId);
  if (!rematch || !player) throw new Error("Player is not eligible for rematch");
  if (current && current.id !== rematch.sourceRoomId)
    throw new Error("Player already exists");

  let destination = rematch.destinationId
    ? rooms.get(rematch.destinationId)
    : undefined;
  const created = !destination;
  if (!destination) {
    // Allocation failure/collision changes no membership or existing claims.
    const room = createRoom(allocateRoomId());
    destination = rooms.get(room.id)!;
    destination.rematch = rematch;
    rematch.destinationId = room.id;
  }
  try {
    checkAdmission(destination, player, nowMs);
  } catch (error) {
    if (created) dropRoom(destination.room.id);
    throw error;
  }
  if (current)
    current.players = current.players.filter((p) => p.id !== playerId);
  destination.room.players.push({ ...player });
  rematch.pendingPlayers.delete(playerId);
  if (current) deleteEmptyRoom(current.id);
  return destination.room;
}
