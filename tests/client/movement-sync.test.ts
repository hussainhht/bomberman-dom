import assert from "node:assert/strict";
import test from "node:test";
import {
  LocalMovementPredictor,
  RemotePlayerInterpolator,
  DEFAULT_MAX_CORRECTION_DISTANCE,
  DEFAULT_MAX_BLEND_DURATION_MS,
  DEFAULT_MAX_PROJECTION_HORIZON_MS,
  DEFAULT_REMOTE_BUFFER_MS,
} from "../../src/client/arena/movement-sync.js";
import type { MovementCollision } from "../../src/game/movement-compat.js";
import { movePlayer } from "../../src/game/movement-compat.js";

function createEmptyMap(): MovementCollision {
  return {
    mapWidth: 13,
    mapHeight: 11,
    isBlocked(col: number, row: number) {
      return col === 0 || col === 12 || row === 0 || row === 10;
    },
  };
}

function createMapWithWall(col: number, row: number): MovementCollision {
  return {
    mapWidth: 13,
    mapHeight: 11,
    isBlocked(c: number, r: number) {
      if (c === 0 || c === 12 || r === 0 || r === 10) return true;
      return c === col && r === row;
    },
  };
}

test("local prediction advances visual and predicted positions immediately on input", () => {
  const predictor = new LocalMovementPredictor();
  const collision = createEmptyMap();

  predictor.init({ x: 1.5, y: 1.5, matchTimeMs: 0 });

  // Confirmed position remains at (1.5, 1.5)
  assert.deepEqual(predictor.getConfirmedPosition(), { x: 1.5, y: 1.5 });
  assert.deepEqual(predictor.getPredictedPosition(), { x: 1.5, y: 1.5 });

  // Player presses "right" (inputSeq 1)
  predictor.recordInput(1, "right");

  // Advance 50ms at base speed 3.0 tiles/s (0.15 tiles)
  const visual = predictor.updateLocal(50, collision);

  assert.ok(Math.abs(visual.x - 1.65) < 1e-4, `Expected x ~ 1.65, got ${visual.x}`);
  assert.equal(visual.y, 1.5);
  // Confirmed position MUST stay separate
  assert.deepEqual(predictor.getConfirmedPosition(), { x: 1.5, y: 1.5 });
});

test("local prediction uses the same buffered turn sweep as the authoritative rules", () => {
  const collision: MovementCollision = {
    mapWidth: 7, mapHeight: 5,
    isBlocked: (col, row) => row === 0 || row === 4 || col === 0 || col === 6 ||
      (row === 2 && col !== 3),
  };
  const predictor = new LocalMovementPredictor();
  predictor.init({ x: 3.05, y: 1.5, speed: 3, lastTravelDirection: "right",
    lastRequestedDirection: "right", turnBufferMs: 0 });
  predictor.recordInput(1, "down");
  let authority = { x: 3.05, y: 1.5, bombExitAllowances: [],
    lastTravelDirection: "right" as const, lastRequestedDirection: "right" as const,
    turnBufferMs: 0 };
  for (let i = 0; i < 5; i++) {
    predictor.updateLocal(25, collision);
    authority = movePlayer({ movement: authority, direction: "down", speed: 3,
      elapsedMs: 25, collision }).movement as typeof authority;
    const predicted = predictor.getPredictedPosition();
    assert.ok(Math.abs(predicted.x - authority.x) < 1e-9);
    assert.ok(Math.abs(predicted.y - authority.y) < 1e-9);
  }
  assert.ok(authority.y > 1.5);
});

test("snapshot reconciliation prunes acknowledged inputs and replays remaining inputs", () => {
  const predictor = new LocalMovementPredictor();
  const collision = createEmptyMap();

  predictor.init({ x: 1.5, y: 1.5, matchTimeMs: 0, speed: 3.0 });

  // User pressed right (seq 1), then up (seq 2)
  predictor.recordInput(1, "right");
  predictor.updateLocal(50, collision); // Traveled 0.15 right -> (1.65, 1.5)

  predictor.recordInput(2, "up");
  predictor.updateLocal(50, collision); // Traveled 0.15 up -> (1.65, 1.35)

  assert.equal(predictor.getPendingInputCount(), 2);

  // Server snapshot acknowledges seq 1 at matchTime 50ms: server settled seq 1 at (1.65, 1.5)
  predictor.onServerSnapshot(
    {
      x: 1.65,
      y: 1.5,
      speed: 3.0,
      ackSeq: 1,
      matchTimeMs: 50,
    },
    collision,
  );

  // Seq 1 is pruned, only seq 2 remains
  assert.equal(predictor.getPendingInputCount(), 1);
  assert.deepEqual(predictor.getConfirmedPosition(), { x: 1.65, y: 1.5 });

  // Re-simulated from (1.65, 1.5) with remaining seq 2 (50ms up) gives (1.65, 1.35)
  const predicted = predictor.getPredictedPosition();
  assert.ok(Math.abs(predicted.x - 1.65) < 1e-4);
  assert.ok(Math.abs(predicted.y - 1.35) < 1e-4);
});

test("small correction (<= 0.2 tile) blends smoothly over <= 100ms", () => {
  const predictor = new LocalMovementPredictor();
  const collision = createEmptyMap();

  predictor.init({ x: 1.5, y: 1.5, matchTimeMs: 0, speed: 3.0 });

  predictor.recordInput(1, "right");
  predictor.updateLocal(100, collision); // Predicted x = 1.80

  // Player stops moving before snapshot
  predictor.recordInput(2, "none");

  // Server snapshot arrives with slight discrepancy (e.g. server position was 1.72 instead of 1.80)
  // Difference = 0.08 <= 0.2 tile
  predictor.onServerSnapshot(
    {
      x: 1.72,
      y: 1.5,
      speed: 3.0,
      ackSeq: 2,
      matchTimeMs: 100,
    },
    collision,
  );

  // Predicted position is updated to server baseline (1.72)
  assert.ok(Math.abs(predictor.getPredictedPosition().x - 1.72) < 1e-4);

  // But visual position has display offset of +0.08, so immediately after snapshot it renders at 1.80
  const initialVisual = predictor.getVisualPosition();
  assert.ok(Math.abs(initialVisual.x - 1.80) < 1e-4, `Expected initial visual ~ 1.80, got ${initialVisual.x}`);

  // After 50ms (half the 100ms blend duration), offset decays by half: 0.08 * 0.5 = 0.04 -> visual ~ 1.76
  predictor.updateLocal(50, collision);
  const midVisual = predictor.getVisualPosition();
  assert.ok(Math.abs(midVisual.x - 1.76) < 1e-3, `Expected mid visual ~ 1.76, got ${midVisual.x}`);

  // After another 50ms (100ms total), offset has fully decayed to 0 -> visual == predicted (1.72)
  predictor.updateLocal(50, collision);
  const finalVisual = predictor.getVisualPosition();
  assert.ok(Math.abs(finalVisual.x - 1.72) < 1e-4, `Expected final visual ~ 1.72, got ${finalVisual.x}`);
  assert.deepEqual(predictor.getDisplayOffset(), { x: 0, y: 0 });
});

test("large correction (> 0.2 tile) hard-snaps immediately without blending", () => {
  const predictor = new LocalMovementPredictor();
  const collision = createEmptyMap();

  predictor.init({ x: 1.5, y: 1.5, matchTimeMs: 0, speed: 3.0 });

  predictor.recordInput(1, "right");
  predictor.updateLocal(100, collision); // Predicted x = 1.80

  // Server snapshot arrives with large discrepancy: server hit a block at x = 1.50!
  // Discrepancy = 0.30 > 0.20 tile
  predictor.onServerSnapshot(
    {
      x: 1.50,
      y: 1.5,
      speed: 3.0,
      ackSeq: 1,
      matchTimeMs: 100,
    },
    collision,
  );

  // Hard snap: visual position snaps immediately to 1.50, display offset is 0
  assert.deepEqual(predictor.getDisplayOffset(), { x: 0, y: 0 });
  assert.deepEqual(predictor.getVisualPosition(), { x: 1.50, y: 1.5 });
});

test("correction does not blend a predicted position through a newly confirmed player body", () => {
  const predictor = new LocalMovementPredictor();
  predictor.init({ x: 1.5, y: 1.5 });
  predictor.recordInput(1, "right");
  predictor.updateLocal(100, createEmptyMap());

  const collision = { ...createEmptyMap(), playerBodies: [{ x: 2.4, y: 1.5 }] };
  const atContact = { x: 1.7, y: 1.5, speed: 3, ackSeq: 1, matchTimeMs: 100 };
  for (let snapshot = 0; snapshot < 4; snapshot++) {
    predictor.onServerSnapshot({ ...atContact, matchTimeMs: 100 + snapshot * 50 }, collision);
    assert.deepEqual(predictor.getDisplayOffset(), { x: 0, y: 0 });
    assert.ok(Math.abs(predictor.updateLocal(50, collision).x - atContact.x) < 1e-9);
  }

  predictor.recordInput(2, "left");
  assert.ok(predictor.updateLocal(16, collision).x < atContact.x);
});

test("a display correction is cleared if the predicted player reaches contact during the blend", () => {
  const predictor = new LocalMovementPredictor();
  const collision = { ...createEmptyMap(), playerBodies: [{ x: 2.4, y: 1.5 }] };
  predictor.init({ x: 1.5, y: 1.5 });
  predictor.recordInput(1, "right");
  predictor.updateLocal(50, collision);
  const authority = { x: 1.55, y: 1.5, speed: 3, ackSeq: 1, matchTimeMs: 50 };
  predictor.onServerSnapshot(authority, collision);
  assert.ok(predictor.getDisplayOffset().x > 0);
  assert.ok(Math.abs(predictor.updateLocal(50, collision).x - 1.7) < 1e-9);
  assert.deepEqual(predictor.getDisplayOffset(), { x: 0, y: 0 });
});

test("prediction horizon limits forward projection to 150ms without fresh authority", () => {
  const predictor = new LocalMovementPredictor();
  const collision = createEmptyMap();

  predictor.init({ x: 1.5, y: 1.5, matchTimeMs: 0, speed: 3.0 });
  predictor.recordInput(1, "right");

  // Advance 150ms: travels 0.45 tiles -> x = 1.95
  predictor.updateLocal(150, collision);
  assert.ok(Math.abs(predictor.getPredictedPosition().x - 1.95) < 1e-4);

  // Advance another 100ms: horizon limit is reached, player holds at 1.95!
  predictor.updateLocal(100, collision);
  assert.ok(Math.abs(predictor.getPredictedPosition().x - 1.95) < 1e-4);

  // Fresh authority arrives at 100ms with x = 1.80
  predictor.onServerSnapshot(
    {
      x: 1.80,
      y: 1.5,
      speed: 3.0,
      ackSeq: 1,
      matchTimeMs: 100,
    },
    collision,
  );

  // Horizon is reset, player can now project another 50ms forward
  predictor.recordInput(2, "right");
  predictor.updateLocal(50, collision); // 50ms at 3.0 = 0.15 tiles -> x = 1.95
  assert.ok(Math.abs(predictor.getPredictedPosition().x - 1.95) < 1e-4);
});

test("replayed unacknowledged movement shares the projection horizon with new frames", () => {
  const predictor = new LocalMovementPredictor();
  const collision = { ...createEmptyMap(), playerBodies: [{ x: 2.9, y: 1.5 }] };
  predictor.init({ x: 1.5, y: 1.5 });
  predictor.recordInput(1, "right");
  predictor.updateLocal(100, collision);
  const authority = { x: 1.5, y: 1.5, speed: 3, ackSeq: 0, matchTimeMs: 50 };
  predictor.onServerSnapshot(authority, collision);
  predictor.updateLocal(100, collision);
  assert.ok(Math.abs(predictor.getPredictedPosition().x - 1.95) < 1e-9);

  predictor.onServerSnapshot({ ...authority, matchTimeMs: 100 }, collision);
  predictor.updateLocal(100, collision);
  assert.ok(Math.abs(predictor.getPredictedPosition().x - 1.95) < 1e-9);
});

test("elimination stops prediction, snaps to confirmed position, and clears pending inputs", () => {
  const predictor = new LocalMovementPredictor();
  const collision = createEmptyMap();

  predictor.init({ x: 1.5, y: 1.5, matchTimeMs: 0, speed: 3.0 });
  predictor.recordInput(1, "right");
  predictor.updateLocal(50, collision);

  // Eliminated
  predictor.eliminate();

  // Snaps to confirmed (1.5, 1.5)
  assert.deepEqual(predictor.getVisualPosition(), { x: 1.5, y: 1.5 });
  assert.equal(predictor.getPendingInputCount(), 0);

  // Further inputs or updateLocal do not advance
  predictor.recordInput(2, "right");
  predictor.updateLocal(100, collision);
  assert.deepEqual(predictor.getVisualPosition(), { x: 1.5, y: 1.5 });
});

test("remote interpolation uses 50ms presentation buffer and holds on underrun", () => {
  const interpolator = new RemotePlayerInterpolator({ bufferMs: 50 });

  // Add two authoritative samples: at t=0ms (1.5, 1.5) and t=100ms (2.5, 1.5)
  interpolator.addSample("player-jesse", { matchTimeMs: 0, x: 1.5, y: 1.5 });
  interpolator.addSample("player-jesse", { matchTimeMs: 100, x: 2.5, y: 1.5 });

  // Presentation time is matchTime - bufferMs.
  // At matchTime = 50ms, presentationTime = 0ms: exactly at sample 0 -> (1.5, 1.5)
  const posAt0 = interpolator.getInterpolatedPosition("player-jesse", 0);
  assert.deepEqual(posAt0, { x: 1.5, y: 1.5 });

  // At matchTime = 100ms, presentationTime = 50ms: halfway between sample 0 and 1 -> (2.0, 1.5)
  const posAt50 = interpolator.getInterpolatedPosition("player-jesse", 50);
  assert.ok(posAt50 !== null);
  assert.ok(Math.abs(posAt50.x - 2.0) < 1e-4);
  assert.equal(posAt50.y, 1.5);

  // At presentationTime = 100ms: reaches sample 1 -> (2.5, 1.5)
  const posAt100 = interpolator.getInterpolatedPosition("player-jesse", 100);
  assert.deepEqual(posAt100, { x: 2.5, y: 1.5 });

  // Buffer underrun: at presentationTime = 150ms (> 100ms latest sample), holds at latest (2.5, 1.5)
  // Never guesses future turns
  const posAt150 = interpolator.getInterpolatedPosition("player-jesse", 150);
  assert.deepEqual(posAt150, { x: 2.5, y: 1.5 });

  // Before earliest sample: holds at earliest (1.5, 1.5)
  const posBefore = interpolator.getInterpolatedPosition("player-jesse", -50);
  assert.deepEqual(posBefore, { x: 1.5, y: 1.5 });
});

test("remote interpolation follows authoritative path waypoints around corners", () => {
  const interpolator = new RemotePlayerInterpolator({ bufferMs: 50 });

  // Sample with corner-assist path: start (2.68, 1.65), corner waypoint (2.5, 1.65), end (2.5, 1.77)
  const path = [
    { x: 2.68, y: 1.65 },
    { x: 2.50, y: 1.65 },
    { x: 2.50, y: 1.77 },
  ];

  interpolator.addSample("player-hank", { matchTimeMs: 0, x: 2.68, y: 1.65 });
  interpolator.addSample("player-hank", { matchTimeMs: 100, x: 2.50, y: 1.77, path });

  // At t=0: at start
  const p0 = interpolator.getInterpolatedPosition("player-hank", 0);
  assert.ok(p0 !== null);
  assert.ok(Math.abs(p0.x - 2.68) < 1e-4);
  assert.ok(Math.abs(p0.y - 1.65) < 1e-4);

  // At t=60: along the first segment (alignment towards 2.50)
  const pMid = interpolator.getInterpolatedPosition("player-hank", 60);
  assert.ok(pMid !== null);
  assert.ok(pMid.x < 2.68 && pMid.x >= 2.50);
  // Along segment 1, y must remain 1.65 (not cutting through wall diagonally!)
  assert.ok(Math.abs(pMid.y - 1.65) < 1e-4, `Expected y ~ 1.65, got ${pMid.y}`);

  // At t=100: at end
  const pEnd = interpolator.getInterpolatedPosition("player-hank", 100);
  assert.ok(pEnd !== null);
  assert.ok(Math.abs(pEnd.x - 2.50) < 1e-4);
  assert.ok(Math.abs(pEnd.y - 1.77) < 1e-4);
});

test("clear and clearPlayer reset samples cleanly", () => {
  const interpolator = new RemotePlayerInterpolator();
  interpolator.addSample("p1", { matchTimeMs: 0, x: 1.5, y: 1.5 });
  interpolator.addSample("p2", { matchTimeMs: 0, x: 2.5, y: 2.5 });

  assert.equal(interpolator.getSampleCount("p1"), 1);
  assert.equal(interpolator.getSampleCount("p2"), 1);

  interpolator.clearPlayer("p1");
  assert.equal(interpolator.getSampleCount("p1"), 0);
  assert.equal(interpolator.getSampleCount("p2"), 1);

  interpolator.clear();
  assert.equal(interpolator.getSampleCount("p2"), 0);
  assert.equal(interpolator.getInterpolatedPosition("p2", 0), null);
});

test("remote walking faces the current path segment through a turn and a return", () => {
  const display = new RemotePlayerInterpolator();
  display.addSample("remote", { matchTimeMs: 0, x: 1.5, y: 1.5 });
  display.addSample("remote", { matchTimeMs: 100, x: 2.5, y: 2.5,
    path: [{ x: 1.5, y: 1.5 }, { x: 1.5, y: 1.5 }, { x: 2.5, y: 1.5 }, { x: 2.5, y: 2.5 }] });
  assert.deepEqual(display.getInterpolatedMotion("remote", 25), { moving: true, facing: "right" });
  assert.deepEqual(display.getInterpolatedPosition("remote", 25), { x: 2, y: 1.5 });
  assert.deepEqual(display.getInterpolatedMotion("remote", 75), { moving: true, facing: "down" });
  assert.deepEqual(display.getInterpolatedPosition("remote", 75), { x: 2.5, y: 2 });
  display.clear();
  display.addSample("remote", { matchTimeMs: 0, x: 1.5, y: 1.5 });
  display.addSample("remote", { matchTimeMs: 100, x: 1.5, y: 1.5,
    path: [{ x: 1.5, y: 1.5 }, { x: 2.5, y: 1.5 }, { x: 1.5, y: 1.5 }] });
  assert.deepEqual(display.getInterpolatedMotion("remote", 25), { moving: true, facing: "right" });
  assert.deepEqual(display.getInterpolatedMotion("remote", 75), { moving: true, facing: "left" });
});
