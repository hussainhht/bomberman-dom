import assert from "node:assert/strict";
import test from "node:test";
import { LOBBY_OBJECTS, LOBBY_SPAWNS, LOBBY_EXIT, LOBBY_APPROACH, LOBBY_FEET, LOBBY_RESTAURANT_COLUMNS, LOBBY_ROWS,
  lobbyBodyFits, lobbyBoardingRoute, moveInLobby, type LobbyPoint } from "../../src/shared/lobby-world.js";
import type { Direction } from "../../src/game/movement.js";
import { LobbyPresenter, LOBBY_SPRITES, lobbySprite, routePoint, type Facing } from "../../src/client/screens/lobby-presentation.js";

/** Places a body can stand, on a fine grid over the dining room. */
const standing: LobbyPoint[] = [];
for (let y = 0.1; y < LOBBY_ROWS; y += 0.2) for (let x = 0.1; x < LOBBY_RESTAURANT_COLUMNS; x += 0.2) {
  if (lobbyBodyFits({ x, y })) standing.push({ x, y });
}
const walk = (from: LobbyPoint, direction: Direction, steps = 120) => {
  let point = from;
  for (let step = 0; step < steps; step++) point = moveInLobby(point, direction, 0.05);
  return point;
};

test("feet stop flush against the painted furniture, walls and the boarding gate", () => {
  const object = (id: string) => LOBBY_OBJECTS.find(item => item.id === id)!;
  const near = (actual: number, expected: number, message: string) => assert.ok(Math.abs(actual - expected) < 1e-4, `${message}: ${actual} instead of ${expected}`);
  const booth = object("booth-0-0"), lower = object("booth-0-1"), counter = object("counter");
  near(walk({ x: 1.5, y: 5.8 }, "left").x, object("wall-w").width + LOBBY_FEET.halfWidth, "west wall");
  near(walk({ x: 1.7, y: 5.8 }, "up").y, booth.y + booth.height + LOBBY_FEET.above, "south side of a booth");
  near(walk({ x: 1.7, y: 5.8 }, "down").y, lower.y - LOBBY_FEET.below, "north side of a booth");
  near(walk({ x: 3.36, y: 4 }, "left").x, booth.x + booth.width + LOBBY_FEET.halfWidth, "east side of a booth");
  near(walk({ x: 10.5, y: 5 }, "up").y, counter.y + counter.height + LOBBY_FEET.above, "service counter");
  near(walk({ x: 10.5, y: 8.5 }, "down").y, object("wall-s").y - LOBBY_FEET.below, "south wall");
  near(walk(LOBBY_EXIT, "right").x, 14.95 - LOBBY_FEET.halfWidth, "boarding gate");
  for (const spawn of LOBBY_SPAWNS) assert.equal(lobbyBodyFits(spawn), true);
  assert.equal(lobbyBodyFits(LOBBY_APPROACH), false, "normal walking cannot enter the RV bay");
  assert.equal(lobbyBodyFits(LOBBY_APPROACH, true), true);
});

test("no step in any direction ends inside something, and diagonals walk at the same speed", () => {
  const directions: Direction[] = ["up", "down", "left", "right", "up-left", "left-down", "right-up", "down-right"];
  for (const point of standing) for (const direction of directions) {
    const next = moveInLobby(point, direction, 0.05);
    assert.equal(lobbyBodyFits(next), true, `${point.x},${point.y} ${direction}`);
    assert.ok(Math.hypot(next.x - point.x, next.y - point.y) <= 0.05 + 1e-9);
  }
  const open = { x: 10, y: 6 };
  const diagonal = moveInLobby(open, "down-right", 0.05);
  assert.ok(Math.abs(Math.hypot(diagonal.x - open.x, diagonal.y - open.y) - 0.05) < 1e-9);
  // A wall on one side leaves the other half of the diagonal free.
  const sliding = moveInLobby({ x: 10, y: 9.67 }, "down-right", 0.05);
  assert.ok(sliding.x > 10 && Math.abs(sliding.y - 9.67) < 1e-6);
});

test("everywhere someone can stand has a boarding route that never crosses furniture", () => {
  assert.ok(standing.length > 500);
  for (const start of standing) {
    const route = lobbyBoardingRoute(start);
    assert.deepEqual(route.at(-2), LOBBY_APPROACH, `${start.x},${start.y}`);
    assert.ok(route.some(point => point.x === LOBBY_EXIT.x && point.y === LOBBY_EXIT.y), "boarding uses the restaurant exit");
    // The last segment enters the RV on purpose; everything before it stays clear.
    const outside = route.slice(0, -1);
    for (let step = 0; step <= 100; step++) {
      assert.equal(lobbyBodyFits(routePoint(outside, step / 100).point, true), true, `${start.x},${start.y}`);
    }
  }
});

test("all five metadata contracts render four facings and varying idle sheet widths without changing the foot anchor", () => {
  for (const appearance of Object.keys(LOBBY_SPRITES) as (keyof typeof LOBBY_SPRITES)[]) {
    for (const facing of ["up", "right", "down", "left"] satisfies Facing[]) {
      const idle = lobbySprite(appearance, facing, false, 1200);
      const walk = lobbySprite(appearance, facing, true, 1200);
      assert.equal(idle.anchorX, 24); assert.equal(idle.anchorY, 56);
      assert.match(idle.spriteImage, /idle\.png/); assert.match(walk.spriteImage, /walk\.png/);
      assert.equal(walk.spriteSize, "288px 256px");
      assert.equal(idle.spriteSize, `${LOBBY_SPRITES[appearance].metadata.sheets.idle.columns * 48}px 256px`);
      assert.notEqual(lobbySprite(appearance, facing, true, 0).spritePosition, lobbySprite(appearance, facing, true, 120).spritePosition);
    }
  }
});

test("presentation interpolates only server samples, preserves facing at rest and catches up/cancels boarding", () => {
  const presenter = new LobbyPresenter();
  const players = [{ id: "one", nickname: "Walter", characterId: "walter_white", appearance: "walter" as const, isHost: true }];
  const args = { roomId: "room", players, localPlayerId: "one", phase: "countdown" as const, deadlineMs: 10000,
    snapshotTimeMs: 6000, nowMs: 6000, lobby: { columns: 12, rows: 8, positions: { one: { x: 3.5, y: 5.5, direction: "right" as const, settledInputSeq: 1 } } } };
  const first = presenter.sample(args)[0]!;
  assert.equal(first.local, true);
  assert.equal(presenter.sample({ ...args, nowMs: 6001 })[0], first, "unchanged avatars can skip a Rel3c publication");
  const next = { ...args, nowMs: 6075, snapshotTimeMs: 6050, lobby: { ...args.lobby, positions: { one: { ...args.lobby.positions.one, x: 3.65 } } } };
  const moving = presenter.sample(next)[0]!;
  assert.ok(moving.x > 3.5 && moving.x < 3.65); assert.equal(moving.moving, true);
  const stoppedOptions = { ...next, nowMs: 6200, lobby: { ...next.lobby, positions: { one: { ...next.lobby.positions.one, direction: "none" as const } } } };
  const stopped = presenter.sample(stoppedOptions)[0]!;
  assert.equal(stopped.moving, false); assert.equal(stopped.facing, "right");
  assert.equal(presenter.sample({ ...stoppedOptions, phase: "waiting", deadlineMs: null, nowMs: 6201 })[0]!.facing, "right", "cancellation preserves the last idle facing");
  assert.equal(presenter.sample({ ...next, nowMs: 8000 })[0]!.moving, true);
  const entering = presenter.sample({ ...next, nowMs: 8800 })[0]!;
  assert.ok(entering.cabinProgress !== null && entering.cabinProgress > 0 && entering.cabinProgress < 1);
  assert.equal(entering.boarded, false, "the portal keeps the existing sprite visible inside the cabin before departure");
  assert.equal(presenter.sample({ ...next, nowMs: 9500 })[0]!.boarded, true);
  const restored = presenter.sample({ ...next, phase: "waiting", deadlineMs: null, nowMs: 9600 })[0]!;
  assert.equal(restored.boarded, false); assert.equal(restored.x, 3.65);
  assert.equal(restored.cabinProgress, null, "cancellation retires the cabin mirror");
  assert.equal(presenter.sample({ ...next, nowMs: 9500, players: [...players, { ...players[0]!, id: "late", nickname: "Late", appearance: "mike" }] })[1]!.boarded, true);
});
