import {
  isCounterId,
  isMilliseconds,
  PROTOCOL_VERSION,
  type CommonMessage,
} from "./common.js";

// Four-timestamp probe from the Approved clock alignment (TIMING.md). The browser
// keeps t0/t3 on its own clock; the server supplies t1/t2 on its monotonic session
// clock. Field names are implemented choices; the docs still list them as Open.
export type ClockPingMessage = {
  protocolVersion: typeof PROTOCOL_VERSION;
  type: "clock:ping";
  requestId: string;
  payload: Record<string, never>;
};
export type ClockPongMessage = {
  protocolVersion: typeof PROTOCOL_VERSION;
  type: "clock:pong";
  requestId: string;
  // receivedAtMs is t1 (request received), sentAtMs is t2 (reply about to send).
  payload: { receivedAtMs: number; sentAtMs: number };
};

export function createClockPingMessage(requestId: string): ClockPingMessage {
  return {
    protocolVersion: PROTOCOL_VERSION,
    type: "clock:ping",
    requestId,
    payload: {},
  };
}

export function createClockPongMessage(
  requestId: string,
  receivedAtMs: number,
  sentAtMs: number,
): ClockPongMessage {
  return {
    protocolVersion: PROTOCOL_VERSION,
    type: "clock:pong",
    requestId,
    payload: { receivedAtMs, sentAtMs },
  };
}

// After common preflight. A ping grants no membership and carries no client time:
// the server never derives its clock or deadlines from client-supplied values.
export function isClockPingMessage(
  message: CommonMessage,
): message is ClockPingMessage {
  return message.type === "clock:ping" && isCounterId(message.requestId, "req");
}

export function isClockPongMessage(
  message: CommonMessage,
): message is ClockPongMessage {
  const { receivedAtMs, sentAtMs } = message.payload;
  return (
    message.type === "clock:pong" &&
    isCounterId(message.requestId, "req") &&
    isMilliseconds(receivedAtMs) &&
    isMilliseconds(sentAtMs) &&
    sentAtMs >= receivedAtMs
  );
}
