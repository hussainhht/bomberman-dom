import { test } from "node:test";
import assert from "node:assert/strict";
import {
  chooseDropKind, createMatch, dropChanceForPlayerCount, getMatchSnapshot,
  poisonedSpeed, speedFromLevel, stepMatch,
} from "../../src/game/match.js";

const roster = [
  { id: "p1", nickname: "Walter" },
  { id: "p2", nickname: "Jesse" },
  { id: "p3", nickname: "Hank" },
  { id: "p4", nickname: "Gus" },
];

test("match-start count fixes drop chance; weighted pool excludes only fully capped upgrades", () => {
  assert.deepEqual([2, 3, 4].map(dropChanceForPlayerCount), [0.2, 0.25, 0.3]);
  const state = createMatch({ matchId: "weights", roster, blockDensity: 0 });
  assert.equal(state.matchStartPlayerCount, 4);
  assert.deepEqual([0, 0.299, 0.3, 0.599, 0.6, 0.799, 0.8, 0.999].map((r) => chooseDropKind(state.players, r)),
    ["bomb_capacity", "bomb_capacity", "flame_range", "flame_range", "speed", "speed", "poison", "poison"]);
  for (const player of Object.values(state.players)) player.bombCapacity = 4;
  assert.deepEqual([0, 0.5, 0.75].map((r) => chooseDropKind(state.players, r)),
    ["flame_range", "speed", "poison"]);
  state.players.p4!.bombCapacity = 3;
  assert.equal(chooseDropKind(state.players, 0), "bomb_capacity");
  state.players.p4!.eliminated = true;
  assert.equal(chooseDropKind(state.players, 0), "flame_range");
  for (const player of Object.values(state.players)) { player.flameRange = 5; player.speedLevel = 2; }
  assert.equal(chooseDropKind(state.players, 0), "poison");
  assert.equal(state.matchStartPlayerCount, 4);
});

test("caps, additive speed, poison refresh, and match reset stay in authoritative snapshots", () => {
  let state = createMatch({ matchId: "effects", roster: roster.slice(0, 2), blockDensity: 0 });
  const player = state.players.p1!;
  player.x = 2.5;
  player.y = 1.5;
  for (const [index, kind] of ["bomb_capacity", "flame_range", "speed", "poison", "poison"] .entries()) {
    state.pickups[`pickup_${index}`] = { id: `pickup_${index}`, x: 2, y: 1, kind: kind as "bomb_capacity" | "flame_range" | "speed" | "poison" };
    state = stepMatch(state, { tick: index + 1, inputs: [] }).state;
  }
  assert.equal(state.players.p1!.poisonUntilMs, state.matchTimeMs + 4000);
  assert.equal(state.players.p1!.speedTilesPerSecond, poisonedSpeed(1));
  assert.equal(poisonedSpeed(2), 3.12);
  assert.equal(speedFromLevel(2), 3.9);
  assert.equal(getMatchSnapshot(state).players.p1!.poisonUntilMs, state.players.p1!.poisonUntilMs);
  state = stepMatch(state, { tick: 246, inputs: [] }).state;
  assert.equal(state.players.p1!.poisonUntilMs, 0);
  assert.equal(state.players.p1!.speedTilesPerSecond, 3.45);
  const fresh = createMatch({ matchId: "next", roster: roster.slice(0, 2), blockDensity: 0 });
  assert.equal(fresh.players.p1!.bombCapacity, 1);
  assert.equal(fresh.players.p1!.flameRange, 1);
  assert.equal(fresh.players.p1!.speedLevel, 0);
  assert.equal(fresh.players.p1!.poisonUntilMs, 0);
  assert.deepEqual(fresh.pickups, {});
});

test("maxed players consume each positive pickup without changing stats", () => {
  let state = createMatch({ matchId: "capped", roster: roster.slice(0, 2), blockDensity: 0 });
  const player = state.players.p1!;
  player.x = 2.5;
  player.y = 1.5;
  player.bombCapacity = 4;
  player.flameRange = 5;
  player.speedLevel = 2;
  player.speedTilesPerSecond = speedFromLevel(2);
  for (const [index, kind] of (["bomb_capacity", "flame_range", "speed"] as const).entries()) {
    state.pickups[`cap_${index}`] = { id: `cap_${index}`, x: 2, y: 1, kind };
    const result = stepMatch(state, { tick: index + 1, inputs: [] });
    assert.equal(result.transitions.filter((transition) => transition.kind === "pickup_collected").length, 1);
    state = result.state;
  }
  assert.deepEqual([state.players.p1!.bombCapacity, state.players.p1!.flameRange,
    state.players.p1!.speedLevel, state.players.p1!.speedTilesPerSecond], [4, 5, 2, 3.9]);
  assert.deepEqual(state.pickups, {});
});
