import { CHAT_HISTORY_LIMIT, validateChatText, type ChatTextCode } from "../chat.js";
import { validateNickname } from "../nickname.js";
import { isCounterId, isMilliseconds, isPlayerId, isRoomId, PROTOCOL_VERSION, type CommonMessage } from "./common.js";

export type ChatEntry = {
  messageId: string;
  playerId: string;
  nickname: string;
  text: string;
  serverTimeMs: number;
};
export type ChatSendMessage = {
  protocolVersion: typeof PROTOCOL_VERSION;
  type: "chat:send";
  requestId: string;
  payload: { text: string };
};
export type ChatMessage = {
  protocolVersion: typeof PROTOCOL_VERSION;
  type: "chat:message";
  roomId: string;
  serverTimeMs: number;
  payload: Omit<ChatEntry, "serverTimeMs">;
};
export type ChatRejectionCode = ChatTextCode | "INVALID_REQUEST" | "NOT_IN_ROOM" | "CHAT_RATE_LIMITED" | "CHAT_ID_EXHAUSTED";
export type ChatResult = {
  protocolVersion: typeof PROTOCOL_VERSION;
  type: "request:result";
  requestId: string;
  payload:
    | { status: "accepted"; data: { roomId: string; messageId: string } }
    | { status: "rejected"; code: ChatRejectionCode; message: string };
};

const authorityFields = ["playerId", "senderId", "nickname", "roomId", "messageId", "timestamp", "serverTimeMs", "seq", "order"];
export function hasChatAuthorityClaims(message: CommonMessage): boolean {
  return authorityFields.some(key => Object.hasOwn(message, key) || Object.hasOwn(message.payload, key));
}
export function isChatSendMessage(message: CommonMessage): message is ChatSendMessage {
  return message.type === "chat:send" && isCounterId(message.requestId, "req") &&
    typeof message.payload.text === "string" && !hasChatAuthorityClaims(message);
}
export function createChatSendMessage(text: string, requestId: string): ChatSendMessage {
  return { protocolVersion: PROTOCOL_VERSION, type: "chat:send", requestId, payload: { text } };
}
export function isChatEntry(value: unknown): value is ChatEntry {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const e = value as Record<string, unknown>;
  if (!isCounterId(e.messageId, "chat") || !isPlayerId(e.playerId) ||
    !isMilliseconds(e.serverTimeMs) || typeof e.nickname !== "string" || typeof e.text !== "string") return false;
  const name = validateNickname(e.nickname);
  const text = validateChatText(e.text);
  return name.ok && name.nickname === e.nickname && text.ok && text.text === e.text;
}
export function copyChatEntry(entry: ChatEntry): ChatEntry {
  return { messageId: entry.messageId, playerId: entry.playerId, nickname: entry.nickname, text: entry.text, serverTimeMs: entry.serverTimeMs };
}
export function isChatHistory(value: unknown): value is ChatEntry[] {
  if (!Array.isArray(value) || value.length > CHAT_HISTORY_LIMIT) return false;
  let previousId = 0, previousTime = 0;
  for (const entry of value) {
    if (!isChatEntry(entry)) return false;
    const id = Number(entry.messageId.slice(5));
    if (id <= previousId || entry.serverTimeMs < previousTime) return false;
    previousId = id;
    previousTime = entry.serverTimeMs;
  }
  return true;
}
export function createChatMessage(roomId: string, entry: ChatEntry): ChatMessage {
  const { serverTimeMs, ...payload } = copyChatEntry(entry);
  return { protocolVersion: PROTOCOL_VERSION, type: "chat:message", roomId, serverTimeMs, payload };
}
export function isChatMessage(message: CommonMessage): message is ChatMessage {
  return message.type === "chat:message" && isRoomId(message.roomId) &&
    isChatEntry({ ...message.payload, serverTimeMs: message.serverTimeMs });
}
export function createChatResult(requestId: string, payload: ChatResult["payload"]): ChatResult {
  return { protocolVersion: PROTOCOL_VERSION, type: "request:result", requestId, payload };
}
export function isChatResult(message: CommonMessage): message is ChatResult {
  if (message.type !== "request:result" || !isCounterId(message.requestId, "req")) return false;
  const p = message.payload;
  if (p.status === "accepted") {
    const data = p.data as Record<string, unknown> | null;
    return !Object.hasOwn(p, "code") && !Object.hasOwn(p, "message") && !!data &&
      typeof data === "object" && !Array.isArray(data) && isRoomId(data.roomId) && isCounterId(data.messageId, "chat");
  }
  return p.status === "rejected" && !Object.hasOwn(p, "data") &&
    ["INVALID_REQUEST", "NOT_IN_ROOM", "CHAT_EMPTY", "CHAT_TOO_LONG", "CHAT_TOO_MANY_BYTES", "CHAT_INVALID_TEXT", "CHAT_RATE_LIMITED", "CHAT_ID_EXHAUSTED"].includes(p.code as string) &&
    typeof p.message === "string" && p.message.trim().length > 0;
}
