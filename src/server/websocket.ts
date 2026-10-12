import crypto from "node:crypto";
import { WebSocket, WebSocketServer, type ServerOptions } from "ws";
import type { Connection } from "./connections.js";
import {
  admitLobby,
  AdmissionError,
  applyRoomDeadlines,
  departPlayer,
  getRoom,
  joinRematch,
} from "./rooms.js";
import { validateNickname } from "../shared/nickname.js";
import { isRoomCode, normalizeRoomCode } from "../shared/room-code.js";
import { isCounterId, parseCommonMessage } from "../shared/protocol/common.js";
import { isLobbyAdmissionRequest } from "../shared/protocol/join.js";
import {
  createPlayerJoinedMessage,
  createRoomUpdateMessage,
  createSystemErrorMessage,
  isPlayerLeaveMessage,
  type ErrorCode,
  type PlayerJoinedMessage,
  type SystemErrorMessage,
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

function allocateRoomId(): string {
  let roomId = `room_${crypto.randomUUID()}`;
  while (getRoom(roomId)) roomId = `room_${crypto.randomUUID()}`;
  return roomId;
}

// Server admission boundary for the future C7 handler; adds no wire event.
// A nickname/UUID in a payload can never authenticate a pending return.
export function admitRematch(
  connection: Connection,
  connections: ReadonlyMap<string, Connection>,
  nowMs = performance.now(),
): Room {
  if (
    connections.get(connection.playerId) !== connection ||
    connection.socket.readyState !== WebSocket.OPEN
  )
    throw new Error("Connection is not active");
  return joinRematch(connection.playerId, nowMs, allocateRoomId);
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

export function broadcastRoom(
  room: Room,
  connections: ReadonlyMap<string, Connection>,
): void {
  const snapshot = createRoomUpdateMessage(room);
  for (const player of room.players) {
    const member = connections.get(player.id);
    if (member) send(member.socket, snapshot);
  }
}

// Only validated intention fields affect duplicate meaning; additive authority
// fields and JSON property order cannot change an operation.
function requestMeaning(
  message: import("../shared/protocol/common.js").CommonMessage,
): string {
  const name =
    typeof message.payload.nickname === "string"
      ? validateNickname(message.payload.nickname)
      : undefined;
  return JSON.stringify([
    message.type,
    message.type === "player:leave" ? null : name?.ok ? name.nickname : (message.payload.nickname ?? null),
    message.type !== "room:join" ? null : typeof message.payload.code === "string"
      ? normalizeRoomCode(message.payload.code)
      : (message.payload.code ?? null),
  ]);
}

export function handleRoomRequests(
  connection: Connection,
  connections: ReadonlyMap<string, Connection>,
  nowMs: () => number = () => performance.now(),
): () => void {
  const { socket, playerId } = connection;
  const broadcast = (room: Room) => broadcastRoom(room, connections);
  let greatestRequest = 0;
  // User-selected retention: one latest result, released with this handler.
  let latest:
    | {
        requestId: string;
        meaning: string;
        outcome: PlayerJoinedMessage | SystemErrorMessage;
      }
    | undefined;
  const depart = () => {
    const at = nowMs();
    for (const room of applyRoomDeadlines(at)) broadcast(room);
    const updated = departPlayer(playerId, at);
    if (updated) broadcast(updated);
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
    const supported = [
      "player:join",
      "room:create",
      "room:join",
      "player:leave",
    ].includes(message.type);
    const meaning = requestMeaning(message);
    if (requestId && supported) {
      const counter = Number(requestId.slice(4));
      if (counter <= greatestRequest) {
        if (latest?.requestId === requestId) {
          if (latest.meaning === meaning) send(socket, latest.outcome);
          else
            fail(
              "REQUEST_ID_REUSED",
              "That request ID was already used for different input. Try again with a new request.",
              requestId,
            );
        } else
          fail(
            "STALE_REQUEST",
            "That request's result is no longer available. It was not repeated.",
            requestId,
          );
        return;
      }
      greatestRequest = counter;
      latest = undefined;
    }
    const reply = (outcome: PlayerJoinedMessage | SystemErrorMessage) => {
      if (requestId && supported) latest = { requestId, meaning, outcome };
      send(socket, outcome);
    };
    const reject = (code: ErrorCode, detail: string) =>
      reply(createSystemErrorMessage(code, detail, requestId));
    if (isPlayerLeaveMessage(message)) {
      depart();
      socket.close(1000);
      return;
    }
    if (!isLobbyAdmissionRequest(message)) {
      reject(
        "INVALID_MESSAGE",
        "Send player:join, room:create, or room:join with a request ID and nickname (plus code for room:join), or player:leave.",
      );
      return;
    }
    const name = validateNickname(message.payload.nickname);
    if (!name.ok) {
      reject("INVALID_NICKNAME", name.message);
      return;
    }
    if (
      message.type === "room:join" &&
      !isRoomCode(normalizeRoomCode(message.payload.code))
    ) {
      reject(
        "INVALID_ROOM_CODE",
        "Enter six letters A–Z, excluding I and O, with no spaces or digits.",
      );
      return;
    }
    const receivedAt = nowMs();
    for (const room of applyRoomDeadlines(receivedAt)) broadcast(room);
    try {
      const entry =
        message.type === "room:join"
          ? { kind: "code" as const, code: message.payload.code }
          : {
              kind:
                message.type === "room:create"
                  ? ("private" as const)
                  : ("quick" as const),
            };
      const { room, added } = admitLobby(
        { id: playerId, nickname: name.nickname },
        entry,
        receivedAt,
        allocateRoomId,
      );
      reply(createPlayerJoinedMessage(playerId, room.id, message.requestId));
      if (added) broadcast(room);
    } catch (error) {
      reject(
        error instanceof AdmissionError ? error.code : "ROOM_CREATION_FAILED",
        error instanceof AdmissionError
          ? error.message
          : "Unable to create a lobby. Please try again.",
      );
      return;
    }
  };
  socket.on("message", receive);
  return () => {
    socket.off("message", receive);
    depart();
    latest = undefined;
  };
}
