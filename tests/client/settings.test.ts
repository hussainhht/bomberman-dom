import assert from "node:assert/strict";
import test from "node:test";
import { gameplayKey } from "../../src/client/input/controller.js";
import {
  defaultSettings, gameplayKeyMap, loadPlayerSettings, matchesChatKey, movementHint, savePlayerSettings, tryRebind,
} from "../../src/client/input/settings.js";

test("default settings retain both movement keys, the bomb key, and the chat shortcut", () => {
  const settings = defaultSettings();
  const keys = gameplayKeyMap(settings);
  assert.equal(movementHint(settings), "WASD / ↑↓←→");
  assert.equal(gameplayKey({ code: "KeyW", key: "z", location: 0 }, keys)?.intention, "up");
  assert.equal(gameplayKey({ code: "ArrowDown", key: "ArrowDown", location: 0 }, keys)?.intention, "down");
  assert.equal(gameplayKey({ code: "Space", key: " ", location: 0 }, keys)?.intention, "bomb");
  assert.equal(matchesChatKey({ code: "KeyT", key: "y" }, settings), true);
  assert.equal(matchesChatKey({ code: "KeyY", key: "t" }, settings), false);
  assert.equal(matchesChatKey({ code: "Unidentified", key: "T" }, settings), true);
  const sharedKeyboardKeys = gameplayKeyMap(settings, true);
  assert.equal(gameplayKey({ code: "ArrowDown", key: "ArrowDown", location: 0 }, sharedKeyboardKeys), null);
});

test("rebinding rejects conflicts and reserved keys and adds the new physical key and fallback", () => {
  const settings = defaultSettings();
  const slot = { action: "up", index: 1 } as const;
  assert.deepEqual(tryRebind(settings, slot, { code: "KeyD", key: "d" }), { error: "D is already assigned to Move Right." });
  assert.ok("error" in tryRebind(settings, slot, { code: "Escape", key: "Escape" }));
  assert.ok("error" in tryRebind(settings, slot, { code: "ArrowDown", key: "ArrowDown" }, true));

  const result = tryRebind(settings, slot, { code: "KeyI", key: "i" });
  assert.ok("settings" in result);
  assert.deepEqual(settings.bindings.up, ["KeyW", "ArrowUp"]);
  assert.deepEqual(result.settings.bindings.up, ["KeyW", "KeyI"]);
  const keys = gameplayKeyMap(result.settings);
  assert.equal(gameplayKey({ code: "KeyI", key: "x", location: 0 }, keys)?.intention, "up");
  assert.equal(gameplayKey({ code: "Unidentified", key: "I", location: 0 }, keys)?.intention, "up");
  assert.equal(gameplayKey({ code: "ArrowUp", key: "ArrowUp", location: 0 }, keys), null);
});

test("settings reload from versioned storage and recover from malformed or conflicting data", () => {
  const store = new Map<string, string>();
  const storage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => { store.set(key, value); },
  };
  const result = tryRebind(defaultSettings(), { action: "chat", index: 0 }, { code: "KeyY", key: "y" });
  assert.ok("settings" in result);
  const settings = { ...result.settings, display: { ...result.settings.display, reducedMotion: true } };
  savePlayerSettings(settings, storage);
  assert.deepEqual(loadPlayerSettings(storage), settings);
  const key = [...store.keys()][0]!;
  storage.setItem(key, JSON.stringify({ version: 0, settings }));
  assert.deepEqual(loadPlayerSettings(storage), defaultSettings());
  storage.setItem(key, "{invalid json");
  assert.deepEqual(loadPlayerSettings(storage), defaultSettings());
  storage.setItem(key, JSON.stringify({ version: 1, settings: { ...settings, bindings: { ...settings.bindings, chat: ["KeyD"] } } }));
  assert.deepEqual(loadPlayerSettings(storage), defaultSettings());
  assert.deepEqual(loadPlayerSettings({ getItem: () => { throw new Error("Unavailable"); } }), defaultSettings());
});
