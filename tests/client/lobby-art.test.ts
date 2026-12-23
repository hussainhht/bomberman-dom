import assert from "node:assert/strict";
import test from "node:test";
import { existsSync, readFileSync } from "node:fs";
import { LOBBY_DOOR, LOBBY_COLUMNS, LOBBY_RESTAURANT_COLUMNS, LOBBY_ROWS } from "../../src/shared/lobby-world.js";
import manifest from "../../public/assets/Bombing_Bad_Lobby_Asset_Pack/public/assets/lobby/manifest.json" with { type: "json" };
import { LOBBY_TILE_PX, LOBBY_SCENERY, lobbyArtUrl,
  RV_ART, RV_FRAME, RV_SCALE, rvPassengerTransform } from "../../src/client/screens/lobby-art.js";

test("the supplied manifest resolves every runtime PNG at its actual export size", () => {
  assert.equal(manifest.assets.length, 54);
  for (const asset of manifest.assets) {
    const path = new URL(`../../public${lobbyArtUrl(asset.id)}`, import.meta.url);
    assert.ok(existsSync(path), asset.path);
    const png = readFileSync(path);
    assert.equal(png.subarray(1, 4).toString(), "PNG");
    assert.equal(png.readUInt32BE(16), asset.width, asset.id);
    assert.equal(png.readUInt32BE(20), asset.height, asset.id);
  }
});

test("the restaurant and parking artwork fit their shared footprints without stretching", () => {
  assert.deepEqual(LOBBY_SCENERY.map(art => art.id), ["dining-room", "forecourt"]);
  for (const { id, src } of LOBBY_SCENERY) {
    const image = readFileSync(new URL(`../../public${src}`, import.meta.url));
    assert.equal(image.subarray(8, 16).toString(), "WEBPVP8 ");
    const columns = id === "dining-room" ? LOBBY_RESTAURANT_COLUMNS : LOBBY_COLUMNS - LOBBY_RESTAURANT_COLUMNS;
    assert.equal(image.readUInt16LE(26) * LOBBY_ROWS, image.readUInt16LE(28) * columns, id);
  }
});

test("registered RV layers pin the threshold and cabin passenger to the forecourt door", () => {
  assert.ok(Math.abs(RV_FRAME.left + RV_ART.doorThresholdCssPx[0]! * RV_SCALE - LOBBY_DOOR.x * LOBBY_TILE_PX) < 1e-8);
  assert.ok(Math.abs(RV_FRAME.top + RV_ART.doorThresholdCssPx[1]! * RV_SCALE - LOBBY_DOOR.y * LOBBY_TILE_PX) < 1e-8);
  assert.equal(RV_FRAME.width / RV_FRAME.height, RV_ART.frameCssPx[0]! / RV_ART.frameCssPx[1]!);
  const local = rvPassengerTransform(0).match(/[\d.]+/g)!.map(Number);
  assert.ok(Math.abs(local[0]! + RV_FRAME.left - LOBBY_DOOR.x * LOBBY_TILE_PX) < 1e-8);
  assert.ok(Math.abs(local[1]! + RV_FRAME.top - LOBBY_DOOR.y * LOBBY_TILE_PX) < 1e-8);
  for (const id of ["body", "door-open", "door-closed", "foreground-occlusion", "ground-shadow"]) {
    const asset = manifest.assets.find(asset => asset.id === id)!;
    assert.deepEqual([asset.width, asset.height], RV_ART.canvasPx);
  }
});
