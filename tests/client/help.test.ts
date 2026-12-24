import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import test from "node:test";
import { ABILITIES, abilityForCharacter } from "../../src/shared/abilities.js";
import { CHARACTER_IDS } from "../../src/shared/constants.js";

// Vite loads the style sheets; plain Node only needs them to resolve to nothing.
registerHooks({
  load: (url, context, next) => url.endsWith(".css") ? { format: "module", source: "", shortCircuit: true } : next(url, context),
});
const { HELP_CHARACTERS, HELP_POWER_UPS, HELP_STEPS, HELP_TOPICS, HELP_TOPIC_LABELS } =
  await import("../../src/client/screens/help.js");

const asset = (path: string) => new URL(`../../public/assets/${path}`, import.meta.url);

test("Help covers every topic once and labels it", () => {
  assert.deepEqual([...HELP_TOPICS], ["play", "controls", "modes", "characters", "powerups", "winning"]);
  assert.deepEqual(Object.keys(HELP_TOPIC_LABELS), [...HELP_TOPICS]);
});

test("every character has a help entry with the numbers from ABILITIES", () => {
  assert.deepEqual(HELP_CHARACTERS.map(entry => entry.characterId), [...CHARACTER_IDS]);
  for (const entry of HELP_CHARACTERS) {
    const ability = abilityForCharacter(entry.characterId);
    assert.equal(entry.ability, ABILITIES[ability.id]);
    assert.equal(ability.characterId, entry.characterId);
    const facts = Object.fromEntries(entry.facts);
    assert.equal(facts.Cooldown, `${ability.cooldownMs / 1000} s`);
    assert.equal(facts.Lasts, ability.durationMs > 0 ? `${ability.durationMs / 1000} s` : undefined);
    assert.equal(facts.Uses, ability.maxUses === null ? undefined : `${ability.maxUses} per match`);
  }
});

test("Help refers to no unknown icon or picture", () => {
  for (const { ability } of HELP_CHARACTERS) {
    assert.equal(ability.icon, `abilities/${ability.id}.svg`);
    assert.ok(existsSync(asset(ability.icon)), `missing icon for ${ability.id}`);
  }
  const pictures = [...HELP_POWER_UPS.map(pickup => pickup.image),
    ...HELP_STEPS.flatMap(step => step.scene.flatMap(sprite => "image" in sprite ? [sprite.image] : []))];
  for (const picture of pictures) assert.ok(existsSync(asset(picture)), picture);
});
