import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import { ABILITIES, ABILITY_IDS } from "../../src/shared/abilities.js";
import {
  abilityForAppearance,
  bombReadout,
  effectiveSpeedPercent,
  playerStatusBadge,
  rangeReadout,
} from "../../src/client/screens/arena-stage.js";

test("bombReadout reports ready bombs out of capacity rather than placed count", () => {
  assert.deepEqual(bombReadout(undefined), { ready: 1, capacity: 1, text: "1/1" });
  assert.deepEqual(bombReadout({ bombCapacity: 4, placedBombs: 0, flameRange: 1, speedLevel: 0 }), {
    ready: 4, capacity: 4, text: "4/4",
  });
  assert.deepEqual(bombReadout({ bombCapacity: 4, placedBombs: 1, flameRange: 1, speedLevel: 0 }), {
    ready: 3, capacity: 4, text: "3/4",
  });
  assert.deepEqual(bombReadout({ bombCapacity: 2, placedBombs: 2, flameRange: 1, speedLevel: 0 }), {
    ready: 0, capacity: 2, text: "0/2",
  });
});

test("rangeReadout reflects upgrades and Blowout surge", () => {
  assert.deepEqual(rangeReadout(undefined, false), { range: 1, text: "1", boosted: false });
  assert.deepEqual(rangeReadout({ bombCapacity: 1, placedBombs: 0, flameRange: 3, speedLevel: 0 }, false), {
    range: 3, text: "3", boosted: false,
  });
  assert.deepEqual(rangeReadout({ bombCapacity: 1, placedBombs: 0, flameRange: 3, speedLevel: 0 }, true), {
    range: 5, text: "3+2", boosted: true,
  });
});

test("effectiveSpeedPercent combines speed upgrades, poison, haste and freeze accurately", () => {
  assert.deepEqual(effectiveSpeedPercent({}), { percent: 100, text: "100%", tone: "base" });
  assert.deepEqual(effectiveSpeedPercent({ upgrades: { bombCapacity: 1, placedBombs: 0, flameRange: 1, speedLevel: 1 } }), {
    percent: 115, text: "115%", tone: "upgraded",
  });
  assert.deepEqual(effectiveSpeedPercent({ upgrades: { bombCapacity: 1, placedBombs: 0, flameRange: 1, speedLevel: 2 } }), {
    percent: 130, text: "130%", tone: "upgraded",
  });
  assert.deepEqual(effectiveSpeedPercent({ poisoned: true }), { percent: 80, text: "80%", tone: "slowed" });
  assert.deepEqual(effectiveSpeedPercent({ hasted: true }), { percent: 140, text: "140%", tone: "boosted" });
  assert.deepEqual(effectiveSpeedPercent({ slowed: true }), { percent: 60, text: "60%", tone: "slowed" });
  assert.deepEqual(effectiveSpeedPercent({
    upgrades: { bombCapacity: 1, placedBombs: 0, flameRange: 1, speedLevel: 2 },
    hasted: true,
  }), { percent: 182, text: "182%", tone: "boosted" });
});

test("playerStatusBadge prioritizes disconnection, elimination, protection and active effects", () => {
  assert.deepEqual(playerStatusBadge({}, false), { code: "disconnected", label: "DISCONNECTED" });
  assert.deepEqual(playerStatusBadge({ eliminated: true, hasted: true }), { code: "eliminated", label: "ELIMINATED" });
  assert.deepEqual(playerStatusBadge({ protected: true, poisoned: true }), { code: "protected", label: "PROTECTED" });
  assert.deepEqual(playerStatusBadge({ hasted: true }), { code: "hasted", label: "SPRINT · +40% SPD" });
  assert.deepEqual(playerStatusBadge({ surging: true }), { code: "surging", label: "BLOWOUT · +2 RANGE" });
  assert.deepEqual(playerStatusBadge({ slowed: true }), { code: "slowed", label: "FROZEN · -40% SPD" });
  assert.deepEqual(playerStatusBadge({ poisoned: true }), { code: "poisoned", label: "POISON · -20% SPD" });
  assert.deepEqual(playerStatusBadge({}), { code: "active", label: "ACTIVE" });
});

test("every character appearance maps to its signature ability with a short HUD cue and HUD icons exist", () => {
  const appearances = ["walter", "jesse", "mike", "hank", "gus", "saul", "tuco", "skyler"] as const;
  const seen = new Set<string>();
  for (const appearance of appearances) {
    const ability = abilityForAppearance(appearance);
    assert.ok(ability.cue.trim().length > 0, `missing cue for ${ability.id}`);
    seen.add(ability.id);
  }
  assert.equal(seen.size, ABILITY_IDS.length);
  for (const id of ABILITY_IDS) assert.ok(ABILITIES[id].cue.trim().length > 0);
  for (const file of ["hud/bomb.svg", "hud/flame.svg", "hud/speed.svg",
    "powerups/fulminated_mercury.png", "powerups/bomb_capacity.png",
    "powerups/flame_range.png", "powerups/speed.png", "powerups/poison.png"]) {
    assert.ok(existsSync(new URL(`../../public/assets/${file}`, import.meta.url)), `missing asset ${file}`);
  }
});
