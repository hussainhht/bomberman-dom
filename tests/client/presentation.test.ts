import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import { combatEntityClass } from "../../src/client/arena/combat-fixture.js";
import type { FixtureEntity, FixturePlayer } from "../../src/client/arena/fixture.js";
import { createArtPreloader, MATCH_ART } from "../../src/client/arena/preload.js";
import { createSceneEventTracker } from "../../src/client/arena/scene-events.js";
import { createSoundPlayer } from "../../src/client/audio/sound.js";
import { invitedRoomCode, inviteLink, loadNickname, saveNickname } from "../../src/client/invite.js";
import { defaultSettings, loadPlayerSettings, savePlayerSettings } from "../../src/client/input/settings.js";

const player = (id: string, change: Partial<FixturePlayer> = {}) => ({
  id, kind: "player", name: id, lives: 3, upgrades: { bombCapacity: 1, flameRange: 1, speedLevel: 0, placedBombs: 0 }, ...change,
}) as FixturePlayer;
const at = (id: string, kind: "bomb" | "flame") => ({ id, kind, x: 0, y: 0 }) as FixtureEntity;

test("scene cues fire once per change and never for the first scene", () => {
  const tracker = createSceneEventTracker();
  const cues = (...entities: FixtureEntity[]) => [...tracker.update(entities, "me")].sort();
  assert.deepEqual(cues(player("me"), player("rival"), at("b1", "bomb")), [], "joining or resyncing is silent");
  assert.deepEqual(cues(player("me"), player("rival"), at("b1", "bomb"), at("b2", "bomb")), ["bomb"]);
  assert.deepEqual(cues(player("me"), player("rival"), at("b1", "bomb"), at("b2", "bomb")), []);
  assert.deepEqual(cues(player("me", { lives: 2 }), player("rival"), at("f1", "flame")), ["explosion", "hurt"]);
  assert.deepEqual(cues(player("me", { lives: 2 }), player("rival", { lives: 0, eliminated: true }), at("f1", "flame")), ["eliminated"]);
  assert.deepEqual(cues(player("me", { lives: 2, poisoned: true, upgrades: { bombCapacity: 2, flameRange: 1, speedLevel: 0, placedBombs: 0 } })), ["pickup", "poison"]);
  tracker.reset();
  assert.deepEqual(cues(player("me"), at("b9", "bomb")), []);
});

test("only the local player's own pickups are announced", () => {
  const tracker = createSceneEventTracker();
  tracker.update([player("me"), player("rival")], "me");
  assert.equal(tracker.update([player("me"), player("rival", { upgrades: { bombCapacity: 5, flameRange: 1, speedLevel: 0, placedBombs: 0 } })], "me").size, 0);
});

test("a bomb about to explode is marked for display", () => {
  assert.match(combatEntityClass({ kind: "bomb", urgent: true }), /\burgent\b/);
  assert.doesNotMatch(combatEntityClass({ kind: "bomb" }), /urgent/);
});

test("preloaded match art exists and is the art the stylesheets request", () => {
  const styles = ["src/client/arena", "src/client/screens"].flatMap(directory => readdirSync(directory)
    .filter(file => file.endsWith(".css")).map(file => readFileSync(`${directory}/${file}`, "utf8"))).join("\n");
  for (const url of Object.values(MATCH_ART).flat()) {
    assert.ok(existsSync(`public${url}`), `${url} exists`);
    assert.match(styles, new RegExp(`url\\(["']${url.replaceAll(".", "\\.")}["']\\)`), `${url} is used`);
  }
});

test("board effects stay cheap to repaint", () => {
  const css = readFileSync("src/client/arena/effects.css", "utf8");
  assert.doesNotMatch(css, /url\([^)]*\.svg/, "an SVG background is redrawn from its paths on every repaint");
  const cues = [...css.matchAll(/^\.(?:bomb|flame|warning|pickup|player|ability-effect|effect-)[^{]*\{[^}]*?animation: ([\w-]+)/gm)].map(match => match[1]!).filter(name => name !== "none");
  assert.deepEqual([...new Set(cues)].sort(), ["bomb-breathe", "effect-strip", "flame-flicker", "fuse-spark", "remote-blink", "warning-pulse"]);
  for (const name of cues) {
    const keyframes = css.split("\n").find(line => line.startsWith(`@keyframes ${name} `));
    assert.ok(keyframes, name);
    assert.doesNotMatch(keyframes, /transform|translate|scale|opacity|filter/, `${name} would lift the crates above it into their own layers`);
  }
});

test("each image is requested once and a failed one is retried", async () => {
  const requested: string[] = [];
  let failing = "/assets/effects/bomb.png";
  const preload = createArtPreloader(() => {
    let source = "";
    return {
      set src(url: string) { source = url; requested.push(url); },
      decode: () => source === failing ? Promise.reject(new Error("offline")) : Promise.resolve(),
    } as unknown as HTMLImageElement;
  });
  preload("desert_rv");
  assert.equal(requested.length, MATCH_ART.shared.length + MATCH_ART.desert_rv.length);
  await new Promise(resolve => setImmediate(resolve));
  requested.length = 0;
  failing = "";
  preload("desert_rv");
  assert.deepEqual(requested, ["/assets/effects/bomb.png"]);
});

test("invite links carry a valid room code and an address other people can open", () => {
  assert.equal(invitedRoomCode("?room=abcdef"), "ABCDEF");
  for (const bad of ["", "?room=", "?room=ABC", "?room=ABCDEFG", "?room=<b>xx</b>", "?room=ABCDE1"]) assert.equal(invitedRoomCode(bad), "", bad);
  assert.equal(inviteLink("http://localhost:3000", "http://192.168.1.20:3000", "ABCDEF"), "http://192.168.1.20:3000/?room=ABCDEF");
  assert.equal(inviteLink("http://localhost:3000", null, "ABCDEF"), "http://localhost:3000/?room=ABCDEF");
  assert.equal(inviteLink("https://play.example", "http://192.168.1.20:3000", "ABCDEF"), "https://play.example/?room=ABCDEF");
});

test("the nickname is remembered, and blocked storage never stops play", () => {
  const store = new Map<string, string>();
  const storage = { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => { store.set(key, value); } };
  assert.equal(loadNickname(storage), "");
  saveNickname("بدر", storage);
  assert.equal(loadNickname(storage), "بدر");
  const blocked = { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); } };
  assert.equal(loadNickname(blocked), "");
  assert.doesNotThrow(() => saveNickname("Walter", blocked));
});

test("settings saved before sound existed keep their other choices", () => {
  const store = new Map<string, string>();
  const storage = { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => { store.set(key, value); } };
  const settings = defaultSettings();
  assert.equal(settings.display.sound, true);
  savePlayerSettings({ ...settings, display: { ...settings.display, reducedMotion: true } }, storage);
  const [key, value] = [...store.entries()][0]!;
  const saved = JSON.parse(value);
  delete saved.settings.display.sound;
  storage.setItem(key, JSON.stringify(saved));
  assert.deepEqual(loadPlayerSettings(storage).display, { ...settings.display, reducedMotion: true });
});

test("sound stays silent without browser audio support", () => {
  const sound = createSoundPlayer(() => true);
  assert.doesNotThrow(() => { sound.play("bomb"); sound.dispose(); sound.play("win"); });
});
