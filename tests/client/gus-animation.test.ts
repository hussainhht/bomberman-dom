import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { createApp } from "Rel3c";
import { gusIdleFrame } from "../../src/client/arena/player-animation.js";
import { getPlayerSpritePosition } from "../../src/client/arena/geometry.js";
import { fixtureSchema, initialFixtureState } from "../../src/client/arena/state.js";
import { AuthoritativeMatchConsumer, type GameStartPayload } from "../../src/client/arena/match-consumer.js";
import { createMatchStateFromStart } from "../../src/client/replay/match-schema.js";
import { matchStateToEntities } from "../../src/client/replay/view.js";

test("Gus promotion preserves the selected parade idle/walk bytes and their distinct frame contracts", () => {
  const base = new URL("../../public/assets/players/gus/", import.meta.url);
  const metadata = JSON.parse(readFileSync(new URL("sprite.json", base), "utf8"));
  assert.equal(metadata.sourcePixelRatio, 4);
  assert.deepEqual(metadata.sheets.idle.frameDurationsMs, [1200, 1000, 1200, 1000]);
  assert.equal(metadata.sheets.idle.columns, 4);
  assert.equal(metadata.sheets.walk.columns, 6);
  assert.equal(metadata.sheets.walk.frameDurationMs, 120);
  for (const [file, source] of [["idle.png", "gus-parade-idle-v2"], ["walk.png", "gus-topdown-walk-v3"]] as const) {
    assert.deepEqual(readFileSync(new URL(file, base)), readFileSync(new URL(`../../public/assets/review/${source}/${file}`, import.meta.url)));
  }
});

test("Gus parade idle wraps at 4400 ms and fidgets retain separate sheet bounds", () => {
  assert.equal(gusIdleFrame(1199), 0);
  assert.equal(gusIdleFrame(1200), 1);
  assert.equal(gusIdleFrame(2200), 2);
  assert.equal(gusIdleFrame(3400), 3);
  assert.equal(gusIdleFrame(4399), 3);
  assert.equal(gusIdleFrame(4400), 0);
  assert.equal(getPlayerSpritePosition({ appearance: "gus", facing: "left", frame: 3 }), "-144px -192px");
  assert.equal(getPlayerSpritePosition({ appearance: "gus", facing: "left", idleAnimation: "tie", frame: 7 }), "-336px -192px");
  assert.equal(getPlayerSpritePosition({ appearance: "gus", facing: "left", moving: true, frame: 7 }), "0px -192px");
  assert.equal(getPlayerSpritePosition({ appearance: "gus", eliminated: true, frame: 7 }), "0px -128px");
});

test("fixture Gus display input accepts base pose three and leaves Walter/coordinates unchanged", () => {
  const initial = initialFixtureState();
  initial.scene.entities.push({ id: "gus", kind: "player", name: "Gus", character: "Gus Fring", appearance: "gus", lives: 3,
    x: 1.5, y: 1.5, upgrades: { bombCapacity: 1, placedBombs: 0, flameRange: 1, speedLevel: 0 } });
  const app = createApp({ initialState: initial, schema: fixtureSchema });
  try {
    const before = app.state.scene.entities.find(e => e.id === "gus");
    const others = app.state.scene.entities.filter(e => e.id !== "gus");
    app.actions.gusIdleFrame(3);
    assert.deepEqual(app.state.scene.entities.find(e => e.id === "gus"), { ...before, frame: 3, idleAnimation: "base" });
    assert.deepEqual(app.state.scene.entities.filter(e => e.id !== "gus"), others);
    const saved = app.state;
    assert.throws(() => app.receiveInput({ version: 1, kind: "action", name: "gusIdleFrame", args: [8] }));
    assert.equal(app.state, saved);
  } finally { app.dispose(); }
});

test("live and replay Gus idle use supplied match time and freeze on pause", () => {
  const payload: GameStartPayload = { map: { settingId: "super_meth_lab", columns: 13, rows: 11, walls: [] },
    state: { players: { p: { id: "p", nickname: "Gus", characterId: "gus_fring", appearance: "gus", x: 1.5, y: 1.5,
      facing: "right", lives: 3, eliminated: false, protectedUntilMs: 0, bombCapacity: 1, placedBombs: 0,
      flameRange: 1, speedTilesPerSecond: 3, speedLevel: 0 } } } };
  const state = createMatchStateFromStart("m", 0, 0, 4450, payload);
  const saved = JSON.stringify(state);
  const consumer = new AuthoritativeMatchConsumer({ localPlayerId: "p" });
  consumer.applyGameStart("m", 0, 0, 4450, payload);
  for (const entities of [consumer.getSceneEntities(10000), consumer.getSceneEntities(50000), matchStateToEntities(state)]) {
    const gus = entities.find(e => e.id === "p");
    assert.ok(gus?.kind === "player");
    assert.equal(gus.frame, 0);
    assert.equal(getPlayerSpritePosition(gus), "0px -64px");
  }
  assert.equal(JSON.stringify(state), saved);
});
