import assert from "node:assert/strict";
import test from "node:test";
import { createApp } from "Rel3c";
import { createFixture } from "../../src/client/arena/fixture.js";
import { ARENA, FRAMES, cellCenter, compareDepth, fitStage, framePosition, project } from "../../src/client/arena/geometry.js";
import { fixtureSchema, initialFixtureState } from "../../src/client/arena/state.js";

test("approved centers and anchors project without a second half-tile offset", () => {
  assert.deepEqual(project(cellCenter(1, 1)), { x: 0, y: 48 });
  assert.deepEqual(framePosition({ x: 1.5, y: 1.5 }, "player"),
    { x: ARENA.originX - 24, y: ARENA.originY - 8 });
  assert.deepEqual(framePosition(cellCenter(1, 1), "floor"),
    { x: ARENA.originX - 32, y: ARENA.originY + 32 });
  assert.deepEqual(project({ x: 2.5, y: 1.5 }), { x: 32, y: 64 });
  assert.deepEqual(project({ x: 1.5, y: 2.5 }), { x: -32, y: 64 });
});

test("uniform stage fit preserves aspect ratio, caps scale, and signals small space", () => {
  for (const [width, height, scale] of [[1920, 1080, 1.5], [1280, 720, 1], [1024, 576, 0.8], [3840, 2160, 2]] as const) {
    const fit = fitStage(width, height);
    assert.equal(fit.scale, scale);
    assert.equal(fit.small, false);
    assert.ok(fit.left >= 0 && fit.top >= 0);
  }
  assert.deepEqual(fitStage(1600, 720), { scale: 1, left: 160, top: 0, small: false });
  assert.deepEqual(fitStage(1280, 900), { scale: 1, left: 0, top: 90, small: false });
  assert.equal(fitStage(800, 500).small, true);
});

test("fixture frames fit inside the arena with at least 32 pixels of overhang reserve", () => {
  const scene = createFixture();
  assert.equal(scene.cells.length, 13 * 11);
  assert.equal(scene.cells.filter(cell => cell.corner).length, 4);
  assert.equal(scene.entities.filter(entity => entity.kind === "player").length, 2);
  assert.equal(new Set(scene.entities.map(entity => entity.id)).size, scene.entities.length);
  const frames = [
    ...scene.cells.map(cell => ({ point: cellCenter(cell.column, cell.row), frame: "floor" as const })),
    ...scene.entities.map(entity => ({ point: entity, frame: entity.kind === "player" ? "player" as const : "obstacle" as const })),
  ];
  for (const { point, frame } of frames) {
    const box = framePosition(point, frame);
    assert.ok(box.x >= 32 && box.y >= 32);
    assert.ok(box.x + FRAMES[frame].width <= ARENA.width - 32);
    assert.ok(box.y + FRAMES[frame].height <= ARENA.height - 32);
  }
});

test("depth uses ground positions with stable layer and ID ties", () => {
  const entities = [
    { id: "b", kind: "player", x: 2.5, y: 2.5 },
    { id: "a", kind: "player", x: 2.5, y: 2.5 },
    { id: "wall", kind: "wall", x: 2.5, y: 2.5 },
    { id: "rear", kind: "wall", x: 1.5, y: 1.5 },
  ];
  assert.deepEqual(entities.sort(compareDepth).map(entity => entity.id), ["rear", "wall", "a", "b"]);
});

test("sample replacement keeps IDs/tiles and resize never changes logical data", () => {
  const app = createApp({ initialState: initialFixtureState(), schema: fixtureSchema });
  try {
    const before = app.state.scene;
    app.actions.toggleSample();
    assert.equal(app.state.scene.cells, before.cells);
    assert.deepEqual(app.state.scene.entities.map(entity => entity.id).sort(), before.entities.map(entity => entity.id).sort());
    const jesse = app.state.scene.entities.find(entity => entity.id === "example-jesse");
    assert.ok(jesse?.kind === "player");
    assert.equal(jesse.lives, 2);
    assert.equal(jesse.x, 10.5);
    assert.equal(before.entities.find(entity => entity.id === "example-jesse")?.x, 11.5);
    const updated = app.state.scene;
    app.actions.resize({ width: 1024, height: 576 });
    assert.equal(app.state.scene, updated);
    app.actions.toggleSample();
    assert.deepEqual([...app.state.scene.entities].sort(compareDepth), [...before.entities].sort(compareDepth));
  } finally {
    app.dispose();
  }
});

test("resize stores only dimensions and owns caller data without changing saved snapshots", () => {
  const initial = initialFixtureState();
  const app = createApp({ initialState: initial, schema: fixtureSchema });
  try {
    initial.layout.width = 999;
    assert.equal(app.state.layout.width, 0);
    const before = app.state;
    const size = { width: 1024, height: 576, unrelated: "local input metadata" };
    assert.equal(app.actions.resize(size), undefined);
    size.width = 1;
    assert.deepEqual(app.state.layout, { width: 1024, height: 576 });
    assert.deepEqual(before.layout, { width: 0, height: 0 });
    assert.equal(app.state.scene, before.scene);
    assert.equal(Reflect.set(app.state.layout, "width", 2), false);
    assert.equal(app.state.layout.width, 1024);
  } finally {
    app.dispose();
  }
});

test("invalid resize inputs reject atomically and later valid input still works", () => {
  const app = createApp({ initialState: initialFixtureState(), schema: fixtureSchema });
  try {
    const before = app.state;
    const version = app.stateVersion;
    for (const value of [
      null, {}, { width: "1024", height: 576 },
      { width: -1, height: 576 }, { width: 1024, height: -1 },
      { width: NaN, height: 576 }, { width: 1024, height: Infinity },
      { width: 1024, height: 576, native: new Date() },
      { width: 1024, height: 576, callback: () => undefined },
    ]) {
      assert.throws(() => app.receiveInput({
        version: 1, kind: "action", name: "resize", args: [value],
      }));
      assert.equal(app.state, before);
      assert.equal(app.stateVersion, version);
    }
    app.actions.resize({ width: 0, height: 0 });
    assert.deepEqual(app.state.layout, { width: 0, height: 0 });
    app.actions.resize({ width: 1366.5, height: 650.25 });
    assert.deepEqual(app.state.layout, { width: 1366.5, height: 650.25 });
  } finally {
    app.dispose();
  }
});

test("mock feedback stays bounded and never changes scene data", () => {
  const initial = initialFixtureState();
  initial.input.moveCount = 9998;
  initial.input.bombCount = 9998;
  const app = createApp({ initialState: initial, schema: fixtureSchema });
  try {
    const before = app.state;
    for (let i = 0; i < 3; i++) {
      app.actions.observeMock({ destination: "A", kind: "move", direction: "up" });
      app.actions.observeMock({ destination: "B", kind: "bomb" });
    }
    assert.equal(app.state.input.moveCount, 9999);
    assert.equal(app.state.input.bombCount, 9999);
    assert.equal(app.state.input.last, "B → bomb");
    assert.equal(before.input.last, "No mock intentions");
    assert.equal(app.state.scene, before.scene);
    assert.doesNotThrow(() => JSON.stringify(app.state.input));
  } finally {
    app.dispose();
  }
});
