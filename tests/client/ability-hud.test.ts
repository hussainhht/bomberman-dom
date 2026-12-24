import assert from "node:assert/strict";
import test from "node:test";
import { readAbilityHud, sameAbilityHud } from "../../src/client/arena/ability-hud.js";
import { createInputController, gameplayKey, type KeyTransition } from "../../src/client/input/controller.js";
import { defaultSettings, gameplayKeyMap, loadPlayerSettings, savePlayerSettings } from "../../src/client/input/settings.js";
import { initialAbilityState } from "../../src/game/abilities.js";
import type { PlayerAbilityState } from "../../src/shared/abilities.js";

const player = (ability: Partial<PlayerAbilityState> = {}, over: { eliminated?: boolean; lives?: number } = {}, characterId = "saul_goodman") =>
  ({ characterId, eliminated: false, lives: 3, ability: { ...initialAbilityState(characterId), ...ability }, ...over });

test("Classic has nothing to show", () => {
  assert.equal(readAbilityHud({ characterId: "mike", eliminated: false, lives: 3 }, 0), null);
  assert.equal(readAbilityHud(undefined, 0), null);
});

test("the button follows the server's timers through every phase", () => {
  const at = (ms: number, ability: Partial<PlayerAbilityState> = {}, over = {}, who?: string) => readAbilityHud(player(ability, over, who), ms)!;
  assert.deepEqual([at(0).phase, at(0).seconds], ["cooling", 3]);
  assert.deepEqual([at(2_001).phase, at(2_001).seconds], ["cooling", 1]);
  assert.equal(at(3_000).phase, "ready");
  assert.equal(at(9_000, { usesLeft: 0 }).phase, "spent");
  assert.equal(at(5_000, { hasteUntilMs: 5_500, readyAtMs: 15_000 }, {}, "jesse_s1").phase, "active");
  assert.equal(at(5_000, { armedBombId: "bomb_1", readyAtMs: 15_000 }, {}, "walter_white").phase, "armed");
  assert.equal(at(5_000, {}, { eliminated: true }).phase, "out");
  assert.equal(at(5_000, {}, { lives: 0 }).phase, "out");
});

test("only a visible change redraws the button", () => {
  const a = readAbilityHud(player(), 1_100)!, b = readAbilityHud(player(), 1_116)!, c = readAbilityHud(player(), 2_100)!;
  assert.notEqual(a.elapsedMs, b.elapsedMs);
  assert.ok(sameAbilityHud(a, b));
  assert.ok(!sameAbilityHud(a, c));
  assert.ok(!sameAbilityHud(a, null));
});

test("the ability key defaults to E and never takes a key somebody already uses", () => {
  const settings = defaultSettings();
  assert.equal(gameplayKey({ code: "KeyE", key: "e", location: 0 }, gameplayKeyMap(settings))?.intention, "ability");
  const store = new Map<string, string>();
  const storage = { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => { store.set(key, value); } };
  savePlayerSettings({ ...settings, bindings: { ...settings.bindings, bomb: ["KeyE"] as never } }, storage);
  const key = [...store.keys()][0]!;
  const saved = JSON.parse(store.get(key)!) as { settings: { bindings: Record<string, unknown> } };
  delete saved.settings.bindings.ability; // As saved before abilities existed.
  store.set(key, JSON.stringify(saved));
  const loaded = loadPlayerSettings(storage);
  assert.deepEqual(loaded.bindings.bomb, ["KeyE"], "the player's own choice survives");
  assert.deepEqual(loaded.bindings.ability, ["KeyQ"]);
});

test("one press sends one ability command, holding sends no more, and Classic ignores it", () => {
  const press = (over: Partial<KeyTransition> = {}): KeyTransition => ({
    type: "keydown", code: "KeyE", key: "e", location: 0, repeat: false, isComposing: false, altKey: false, ctrlKey: false, metaKey: false, ...over,
  });
  const run = (withAbility: boolean) => {
    let sent = 0;
    const input = createInputController({
      scheduler: { after: () => () => {} }, onStatus: () => {},
      destination: { contextId: "m", combat: true, usable: () => true,
        commands: { move() {}, bomb() {}, ...(withAbility ? { ability() { sent++; } } : {}) } },
    });
    input.setFocused(true);
    input.handle(press(), false);
    input.handle(press({ repeat: true }), false);
    input.handle(press({ type: "keyup" }), false);
    input.handle(press(), false);
    input.dispose?.();
    return sent;
  };
  assert.equal(run(true), 2);
  assert.equal(run(false), 0);
});
