import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import WebSocket from "ws";
import { createApplication } from "../../src/server/application.js";
import { MatchCaptureSession } from "../../src/client/replay/capture.js";
import { replayStore } from "../../src/client/replay/store.js";
import { ReplayPlayer } from "../../src/client/replay/player.js";
import { authoritativeMatchSchema, type AuthoritativeMatchState } from "../../src/client/replay/match-schema.js";
import type { DeepReadonly } from "Rel3c";
import { matchStateToEntities } from "../../src/client/replay/view.js";
import { RemotePlayerInterpolator } from "../../src/client/arena/movement-sync.js";
import type { GameStartPayload, GameUpdatePayload, GameEndPayload } from "../../src/client/arena/match-consumer.js";

test("four real clients share combat and reproduce the final world offline", { timeout: 30_000 }, async t => {
  // Accelerated wall-clock scheduling only; the rules still use 60 logical steps/s.
  const app = await createApplication({ enableOrchestrator: true, orchestratorOptions: {
    lobbyWaitMs: 0, countdownDurationMs: 250, stepIntervalMs: 2,
  } });
  const clients: WebSocket[] = [];
  const capture = new MatchCaptureSession();
  t.after(async () => {
    capture.abortCapture();
    for (const socket of clients) socket.terminate();
    await app.close();
  });
  const address = await app.listen({ host: "127.0.0.1", port: 0 });
  type Frame = { type: string; requestId?: string; matchId: string; seq: number; tick: number;
    matchTimeMs: number; payload: any };
  const received: Frame[][] = [];
  async function until(index: number, predicate: (frame: Frame) => boolean): Promise<Frame> {
    const existing = received[index]!.find(predicate);
    if (existing) return existing;
    return new Promise((resolve, reject) => {
      const socket = clients[index]!;
      const timer = setTimeout(() => { socket.off("message", check); reject(new Error("Missing combat publication")); }, 10_000);
      function check() {
        const frame = received[index]!.find(predicate);
        if (frame) { clearTimeout(timer); socket.off("message", check); resolve(frame); }
      }
      socket.on("message", check);
    });
  }
  for (let index = 0; index < 4; index++) {
    received.push([]);
    const socket = new WebSocket(`ws://127.0.0.1:${address.port}/ws`);
    clients.push(socket);
    socket.on("message", data => {
      const frame = JSON.parse(data.toString()) as Frame;
      received[index]!.push(frame);
      if (index !== 3) return;
      if (frame.type === "game:start") capture.startCapture(frame.matchId, frame.seq, frame.tick, frame.matchTimeMs, frame.payload as GameStartPayload);
      if (frame.type === "game:update") capture.recordUpdate(frame.seq, frame.tick, frame.matchTimeMs, frame.payload as GameUpdatePayload);
      if (frame.type === "game:end") capture.recordEnd(frame.seq, frame.tick, frame.matchTimeMs, frame.payload as GameEndPayload);
    });
    await once(socket, "open");
    socket.send(JSON.stringify({ protocolVersion: 1, type: "player:join", requestId: `join_${index}`,
      payload: { mode: "quick_play", nickname: `Player${index}` } }));
    await until(index, frame => frame.requestId === `join_${index}`);
  }
  const starts = await Promise.all(clients.map((_, index) => until(index, frame => frame.type === "game:start")));
  for (const start of starts) assert.deepEqual(start, starts[0]);
  const start = starts[0]!;
  const players = Object.keys(start.payload.state.players);
  assert.equal(players.length, 4);
  const dropper = players[0]!;
  const mover = players[3]!;
  clients[3]!.send(JSON.stringify({ protocolVersion: 1, type: "player:move", matchId: start.matchId,
    payload: { direction: "up", inputSeq: 1 } }));
  const moverStartY = start.payload.state.players[mover].y;
  const moved = await until(3, frame => frame.type === "game:update" && frame.payload.state.players[mover]?.y <= moverStartY - 0.3);
  assert.equal(moved.payload.state.players[mover].x, 1.5);
  // Use real 20 Hz server publications, including their paths, as the observing
  // client's renderer does. A last-tick-only path jumps over two thirds of each
  // interval; checking final coordinates alone cannot catch that stutter.
  const movementFrames = received[3]!.filter(frame => frame.type === "game:start" || frame.type === "game:update");
  let movingIntervals = 0;
  for (let index = 1; index < movementFrames.length; index++) {
    const previous = movementFrames[index - 1]!;
    const current = movementFrames[index]!;
    const before = previous.payload.state.players[mover];
    const after = current.payload.state.players[mover];
    if (before.y === after.y) continue;
    movingIntervals++;
    assert.deepEqual(after.path[0], { x: before.x, y: before.y });
    assert.deepEqual(after.path.at(-1), { x: after.x, y: after.y });
    const display = new RemotePlayerInterpolator();
    display.addSample(mover, { ...before, matchTimeMs: previous.matchTimeMs });
    display.addSample(mover, { ...after, matchTimeMs: current.matchTimeMs });
    let last = { x: before.x, y: before.y };
    const quarterMs = (current.matchTimeMs - previous.matchTimeMs) / 4;
    for (let frame = 1; frame <= 4; frame++) {
      const position = display.getInterpolatedPosition(mover, previous.matchTimeMs + quarterMs * frame)!;
      const distance = Math.hypot(position.x - last.x, position.y - last.y);
      assert.ok(distance <= after.speedTilesPerSecond * quarterMs / 1000 + 1e-6,
        `remote frame jumped ${distance} tiles over ${quarterMs} ms`);
      last = position;
    }
    assert.deepEqual(display.getInterpolatedMotion(mover, previous.matchTimeMs + quarterMs),
      { moving: true, facing: "up" });
  }
  assert.ok(movingIntervals >= 2, "checked several consecutive movement publications");
  clients[3]!.send(JSON.stringify({ protocolVersion: 1, type: "player:move", matchId: start.matchId,
    payload: { direction: "none", inputSeq: 2 } }));
  await until(3, frame => frame.type === "game:update" && frame.payload.state.players[mover]?.ackSeq === 2);

  clients[0]!.send(JSON.stringify({ protocolVersion: 1, type: "player:bomb", requestId: "bomb_1",
    matchId: start.matchId, payload: {} }));
  const bombResult = await until(0, frame => frame.requestId === "bomb_1");
  assert.equal(bombResult.payload.status, "accepted");
  const damage = await Promise.all(clients.map((_, index) => until(index,
    frame => frame.type === "game:update" && frame.payload.state.players[dropper]?.lives === 2)));
  for (const frame of damage) assert.deepEqual(frame, damage[0]);
  assert.ok(Object.keys(damage[0]!.payload.state.flames).length > 0);
  // Three players stand on their own bombs, leaving client four.
  // A bomb planted in the last flames would go off at once, while its owner is still protected.
  const losesTo = async (index: number, lives: number) => {
    const { payload: { state } } = await until(index, frame =>
      (frame.type === "game:update" || frame.type === "game:end") && frame.payload.state.players[players[index]!]?.lives === lives);
    if (lives > 0) await until(index, frame => frame.type === "game:update" && frame.matchTimeMs > state.players[players[index]!].protectedUntilMs);
  };
  await Promise.all([0, 1, 2].map(async index => {
    if (index === 0) await losesTo(0, 2);
    for (let lives = index === 0 ? 1 : 2; lives >= 0; lives--) {
      clients[index]!.send(JSON.stringify({ protocolVersion: 1, type: "player:bomb", requestId: `last_${index}_${lives}`,
        matchId: start.matchId, payload: {} }));
      await losesTo(index, lives);
    }
  }));
  const final = await until(3, frame => frame.type === "game:end");
  assert.equal(final.payload.state.outcome.winnerPlayerId, players[3]);
  const stored = replayStore.getLatestCompleteReplay();
  assert.ok(stored && "recordingText" in stored);
  assert.equal(stored.matchId, start.matchId);
  assert.equal(stored.completeness, "complete");
  // Disconnect the server before replay: reproduction needs no live transport.
  clients[3]!.terminate();
  await app.close();
  const replay = new ReplayPlayer({ storedReplay: stored, schema: authoritativeMatchSchema });
  try {
    const controller = replay.getController();
    assert.ok(controller);
    const baseline = matchStateToEntities(controller.app.state);
    const expectedWalls = start.payload.map.walls.join("").split("#").length - 1;
    assert.equal(baseline.filter(entity => entity.kind === "wall").length, expectedWalls);
    assert.ok(baseline.every(entity => Number.isFinite(entity.x) && Number.isFinite(entity.y)));
    const publications = received[3]!.filter(frame => frame.matchId === start.matchId
      && (frame.type === "game:update" || frame.type === "game:end"));
    for (const frame of publications) {
      replay.step(1);
      const world: DeepReadonly<AuthoritativeMatchState> = controller.app.state;
      assert.equal(world.seq, frame.seq);
      assert.equal(world.tick, frame.tick);
      assert.equal(world.matchTimeMs, frame.matchTimeMs);
      assert.deepEqual(JSON.parse(JSON.stringify(world.players)), frame.payload.state.players);
      assert.deepEqual(world.map.blocks, frame.payload.state.blocks);
      assert.deepEqual(world.bombs, frame.payload.state.bombs);
      assert.deepEqual(world.flames, frame.payload.state.flames);
      assert.deepEqual(world.powerups, frame.payload.state.powerups);
      assert.deepEqual(world.warnings, frame.payload.state.warnings);
      assert.deepEqual(JSON.parse(JSON.stringify(world.transitions)), frame.payload.transitions ?? []);
    }
    assert.equal(replay.getPlaybackStatus(), "complete");
    const world = controller.app.state;
    assert.deepEqual(JSON.parse(JSON.stringify(world.players)), final.payload.state.players);
    assert.deepEqual(world.map.blocks, final.payload.state.blocks);
    assert.deepEqual(world.bombs, final.payload.state.bombs);
    assert.deepEqual(world.flames, final.payload.state.flames);
    assert.deepEqual(world.powerups, final.payload.state.powerups);
    assert.deepEqual(world.outcome, final.payload.state.outcome);
    assert.equal(world.matchTimeMs, final.matchTimeMs);
  } finally { replay.dispose(); }
});
