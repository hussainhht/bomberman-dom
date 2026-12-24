import assert from "node:assert/strict";
import { COMBAT_PLAYER_GROUND_OFFSET } from "../../src/client/arena/combat-presentation.js";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { fitArenaViewport, TILE_SIZE } from "../../src/client/arena/geometry.js";
import { victoryCamera } from "../../src/client/victory/camera.js";
import { expandProps, VICTORY_SCENES } from "../../src/client/victory/scenes.js";
import { VICTORY_TIMELINE, victoryLine } from "../../src/client/victory/timeline.js";
import { CHARACTER_APPEARANCES, CHARACTER_IDS } from "../../src/shared/constants.js";
import type { StandingRecord } from "../../src/shared/standings.js";

const css = readFileSync(new URL("../../src/client/victory/victory.css", import.meta.url), "utf8");

test("every playable character has a victory of their own", () => {
  const looks = CHARACTER_IDS.map(id => CHARACTER_APPEARANCES[id]);
  assert.deepEqual(Object.keys(VICTORY_SCENES).sort(), [...looks].sort());
  assert.equal(new Set(looks.map(look => VICTORY_SCENES[look].title)).size, looks.length);
  const props = looks.map(look => new Set([...expandProps(VICTORY_SCENES[look], "back"), ...expandProps(VICTORY_SCENES[look], "front")].map(prop => prop.name)));
  for (const [index, own] of props.entries()) {
    const others = new Set(props.filter((_, other) => other !== index).flatMap(set => [...set]));
    assert.ok([...own].some(name => !others.has(name)), `${looks[index]} brings nothing of their own`);
  }
  for (const look of looks) assert.ok(css.includes(`.vp-${look}`), `${look} has no choreography`);
});

test("every image the choreography names exists", () => {
  const paths = [...css.matchAll(/url\("\/([^"?]+)/g)].map(match => match[1]!);
  assert.ok(paths.length > 20);
  for (const path of paths) assert.ok(existsSync(new URL(`../../public/${path}`, import.meta.url)), path);
});

test("the scene lasts between three and five seconds, in order", () => {
  const { impactMs, spotlightMs, nameMs, endMs, drawMs, skipAfterMs } = VICTORY_TIMELINE;
  assert.ok(impactMs < spotlightMs && spotlightMs < nameMs && nameMs < endMs);
  assert.ok(endMs >= 3_000 && endMs <= 5_000 && drawMs < 3_000 && skipAfterMs < spotlightMs);
});

test("the camera brings any winner's feet to the same mark on any screen", () => {
  for (const viewport of [{ width: 1920, height: 1080 }, { width: 1280, height: 720 }, { width: 844, height: 390 }, { width: 390, height: 844 }]) {
    const fit = fitArenaViewport(viewport, { columns: 15, rows: 15 });
    for (const winner of [{ x: 0.5, y: 0.5 }, { x: 14.5, y: 14.5 }, { x: 7.2, y: 3.9 }]) {
      const { to, mark } = victoryCamera(viewport, fit, winner);
      const [left, top, scale] = [...to.matchAll(/-?[\d.]+/g)].map(match => Number(match[0])) as [number, number, number];
      assert.ok(scale >= fit.scale, "it never zooms out");
      assert.ok(Math.abs(left + winner.x * TILE_SIZE * scale - mark.x) < 0.01);
      assert.ok(Math.abs(top + (winner.y + COMBAT_PLAYER_GROUND_OFFSET) * TILE_SIZE * scale - mark.y) < 0.01);
    }
  }
});

test("a draw leaves the camera where it is", () => {
  const camera = victoryCamera({ width: 1280, height: 720 }, fitArenaViewport({ width: 1280, height: 720 }, { columns: 15, rows: 15 }), null);
  assert.equal(camera.to, camera.from);
});

test("the line under the winner's name is always true", () => {
  const record = (over: Partial<StandingRecord>): StandingRecord => ({
    playerId: "p", nickname: "p", characterId: "mike", placement: 1, eliminations: 0, survivalMs: 100_000,
    livesLeft: 0, cratesDestroyed: 0, powerupsCollected: 0, departed: false, ...over,
  });
  const loser = record({ placement: 2 });
  assert.equal(victoryLine([]), "");
  assert.equal(victoryLine([record({ livesLeft: 0 }), loser], "no_survivors"), "Nobody survived. The best score takes it");
  assert.equal(victoryLine([record({ livesLeft: 3 }), loser], "time_limit"), "Time ran out. The best score takes it");
  assert.equal(victoryLine([record({ livesLeft: 2, eliminations: 1 }), loser, loser], "last_player_standing"), "Last one standing");
  assert.equal(victoryLine([record({ livesLeft: 2 }), { ...loser, departed: true }]), "Everyone else walked away");
  assert.equal(victoryLine([record({ livesLeft: 2, eliminations: 2 }), loser, loser]), "Took out every last one");
  assert.equal(victoryLine([record({ livesLeft: 3, eliminations: 1 }), loser, loser]), "Without a scratch");
  assert.equal(victoryLine([record({ livesLeft: 1, eliminations: 1 }), loser, loser]), "On the very last life");
  assert.equal(victoryLine([record({ livesLeft: 2, eliminations: 1 }), loser, loser]), "Last one standing");
});
