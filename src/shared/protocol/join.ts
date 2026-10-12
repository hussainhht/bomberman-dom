import { isCounterId, PROTOCOL_VERSION, type CommonMessage } from "./common.js";

// Nickname intention only. Admission and normalization remain server-owned.
export type PlayerJoinMessage = {
  protocolVersion: typeof PROTOCOL_VERSION;
  type: "player:join";
  requestId: string;
  payload: { nickname: string };
};

// Outbound blank guard; shared nickname.ts owns full authoritative validation.
export function hasNicknameText(nickname: string): boolean {
  return nickname.trim().length > 0;
}

export type LobbyAdmissionMessage =
  | PlayerJoinMessage
  | {
      protocolVersion: typeof PROTOCOL_VERSION;
      type: "room:create";
      requestId: string;
      payload: { nickname: string };
    }
  | {
      protocolVersion: typeof PROTOCOL_VERSION;
      type: "room:join";
      requestId: string;
      payload: { nickname: string; code: string };
    };

export function createPrivateLobbyMessage(
  nickname: string,
  requestId: string,
): LobbyAdmissionMessage {
  return {
    protocolVersion: PROTOCOL_VERSION,
    type: "room:create",
    requestId,
    payload: { nickname },
  };
}

export function createJoinByCodeMessage(
  nickname: string,
  code: string,
  requestId: string,
): LobbyAdmissionMessage {
  return {
    protocolVersion: PROTOCOL_VERSION,
    type: "room:join",
    requestId,
    payload: { nickname, code },
  };
}

export function isLobbyAdmissionRequest(
  message: CommonMessage,
): message is LobbyAdmissionMessage {
  return (
    isCounterId(message.requestId, "req") &&
    typeof message.payload.nickname === "string" &&
    (message.type === "player:join" ||
      message.type === "room:create" ||
      (message.type === "room:join" &&
        typeof message.payload.code === "string"))
  );
}

export function createPlayerJoinMessage(
  nickname: string,
  requestId: string,
): PlayerJoinMessage {
  return {
    protocolVersion: PROTOCOL_VERSION,
    type: "player:join",
    requestId,
    payload: { nickname },
  };
}

// After common preflight; this grants no membership or nickname authority.
export function isPlayerJoinMessage(
  message: CommonMessage,
): message is PlayerJoinMessage {
  return (
    isPlayerJoinRequest(message) && hasNicknameText(message.payload.nickname)
  );
}

// Shape validation admits blank strings to authoritative nickname feedback;
// the existing outbound guard above still prevents ordinary blank sends.
export function isPlayerJoinRequest(
  message: CommonMessage,
): message is PlayerJoinMessage {
  return (
    message.type === "player:join" &&
    isCounterId(message.requestId, "req") &&
    typeof message.payload.nickname === "string"
  );
}
