import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

/** Every module that running `npm start` really loads. Type-only imports disappear. */
async function loadedFrom(entry: URL, seen = new Set<string>()): Promise<Set<string>> {
  const path = entry.href.split("/src/")[1]!;
  if (seen.has(path)) return seen;
  seen.add(path);
  const source = await readFile(entry, "utf8");
  for (const [, clause, target] of source.matchAll(/^(?:import|export)\s([^;"]*?)from\s*"(\.[^"]+)";/gm)) {
    const names = clause!.replace(/^\s*\{|\}\s*$/g, "").split(",").map(name => name.trim()).filter(Boolean);
    if (clause!.startsWith("type ") || names.every(name => name.startsWith("type "))) continue;
    await loadedFrom(new URL(target!.replace(/\.js$/, ".ts"), entry), seen);
  }
  return seen;
}

test("the running server loads none of the older room and match modules", async () => {
  const files = await loadedFrom(new URL("../../src/server/main.ts", import.meta.url));
  for (const live of ["application", "http/app", "http/frontend", "realtime/transport", "orchestrator", "lobby-movement"]) {
    assert.ok(files.has(`server/${live}.ts`), live);
  }
  assert.ok(files.has("game/match.ts"));
  for (const older of ["websocket", "rooms", "connections", "matches", "movement-match", "rule-session", "authoritative-delivery", "lobby-preview"]) {
    assert.ok(!files.has(`server/${older}.ts`), older);
  }
});
