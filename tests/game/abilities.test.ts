import assert from "node:assert/strict";
import test from "node:test";
import {
  BOMB_FUSE_MS, createMatch, getMatchSnapshot, stepMatch,
  type InputResult, type MatchInput, type MatchState,
} from "../../src/game/match.js";
import { ABILITIES, ABILITY_OPENING_DELAY_MS, ABILITY_TUNING, abilityForCharacter } from "../../src/shared/abilities.js";
import { CHARACTER_IDS } from "../../src/shared/constants.js";
import type { GameMode } from "../../src/shared/game-mode.js";

const STEP = 1000 / 60;

/** An empty arena: only the fixed walls, no crates unless a test adds them. */
function arena(characters: string[], gameMode: GameMode = "bad_blood"): MatchState {
  return createMatch({
    matchId: "m1", gameMode, blockDensity: 0, seeds: { map: 7, drops: 7 },
    roster: characters.map((characterId, index) => ({ id: `p${index}`, nickname: `Player ${index}`, characterId })),
  });
}

class Game {
  results: InputResult[] = [];
  constructor(public state: MatchState) {}
  step(inputs: MatchInput[] = []) {
    const result = stepMatch(this.state, { tick: this.state.tick + 1, inputs });
    this.state = result.state;
    this.results.push(...result.inputResults);
    return result;
  }
  run(ms: number) {
    const until = this.state.matchTimeMs + ms;
    while (this.state.matchTimeMs < until - 0.01 && !this.state.outcome) this.step();
  }
  press(playerId: string) {
    const before = this.results.length;
    this.step([{ kind: "ability", playerId, requestId: `req_${before + 1}` }]);
    return this.results.slice(before).find(result => result.kind === "ability")!;
  }
  bomb(playerId: string) { this.step([{ kind: "bomb", playerId, requestId: `req_${this.results.length + 1}` }]); }
  player(id: string) { return this.state.players[id]!; }
  place(id: string, column: number, row: number) { Object.assign(this.player(id), { x: column + 0.5, y: row + 0.5 }); }
  crate(column: number, row: number, kind?: "speed" | "poison" | "flame_range" | "bomb_capacity") {
    const id = `block-${column}-${row}`;
    this.state.blocks[id] = { id, x: column, y: row };
    if (kind) this.state.hiddenDrops[id] = { kind };
    return id;
  }
}

/** Everyone is past the opening delay and no rain is due. */
function ready(characters: string[]): Game {
  const game = new Game(arena(characters));
  game.run(ABILITY_OPENING_DELAY_MS);
  return game;
}
const code = (result: InputResult) => result.status === "rejected" ? result.code : result.status;

test("every character has exactly one ability with its own numbers", () => {
  const ids = CHARACTER_IDS.map(id => abilityForCharacter(id).id);
  assert.equal(new Set(ids).size, CHARACTER_IDS.length);
  for (const id of CHARACTER_IDS) assert.equal(abilityForCharacter(id).characterId, id);
  for (const ability of Object.values(ABILITIES)) {
    assert.ok(ability.cooldownMs >= 9_000, `${ability.name} may not be spammed`);
    assert.ok(ability.durationMs < ability.cooldownMs, `${ability.name} may not be permanent`);
  }
});

test("Classic has no ability state, no effects on the wire, and refuses the key", () => {
  const game = new Game(arena(["walter_white", "tuco"], "classic"));
  game.run(5_000);
  assert.equal(code(game.press("p0")), "ABILITIES_DISABLED");
  assert.equal(game.player("p0").ability, undefined);
  assert.equal(Object.keys(game.state.bombs).length, 0);
  const snapshot = getMatchSnapshot(game.state) as Record<string, unknown>;
  assert.equal("effects" in snapshot, false);
  assert.equal(JSON.stringify(snapshot).includes("ability"), false);
});

test("abilities stay locked for the opening, then a use starts the cooldown and a refusal does not", () => {
  const game = new Game(arena(["jesse_s1", "skyler_white"]));
  assert.equal(code(game.press("p0")), "ABILITY_NOT_READY");
  game.run(ABILITY_OPENING_DELAY_MS);
  assert.equal(code(game.press("p0")), "accepted");
  assert.equal(code(game.press("p0")), "ABILITY_NOT_READY");
  game.run(ABILITIES.full_send.cooldownMs - 100);
  assert.equal(code(game.press("p0")), "ABILITY_NOT_READY");
  game.run(200);
  assert.equal(code(game.press("p0")), "accepted");
  // Skyler stands too far away, so nothing is spent.
  const before = game.player("p1").ability!.readyAtMs;
  assert.equal(code(game.press("p1")), "ABILITY_NO_TARGET");
  assert.equal(game.player("p1").ability!.readyAtMs, before);
});

test("an eliminated player cannot use an ability", () => {
  const game = ready(["jesse_s1", "tuco", "mike"]);
  Object.assign(game.player("p0"), { lives: 0, eliminated: true });
  assert.equal(code(game.press("p0")), "PLAYER_NOT_ACTIVE");
});

test("Remote Reaction plants one bomb that the second press sets off", () => {
  const game = ready(["walter_white", "tuco"]);
  assert.equal(code(game.press("p0")), "accepted");
  const [bomb] = Object.values(game.state.bombs);
  assert.equal(bomb!.variant, "remote");
  assert.equal(game.player("p0").placedBombs, 1);
  assert.equal(code(game.press("p0")), "ABILITY_NOT_READY", "a double tap does not detonate it");
  game.run(ABILITY_TUNING.remoteArmMs + STEP);
  assert.equal(code(game.press("p0")), "accepted");
  game.step();
  assert.equal(Object.keys(game.state.bombs).length, 0);
  assert.ok(Object.keys(game.state.flames).length > 0);
  assert.equal(game.player("p0").placedBombs, 0);
});

test("a forgotten remote bomb goes off by itself", () => {
  const game = ready(["walter_white", "tuco"]);
  game.press("p0");
  game.run(ABILITY_TUNING.remoteFuseMs - 200);
  assert.equal(Object.keys(game.state.bombs).length, 1);
  game.run(300);
  assert.equal(Object.keys(game.state.bombs).length, 0);
});

test("Full Send raises speed only while it lasts", () => {
  const game = ready(["jesse_s1", "tuco"]);
  const normal = game.player("p0").speedTilesPerSecond;
  game.press("p0");
  assert.ok(Math.abs(game.player("p0").speedTilesPerSecond / normal - ABILITY_TUNING.hasteFactor) < 0.01);
  game.run(ABILITIES.full_send.durationMs + 2 * STEP);
  assert.equal(game.player("p0").speedTilesPerSecond, normal);
});

test("Quiet Cleanup removes one nearby bomb and gives its owner the slot back", () => {
  const game = ready(["mike", "tuco"]);
  game.place("p1", 3, 1);
  game.bomb("p1");
  assert.equal(game.player("p1").placedBombs, 1);
  assert.equal(code(game.press("p0")), "accepted");
  assert.equal(Object.keys(game.state.bombs).length, 0);
  assert.equal(game.player("p1").placedBombs, 0);
  game.run(BOMB_FUSE_MS + 200);
  assert.equal(game.player("p1").lives, 3, "the removed bomb never explodes");
});

test("Search Warrant opens the nearest useful crate and marks the others", () => {
  const game = ready(["hank", "tuco"]);
  game.crate(3, 1, "poison");
  const useful = game.crate(1, 3, "speed");
  game.crate(4, 1, "flame_range");
  assert.equal(code(game.press("p0")), "accepted");
  assert.equal(game.state.blocks[useful], undefined);
  assert.deepEqual(Object.values(game.state.pickups).map(pickup => pickup.kind), ["speed"]);
  const marks = Object.values(game.state.effects).filter(effect => effect.kind === "evidence");
  assert.deepEqual(marks.map(mark => mark.pickup).sort(), ["flame_range", "poison"]);
});

test("Search Warrant crosses off empty crates briefly instead of ending in silence", () => {
  const game = ready(["hank", "tuco"]);
  const empty = game.crate(3, 1);
  assert.equal(code(game.press("p0")), "accepted");
  assert.ok(game.state.blocks[empty]);
  const marks = () => Object.values(game.state.effects).filter(effect => effect.kind === "evidence");
  assert.deepEqual(marks().map(mark => mark.pickup), [undefined]);
  game.run(2_100);
  assert.equal(marks().length, 0);
});

test("House Special leaves a harmless fake that only its owner is told about", () => {
  const game = ready(["gus_fring", "tuco"]);
  const result = game.press("p0");
  assert.ok(result.kind === "ability" && result.status === "accepted" && result.data.fakeBombId);
  assert.equal(game.player("p0").placedBombs, 0);
  const wire = JSON.stringify(getMatchSnapshot(game.state));
  assert.doesNotMatch(wire, /decoy|fake|hiddenDrop/i, "nothing on the wire gives the fake away");
  assert.equal(Object.values(game.state.effects).length, 0, "using it shows no ring either");
  game.run(BOMB_FUSE_MS + 100);
  assert.equal(Object.keys(game.state.bombs).length, 0);
  assert.equal(Object.keys(game.state.flames).length, 0);
  assert.equal(game.player("p0").lives, 3);
  assert.ok(Object.values(game.state.effects).some(effect => effect.kind === "smoke"));
});

test("Fine Print delivers the most needed upgrade, three times at most", () => {
  const game = ready(["saul_goodman", "tuco"]);
  for (let use = 0; use < 3; use++) {
    assert.equal(code(game.press("p0")), "accepted");
    assert.equal(Object.keys(game.state.pickups).length, 0, "it is not there yet");
    game.run(ABILITY_TUNING.deliveryDelayMs + 2 * STEP);
    const [pickup] = Object.values(game.state.pickups);
    assert.equal(pickup!.kind, "speed", "speed starts at nothing, so it is needed most");
    game.state.pickups = {};
    game.player("p0").ability!.readyAtMs = 0;
  }
  assert.equal(code(game.press("p0")), "ABILITY_USED_UP");
});

test("Blowout strengthens the next bomb only, and burns through one crate", () => {
  const game = ready(["tuco", "mike"]);
  game.crate(3, 1); game.crate(4, 1); game.crate(5, 1);
  game.press("p0");
  game.bomb("p0");
  const [bomb] = Object.values(game.state.bombs);
  assert.equal(bomb!.variant, "blowout");
  assert.equal(bomb!.range, game.player("p0").flameRange + ABILITY_TUNING.blowoutRangeBonus);
  assert.ok(game.player("p0").ability!.surgeUntilMs <= game.state.matchTimeMs, "one bomb uses it up");
  game.player("p0").flameRange = 5;
  Object.values(game.state.bombs)[0]!.range = 7;
  game.run(BOMB_FUSE_MS + 50);
  assert.deepEqual(Object.values(game.state.blocks).map(block => block.x), [5]);
});

test("Frozen Assets slows one player in reach, who is then immune for a while", () => {
  const game = ready(["skyler_white", "mike", "tuco"]);
  game.place("p1", 3, 1);
  const normal = game.player("p1").speedTilesPerSecond;
  assert.equal(code(game.press("p0")), "accepted");
  assert.ok(Math.abs(game.player("p1").speedTilesPerSecond / normal - ABILITY_TUNING.slowFactor) < 0.01);
  assert.equal(game.player("p2").speedTilesPerSecond, normal);
  game.run(ABILITIES.frozen_assets.durationMs + 2 * STEP);
  assert.equal(game.player("p1").speedTilesPerSecond, normal);
  game.player("p0").ability!.readyAtMs = 0;
  assert.equal(code(game.press("p0")), "ABILITY_NO_TARGET");
});

test("the same inputs give the same Bad Blood match", () => {
  const play = () => {
    const game = new Game(createMatch({ matchId: "m1", gameMode: "bad_blood", seeds: { map: 3, drops: 5 },
      roster: CHARACTER_IDS.slice(0, 4).map((characterId, index) => ({ id: `p${index}`, nickname: `P${index}`, characterId })) }));
    for (let i = 0; i < 1_500; i++) game.step(i % 50 === 0
      ? [{ kind: "ability", playerId: `p${(i / 50) % 4}`, requestId: `req_${i + 1}` }] : []);
    return game.state;
  };
  assert.deepEqual(play(), play());
});
