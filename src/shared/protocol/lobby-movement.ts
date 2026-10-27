import { isCounterId, isPlayerId, isRoomId, isSequence, type CommonMessage } from "./common.js";
import { isMoveDirection, type MoveDirection } from "./game.js";
export type LobbyPosition = { x: number; y: number; direction: MoveDirection; settledInputSeq: number };
export type LobbyPositions = { columns: number; rows: number; positions: Record<string, LobbyPosition> };
export type LobbyMoveRequest = {
  protocolVersion: 1; type: "lobby:move"; roomId: string; requestId: string;
  payload: { inputSeq: number; direction: MoveDirection };
};
export const createLobbyMove = (roomId: string, inputSeq: number, direction: MoveDirection, requestId: string): LobbyMoveRequest =>
  ({ protocolVersion: 1, type: "lobby:move", roomId, requestId, payload: { inputSeq, direction } });
export function isLobbyMove(message: CommonMessage): message is LobbyMoveRequest {
  return message.type === "lobby:move" && isRoomId(message.roomId) && isCounterId(message.requestId, "req") &&
    isSequence(message.payload.inputSeq) && message.payload.inputSeq > 0 && isMoveDirection(message.payload.direction) &&
    !["playerId", "senderId", "id", "nickname", "x", "y", "position", "speed", "elapsedMs", "deltaMs", "tick", "serverTimeMs", "matchId", "lives", "hostPlayerId"].some(key =>
      Object.hasOwn(message, key) || Object.hasOwn(message.payload, key));
}
export function readLobbyPositions(value: unknown, ids: readonly string[]): LobbyPositions | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const v = value as Record<string, unknown>;
  const { columns, rows, positions } = v;
  if (!Number.isSafeInteger(columns) || !Number.isSafeInteger(rows) || (columns as number) < 2 || (rows as number) < 2 ||
    (columns as number) > 64 || (rows as number) > 64 || !positions || typeof positions !== "object" || Array.isArray(positions)) return undefined;
  const entries = Object.entries(positions);
  if (entries.length !== ids.length || entries.length > 4) return undefined;
  const out: Record<string, LobbyPosition> = {};
  for (const [id, raw] of entries) {
    if (!isPlayerId(id) || !ids.includes(id) || !raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
    const p = raw as Record<string, unknown>;
    if (typeof p.x !== "number" || !Number.isFinite(p.x) || p.x < 0 || p.x > (columns as number) ||
      typeof p.y !== "number" || !Number.isFinite(p.y) || p.y < 0 || p.y > (rows as number) ||
      !isMoveDirection(p.direction) || !isSequence(p.settledInputSeq)) return undefined;
    out[id] = { x: p.x, y: p.y, direction: p.direction, settledInputSeq: p.settledInputSeq };
  }
  return { columns: columns as number, rows: rows as number, positions: out };
}
