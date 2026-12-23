import assert from "node:assert/strict";
import { once } from "node:events";
import { test, type TestContext } from "node:test";
import { setTimeout as wait } from "node:timers/promises";
import WebSocket from "ws";
import { SPEED_LEVEL_MAX, speedFromLevel, type MatchState } from "../../src/game/match.js";
import { createApplication } from "../../src/server/application.js";
import { STEP_INTERVAL_MS } from "../../src/server/fixed-step.js";

const EPOCH = 1000;

async function eventually<T>(read: () => T | undefined): Promise<T> {
  const deadline = performance.now() + 4000;
  for (;;) {
    const result = read();
    if (result !== undefined) return result;
    assert.ok(performance.now() < deadline, "Timed out receiving an expected event");
    await wait(5);
  }
}

type Frame = {
  type: string; requestId?: string; roomId: string; matchId: string; seq: number; tick: number; matchTimeMs: number;
  payload: any;
};

async function fixture(t: TestContext) {
  let now = EPOCH;
  const app = await createApplication({ enableOrchestrator: true, orchestratorOptions: {
    lobbyWaitMs: 0, countdownDurationMs: 160, nowMs: () => now, workMs: () => 0, autoScheduleMatches: false,
  } });
  const server = app.orchestrator!;
  const peers: WebSocket[] = [];
  t.after(async () => {
    for (const socket of peers) socket.terminate();
    await app.close();
  });
  const address = await app.listen({ host: "127.0.0.1", port: 0 });

  async function connect() {
    const socket = new WebSocket(`ws://127.0.0.1:${address.port}/ws`);
    peers.push(socket);
    const messages: Frame[] = [];
    socket.on("message", data => { messages.push(JSON.parse(String(data))); });
    await once(socket, "open");
    let probe = 0;
    function send(type: string, payload: object, context: object = {}) {
      socket.send(JSON.stringify({ protocolVersion: 1, type, payload, ...context }));
    }
    const find = (predicate: (message: Frame) => boolean) => eventually(() => messages.find(predicate));
    const result = (requestId: string) => find(m => m.type === "request:result" && m.requestId === requestId);
    return { socket, messages, send, find, result, async flush() {
      const requestId = `req_${++probe}`;
      send("clock:ping", {}, { requestId });
      return find(m => m.type === "clock:pong" && m.requestId === requestId);
    } };
  }

  async function startMatch(count: number, nicknamePrefix = "Cook") {
    const players = await Promise.all(Array.from({ length: count }, () => connect()));
    const host = players[0]!;
    host.send("player:join", { nickname: `${nicknamePrefix}0`, mode: "create_lobby" }, { requestId: "join" });
    const hostResult = await host.result("join");
    const { roomCode, roomId } = hostResult.payload.data;
    await Promise.all(players.slice(1).map(async (peer, index) => {
      peer.send("player:join", { nickname: `${nicknamePrefix}${index + 1}`, mode: "code", code: roomCode }, { requestId: "join" });
      const response = await peer.result("join");
      assert.equal(response.payload.status, "accepted");
    }));
    const starts = await Promise.all(players.map(peer => peer.find(m => m.type === "game:start")));
    for (const start of starts) assert.deepEqual(start, starts[0]);
    const matchId = starts[0]!.matchId;
    const playerIds = await Promise.all(players.map(async peer => (await peer.result("join")).payload.data.playerId as string));
    return { host, players, matchId, playerIds, room: server.getRooms().get(roomId)! };
  }

  return {
    app, server, startMatch,
    setElapsed(ms: number) { assert.ok(EPOCH + ms >= now); now = EPOCH + ms; },
    drain() {
      for (let passes = 0; server.getMatchTiming().pendingSteps > 0; passes++) {
        assert.ok(passes < 30, "Catch-up failed to retire due work");
        server.runMatchTimingPass();
      }
    },
  };
}

const completedAt = (tick: number) => tick * STEP_INTERVAL_MS + 0.001;
const PLAYER_SIZE = 0.7;
const COLLISION_TOLERANCE = 1e-9;

function assertSeparated(players: MatchState["players"]) {
  const active = Object.values(players).filter(player => !player.eliminated);
  for (const [index, a] of active.entries()) {
    for (const b of active.slice(index + 1)) {
      assert.ok(Math.abs(a.x - b.x) >= PLAYER_SIZE - COLLISION_TOLERANCE ||
        Math.abs(a.y - b.y) >= PLAYER_SIZE - COLLISION_TOLERANCE, `${a.id} overlaps ${b.id}`);
    }
  }
}

test("the live scheduler preserves contact across catch-up and stops blocking immediately after disconnect", async t => {
  const f = await fixture(t);
  const { host, players, playerIds, room, matchId } = await f.startMatch(3);
  const aId = playerIds[0]!;
  const bId = playerIds[1]!;
  const guest = players[1]!;
  room.match!.blocks = {};
  const speedTilesPerSecond = speedFromLevel(SPEED_LEVEL_MAX);
  Object.assign(room.match!.players[aId]!, { x: 2.5, y: 1.5, speedTilesPerSecond });
  Object.assign(room.match!.players[bId]!, { x: 3.5, y: 1.5, speedTilesPerSecond });
  Object.assign(room.match!.players[playerIds[2]!]!, { x: 5.5, y: 3.5 });
  f.setElapsed(4);
  host.send("player:move", { inputSeq: 1, direction: "right" }, { matchId });
  guest.send("player:move", { inputSeq: 1, direction: "left" }, { matchId });
  await Promise.all([host.flush(), guest.flush()]);

  f.setElapsed(240);
  f.server.runMatchTimingPass();
  assert.equal(room.match!.tick, 5);
  assert.ok(f.server.getMatchTiming().pendingSteps > 0);
  assertSeparated(room.match!.players);
  f.drain();
  assert.equal(room.match!.tick, 14);
  const atContact = room.match!.players[aId]!.x;
  const guestAtContact = room.match!.players[bId]!.x;
  assert.ok(Math.abs(atContact - 2.65) < COLLISION_TOLERANCE);
  assert.ok(Math.abs(guestAtContact - atContact - PLAYER_SIZE) < COLLISION_TOLERANCE);
  await Promise.all([host.flush(), guest.flush()]);
  const publications = host.messages.filter(message => message.type === "game:update" && message.matchId === matchId);
  assert.ok(publications.length >= 4);
  for (const publication of publications) {
    assertSeparated(publication.payload.state.players);
    assert.deepEqual(guest.messages.find(message => message.type === "game:update" && message.seq === publication.seq), publication);
  }

  guest.socket.terminate();
  await eventually(() => room.activeMatch!.departedPlayerIds.has(bId) ? true : undefined);
  f.setElapsed(completedAt(15));
  f.drain();
  assert.equal(room.match!.players[bId]!.eliminated, false, "forfeiture still waits for its eligible step");
  assert.ok(room.match!.players[aId]!.x > atContact, "a disconnected body cannot obstruct pending steps");
  f.setElapsed(completedAt(30));
  f.drain();
  assert.equal(room.match!.players[bId]!.eliminated, true);
  assert.ok(room.match!.players[aId]!.x > guestAtContact);
  assertSeparated(room.match!.players);
});

test("a wire rematch spawns separated players and clears previous bodies and held movement", async t => {
  const f = await fixture(t);
  const { host, players, playerIds, room, matchId } = await f.startMatch(3);
  const [aId, bId, cId] = playerIds as [string, string, string];
  room.match!.blocks = {};
  Object.assign(room.match!.players[aId]!, { x: 1.5, y: 1.5 });
  Object.assign(room.match!.players[bId]!, { x: 2.2, y: 1.5 });
  host.send("player:move", { inputSeq: 31, direction: "right" }, { matchId });
  await host.flush();
  f.setElapsed(completedAt(1));
  f.drain();
  assert.ok(Math.abs(room.match!.players[aId]!.x - 1.5) < COLLISION_TOLERANCE);
  assert.equal(room.match!.players[aId]!.ackSeq, 31);

  players[1]!.socket.terminate();
  await eventually(() => room.activeMatch!.departedPlayerIds.has(bId) ? true : undefined);
  room.match = { ...room.match!, tick: 17_998, matchTimeMs: 299_967 };
  const rematchOrigin = completedAt(4);
  f.setElapsed(rematchOrigin);
  f.drain();
  const end = await host.find(message => message.type === "game:end" && message.matchId === matchId);
  assert.equal(end.payload.state.players[bId].eliminated, true);

  for (const [peer, nickname] of [[host, "Cook0"], [players[2]!, "Cook2"]] as const) {
    peer.send("player:join", { nickname, mode: "rematch" }, { requestId: "play_again" });
    assert.equal((await peer.result("play_again")).payload.status, "accepted");
  }
  const start = await host.find(message => message.type === "game:start" && message.matchId !== matchId);
  assert.equal(start.tick, 0);
  assert.deepEqual(Object.keys(start.payload.state.players).sort(), [aId, cId].sort());
  assertSeparated(start.payload.state.players);
  const rematchRoom = f.server.getRooms().get(start.roomId)!;
  rematchRoom.match!.blocks = {};
  const spawnX = start.payload.state.players[aId].x;
  assert.equal(spawnX, 1.5);
  assert.equal(start.payload.state.players[aId].ackSeq, 0);
  f.setElapsed(rematchOrigin + completedAt(1));
  f.drain();
  assert.equal(rematchRoom.match!.players[aId]!.x, spawnX);

  host.send("player:move", { inputSeq: 1, direction: "right" }, { matchId: start.matchId });
  await host.flush();
  f.setElapsed(rematchOrigin + completedAt(3));
  f.drain();
  assert.equal(rematchRoom.match!.players[aId]!.ackSeq, 1);
  assert.ok(rematchRoom.match!.players[aId]!.x > spawnX, "the prior match's body cannot block the new spawn");
  assertSeparated(rematchRoom.match!.players);
});

test("catch-up respects receipt and expiry, correlates same-ID bombs per connection, and publishes simultaneous explosions", async t => {
  const f = await fixture(t);
  const { host, players, playerIds: [hostId, guestId], room, matchId } = await f.startMatch(2);
  const guest = players[1]!;
  host.send("player:move", { inputSeq: 1, direction: "right" }, { matchId });
  assert.equal((await host.flush()).payload.receivedAtMs, EPOCH);
  f.setElapsed(completedAt(5));
  f.drain();
  const previous = room.match!.players[hostId!]!;
  assert.equal(previous.ackSeq, 1);
  assert.ok(previous.x > 1.5);

  f.setElapsed(601);
  host.send("player:move", { inputSeq: 99, direction: "right" }, { matchId: "match_old" });
  host.send("player:move", { inputSeq: 1, direction: "right" }, { matchId });
  host.send("player:move", { inputSeq: 2, direction: "down" }, { matchId });
  host.send("player:bomb", {}, { matchId, requestId: "same_id" });
  host.send("player:bomb", {}, { matchId, requestId: "same_id" });
  guest.send("player:bomb", {}, { matchId, requestId: "same_id" });
  await Promise.all([host.flush(), guest.flush()]);
  f.server.runMatchTimingPass();
  assert.equal(room.match!.tick, 10);
  assert.ok(f.server.getMatchTiming().pendingSteps > 0);
  f.drain();
  assert.equal(room.match!.tick, 36);
  assert.equal(room.match!.players[hostId!]!.x, previous.x);
  assert.equal(room.match!.players[hostId!]!.heldDirection, "none");
  assert.equal(room.match!.players[hostId!]!.ackSeq, 1);
  assert.deepEqual(room.match!.bombs, {});

  f.setElapsed(completedAt(37));
  f.drain();
  assert.equal(room.match!.players[hostId!]!.ackSeq, 1);
  assert.deepEqual(room.match!.bombs, {});
  f.setElapsed(completedAt(38));
  f.drain();
  assert.equal(room.match!.players[hostId!]!.ackSeq, 2);
  const placed = await host.find(m => m.type === "game:update" && m.tick === 38);
  const peerPlaced = await guest.find(m => m.type === "game:update" && m.tick === 38);
  assert.deepEqual(placed, peerPlaced);
  for (const [peer, id] of [[host, hostId], [guest, guestId]] as const) {
    const response = await peer.result("same_id");
    assert.equal(response.payload.status, "accepted");
    assert.equal(placed.payload.state.bombs[response.payload.data.bombId].ownerPlayerId, id);
    assert.equal(peer.messages.filter(m => m.requestId === "same_id").length, 1);
  }

  for (const tick of [85, 130, 175, 217]) { f.setElapsed(completedAt(tick)); f.drain(); }
  assert.equal(Object.keys(room.match!.bombs).length, 2);
  f.setElapsed(completedAt(220));
  f.drain();
  const explosion = await host.find(m => m.type === "game:update" && m.tick === 218);
  assert.equal(explosion.payload.transitions.filter((transition: { kind: string }) => transition.kind === "detonation").length, 2);
  assert.equal(explosion.matchTimeMs, placed.matchTimeMs + 3000);
  assert.equal(explosion.payload.state.players[hostId!].protectedUntilMs, explosion.matchTimeMs + 1500);
  const stream = host.messages.filter(m => m.type === "game:start" || m.type === "game:update");
  for (let index = 1; index < stream.length; index++) {
    assert.equal(stream[index]!.seq, stream[index - 1]!.seq + 1);
    assert.ok(stream[index]!.tick > stream[index - 1]!.tick);
  }
});

test("ordinary steps clip movement at the exact receipt-clock expiry inside the interval", async t => {
  const f = await fixture(t);
  const { host, playerIds: [id], room, matchId } = await f.startMatch(2);
  // The open corridor makes the final partial-step distance observable.
  room.match!.blocks = {};
  f.setElapsed(8);
  host.send("player:move", { inputSeq: 1, direction: "right" }, { matchId });
  await host.flush();
  for (let tick = 1; tick <= 30; tick++) { f.setElapsed(completedAt(tick)); f.drain(); }
  const before = room.match!.players[id!]!.x;
  assert.equal(room.match!.players[id!]!.heldDirection, "right");
  f.setElapsed(completedAt(31));
  f.drain();
  const after = room.match!.players[id!]!;
  assert.ok(after.x > before && after.x - before < 0.05);
  assert.equal(after.heldDirection, "none");
  f.setElapsed(completedAt(32));
  f.drain();
  assert.equal(room.match!.players[id!]!.x, after.x);
});

test("pending combat work has a per-connection ceiling and expired queued turns settle without travel", async t => {
  const f = await fixture(t);
  const { host, players, playerIds: [id], room, matchId } = await f.startMatch(2);
  for (let inputSeq = 1; inputSeq <= 32; inputSeq++) {
    host.send("player:move", { inputSeq, direction: "right" }, { matchId });
  }
  host.send("player:bomb", {}, { matchId, requestId: "over_capacity" });
  assert.equal((await host.result("over_capacity")).payload.code, "SERVER_BUSY");
  assert.equal(room.activeMatch!.queuedInputs.length, 32);
  const guest = players[1]!;
  guest.send("player:bomb", {}, { matchId, requestId: "guest_bomb" });
  await guest.flush();
  assert.equal(room.activeMatch!.queuedInputs.length, 33);

  f.setElapsed(520);
  f.drain();
  assert.equal(room.match!.players[id!]!.ackSeq, 32);
  assert.equal(room.match!.players[id!]!.heldDirection, "none");
  assert.equal(room.match!.players[id!]!.x, 1.5);
  assert.equal(Object.keys(room.match!.bombs).length, 1);
  assert.equal((await guest.result("guest_bomb")).payload.status, "accepted");
  assert.equal(room.activeMatch!.queuedInputs.length, 0);
  assert.equal(room.activeMatch!.pendingInputCounts.size, 0);
});

test("a capped stall yields in both rooms; a delayed disconnect forfeits once and shutdown retires the other room", async t => {
  const f = await fixture(t);
  const duel = await f.startMatch(2, "Duel");
  const group = await f.startMatch(4, "Group");
  f.setElapsed(2000.5);
  const leaving = duel.players[1]!;
  leaving.socket.terminate();
  await eventually(() => duel.room.activeMatch!.departedPlayerIds.has(duel.playerIds[1]!) ? true : undefined);
  f.server.runMatchTimingPass();
  assert.equal(duel.room.match!.tick, 5);
  assert.equal(group.room.match!.tick, 5);
  assert.equal(f.server.getMatchTiming().overloadEvents, 2);
  assert.equal(f.server.getMatchTiming().discardedSteps, 120);
  assert.equal(f.server.getMatchTiming().pendingSteps, 110);
  f.drain();
  assert.equal(duel.room.match!.matchTimeMs, 1000);
  assert.equal(group.room.match!.matchTimeMs, 1000);
  assert.equal(duel.room.match!.players[duel.playerIds[1]!]!.eliminated, false);

  f.setElapsed(2040);
  f.drain();
  const result = await duel.host.find(m => m.type === "game:end");
  assert.equal(result.tick, 62);
  assert.equal(result.payload.state.outcome.winnerPlayerId, duel.playerIds[0]);
  assert.equal(duel.room.match, undefined);
  assert.equal(duel.room.activeMatch, undefined);
  assert.deepEqual(duel.room.rematchEligiblePlayerIds, [duel.playerIds[0]]);
  assert.equal(f.server.getMatchTiming().activeRooms, 1);
  f.setElapsed(2090);
  f.drain();
  await duel.host.flush();
  assert.equal(duel.host.messages.filter(m => m.type === "game:end").length, 1);
  assert.equal(group.room.match!.tick, 65);

  await f.app.close();
  const retired = f.server.getMatchTiming();
  assert.equal(retired.activeRooms, 0);
  assert.equal(retired.rooms, 0);
  f.setElapsed(4000);
  f.server.runMatchTimingPass();
  assert.deepEqual(f.server.getMatchTiming(), retired);
});

test("a delayed pass executes the 18,000th step once and settles a later queued bomb without placing it", async t => {
  const f = await fixture(t);
  const { host, room, matchId } = await f.startMatch(2);
  const nearDeadline: MatchState = { ...room.match!, tick: 17_998, matchTimeMs: 299_967 };
  room.match = nearDeadline;
  f.setElapsed(44);
  host.send("player:bomb", {}, { matchId, requestId: "after_deadline" });
  await host.flush();
  f.setElapsed(80);
  f.server.runMatchTimingPass();
  const end = await host.find(m => m.type === "game:end");
  assert.equal(end.tick, 18_000);
  assert.equal(end.matchTimeMs, 300_000);
  assert.equal(end.payload.state.outcome.reason, "time_limit");
  assert.deepEqual(end.payload.state.bombs, {});
  assert.equal((await host.result("after_deadline")).payload.code, "MATCH_NOT_ACTIVE");
  assert.equal(f.server.getMatchTiming().executedSteps, 2);
  assert.equal(f.server.getMatchTiming().pendingSteps, 0);
  assert.equal(f.server.getMatchTiming().activeRooms, 0);
});
