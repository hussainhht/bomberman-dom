import assert from "node:assert/strict";
import test from "node:test";
import { AuthoritativeMatchConsumer } from "../../src/client/arena/match-consumer.js";
import type { GameStartPayload, GameUpdatePayload, GameEndPayload } from "../../src/shared/protocol/match.js";
import { MatchCaptureSession } from "../../src/client/replay/capture.js";
import { replayStore } from "../../src/client/replay/store.js";
import { ReplayPlayer } from "../../src/client/replay/player.js";
import { authoritativeMatchSchema } from "../../src/client/replay/match-schema.js";
import { createReplayArenaView } from "../../src/client/replay/view.js";
import { MatchRecorder } from "../../src/client/replay/recorder.js";
import { createCaptureWorkerHandler } from "../../src/client/replay/capture-worker.js";
import type { CaptureRequest, CaptureResponse } from "../../src/client/replay/capture-protocol.js";
import type { ReplayReadiness, StoredReplay } from "../../src/client/replay/types.js";
import { WorkerMatchCapture } from "../../src/client/replay/worker-capture.js";
import { createPlaybackWorkerHandler } from "../../src/client/replay/playback-worker.js";
import type { PlaybackResponse } from "../../src/client/replay/playback-protocol.js";
import { readRecording, type RecordingOptions } from "Rel3c";
import {
  clearMatchMovement, createMatch, getMatchSnapshot, standInForPlayer, stepMatch, type MatchInput, type MatchState,
} from "../../src/game/match.js";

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
  assert.ok(activeReplay && "recordingText" in activeReplay);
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

class CaptureWorkerStub {
  onmessage: Worker["onmessage"] = null;
  onerror: Worker["onerror"] = null;
  onmessageerror: Worker["onmessageerror"] = null;
  readonly requests: CaptureRequest[] = [];
  readonly replies: CaptureResponse[] = [];
  terminationCount = 0;
  closeCount = 0;
  private readonly handle: (message: CaptureRequest) => void;

  constructor(policy?: Partial<RecordingOptions>) {
    this.handle = createCaptureWorkerHandler(message => this.replies.push(structuredClone(message)),
      () => { this.closeCount++; }, policy);
  }

  postMessage(message: CaptureRequest): void { this.requests.push(structuredClone(message)); }
  terminate(): void { this.terminationCount++; this.requests.length = 0; }

  process(): void {
    for (const message of this.requests.splice(0)) this.handle(message);
  }

  deliver(): void {
    for (const data of this.replies.splice(0)) {
      this.onmessage?.call(this as unknown as Worker, new MessageEvent("message", { data }));
    }
  }
}

const priorReplay: StoredReplay = {
  matchId: "previous", completeness: "complete", reason: null, recordingText: "previous", createdAt: 0,
  capturedDurationMs: 50, totalMatchDurationMs: 50, protocolVersion: "draft-1", frameworkVersion: "0.1.0",
};

function drawPayload(start: GameStartPayload, time: number): GameEndPayload {
  return {
    state: { ...start.state, outcome: { kind: "draw", winnerPlayerId: null, reason: "time_limit", endedAtMatchTimeMs: time } },
  };
}

function makePlaybackRecording(updates: number): StoredReplay {
  const capture = new MatchCaptureSession(undefined, { retain: false });
  const start = createMatchStartPayload();
  capture.startCapture("playback-match", 1, 0, 0, start);
  for (let index = 1; index <= updates; index++) {
    capture.recordUpdate(index + 1, index * 3, index * 50, { state: start.state });
  }
  const replay = capture.recordEnd(updates + 2, updates * 3, updates * 50, drawPayload(start, updates * 50));
  assert.ok(replay);
  return replay;
}

async function replayMatchPublications(start: MatchState, updates: MatchState[], end: MatchState) {
  const identity = { version: 1, matchId: start.matchId, generation: 1 } as const;
  const captureReplies: CaptureResponse[] = [];
  const capture = createCaptureWorkerHandler(reply => captureReplies.push(reply), () => {});
  capture({ ...identity, kind: "start", seq: 1, tick: start.tick, matchTimeMs: start.matchTimeMs,
    payload: { rulesVersion: "draft-1", map: start.map, state: getMatchSnapshot(start) } });
  for (const [index, state] of updates.entries()) {
    capture({ ...identity, kind: "update", seq: index + 2, tick: state.tick, matchTimeMs: state.matchTimeMs,
      payload: { state: getMatchSnapshot(state) } });
  }
  assert.ok(end.outcome);
  capture({ ...identity, kind: "finalize", seq: updates.length + 2, tick: end.tick, matchTimeMs: end.matchTimeMs,
    payload: { state: { ...getMatchSnapshot(end), outcome: end.outcome } } });
  const complete = captureReplies.at(-1);
  assert.ok(complete?.kind === "completed", JSON.stringify(captureReplies.map(reply => reply.kind)));

  const playbackReplies: PlaybackResponse[] = [];
  const playback = createPlaybackWorkerHandler(reply => playbackReplies.push(reply));
  const { recordingBlob, matchTimes, capturedDurationMs } = complete.replay;
  await playback({ ...identity, kind: "open", recording: recordingBlob, matchTimes, durationMs: capturedDurationMs });
  const ready = playbackReplies.at(-1);
  assert.ok(ready?.kind === "ready");
  const expected = [...updates, end];
  await playback({ ...identity, kind: "advance", from: 0, count: expected.length });
  const batch = playbackReplies.at(-1);
  assert.ok(batch?.kind === "frames");
  const frames = [ready.baseline, ...batch.frames];
  assert.equal(frames.length, expected.length + 1);
  for (const [index, state] of [start, ...expected].entries()) {
    const frame = frames[index]!;
    assert.equal(frame.seq, index + 1);
    assert.equal(frame.tick, state.tick);
    assert.equal(frame.matchTimeMs, state.matchTimeMs);
    assert.deepEqual(JSON.parse(JSON.stringify(frame.players)), JSON.parse(JSON.stringify(getMatchSnapshot(state).players)));
    assert.deepEqual(frame.outcome, state.outcome);
  }
}

const withoutLives = (state: MatchState, ...ids: string[]): MatchState => ({ ...state, players: Object.fromEntries(
  Object.entries(state.players).map(([id, player]) => [id, ids.includes(id) ? { ...player, lives: 0, eliminated: true } : player])) });

test("capture and playback workers reproduce authoritative contact, blocking, release and elimination", async () => {
  const start = createMatch({ matchId: "recorded-contact", blockDensity: 0,
    roster: [{ id: "a", nickname: "Alpha" }, { id: "b", nickname: "Bravo" }, { id: "c", nickname: "Charlie" }] });
  Object.assign(start.players.a!, { x: 2.75, y: 1.5, protectedUntilMs: 1000 });
  Object.assign(start.players.b!, { x: 3.5, y: 1.5, lives: 1 });
  const hit: MatchInput = { kind: "move", playerId: "a", direction: "right", inputSeq: 1 };
  const step = (previous: MatchState, ...inputs: MatchInput[]) => stepMatch(previous, { tick: previous.tick + 1, inputs }).state;
  const contact = step(start, hit);
  const blocked = step(contact);
  const separated = step(blocked, { ...hit, direction: "left", inputSeq: 2 });
  const damage: MatchState = { ...separated,
    flames: { fatal: { id: "fatal", cells: [{ x: 3, y: 1 }], startedAtMs: 50, endsAtMs: 80 } } };
  const eliminated = step(damage, { ...hit, inputSeq: 3 });
  let passed = eliminated;
  while (passed.tick < 20) passed = step(passed);
  const end = step(withoutLives(passed, "c"));

  assert.ok(Math.abs(contact.players.b!.x - contact.players.a!.x - 0.7) < 1e-9);
  assert.equal(blocked.players.a!.x, contact.players.a!.x);
  assert.ok(separated.players.a!.x < blocked.players.a!.x);
  assert.equal(eliminated.players.b!.eliminated, true);
  assert.ok(passed.players.a!.x > passed.players.b!.x);
  assert.equal(end.outcome?.winnerPlayerId, "a");
  await replayMatchPublications(start, [contact, blocked, separated, eliminated, passed], end);
});

test("capture and playback preserve frozen publications and departures at equal logical timestamps", async () => {
  const start = createMatch({ matchId: "frozen-recording", blockDensity: 0,
    roster: [{ id: "a", nickname: "Alpha" }, { id: "b", nickname: "Bravo" }, { id: "c", nickname: "Charlie" }] });
  const running = stepMatch(start, { tick: 1, inputs: [
    { kind: "move", playerId: "a", direction: "right", inputSeq: 1 },
    { kind: "bomb", playerId: "b", requestId: "req_1" },
  ] }).state;
  const boundary = clearMatchMovement(running, new Map([["a", 2]]));
  const departure = standInForPlayer(boundary, "b");
  assert.equal(departure.matchTimeMs, boundary.matchTimeMs);
  const resumed = stepMatch(departure, { tick: 2, inputs: [] }).state;
  assert.equal(resumed.players.a!.x, boundary.players.a!.x);
  const end = stepMatch(withoutLives(resumed, "b", "c"), { tick: 3, inputs: [] }).state;
  assert.equal(end.outcome?.winnerPlayerId, "a");
  await replayMatchPublications(start, [running, boundary, departure, resumed], end);
});

test("draft-1 playback preserves legacy authoritative player overlap and pass-through", async () => {
  const start = createMatch({ matchId: "legacy-passthrough", blockDensity: 0,
    roster: [{ id: "a", nickname: "Alpha" }, { id: "b", nickname: "Bravo" }] });
  Object.assign(start.players.a!, { x: 2.75, y: 1.5 });
  Object.assign(start.players.b!, { x: 3.5, y: 1.5 });
  // These published positions were legal under the previous pass-through policy.
  const overlap: MatchState = { ...start, tick: 15, matchTimeMs: 250, players: { ...start.players,
    a: { ...start.players.a!, x: 3.5, path: [{ x: 2.75, y: 1.5 }, { x: 3.5, y: 1.5 }] } } };
  const crossed: MatchState = { ...overlap, tick: 30, matchTimeMs: 500, players: { ...overlap.players,
    a: { ...overlap.players.a!, x: 4.25, path: [{ x: 3.5, y: 1.5 }, { x: 4.25, y: 1.5 }] } } };
  const end = stepMatch(withoutLives(crossed, "b"), { tick: 31, inputs: [] }).state;
  await replayMatchPublications(start, [overlap, crossed], end);
});

test("playback verifies ordered frames and restarts from its bounded verified prefix", async () => {
  const replay = makePlaybackRecording(65);
  const replies: PlaybackResponse[] = [];
  const handle = createPlaybackWorkerHandler(reply => replies.push(structuredClone(reply)));
  const identity = { version: 1, matchId: replay.matchId, generation: 1 } as const;
  await handle({ ...identity, kind: "open", recording: new Blob([replay.recordingText]),
    matchTimes: replay.matchTimes ?? null, durationMs: replay.capturedDurationMs });
  assert.equal(replies.at(-1)?.kind, "ready");
  await handle({ ...identity, kind: "advance", from: 0, count: 2 });
  const early = replies.at(-1);
  assert.ok(early?.kind === "frames");
  assert.deepEqual(early.frames.map(frame => frame.seq), [2, 3]);

  const restarted = { ...identity, generation: 2 };
  await handle({ ...restarted, kind: "restart" });
  const ready = replies.at(-1);
  assert.ok(ready?.kind === "ready" && ready.usedVerifiedPrefix);
  assert.equal(ready.baseline.seq, 1);
  const countBefore = replies.length;
  await handle({ ...identity, kind: "advance", from: 0, count: 2 });
  assert.equal(replies.length, countBefore);
  await handle({ ...restarted, kind: "advance", from: 0, count: 2 });
  const repeated = replies.at(-1);
  assert.ok(repeated?.kind === "frames");
  assert.deepEqual(repeated.frames, early.frames);

  for (let from = 2; from < 66; from += 8) {
    await handle({ ...restarted, kind: "advance", from, count: 8 });
  }
  const final = replies.at(-1);
  assert.ok(final?.kind === "frames");
  assert.equal(final.frames.at(-1)?.outcome?.kind, "draw");
  assert.equal(final.frames.at(-1)?.matchTimeMs, replay.capturedDurationMs);
  await handle({ ...identity, generation: 3, kind: "restart" });
  const reset = replies.at(-1);
  assert.ok(reset?.kind === "ready" && !reset.usedVerifiedPrefix);
  assert.equal(reset.baseline.seq, 1);
});

test("playback rejects corrupt and incompatible recordings before emitting a verified frame", async () => {
  const replay = makePlaybackRecording(1);
  for (const [recording, reason] of [
    ["{", "invalid"],
    [replay.recordingText.replace('"version":1', '"version":2'), "incompatible"],
  ] as const) {
    const replies: PlaybackResponse[] = [];
    const handle = createPlaybackWorkerHandler(reply => replies.push(reply));
    await handle({ version: 1, matchId: replay.matchId, generation: 1,
      kind: "open", recording: new Blob([recording]), matchTimes: replay.matchTimes ?? null,
      durationMs: replay.capturedDurationMs });
    assert.deepEqual(replies.map(reply => reply.kind === "failure" ? reply.reason : reply.kind), [reason]);
  }
});

test("worker admits equal-time publications in order and promotes one canonical replay after the authoritative result", async () => {
  replayStore.clearAll();
  replayStore.saveReplay(priorReplay);
  const worker = new CaptureWorkerStub();
  const readiness: ReplayReadiness[] = [];
  const capture = new WorkerMatchCapture({ createWorker: () => worker, onReadinessChange: state => readiness.push(state) });
  const consumer = new AuthoritativeMatchConsumer({ localPlayerId: "player-walter", captureSession: capture });
  const start = createMatchStartPayload();
  const end = drawPayload(start, 50);
  consumer.applyGameStart("worker-match", 1, 0, 0, start);
  assert.equal(consumer.applyGameUpdate("worker-match", 2, 3, 50, { state: start.state }), true);
  assert.equal(consumer.applyGameUpdate("worker-match", 2, 3, 50, { state: start.state }), false);
  assert.equal(consumer.applyGameEnd("worker-match", 3, 3, 50, end), true);
  assert.equal(consumer.applyGameEnd("worker-match", 4, 3, 50, end), false);
  assert.deepEqual(consumer.getOutcome(), end.state.outcome);
  assert.deepEqual(readiness.map(state => state.status), ["recording", "preparing"]);
  assert.equal(replayStore.getCompleteReplay("worker-match"), null);
  assert.equal(replayStore.getLatestCompleteReplay(), priorReplay);

  // Client clears live room/match state after Play again or Leave.
  consumer.clear();
  assert.equal(worker.terminationCount, 0);
  worker.process();
  worker.deliver();
  assert.equal(worker.closeCount, 1);
  assert.equal(worker.terminationCount, 1);
  assert.equal(worker.onmessage, null);
  assert.equal(worker.onerror, null);
  assert.equal(capture.getDiagnostics()?.pending, 0);
  assert.equal(capture.getDiagnostics()?.highWaterMark, 3);
  assert.deepEqual(readiness.map(state => state.status), ["recording", "preparing", "ready"]);

  const replay = replayStore.getCompleteReplay("worker-match");
  assert.ok(replay && "recordingBlob" in replay);
  assert.deepEqual(replay.matchTimes, [50, 50]);
  assert.ok(Object.isFrozen(replay.matchTimes));
  assert.equal(replayStore.getCompleteReplay(priorReplay.matchId), null);
  const recordingText = await replay.recordingBlob.text();
  const player = new ReplayPlayer({ storedReplay: { ...replay, recordingText }, schema: authoritativeMatchSchema });
  try {
    assert.equal(player.getController()?.app.state.seq, 1);
    assert.equal(player.step(1), "ready");
    assert.equal(player.getController()?.app.state.seq, 2);
    assert.equal(player.getController()?.app.state.tick, 3);
    assert.equal(player.step(1), "complete");
    assert.equal(player.getController()?.app.state.seq, 3);
    assert.deepEqual(player.getController()?.app.state.outcome, end.state.outcome);
  } finally {
    player.dispose();
    capture.dispose();
  }
});

test("worker backlog fails closed without rejecting live match publications or replacing a prior replay", () => {
  replayStore.clearAll();
  replayStore.saveReplay(priorReplay);
  const worker = new CaptureWorkerStub();
  const readiness: ReplayReadiness[] = [];
  const capture = new WorkerMatchCapture({ createWorker: () => worker, maxPendingPublications: 2,
    onReadinessChange: state => readiness.push(state) });
  const consumer = new AuthoritativeMatchConsumer({ localPlayerId: "player-walter", captureSession: capture });
  const start = createMatchStartPayload();
  consumer.applyGameStart("backlog", 0, 0, 0, start);
  worker.process();
  worker.deliver();
  for (let seq = 1; seq <= 3; seq++) {
    assert.equal(consumer.applyGameUpdate("backlog", seq, seq * 3, seq * 50, { state: start.state }), true);
  }
  assert.deepEqual(readiness.at(-1), { matchId: "backlog", status: "unavailable", reason: "worker-backlog" });
  assert.equal(capture.getDiagnostics()?.highWaterMark, 2);
  assert.equal(worker.terminationCount, 1);
  assert.equal(consumer.applyGameEnd("backlog", 4, 12, 200, drawPayload(start, 200)), true);
  assert.equal(consumer.getOutcome()?.kind, "draw");
  assert.equal(replayStore.getLatestCompleteReplay(), priorReplay);
});

test("a new match and app disposal invalidate old completion callbacks", () => {
  replayStore.clearAll();
  replayStore.saveReplay(priorReplay);
  const older = new CaptureWorkerStub();
  const newer = new CaptureWorkerStub();
  const workers = [older, newer];
  const readiness: ReplayReadiness[] = [];
  const capture = new WorkerMatchCapture({ createWorker: () => workers.shift()!, onReadinessChange: state => readiness.push(state) });
  const start = createMatchStartPayload();
  capture.startCapture("older", 0, 0, 0, start);
  capture.recordEnd(1, 3, 50, drawPayload(start, 50), false);
  older.process();
  const oldMessageHandler = older.onmessage;
  capture.startCapture("newer", 0, 0, 0, start);
  assert.equal(older.terminationCount, 1);
  for (const data of older.replies) oldMessageHandler?.call(older as unknown as Worker, new MessageEvent("message", { data }));
  assert.deepEqual(readiness.at(-1), { matchId: "newer", status: "recording" });
  assert.equal(replayStore.getLatestCompleteReplay(), priorReplay);
  capture.dispose();
  capture.dispose();
  assert.equal(newer.terminationCount, 1);
  assert.equal(newer.onmessage, null);
});

test("a missing final publication predecessor makes this replay unavailable", () => {
  const worker = new CaptureWorkerStub();
  const readiness: ReplayReadiness[] = [];
  const capture = new WorkerMatchCapture({ createWorker: () => worker, onReadinessChange: state => readiness.push(state) });
  const consumer = new AuthoritativeMatchConsumer({ localPlayerId: "player-walter", captureSession: capture });
  const start = createMatchStartPayload();
  consumer.applyGameStart("end-gap", 0, 0, 0, start);
  assert.equal(consumer.applyGameEnd("end-gap", 2, 3, 50, drawPayload(start, 50)), true);
  assert.equal(consumer.isCaptureIncomplete(), true);
  assert.deepEqual(readiness.at(-1), { matchId: "end-gap", status: "unavailable", reason: "sequence-gap" });
  assert.equal(worker.terminationCount, 1);
  assert.equal(replayStore.getCompleteReplay("end-gap"), null);
});

test("worker action-limit failure discards the incomplete recording", () => {
  replayStore.clearAll();
  replayStore.saveReplay(priorReplay);
  const worker = new CaptureWorkerStub({ maxActions: 1 });
  const readiness: ReplayReadiness[] = [];
  const capture = new WorkerMatchCapture({ createWorker: () => worker, onReadinessChange: state => readiness.push(state) });
  const start = createMatchStartPayload();
  capture.startCapture("limited-worker", 0, 0, 0, start);
  capture.recordUpdate(1, 3, 50, { state: start.state });
  capture.recordEnd(2, 6, 100, drawPayload(start, 100), false);
  worker.process();
  worker.deliver();
  assert.equal(worker.closeCount, 1);
  assert.equal(worker.terminationCount, 1);
  assert.deepEqual(readiness.at(-1), { matchId: "limited-worker", status: "unavailable", reason: "action-limit" });
  assert.equal(replayStore.getCompleteReplay("limited-worker"), null);
  assert.equal(replayStore.getLatestCompleteReplay(), priorReplay);
  assert.equal(replayStore.getCurrentPartialReplay(), null);
});

test("an unresponsive finalization releases its worker and stops preparing", async () => {
  const worker = new CaptureWorkerStub();
  const start = createMatchStartPayload();
  const readiness: ReplayReadiness[] = [];
  let finalized!: () => void;
  const completion = new Promise<void>(resolve => { finalized = resolve; });
  const capture = new WorkerMatchCapture({ createWorker: () => worker, finalizationTimeoutMs: 1,
    onReadinessChange: state => {
      readiness.push(state);
      if (state.status === "unavailable") finalized();
    } });
  capture.startCapture("unresponsive", 0, 0, 0, start);
  capture.recordEnd(1, 3, 50, drawPayload(start, 50), false);
  assert.equal(readiness.at(-1)?.status, "preparing");
  await completion;
  assert.deepEqual(readiness.at(-1), { matchId: "unresponsive", status: "unavailable", reason: "worker-timeout" });
  assert.equal(worker.terminationCount, 1);
});
