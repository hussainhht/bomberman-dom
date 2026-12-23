import assert from "node:assert/strict";
import test from "node:test";
import { fitLobbyViewport, LOBBY_WORLD_WIDTH, LOBBY_WORLD_HEIGHT } from "../../src/client/screens/lobby-viewport.js";
import { LOBBY_COLUMNS, LOBBY_ROWS, LOBBY_RESTAURANT_COLUMNS, LOBBY_DOOR, LOBBY_SPAWNS } from "../../src/shared/lobby-world.js";
import { LOBBY_TILE_PX } from "../../src/client/screens/lobby-art.js";

test("the artwork fills the viewport below the toolbar and the camera keeps the player visible", () => {
  assert.equal(LOBBY_RESTAURANT_COLUMNS / LOBBY_COLUMNS, .75);
  for (const [width, height, bar] of [
    [320, 568, 206], [390, 844, 206], [568, 320, 132], [600, 900, 132],
    [844, 390, 86], [1280, 720, 86], [1920, 1080, 86], [2560, 1080, 86],
  ] as const) {
    for (const local of [true, false]) for (const point of [
      ...LOBBY_SPAWNS, LOBBY_DOOR, { x: 1.25, y: 2.25 }, { x: 13.75, y: LOBBY_ROWS - .25 },
    ]) {
      const fit = fitLobbyViewport(width, height, local, point);
      const top = local ? bar : 0;
      assert.ok(fit.scale > 0);
      assert.ok(fit.left <= 1e-6 && fit.top <= top + 1e-6);
      assert.ok(fit.left + LOBBY_WORLD_WIDTH * fit.scale >= width - 1e-6);
      assert.ok(fit.top + LOBBY_WORLD_HEIGHT * fit.scale >= height - 1e-6);
      const x = fit.left + point.x * LOBBY_TILE_PX * fit.scale;
      const y = fit.top + point.y * LOBBY_TILE_PX * fit.scale;
      assert.ok(x >= 0 && x <= width && y >= top && y <= height);
    }
  }
});
