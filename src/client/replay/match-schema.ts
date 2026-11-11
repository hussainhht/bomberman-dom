import { createActionSchema, type DeepReadonly } from "Rel3c";
import type {
  AuthoritativeBombRecord,
  AuthoritativeFlameRecord,
  AuthoritativeOutcomeRecord,
  AuthoritativePickupRecord,
  AuthoritativePlayerRecord,
  AuthoritativeTransition,
  AuthoritativeWarningRecord,
  GameEndPayload,
  GameStartPayload,
  GameUpdatePayload,
} from "../arena/match-consumer.js";

export interface AuthoritativeMatchState {
  matchId: string;
  rulesVersion: string;
  seq: number;
  tick: number;
  matchTimeMs: number;
  map: {
    settingId: string;
    columns: number;
    rows: number;
    walls: string[];
    blocks: Record<string, { x: number; y: number }>;
  };
  players: Record<string, AuthoritativePlayerRecord>;
  bombs: Record<string, AuthoritativeBombRecord>;
  flames: Record<string, AuthoritativeFlameRecord>;
  powerups: Record<string, AuthoritativePickupRecord>;
  warnings?: Record<string, AuthoritativeWarningRecord>;
  transitions: AuthoritativeTransition[];
  outcome: AuthoritativeOutcomeRecord | null;
}

export function createMatchStateFromStart(
  matchId: string,
  seq: number,
  tick: number,
  matchTimeMs: number,
  payload: GameStartPayload,
): AuthoritativeMatchState {
  return {
    matchId,
    rulesVersion: payload.rulesVersion ?? "1.0",
    seq,
    tick,
    matchTimeMs,
    map: {
      settingId: payload.map.settingId,
      columns: payload.map.columns,
      rows: payload.map.rows,
      walls: [...payload.map.walls],
      blocks: { ...(payload.state.blocks ?? payload.map.blocks ?? {}) },
    },
    players: { ...payload.state.players },
    bombs: { ...(payload.state.bombs ?? {}) },
    flames: { ...(payload.state.flames ?? {}) },
    powerups: { ...(payload.state.powerups ?? {}) },
    warnings: { ...(payload.state.warnings ?? {}) },
    transitions: [],
    outcome: payload.state.outcome ?? null,
  };
}

export function createInitialMatchState(): AuthoritativeMatchState {
  return {
    matchId: "",
    rulesVersion: "1.0",
    seq: 0,
    tick: 0,
    matchTimeMs: 0,
    map: {
      settingId: "super_meth_lab",
      columns: 13,
      rows: 11,
      walls: [],
      blocks: {},
    },
    players: {},
    bombs: {},
    flames: {},
    powerups: {},
    warnings: {},
    transitions: [],
    outcome: null,
  };
}

export interface StartMatchActionPayload {
  matchId: string;
  seq: number;
  tick: number;
  matchTimeMs: number;
  payload: GameStartPayload;
}

export interface UpdateMatchActionPayload {
  seq: number;
  tick: number;
  matchTimeMs: number;
  payload: GameUpdatePayload;
}

export interface EndMatchActionPayload {
  seq: number;
  tick: number;
  matchTimeMs: number;
  payload: GameEndPayload;
}

function isStartMatchPayload(value: unknown): value is StartMatchActionPayload {
  return typeof value === "object" && value !== null && "matchId" in value && "payload" in value;
}

function isUpdateMatchPayload(value: unknown): value is UpdateMatchActionPayload {
  return typeof value === "object" && value !== null && "seq" in value && "payload" in value;
}

function isEndMatchPayload(value: unknown): value is EndMatchActionPayload {
  return typeof value === "object" && value !== null && "payload" in value;
}

function copyPlayers(source: DeepReadonly<Record<string, AuthoritativePlayerRecord>>): Record<string, AuthoritativePlayerRecord> {
  const result: Record<string, AuthoritativePlayerRecord> = {};
  for (const [id, p] of Object.entries(source)) {
    result[id] = {
      id: p.id,
      nickname: p.nickname,
      characterId: p.characterId,
      appearance: p.appearance,
      x: p.x,
      y: p.y,
      facing: p.facing,
      lives: p.lives,
      eliminated: p.eliminated,
      protectedUntilMs: p.protectedUntilMs,
      bombCapacity: p.bombCapacity,
      placedBombs: p.placedBombs,
      flameRange: p.flameRange,
      speedTilesPerSecond: p.speedTilesPerSecond,
      speedLevel: p.speedLevel,
      poisonUntilMs: p.poisonUntilMs,
      collectedUpgrades: p.collectedUpgrades ? [...p.collectedUpgrades] : undefined,
      ackSeq: p.ackSeq,
      lastTravelDirection: p.lastTravelDirection,
      lastRequestedDirection: p.lastRequestedDirection,
      turnBufferMs: p.turnBufferMs,
      bombExitAllowances: p.bombExitAllowances ? [...p.bombExitAllowances] : undefined,
      path: p.path ? p.path.map(pt => ({ x: pt.x, y: pt.y })) : undefined,
    };
  }
  return result;
}

function copyFlames(source: DeepReadonly<Record<string, AuthoritativeFlameRecord>> | undefined): Record<string, AuthoritativeFlameRecord> {
  const result: Record<string, AuthoritativeFlameRecord> = {};
  if (!source) return result;
  for (const [id, f] of Object.entries(source)) {
    result[id] = {
      id: f.id,
      cells: f.cells.map(c => ({ x: c.x, y: c.y })),
      startedAtMs: f.startedAtMs,
      endsAtMs: f.endsAtMs,
    };
  }
  return result;
}

function copyTransitions(source: DeepReadonly<AuthoritativeTransition[]> | undefined): AuthoritativeTransition[] {
  if (!source) return [];
  return source.map(t => ({
    kind: t.kind,
    matchTimeMs: t.matchTimeMs,
    bombId: t.bombId,
    blockId: t.blockId,
    pickupId: t.pickupId,
    flameCells: t.flameCells ? t.flameCells.map(c => ({ x: c.x, y: c.y })) : undefined,
  }));
}

export const authoritativeMatchSchema = createActionSchema<AuthoritativeMatchState>({ version: "match/1" })(
  ({ action }) => ({
    startMatch: action(isStartMatchPayload, (draft, { matchId, seq, tick, matchTimeMs, payload }) => {
      draft.matchId = matchId;
      draft.rulesVersion = payload.rulesVersion ?? "1.0";
      draft.seq = seq;
      draft.tick = tick;
      draft.matchTimeMs = matchTimeMs;
      draft.map = {
        settingId: payload.map.settingId,
        columns: payload.map.columns,
        rows: payload.map.rows,
        walls: [...payload.map.walls],
        blocks: { ...(payload.map.blocks ?? {}) },
      };
      draft.players = copyPlayers(payload.state.players);
      draft.bombs = { ...(payload.state.bombs ?? {}) };
      draft.flames = copyFlames(payload.state.flames);
      draft.powerups = { ...(payload.state.powerups ?? {}) };
      draft.warnings = { ...(payload.state.warnings ?? {}) };
      draft.transitions = [];
      draft.outcome = payload.state.outcome ?? null;
    }),

    updateMatch: action(isUpdateMatchPayload, (draft, { seq, tick, matchTimeMs, payload }) => {
      draft.seq = seq;
      draft.tick = tick;
      draft.matchTimeMs = matchTimeMs;
      draft.players = copyPlayers(payload.state.players);
      draft.map.blocks = { ...(payload.state.blocks ?? {}) };
      draft.bombs = { ...(payload.state.bombs ?? {}) };
      draft.flames = copyFlames(payload.state.flames);
      draft.powerups = { ...(payload.state.powerups ?? {}) };
      draft.warnings = { ...(payload.state.warnings ?? {}) };
      draft.transitions = copyTransitions(payload.transitions);
      if (payload.state.outcome) {
        draft.outcome = payload.state.outcome;
      }
    }),

    endMatch: action(isEndMatchPayload, (draft, { seq, tick, matchTimeMs, payload }) => {
      draft.seq = seq;
      draft.tick = tick;
      draft.matchTimeMs = matchTimeMs;
      draft.players = copyPlayers(payload.state.players);
      if (payload.state.blocks) draft.map.blocks = { ...payload.state.blocks };
      draft.bombs = { ...(payload.state.bombs ?? {}) };
      draft.flames = copyFlames(payload.state.flames);
      draft.powerups = { ...(payload.state.powerups ?? {}) };
      draft.warnings = { ...(payload.state.warnings ?? {}) };
      draft.transitions = copyTransitions(payload.transitions);
      draft.outcome = payload.state.outcome;
    }),
  }),
);

export type AuthoritativeMatchSchema = typeof authoritativeMatchSchema;

export interface AuthoritativeMatchActions {
  startMatch: (payload: StartMatchActionPayload) => void;
  updateMatch: (payload: UpdateMatchActionPayload) => void;
  endMatch: (payload: EndMatchActionPayload) => void;
}
