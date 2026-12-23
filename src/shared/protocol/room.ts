import { MAX_PLAYERS, isMapId, isMapSize, isRoomVisibility } from "../constants.js";
import { isChatHistory, copyChatEntry, type ChatEntry, type ChatMessage, type ChatResult } from "./chat.js";
import { nicknameKey, validateNickname } from "../nickname.js";
import type { Room } from "../types.js";
import type { LobbyControlResult } from "./lobby-controls.js";
import { isRoomCode } from "../room-code.js";
import type { GameServerMessage } from "./game.js";
import type { PlayAgainResult, RoomExpiredMessage } from "./lifecycle.js";
import { readLobbyPositions } from "./lobby-movement.js";
import { cloneMapVote, readMapVote } from "../map-vote.js";
import {
  isCounterId,
  isPlayerId,
  isRoomId,
  isMilliseconds,
  PROTOCOL_VERSION,
  type CommonMessage,
} from "./common.js";

export type PlayerJoinedMessage = {
  protocolVersion: typeof PROTOCOL_VERSION;
  type: "player:joined";
  requestId: string;
  roomId: string;
  payload: { playerId: string; chatHistory?: ChatEntry[] };
};
export type RoomUpdateMessage = {
  protocolVersion: typeof PROTOCOL_VERSION;
  type: "room:update";
  roomId: string;
  revision?: number;
  // Additive version-1 lobby metadata. Legacy membership snapshots remain valid.
  payload: Pick<Room, "phase" | "players"> &
    Partial<Omit<Room, "id" | "phase" | "players">>;
};
export type LobbyRoomUpdateMessage = RoomUpdateMessage & {
  payload: Omit<Room, "id">;
};
export type PlayerLeaveMessage = {
  protocolVersion: typeof PROTOCOL_VERSION;
  type: "player:leave";
  requestId: string;
  payload: Record<string, unknown>;
};
export type ErrorCode =
  | "INVALID_MESSAGE"
  | "UNSUPPORTED_VERSION"
  | "INVALID_NICKNAME"
  | "NICKNAME_TAKEN"
  | "ROOM_FULL"
  | "ROOM_RESERVED"
  | "ROOM_CLOSED"
  | "ROOM_NOT_FOUND"
  | "INVALID_ROOM_CODE"
  | "ROOM_CREATION_FAILED"
  | "ALREADY_JOINED"
  | "REQUEST_ID_CONFLICT"
  | "RESULT_UNAVAILABLE";
export type SystemErrorMessage = {
  protocolVersion: typeof PROTOCOL_VERSION;
  type: "system:error";
  requestId: string | null;
  payload: { code: ErrorCode; message: string };
};
export type RoomServerMessage =
  | PlayAgainResult
  | RoomExpiredMessage
  | GameServerMessage
  | ChatMessage
  | ChatResult
  | LobbyControlResult
  | PlayerJoinedMessage
  | RoomUpdateMessage
  | SystemErrorMessage;

export function createPlayerJoinedMessage(
  playerId: string,
  roomId: string,
  requestId: string,
  chatHistory?: ChatEntry[],
): PlayerJoinedMessage {
  return {
    protocolVersion: PROTOCOL_VERSION,
    type: "player:joined",
    requestId,
    roomId,
    payload: { playerId, ...(chatHistory?.length ? { chatHistory: chatHistory.map(copyChatEntry) } : {}) },
  };
}
export function createRoomUpdateMessage(room: Room, revision?: number): LobbyRoomUpdateMessage {
  return {
    protocolVersion: PROTOCOL_VERSION,
    type: "room:update",
    roomId: room.id,
    ...(revision !== undefined ? { revision } : {}),
    payload: {
      phase: room.phase,
      code: room.code,
      visibility: room.visibility,
      mapId: room.mapId,
      mapSize: room.mapSize,
      hostPlayerId: room.hostPlayerId,
      deadlineMs: room.deadlineMs,
      ...(room.lobby ? { lobby: structuredClone(room.lobby) } : {}),
      ...(room.mapVote ? { mapVote: cloneMapVote(room.mapVote) } : {}),
      players: room.players.map((player) => ({
        id: player.id,
        nickname: player.nickname,
      })),
    },
  };
}
export function createSystemErrorMessage(
  code: ErrorCode,
  message: string,
  requestId: string | null,
): SystemErrorMessage {
  return {
    protocolVersion: PROTOCOL_VERSION,
    type: "system:error",
    requestId,
    payload: { code, message },
  };
}
export function isPlayerJoinedMessage(
  message: CommonMessage,
): message is PlayerJoinedMessage {
  return (
    message.type === "player:joined" &&
    isCounterId(message.requestId, "req") &&
    isRoomId(message.roomId) &&
    isPlayerId(message.payload.playerId) &&
    (message.payload.chatHistory === undefined || isChatHistory(message.payload.chatHistory))
  );
}
export function isPlayerLeaveMessage(
  message: CommonMessage,
): message is PlayerLeaveMessage {
  return (
    message.type === "player:leave" && isCounterId(message.requestId, "req")
  );
}
export function isRoomUpdateMessage(
  message: CommonMessage,
): message is RoomUpdateMessage {
  const { players, phase, code, visibility, mapId, mapSize, hostPlayerId, deadlineMs } =
    message.payload;
  if (
    message.type !== "room:update" ||
    (message.revision !== undefined && !(Number.isSafeInteger(message.revision) && (message.revision as number) >= 0)) ||
    !isRoomId(message.roomId) ||
    (code !== undefined && !isRoomCode(code)) ||
    (visibility !== undefined && !isRoomVisibility(visibility)) ||
    (mapId !== undefined && !isMapId(mapId)) ||
    (mapSize !== undefined && !isMapSize(mapSize)) ||
    (deadlineMs !== undefined &&
      !(deadlineMs === null || isMilliseconds(deadlineMs))) ||
    (phase === "countdown" && deadlineMs === null) ||
    (["playing", "finished"].includes(phase as string) &&
      deadlineMs !== undefined &&
      deadlineMs !== null) ||
    !["waiting", "countdown", "playing", "finished"].includes(
      phase as string,
    ) ||
    !Array.isArray(players) ||
    players.length > MAX_PLAYERS
  )
    return false;
  const ids = new Set<string>();
  const names = new Set<string>();
  for (const player of players) {
    if (
      !player ||
      typeof player !== "object" ||
      Array.isArray(player) ||
      !isPlayerId(player.id) ||
      typeof player.nickname !== "string"
    )
      return false;
    const name = validateNickname(player.nickname);
    if (
      !name.ok ||
      name.nickname !== player.nickname ||
      ids.has(player.id) ||
      names.has(nicknameKey(player.nickname))
    )
      return false;
    ids.add(player.id);
    names.add(nicknameKey(player.nickname));
  }
  if (message.payload.lobby !== undefined && readLobbyPositions(message.payload.lobby, [...ids]) === undefined) return false;
  if (message.payload.mapVote !== undefined && readMapVote(message.payload.mapVote, [...ids]) === undefined) return false;
  return (
    hostPlayerId === undefined ||
    (players.length === 0
      ? hostPlayerId === null
      : ids.has(hostPlayerId as string))
  );
}

export function isLobbyRoomUpdateMessage(
  message: CommonMessage,
): message is LobbyRoomUpdateMessage {
  return (
    isRoomUpdateMessage(message) &&
    message.payload.code !== undefined &&
    message.payload.visibility !== undefined &&
    message.payload.mapId !== undefined &&
    message.payload.mapSize !== undefined &&
    message.payload.hostPlayerId !== undefined &&
    message.payload.deadlineMs !== undefined
  );
}
export function isSystemErrorMessage(
  message: CommonMessage,
): message is SystemErrorMessage {
  return (
    message.type === "system:error" &&
    (message.requestId === null || isCounterId(message.requestId, "req")) &&
    [
      "INVALID_MESSAGE",
      "UNSUPPORTED_VERSION",
      "INVALID_NICKNAME",
      "NICKNAME_TAKEN",
      "ROOM_FULL",
      "ROOM_RESERVED",
      "ROOM_CLOSED",
      "ROOM_NOT_FOUND",
      "INVALID_ROOM_CODE",
      "ROOM_CREATION_FAILED",
      "ALREADY_JOINED",
      "REQUEST_ID_CONFLICT",
      "RESULT_UNAVAILABLE",
    ].includes(message.payload.code as string) &&
    typeof message.payload.message === "string"
  );
}
