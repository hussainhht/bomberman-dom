import {
  isMapId,
  isMapSize,
  isRoomVisibility,
  type MapId,
  type MapSize,
  type RoomVisibility,
} from "../constants.js";
import { isBotCount, isBotDifficulty, type BotCount, type BotDifficulty } from "../bots.js";
import { isGameMode, type GameMode } from "../game-mode.js";
import {
  isCounterId,
  isRoomId,
  PROTOCOL_VERSION,
  type CommonMessage,
} from "./common.js";

export type LobbyControlMessage = {
  protocolVersion: typeof PROTOCOL_VERSION;
  requestId: string;
  roomId: string;
} & (
  | { type: "room:set-map"; payload: { mapId: MapId } }
  | { type: "room:set-map-size"; payload: { mapSize: MapSize } }
  | { type: "room:set-visibility"; payload: { visibility: RoomVisibility } }
  | { type: "room:set-mode"; payload: { gameMode: GameMode } }
  | { type: "room:set-bots"; payload: { botCount: BotCount } }
  | { type: "room:set-bot-difficulty"; payload: { botDifficulty: BotDifficulty } }
  | { type: "room:answer-join"; payload: { joinRequestId: string; accept: boolean } }
);
export type LobbyControlCode = "INVALID_REQUEST" | "FORBIDDEN_AUTHORITY";
export type LobbyControlResult = {
  protocolVersion: typeof PROTOCOL_VERSION;
  type: "request:result";
  requestId: string;
  payload:
    | { status: "accepted"; data: Record<string, never> }
    | { status: "rejected"; code: LobbyControlCode; message: string };
};

export function isLobbyControlMessage(
  message: CommonMessage,
): message is LobbyControlMessage {
  // Identity and authority always come from the socket. Ignore harmless extras.
  const forbidden = ["playerId", "hostPlayerId", "nickname", "host", "isHost"];
  return (
    isCounterId(message.requestId, "req") &&
    isRoomId(message.roomId) &&
    !forbidden.some(
      (key) =>
        Object.hasOwn(message, key) || Object.hasOwn(message.payload, key),
    ) &&
    (message.type === "room:set-map"
      ? isMapId(message.payload.mapId)
      : message.type === "room:set-map-size"
        ? isMapSize(message.payload.mapSize)
        : message.type === "room:set-mode"
          ? isGameMode(message.payload.gameMode)
          : message.type === "room:set-bots"
            ? isBotCount(message.payload.botCount)
          : message.type === "room:set-bot-difficulty"
            ? isBotDifficulty(message.payload.botDifficulty)
          : message.type === "room:answer-join"
            ? typeof message.payload.joinRequestId === "string" && typeof message.payload.accept === "boolean"
          : message.type === "room:set-visibility" &&
            isRoomVisibility(message.payload.visibility))
  );
}
export function createMapChoiceMessage(
  roomId: string,
  mapId: MapId,
  requestId: string,
): LobbyControlMessage {
  return {
    protocolVersion: PROTOCOL_VERSION,
    type: "room:set-map",
    requestId,
    roomId,
    payload: { mapId },
  };
}
export function createMapSizeMessage(
  roomId: string,
  mapSize: MapSize,
  requestId: string,
): LobbyControlMessage {
  return {
    protocolVersion: PROTOCOL_VERSION,
    type: "room:set-map-size",
    requestId,
    roomId,
    payload: { mapSize },
  };
}
export function createVisibilityMessage(
  roomId: string,
  visibility: RoomVisibility,
  requestId: string,
): LobbyControlMessage {
  return {
    protocolVersion: PROTOCOL_VERSION,
    type: "room:set-visibility",
    requestId,
    roomId,
    payload: { visibility },
  };
}
export function createGameModeMessage(
  roomId: string,
  gameMode: GameMode,
  requestId: string,
): LobbyControlMessage {
  return {
    protocolVersion: PROTOCOL_VERSION,
    type: "room:set-mode",
    requestId,
    roomId,
    payload: { gameMode },
  };
}
export function createBotCountMessage(
  roomId: string,
  botCount: BotCount,
  requestId: string,
): LobbyControlMessage {
  return {
    protocolVersion: PROTOCOL_VERSION,
    type: "room:set-bots",
    requestId,
    roomId,
    payload: { botCount },
  };
}
export function createBotDifficultyMessage(
  roomId: string,
  botDifficulty: BotDifficulty,
  requestId: string,
): LobbyControlMessage {
  return {
    protocolVersion: PROTOCOL_VERSION,
    type: "room:set-bot-difficulty",
    requestId,
    roomId,
    payload: { botDifficulty },
  };
}
export function createAnswerJoinMessage(
  roomId: string,
  joinRequestId: string,
  accept: boolean,
  requestId: string,
): LobbyControlMessage {
  return {
    protocolVersion: PROTOCOL_VERSION,
    type: "room:answer-join",
    requestId,
    roomId,
    payload: { joinRequestId, accept },
  };
}
export function createLobbyControlResult(
  requestId: string,
  rejection?: { code: LobbyControlCode; message: string },
): LobbyControlResult {
  return {
    protocolVersion: PROTOCOL_VERSION,
    type: "request:result",
    requestId,
    payload: rejection
      ? { status: "rejected", ...rejection }
      : { status: "accepted", data: {} },
  };
}
export function isLobbyControlResult(
  message: CommonMessage,
): message is LobbyControlResult {
  if (
    message.type !== "request:result" ||
    !isCounterId(message.requestId, "req")
  )
    return false;
  const p = message.payload;
  if (p.status === "accepted")
    return (
      !Object.hasOwn(p, "code") &&
      !Object.hasOwn(p, "message") &&
      p.data !== null &&
      typeof p.data === "object" &&
      !Array.isArray(p.data) &&
      Object.keys(p.data).length === 0
    );
  return (
    p.status === "rejected" &&
    !Object.hasOwn(p, "data") &&
    (p.code === "INVALID_REQUEST" || p.code === "FORBIDDEN_AUTHORITY") &&
    typeof p.message === "string" &&
    p.message.trim().length > 0
  );
}
