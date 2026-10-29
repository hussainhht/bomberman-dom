import assert from "node:assert/strict";
import test from "node:test";
import { generateMap, getTile } from "../../src/game/map.js";
import { BASE_SPEED_TILES_PER_SECOND, movePlayer, type MovementCollision, type MovementState } from "../../src/game/movement.js";
import {
  createMovementMatch,
  MAX_BACKLOG_STEPS,
  MATCH_LIMIT_MS,
  MAX_PENDING_INTENTS,
  PUBLISH_EVERY_STEPS,
  STEP_INTERVAL_MS,
} from "../../src/server/movement-match.js";
import type { MoveDirection } from "../../src/shared/protocol/game.js";

const bader = "11111111-1111-4111-8111-111111111111";
const qasim = "22222222-2222-4222-8222-222222222222";
const START = 1000;
const NEAR = 1e-6;
// One base-speed step: 3 tiles/s over 1,000/60 ms.
const STEP_TILES = BASE_SPEED_TILES_PER_SECOND * STEP_INTERVAL_MS / 1000;

// Server-process monotonic time of the end of step k, computed the way the match does.
const at = (steps: number) => START + steps * STEP_INTERVAL_MS;

function seedWhere(predicate: (tile: (x: number, y: number) => string | undefined) => boolean): number {
  for (let seed = 1; seed < 5000; seed++) {
    const map = generateMap(seed);
    if (predicate((x, y) => getTile(map, x, y))) return seed;
  }
  throw new Error("no seed found");
}
// Cells (2, 1) and (3, 1) are always clear; with (4, 1) clear too, a body can travel
// three tiles right from the first corner.
const OPEN_SEED = seedWhere(tile => tile(4, 1) === "floor");
// A block sits at (4, 1): travelling right from (1.5, 1.5) must stop flush against it.
const BLOCK_SEED = seedWhere(tile => tile(4, 1) === "block");

function create(seed = OPEN_SEED) {
  return createMovementMatch({
    matchId: "match_44444444-4444-4444-8444-444444444444",
    roomId: "room_33333333-3333-4333-8333-333333333333",
    settingId: "super_meth_lab",
    players: [{ id: bader, nickname: "Bader" }, { id: qasim, nickname: "Qasim" }],
    seed,
    startedAtMs: START,
  });
}
const position = (match: ReturnType<typeof create>, id = bader) => {
  const p = match.players()[id]!;
  return { x: p.x, y: p.y };
};
// Normal operation: the driver wakes about once per step, never in one large jump.
function run(match: ReturnType<typeof create>, toStep: number, fromStep = 0) {
  for (let step = fromStep + 1; step <= toStep; step++) match.advance(at(step));
}
// Refresh `direction` every 100 ms (six steps) up to `steps`, as the client schedules it.
function hold(match: ReturnType<typeof create>, id: string, direction: MoveDirection, firstSeq: number, steps: number, fromStep = 0) {
  let seq = firstSeq;
  for (let step = fromStep; step < fromStep + steps; step += 6) {
    assert.equal(match.submit(id, { inputSeq: seq++, direction }, at(step)).status, "accepted");
    match.advance(at(Math.min(step + 6, fromStep + steps)));
  }
  return seq;
}
function collisionFor(seed: number): MovementCollision {
  const map = generateMap(seed);
  return { isSolid: (x, y) => getTile(map, x, y) !== "floor", hasBomb: () => false };
}

test("a valid intention reaches Qasim's movePlayer and the server position equals his rule result", () => {
  const match = create();
  assert.deepEqual(match.submit(bader, { inputSeq: 1, direction: "right" }, START), { status: "accepted", inputSeq: 1 });
  match.advance(at(6));
  // Reproduce the same six fixed steps directly with the rule module.
  const collision = collisionFor(OPEN_SEED);
  let expected: MovementState = { x: 1.5, y: 1.5, bombExitCells: [] };
  for (let i = 0; i < 6; i++) {
    expected = movePlayer({ movement: expected, direction: "right", speed: BASE_SPEED_TILES_PER_SECOND, elapsedMs: STEP_INTERVAL_MS, collision }).movement;
  }
  assert.deepEqual(position(match), { x: expected.x, y: expected.y });
  // The MESSAGES.md worked example: 100 ms at 3 tiles/s through clear space gives 1.8.
  assert.ok(Math.abs(position(match).x - 1.8) < NEAR);
  assert.equal(position(match).y, 1.5);
  // Nobody else moved: identity is the sender's.
  const opposite = match.startMessage().payload.map;
  assert.deepEqual(position(match, qasim), { x: opposite.columns - 1.5, y: opposite.rows - 1.5 });
});

test("movement into free space succeeds and one second of server time covers three tiles", () => {
  const match = create();
  hold(match, bader, "right", 1, 60);
  assert.equal(match.tick, 60);
  assert.ok(Math.abs(match.matchTimeMs - 1000) < NEAR);
  assert.ok(Math.abs(position(match).x - 4.5) < NEAR, String(position(match).x));
});

test("walls and map edges stop the body flush; further steps never penetrate", () => {
  const match = create();
  hold(match, bader, "left", 1, 60);
  assert.ok(Math.abs(position(match).x - 1.35) < NEAR);
  hold(match, bader, "up", 100, 60, 60);
  assert.ok(Math.abs(position(match).y - 1.35) < NEAR);
  const { columns, rows } = match.startMessage().payload.map;
  // The opposite-corner player cannot leave the grid to the right or the bottom.
  hold(match, qasim, "right", 1, 60, 120);
  hold(match, qasim, "down", 100, 60, 180);
  const q = position(match, qasim);
  assert.ok(Math.abs(q.x - (columns - 1 - 0.35)) < NEAR && Math.abs(q.y - (rows - 1 - 0.35)) < NEAR, JSON.stringify(q));
});

test("an intact block stops the body flush and the block stays impassable", () => {
  const match = create(BLOCK_SEED);
  assert.ok(match.startMessage().payload.map.blocks.some(b => b.x === 4 && b.y === 1));
  hold(match, bader, "right", 1, 120);
  assert.ok(Math.abs(position(match).x - (4 - 0.35)) < NEAR, String(position(match).x));
  assert.equal(position(match).y, 1.5);
});

test("corner assistance is decided by the rule module: a 0.2-tile offset slides past a pillar", () => {
  const match = create();
  // Drop down 0.2 tile, so the body straddles rows 1 and 2 beside the pillar at (2, 2).
  hold(match, bader, "down", 1, 4);
  assert.ok(Math.abs(position(match).y - 1.7) < NEAR);
  match.submit(bader, { inputSeq: 10, direction: "none" }, at(4));
  match.advance(at(5));
  hold(match, bader, "right", 11, 36, 5);
  const { x, y } = position(match);
  assert.ok(x > 2.5, `expected to pass the pillar, x = ${x}`);
  // The rule module slid the body out of the pillar's row; the adapter added nothing.
  assert.ok(y < 1.7 - NEAR && y + 0.35 <= 2 + NEAR, `expected to clear row 2, y = ${y}`);
});

test("distance depends on supplied server time, not on how many packets or passes carried it", () => {
  const one = create();
  one.submit(bader, { inputSeq: 1, direction: "right" }, START);
  one.advance(at(24));

  const spammed = create();
  for (let seq = 1; seq <= 50; seq++) spammed.submit(bader, { inputSeq: seq, direction: "right" }, START);
  spammed.advance(at(24));

  const stepwise = create();
  stepwise.submit(bader, { inputSeq: 1, direction: "right" }, START);
  for (let step = 1; step <= 24; step++) stepwise.advance(at(step));

  assert.deepEqual(position(spammed), position(one));
  assert.deepEqual(position(stepwise), position(one));
  assert.ok(Math.abs(position(one).x - (1.5 + 1.2)) < NEAR);
  // Twice the elapsed time under the same held input moves twice as far.
  const longer = create();
  longer.submit(bader, { inputSeq: 1, direction: "right" }, START);
  run(longer, 30);
  // The pass at the 500 ms deadline finds the input expired, so the last step is not
  // run: travel stops at or before the deadline, never beyond it.
  assert.ok(Math.abs((position(longer).x - 1.5) - (1.5 - STEP_TILES)) < NEAR, String(position(longer).x));
});

test("a fresh direction change applies at the next step and the previous direction ends there", () => {
  const match = create();
  match.submit(bader, { inputSeq: 1, direction: "down" }, START);
  match.advance(at(3));
  const afterDown = position(match);
  assert.ok(Math.abs(afterDown.y - 1.65) < NEAR && afterDown.x === 1.5);
  // Received during step 3's interval: it cannot be backdated into steps 0-3.
  match.submit(bader, { inputSeq: 2, direction: "right" }, at(3) - 1);
  match.advance(at(3));
  assert.deepEqual(position(match), afterDown);
  match.advance(at(4));
  const turned = position(match);
  assert.ok(turned.x > afterDown.x && Math.abs(turned.y - afterDown.y) < NEAR, JSON.stringify([afterDown, turned]));
});

test("held-direction refreshes every 100 ms keep movement going; without them it stops at the 500 ms boundary", () => {
  const refreshed = create();
  hold(refreshed, bader, "right", 1, 60);
  assert.ok(Math.abs(position(refreshed).x - 4.5) < NEAR);

  const unrefreshed = create();
  unrefreshed.submit(bader, { inputSeq: 1, direction: "right" }, START);
  run(unrefreshed, 60);
  // Travel stops at the 500 ms deadline (at most one step short of 1.5 tiles).
  const stopped = position(unrefreshed).x;
  assert.ok(stopped <= 3.0 + NEAR && stopped >= 3.0 - STEP_TILES - NEAR, String(stopped));
  const snapshot = unrefreshed.players()[bader]!;
  assert.equal(snapshot.movement.direction, "none");
  assert.equal(snapshot.movement.expiresAtServerTimeMs, START + 500);
  run(unrefreshed, 120, 60);
  assert.equal(position(unrefreshed).x, stopped);
});

test("input is live strictly before the deadline and expired at it; late catch-up cannot restore it", () => {
  const match = create();
  match.submit(bader, { inputSeq: 1, direction: "right" }, START);
  // One pass that arrives long after the deadline: expired input is cleared first.
  match.advance(START + 2000, 5);
  assert.deepEqual(position(match), { x: 1.5, y: 1.5 });
  assert.equal(match.players()[bader]!.movement.direction, "none");
  assert.equal(match.players()[bader]!.movement.settledInputSeq, 1);
});

test("fresh input after an expiry stop resumes from the current position without replaying the gap", () => {
  const match = create();
  match.submit(bader, { inputSeq: 1, direction: "right" }, START);
  run(match, 60);
  const stopped = position(match);
  run(match, 180, 60);
  assert.deepEqual(position(match), stopped);
  match.submit(bader, { inputSeq: 2, direction: "right" }, at(180));
  run(match, 186, 180);
  const resumed = position(match);
  assert.ok(Math.abs(resumed.x - stopped.x - 0.3) < NEAR, JSON.stringify([stopped, resumed]));
});

test("an explicit stop prevents further movement and settles", () => {
  const match = create();
  match.submit(bader, { inputSeq: 1, direction: "right" }, START);
  run(match, 6);
  match.submit(bader, { inputSeq: 2, direction: "none" }, at(6));
  run(match, 7, 6);
  const stopped = position(match);
  run(match, 60, 7);
  assert.deepEqual(position(match), stopped);
  const state = match.players()[bader]!;
  assert.deepEqual([state.movement.direction, state.movement.settledInputSeq, state.movement.acceptedInputSeq], ["none", 2, 2]);
});

test("duplicate, older, wrong-player and departed input cannot change direction or renew expiry", () => {
  const match = create();
  assert.equal(match.submit(bader, { inputSeq: 5, direction: "right" }, START).status, "accepted");
  for (const seq of [5, 4, 1]) {
    assert.deepEqual(match.submit(bader, { inputSeq: seq, direction: "left" }, START + 400), { status: "ignored", reason: "stale_sequence" });
  }
  assert.deepEqual(match.submit("33333333-3333-4333-8333-333333333333", { inputSeq: 1, direction: "up" }, START), { status: "ignored", reason: "not_participant" });
  // The rejected 400 ms duplicates did not renew the original 500 ms deadline.
  assert.equal(match.players()[bader]!.movement.expiresAtServerTimeMs, START + 500);
  run(match, 60);
  // Had the stale duplicates renewed the deadline, the body would have gone on past 3.0.
  assert.ok(position(match).x <= 3.0 + NEAR);
  assert.equal(match.depart(qasim), true);
  assert.deepEqual(match.submit(qasim, { inputSeq: 1, direction: "up" }, at(60)), { status: "ignored", reason: "departed" });
  assert.equal(match.depart(qasim), false);
});

test("a departed player's input is cleared at once and their body stays where it was", () => {
  const match = create();
  match.submit(qasim, { inputSeq: 1, direction: "left" }, START);
  match.advance(at(6));
  const before = position(match, qasim);
  match.depart(qasim);
  match.advance(at(60));
  assert.deepEqual(position(match, qasim), before);
  assert.equal(match.players()[qasim]!.movement.direction, "none");
  assert.equal(match.activeCount(), 1);
});

test("routine snapshots publish every third completed step with one increasing sequence", () => {
  const match = create();
  const start = match.startMessage();
  assert.deepEqual([start.seq, start.tick, start.matchTimeMs], [0, 0, 0]);
  const published = match.advance(at(10));
  assert.deepEqual(published.map(m => [m.seq, m.tick]), [[1, 3], [2, 6], [3, 9]]);
  assert.equal(PUBLISH_EVERY_STEPS, 3);
  for (const message of published) assert.ok(Math.abs(message.matchTimeMs - message.tick * STEP_INTERVAL_MS) < NEAR);
  // Every publication is the complete players dictionary, not a per-request message.
  assert.deepEqual(Object.keys(published[0]!.payload.state.players), [bader, qasim]);
});

test("snapshot confirmation settles only after application and keeps clocks in separate domains", () => {
  const match = create();
  match.submit(bader, { inputSeq: 1, direction: "right" }, START + 4);
  let state = match.players()[bader]!;
  // Admitted but not yet applied: accepted, not settled.
  assert.deepEqual([state.movement.acceptedInputSeq, state.movement.settledInputSeq], [1, 0]);
  match.advance(at(1));
  // Received after step 0 began, so it waits for step 1.
  assert.equal(match.players()[bader]!.movement.settledInputSeq, 0);
  match.advance(at(2));
  state = match.players()[bader]!;
  assert.deepEqual([state.movement.settledInputSeq, state.movement.direction], [1, "right"]);
  assert.ok(Math.abs(state.movement.appliedAtMatchTimeMs - STEP_INTERVAL_MS) < NEAR);
  assert.equal(state.movement.expiresAtServerTimeMs, START + 504);
  assert.equal(state.facing, "right");
});

test("a backlog beyond 1,000 ms discards only the oldest whole steps and advances no logical time for them", () => {
  const match = create();
  assert.equal(MAX_BACKLOG_STEPS, 60);
  match.advance(at(130), 0);
  assert.equal(match.tick, 0);
  assert.equal(match.discardedSteps, 70);
  const published = match.advance(at(130));
  assert.equal(match.tick, 60);
  assert.equal(published.length, 20);
  assert.equal(match.discardedSteps, 70);
});

test("many admitted intentions between steps stay within the bounded queue and settle in order", () => {
  const match = create();
  for (let seq = 1; seq <= MAX_PENDING_INTENTS * 4; seq++) match.submit(bader, { inputSeq: seq, direction: seq % 2 ? "right" : "down" }, START);
  const before = match.players()[bader]!;
  assert.equal(before.movement.acceptedInputSeq, MAX_PENDING_INTENTS * 4);
  assert.equal(before.movement.settledInputSeq, MAX_PENDING_INTENTS * 3);
  match.advance(at(1));
  const after = match.players()[bader]!;
  assert.equal(after.movement.settledInputSeq, MAX_PENDING_INTENTS * 4);
  assert.equal(after.movement.direction, "down");
});

test("the start message holds explicit map data and corner starts converted to centres once", () => {
  const start = create().startMessage();
  const { map, state } = start.payload;
  assert.equal(map.walls.length, map.rows);
  assert.deepEqual(map.starts[bader], { x: 1, y: 1 });
  assert.deepEqual([state.players[bader]!.x, state.players[bader]!.y], [1.5, 1.5]);
  assert.deepEqual([state.players[qasim]!.x, state.players[qasim]!.y], [map.columns - 1.5, map.rows - 1.5]);
  assert.equal(state.players[bader]!.speedTilesPerSecond, 3);
  for (const block of map.blocks) assert.equal(map.walls[block.y]![block.x], ".");
});

test("the start publishes the Approved 300,000 ms limit at match time zero, equal to step 18,000", () => {
  const start = create().startMessage();
  assert.equal(MATCH_LIMIT_MS, 300_000);
  assert.deepEqual(start.payload.configuration, { matchLimitMs: 300_000 });
  assert.deepEqual([start.seq, start.tick, start.matchTimeMs], [0, 0, 0]);
  assert.equal(Math.round(MATCH_LIMIT_MS / STEP_INTERVAL_MS), 18_000);
  // The same fixed limit for any roster, map and seed; the match itself carries no other deadline.
  const four = createMovementMatch({
    matchId: "match_55555555-5555-4555-8555-555555555555", roomId: "room_33333333-3333-4333-8333-333333333333",
    settingId: "desert_rv", seed: 99, startedAtMs: START,
    players: [bader, qasim, "33333333-3333-4333-8333-333333333333", "44444444-4444-4444-8444-444444444444"].map((id, index) => ({ id, nickname: `P${index + 1}` })),
  });
  assert.deepEqual(four.startMessage().payload.configuration, { matchLimitMs: 300_000 });
});

test("logical match time advances only with executed steps, never with wall time or pass count", () => {
  const stepwise = create();
  const burst = create();
  const stepwiseTimes = stepwise.advance(at(0)).concat(...Array.from({ length: 30 }, (_, i) => stepwise.advance(at(i + 1))));
  const burstTimes = burst.advance(at(30));
  assert.deepEqual(burstTimes.map(m => [m.tick, m.matchTimeMs]), stepwiseTimes.map(m => [m.tick, m.matchTimeMs]));
  assert.ok(Math.abs(burst.matchTimeMs - 30 * STEP_INTERVAL_MS) < NEAR);
  // A server stall of 100 s executes only the retained 60 steps: match time is one second, not 100.
  const stalled = create();
  stalled.advance(at(6000));
  assert.equal(stalled.tick, MAX_BACKLOG_STEPS);
  assert.ok(Math.abs(stalled.matchTimeMs - 1000) < NEAR, `matchTimeMs = ${stalled.matchTimeMs}`);
  assert.ok(stalled.matchTimeMs < MATCH_LIMIT_MS);
  // The stall is fully drained: another pass at the same supplied time executes and publishes nothing.
  assert.equal(stalled.advance(at(6000)).length, 0);
  assert.equal(stalled.tick, MAX_BACKLOG_STEPS);
});

test("a completed step yields at most one publication: stepOnce returns one message or none, ticks never repeat", () => {
  const match = create();
  const published: { seq: number; tick: number }[] = [];
  let steps = 0;
  while (match.hasDue(at(61))) {
    const before = match.tick;
    const message = match.stepOnce(at(61));
    steps++;
    assert.equal(match.tick, before + 1, "exactly one step per call");
    if (message) published.push({ seq: message.seq, tick: message.tick });
  }
  assert.equal(steps, 61);
  assert.deepEqual(published.map(m => m.tick), Array.from({ length: 20 }, (_, i) => (i + 1) * 3));
  assert.deepEqual(published.map(m => m.seq), published.map((_, i) => i + 1), "one shared increasing sequence");
  assert.equal(new Set(published.map(m => m.tick)).size, published.length);
  // Catch-up through advance() obeys the same bound: floor(steps / 3) publications for N steps.
  const caught = create().advance(at(40));
  assert.equal(caught.length, Math.floor(40 / PUBLISH_EVERY_STEPS));
  assert.equal(new Set(caught.map(m => m.tick)).size, caught.length);
});

test("a fresh match has its own timing: sequence, tick, match time, cadence and discard counters start over", () => {
  const first = create();
  first.advance(at(130)); // cap discards 70 steps, then 60 execute
  first.advance(at(130));
  assert.equal(first.tick, 60);
  assert.equal(first.discardedSteps, 70);
  const second = createMovementMatch({
    matchId: "match_55555555-5555-4555-8555-555555555555", roomId: "room_33333333-3333-4333-8333-333333333333",
    settingId: "super_meth_lab", seed: OPEN_SEED, startedAtMs: at(130),
    players: [{ id: bader, nickname: "Bader" }, { id: qasim, nickname: "Qasim" }],
  });
  const start = second.startMessage();
  assert.deepEqual([start.seq, start.tick, start.matchTimeMs, start.payload.configuration.matchLimitMs], [0, 0, 0, 300_000]);
  assert.deepEqual([second.tick, second.matchTimeMs, second.discardedSteps], [0, 0, 0]);
  const published = second.advance(at(130) + 7 * STEP_INTERVAL_MS);
  assert.deepEqual(published.map(m => [m.seq, m.tick]), [[1, 3], [2, 6]]);
  assert.notEqual(published[0]!.matchId, first.matchId);
  // Nothing carried over: the earlier match's state is unchanged by the later one.
  assert.equal(first.tick, 60);
});

test("the published grid is the selected square size", () => {
  for (const mapSize of [15, 13, 11] as const) {
    const start = createMovementMatch({
      matchId: "match_66666666-6666-4666-8666-666666666666",
      roomId: "room_33333333-3333-4333-8333-333333333333",
      settingId: "super_meth_lab",
      mapSize,
      players: [{ id: bader, nickname: "Bader" }, { id: qasim, nickname: "Qasim" }],
      seed: 3,
      startedAtMs: START,
    }).startMessage();
    const { map, state } = start.payload;
    assert.equal(map.columns, mapSize);
    assert.equal(map.rows, mapSize);
    assert.equal(map.walls.length, mapSize);
    for (const row of map.walls) assert.equal(row.length, mapSize);
    assert.deepEqual(map.starts[bader], { x: 1, y: 1 });
    assert.deepEqual(map.starts[qasim], { x: mapSize - 2, y: mapSize - 2 });
    assert.deepEqual([state.players[qasim]!.x, state.players[qasim]!.y], [mapSize - 1.5, mapSize - 1.5]);
  }
});
