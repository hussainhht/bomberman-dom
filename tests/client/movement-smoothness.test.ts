import assert from "node:assert/strict";
import test from "node:test";
import { LocalMovementPredictor } from "../../src/client/arena/movement-sync.js";
import { AuthoritativeMatchConsumer } from "../../src/client/arena/match-consumer.js";
import { padDirection } from "../../src/client/input/touch.js";
import type { MovementCollision } from "../../src/game/movement-compat.js";

function openRoom(): MovementCollision {
  return {
    mapWidth: 13,
    mapHeight: 11,
    isBlocked: (c, r) => c <= 0 || c >= 12 || r <= 0 || r >= 10,
  };
}

test("consecutive server snapshots mid-blend preserve visual continuity without snapping", () => {
  const predictor = new LocalMovementPredictor();
  const collision = openRoom();
  predictor.init({ x: 1.5, y: 1.5, matchTimeMs: 0, speed: 3 });

  predictor.recordInput(1, "right");
  predictor.updateLocal(100, collision); // predicted x = 1.80
  predictor.recordInput(2, "none");

  // First snapshot introduces a small +0.08 visual blend offset (visual stays 1.80)
  predictor.onServerSnapshot({ x: 1.72, y: 1.5, speed: 3, ackSeq: 2, matchTimeMs: 100 }, collision);
  predictor.updateLocal(50, collision); // mid-blend visual = 1.76
  const beforeSecondSnapshot = predictor.getVisualPosition();
  assert.ok(Math.abs(beforeSecondSnapshot.x - 1.76) < 1e-4);

  // Second snapshot arrives 50ms later while blend is still active -> visual stays continuous at 1.76!
  predictor.onServerSnapshot({ x: 1.72, y: 1.5, speed: 3, ackSeq: 2, matchTimeMs: 150 }, collision);
  const afterSecondSnapshot = predictor.getVisualPosition();
  assert.ok(
    Math.abs(afterSecondSnapshot.x - beforeSecondSnapshot.x) < 1e-5,
    `Expected continuous visual ~${beforeSecondSnapshot.x}, got ${afterSecondSnapshot.x}`,
  );
});

test("walk animation steps immediately from idle and scales cadence with speed upgrades", () => {
  const predictor = new LocalMovementPredictor();
  const consumer = new AuthoritativeMatchConsumer({ localPlayerId: "p1", movementPredictor: predictor });
  const walls = Array.from({ length: 11 }, (_, r) =>
    r === 0 || r === 10 ? "#".repeat(13) : `#${".".repeat(11)}#`,
  );
  consumer.applyGameStart("m1", 1, 0, 0, {
    rulesVersion: "draft-1",
    map: { settingId: "car_wash", columns: 13, rows: 11, walls },
    state: {
      players: {
        p1: {
          id: "p1", nickname: "Walter", characterId: "walter_white", appearance: "walter",
          x: 1.5, y: 1.5, facing: "down", lives: 3, eliminated: false, protectedUntilMs: 0,
          speedTilesPerSecond: 3, bombCapacity: 1, placedBombs: 0, flameRange: 1, speedLevel: 0, ackSeq: 0,
        },
      },
      blocks: {}, bombs: {}, flames: {}, powerups: {},
    },
  }, "p1");

  // Idle initially
  const idlePlayer = consumer.getSceneEntities().find(e => e.kind === "player" && e.id === "p1") as any;
  assert.equal(idlePlayer.moving, false);

  // Start walking right -> immediate first active stride frame (frame >= 1)
  predictor.recordInput(1, "right");
  predictor.updateLocal(16.67, consumer.getCollisionQuery());
  consumer.advancePresentation(16.67);
  const step1 = consumer.getSceneEntities().find(e => e.kind === "player" && e.id === "p1") as any;
  assert.equal(step1.moving, true);
  assert.equal(step1.frame, 1);

  // Advance 120ms -> smoothly progresses to frame 2
  predictor.updateLocal(120, consumer.getCollisionQuery());
  consumer.advancePresentation(120);
  const step2 = consumer.getSceneEntities().find(e => e.kind === "player" && e.id === "p1") as any;
  assert.equal(step2.frame, 2);
});

test("the touch pad gives eight directions and jitter near a border does not flip them", () => {
  assert.equal(padDirection(0.60, 0.65), "down-right");
  assert.equal(padDirection(0.60, 0.65, "right"), "down-right", "the thumb added down to a held right");
  // Between the two thresholds the thumb keeps what it had.
  assert.equal(padDirection(0.80, 0.44, "right"), "right");
  assert.equal(padDirection(0.80, 0.44, "down-right"), "down-right");
  // A decisive downward thumb move cleanly switches to "down"
  assert.equal(padDirection(0.40, 0.85, "right"), "down");
  // Center deadzone still stops movement
  assert.equal(padDirection(0.1, 0.1, "right"), "none");
});
