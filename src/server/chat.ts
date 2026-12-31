import { CHAT_HISTORY_LIMIT, CHAT_TEXT_FEEDBACK, validateChatText } from "../shared/chat.js";
import type { CommonMessage } from "../shared/protocol/common.js";
import { rejection, sendResult, type RequestResult } from "./realtime/replies.js";
import type { ConnectedClient, ServerRoom } from "./room.js";

// One bucket per connection, shared across room/screen changes. No timers or
// ambient clocks: callers supply server-process monotonic receipt time.
export type ChatAllowance = {
  allowance(nowMs: number): number;
  spend(nowMs: number): boolean;
};

export function createChatAllowance(): ChatAllowance {
  // Store allowance in refill milliseconds to avoid rounding one full token
  // down after repeated fractional refills (e.g. 1999 ms then 1 ms).
  let creditMs = 6000;
  let lastMs: number | undefined;
  return {
    allowance(nowMs: number): number {
      if (!Number.isFinite(nowMs)) return 0;
      const at = Math.max(lastMs ?? nowMs, nowMs);
      const currentCredit = Math.min(6000, creditMs + at - (lastMs ?? at));
      return Math.min(3, currentCredit / 2000);
    },
    spend(nowMs: number): boolean {
      if (!Number.isFinite(nowMs)) return false;
      const at = Math.max(lastMs ?? nowMs, nowMs);
      creditMs = Math.min(6000, creditMs + at - (lastMs ?? at));
      lastMs = at;
      if (creditMs < 2000) return false;
      creditMs -= 2000;
      return true;
    },
  };
}

/** One line to everyone in the room, and a private answer when the sender asked for one. */
export function sayInRoom({ client, room, msg, nowMs, broadcast }: {
  client: ConnectedClient;
  room: ServerRoom | undefined;
  msg: CommonMessage;
  nowMs: () => number;
  broadcast(room: ServerRoom, message: Record<string, unknown>): void;
}): void {
  const { requestId, roomId, payload } = msg;
  const answer = (result: RequestResult): void => {
    if (typeof requestId === "string" && requestId) sendResult(client.socket, requestId, result);
  };
  const sender = room?.players.find(({ id }) => id === client.playerId);
  if (!room || !sender || (roomId !== undefined && roomId !== room.id)) {
    return answer(rejection("NOT_IN_ROOM", "Must join a room before sending chat."));
  }
  const validated = validateChatText(typeof payload.text === "string" ? payload.text : "");
  if (!validated.ok) return answer(rejection(validated.code, CHAT_TEXT_FEEDBACK[validated.code]));
  const now = nowMs();
  if (!client.chatAllowance.spend(now)) {
    return answer(rejection("CHAT_RATE_LIMITED", "Chat is too fast. Wait a moment before sending again."));
  }

  const { text } = validated;
  const messageId = `chat_${++room.chatCounter}`;
  const line = {
    protocolVersion: 1, type: "chat:message", roomId: room.id, serverTimeMs: now,
    payload: { messageId, playerId: sender.id, nickname: sender.nickname, text },
  };
  room.chatLog = [...room.chatLog, line].slice(-CHAT_HISTORY_LIMIT);
  broadcast(room, line);
  answer({ status: "accepted", data: { roomId: room.id, messageId, text } });
}
