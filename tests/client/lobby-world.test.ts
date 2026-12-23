import assert from "node:assert/strict";
import test from "node:test";
import { LOBBY_TILES, LOBBY_OBJECTS, LOBBY_SPAWNS, LOBBY_EXIT, LOBBY_APPROACH, isLobbySolid, isLobbyBoardingSolid, lobbyBodyFits, lobbyBoardingRoute } from "../../src/shared/lobby-world.js";
import { movePlayer } from "../../src/game/movement.js";
import { LobbyPresenter, LOBBY_SPRITES, lobbySprite, routePoint, type Facing } from "../../src/client/screens/lobby-presentation.js";

test("all 200 tiles have explicit footprints; restaurant furniture, walls and the boarding gate block swept bodies", () => {
  assert.equal(LOBBY_TILES.length, 200);
  assert.equal(new Set(LOBBY_TILES.map(tile => tile.id)).size, 200);
  for (const object of LOBBY_OBJECTS) {
    assert.equal(isLobbySolid(object.x, object.y), true, object.id);
  }
  for (const [point, direction, boundary] of [
    [{ x: 1.5, y: 5.5 }, "left", 1.25], // west wall
    [{ x: 2, y: 5.5 }, "up", 5.25], // booth
    [{ x: 10.5, y: 3.5 }, "up", 3.25], // service counter
    [LOBBY_EXIT, "right", 14.75], // boarding gate
    [{ x: 3.5, y: 3.5 }, "right", 3.75], // aisle between booths
    [{ x: 5, y: 9 }, "up", 8.25], // lower booth
    [{ x: 10.5, y: 8.5 }, "down", 9.75], // open floor below the counter
  ] as const) {
    const result = movePlayer({ movement: { ...point, bombExitCells: [] }, direction, speed: 50, elapsedMs: 1000,
      collision: { isSolid: isLobbySolid, hasBomb: () => false } });
    assert.ok(Math.abs((direction === "left" || direction === "right" ? result.movement.x : result.movement.y) - boundary) < 1e-6);
  }
  for (const spawn of LOBBY_SPAWNS) assert.equal(lobbyBodyFits(spawn), true);
  assert.equal(lobbyBodyFits(LOBBY_APPROACH), false, "normal walking cannot enter the RV bay");
  assert.equal(lobbyBodyFits(LOBBY_APPROACH, isLobbyBoardingSolid), true);
});

test("every walkable tile has a boarding route; routes never cross furniture before entering the door", () => {
  for (const tile of LOBBY_TILES.filter(tile => !tile.solid)) {
    const route = lobbyBoardingRoute({ x: tile.x + 0.5, y: tile.y + 0.5 });
    assert.deepEqual(route[route.length - 2], LOBBY_APPROACH);
    // Last segment intentionally enters the RV; all approach segments stay clear.
    const outside = route.slice(0, -1);
    assert.ok(route.some(point => point.x === LOBBY_EXIT.x && point.y === LOBBY_EXIT.y), "boarding uses the restaurant exit");
    for (let step = 0; step <= 200; step++) assert.equal(lobbyBodyFits(routePoint(outside, step / 200).point, isLobbyBoardingSolid), true, tile.id);
  }
});

test("off-centre positions align into the boarding aisles without clipping a booth or wall", () => {
  for (const tile of LOBBY_TILES.filter(tile => !tile.solid)) {
    for (const dx of [.36, .64]) for (const dy of [.36, .64]) {
      const start = { x: tile.x + dx, y: tile.y + dy };
      const route = lobbyBoardingRoute(start).slice(0, -1);
      for (let step = 0; step <= 100; step++) assert.equal(lobbyBodyFits(routePoint(route, step / 100).point, isLobbyBoardingSolid), true, `${tile.id}/${dx}/${dy}`);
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
