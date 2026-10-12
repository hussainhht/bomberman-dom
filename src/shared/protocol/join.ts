import { isCounterId, PROTOCOL_VERSION, type CommonMessage } from "./common.js";

// Outbound nickname-entry request only. Admission remains server-owned.
export type PlayerJoinMessage = {
  protocolVersion: typeof PROTOCOL_VERSION;
  type: "player:join";
  requestId: string;
  payload: { nickname: string };
};

// This slice checks only blank input; full normalization/format rules are pending.
export function hasNicknameText(nickname: string): boolean {
  return nickname.trim().length > 0;
}

export function createPlayerJoinMessage(
  nickname: string,
  requestId: string,
): PlayerJoinMessage {
  return { protocolVersion: PROTOCOL_VERSION, type: "player:join", requestId, payload: { nickname } };
}

// After common preflight; this grants no membership or nickname authority.
export function isPlayerJoinMessage(message: CommonMessage): message is PlayerJoinMessage {
  return message.type === "player:join"
    && isCounterId(message.requestId, "req")
    && typeof message.payload.nickname === "string"
    && hasNicknameText(message.payload.nickname);
}
