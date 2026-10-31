import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { createApp } from "Rel3c";
import { GusIdleController, gusIdleAt, gusIdleSheet, type GusIdleVariant } from "../../src/client/arena/gus-parade-idle.js";
import { getPlayerSpritePosition } from "../../src/client/arena/geometry.js";
import { fixtureSchema, initialFixtureState } from "../../src/client/arena/state.js";
import { AuthoritativeMatchConsumer, type GameStartPayload } from "../../src/client/arena/match-consumer.js";
import { createMatchStateFromStart } from "../../src/client/replay/match-schema.js";
import { matchStateToEntities } from "../../src/client/replay/view.js";

test("Gus idle has one-shot fidgets with bounded randomized selection and base recovery", () => {
  const seen = new Set<GusIdleVariant>();
  for (let window = 0; window < 20; window++) {
    const samples = Array.from({ length: 1800 }, (_, i) => gusIdleAt(window * 18000 + i * 10, "match:p"));
    assert.equal(samples[0]!.variant, "base");
    assert.equal(samples.at(-1)!.variant, "base");
    const active = samples.filter(p => p.variant !== "base");
    assert.ok(active.length > 0);
    assert.equal(new Set(active.map(p => p.variant)).size, 1);
    assert.equal(active[0]!.frame, 0);
    const variant = active[0]!.variant;
    seen.add(variant);
    assert.deepEqual(new Set(active.map(p => p.frame)), new Set(Array.from({ length: gusIdleSheet(variant).columns }, (_, i) => i)));
    assert.ok(samples.every(p => p.frame >= 0 && p.frame < gusIdleSheet(p.variant).columns));
  }
  assert.deepEqual(seen, new Set(["tie", "smile", "wipe"]));
  assert.deepEqual(gusIdleAt(Number.NaN, "p"), { variant: "base", frame: 0 });
});

test("walking/turning/elimination/rewind/context reset interrupts a fidget; paused supplied time freezes", () => {
  const controller = new GusIdleController();
  controller.reset("m");
  controller.sample("p", 0);
  const trigger = Array.from({ length: 300 }, (_, i) => 6500 + i * 10)
    .find(ms => gusIdleAt(ms, "m:p").variant !== "base")!;
  const pose = controller.sample("p", trigger + 400);
  assert.notEqual(pose.variant, "base");
  assert.deepEqual(controller.sample("p", trigger + 400), pose);
  assert.deepEqual(controller.sample("p", trigger + 410, true), { variant: "base", frame: 0 });
  assert.deepEqual(controller.sample("p", trigger + 420), { variant: "base", frame: 0 });
  for (const interruption of ["turn", "eliminated", "rewind", "context", "departure"] as const) {
    controller.reset("m"); controller.sample("p", 0); controller.sample("p", trigger + 400);
    if (interruption === "eliminated") controller.sample("p", trigger + 410, false, true);
    if (interruption === "context") controller.reset("next");
    if (interruption === "departure") controller.retain([]);
    assert.deepEqual(controller.sample("p", interruption === "rewind" ? 100 : trigger + 420,
      false, false, interruption === "turn" ? "right" : "down"), { variant: "base", frame: 0 });
  }
});

test("Gus base, tie, wipe and smile keep independent bounds and six-frame walks", () => {
  assert.equal(getPlayerSpritePosition({ appearance: "gus", idleAnimation: "wipe", frame: 11, facing: "up" }), "-528px 0px");
  assert.equal(getPlayerSpritePosition({ appearance: "gus", idleAnimation: "tie", frame: 7, facing: "left" }), "-336px -192px");
  assert.equal(getPlayerSpritePosition({ appearance: "gus", idleAnimation: "smile", frame: 5 }), "-240px -128px");
  for (const extras of [{ idleAnimation: "base" as const }, { idleAnimation: "smile" as const }, { moving: true }, { eliminated: true }]) {
    assert.equal(getPlayerSpritePosition({ appearance: "gus", frame: 11, ...extras }), "0px -128px");
  }
});

test("fixture input changes only Gus presentation and rejects frames outside the selected sheet", () => {
  const initial = initialFixtureState();
  initial.scene.entities.push({ id: "gus", kind: "player", name: "Gus", character: "Gus Fring", appearance: "gus", lives: 3, x: 4.5, y: 5.5 });
  const app = createApp({ initialState: initial, schema: fixtureSchema });
  try {
    const before = app.state.scene.entities.find(e => e.kind === "player" && e.appearance === "gus")!;
    const other = app.state.scene.entities.filter(e => e.id !== before.id);
    app.actions.gusIdlePresentation({ id: before.id, variant: "wipe", frame: 7 });
    assert.deepEqual(app.state.scene.entities.find(e => e.id === before.id), { ...before, frame: 7, idleAnimation: "wipe" });
    assert.deepEqual(app.state.scene.entities.filter(e => e.id !== before.id), other);
    const saved = app.state;
    assert.throws(() => app.receiveInput({ version: 1, kind: "action", name: "gusIdlePresentation", args: [{ id: before.id, variant: "smile", frame: 7 }] }));
    assert.equal(app.state, saved);
  } finally { app.dispose(); }
});

test("installed Gus sheets match metadata and preserve the selected walk and portrait bytes", () => {
  const root = new URL("../../", import.meta.url);
  const read = (path: string) => readFileSync(new URL(path, root));
  const metadata = JSON.parse(read("public/assets/players/gus/sprite.json").toString());
  assert.equal(metadata.sourcePixelRatio, 4);
  for (const variant of ["base", "tie", "smile", "wipe"] as const) {
    const sheet = gusIdleSheet(variant);
    const key = variant === "base" ? "idle" : `idle-${variant}`;
    assert.deepEqual(metadata.sheets[key], sheet);
    const png = read(`public/assets/players/gus/${sheet.file}`);
    assert.equal(png.readUInt32BE(16), sheet.columns * 192);
    assert.equal(png.readUInt32BE(20), 1024);
    assert.deepEqual(png, read(`public/assets/review/gus-parade-idle-v2/${sheet.file}`));
  }
  for (const file of ["walk.png", "portrait.png"]) {
    assert.deepEqual(read(`public/assets/players/gus/${file}`), read(`assets/source/players/gus-parade-idle-v2/previous-runtime/${file}`));
  }
});

test("live and replay use supplied time, retain a paused fidget, and leave authoritative state untouched", () => {
  const payload: GameStartPayload = { map: { settingId: "super_meth_lab", columns: 13, rows: 11, walls: [] },
    state: { players: { p: { id: "p", nickname: "Gus", characterId: "gus_fring", appearance: "gus", x: 1.5, y: 1.5,
      facing: "right", lives: 3, eliminated: false, protectedUntilMs: 0, bombCapacity: 1, placedBombs: 0,
      flameRange: 1, speedTilesPerSecond: 3, speedLevel: 0 } } } };
  const consumer = new AuthoritativeMatchConsumer({ localPlayerId: "p" });
  consumer.applyGameStart("m", 0, 0, 0, payload);
  consumer.getSceneEntities(0);
  const replayIdle = new GusIdleController(); replayIdle.reset("m");
  matchStateToEntities(createMatchStateFromStart("m", 0, 0, 0, payload), undefined, undefined, replayIdle);
  const trigger = Array.from({ length: 300 }, (_, i) => 6500 + i * 10)
    .find(ms => gusIdleAt(ms, "m:p").variant !== "base")! + 400;
  consumer.applyGameUpdate("m", 1, 1, trigger, { state: payload.state });
  const state = createMatchStateFromStart("m", 1, 1, trigger, payload);
  const saved = JSON.stringify(state);
  const expected = gusIdleAt(trigger, "m:p");
  for (const entities of [consumer.getSceneEntities(10000), consumer.getSceneEntities(50000),
    matchStateToEntities(state, undefined, undefined, replayIdle), matchStateToEntities(state, undefined, undefined, replayIdle)]) {
    const gus = entities.find(p => p.id === "p");
    assert.ok(gus?.kind === "player");
    assert.equal(gus.idleAnimation, expected.variant); assert.equal(gus.frame, expected.frame);
    assert.equal(gus.x, 1.5); assert.equal(gus.y, 1.5);
  }
  assert.equal(JSON.stringify(state), saved);
  consumer.clear(); consumer.applyGameStart("next", 0, 0, trigger, payload);
  const restarted = consumer.getSceneEntities().find(p => p.id === "p");
  assert.ok(restarted?.kind === "player");
  assert.equal(restarted.idleAnimation, "base"); assert.equal(restarted.frame, 0);
});
