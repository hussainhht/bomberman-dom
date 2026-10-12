import {
  createPlayerJoinMessage,
  hasNicknameText,
} from "../../shared/protocol/join.js";

export type JoinSendFailure =
  | "empty_nickname"
  | "not_connected"
  | "too_large"
  | "send_failed"
  | "request_id_exhausted";

export type JoinSendResult =
  | { ok: true }
  | { ok: false; reason: JoinSendFailure };

type RequestTransport = {
  readonly readyState: number;
  send(message: string): void;
};

// One adapter/counter per socket, outside Rel3c state. Future requests must share
// this counter; replacing a socket creates a fresh adapter. No retries/queue.
export function createRequestSender(transport: RequestTransport) {
  let nextRequest = 1;

  return {
    join(nickname: string): JoinSendResult {
      if (!hasNicknameText(nickname))
        return { ok: false, reason: "empty_nickname" };
      if (transport.readyState !== WebSocket.OPEN)
        return { ok: false, reason: "not_connected" };
      if (!Number.isSafeInteger(nextRequest))
        return { ok: false, reason: "request_id_exhausted" };

      const message = JSON.stringify(
        createPlayerJoinMessage(nickname, `req_${nextRequest}`),
      );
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
    },
  };
}
