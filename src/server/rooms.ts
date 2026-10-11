// Internal storage scaffold only. Admission, nickname policies, deadlines, and
// connection membership must be validated by session orchestration before use.
import type { Player, Room } from "../shared/types.js";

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

export function addPlayer(roomId: string, player: Player): Room {
  const room = rooms.get(roomId);

  if (!room) {
    throw new Error("Room not found");
  }

  if (room.players.length >= 4) {
    throw new Error("Room is full");
  }

  if (room.players.some((p) => p.id === player.id)) {
    throw new Error("Player already exists");
  }

  room.players.push(player);

  return room;
}

export function removePlayer(
  roomId: string,
  playerId: string,
): Room {
  const room = rooms.get(roomId);

  if (!room) {
    throw new Error("Room not found");
  }

  room.players = room.players.filter(
    (player) => player.id !== playerId,
  );

  return room;
}
