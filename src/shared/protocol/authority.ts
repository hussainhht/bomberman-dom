import { isMatchId, isMilliseconds, isPlayerId, isRoomId, isSequence, PROTOCOL_VERSION, type CommonMessage } from "./common.js";
import { readGameConfiguration, readGameMap, readGamePlayers, type GameConfiguration, type GameMapData } from "./game.js";

// The entity schema is supplied by the rule owner, rather than invented by the
// transport. Both ends MUST use the same reviewed codec. No production codec or
// full game engine is installed by the movement-only shell.
export type MatchOutcome =
  | { kind: "winner"; winnerPlayerId: string; reason: string }
  | { kind: "draw"; winnerPlayerId: null; reason: string };
export type AuthorityCodec<State, Transition> = {
  readState(value: unknown): State | undefined;
  readTransitions(value: unknown): Transition[] | undefined;
  playerIds(state: State): readonly string[];
  initial(state: State): { map: GameMapData; configuration: GameConfiguration };
};
export type AuthorityFrame<State, Transition> = {
  protocolVersion: typeof PROTOCOL_VERSION;
  type: "game:start" | "game:update" | "game:end";
  roomId: string; matchId: string; seq: number; tick: number; matchTimeMs: number;
  payload: {
    state: State; transitions: Transition[]; outcome: MatchOutcome | null;
    // Initial map/configuration belong to the same validated state schema.
    rulesVersion?: string;
    map?: GameMapData; configuration?: GameConfiguration;
  };
};

export function readOutcome(value: unknown): MatchOutcome | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const v = value as Record<string, unknown>;
  if (typeof v.reason !== "string" || v.reason.length === 0 || v.reason.length > 64) return undefined;
  if (v.kind === "winner" && isPlayerId(v.winnerPlayerId))
    return { kind: "winner", winnerPlayerId: v.winnerPlayerId, reason: v.reason };
  if (v.kind === "draw" && v.winnerPlayerId === null)
    return { kind: "draw", winnerPlayerId: null, reason: v.reason };
  return undefined;
}

export function readAuthorityFrame<State, Transition>(message: CommonMessage, codec: AuthorityCodec<State, Transition>): AuthorityFrame<State, Transition> | undefined {
  if (message.protocolVersion !== PROTOCOL_VERSION || !["game:start", "game:update", "game:end"].includes(message.type) ||
    !isRoomId(message.roomId) || !isMatchId(message.matchId) || !isSequence(message.seq) ||
    !isSequence(message.tick) || !isMilliseconds(message.matchTimeMs)) return undefined;
  const { rulesVersion } = message.payload;
  if (message.type === "game:start" && (message.seq !== 0 || message.tick !== 0 || message.matchTimeMs !== 0 ||
    typeof rulesVersion !== "string" || rulesVersion.length === 0 || rulesVersion.length > 64)) return undefined;
  const state = codec.readState(message.payload.state);
  const transitions = codec.readTransitions(message.payload.transitions);
  if (state === undefined || transitions === undefined) return undefined;
  const outcome = message.payload.outcome === null ? null : readOutcome(message.payload.outcome);
  if (outcome === undefined || (message.type === "game:end") !== (outcome !== null)) return undefined;
  const ids = codec.playerIds(state);
  if (ids.length < 2 || ids.length > 4 || new Set(ids).size !== ids.length || !ids.every(isPlayerId) ||
    (outcome?.kind === "winner" && !ids.includes(outcome.winnerPlayerId))) return undefined;
  // Preserve the shipped movement snapshot's required player fields and initial
  // map/configuration. Full entity fields are additive and codec-owned.
  if (!state || typeof state !== "object" || !("players" in state) || !readGamePlayers(state.players)) return undefined;
  let initial: { map: GameMapData; configuration: GameConfiguration } | undefined;
  if (message.type === "game:start") {
    const map = readGameMap(message.payload.map, new Set(ids));
    const configuration = readGameConfiguration(message.payload.configuration);
    if (!map || !configuration) return undefined;
    initial = { map, configuration };
  }
  return {
    protocolVersion: PROTOCOL_VERSION, type: message.type as AuthorityFrame<State, Transition>["type"],
    roomId: message.roomId, matchId: message.matchId, seq: message.seq, tick: message.tick, matchTimeMs: message.matchTimeMs,
    payload: { state: structuredClone(state), transitions: structuredClone(transitions), outcome,
      ...(initial ? { rulesVersion: rulesVersion as string, ...initial } : {}) },
  };
}
