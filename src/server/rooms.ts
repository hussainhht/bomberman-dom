import type { Player, Room } from "../shared/types.js";
import { MAX_PLAYERS } from "../shared/constants.js";
import { nicknameKey } from "../shared/nickname.js";

const rooms = new Map<string, Room>();

export function createRoom(id: string): Room {
  if (rooms.has(id)) {
    throw new Error("Room already exists");
  }

  const room: Room = {
    id,
    players: [],
    phase: "waiting",
  };

  rooms.set(id, room);

  return room;
}

export function getRoom(id: string): Room | undefined {
  return rooms.get(id);
}

export function getRoomByPlayer(playerId: string): Room | undefined {
  for (const room of rooms.values()) {
    if (room.players.some((player) => player.id === playerId)) return room;
  }
  return undefined;
}

// Map insertion order is the server's creation order. Only waiting rooms exist
// in this slice; countdown eligibility/deadlines belong to the later lobby work.
export function findAvailableRoom(): Room | undefined {
  for (const room of rooms.values()) {
    if (room.phase === "waiting" && room.players.length < MAX_PLAYERS)
      return room;
  }
  return undefined;
}

export function deleteEmptyRoom(roomId: string): void {
  const room = rooms.get(roomId);
  if (room?.phase === "waiting" && room.players.length === 0)
    rooms.delete(roomId);
}

export function addPlayer(roomId: string, player: Player): Room {
  const room = rooms.get(roomId);

  if (!room) {
    throw new Error("Room not found");
  }

  if (room.players.length >= MAX_PLAYERS) {
    throw new Error("Room is full");
  }

  if (getRoomByPlayer(player.id)) {
    throw new Error("Player already exists");
  }

  if (room.phase !== "waiting")
    throw new Error("Room is not accepting players");
  if (
    room.players.some(
      (p) => nicknameKey(p.nickname) === nicknameKey(player.nickname),
    )
  ) {
    throw new Error("That nickname is already in use. Choose another.");
  }

  room.players.push(player);

  return room;
}

export function removePlayer(roomId: string, playerId: string): Room {
  const room = rooms.get(roomId);

  if (!room) {
    throw new Error("Room not found");
  }

  room.players = room.players.filter((player) => player.id !== playerId);

  return room;
}
