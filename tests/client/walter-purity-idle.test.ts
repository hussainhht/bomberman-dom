import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { createApp } from "Rel3c";
import { WalterIdleController, walterIdleAt, WALTER_PURITY_SHEET } from "../../src/client/arena/walter-purity-idle.js";
import { walterIdleFrame, idleSpriteTransform, isWalterIdle } from "../../src/client/arena/player-animation.js";
import { getPlayerSpritePosition } from "../../src/client/arena/geometry.js";
import { fixtureSchema, initialFixtureState } from "../../src/client/arena/state.js";
import { AuthoritativeMatchConsumer, type GameStartPayload } from "../../src/client/arena/match-consumer.js";
import { createMatchStateFromStart } from "../../src/client/replay/match-schema.js";
import { matchStateToEntities } from "../../src/client/replay/view.js";

const read = (file: string) => readFileSync(new URL(`../../${file}`, import.meta.url));
const startFor = (key: string) => Array.from({ length: 3500 }, (_, i) => 7500 + i)
  .find(ms => walterIdleAt(ms, ms, key).variant === "purity")!;

test("purity timeline repeats the four wrist phases exactly three times and preserves base assets", () => {
  const source = "assets/source/players/walter-purity-idle-v1/";
  const sequence = JSON.parse(read(source + "sequence.json").toString());
  assert.deepEqual(sequence.sourceFrameOrder.slice(6, 18), [6, 7, 8, 9, 6, 7, 8, 9, 6, 7, 8, 9]);
  assert.deepEqual(sequence.sourceFrameOrder.slice(18), [10, 11, 12, 13, 14, 15]);
  const before = JSON.parse(read(source + "previous-runtime/sprite.json").toString());
  const runtime = JSON.parse(read("public/assets/players/walter_white/sprite.json").toString());
  assert.deepEqual(runtime.sheets.idle, before.sheets.idle);
  assert.deepEqual(runtime.sheets.walk, before.sheets.walk);
  assert.deepEqual(runtime.idleMotion, before.idleMotion);
  assert.deepEqual(runtime.sheets["idle-purity"], WALTER_PURITY_SHEET);
  for (const file of ["idle.png", "walk.png"]) {
    assert.deepEqual(read(`public/assets/players/walter_white/${file}`), read(source + "previous-runtime/" + file));
  }
  const png = read("public/assets/players/walter_white/idle-purity.png");
  assert.equal(png.readUInt32BE(16), 24 * 192); assert.equal(png.readUInt32BE(20), 1024);
  assert.deepEqual(png, read("public/assets/review/walter-purity-idle-v1/idle-purity.png"));
});

test("one-shot purity check reaches all frames then resumes the original breathing phase", () => {
  const start = startFor("m:p");
  const seen = new Set<number>();
  for (let t = 0; t < 22000; t += 10) {
    const pose = walterIdleAt(t, t, "m:p");
    if (pose.variant === "purity") seen.add(pose.frame);
    else assert.equal(pose.frame, walterIdleFrame(t));
  }
  assert.deepEqual(seen, new Set(Array.from({ length: 24 }, (_, i) => i)));
  assert.deepEqual(walterIdleAt(start - 1, start - 1, "m:p"), { variant: "base", frame: walterIdleFrame(start - 1) });
  const duration = WALTER_PURITY_SHEET.frameDurationsMs.reduce((sum, ms) => sum + ms, 0);
  assert.equal(walterIdleAt(start + duration, start + duration, "m:p").variant, "base");
  assert.equal(walterIdleAt(Number.NaN, 2470, "m:p").frame, 4);
});

test("movement, turning, elimination, clock rewind and departures interrupt; repeated time freezes", () => {
  const controller = new WalterIdleController(); const trigger = startFor("m:p") + 500;
  const setup = () => { controller.reset("m"); controller.sample("p", 0); assert.equal(controller.sample("p", trigger).variant, "purity"); };
  setup(); const frozen = controller.sample("p", trigger); assert.deepEqual(controller.sample("p", trigger), frozen);
  controller.sample("p", trigger + 10, true); assert.equal(controller.sample("p", trigger + 20).variant, "base");
  setup(); assert.equal(controller.sample("p", trigger + 10, false, false, "right").variant, "base");
  setup(); controller.sample("p", trigger + 10, false, true); assert.equal(controller.sample("p", trigger + 20).variant, "base");
  setup(); assert.equal(controller.sample("p", 100).variant, "base");
  setup(); controller.retain([]); assert.equal(controller.sample("p", trigger + 10).variant, "base");
  setup(); controller.reset("next"); assert.equal(controller.sample("p", trigger + 10).variant, "base");
});

test("purity gets its full 24-column sheet and disables the breathing/feet rig", () => {
  const p = { appearance: "walter", idleAnimation: "purity" as const, frame: 23, facing: "right" as const };
  assert.equal(getPlayerSpritePosition(p), "-1104px -64px");
  assert.equal(getPlayerSpritePosition({ ...p, moving: true }), "0px -64px");
  assert.equal(getPlayerSpritePosition({ ...p, eliminated: true }), "0px -64px");
  assert.equal(getPlayerSpritePosition({ ...p, frame: 24 }), "0px -64px");
  assert.equal(isWalterIdle(p), false); assert.equal(idleSpriteTransform(p), null);
  assert.equal(isWalterIdle({ ...p, idleAnimation: "base" }), true);
});

test("fixture validates presentation-only frames and leaves positions/input/other actors unchanged", () => {
  const app = createApp({ initialState: initialFixtureState(), schema: fixtureSchema });
  try {
    const before = app.state; const walter = before.scene.entities.find(e => e.kind === "player" && e.appearance === "walter")!;
    app.actions.walterIdlePresentation({ id: walter.id, variant: "purity", frame: 23, offsetY: 0 });
    assert.deepEqual(app.state.scene.entities.find(e => e.id === walter.id), { ...walter, frame: 23, idleAnimation: "purity", idleOffsetY: 0 });
    assert.deepEqual(app.state.scene.entities.filter(e => e.id !== walter.id), before.scene.entities.filter(e => e.id !== walter.id));
    assert.equal(app.state.input, before.input);
    const saved = app.state;
    for (const payload of [{ variant: "purity", frame: 24, offsetY: 0 }, { variant: "base", frame: 23, offsetY: 0 }, { variant: "purity", frame: 2, offsetY: -1 }]) {
      assert.throws(() => app.receiveInput({ version: 1, kind: "action", name: "walterIdlePresentation", args: [{ id: walter.id, ...payload }] }));
      assert.equal(app.state, saved);
    }
  } finally { app.dispose(); }
});

test("live/replay use supplied time for the same fidget and keep authoritative state unchanged", () => {
  const payload: GameStartPayload = { map: { settingId: "super_meth_lab", columns: 13, rows: 11, walls: [] },
    state: { players: { p: { id: "p", nickname: "Walter", characterId: "walter_white", appearance: "walter", x: 1.5, y: 1.5,
      facing: "right", lives: 3, eliminated: false, protectedUntilMs: 0, bombCapacity: 1, placedBombs: 0,
      flameRange: 1, speedTilesPerSecond: 3, speedLevel: 0 } } } };
  const consumer = new AuthoritativeMatchConsumer({ localPlayerId: "p" }); consumer.applyGameStart("m", 0, 0, 0, payload); consumer.getSceneEntities(0);
  const replayIdle = new WalterIdleController(); replayIdle.reset("m");
  matchStateToEntities(createMatchStateFromStart("m", 0, 0, 0, payload), undefined, replayIdle);
  const trigger = startFor("m:p") + 500;
  consumer.applyGameUpdate("m", 1, 1, trigger, { state: payload.state });
  const state = createMatchStateFromStart("m", 1, 1, trigger, payload); const saved = JSON.stringify(state);
  const expected = walterIdleAt(trigger, trigger, "m:p");
  for (const entities of [consumer.getSceneEntities(10000), consumer.getSceneEntities(50000),
    matchStateToEntities(state, undefined, replayIdle), matchStateToEntities(state, undefined, replayIdle)]) {
    const walt = entities.find(p => p.id === "p"); assert.ok(walt?.kind === "player");
    assert.equal(walt.idleAnimation, "purity"); assert.equal(walt.frame, expected.frame); assert.equal(walt.idleOffsetY, 0);
    assert.equal(walt.x, 1.5); assert.equal(walt.y, 1.5);
  }
  assert.equal(JSON.stringify(state), saved);
  consumer.clear(); consumer.applyGameStart("next", 0, 0, trigger, payload);
  const walt = consumer.getSceneEntities().find(p => p.id === "p"); assert.ok(walt?.kind === "player"); assert.equal(walt.idleAnimation, "base");
});
