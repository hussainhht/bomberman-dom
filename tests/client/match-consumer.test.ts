import assert from "node:assert/strict";
import test from "node:test";
import {
  AuthoritativeMatchConsumer,
  MATCH_TIME_LIMIT_MS,
  type GameStartPayload,
  type GameUpdatePayload,
  type GameEndPayload,
} from "../../src/client/arena/match-consumer.js";
import { cellCenter } from "../../src/client/arena/geometry.js";

function createSampleStartPayload(): GameStartPayload {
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

test("remote walk follows the paced match clock, then stops on underrun and at rest", () => {
  const consumer = new AuthoritativeMatchConsumer({ localPlayerId: "player-walter" });
  const start = createSampleStartPayload();
  consumer.applyGameStart("match-walk", 0, 0, 0, start);
  const remote = () => {
    const player = consumer.getSceneEntities().find(p => p.id === "player-jesse");
    assert.ok(player?.kind === "player");
    return player;
  };
  assert.equal(remote()?.moving, false);

  // Feed received snapshots and frame deltas, as the live rAF loop does. The
  // browser may have been open for minutes; only match-relative time is used.
  const frames = new Set<number | undefined>();
  let previousX = 11.5;
  for (let step = 1; step <= 8; step++) {
    const players = structuredClone(start.state.players);
    players["player-jesse"]!.x -= step * 0.15;
    consumer.applyGameUpdate("match-walk", step, step * 3, step * 50, { state: { players } });
    consumer.advancePresentation(16);
    const player = remote();
    assert.ok(player?.kind === "player");
    assert.equal(player.moving, true);
    assert.equal(player.facing, "left");
    assert.ok(player.x < previousX);
    previousX = player.x;
    frames.add(player.frame);
    consumer.advancePresentation(16);
    assert.equal(remote()?.moving, true);
    consumer.advancePresentation(18);
  }
  assert.ok(frames.size >= 3, "remote walk advances through multiple sprite frames");

  const lastX = remote()?.x;
  consumer.advancePresentation(5000);
  assert.equal(remote()?.x, lastX);
  assert.equal(remote()?.moving, false, "no walking while held at the latest sample");

  const stopped = structuredClone(start.state.players);
  stopped["player-jesse"]!.x -= 8 * 0.15;
  consumer.applyGameUpdate("match-walk", 9, 27, 450, { state: { players: stopped } });
  consumer.advancePresentation(16);
  assert.equal(remote()?.moving, false, "identical authoritative positions stay idle");

  consumer.clear();
  consumer.applyGameStart("match-next", 0, 0, 0, start);
  assert.equal(remote()?.x, 11.5);
  assert.equal(remote()?.moving, false, "a new match clears display time and samples");
});

test("early snapshot delivery does not advance remote display ahead of frame time", () => {
  const consumer = new AuthoritativeMatchConsumer({ localPlayerId: "player-walter" });
  const start = createSampleStartPayload();
  consumer.applyGameStart("match-jitter", 0, 0, 0, start);
  const update = (seq: number, time: number) => {
    const players = structuredClone(start.state.players);
    players["player-jesse"]!.x -= time * 0.003;
    consumer.applyGameUpdate("match-jitter", seq, seq * 3, time, { state: { players } });
  };
  const x = () => consumer.getSceneEntities().find(p => p.id === "player-jesse")!.x;
  update(1, 50);
  consumer.advancePresentation(16);
  consumer.advancePresentation(16);
  const before = x();
  update(2, 100); // This packet arrives early, before the first interval finishes.
  assert.equal(x(), before, "packet arrival alone must not advance display time");
  consumer.advancePresentation(16);
  assert.ok(Math.abs(before - x() - 0.048) < 1e-6);
  consumer.advancePresentation(16);
  assert.ok(Math.abs(before - x() - 0.096) < 1e-6, "crossing a snapshot boundary stays smooth");
  update(3, 2000); // A long stall outlives the retained interpolation history.
  assert.ok(Number.isFinite(x()));
  assert.ok(x() < before - 1, "long stalls recover onto the retained timeline");
});

test("applyGameStart initializes map, players, and prediction/interpolation baselines", () => {
  const consumer = new AuthoritativeMatchConsumer({ localPlayerId: "player-walter" });
  const startPayload = createSampleStartPayload();

  const ok = consumer.applyGameStart("match-1", 0, 0, 0, startPayload);
  assert.equal(ok, true);
  assert.equal(consumer.getLastSeq(), 0);
  assert.equal(consumer.getMatchTimeMs(), 0);
  assert.equal(consumer.isCaptureIncomplete(), false);
  assert.equal(consumer.isMatchFinished(), false);

  // Remaining time HUD shows full 05:00
  assert.equal(consumer.getFormattedRemainingTime(), "05:00");

  // Collision query checks border wall and interior blocks
  const collision = consumer.getCollisionQuery();
  assert.equal(collision.isBlocked(0, 0), true); // Border wall
  assert.equal(collision.isBlocked(3, 1), true); // Block 1
  assert.equal(collision.isBlocked(1, 1), false); // Open spawn cell

  // Scene entities include walls, blocks, and players
  const entities = consumer.getSceneEntities(0);
  const players = entities.filter((e) => e.kind === "player");
  assert.equal(players.length, 2);

  const localP = players.find((p) => p.id === "player-walter");
  assert.ok(localP);
  assert.equal(localP.name, "Heisenberg");
  assert.equal(localP.lives, 3);
  assert.equal(localP.protected, false);
});

test("stale and duplicate sequence updates are ignored atomically", () => {
  const consumer = new AuthoritativeMatchConsumer({ localPlayerId: "player-walter" });
  consumer.applyGameStart("match-1", 0, 0, 0, createSampleStartPayload());

  const updatePayload: GameUpdatePayload = {
    state: {
      players: {
        "player-walter": {
          id: "player-walter",
          nickname: "Heisenberg",
          characterId: "walter_white",
          appearance: "walter",
          x: 1.8,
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

  // Valid update seq 1
  const ok1 = consumer.applyGameUpdate("match-1", 1, 6, 100, updatePayload);
  assert.equal(ok1, true);
  assert.equal(consumer.getLastSeq(), 1);

  // Stale update seq 1 (duplicate) -> rejected
  const dup = consumer.applyGameUpdate("match-1", 1, 6, 100, updatePayload);
  assert.equal(dup, false);

  // Stale update seq 0 -> rejected
  const old = consumer.applyGameUpdate("match-1", 0, 0, 0, updatePayload);
  assert.equal(old, false);

  // Wrong match ID -> rejected
  const wrongMatch = consumer.applyGameUpdate("match-other", 2, 12, 200, updatePayload);
  assert.equal(wrongMatch, false);
  assert.equal(consumer.getLastSeq(), 1);
});

test("gap in sequence numbers applies full snapshot and marks capture incomplete", () => {
  const consumer = new AuthoritativeMatchConsumer({ localPlayerId: "player-walter" });
  consumer.applyGameStart("match-1", 0, 0, 0, createSampleStartPayload());

  // Expected seq was 1, but we receive seq 3 (gap!)
  const gapPayload: GameUpdatePayload = {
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
          lives: 2,
          eliminated: false,
          protectedUntilMs: 1600,
          bombCapacity: 1,
          placedBombs: 0,
          flameRange: 1,
          speedTilesPerSecond: 3.0,
          speedLevel: 0,
        },
      },
    },
  };

  const ok = consumer.applyGameUpdate("match-1", 3, 18, 300, gapPayload);
  assert.equal(ok, true);
  assert.equal(consumer.getLastSeq(), 3);
  // Must be marked incomplete per MATCH_SYNC.md!
  assert.equal(consumer.isCaptureIncomplete(), true);

  // Live state is recovered: lives updated to 2, protected Until 1600
  const entities = consumer.getSceneEntities(300);
  const walter = entities.find((e) => e.id === "player-walter");
  assert.ok(walter && walter.kind === "player");
  assert.equal(walter.lives, 2);
  assert.equal(walter.protected, true);
});

test("authoritative bombs, flames, destroyed blocks, and pickups update scene entities", () => {
  const consumer = new AuthoritativeMatchConsumer({ localPlayerId: "player-walter" });
  consumer.applyGameStart("match-1", 0, 0, 0, createSampleStartPayload());

  const update: GameUpdatePayload = {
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
          bombCapacity: 2,
          placedBombs: 1,
          flameRange: 2,
          speedTilesPerSecond: 3.45,
          speedLevel: 1,
        },
      },
      blocks: {
        // block-1 was destroyed, only block-2 remains
        "block-2": { x: 5, y: 1 },
      },
      bombs: {
        "bomb-1": {
          id: "bomb-1",
          ownerPlayerId: "player-walter",
          x: 2,
          y: 1,
          placedAtMs: 1000,
          explodeAtMs: 4000,
          range: 2,
        },
      },
      flames: {
        "flame-1": {
          id: "flame-1",
          cells: [
            { x: 3, y: 1 },
            { x: 4, y: 1 },
          ],
          startedAtMs: 4000,
          endsAtMs: 4500,
        },
      },
      powerups: {
        "pickup-1": {
          id: "pickup-1",
          x: 3,
          y: 2,
          kind: "speed",
        },
      },
    },
    transitions: [
      {
        kind: "block_destroyed",
        matchTimeMs: 4000,
        blockId: "block-1",
      },
    ],
  };

  consumer.applyGameUpdate("match-1", 1, 60, 4100, update);

  const entities = consumer.getSceneEntities(4100);

  // Block 1 is gone, Block 2 remains
  assert.ok(!entities.some((e) => e.id === "block-1"));
  assert.ok(entities.some((e) => e.id === "block-2"));

  // Bomb 1 appears
  assert.ok(entities.some((e) => e.id === "bomb-1" && e.kind === "bomb"));

  // Flame cells appear
  assert.ok(entities.some((e) => e.id === "flame-1-3-1" && e.kind === "flame"));
  assert.ok(entities.some((e) => e.id === "flame-1-4-1" && e.kind === "flame"));

  // Speed pickup appears
  const pickup = entities.find((e) => e.id === "pickup-1");
  assert.ok(pickup && pickup.kind === "pickup");
  assert.equal(pickup.pickup, "speed");

  // Transitions preserved
  assert.equal(consumer.getPreservedTransitions().length, 1);
  assert.equal(consumer.getPreservedTransitions()[0]!.kind, "block_destroyed");

  // Walter upgrades reflected
  const walter = entities.find((e) => e.id === "player-walter");
  assert.ok(walter && walter.kind === "player");
  assert.deepEqual(walter.upgrades, {
    bombCapacity: 2,
    placedBombs: 1,
    flameRange: 2,
    speedLevel: 1,
  });
});

test("applyGameEnd sets outcome, freezes state, and halts local prediction", () => {
  const consumer = new AuthoritativeMatchConsumer({ localPlayerId: "player-walter" });
  consumer.applyGameStart("match-1", 0, 0, 0, createSampleStartPayload());

  const endPayload: GameEndPayload = {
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
          lives: 2,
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
      outcome: {
        kind: "winner",
        winnerPlayerId: "player-walter",
        reason: "last_player_standing",
        endedAtMatchTimeMs: 142500,
      },
    },
  };

  const ok = consumer.applyGameEnd("match-1", 10, 8550, 142500, endPayload);
  assert.equal(ok, true);
  assert.equal(consumer.isMatchFinished(), true);

  const outcome = consumer.getOutcome();
  assert.ok(outcome);
  assert.equal(outcome.kind, "winner");
  assert.equal(outcome.winnerPlayerId, "player-walter");
  assert.equal(outcome.reason, "last_player_standing");
  assert.equal(outcome.endedAtMatchTimeMs, 142500);

  // Time is frozen at 142,500 ms -> format ~ "02:38"
  assert.equal(consumer.getFormattedRemainingTime(), "02:38");

  // Jesse is eliminated
  const entities = consumer.getSceneEntities();
  const jesse = entities.find((e) => e.id === "player-jesse");
  assert.ok(jesse && jesse.kind === "player");
  assert.equal(jesse.lives, 0);
  assert.equal(jesse.eliminated, true);

  // Further updates are ignored
  const lateUpdate: GameUpdatePayload = {
    state: { players: {} },
  };
  const ignored = consumer.applyGameUpdate("match-1", 11, 8560, 143000, lateUpdate);
  assert.equal(ignored, false);
});
