import { createActionSchema, type DeepReadonly } from "Rel3c";
import type { AbilityEffectRecord } from "../../shared/abilities.js";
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
import { copyStandings } from "../../shared/standings.js";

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
  /** Bad Blood only. */
  effects?: Record<string, AbilityEffectRecord>;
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
    ...(payload.state.effects ? { effects: { ...payload.state.effects } } : {}),
    transitions: [],
    outcome: copyOutcome(payload.state.outcome),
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

export interface EntityFieldPatch {
  set: Record<string, unknown>;
  removed?: string[];
  order?: string[];
}

export interface EntityCollectionPatch {
  changed?: Record<string, EntityFieldPatch>;
  removed?: string[];
  order?: string[];
}

export interface MatchStatePatch {
  players?: EntityCollectionPatch;
  blocks?: EntityCollectionPatch;
  bombs?: EntityCollectionPatch;
  flames?: EntityCollectionPatch;
  powerups?: EntityCollectionPatch;
  warnings?: EntityCollectionPatch;
  effects?: EntityCollectionPatch;
  transitions?: AuthoritativeTransition[];
  outcome?: AuthoritativeOutcomeRecord;
}

export interface PatchMatchActionPayload {
  seq: number;
  tick: number;
  matchTimeMs: number;
  patch: MatchStatePatch;
}

const collectionKeys = ["players", "blocks", "bombs", "flames", "powerups", "warnings", "effects"] as const;
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function stringList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(item => typeof item === "string");
}
function isCollectionPatch(value: unknown): value is EntityCollectionPatch {
  if (!isRecord(value) || Object.keys(value).some(key => !["changed", "removed", "order"].includes(key))) return false;
  if (value.removed !== undefined && !stringList(value.removed)) return false;
  if (value.order !== undefined && !stringList(value.order)) return false;
  return value.changed === undefined || (isRecord(value.changed) && Object.values(value.changed).every(change =>
    isRecord(change) && isRecord(change.set) && Object.keys(change).every(key => ["set", "removed", "order"].includes(key))
    && (change.removed === undefined || stringList(change.removed)) && (change.order === undefined || stringList(change.order))));
}
function isPatchMatchPayload(value: unknown): value is PatchMatchActionPayload {
  if (!isRecord(value) || !Number.isSafeInteger(value.seq) || !Number.isSafeInteger(value.tick)
    || typeof value.matchTimeMs !== "number" || !Number.isFinite(value.matchTimeMs) || value.matchTimeMs < 0 || !isRecord(value.patch)) return false;
  return Object.entries(value.patch).every(([key, item]) => {
    if (collectionKeys.includes(key as typeof collectionKeys[number])) return isCollectionPatch(item);
    if (key === "transitions") return Array.isArray(item);
    if (key === "outcome") return isRecord(item);
    return false;
  });
}

function sameData(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true;
  if (typeof left !== "object" || left === null || typeof right !== "object" || right === null) return false;
  const keys = Object.keys(left);
  return keys.length === Object.keys(right).length && keys.every(key => Object.hasOwn(right, key)
    && sameData((left as Record<string, unknown>)[key], (right as Record<string, unknown>)[key]));
}
function sameKeys(left: object, right: object): boolean {
  const a = Object.keys(left), b = Object.keys(right);
  return a.length === b.length && a.every((key, index) => key === b[index]);
}
function collectionPatch(previous: object, next: object): EntityCollectionPatch | undefined {
  const before = previous as Record<string, Record<string, unknown>>;
  const after = next as Record<string, Record<string, unknown>>;
  const removed = Object.keys(before).filter(id => !Object.hasOwn(after, id));
  const changes: [string, EntityFieldPatch][] = [];
  for (const [id, value] of Object.entries(after)) {
    const old = before[id] ?? {};
    const set = Object.fromEntries(Object.entries(value).filter(([key, item]) => !Object.hasOwn(old, key) || !sameData(old[key], item)));
    const removedFields = Object.keys(old).filter(key => !Object.hasOwn(value, key));
    if (Object.keys(set).length || removedFields.length || !sameKeys(old, value)) changes.push([id, {
      set, ...(removedFields.length ? { removed: removedFields } : {}), ...(!sameKeys(old, value) ? { order: Object.keys(value) } : {}),
    }]);
  }
  if (!changes.length && !removed.length && sameKeys(before, after)) return undefined;
  return { ...(changes.length ? { changed: Object.fromEntries(changes) } : {}), ...(removed.length ? { removed } : {}),
    ...(!sameKeys(before, after) ? { order: Object.keys(after) } : {}) };
}

// These are JSON-origin authoritative DTOs, normalized by the same copy helpers
// as legacy updateMatch. Preserve undefined fields and property/array order.
function cloneData(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(cloneData);
  return isRecord(value) ? Object.fromEntries(Object.entries(value).map(([key, item]) => [key, cloneData(item)])) : value;
}
function ordered(value: Record<string, unknown>, keys: readonly string[]): Record<string, unknown> {
  if (keys.length !== Object.keys(value).length || new Set(keys).size !== keys.length || keys.some(key => !Object.hasOwn(value, key))) {
    throw new Error("Match patch order must retain exactly the existing fields.");
  }
  return Object.fromEntries(keys.map(key => [key, cloneData(value[key])]));
}
function applyCollection<T extends object>(target: Record<string, T>, patch: DeepReadonly<EntityCollectionPatch>): Record<string, T> | null {
  for (const id of patch.removed ?? []) delete target[id];
  for (const [id, change] of Object.entries(patch.changed ?? {})) {
    const value = { ...cloneData(target[id] ?? {}) as Record<string, unknown>, ...cloneData(change.set) as Record<string, unknown> };
    for (const key of change.removed ?? []) delete value[key];
    target[id] = (change.order ? ordered(value, change.order) : value) as T;
  }
  return patch.order ? ordered(target, patch.order) as Record<string, T> : null;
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
      ...(p.ability ? { ability: { ...p.ability } } : {}),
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

export function copyOutcome(source: DeepReadonly<AuthoritativeOutcomeRecord> | null | undefined) {
  if (!source) return null;
  const { standings, ...outcome } = source;
  return standings ? { ...outcome, standings: copyStandings(standings) } : outcome;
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

/** Lossless local adapter; every accepted publication still becomes one root. */
export function createMatchPatch(previous: DeepReadonly<AuthoritativeMatchState>, payload: GameUpdatePayload): MatchStatePatch {
  const next = { players: copyPlayers(payload.state.players), blocks: payload.state.blocks ?? {}, bombs: payload.state.bombs ?? {},
    flames: copyFlames(payload.state.flames), powerups: payload.state.powerups ?? {}, warnings: payload.state.warnings ?? {},
    effects: payload.state.effects ?? {} };
  const patch: MatchStatePatch = {};
  for (const key of collectionKeys) {
    const before = key === "blocks" ? previous.map.blocks : previous[key] ?? {};
    const changes = collectionPatch(before, next[key]);
    if (changes) patch[key] = changes;
  }
  const transitions = copyTransitions(payload.transitions);
  if (!sameData(previous.transitions, transitions)) patch.transitions = transitions;
  if (payload.state.outcome && !sameData(previous.outcome, payload.state.outcome)) patch.outcome = payload.state.outcome;
  return patch;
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
      if (payload.state.effects) draft.effects = { ...payload.state.effects };
      draft.transitions = [];
      draft.outcome = copyOutcome(payload.state.outcome);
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
      if (payload.state.effects) draft.effects = { ...payload.state.effects };
      draft.transitions = copyTransitions(payload.transitions);
      if (payload.state.outcome) {
        draft.outcome = copyOutcome(payload.state.outcome);
      }
    }),

    patchMatch: action(isPatchMatchPayload, (draft, { seq, tick, matchTimeMs, patch }) => {
      draft.seq = seq;
      draft.tick = tick;
      draft.matchTimeMs = matchTimeMs;
      for (const key of collectionKeys) {
        const change = patch[key];
        if (!change) continue;
        // Each collection remains strongly typed at the state boundary. The
        // generic field patch has already passed serializable-data validation.
        if (key === "blocks") {
          const reordered = applyCollection(draft.map.blocks, change);
          if (reordered) draft.map.blocks = reordered;
        } else {
          const target = draft[key] ?? {};
          const reordered = applyCollection(target as Record<string, object>, change);
          if (reordered || !draft[key]) Object.assign(draft, { [key]: reordered ?? target });
        }
      }
      if (patch.transitions) draft.transitions = copyTransitions(patch.transitions);
      if (patch.outcome) draft.outcome = copyOutcome(patch.outcome);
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
      if (payload.state.effects) draft.effects = { ...payload.state.effects };
      draft.transitions = copyTransitions(payload.transitions);
      draft.outcome = copyOutcome(payload.state.outcome);
    }),
  }),
);

export type AuthoritativeMatchSchema = typeof authoritativeMatchSchema;

export interface AuthoritativeMatchActions {
  startMatch: (payload: StartMatchActionPayload) => void;
  updateMatch: (payload: UpdateMatchActionPayload) => void;
  patchMatch: (payload: PatchMatchActionPayload) => void;
  endMatch: (payload: EndMatchActionPayload) => void;
}
