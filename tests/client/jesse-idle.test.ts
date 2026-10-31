import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { createApp } from "Rel3c";
import { JesseIdleController, jesseIdleAt, jesseIdleSheet, type JesseIdleVariant } from "../../src/client/arena/jesse-idle.js";
import { getPlayerSpritePosition } from "../../src/client/arena/geometry.js";
import { fixtureSchema, initialFixtureState } from "../../src/client/arena/state.js";
import { AuthoritativeMatchConsumer, type GameStartPayload } from "../../src/client/arena/match-consumer.js";
import { createMatchStateFromStart } from "../../src/client/replay/match-schema.js";
import { matchStateToEntities } from "../../src/client/replay/view.js";

test("Jesse idle has one-shot fidgets with bounded randomized selection and base recovery", () => {
  const seen = new Set<JesseIdleVariant>();
  for (let window = 0; window < 20; window++) {
    const samples = Array.from({ length: 1400 }, (_, i) => jesseIdleAt(window * 14000 + i * 10, "match:p"));
    assert.equal(samples[0]!.variant, "base");
    assert.equal(samples.at(-1)!.variant, "base");
    const active = samples.filter(p => p.variant !== "base");
    assert.ok(active.length > 0);
    assert.equal(new Set(active.map(p => p.variant)).size, 1);
    assert.equal(active[0]!.frame, 0);
    const variant = active[0]!.variant;
    seen.add(variant);
    assert.deepEqual(new Set(active.map(p => p.frame)), new Set(Array.from({ length: jesseIdleSheet(variant).columns }, (_, i) => i)));
    assert.ok(samples.every(p => p.frame >= 0 && p.frame < jesseIdleSheet(p.variant).columns));
  }
  assert.deepEqual(seen, new Set(["beanie", "yo", "phone"]));
  assert.deepEqual(jesseIdleAt(Number.NaN, "p"), { variant: "base", frame: 0 });
});

test("walking/turning/elimination/rewind/context reset interrupts a fidget; paused supplied time freezes", () => {
  const controller = new JesseIdleController();
  controller.reset("m");
  controller.sample("p", 0);
  const trigger = Array.from({ length: 300 }, (_, i) => 6500 + i * 10)
    .find(ms => jesseIdleAt(ms, "m:p").variant !== "base")!;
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

test("Jesse sheet bounds include eight-pose fidgets and keep six-pose walks", () => {
  assert.equal(getPlayerSpritePosition({ appearance: "jesse", idleAnimation: "phone", frame: 7, facing: "up" }), "-336px 0px");
  assert.equal(getPlayerSpritePosition({ appearance: "jesse", idleAnimation: "beanie", frame: 7, facing: "left" }), "-336px -192px");
  for (const extras of [{ idleAnimation: "yo" as const }, { moving: true }, { eliminated: true }]) {
    assert.equal(getPlayerSpritePosition({ appearance: "jesse", frame: 7, ...extras }), "0px -128px");
  }
});

test("fixture input changes only Jesse presentation and rejects frames outside the selected sheet", () => {
  const app = createApp({ initialState: initialFixtureState(), schema: fixtureSchema });
  try {
    const before = app.state.scene.entities.find(e => e.kind === "player" && e.appearance === "jesse")!;
    const other = app.state.scene.entities.filter(e => e.id !== before.id);
    app.actions.jesseIdlePresentation({ id: before.id, variant: "phone", frame: 7 });
    assert.deepEqual(app.state.scene.entities.find(e => e.id === before.id), { ...before, frame: 7, idleAnimation: "phone" });
    assert.deepEqual(app.state.scene.entities.filter(e => e.id !== before.id), other);
    const saved = app.state;
    assert.throws(() => app.receiveInput({ version: 1, kind: "action", name: "jesseIdlePresentation", args: [{ id: before.id, variant: "yo", frame: 7 }] }));
    assert.equal(app.state, saved);
  } finally { app.dispose(); }
});

test("installed Jesse sheets match metadata and preserve the selected walk and portrait bytes", () => {
  const root = new URL("../../", import.meta.url);
  const read = (path: string) => readFileSync(new URL(path, root));
  const metadata = JSON.parse(read("public/assets/players/jesse/sprite.json").toString());
  assert.equal(metadata.sourcePixelRatio, 4);
  for (const variant of ["base", "beanie", "yo", "phone"] as const) {
    const sheet = jesseIdleSheet(variant);
    const key = variant === "base" ? "idle" : `idle-${variant}`;
    assert.deepEqual(metadata.sheets[key], sheet);
    const png = read(`public/assets/players/jesse/${sheet.file}`);
    assert.equal(png.readUInt32BE(16), sheet.columns * 192);
    assert.equal(png.readUInt32BE(20), 1024);
    assert.deepEqual(png, read(`public/assets/review/jesse-idle-fidgets-v1/${sheet.file}`));
  }
  for (const file of ["walk.png", "portrait.png"]) {
    assert.deepEqual(read(`public/assets/players/jesse/${file}`), read(`assets/source/players/jesse-idle-fidgets-v1/previous-runtime/${file}`));
  }
});

test("live and replay use supplied time, retain a paused fidget, and leave authoritative state untouched", () => {
  const payload: GameStartPayload = { map: { settingId: "super_meth_lab", columns: 13, rows: 11, walls: [] },
    state: { players: { p: { id: "p", nickname: "Jesse", characterId: "jesse_s1", appearance: "jesse", x: 1.5, y: 1.5,
      facing: "right", lives: 3, eliminated: false, protectedUntilMs: 0, bombCapacity: 1, placedBombs: 0,
      flameRange: 1, speedTilesPerSecond: 3, speedLevel: 0 } } } };
  const consumer = new AuthoritativeMatchConsumer({ localPlayerId: "p" });
  consumer.applyGameStart("m", 0, 0, 0, payload);
  consumer.getSceneEntities(0);
  const replayIdle = new JesseIdleController(); replayIdle.reset("m");
  matchStateToEntities(createMatchStateFromStart("m", 0, 0, 0, payload), replayIdle);
  const trigger = Array.from({ length: 300 }, (_, i) => 6500 + i * 10)
    .find(ms => jesseIdleAt(ms, "m:p").variant !== "base")! + 400;
  consumer.applyGameUpdate("m", 1, 1, trigger, { state: payload.state });
  const state = createMatchStateFromStart("m", 1, 1, trigger, payload);
  const saved = JSON.stringify(state);
  const expected = jesseIdleAt(trigger, "m:p");
  for (const entities of [consumer.getSceneEntities(10000), consumer.getSceneEntities(50000),
    matchStateToEntities(state, replayIdle), matchStateToEntities(state, replayIdle)]) {
    const jesse = entities.find(p => p.id === "p");
    assert.ok(jesse?.kind === "player");
    assert.equal(jesse.idleAnimation, expected.variant); assert.equal(jesse.frame, expected.frame);
    assert.equal(jesse.x, 1.5); assert.equal(jesse.y, 1.5);
  }
  assert.equal(JSON.stringify(state), saved);
  consumer.clear(); consumer.applyGameStart("next", 0, 0, trigger, payload);
  const restarted = consumer.getSceneEntities().find(p => p.id === "p");
  assert.ok(restarted?.kind === "player");
  assert.equal(restarted.idleAnimation, "base"); assert.equal(restarted.frame, 0);
});
