import crypto from "node:crypto";
import { WebSocket, WebSocketServer, type ServerOptions } from "ws";
import type { Connection } from "./connections.js";
import {
  addPlayer,
  createRoom,
  deleteEmptyRoom,
  findAvailableRoom,
  getRoom,
  getRoomByPlayer,
  removePlayer,
} from "./rooms.js";
import { validateNickname } from "../shared/nickname.js";
import { isCounterId, parseCommonMessage } from "../shared/protocol/common.js";
import { isPlayerJoinRequest } from "../shared/protocol/join.js";
import {
  createPlayerJoinedMessage,
  createRoomUpdateMessage,
  createSystemErrorMessage,
  isPlayerLeaveMessage,
  type ErrorCode,
} from "../shared/protocol/room.js";
import type { Room } from "../shared/types.js";

// Approved transport settings. Admission and event validation belong to callers.
export function createGameWebSocketServer(
  server: NonNullable<ServerOptions["server"]>,
): WebSocketServer {
  return new WebSocketServer({
    server,
    path: "/ws",
    perMessageDeflate: false,
    maxPayload: 8192,
  });
}

// Sends follow committed mutations. A closing peer must not stop publication to
// other members or turn a committed join into a reported admission failure.
function send(socket: WebSocket, message: object): void {
  if (socket.readyState !== WebSocket.OPEN) return;
  try {
    socket.send(JSON.stringify(message));
  } catch {
    /* Close owns departure. */
  }
}

export function handleRoomRequests(
  connection: Connection,
  connections: ReadonlyMap<string, Connection>,
): () => void {
  const { socket, playerId } = connection;
  const broadcast = (room: Room) => {
    const snapshot = createRoomUpdateMessage(room);
    for (const player of room.players) {
      const member = connections.get(player.id);
      if (member) send(member.socket, snapshot);
    }
  };
  const depart = () => {
    const room = getRoomByPlayer(playerId);
    if (!room) return;
    const updated = removePlayer(room.id, playerId);
    deleteEmptyRoom(updated.id);
    broadcast(updated);
  };
  const fail = (code: ErrorCode, message: string, requestId: string | null) => {
    send(socket, createSystemErrorMessage(code, message, requestId));
  };
  // The typed listener below is also removed by the connection's close owner.
  const receive = (data: import("ws").RawData, binary: boolean) => {
    if (
      socket.readyState !== WebSocket.OPEN ||
      connections.get(playerId) !== connection
    )
      return;
    const parsed = parseCommonMessage(binary ? data : data.toString());
    if (!parsed.ok) {
      fail(
        parsed.kind === "unsupported_version"
          ? "UNSUPPORTED_VERSION"
          : "INVALID_MESSAGE",
        parsed.kind === "unsupported_version"
          ? "Your game version is incompatible with the server. Please refresh the page to load the latest version."
          : "Send a valid version-1 JSON request.",
        null,
      );
      return;
    }
    const message = parsed.message;
    const requestId = isCounterId(message.requestId, "req")
      ? message.requestId
      : null;
    if (isPlayerLeaveMessage(message)) {
      depart();
      socket.close(1000);
      return;
    }
    if (!isPlayerJoinRequest(message)) {
      fail(
        "INVALID_MESSAGE",
        "Send player:join with a request ID and a text nickname, or player:leave.",
        requestId,
      );
      return;
    }
    const name = validateNickname(message.payload.nickname);
    if (!name.ok) {
      fail("INVALID_NICKNAME", name.message, requestId);
      return;
    }
    const current = getRoomByPlayer(playerId);
    if (current) {
      send(
        socket,
        createPlayerJoinedMessage(playerId, current.id, message.requestId),
      );
      return;
    }
    let room = findAvailableRoom();
    if (!room) {
      let roomId = `room_${crypto.randomUUID()}`;
      while (getRoom(roomId)) roomId = `room_${crypto.randomUUID()}`;
      room = createRoom(roomId);
    }
    // Selection and the existing authoritative mutation run without an await.
    try {
      addPlayer(room.id, { id: playerId, nickname: name.nickname });
    } catch (error) {
      deleteEmptyRoom(room.id);
      const full = error instanceof Error && error.message === "Room is full";
      const conflict =
        error instanceof Error &&
        error.message === "That nickname is already in use. Choose another.";
      fail(
        full ? "ROOM_FULL" : conflict ? "NICKNAME_TAKEN" : "INVALID_MESSAGE",
        error instanceof Error ? error.message : "Unable to join this room.",
        requestId,
      );
      return;
    }
    send(
      socket,
      createPlayerJoinedMessage(playerId, room.id, message.requestId),
    );
    broadcast(room);
  };
  socket.on("message", receive);
  return () => {
    socket.off("message", receive);
    depart();
  };
}
