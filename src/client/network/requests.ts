import {
  createPlayerJoinMessage,
  hasNicknameText,
  createPrivateLobbyMessage,
  createJoinByCodeMessage,
  type LobbyAdmissionMessage,
} from "../../shared/protocol/join.js";
import { createClockPingMessage } from "../../shared/protocol/clock.js";
import { isRoomCode, normalizeRoomCode } from "../../shared/room-code.js";

export type JoinSendFailure =
  | "empty_nickname"
  | "invalid_code"
  | "not_connected"
  | "too_large"
  | "send_failed"
  | "request_id_exhausted";

export type JoinSendResult =
  | { ok: true }
  | { ok: false; reason: JoinSendFailure };

// A clock probe shares the connection's request counter; the caller correlates the
// pong by this ID, so a failed send reports no ID and is never retried or queued.
export type ProbeSendResult =
  | { ok: true; requestId: string }
  | { ok: false; reason: JoinSendFailure };

type RequestTransport = {
  readonly readyState: number;
  send(message: string): void;
};

// One adapter/counter per socket, outside Rel3c state. Future requests must share
// this counter; replacing a socket creates a fresh adapter. No retries/queue.
export function createRequestSender(transport: RequestTransport) {
  let nextRequest = 1;
  const admission = (
    nickname: string,
    make: (id: string) => LobbyAdmissionMessage,
  ): JoinSendResult => {
    if (!hasNicknameText(nickname))
      return { ok: false, reason: "empty_nickname" };
    if (transport.readyState !== WebSocket.OPEN)
      return { ok: false, reason: "not_connected" };
    if (!Number.isSafeInteger(nextRequest))
      return { ok: false, reason: "request_id_exhausted" };

    const message = JSON.stringify(make(`req_${nextRequest}`));
    // Approved inclusive 8 KiB UTF-8 client-message cap (INTERFACES.md).
    if (new TextEncoder().encode(message).byteLength > 8192) {
      return { ok: false, reason: "too_large" };
    }

    nextRequest += 1;
    try {
      transport.send(message);
      return { ok: true };
    } catch {
      // A failed send is never queued/retried, and its ID is never reused.
      return { ok: false, reason: "send_failed" };
    }
  };
  return {
    probe(): ProbeSendResult {
      if (transport.readyState !== WebSocket.OPEN)
        return { ok: false, reason: "not_connected" };
      if (!Number.isSafeInteger(nextRequest))
        return { ok: false, reason: "request_id_exhausted" };
      const requestId = `req_${nextRequest}`;
      nextRequest += 1;
      try {
        transport.send(JSON.stringify(createClockPingMessage(requestId)));
        return { ok: true, requestId };
      } catch {
        return { ok: false, reason: "send_failed" };
      }
    },
    join: (nickname: string) =>
      admission(nickname, (id) => createPlayerJoinMessage(nickname, id)),
    createLobby: (nickname: string) =>
      admission(nickname, (id) => createPrivateLobbyMessage(nickname, id)),
    joinByCode(nickname: string, draft: string): JoinSendResult {
      const code = normalizeRoomCode(draft);
      if (!isRoomCode(code)) return { ok: false, reason: "invalid_code" };
      return admission(nickname, (id) =>
        createJoinByCodeMessage(nickname, code, id),
      );
    },
  };
}
