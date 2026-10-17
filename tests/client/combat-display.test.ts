import assert from "node:assert/strict";
import test from "node:test";
import { createApp } from "Rel3c";
import { applyCombatSample, combatSample } from "../../src/client/arena/combat-fixture.js";
import { createFixture, DEFAULT_FIXTURE_UPGRADES, type FixturePlayer } from "../../src/client/arena/fixture.js";
import { ARENA, FRAMES, cellCenter, compareDepth, entityFrame, framePosition, project } from "../../src/client/arena/geometry.js";
import { fixtureSchema, initialFixtureState } from "../../src/client/arena/state.js";

const makeApp = () => createApp({ initialState: initialFixtureState(), schema: fixtureSchema });
const player = (app: ReturnType<typeof makeApp>, id: string) => {
  const value = app.state.scene.entities.find(entity => entity.id === id);
  assert.ok(value?.kind === "player");
  return value;
};

test("explicit combat steps replace entities and display supplied life/status without changing identity or input", () => {
  const app = makeApp();
  try {
    app.actions.nextCombatSample();
    assert.equal(app.state.combat.stage, 0);
    app.actions.toggleCombatSamples();
    const baseline = app.state;
    app.actions.nextCombatSample();
    const bombs = app.state.scene.entities.filter(entity => entity.kind === "bomb");
    assert.deepEqual(bombs.map(({ x, y }) => [x, y]), [[2.5, 1.5], [7.5, 4.5]]);
    const placed = app.state.scene;
    app.actions.observeMock({ destination: "A", kind: "bomb" });
    assert.equal(app.state.scene, placed, "mock Space never places or detonates a bomb");
    app.actions.nextCombatSample();
    const hit = app.state;
    assert.equal(hit.scene.entities.filter(entity => entity.kind === "flame").length, 9);
    assert.equal(hit.scene.entities.filter(entity => entity.kind === "bomb").length, 0);
    assert.ok(!hit.scene.entities.some(entity => entity.id === "block-7-3"));
    assert.ok(hit.scene.entities.some(entity => entity.id === "sample-flame-7-3"));
    const walter = player(app, "example-walter");
    assert.equal(walter.lives, 2); assert.equal(walter.protected, true); assert.equal(walter.eliminated, false);
    assert.equal(walter.x, 1.5); assert.equal(walter.y, 1.5);
    app.actions.nextCombatSample();
    const pickups = app.state.scene.entities.filter(entity => entity.kind === "pickup");
    assert.deepEqual(pickups.map(entity => entity.pickup).sort(), ["bomb_capacity", "flame_range", "speed"]);
    assert.equal(app.state.scene.entities.filter(entity => entity.kind === "flame").length, 0);
    assert.equal(player(app, "example-walter").protected, false);
    app.actions.nextCombatSample();
    const jesse = player(app, "example-jesse");
    assert.equal(jesse.lives, 0); assert.equal(jesse.eliminated, true);
    const beforeJesse = baseline.scene.entities.find(entity => entity.id === "example-jesse");
    assert.ok(beforeJesse?.kind === "player"); assert.equal(jesse.name, beforeJesse.name);
    assert.equal(app.state.scene.entities.filter(entity => ["bomb", "flame", "pickup"].includes(entity.kind)).length, 0);
    for (let n = 0; n < 20; n++) app.actions.nextCombatSample();
    assert.equal(app.state.combat.stage, 4);
    assert.equal(app.state.scene.cells, baseline.scene.cells);
    assert.equal(baseline.scene.entities.find(entity => entity.id === "example-walter")?.kind, "player");
    assert.equal(hit.scene.entities.filter(entity => entity.kind === "flame").length, 9, "old state remains unchanged");
    assert.equal(app.state.input.bombCount, 1);
  } finally { app.dispose(); }
});

test("reset restores the supplied base block/lives and keeps cell/input state across every stage", () => {
  const app = makeApp();
  try {
    app.actions.toggleCombatSamples();
    const base = app.state.scene;
    for (const target of [1, 2, 3, 4]) {
      for (let n = 0; n < target; n++) app.actions.nextCombatSample();
      const input = app.state.input;
      app.actions.resetCombatSamples();
      assert.deepEqual(app.state.scene, base);
      assert.equal(app.state.scene.cells, base.cells);
      assert.equal(app.state.input, input);
      assert.equal(app.state.combat.stage, 0);
    }
  } finally { app.dispose(); }
});

test("supplied samples own caller data and replace expired entities instead of retaining history", () => {
  const base = createFixture("four").entities;
  const walter = base.find((entity): entity is FixturePlayer => entity.kind === "player" && entity.id === "example-walter")!;
  walter.nameOffset = { x: 4, y: 5 };
  const sample = combatSample(2, "four", false);
  const originalBase = structuredClone(base), originalSample = structuredClone(sample);
  const result = applyCombatSample(base, sample);
  assert.deepEqual(base, originalBase); assert.deepEqual(sample, originalSample);
  walter.nameOffset.x = 999; sample.entities[0]!.x = 999; sample.players[0]!.lives = 0;
  const outputWalter = result.find(entity => entity.id === walter.id);
  assert.ok(outputWalter?.kind === "player"); assert.equal(outputWalter.nameOffset?.x, 4); assert.equal(outputWalter.lives, 2);
  assert.ok(result.every(entity => entity.x !== 999));
  const replacement = applyCombatSample(result, combatSample(3, "four", false));
  assert.equal(replacement.filter(entity => entity.kind === "flame" || entity.kind === "bomb").length, 0);
  assert.equal(replacement.filter(entity => entity.kind === "pickup").length, 3);
  assert.equal(new Set(replacement.map(entity => entity.id)).size, replacement.length);
  // Display flags are independently supplied, not inferred from lives/damage.
  const flags = combatSample(0, "two", false); flags.players[0] = { id: walter.id, lives: 0, protected: true, eliminated: false };
  const supplied = applyCombatSample(base, flags).find(entity => entity.id === walter.id);
  assert.ok(supplied?.kind === "player"); assert.equal(supplied.lives, 0); assert.equal(supplied.protected, true); assert.equal(supplied.eliminated, false);
});

test("new frames align once to actual cell centers and use deterministic equal-depth layers", () => {
  assert.deepEqual(FRAMES.bomb, { width: 48, height: 48, anchorX: 24, anchorY: 40 });
  assert.deepEqual(FRAMES.flame, { width: 64, height: 32, anchorX: 32, anchorY: 16 });
  assert.deepEqual(FRAMES.pickup, { width: 32, height: 40, anchorX: 16, anchorY: 32 });
  for (const mode of ["two", "four"] as const) for (const crowded of [false, true]) for (const stage of [0, 1, 2, 3, 4] as const) {
    for (const entity of combatSample(stage, mode, crowded).entities) {
      const key = entityFrame(entity.kind), frame = FRAMES[key];
      const center = cellCenter(Math.floor(entity.x), Math.floor(entity.y)); assert.deepEqual(center, { x: entity.x, y: entity.y });
      const origin = framePosition(entity, key), ground = project(center);
      assert.equal(origin.x + frame.anchorX, ARENA.originX + ground.x);
      assert.equal(origin.y + frame.anchorY, ARENA.originY + ground.y);
      assert.ok(origin.x >= 32 && origin.y >= 32 && origin.x + frame.width <= ARENA.width - 32 && origin.y + frame.height <= ARENA.height - 32);
    }
  }
  const values = ["player", "bomb", "flame", "wall", "pickup"].map(kind => ({ kind, id: kind, x: 2.5, y: 2.5 }));
  assert.deepEqual(values.sort(compareDepth).map(entity => entity.kind), ["flame", "bomb", "pickup", "wall", "player"]);
});

test("two/four and corner/crowd changes reapply the current stage; hiding restores ordinary samples", () => {
  const app = makeApp();
  try {
    const original = app.state.scene;
    app.actions.toggleCombatSamples();
    app.actions.nextCombatSample(); app.actions.nextCombatSample();
    app.actions.togglePlayers(); app.actions.toggleSample();
    assert.equal(app.state.combat.stage, 2); assert.equal(app.state.fixtureMode, "four");
    assert.ok(app.state.scene.entities.some(entity => entity.id === "sample-flame-5-5"));
    assert.ok(!app.state.scene.entities.some(entity => entity.id === "sample-flame-2-1"));
    assert.equal(app.state.scene.entities.filter(entity => entity.kind === "player").length, 4);
    assert.equal(player(app, "example-walter").protected, true);
    app.actions.toggleCombatSamples();
    assert.equal(app.state.combat.enabled, false); assert.equal(app.state.combat.stage, 0);
    assert.ok(app.state.scene.entities.some(entity => entity.id === "block-7-3"));
    assert.equal(player(app, "example-jesse").lives, 2, "ordinary crowd life example preserved");
    assert.equal(player(app, "example-walter").protected, undefined);
    app.actions.togglePlayers();
    assert.deepEqual([...app.state.scene.entities].sort(compareDepth), [...original.entities].sort(compareDepth));
  } finally { app.dispose(); }
});

test("combat stages, modes and resets preserve every Walter preview and its independent frame state", () => {
  for (const version of ["v1", "v2", "v3", "v4"] as const) for (const pose of ["idle", "walk"] as const) {
    const app = createApp({ initialState: initialFixtureState({ version, pose, facing: "right" }), schema: fixtureSchema });
    try {
      app.actions.artFrame(1);
      const art = app.state.artReview;
      const input = app.state.input;
      app.actions.toggleCombatSamples();
      app.actions.togglePlayers(); app.actions.toggleSample();
      for (let stage = 0; stage < 5; stage++) {
        assert.equal(app.state.artReview, art);
        assert.equal(app.state.input, input);
        app.actions.nextCombatSample();
      }
      app.actions.resetCombatSamples(); app.actions.toggleCombatSamples();
      assert.equal(app.state.artReview, art);
      assert.equal(app.state.artReview?.frame, pose === "walk" ? 1 : 0);
      assert.equal(app.state.input, input);
      assert.equal(app.state.scene.entities.filter(entity => entity.kind === "player").length, 4);
    } finally { app.dispose(); }
  }
});

test("approved bomb-capacity, flame-range, and speed upgrades accumulate without mutual exclusion", () => {
  const app = makeApp();
  try {
    app.actions.toggleCombatSamples();
    const walter = () => player(app, "example-walter");
    const jesse = () => player(app, "example-jesse");

    // Stage 0: baseline upgrades (1 bomb capacity, 0 placed, range 1, speed 0 / +0%)
    assert.deepEqual(walter().upgrades, DEFAULT_FIXTURE_UPGRADES);
    assert.deepEqual(jesse().upgrades, DEFAULT_FIXTURE_UPGRADES);

    // Stage 1: Placed bombs (Walter and Jesse placed 1 bomb each -> placed: 1, capacity: 1)
    app.actions.nextCombatSample();
    assert.equal(walter().upgrades?.placedBombs, 1);
    assert.equal(walter().upgrades?.bombCapacity, 1);
    assert.equal(jesse().upgrades?.placedBombs, 1);
    assert.equal(jesse().upgrades?.bombCapacity, 1);

    // Stage 2: Hazards / detonation (placed bombs cleared -> 0 placed, Walter hit + protected)
    app.actions.nextCombatSample();
    assert.equal(walter().upgrades?.placedBombs, 0);
    assert.equal(walter().lives, 2);
    assert.equal(walter().protected, true);

    // Stage 3: Pickups appear on arena
    app.actions.nextCombatSample();
    assert.equal(walter().protected, false);

    // Stage 4: Eliminated example (Jesse 0 lives / eliminated; Walter accumulated all 3 upgrade types)
    app.actions.nextCombatSample();
    assert.equal(jesse().lives, 0);
    assert.equal(jesse().eliminated, true);
    // All three upgrades accumulate on Walter: capacity 2 (+1), range 2 (+1), speed level 1 (+15%)
    assert.equal(walter().upgrades?.bombCapacity, 2);
    assert.equal(walter().upgrades?.placedBombs, 0);
    assert.equal(walter().upgrades?.flameRange, 2);
    assert.equal(walter().upgrades?.speedLevel, 1);

    // Reset restores baseline upgrades
    app.actions.resetCombatSamples();
    assert.deepEqual(walter().upgrades, DEFAULT_FIXTURE_UPGRADES);
    assert.deepEqual(jesse().upgrades, DEFAULT_FIXTURE_UPGRADES);
  } finally { app.dispose(); }
});
