import assert from "node:assert/strict";
import test from "node:test";
import { fitLobbyViewport, LOBBY_WORLD_WIDTH, LOBBY_WORLD_HEIGHT } from "../../src/client/screens/lobby-viewport.js";
import { LOBBY_COLUMNS, LOBBY_ROWS, LOBBY_RESTAURANT_COLUMNS, LOBBY_DOOR, LOBBY_SPAWNS } from "../../src/shared/lobby-world.js";
import { LOBBY_TILE_PX } from "../../src/client/screens/lobby-art.js";

test("the local lobby keeps space for the touch pad beside or below the floor", () => {
  for (const [width, height] of [[390, 844], [320, 568], [568, 320], [844, 390]] as const) {
    const fit = fitLobbyViewport(width, height, true, true);
    assert.ok(fit.scale > 0);
    if (width > height) assert.ok(fit.left >= 162);
    else assert.ok(fit.top + LOBBY_WORLD_HEIGHT * fit.scale <= height - 222);
  }
});

test("the lobby camera fits the 75/25 restaurant composition and covers every viewport", () => {
  assert.equal(LOBBY_COLUMNS, 20); assert.equal(LOBBY_ROWS, 10);
  assert.equal(LOBBY_RESTAURANT_COLUMNS / LOBBY_COLUMNS, .75);
  for (const [width, height] of [[1280, 720], [1366, 768], [1920, 1080], [2560, 1080], [600, 900], [390, 844], [1024, 576]]) {
    const fit = fitLobbyViewport(width!, height!);
    assert.ok(fit.scale > 0);
    assert.ok(fit.left >= 0 && fit.top >= 0);
    assert.ok(fit.left + LOBBY_WORLD_WIDTH * fit.scale <= width!);
    assert.ok(fit.top + LOBBY_WORLD_HEIGHT * fit.scale <= height!);
    assert.ok(Math.abs(fit.left + fit.sceneryLeft * fit.scale) < 1e-8);
    assert.ok(Math.abs(fit.top + fit.sceneryTop * fit.scale) < 1e-8);
    assert.ok(Math.abs(fit.sceneryWidth * fit.scale - width!) < 1e-8);
    assert.ok(Math.abs(fit.sceneryHeight * fit.scale - height!) < 1e-8);
    for (const point of [...LOBBY_SPAWNS, LOBBY_DOOR]) {
      const x = fit.left + point.x * LOBBY_TILE_PX * fit.scale;
      const y = fit.top + point.y * LOBBY_TILE_PX * fit.scale;
      assert.ok(Math.abs((x - fit.left) / fit.scale / LOBBY_TILE_PX - point.x) < 1e-8);
      assert.ok(Math.abs((y - fit.top) / fit.scale / LOBBY_TILE_PX - point.y) < 1e-8);
    }
  }
});
