import type { AuthorityCodec } from "../../src/shared/protocol/authority.js";
import { isMilliseconds, isPlayerId } from "../../src/shared/protocol/common.js";
import { readGamePlayers, type GamePlayerState, type GameMapData } from "../../src/shared/protocol/game.js";

// Scripted transport data ONLY. This is not a game engine, a playable wall
// layout, a winner algorithm, or an approved production entity schema.
export type FixtureState = {
  map: GameMapData;
  players: Record<string, GamePlayerState & { lives: number; eliminated: boolean; bombCapacity: number; flameRange: number; speed: number }>;
  bombs: { id: string; ownerPlayerId: string; x: number; y: number; detonateAtMs: number }[];
  flames: { id: string; x: number; y: number; endsAtMs: number }[];
  blocks: { x: number; y: number }[];
  pickups: { id: string; kind: "bomb_capacity" | "speed" | "flame_range"; x: number; y: number }[];
};
export type FixtureTransition = { kind: "bomb:placed" | "bomb:exploded" | "block:destroyed" | "life:changed" | "pickup:spawned" | "pickup:collected"; id: string; atMatchTimeMs: number };
const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const cell = (v: unknown) => object(v) && isMilliseconds(v.x) && isMilliseconds(v.y);
export const fixtureCodec: AuthorityCodec<FixtureState, FixtureTransition> = {
  readState(value) {
    if (!object(value) || !object(value.map) || !object(value.players) || !readGamePlayers(value.players) ||
      !Number.isSafeInteger(value.map.columns) || !Number.isSafeInteger(value.map.rows) ||
      !Array.isArray(value.map.walls) || !value.map.walls.every(row => typeof row === "string") ||
      !Array.isArray(value.bombs) || !value.bombs.every(b => cell(b) && object(b) && typeof b.id === "string" && isPlayerId(b.ownerPlayerId) && isMilliseconds(b.detonateAtMs)) ||
      !Array.isArray(value.flames) || !value.flames.every(f => cell(f) && object(f) && typeof f.id === "string" && isMilliseconds(f.endsAtMs)) ||
      !Array.isArray(value.blocks) || !value.blocks.every(cell) ||
      !Array.isArray(value.pickups) || !value.pickups.every(p => cell(p) && object(p) && typeof p.id === "string" && ["bomb_capacity", "speed", "flame_range"].includes(p.kind as string))) return undefined;
    for (const [id, p] of Object.entries(value.players)) {
      if (!isPlayerId(id) || !cell(p) || !object(p) || typeof p.nickname !== "string" ||
        !Number.isSafeInteger(p.lives) || (p.lives as number) < 0 || (p.lives as number) > 3 || typeof p.eliminated !== "boolean" ||
        !Number.isSafeInteger(p.bombCapacity) || !Number.isSafeInteger(p.flameRange) || !isMilliseconds(p.speed)) return undefined;
    }
    // This test codec validates its deliberately closed fixture shape. The actual
    // rule-owner codec must normalize/copy supported production entity fields.
    return structuredClone(value) as unknown as FixtureState;
  },
  readTransitions(value) {
    if (!Array.isArray(value) || !value.every(v => object(v) && typeof v.id === "string" && isMilliseconds(v.atMatchTimeMs) &&
      ["bomb:placed", "bomb:exploded", "block:destroyed", "life:changed", "pickup:spawned", "pickup:collected"].includes(v.kind as string))) return undefined;
    return structuredClone(value) as FixtureTransition[];
  },
  playerIds: state => Object.keys(state.players),
  initial: state => ({ map: state.map, configuration: { matchLimitMs: 300_000 } }),
};
export function authorityState(players: readonly { id: string; nickname: string }[]): FixtureState {
  return {
    map: { settingId: "super_meth_lab", layoutId: "fixture_only_open", columns: 13, rows: 11, blocks: [{ x: 5, y: 5 }],
      starts: Object.fromEntries(players.map((p, index) => [p.id, { x: 1 + index, y: 1 }])),
      walls: Array.from({ length: 11 }, (_, y) => y === 0 || y === 10 ? "#############" : "#...........#") },
    players: Object.fromEntries(players.map((p, index) => [p.id, { nickname: p.nickname, x: 1.5 + index, y: 1.5,
      facing: "down", speedTilesPerSecond: 3, movement: { direction: "none", settledInputSeq: 0, acceptedInputSeq: 0, appliedAtMatchTimeMs: 0, expiresAtServerTimeMs: 500 },
      lives: 3, eliminated: false, bombCapacity: 1, flameRange: 1, speed: 3 }])),
    bombs: [], flames: [], blocks: [{ x: 5, y: 5 }], pickups: [],
  };
}
