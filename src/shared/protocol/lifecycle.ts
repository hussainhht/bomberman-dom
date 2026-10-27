import { isCounterId, isRoomId, PROTOCOL_VERSION, type CommonMessage } from "./common.js";

// Scoped implementation contracts for C7; team schema review remains pending.
export type PlayAgainRequest = {
  protocolVersion: typeof PROTOCOL_VERSION; type: "room:play-again";
  requestId: string; roomId: string; payload: Record<string, never>;
};
export type PlayAgainResult = {
  protocolVersion: typeof PROTOCOL_VERSION; type: "request:result"; requestId: string;
  payload: { status: "accepted"; data: { roomId: string; sourceRoomId: string } }
    | { status: "rejected"; code: "REMATCH_UNAVAILABLE"; message: string };
};
export type RoomExpiredMessage = {
  protocolVersion: typeof PROTOCOL_VERSION; type: "room:expired"; roomId: string;
  payload: { reason: "finished_timeout" };
};

export const createPlayAgainRequest = (roomId: string, requestId: string): PlayAgainRequest =>
  ({ protocolVersion: PROTOCOL_VERSION, type: "room:play-again", roomId, requestId, payload: {} });

export function isPlayAgainRequest(message: CommonMessage): message is PlayAgainRequest {
  return message.type === "room:play-again" && isCounterId(message.requestId, "req") && isRoomId(message.roomId) &&
    !Object.hasOwn(message.payload, "roomId") &&
    !["playerId", "nickname", "destinationId", "destinationRoomId", "matchId", "hostPlayerId", "visibility", "mapId", "characterId", "lives", "outcome", "winner", "x", "y", "code", "host"].some(key =>
      Object.hasOwn(message.payload, key) || Object.hasOwn(message, key));
}
export function isPlayAgainResult(message: CommonMessage): message is PlayAgainResult {
  if (message.type !== "request:result" || !isCounterId(message.requestId, "req")) return false;
  const p = message.payload;
  if (p.status === "rejected") return p.code === "REMATCH_UNAVAILABLE" && typeof p.message === "string";
  const data = p.data;
  return p.status === "accepted" && data !== null && typeof data === "object" && !Array.isArray(data) &&
    isRoomId((data as Record<string, unknown>).roomId) && isRoomId((data as Record<string, unknown>).sourceRoomId);
}
export const createRoomExpiredMessage = (roomId: string): RoomExpiredMessage =>
  ({ protocolVersion: PROTOCOL_VERSION, type: "room:expired", roomId, payload: { reason: "finished_timeout" } });
export const isRoomExpiredMessage = (message: CommonMessage): message is RoomExpiredMessage =>
  message.type === "room:expired" && isRoomId(message.roomId) && message.payload.reason === "finished_timeout";

