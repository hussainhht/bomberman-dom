import assert from "node:assert/strict";
import test from "node:test";
import {
  AuthoritativeMatchConsumer,
  type GameStartPayload,
  type GameUpdatePayload,
  type GameEndPayload,
} from "../../src/client/arena/match-consumer.js";
import { MatchCaptureSession } from "../../src/client/replay/capture.js";
import { replayStore } from "../../src/client/replay/store.js";
import { ReplayPlayer } from "../../src/client/replay/player.js";
import { authoritativeMatchSchema } from "../../src/client/replay/match-schema.js";
import { createReplayArenaView } from "../../src/client/replay/view.js";
import { MatchRecorder } from "../../src/client/replay/recorder.js";
import { readRecording } from "Rel3c";

function createMatchStartPayload(): GameStartPayload {
  return {
    rulesVersion: "draft-1",
    map: {
      settingId: "super_meth_lab",
      columns: 13,
      rows: 11,
      walls: [
        "#############",
        "#...........#",
        "#.###.###.###",
        "#...........#",
        "#.###.###.###",
        "#...........#",
        "#.###.###.###",
        "#...........#",
        "#.###.###.###",
        "#...........#",
        "#############",
      ],
      blocks: {
        "block-1": { x: 3, y: 1 },
        "block-2": { x: 5, y: 1 },
      },
    },
    state: {
      players: {
        "player-walter": {
          id: "player-walter",
          nickname: "Heisenberg",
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
          speedTilesPerSecond: 3.0,
          speedLevel: 0,
        },
        "player-jesse": {
          id: "player-jesse",
          nickname: "Jesse_Pinkman",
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
          speedTilesPerSecond: 3.0,
          speedLevel: 0,
        },
      },
      blocks: {
        "block-1": { x: 3, y: 1 },
        "block-2": { x: 5, y: 1 },
      },
    },
  };
}

test("capture stops applying updates after the framework reaches a limit", t => {
  const capture = new MatchCaptureSession();
  const payload = createMatchStartPayload();
  capture.startCapture("limited", 0, 0, 0, payload);
  const status = t.mock.method(MatchRecorder.prototype, "isRecording", () => false);
  assert.equal(capture.isRecording(), false);
  assert.equal(capture.recordUpdate(1, 3, 50, { state: payload.state }), false);
  status.mock.restore();
  const stored = capture.recordEnd(2, 6, 100, { state: { players: payload.state.players,
    outcome: { kind: "draw", winnerPlayerId: null, reason: "time_limit", endedAtMatchTimeMs: 100 } } });
  assert.ok(stored);
  assert.equal(readRecording(stored.recordingText).records.length, 1, "only the final action was admitted");
});

test("aborting capture releases logs without exporting and a new match has a fresh baseline", t => {
  replayStore.clearAll();
  const capture = new MatchCaptureSession();
  const payload = createMatchStartPayload();
  capture.startCapture("aborted", 0, 0, 0, payload);
  capture.recordUpdate(1, 3, 50, { state: payload.state });
  const stop = t.mock.method(MatchRecorder.prototype, "stop", () => { throw Error("abort must not export/import"); });
  capture.abortCapture();
  assert.equal(capture.isRecording(), false);
  assert.equal(replayStore.getActiveReplay(), null);
  stop.mock.restore();
  capture.startCapture("new-match", 0, 0, 0, payload);
  const stored = capture.recordEnd(1, 3, 50, { state: { players: payload.state.players,
    outcome: { kind: "draw", winnerPlayerId: null, reason: "time_limit", endedAtMatchTimeMs: 50 } } });
  assert.ok(stored);
  const log = readRecording(stored.recordingText);
  assert.equal(log.records.length, 1);
  const player = new ReplayPlayer({ storedReplay: stored, schema: authoritativeMatchSchema });
  assert.equal(player.getController()?.app.state.matchId, "new-match");
  player.dispose();
});

test("leaving an active match clears its capture", () => {
  const capture = new MatchCaptureSession();
  const consumer = new AuthoritativeMatchConsumer({ localPlayerId: "player-walter", captureSession: capture });
  consumer.applyGameStart("leaving", 0, 0, 0, createMatchStartPayload());
  assert.equal(capture.isRecording(), true);
  consumer.clear();
  assert.equal(capture.isRecording(), false);
});

test("a real capture limit retains the admitted endpoint time and resets cleanly for the next match", () => {
  const capture = new MatchCaptureSession({ maxActions: 2 });
  const payload = createMatchStartPayload();
  capture.startCapture("limit-time", 0, 0, 0, payload);
  assert.equal(capture.recordUpdate(1, 3, 50, { state: payload.state }), true);
  assert.equal(capture.recordUpdate(2, 6, 100, { state: payload.state }), true);
  assert.equal(capture.recordUpdate(3, 9, 150, { state: payload.state }), false);
  assert.equal(capture.isRecording(), false);
  assert.equal(capture.recordUpdate(4, 12, 200, { state: payload.state }), false);
  const stored = capture.recordEnd(5, 15, 250, { state: { players: payload.state.players,
    outcome: { kind: "draw", winnerPlayerId: null, reason: "time_limit", endedAtMatchTimeMs: 250 } } });
  assert.ok(stored);
  assert.equal(stored.completeness, "incomplete");
  assert.equal(stored.reason, "action-limit");
  assert.equal(stored.capturedDurationMs, 100);
  assert.equal(stored.totalMatchDurationMs, 250);
  assert.deepEqual(stored.matchTimes, [50, 100]);
  const replay = new ReplayPlayer({ storedReplay: stored, schema: authoritativeMatchSchema });
  replay.step(2);
  assert.equal(replay.getController()?.app.state.matchTimeMs, 100);
  assert.equal(replay.getController()?.app.state.outcome, null);
  replay.dispose();
  capture.startCapture("after-limit", 0, 0, 0, payload);
  assert.equal(capture.isRecording(), true);
  capture.abortCapture();
});

test("AuthoritativeMatchConsumer routes match lifecycle to MatchCaptureSession and creates complete replay", () => {
  replayStore.clearAll();
  const captureSession = new MatchCaptureSession();
  const consumer = new AuthoritativeMatchConsumer({
    localPlayerId: "player-walter",
    captureSession,
  });

  // 1. game:start
  consumer.applyGameStart("match-101", 0, 0, 0, createMatchStartPayload());
  assert.equal(captureSession.isRecording(), true);

  // 2. game:update 1 - Walter moves, places bomb
  const update1: GameUpdatePayload = {
    state: {
      players: {
        "player-walter": {
          id: "player-walter",
          nickname: "Heisenberg",
          characterId: "walter_white",
          appearance: "walter",
          x: 2.0,
          y: 1.5,
          facing: "right",
          lives: 3,
          eliminated: false,
          protectedUntilMs: 0,
          bombCapacity: 1,
          placedBombs: 1,
          flameRange: 1,
          speedTilesPerSecond: 3.0,
          speedLevel: 0,
        },
        "player-jesse": {
          id: "player-jesse",
          nickname: "Jesse_Pinkman",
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
          speedTilesPerSecond: 3.0,
          speedLevel: 0,
        },
      },
      bombs: {
        "bomb-1": {
          id: "bomb-1",
          ownerPlayerId: "player-walter",
          x: 1,
          y: 1,
          placedAtMs: 500,
          explodeAtMs: 3500,
          range: 1,
        },
      },
    },
  };
  consumer.applyGameUpdate("match-101", 1, 30, 500, update1);

  // 3. game:update 2 - Bomb detonates, flame destroys block-1, spawns speed pickup
  const update2: GameUpdatePayload = {
    state: {
      players: {
        "player-walter": {
          id: "player-walter",
          nickname: "Heisenberg",
          characterId: "walter_white",
          appearance: "walter",
          x: 2.5,
          y: 1.5,
          facing: "right",
          lives: 3,
          eliminated: false,
          protectedUntilMs: 0,
          bombCapacity: 1,
          placedBombs: 0,
          flameRange: 1,
          speedTilesPerSecond: 3.0,
          speedLevel: 0,
        },
        "player-jesse": {
          id: "player-jesse",
          nickname: "Jesse_Pinkman",
          characterId: "jesse_s1",
          appearance: "jesse",
          x: 11.5,
          y: 9.5,
          facing: "up",
          lives: 2,
          eliminated: false,
          protectedUntilMs: 4500,
          bombCapacity: 1,
          placedBombs: 0,
          flameRange: 1,
          speedTilesPerSecond: 3.0,
          speedLevel: 0,
        },
      },
      blocks: {
        "block-2": { x: 5, y: 1 },
      },
      flames: {
        "flame-1": {
          id: "flame-1",
          cells: [{ x: 1, y: 1 }, { x: 2, y: 1 }],
          startedAtMs: 3500,
          endsAtMs: 4000,
        },
      },
      powerups: {
        "pickup-1": {
          id: "pickup-1",
          x: 3,
          y: 1,
          kind: "speed",
        },
      },
    },
    transitions: [
      { kind: "detonation", matchTimeMs: 3500, bombId: "bomb-1" },
      { kind: "block_destroyed", matchTimeMs: 3500, blockId: "block-1" },
    ],
  };
  consumer.applyGameUpdate("match-101", 2, 210, 3500, update2);

  // 4. game:end - Jesse eliminated, Walter wins
  const endPayload: GameEndPayload = {
    state: {
      players: {
        "player-walter": {
          id: "player-walter",
          nickname: "Heisenberg",
          characterId: "walter_white",
          appearance: "walter",
          x: 3.0,
          y: 1.5,
          facing: "right",
          lives: 3,
          eliminated: false,
          protectedUntilMs: 0,
          bombCapacity: 1,
          placedBombs: 0,
          flameRange: 1,
          speedTilesPerSecond: 3.45,
          speedLevel: 1,
        },
        "player-jesse": {
          id: "player-jesse",
          nickname: "Jesse_Pinkman",
          characterId: "jesse_s1",
          appearance: "jesse",
          x: 11.5,
          y: 9.5,
          facing: "up",
          lives: 0,
          eliminated: true,
          protectedUntilMs: 0,
          bombCapacity: 1,
          placedBombs: 0,
          flameRange: 1,
          speedTilesPerSecond: 3.0,
          speedLevel: 0,
        },
      },
      blocks: {
        "block-2": { x: 5, y: 1 },
      },
      outcome: {
        kind: "winner",
        winnerPlayerId: "player-walter",
        reason: "last_player_standing",
        endedAtMatchTimeMs: 52000,
      },
    },
  };
  consumer.applyGameEnd("match-101", 3, 3120, 52000, endPayload);

  // Recording stopped and saved
  assert.equal(captureSession.isRecording(), false);
  const activeReplay = replayStore.getActiveReplay();
  assert.ok(activeReplay !== null);
  assert.equal(activeReplay.matchId, "match-101");
  assert.equal(activeReplay.completeness, "complete");
  assert.equal(activeReplay.reason, null);
  assert.equal(activeReplay.finalHeading, "Victory · Heisenberg");
  assert.equal(activeReplay.winnerName, "Heisenberg");
  assert.equal(activeReplay.capturedDurationMs, 52000);

  // 5. Reproduce the match offline using ReplayPlayer and createReplayArenaView
  const replayPlayer = new ReplayPlayer({
    storedReplay: activeReplay,
    schema: authoritativeMatchSchema,
    view: createReplayArenaView,
  });

  try {
    assert.equal(replayPlayer.getPlaybackStatus(), "ready");
    const controller = replayPlayer.getController();
    assert.ok(controller !== null);

    // Initial baseline check (time 0)
    assert.equal(controller.app.state.seq, 0);
    assert.equal(controller.app.state.matchTimeMs, 0);
    assert.equal(controller.app.state.players["player-walter"]?.x, 1.5);
    assert.equal(controller.app.state.players["player-jesse"]?.lives, 3);
    assert.equal(Object.keys(controller.app.state.bombs).length, 0);

    // Step 1: update 1 (Walter placed bomb)
    replayPlayer.step(1);
    assert.equal(controller.app.state.seq, 1);
    assert.equal(controller.app.state.matchTimeMs, 500);
    assert.equal(controller.app.state.players["player-walter"]?.x, 2.0);
    assert.ok(controller.app.state.bombs["bomb-1"]);

    // Step 2: update 2 (detonation, block destroyed, pickup spawned)
    replayPlayer.step(1);
    assert.equal(controller.app.state.seq, 2);
    assert.equal(controller.app.state.matchTimeMs, 3500);
    assert.equal(controller.app.state.players["player-jesse"]?.lives, 2);
    assert.ok(!controller.app.state.map.blocks["block-1"]);
    assert.ok(controller.app.state.powerups["pickup-1"]);

    // Step 3: game end
    replayPlayer.step(1);
    assert.equal(controller.app.state.seq, 3);
    assert.equal(controller.app.state.matchTimeMs, 52000);
    assert.equal(controller.app.state.players["player-jesse"]?.eliminated, true);
    assert.equal(controller.app.state.outcome?.kind, "winner");
    assert.equal(controller.app.state.outcome?.winnerPlayerId, "player-walter");
    assert.equal(replayPlayer.getPlaybackStatus(), "complete");

    // Restart check: resets to baseline cleanly
    replayPlayer.restart();
    assert.equal(replayPlayer.getPlaybackStatus(), "ready");
    const freshController = replayPlayer.getController();
    assert.ok(freshController !== null);
    assert.equal(freshController.app.state.seq, 0);
    assert.equal(freshController.app.state.matchTimeMs, 0);
    assert.equal(freshController.app.state.players["player-walter"]?.x, 1.5);
  } finally {
    replayPlayer.dispose();
  }
});

test("sequence gap marks replay capture incomplete with sequence-gap reason", () => {
  replayStore.clearAll();
  const previous = {
    matchId: "previous-complete", completeness: "complete" as const, reason: null,
    recordingText: "previous recording", capturedDurationMs: 100, totalMatchDurationMs: 100,
    protocolVersion: "1", frameworkVersion: "0.1.0", createdAt: 0,
  };
  replayStore.saveReplay(previous);
  const captureSession = new MatchCaptureSession();
  const consumer = new AuthoritativeMatchConsumer({
    localPlayerId: "player-walter",
    captureSession,
  });

  consumer.applyGameStart("match-gap", 0, 0, 0, createMatchStartPayload());

  // Sequence gap: skips seq 1, sends seq 2
  const updateGap: GameUpdatePayload = {
    state: {
      players: {
        "player-walter": {
          id: "player-walter",
          nickname: "Heisenberg",
          characterId: "walter_white",
          appearance: "walter",
          x: 2.0,
          y: 1.5,
          facing: "right",
          lives: 3,
          eliminated: false,
          protectedUntilMs: 0,
          bombCapacity: 1,
          placedBombs: 0,
          flameRange: 1,
          speedTilesPerSecond: 3.0,
          speedLevel: 0,
        },
      },
    },
  };
  consumer.applyGameUpdate("match-gap", 2, 120, 2000, updateGap);
  assert.equal(consumer.isCaptureIncomplete(), true);

  // End match
  const endPayload: GameEndPayload = {
    state: {
      players: {},
      outcome: {
        kind: "draw",
        winnerPlayerId: null,
        reason: "time_limit",
        endedAtMatchTimeMs: 300000,
      },
    },
  };
  consumer.applyGameEnd("match-gap", 3, 18000, 300000, endPayload);

  const stored = replayStore.getActiveReplay();
  assert.ok(stored !== null);
  assert.equal(stored.completeness, "incomplete");
  assert.equal(stored.reason, "sequence-gap");
  assert.equal(replayStore.getLatestCompleteReplay(), previous, "a gap must never transiently replace the previous complete replay");
});
