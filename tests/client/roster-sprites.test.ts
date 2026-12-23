import assert from "node:assert/strict";
import test from "node:test";
import { getPlayerSpritePosition, DIRECTION_ROWS } from "../../src/client/arena/geometry.js";
import { characterToAppearance } from "../../src/game/match.js";
import { AuthoritativeMatchConsumer } from "../../src/client/arena/match-consumer.js";
import { matchStateToEntities } from "../../src/client/replay/view.js";
import type { AuthoritativeMatchState } from "../../src/client/replay/match-schema.js";
import { readFileSync } from "node:fs";

test("every rebuilt player walk is installed with matching density and sheet metadata", () => {
  for (const id of ["walter_white", "jesse", "mike", "hank", "saul", "tuco", "skyler"]) {
    const base = new URL(`../../public/assets/players/${id}/`, import.meta.url);
    const metadata = JSON.parse(readFileSync(new URL("sprite.json", base), "utf8"));
    assert.equal(metadata.sourcePixelRatio, 4);
    assert.deepEqual(metadata.sheets.walk, { file: "walk.png", columns: 6, rows: 4, frameDurationMs: 120 });
    const idle = readFileSync(new URL("idle.png", base));
    assert.equal(idle.readUInt32BE(16), metadata.sheets.idle.columns * 48 * 4);
    assert.equal(idle.readUInt32BE(20), 64 * 4 * 4);
    const walk = readFileSync(new URL("walk.png", base));
    assert.equal(walk.readUInt32BE(16), 6 * 48 * 4);
    assert.equal(walk.readUInt32BE(20), 64 * 4 * 4);
  }
});

test("getPlayerSpritePosition calculates correct sprite sheet offsets for idle and 6-frame walk across all 4 directions", () => {
  // Idle: col 0, row depends on direction
  assert.equal(getPlayerSpritePosition({ facing: "up", moving: false }), "0px 0px");
  assert.equal(getPlayerSpritePosition({ facing: "right", moving: false }), "0px -64px");
  assert.equal(getPlayerSpritePosition({ facing: "down", moving: false }), "0px -128px");
  assert.equal(getPlayerSpritePosition({ facing: "left", moving: false }), "0px -192px");

  // Walk: col 0..5 (-48px per frame), row depends on direction
  for (let frame = 0; frame < 6; frame++) {
    const expectedX = `${-frame * 48}px`;
    assert.equal(getPlayerSpritePosition({ facing: "up", moving: true, frame }), `${expectedX} 0px`);
    assert.equal(getPlayerSpritePosition({ facing: "right", moving: true, frame }), `${expectedX} -64px`);
    assert.equal(getPlayerSpritePosition({ facing: "down", moving: true, frame }), `${expectedX} -128px`);
    assert.equal(getPlayerSpritePosition({ facing: "left", moving: true, frame }), `${expectedX} -192px`);
  }
});

test("characterToAppearance maps all 8 Breaking Bad roster characters", () => {
  assert.equal(characterToAppearance("walter_white"), "walter");
  assert.equal(characterToAppearance("jesse_s1"), "jesse");
  assert.equal(characterToAppearance("mike"), "mike");
  assert.equal(characterToAppearance("hank"), "hank");
  assert.equal(characterToAppearance("gus_fring"), "gus");
  assert.equal(characterToAppearance("saul_goodman"), "saul");
  assert.equal(characterToAppearance("tuco"), "tuco");
  assert.equal(characterToAppearance("skyler_white"), "skyler");
  assert.equal(characterToAppearance("unknown"), "walter"); // fallback
});

test("Walter movement and replay use the delivered six-frame walk while elimination holds neutral", () => {
  for (const facing of ["up", "right", "down", "left"] as const) {
    for (let frame = 0; frame < 6; frame++) {
      assert.equal(getPlayerSpritePosition({ appearance: "walter", facing, moving: true, frame }), `${-frame * 48}px ${-DIRECTION_ROWS[facing]! * 64}px`);
      assert.equal(getPlayerSpritePosition({ appearance: "walter", facing, moving: true, eliminated: true, frame }), `0px ${-DIRECTION_ROWS[facing]! * 64}px`);
      assert.equal(getPlayerSpritePosition({ appearance: "jesse", facing, moving: true, frame }), `${-frame * 48}px ${-DIRECTION_ROWS[facing]! * 64}px`);
    }
  }
});

test("AuthoritativeMatchConsumer populates facing, moving, and frame on player entities", () => {
  const consumer = new AuthoritativeMatchConsumer({ localPlayerId: "p1" });

  consumer.applyGameStart("match-1", 0, 0, 0, {
    map: {
      settingId: "super_meth_lab",
      columns: 13,
      rows: 11,
      walls: [
        "#############",
        "#...........#",
        "#############",
      ],
    },
    state: {
      players: {
        p1: {
          id: "p1",
          nickname: "Walter",
          characterId: "walter_white",
          appearance: "walter",
          x: 1.5,
          y: 1.5,
          facing: "down",
          lives: 3,
          eliminated: false,
          protectedUntilMs: 0,
          bombCapacity: 1,
          placedBombs: 0,
          flameRange: 1,
          speedTilesPerSecond: 3,
          speedLevel: 0,
        },
        p2: {
          id: "p2",
          nickname: "Jesse",
          characterId: "jesse_s1",
          appearance: "jesse",
          x: 11.5,
          y: 9.5,
          facing: "up",
          lives: 3,
          eliminated: false,
          protectedUntilMs: 0,
          bombCapacity: 1,
          placedBombs: 0,
          flameRange: 1,
          speedTilesPerSecond: 3,
          speedLevel: 0,
        },
      },
    },
  });

  const entities = consumer.getSceneEntities(120);
  const p1 = entities.find(e => e.id === "p1") as any;
  const p2 = entities.find(e => e.id === "p2") as any;

  assert.ok(p1);
  assert.equal(p1.appearance, "walter");
  assert.equal(p1.facing, "down");
  assert.equal(p1.moving, false);
  assert.equal(p1.frame, 0);

  assert.ok(p2);
  assert.equal(p2.appearance, "jesse");
  assert.equal(p2.facing, "up");
  assert.equal(p2.moving, false);
});

test("matchStateToEntities sets facing, moving, and frame for offline replay", () => {
  const state: AuthoritativeMatchState = {
    matchId: "match_123",
    rulesVersion: "1.0",
    seq: 1,
    map: {
      settingId: "super_meth_lab",
      columns: 13,
      rows: 11,
      walls: ["0,0"],
      blocks: {},
    },
    tick: 10,
    matchTimeMs: 240, // frame = 2 (240 / 120 = 2)
    players: {
      p1: {
        id: "p1",
        nickname: "Mike",
        characterId: "mike",
        appearance: "mike",
        x: 2.5,
        y: 1.5,
        facing: "right",
        lives: 3,
        eliminated: false,
        protectedUntilMs: 0,
        bombCapacity: 1,
        placedBombs: 0,
        flameRange: 1,
        speedTilesPerSecond: 3,
        speedLevel: 0,
        path: [{ x: 1.5, y: 1.5 }, { x: 2.5, y: 1.5 }],
      },
    },
    bombs: {},
    flames: {},
    powerups: {},
    transitions: [],
    outcome: null,
  };

  const entities = matchStateToEntities(state);
  const mike = entities.find(e => e.id === "p1") as any;
  assert.ok(mike);
  assert.equal(mike.appearance, "mike");
  assert.equal(mike.character, "Mike");
  assert.equal(mike.facing, "right");
  assert.equal(mike.moving, true);
  assert.equal(mike.frame, 2);
  assert.equal(getPlayerSpritePosition(mike), "-96px -64px");
});
