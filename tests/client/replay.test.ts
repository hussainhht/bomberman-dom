import assert from "node:assert/strict";
import test from "node:test";
import { createApp, createActionSchema, type ActionSchema } from "Rel3c";
import { MatchRecorder } from "../../src/client/replay/recorder.js";
import { ReplayPlayer } from "../../src/client/replay/player.js";
import { replayStore } from "../../src/client/replay/store.js";
import { RECORDING_POLICY, type StoredReplay } from "../../src/client/replay/types.js";

interface TestState {
  tick: number;
  score: number;
  history: string[];
}

function makeTestSchema() {
  return createActionSchema<TestState>({ version: "test/1" })(({ action }) => ({
    step: action(draft => {
      draft.tick += 1;
      draft.score += 10;
      draft.history.push(`tick-${draft.tick}`);
    }),
    custom: action((val: unknown): val is string => typeof val === "string", (draft, val) => {
      draft.history.push(val);
    }),
  }));
}

type TestSchema = ReturnType<typeof makeTestSchema>;

function makeTestApp() {
  const schema: TestSchema = makeTestSchema();
  const app = createApp({
    schema,
    initialState: { tick: 0, score: 0, history: [] },
  });
  return { app, schema };
}

test("MatchRecorder captures session actions and exports valid canonical recording", () => {
  const { app, schema } = makeTestApp();
  replayStore.clearAll();
  try {
    const recorder = new MatchRecorder(app, { matchId: "match-1" });
    assert.equal(recorder.isRecording(), false);
    recorder.start();
    assert.equal(recorder.isRecording(), true);

    app.actions.step();
    app.actions.step();
    app.actions.custom("bomb-placed");

    const replay = recorder.stop({
      hasFinal: true,
      durationMs: 120_000,
      finalHeading: "Winner",
      winnerName: "Walter",
    });

    assert.ok(replay !== null);
    assert.equal(replay.matchId, "match-1");
    assert.equal(replay.completeness, "complete");
    assert.equal(replay.reason, null);
    assert.equal(replay.finalHeading, "Winner");
    assert.equal(replay.winnerName, "Walter");
    assert.equal(replay.capturedDurationMs, 120_000);
    assert.ok(replay.recordingText.length > 0);

    // Verify stored in replayStore
    assert.equal(replayStore.getLatestCompleteReplay(), replay);
    assert.equal(replayStore.getAvailability().available, true);
    assert.equal(replayStore.getAvailability().isPartial, false);
  } finally {
    app.dispose();
  }
});

test("MatchRecorder marks incomplete on missing final or limit reached", () => {
  const { app, schema } = makeTestApp();
  replayStore.clearAll();
  try {
    // 1. Missing final outcome
    const recorder1 = new MatchRecorder(app, { matchId: "match-missing-final" });
    recorder1.start();
    app.actions.step();
    const replay1 = recorder1.stop({
      hasFinal: false,
      durationMs: 60_000,
    });
    assert.ok(replay1 !== null);
    assert.equal(replay1.completeness, "incomplete");
    assert.equal(replay1.reason, "missing-final");

    // 2. Action limit reached
    const recorder2 = new MatchRecorder(app, {
      matchId: "match-limited",
      policy: { maxActions: 2 },
    });
    recorder2.start();
    app.actions.step();
    app.actions.step();
    app.actions.step(); // will exceed limit
    assert.equal(recorder2.isRecording(), false);
    const replay2 = recorder2.stop({
      hasFinal: true,
      durationMs: 180_000,
    });
    assert.ok(replay2 !== null);
    assert.equal(replay2.completeness, "incomplete");
    assert.equal(replay2.reason, "action-limit");
  } finally {
    app.dispose();
  }
});

test("replayStore retains latest complete replay and handles partial captures without overwriting complete ones", () => {
  replayStore.clearAll();

  assert.equal(replayStore.getAvailability().available, false);
  assert.equal(replayStore.getAvailability().reason, "missing-start");

  const complete1: StoredReplay = {
    matchId: "match-c1",
    completeness: "complete",
    reason: null,
    recordingText: "{}",
    capturedDurationMs: 300_000,
    totalMatchDurationMs: 300_000,
    protocolVersion: "1.0",
    frameworkVersion: "0.1.0",
    createdAt: 1000,
  };

  replayStore.saveReplay(complete1);
  assert.equal(replayStore.getLatestCompleteReplay()?.matchId, "match-c1");
  assert.equal(replayStore.getActiveReplay()?.matchId, "match-c1");
  assert.equal(replayStore.getAvailability().isPartial, false);

  // A new partial capture should not replace the complete recording
  const partial: StoredReplay = {
    matchId: "match-p1",
    completeness: "incomplete",
    reason: "action-limit",
    recordingText: "{}",
    capturedDurationMs: 150_000,
    totalMatchDurationMs: 300_000,
    protocolVersion: "1.0",
    frameworkVersion: "0.1.0",
    createdAt: 2000,
  };

  replayStore.saveReplay(partial);
  assert.equal(replayStore.getCurrentPartialReplay()?.matchId, "match-p1");
  assert.equal(replayStore.getLatestCompleteReplay()?.matchId, "match-c1");
  assert.equal(replayStore.getActiveReplay()?.matchId, "match-p1");
  assert.equal(replayStore.getAvailability().isPartial, true);

  // Clear partial restores availability of the previous complete match
  replayStore.clearCurrentPartial();
  assert.equal(replayStore.getCurrentPartialReplay(), null);
  assert.equal(replayStore.getActiveReplay()?.matchId, "match-c1");
  assert.equal(replayStore.getAvailability().isPartial, false);

  // A new complete match replaces the old complete match
  const complete2: StoredReplay = {
    matchId: "match-c2",
    completeness: "complete",
    reason: null,
    recordingText: "{}",
    capturedDurationMs: 250_000,
    totalMatchDurationMs: 250_000,
    protocolVersion: "1.0",
    frameworkVersion: "0.1.0",
    createdAt: 3000,
  };
  replayStore.saveReplay(complete2);
  assert.equal(replayStore.getLatestCompleteReplay()?.matchId, "match-c2");
});

test("ReplayPlayer steps, pauses, restarts, and finishes offline match reproduction", () => {
  const { app, schema } = makeTestApp();
  replayStore.clearAll();
  let replay: StoredReplay | null = null;
  try {
    const recorder = new MatchRecorder(app, { matchId: "match-offline" });
    recorder.start();
    app.actions.step();
    app.actions.step();
    app.actions.custom("end-of-round");
    replay = recorder.stop({
      hasFinal: true,
      durationMs: 50_000,
      finalHeading: "Winner",
      winnerName: "Walter",
    });
  } finally {
    app.dispose();
  }

  assert.ok(replay !== null);

  // Now create the ReplayPlayer offline
  const player = new ReplayPlayer({
    storedReplay: replay,
    schema,
  });

  try {
    assert.equal(player.getPlaybackStatus(), "ready");
    const controller = player.getController();
    assert.ok(controller !== null);
    assert.equal(controller.app.state.tick, 0);

    // Step 1
    player.step(1);
    assert.equal(controller.app.state.tick, 1);
    assert.equal(controller.app.state.score, 10);

    // Step 2
    player.step(1);
    assert.equal(controller.app.state.tick, 2);
    assert.equal(controller.app.state.score, 20);

    // Step 3
    player.step(1);
    assert.equal(controller.app.state.history.includes("end-of-round"), true);
    assert.equal(player.getPlaybackStatus(), "complete");

    // Restart
    player.restart();
    assert.equal(player.getPlaybackStatus(), "ready");
    assert.equal(player.getController()?.app.state.tick, 0);

    // Play all remaining
    player.step(3);
    assert.equal(player.getPlaybackStatus(), "complete");
  } finally {
    player.dispose();
    assert.equal(player.getPlaybackStatus(), "disposed");
  }
});

test("ReplayPlayer detects incompatible recordings gracefully without crashing", () => {
  const corruptReplay: StoredReplay = {
    matchId: "bad-match",
    completeness: "complete",
    reason: null,
    recordingText: "invalid json recording text",
    matchTimes: [],
    capturedDurationMs: 0,
    totalMatchDurationMs: 0,
    protocolVersion: "1.0",
    frameworkVersion: "0.1.0",
    createdAt: 0,
  };

  const player = new ReplayPlayer({
    storedReplay: corruptReplay,
  });

  assert.equal(player.getPlaybackStatus(), "diverged");
  assert.ok(player.getLastError() !== null);
  player.dispose();
});

test("playback follows match timestamps, equal-time order, pause/resume and restart", t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const schema = createActionSchema<{ matchTimeMs: number; x: number }>({ version: "paced/1" })(({ action }) => ({
    confirmed: action((value: unknown): value is { matchTimeMs: number; x: number } => typeof value === "object" && value !== null,
      (draft, value) => { draft.matchTimeMs = value.matchTimeMs; draft.x = value.x; }),
  }));
  const app = createApp({ schema, initialState: { matchTimeMs: 0, x: 0 } });
  const recorder = new MatchRecorder(app, { matchId: "paced" });
  recorder.start();
  app.actions.confirmed({ matchTimeMs: 50, x: 1 });
  app.actions.confirmed({ matchTimeMs: 50, x: 2 });
  app.actions.confirmed({ matchTimeMs: 500, x: 3 });
  for (let x = 4; x <= 23; x++) app.actions.confirmed({ matchTimeMs: 500, x });
  const stored = recorder.stop({ hasFinal: true, durationMs: 500 });
  app.dispose();
  assert.ok(stored);
  assert.deepEqual(stored.matchTimes?.slice(0, 3), [50, 50, 500]);
  assert.ok(Object.isFrozen(stored.matchTimes));
  let now = 0;
  const player = new ReplayPlayer({ storedReplay: stored, schema, now: () => now, stepIntervalMs: 10 });
  try {
    player.play();
    now = 49; t.mock.timers.tick(10);
    assert.equal(player.getController()?.app.state.x, 0);
    now = 50; t.mock.timers.tick(10);
    assert.equal(player.getController()?.app.state.x, 2);
    assert.equal(player.getController()?.status.position, 2);
    player.pause();
    now = 1000; t.mock.timers.tick(1000);
    assert.equal(player.getController()?.app.state.x, 2);
    player.play();
    now = 1449; t.mock.timers.tick(10);
    assert.equal(player.getPlaybackStatus(), "playing");
    now = 1450; t.mock.timers.tick(10);
    assert.equal(player.getPlaybackStatus(), "playing");
    assert.equal(player.getController()?.app.state.x, 10, "catch-up is bounded to eight roots per frame");
    t.mock.timers.tick(10);
    assert.equal(player.getController()?.app.state.x, 18);
    t.mock.timers.tick(10);
    assert.equal(player.getPlaybackStatus(), "complete");
    assert.equal(player.getController()?.app.state.x, 23);
    player.restart();
    assert.equal(player.getController()?.app.state.x, 0);
    player.play(); player.dispose();
    now = 5000; t.mock.timers.tick(100);
    assert.equal(player.getPlaybackStatus(), "disposed");
  } finally { player.dispose(); }

  // Older recordings do not have the timing metadata and still play in order.
  const { matchTimes: _savedTimes, ...legacyReplay } = stored;
  const legacy = new ReplayPlayer({ storedReplay: legacyReplay, schema, now: () => now, stepIntervalMs: 10 });
  try {
    now = 0;
    legacy.play();
    now = 49; t.mock.timers.tick(10);
    assert.equal(legacy.getController()?.status.position, 0);
    now = 50; t.mock.timers.tick(10);
    assert.equal(legacy.getController()?.status.position, 2);
  } finally { legacy.dispose(); }
});
