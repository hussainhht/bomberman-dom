import crypto from "node:crypto";
import { WebSocket, WebSocketServer, type ServerOptions } from "ws";
import type { Connection } from "./connections.js";
import {
  admitLobby,
  AdmissionError,
  applyRoomDeadlines,
  departPlayer,
  getRoom,
  getRoomByPlayer,
  getChatHistory,
  chatIdAvailable,
  appendChat,
  joinRematch,
  updateLobbyControl,
  voteRoomMap,
  LobbyControlError,
  rematchSourceForPlayer,
} from "./rooms.js";
import { validateNickname } from "../shared/nickname.js";
import { isRoomCode, normalizeRoomCode } from "../shared/room-code.js";
import { isCounterId, parseCommonMessage } from "../shared/protocol/common.js";
import {
  createClockPongMessage,
  isClockPingMessage,
} from "../shared/protocol/clock.js";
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
import { CHAT_TEXT_FEEDBACK, validateChatText } from "../shared/chat.js";
import { createChatMessage, createChatResult, hasChatAuthorityClaims, isChatSendMessage, type ChatResult } from "../shared/protocol/chat.js";
import { createChatAllowance } from "./chat.js";
import type { MatchManager } from "./matches.js";
import { hasMovementAuthorityClaims, isPlayerMoveMessage } from "../shared/protocol/game.js";
import { createLobbyControlResult, isLobbyControlMessage, type LobbyControlResult } from "../shared/protocol/lobby-controls.js";
import { isMapVoteMessage } from "../shared/protocol/map-vote.js";
import { isPlayAgainRequest, type PlayAgainResult } from "../shared/protocol/lifecycle.js";
import { isLobbyMove } from "../shared/protocol/lobby-movement.js";
import type { LobbyMovement } from "./lobby-movement.js";

// Approved completed-result retention (CONVENTIONS.md): at most 256 completed
// records per connection, each expired at exactly 30,000 ms after completion.
const COMPLETED_RESULT_LIMIT = 256;
const COMPLETED_RESULT_LIFETIME_MS = 30_000;

// Approved transport settings. Admission and event validation belong to callers.
export function createGameWebSocketServer(
  server?: NonNullable<ServerOptions["server"]>,
): WebSocketServer {
  return new WebSocketServer({
    ...(server ? { server, path: "/ws" } : { noServer: true }),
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
// A string is already-serialized JSON, so one publication is encoded once.
export function send(socket: WebSocket, message: object | string): void {
  if (socket.readyState !== WebSocket.OPEN) return;
  try {
    socket.send(typeof message === "string" ? message : JSON.stringify(message));
  } catch {
    /* Close owns departure. */
  }
}

const publishedRooms = new WeakMap<Room, { content: string; revision: number }>();
export function roomPublication(room: Room) {
  const content = JSON.stringify(createRoomUpdateMessage(room));
  const previous = publishedRooms.get(room);
  const revision = previous ? previous.revision + (previous.content === content ? 0 : 1) : 0;
  if (!Number.isSafeInteger(revision)) throw new Error("Room publication revision exhausted");
  publishedRooms.set(room, { content, revision });
  return createRoomUpdateMessage(room, revision);
}

export function broadcastRoom(
  room: Room,
  connections: ReadonlyMap<string, Connection>,
  matches?: MatchManager,
): void {
  const snapshot = roomPublication(room);
  for (const player of room.players) {
    const member = connections.get(player.id);
    if (member) send(member.socket, snapshot);
  }
  // The room snapshot above always reaches members before game:start.
  matches?.ensureStarted(room);
}

// Only validated intention fields affect duplicate meaning; additive authority
// fields and JSON property order cannot change an operation.
function requestMeaning(
  message: import("../shared/protocol/common.js").CommonMessage,
): string {
  if (message.type === "chat:send") {
    const text = typeof message.payload.text === "string" ? validateChatText(message.payload.text) : undefined;
    return JSON.stringify([message.type, text?.ok ? text.text : message.payload.text ?? null, hasChatAuthorityClaims(message)]);
  }
  if (message.type === "player:move")
    return JSON.stringify([message.type, message.matchId ?? null, message.payload.inputSeq ?? null,
      message.payload.direction ?? null, hasMovementAuthorityClaims(message)]);
  if (message.type === "lobby:move")
    return JSON.stringify([message.type, message.roomId ?? null, message.payload.inputSeq ?? null, message.payload.direction ?? null, isLobbyMove(message)]);
  if (message.type === "room:play-again")
    return JSON.stringify([message.type, message.roomId ?? null, isPlayAgainRequest(message)]);
  if (message.type === "room:vote-map")
    return JSON.stringify([message.type, message.roomId ?? null, message.payload.mapId ?? null,
      ["playerId", "hostPlayerId", "nickname", "host", "isHost"].some(key => Object.hasOwn(message, key) || Object.hasOwn(message.payload, key)),
    ]);
  if (message.type === "room:set-map" || message.type === "room:set-map-size" || message.type === "room:set-visibility")
    return JSON.stringify([message.type, message.roomId ?? null,
      message.type === "room:set-map" ? message.payload.mapId ?? null
        : message.type === "room:set-map-size" ? message.payload.mapSize ?? null
          : message.payload.visibility ?? null,
      ["playerId", "hostPlayerId", "nickname", "host", "isHost"].some(key => Object.hasOwn(message, key) || Object.hasOwn(message.payload, key)),
    ]);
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
  matches?: MatchManager,
  lifecycle: {
    beforeInput?: () => boolean;
    changed?: () => void;
    applyDeadlines?: (atMs: number) => void;
    disconnect?: () => void;
    lobbyMovement?: LobbyMovement;
    syncLobby?: (room: Room) => void;
  } = {},
): () => void {
  const { socket, playerId } = connection;
  const broadcast = (room: Room) => { lifecycle.syncLobby?.(room); broadcastRoom(room, connections, matches); };
  const deadlines = (at: number) => {
    if (lifecycle.applyDeadlines) lifecycle.applyDeadlines(at);
    else for (const room of applyRoomDeadlines(at)) broadcast(room);
  };
  let disposed = false;
  let greatestRequest = 0;
  const chatAllowance = createChatAllowance();
  // Map order is completion order, so expired and over-limit records are the
  // oldest entries. Lookups never renew a record or change its eviction order.
  // The records are released with this handler.
  // Movement has no response message, so its settled record carries a null outcome.
  const completed = new Map<
    string,
    {
      meaning: string;
      outcome: PlayerJoinedMessage | SystemErrorMessage | LobbyControlResult | ChatResult | PlayAgainResult | null;
      completedAtMs: number;
    }
  >();
  const expire = (atMs: number) => {
    for (const [id, record] of completed) {
      if (atMs - record.completedAtMs < COMPLETED_RESULT_LIFETIME_MS) break;
      completed.delete(id);
    }
  };
  const depart = () => {
    const at = nowMs();
    deadlines(at);
    const updated = departPlayer(playerId, at);
    if (updated) broadcast(updated);
    // Input stops at once; the room's remaining members keep playing.
    matches?.handleDeparture(playerId);
  };
  const fail = (code: ErrorCode, message: string, requestId: string | null) => {
    send(socket, createSystemErrorMessage(code, message, requestId));
  };
  // The typed listener below is also removed by the connection's close owner.
  const receive = (data: import("ws").RawData, binary: boolean) => {
    // t1 for a clock probe: captured before any parsing work.
    const receivedAtMs = nowMs();
    if (
      disposed || lifecycle.beforeInput?.() === false ||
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
    // Clock probes are stateless: no admission, request-registry, or room effect.
    // The reply carries only server-clock values, so the client's time is unused.
    if (isClockPingMessage(message)) {
      send(
        socket,
        createClockPongMessage(message.requestId, receivedAtMs, nowMs()),
      );
      return;
    }
    const requestId = isCounterId(message.requestId, "req")
      ? message.requestId
      : null;
    const supported = [
      "player:join",
      "room:create",
      "room:join",
      "player:leave",
      "room:set-map",
      "room:set-map-size",
      "room:set-visibility",
      "room:vote-map",
      "chat:send",
      "player:move",
      "room:play-again",
      "lobby:move",
    ].includes(message.type);
    const meaning = requestMeaning(message);
    const registeredAt = nowMs();
    if (requestId && supported) {
      const counter = Number(requestId.slice(4));
      // Expiry runs before every counted request, so both lookups and new
      // completions see only unexpired records.
      expire(registeredAt);
      if (counter <= greatestRequest) {
        const record = completed.get(requestId);
        if (record) {
          // A duplicate never repeats work or renews held-input freshness.
          if (record.meaning === meaning) {
            if (record.outcome) send(socket, record.outcome);
          } else
            fail(
              "REQUEST_ID_CONFLICT",
              "That request ID was already used for different input. Try again with a new request.",
              requestId,
            );
        } else if (message.type === "player:move" || message.type === "lobby:move") {
          // No response exists for movement, so an unavailable old result is discarded.
        } else
          fail(
            "RESULT_UNAVAILABLE",
            "That request's result is no longer available. It was not repeated.",
            requestId,
          );
        return;
      }
      greatestRequest = counter;
    }
    const settle = (outcome: PlayerJoinedMessage | SystemErrorMessage | LobbyControlResult | ChatResult | PlayAgainResult | null) => {
      if (!requestId || !supported) return;
      // These requests settle synchronously, so completion time is receipt time.
      completed.set(requestId, { meaning, outcome, completedAtMs: registeredAt });
      while (completed.size > COMPLETED_RESULT_LIMIT) {
        const oldest = completed.keys().next();
        if (oldest.done) break;
        completed.delete(oldest.value);
      }
    };
    const reply = (outcome: PlayerJoinedMessage | SystemErrorMessage | LobbyControlResult | ChatResult | PlayAgainResult) => {
      settle(outcome);
      send(socket, outcome);
    };
    const reject = (code: ErrorCode, detail: string) =>
      reply(createSystemErrorMessage(code, detail, requestId));
    if (message.type === "lobby:move") {
      if (!isLobbyMove(message)) { reject("INVALID_MESSAGE", "Send a lobby room, movement sequence and direction without position or identity claims."); return; }
      deadlines(receivedAtMs);
      lifecycle.lobbyMovement?.submit(playerId, message, receivedAtMs);
      settle(null);
      return;
    }
    if (message.type === "room:play-again") {
      if (!requestId || !isPlayAgainRequest(message)) {
        reject("INVALID_MESSAGE", "Play again requires the completed room and a request ID, without identity or destination claims.");
        return;
      }
      const at = nowMs();
      deadlines(at);
      const oldRoom = getRoomByPlayer(playerId);
      try {
        if (rematchSourceForPlayer(playerId) !== message.roomId) throw new Error("Unavailable source");
        const destination = admitRematch(connection, connections, at);
        reply({ protocolVersion: 1, type: "request:result", requestId, payload: {
          status: "accepted", data: { roomId: destination.id, sourceRoomId: message.roomId },
        } });
        // Admission acknowledgement carries only the new room's history. Delivery
        // order lets the client authorize this transfer before accepting its state.
        send(socket, createPlayerJoinedMessage(playerId, destination.id, requestId, getChatHistory(destination.id)));
        if (oldRoom && oldRoom.id !== destination.id && getRoom(oldRoom.id)) broadcast(oldRoom);
        broadcast(destination);
      } catch (error) {
        reply({ protocolVersion: 1, type: "request:result", requestId, payload: {
          status: "rejected", code: "REMATCH_UNAVAILABLE",
          message: error instanceof AdmissionError ? error.message : "That shared rematch is unavailable. Choose Find a new game to join deliberately.",
        } });
      }
      return;
    }
    if (message.type === "player:move") {
      if (!requestId) {
        reject("INVALID_MESSAGE", "Movement requires a valid request ID.");
        return;
      }
      if (!isPlayerMoveMessage(message)) {
        reject(
          "INVALID_MESSAGE",
          "Send only a match ID, a movement number, and up, down, left, right, or none. Positions, identity, and timing are chosen by the server.",
        );
        return;
      }
      // The player is the connection's, never a message field. Requests outside the
      // sender's current match or older than its admitted sequence change nothing.
      matches?.submitMovement(playerId, message, receivedAtMs);
      settle(null);
      return;
    }
    if (message.type === "chat:send") {
      if (!requestId) {
        reject("INVALID_MESSAGE", "Chat requires a valid request ID.");
        return;
      }
      const rejectChat = (code: import("../shared/protocol/chat.js").ChatRejectionCode, detail: string) =>
        reply(createChatResult(requestId, { status: "rejected", code, message: detail }));
      if (!isChatSendMessage(message)) {
        rejectChat("INVALID_REQUEST", "Send message text without sender, room, or ordering claims.");
        return;
      }
      deadlines(receivedAtMs);
      const room = getRoomByPlayer(playerId);
      const player = room?.players.find(member => member.id === playerId);
      if (!room || !player) {
        rejectChat("NOT_IN_ROOM", "Join a room before sending chat.");
        return;
      }
      const text = validateChatText(message.payload.text);
      if (!text.ok) {
        rejectChat(text.code, CHAT_TEXT_FEEDBACK[text.code]);
        return;
      }
      if (!chatIdAvailable(room.id)) {
        rejectChat("CHAT_ID_EXHAUSTED", "This room cannot accept more chat messages.");
        return;
      }
      if (!chatAllowance.spend(receivedAtMs)) {
        rejectChat("CHAT_RATE_LIMITED", "Please wait a moment before sending another message.");
        return;
      }
      const entry = appendChat(room.id, player, text.text, receivedAtMs);
      reply(createChatResult(requestId, { status: "accepted", data: { roomId: room.id, messageId: entry.messageId } }));
      const delivered = createChatMessage(room.id, entry);
      for (const member of room.players) {
        const peer = connections.get(member.id);
        if (peer) send(peer.socket, delivered);
      }
      return;
    }
    if (message.type === "room:vote-map") {
      if (!requestId) {
        reject("INVALID_MESSAGE", "Map votes require a valid request ID.");
        return;
      }
      if (!isMapVoteMessage(message)) {
        reply(createLobbyControlResult(requestId, { code: "INVALID_REQUEST", message: "Send a valid room and map vote without identity claims." }));
        return;
      }
      const at = nowMs();
      deadlines(at);
      try {
        const room = voteRoomMap(playerId, message, at);
        reply(createLobbyControlResult(requestId));
        broadcast(room);
      } catch (error) {
        if (!(error instanceof LobbyControlError)) throw error;
        reply(createLobbyControlResult(requestId, { code: error.code, message: error.message }));
      }
      return;
    }
    if (message.type === "room:set-map" || message.type === "room:set-map-size" || message.type === "room:set-visibility") {
      if (!requestId) {
        reject("INVALID_MESSAGE", "Lobby options require a valid request ID.");
        return;
      }
      if (!isLobbyControlMessage(message)) {
        reply(createLobbyControlResult(requestId, { code: "INVALID_REQUEST", message: "Send a valid room and lobby option without identity or Host claims." }));
        return;
      }
      const at = nowMs();
      deadlines(at);
      try {
        const room = updateLobbyControl(playerId, message, at);
        reply(createLobbyControlResult(requestId));
        broadcast(room);
      } catch (error) {
        if (!(error instanceof LobbyControlError)) throw error;
        reply(createLobbyControlResult(requestId, { code: error.code, message: error.message }));
      }
      return;
    }
    if (isPlayerLeaveMessage(message)) {
      if (lifecycle.disconnect) lifecycle.disconnect();
      else depart();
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
    deadlines(receivedAt);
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
      reply(createPlayerJoinedMessage(playerId, room.id, message.requestId, added ? getChatHistory(room.id) : undefined));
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
  const listener = (data: import("ws").RawData, binary: boolean) => {
    try { receive(data, binary); }
    finally { lifecycle.changed?.(); }
  };
  socket.on("message", listener);
  return () => {
    if (disposed) return;
    disposed = true;
    socket.off("message", listener);
    depart();
    completed.clear();
    lifecycle.changed?.();
  };
}
