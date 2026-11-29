// Time the public replay path on an exported recording from browser.mjs.
// Usage: node --expose-gc --import tsx scripts/perf/replay-open.ts <run-directory> [runs] [before-player.ts]
// Use --worker as the third argument to measure the current worker handler.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { readRecording } from "Rel3c";
import { ReplayPlayer } from "../../src/client/replay/player.js";
import { authoritativeMatchSchema } from "../../src/client/replay/match-schema.js";
import { readMatchTimes } from "../../src/client/replay/match-times.js";
import type { StoredReplay } from "../../src/client/replay/types.js";
import { createPlaybackWorkerHandler } from "../../src/client/replay/playback-worker.js";
import type { PlaybackResponse } from "../../src/client/replay/playback-protocol.js";

const [directory, repeats = "3", beforeFile] = process.argv.slice(2);
assert.ok(directory, "Pass a browser run directory containing recording.txt and replay-metadata.json");
const runs = Number(repeats);
assert.ok(Number.isSafeInteger(runs) && runs > 0);
const workerProbe = beforeFile === "--worker";
const BeforePlayer: typeof ReplayPlayer | null = beforeFile && !workerProbe
  ? (await import(pathToFileURL(resolve(beforeFile)).href)).ReplayPlayer : null;
const recordingText = await readFile(resolve(directory, "recording.txt"), "utf8");
const metadata = JSON.parse(await readFile(resolve(directory, "replay-metadata.json"), "utf8"));
const schema = authoritativeMatchSchema;
const validate = () => readRecording(recordingText, { schemaVersion: schema.version });

if (workerProbe) {
  const source = new Blob([recordingText]);
  assert.ok(Array.isArray(metadata.matchTimes));
  for (let run = 1; run <= runs; run++) {
    global.gc?.();
    const messages: PlaybackResponse[] = [];
    const handle = createPlaybackWorkerHandler(response => messages.push(response));
    const identity = { version: 1, matchId: metadata.matchId, generation: 1 } as const;
    const openStarted = performance.now();
    await handle({ ...identity, kind: "open", recording: source,
      matchTimes: metadata.matchTimes, durationMs: metadata.capturedDurationMs });
    const openMs = performance.now() - openStarted;
    const prepared = messages.at(-1);
    assert.ok(prepared?.kind === "ready");
    await handle({ ...identity, kind: "advance", from: 0, count: 1 });
    assert.equal(messages.at(-1)?.kind, "frames");
    const restartStarted = performance.now();
    await handle({ ...identity, generation: 2, kind: "restart" });
    const restartMs = performance.now() - restartStarted;
    const restarted = messages.at(-1);
    assert.ok(restarted?.kind === "ready" && restarted.usedVerifiedPrefix);
    assert.equal(restarted.baseline.matchTimeMs, 0);
    console.log(JSON.stringify({ node: process.version, run, bytes: source.size, openMs,
      controllerMs: prepared.controllerMs, restartMs, usedVerifiedPrefix: restarted.usedVerifiedPrefix }));
  }
  process.exit(0);
}

function readTimeline() {
  const preflightStart = performance.now();
  const recording = validate();
  const timelineStart = performance.now();
  return { matchTimes: readMatchTimes(recording), importMs: timelineStart - preflightStart,
    timelineMs: performance.now() - timelineStart };
}
const { matchTimes, importMs, timelineMs } = readTimeline();
assert.ok(matchTimes?.length);
console.log(JSON.stringify({ node: process.version, bytes: Buffer.byteLength(recordingText), roots: matchTimes.length,
  importMs, timelineMs, before: BeforePlayer ? "exact source" : "original double-import sequence" }));

for (let run = 0; run < runs; run++) {
  for (const mode of run % 2 === 0 ? ["before", "cached"] : ["cached", "before"]) {
    global.gc?.();
    const storedReplay: StoredReplay = { ...metadata, recordingText, matchTimes };
    const Player = mode === "before" && BeforePlayer ? BeforePlayer : ReplayPlayer;
    const measureLegacyImport = mode === "before" && !BeforePlayer;
    const openStart = performance.now();
    if (measureLegacyImport) readMatchTimes(validate());
    const player = new Player({ storedReplay, schema });
    const openMs = performance.now() - openStart;
    try {
      assert.equal(player.getReplayStatus()?.total, matchTimes.length);
      assert.equal(player.step(1), "ready");
      const restartStart = performance.now();
      if (measureLegacyImport) readMatchTimes(validate());
      assert.equal(player.restart(), "ready");
      const restartMs = performance.now() - restartStart;
      assert.equal(player.getReplayStatus()?.position, 0);
      console.log(JSON.stringify({ mode, run: run + 1, openMs, restartMs }));
    } finally {
      player.dispose();
    }
  }
}
