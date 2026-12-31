import assert from "node:assert/strict";
import test from "node:test";
import { createApp } from "Rel3c";
import { animationFrameAt, idleSpriteTransform, walterIdleFrame, walterIdleOffsetY } from "../../src/client/arena/player-animation.js";
import { fixtureSchema, initialFixtureState } from "../../src/client/arena/state.js";
import { getPlayerSpritePosition } from "../../src/client/arena/geometry.js";
import { createMatchStateFromStart } from "../../src/client/replay/match-schema.js";
import { matchStateToEntities } from "../../src/client/replay/view.js";
import { AuthoritativeMatchConsumer } from "../../src/client/arena/match-consumer.js";
import type { GameStartPayload } from "../../src/shared/protocol/match.js";

test("idle visits breathing/half-blink/closed-blink/exhale boundaries and wraps without drift", () => {
  const boundaries = [[0, 0], [899.9, 0], [900, 1], [1499.9, 1], [1500, 2],
    [2399.9, 2], [2400, 3], [2469.9, 3], [2470, 4], [2569.9, 4],
    [2570, 5], [3169.9, 5], [3170, 0], [3170 * 100 + 2470, 4]] as const;
  for (const [elapsed, frame] of boundaries) assert.equal(walterIdleFrame(elapsed), frame);
  for (const invalid of [NaN, Infinity, -1]) assert.equal(walterIdleFrame(invalid), 0);
  assert.equal(animationFrameAt(240, { columns: 2, frameDurationMs: 120 }), 0);
  assert.equal(animationFrameAt(1000, { columns: 1, frameDurationMs: null }), 0);
  for (const frameDurationsMs of [[100], [100, 0], [100, NaN]]) {
    assert.equal(animationFrameAt(100, { columns: 2, frameDurationMs: null, frameDurationsMs }), 0);
  }
});

test("grounded upper-body breath stays continuous during held sprite frames", () => {
  assert.equal(walterIdleOffsetY(0), 0);
  assert.equal(walterIdleOffsetY(396.25), -1.4);
  assert.equal(walterIdleOffsetY(792.5), -2.8);
  assert.equal(walterIdleOffsetY(1188.75), -1.4);
  assert.equal(walterIdleOffsetY(1585), 0);
  assert.equal(walterIdleFrame(100), walterIdleFrame(500));
  assert.notEqual(walterIdleOffsetY(100), walterIdleOffsetY(500));
  for (let t = 0; t <= 3600; t += 16) {
    assert.ok(walterIdleOffsetY(t) >= -2.8 && walterIdleOffsetY(t) <= 0);
    assert.ok(Math.abs(walterIdleOffsetY(t + 16) - walterIdleOffsetY(t)) < .1);
  }
  for (const invalid of [NaN, Infinity, -1]) assert.equal(walterIdleOffsetY(invalid), 0);
  assert.equal(walterIdleOffsetY(1585 * 1000 + 396.25), -1.4);
  const player = { appearance: "walter", idleOffsetY: -2.8 };
  assert.equal(idleSpriteTransform(player), "rotate(0.35deg) scale(1.025, 1.0757)");
  assert.equal(idleSpriteTransform({ ...player, idleOffsetY: 0 }), "rotate(0deg) scale(1, 1)");
  assert.ok(!idleSpriteTransform(player)?.includes("translate"));
  assert.equal(idleSpriteTransform({ ...player, moving: true }), null);
  assert.equal(idleSpriteTransform({ ...player, eliminated: true }), null);
  assert.equal(idleSpriteTransform({ ...player, appearance: "jesse" }), null);
});

test("fixture idle bob is cosmetic, bounded and leaves ground coordinates/input unchanged", () => {
  const app = createApp({ initialState: initialFixtureState(), schema: fixtureSchema });
  try {
    const before = app.state;
    const walter = before.scene.entities.find(e => e.kind === "player" && e.appearance === "walter");
    app.actions.idleMotion({ frame: 0, offsetY: -.75 });
    assert.deepEqual(app.state.scene.entities.find(e => e.id === walter?.id), { ...walter, frame: 0, idleOffsetY: -.75 });
    assert.equal(app.state.input, before.input);
    assert.equal(app.state.scene.cells, before.scene.cells);
    const saved = app.state;
    for (const args of [{ frame: 6, offsetY: -.75 }, { frame: 0, offsetY: -3 },
      { frame: 0, offsetY: 1 }, { frame: 0, offsetY: NaN }]) {
      assert.throws(() => app.receiveInput({ version: 1, kind: "action", name: "idleMotion", args: [args] }));
      assert.equal(app.state, saved);
    }
  } finally { app.dispose(); }
});

test("fixture idle changes only display frames; delivered walk animates while elimination holds neutral", () => {
  const initial = initialFixtureState({ version: "walter-neckmask-v6", pose: "idle", facing: "down" });
  const app = createApp({ initialState: initial, schema: fixtureSchema });
  try {
    const before = app.state;
    const walterBefore = before.scene.entities.find(p => p.kind === "player" && p.appearance === "walter");
    app.actions.idleFrame(4);
    const walterAfter = app.state.scene.entities.find(p => p.kind === "player" && p.appearance === "walter");
    assert.ok(walterAfter?.kind === "player");
    assert.deepEqual(walterAfter, { ...walterBefore, frame: 4 });
    assert.equal(app.state.input, before.input);
    assert.equal(app.state.scene.cells, before.scene.cells);
    assert.equal(app.state.artReview?.frame, 0);
    assert.equal(getPlayerSpritePosition({ appearance: "walter", facing: "down", frame: 4 }), "-192px -128px");
    assert.equal(getPlayerSpritePosition({ appearance: "walter", facing: "down", frame: 4, moving: true }), "-192px -128px");
    assert.equal(getPlayerSpritePosition({ appearance: "walter", facing: "down", frame: 4, eliminated: true }), "0px -128px");
    const saved = app.state;
    for (const invalid of [-1, 6, 1.5, NaN]) assert.throws(() => app.receiveInput({
      version: 1, kind: "action", name: "idleFrame", args: [invalid],
    }));
    assert.equal(app.state, saved);
  } finally { app.dispose(); }
});

test("live and replay select the same blink from match time and frozen replay input stays frozen", () => {
  const payload: GameStartPayload = {
    map: { settingId: "super_meth_lab", columns: 13, rows: 11, walls: [] },
    state: { players: { p: { id: "p", nickname: "Walter", characterId: "walter_white", appearance: "walter",
      x: 1.5, y: 1.5, facing: "down", lives: 3, eliminated: false, protectedUntilMs: 0,
      bombCapacity: 1, placedBombs: 0, flameRange: 1, speedTilesPerSecond: 3, speedLevel: 0 } } },
  };
  const replay = createMatchStateFromStart("m", 0, 0, 2470, payload);
  const saved = JSON.stringify(replay);
  const live = new AuthoritativeMatchConsumer({ localPlayerId: "p" });
  live.applyGameStart("m", 0, 0, 2470, payload);
  const player = (entities: ReturnType<typeof matchStateToEntities>) => {
    const p = entities.find(e => e.id === "p");
    assert.ok(p?.kind === "player");
    return p;
  };
  assert.equal(player(live.getSceneEntities(10000)).frame, 4);
  assert.equal(player(matchStateToEntities(replay)).frame, 4);
  assert.equal(player(matchStateToEntities(replay)).frame, 4); // paused: same captured time
  assert.equal(player(live.getSceneEntities(10000)).idleOffsetY, walterIdleOffsetY(2470));
  assert.equal(player(matchStateToEntities(replay)).idleOffsetY, walterIdleOffsetY(2470));
  assert.equal(player(live.getSceneEntities(50000)).idleOffsetY, walterIdleOffsetY(2470)); // wall time cannot advance bob
  assert.equal(player(matchStateToEntities({ ...replay, matchTimeMs: 0 })).frame, 0); // restart
  assert.equal(player(matchStateToEntities({ ...replay, matchTimeMs: 0 })).idleOffsetY, 0);
  assert.equal(JSON.stringify(replay), saved);
});
