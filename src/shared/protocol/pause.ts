import {
  isCounterId, isMatchId, isMilliseconds, isPlayerId, isRoomId, isSequence, PROTOCOL_VERSION,
  type CommonMessage,
} from "./common.js";

type PauseContext = {
  voteId: number;
  requesterPlayerId: string;
  requesterNickname: string;
  eligiblePlayerIds: string[];
  deadlineMs: number;
};

export type PauseEndReason = "declined" | "expired" | "roster_changed" | "resumed";
export type MatchPauseState =
  | { phase: "running"; reason?: PauseEndReason }
  | ({ phase: "voting"; acceptedPlayerIds: string[] } & PauseContext)
  | ({ phase: "paused" } & PauseContext)
  | ({ phase: "resuming" } & PauseContext);

export type PauseRequest = {
  protocolVersion: typeof PROTOCOL_VERSION;
  requestId: string;
  roomId: string;
  matchId: string;
} & (
  | { type: "game:pause-request"; payload: Record<string, never> }
  | { type: "game:pause-vote"; payload: { voteId: number; accept: boolean } }
  | { type: "game:resume-request"; payload: { voteId: number } }
);

export function isPauseRequestType(type: string): type is PauseRequest["type"] {
  return type === "game:pause-request" || type === "game:pause-vote" || type === "game:resume-request";
}

function isVoteId(value: unknown): value is number {
  return isSequence(value) && value > 0;
}

export function readPauseRequest(message: CommonMessage): PauseRequest | undefined {
  const { type, requestId, roomId, matchId, payload } = message;
  if (message.protocolVersion !== PROTOCOL_VERSION || !isCounterId(requestId, "req") ||
      !isRoomId(roomId) || !isMatchId(matchId)) return undefined;
  const context = { protocolVersion: PROTOCOL_VERSION, requestId, roomId, matchId } as const;
  const forbidden = ["playerId", "eligiblePlayerIds", "acceptedPlayerIds", "requesterPlayerId", "hostPlayerId", "deadlineMs"];
  if (forbidden.some(key => Object.hasOwn(payload, key) || Object.hasOwn(message, key))) return undefined;
  if (type === "game:pause-request") return { ...context, type, payload: {} };
  const { voteId, accept } = payload;
  if (!isVoteId(voteId)) return undefined;
  if (type === "game:pause-vote" && typeof accept === "boolean") return { ...context, type, payload: { voteId, accept } };
  if (type === "game:resume-request") return { ...context, type, payload: { voteId } };
  return undefined;
}

function readPlayerIds(value: unknown): string[] | undefined {
  if (!Array.isArray(value) || value.length > 4 || !value.every(isPlayerId) || new Set(value).size !== value.length) return undefined;
  return [...value];
}

export function readMatchPauseState(value: unknown): MatchPauseState | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const { phase, reason, voteId, requesterPlayerId, requesterNickname, eligiblePlayerIds, acceptedPlayerIds, deadlineMs } =
    value as Record<string, unknown>;
  if (phase === "running") {
    if (reason === undefined) return { phase };
    if (reason === "declined" || reason === "expired" || reason === "roster_changed" || reason === "resumed") return { phase, reason };
    return undefined;
  }
  const eligible = readPlayerIds(eligiblePlayerIds);
  if (!isVoteId(voteId) || !isPlayerId(requesterPlayerId) || typeof requesterNickname !== "string" ||
      requesterNickname.length === 0 || !isMilliseconds(deadlineMs) || !eligible?.length) return undefined;
  const context = { voteId, requesterPlayerId, requesterNickname, eligiblePlayerIds: eligible, deadlineMs };
  if (phase === "voting") {
    const accepted = readPlayerIds(acceptedPlayerIds);
    if (!accepted?.includes(requesterPlayerId) || !accepted.every(id => eligible.includes(id))) return undefined;
    return { phase, ...context, acceptedPlayerIds: accepted };
  }
  if (phase === "paused" || phase === "resuming") return { phase, ...context };
  return undefined;
}

export type PauseStateMessage = {
  protocolVersion: typeof PROTOCOL_VERSION;
  type: "game:pause-state";
  roomId: string;
  matchId: string;
  revision: number;
  tick: number;
  matchTimeMs: number;
  serverTimeMs: number;
  payload: { pause: MatchPauseState };
};

export function readPauseStateMessage(message: CommonMessage): PauseStateMessage | undefined {
  const { type, roomId, matchId, revision, tick, matchTimeMs, serverTimeMs } = message;
  if (message.protocolVersion !== PROTOCOL_VERSION || type !== "game:pause-state" || !isRoomId(roomId) ||
      !isMatchId(matchId) || !isSequence(revision) || !isSequence(tick) || !isMilliseconds(matchTimeMs) ||
      !isMilliseconds(serverTimeMs)) return undefined;
  const pause = readMatchPauseState(message.payload.pause);
  return pause ? {
    protocolVersion: PROTOCOL_VERSION, type, roomId, matchId, revision, tick, matchTimeMs, serverTimeMs,
    payload: { pause },
  } : undefined;
}
