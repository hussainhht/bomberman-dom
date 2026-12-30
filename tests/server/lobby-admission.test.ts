import assert from "node:assert/strict";
import crypto from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import test, { type TestContext } from "node:test";
import WebSocket from "ws";
import { trackConnections } from "../../src/server/connections.js";
import { createGameWebSocketServer } from "../../src/server/realtime/transport.js";
import { addPlayer, applyRoomDeadlines, createRoom, deleteRoom, findAvailableRoom, finishRoom, getRoom, getRoomByCode, getRoomByPlayer, joinRematch } from "../../src/server/rooms.js";
import { parseCommonMessage, isRoomId, type CommonMessage } from "../../src/shared/protocol/common.js";
import { isPlayerConnectedMessage } from "../../src/shared/protocol/connection.js";
import { createPlayerJoinMessage, createPrivateLobbyMessage, createJoinByCodeMessage } from "../../src/shared/protocol/join.js";
import { isPlayerJoinedMessage, isRoomUpdateMessage, isLobbyRoomUpdateMessage, isSystemErrorMessage } from "../../src/shared/protocol/room.js";
import { createVisibilityMessage, isLobbyControlResult } from "../../src/shared/protocol/lobby-controls.js";

async function fixture(t: TestContext, now: () => number = () => 1000) {
  const server = createServer(); const transport = createGameWebSocketServer(server);
  const connections = trackConnections(transport, () => {}, now);
  const clients: WebSocket[] = [];
  t.after(async () => {
    const closing = [...transport.clients].map(socket => once(socket, "close"));
    for (const socket of clients) socket.terminate();
    for (const socket of transport.clients) socket.terminate();
    await Promise.all(closing);
    await new Promise<void>(resolve => transport.close(() => resolve()));
    await new Promise<void>(resolve => server.close(() => resolve()));
  });
  server.listen(0, "127.0.0.1"); await once(server, "listening");
  const address = server.address(); assert.ok(address && typeof address !== "string");
  return { connections, async connect() {
    const socket = new WebSocket(`ws://127.0.0.1:${address.port}/ws`); clients.push(socket);
    const queue: CommonMessage[] = [];
    const messages: CommonMessage[] = [];
    let resolveNext: ((message: CommonMessage) => void) | undefined;
    socket.on("message", data => {
      const parsed = parseCommonMessage(data.toString()); assert.ok(parsed.ok);
      messages.push(parsed.message);
      if (resolveNext) { const resolve = resolveNext; resolveNext = undefined; resolve(parsed.message); }
      else queue.push(parsed.message);
    });
    const next = () => queue.length ? Promise.resolve(queue.shift()!) : new Promise<CommonMessage>(resolve => { resolveNext = resolve; });
    await once(socket, "open"); const assigned = await next(); assert.ok(isPlayerConnectedMessage(assigned));
    const playerId = assigned.payload.playerId;
    return { socket, playerId, messages, next,
      request: async (message: object) => { socket.send(JSON.stringify(message)); return next(); },
      barrier: async () => { const pong = once(socket, "pong"); socket.ping(); await pong; },
      close: async () => { const closed = once(connections.get(playerId)!.socket, "close"); socket.close(); await closed; },
    };
  } };
}
function error(message: CommonMessage, code: string) { assert.ok(isSystemErrorMessage(message)); assert.equal(message.payload.code, code); }
function joined(message: CommonMessage) { assert.ok(isPlayerJoinedMessage(message)); assert.ok(isRoomId(message.roomId)); return message; }
function update(message: CommonMessage) { assert.ok(isLobbyRoomUpdateMessage(message)); return message; }

test("real sockets create private/public lobbies, join either code, transfer Host and clean mappings", { timeout: 5000 }, async t => {
  const { connect } = await fixture(t);
  const host = await connect(); const privateId = joined(await host.request(createPrivateLobbyMessage("Bader", "req_1"))).roomId;
  const privateState = update(await host.next());
  assert.equal(privateState.payload.visibility, "private"); assert.equal(privateState.payload.hostPlayerId, host.playerId);
  assert.equal(getRoomByCode(privateState.payload.code)?.id, privateId);
  const quick = await connect(); const publicId = joined(await quick.request(createPlayerJoinMessage("Bader", "req_1"))).roomId;
  assert.notEqual(publicId, privateId); const publicState = update(await quick.next()); assert.equal(publicState.payload.visibility, "public");
  const friend = await connect(); assert.equal(joined(await friend.request(createJoinByCodeMessage("Qasim", ` ${privateState.payload.code.toLowerCase()} `, "req_1"))).roomId, privateId);
  assert.deepEqual(update(await friend.next()), update(await host.next()));
  const publicFriend = await connect(); assert.equal(joined(await publicFriend.request(createJoinByCodeMessage("Hussain", publicState.payload.code, "req_1"))).roomId, publicId);
  assert.deepEqual(update(await publicFriend.next()), update(await quick.next()));
  await host.close(); const transfer = update(await friend.next());
  assert.equal(transfer.payload.hostPlayerId, friend.playerId); assert.equal(transfer.payload.code, privateState.payload.code);
  await friend.close(); assert.equal(getRoomByCode(privateState.payload.code), undefined);
  assert.equal(getRoomByPlayer(host.playerId), undefined); assert.equal(getRoomByPlayer(friend.playerId), undefined);
});

test("connection-bound dedup returns retained successes, rejects changed IDs and keeps one membership", { timeout: 5000 }, async t => {
  const random = t.mock.method(crypto, "randomInt");
  const { connect } = await fixture(t); const client = await connect();
  const request = createPrivateLobbyMessage(" Bader  A ", "req_1");
  const result = joined(await client.request(request)); await client.next(); const count = random.mock.callCount();
  assert.deepEqual(await client.request({ ...createPrivateLobbyMessage("Bader A", "req_1"), roomId: "forged", payload: { nickname: "Bader A", host: true, playerId: "forged" } }), result);
  assert.equal(random.mock.callCount(), count);
  error(await client.request(createPrivateLobbyMessage("Changed", "req_1")), "REQUEST_ID_CONFLICT");
  assert.equal(joined(await client.request(createPrivateLobbyMessage("Changed", "req_2"))).roomId, result.roomId);
  // req_1 is still one of the retained completed results, so it is not stale.
  assert.deepEqual(await client.request(request), result);
  assert.equal(getRoomByPlayer(client.playerId)?.players[0]?.nickname, "Bader A");
  assert.equal(getRoomByPlayer(client.playerId)?.players.length, 1);
  await client.barrier(); assert.equal(client.messages.filter(isRoomUpdateMessage).length, 1);
  assert.equal(random.mock.callCount(), count);
});

test("failed 16-candidate allocation is cached, never has a 17th attempt and allows a deliberate fresh retry", { timeout: 5000 }, async t => {
  const existing = createRoom("existing", { candidate: () => "AAAAAA" }); t.after(() => deleteRoom(existing.id));
  const random = t.mock.method(crypto, "randomInt", () => 0);
  const { connect } = await fixture(t); const client = await connect();
  const request = createPrivateLobbyMessage("Bader", "req_1");
  const failure = await client.request(request); error(failure, "ROOM_CREATION_FAILED");
  assert.equal(random.mock.callCount(), 16 * 6); assert.equal(getRoomByPlayer(client.playerId), undefined);
  assert.equal(findAvailableRoom(), existing); assert.equal(existing.players.length, 0);
  assert.deepEqual(await client.request(request), failure); assert.equal(random.mock.callCount(), 96);
  random.mock.restore();
  joined(await client.request(createPrivateLobbyMessage("Bader", "req_2"))); const created = update(await client.next());
  assert.equal(created.payload.players.length, 1); assert.equal(created.payload.deadlineMs, null);
  assert.equal(getRoomByCode("AAAAAA"), existing);
});

test("simultaneous last-slot code requests produce one admission and one full error", { timeout: 5000 }, async t => {
  const { connect } = await fixture(t); const members = [];
  const host = await connect(); members.push(host);
  joined(await host.request(createPrivateLobbyMessage("Host", "req_1"))); const state = update(await host.next());
  for (const name of ["Second", "Third"]) {
    const client = await connect(); joined(await client.request(createJoinByCodeMessage(name, state.payload.code, "req_1")));
    const snapshot = update(await client.next());
    for (const prior of members) assert.deepEqual(update(await prior.next()), snapshot);
    members.push(client);
  }
  const racers = [await connect(), await connect()];
  racers.forEach((client, index) => client.socket.send(JSON.stringify(createJoinByCodeMessage(`Racer ${index}`, state.payload.code, "req_1"))));
  const results = await Promise.all(racers.map(client => client.next()));
  assert.equal(results.filter(isPlayerJoinedMessage).length, 1); assert.equal(results.filter(isSystemErrorMessage).length, 1);
  error(results.find(isSystemErrorMessage)!, "ROOM_FULL");
  const winner = racers[results.findIndex(isPlayerJoinedMessage)]!; const loser = racers[results.findIndex(isSystemErrorMessage)]!;
  const snapshot = update(await winner.next()); assert.equal(snapshot.payload.players.length, 4);
  for (const member of members) assert.deepEqual(update(await member.next()), snapshot);
  assert.equal(getRoomByPlayer(loser.playerId), undefined);
  assert.notEqual(joined(await loser.request(createPlayerJoinMessage("New game", "req_2"))).roomId, state.roomId);
  assert.equal(update(await loser.next()).payload.visibility, "public");
});

test("explicit failures/spoofs never route elsewhere; cached rejections require fresh request IDs", { timeout: 5000 }, async t => {
  const { connect } = await fixture(t); const host = await connect();
  joined(await host.request(createPlayerJoinMessage("Bader", "req_1"))); const target = update(await host.next());
  const client = await connect();
  const cases: Array<[object, string]> = [
    [createJoinByCodeMessage("Qasim", "123456", "req_1"), "INVALID_ROOM_CODE"],
    [createJoinByCodeMessage("Qasim", "AAAAAA", "req_2"), "ROOM_NOT_FOUND"],
    [createJoinByCodeMessage(" bader ", target.payload.code, "req_3"), "NICKNAME_TAKEN"],
    [{ protocolVersion: 1, type: "room:create", requestId: "req_4", payload: {} }, "INVALID_MESSAGE"],
    [{ protocolVersion: 1, type: "room:join", requestId: "req_5", payload: { nickname: "Qasim", code: 123 } }, "INVALID_MESSAGE"],
    [target, "INVALID_MESSAGE"],
    [{ protocolVersion: 1, type: "player:joined", requestId: "req_6", roomId: target.roomId, payload: { playerId: host.playerId } }, "INVALID_MESSAGE"],
    [createJoinByCodeMessage("<script>", target.payload.code, "req_7"), "INVALID_NICKNAME"],
  ];
  for (const [message, code] of cases) {
    error(await client.request(message), code); assert.equal(getRoomByPlayer(client.playerId), undefined);
    assert.equal(getRoomByCode(target.payload.code)?.players.length, 1);
  }
  error(await client.request(createJoinByCodeMessage("Qasim", target.payload.code, "req_7")), "REQUEST_ID_CONFLICT");
  joined(await client.request(createJoinByCodeMessage("Qasim", target.payload.code, "req_8"))); await client.next(); await host.next();
  error(await client.request(createJoinByCodeMessage("Qasim", "BBBBBB", "req_9")), "ALREADY_JOINED");
  const before = structuredClone(getRoomByPlayer(client.playerId));
  joined(await client.request(createJoinByCodeMessage("Changed", target.payload.code, "req_10")));
  assert.deepEqual(getRoomByPlayer(client.playerId), before);
});

test("admission and delayed maintenance publish authoritative countdown closure", { timeout: 5000 }, async t => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  let now = 1000; const { connect } = await fixture(t, () => now);
  const host = await connect(); joined(await host.request(createPlayerJoinMessage("Bader", "req_1"))); const initial = update(await host.next());
  const second = await connect(); joined(await second.request(createJoinByCodeMessage("Qasim", initial.payload.code, "req_1")));
  await second.next(); await host.next();
  now = 21_000; t.mock.timers.tick(1000);
  const countdown = update(await host.next()); assert.deepEqual(update(await second.next()), countdown);
  assert.equal(countdown.payload.phase, "countdown"); assert.equal(countdown.payload.deadlineMs, 31_000);
  const third = await connect(); joined(await third.request(createJoinByCodeMessage("Hussain", initial.payload.code, "req_1")));
  const stillCounting = update(await third.next()); await host.next(); await second.next();
  assert.equal(stillCounting.payload.deadlineMs, 31_000);
  now = 31_000;
  const late = await connect(); error(await late.request(createJoinByCodeMessage("Late", initial.payload.code, "req_1")), "ROOM_CLOSED");
  for (const member of [host, second, third]) assert.equal(update(await member.next()).payload.phase, "playing");
  assert.equal(getRoomByPlayer(late.playerId), undefined);
  t.mock.timers.tick(1000); await host.barrier();
  assert.equal(host.messages.filter(isRoomUpdateMessage).filter(message => message.payload.phase === "playing").length, 1);
});

test("maintenance after a cancelled countdown starts nothing, and a returning second player gets a fresh wait", { timeout: 5000 }, async t => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  let now = 1000; const { connect } = await fixture(t, () => now);
  const host = await connect(); joined(await host.request(createPlayerJoinMessage("Bader", "req_1")));
  const initial = update(await host.next());
  assert.equal(initial.payload.deadlineMs, null);
  const guest = await connect(); joined(await guest.request(createJoinByCodeMessage("Qasim", initial.payload.code, "req_1")));
  assert.equal(update(await guest.next()).payload.deadlineMs, 21_000); await host.next();
  now = 21_000; t.mock.timers.tick(1000);
  const countdown = update(await host.next()); await guest.next();
  assert.equal(countdown.payload.phase, "countdown"); assert.equal(countdown.payload.deadlineMs, 31_000);

  // The guest leaves at 25,000: below two cancels the countdown.
  now = 25_000; await guest.close();
  const cancelled = update(await host.next());
  assert.equal(cancelled.payload.phase, "waiting"); assert.equal(cancelled.payload.deadlineMs, null);

  // Maintenance runs five more times, well past the cancelled 31,000 deadline: nothing is published.
  const published = host.messages.filter(isRoomUpdateMessage).length;
  now = 60_000; t.mock.timers.tick(5000); await host.barrier();
  assert.equal(host.messages.filter(isRoomUpdateMessage).length, published);
  assert.equal(getRoomByPlayer(host.playerId)?.phase, "waiting");
  assert.equal(getRoomByPlayer(host.playerId)?.deadlineMs, null);

  // A second player returning at 70,000 starts a fresh 20,000 ms wait, not the old one.
  now = 70_000; const again = await connect();
  joined(await again.request(createJoinByCodeMessage("Hussain", initial.payload.code, "req_1")));
  assert.equal(update(await again.next()).payload.deadlineMs, 90_000); await host.next();
  now = 89_999; t.mock.timers.tick(1000); await host.barrier();
  assert.equal(getRoomByPlayer(host.playerId)?.phase, "waiting");
  now = 90_000; t.mock.timers.tick(1000);
  const next = update(await host.next());
  assert.equal(next.payload.phase, "countdown"); assert.equal(next.payload.deadlineMs, 100_000);
});

test("a friend's code targets the Quick play room even when another public room would win automatic assignment", { timeout: 5000 }, async t => {
  const { connect } = await fixture(t);
  const older = await connect();
  joined(await older.request(createPrivateLobbyMessage("Older", "req_1")));
  const olderState = update(await older.next());
  const playerA = await connect();
  const targetId = joined(await playerA.request(createPlayerJoinMessage("Player A", "req_1"))).roomId;
  const target = update(await playerA.next());
  assert.match(target.payload.code, /^[A-HJ-NP-Z]{6}$/);
  const switched = await older.request(createVisibilityMessage(olderState.roomId, "public", "req_2"));
  assert.ok(isLobbyControlResult(switched)); assert.equal(switched.payload.status, "accepted");
  await older.next();
  assert.equal(findAvailableRoom(1000)?.id, olderState.roomId);
  const playerB = await connect();
  assert.equal(joined(await playerB.request(createJoinByCodeMessage("Player B", target.payload.code, "req_1"))).roomId, targetId);
  assert.deepEqual(update(await playerB.next()), update(await playerA.next()));
  assert.equal(getRoomByCode(olderState.payload.code)?.players.length, 1);
});

for (const failure of ["full", "playing", "finished", "deadline", "reserved", "expired"] as const) {
  test(`explicit ${failure} code failure stays unjoined despite an eligible public room`, { timeout: 5000 }, async t => {
    let now = 1000;
    const { connect } = await fixture(t, () => now);
    const available = await connect();
    joined(await available.request(createPlayerJoinMessage("Available", "req_1")));
    const publicState = update(await available.next());
    const target = createRoom(`room_${crypto.randomUUID()}`, { visibility: "private" });
    t.after(() => deleteRoom(target.id));
    const roster = Array.from({ length: failure === "full" || failure === "reserved" ? 4 : 2 }, (_, index) => ({
      id: crypto.randomUUID(), nickname: `Member ${index}`,
    }));
    for (const player of roster) addPlayer(target.id, player, now);
    let code = target.code;
    let expected = "ROOM_CLOSED";
    if (failure === "full") expected = "ROOM_FULL";
    else if (failure === "reserved") {
      finishRoom(target.id, 31_000);
      now = 31_000;
      const destination = joinRematch(roster[0]!.id, now, () => `room_${crypto.randomUUID()}`);
      t.after(() => deleteRoom(destination.id));
      code = destination.code; expected = "ROOM_RESERVED";
    } else {
      now = 31_000; // Exact authoritative start deadline; no maintenance tick.
      if (failure === "playing") applyRoomDeadlines(now);
      if (failure === "finished" || failure === "expired") finishRoom(target.id, now);
      if (failure === "expired") { now = 91_000; expected = "ROOM_NOT_FOUND"; }
    }
    const client = await connect();
    const allocation = t.mock.method(crypto, "randomInt");
    const request = createJoinByCodeMessage("Friend", code, "req_1");
    const rejected = await client.request(request); error(rejected, expected);
    assert.deepEqual(await client.request(request), rejected);
    await client.barrier();
    assert.equal(getRoomByPlayer(client.playerId), undefined);
    assert.equal(client.messages.filter(isPlayerJoinedMessage).length, 0);
    assert.equal(client.messages.filter(isRoomUpdateMessage).length, 0);
    assert.equal(allocation.mock.callCount(), 0);
    assert.equal(getRoomByCode(publicState.payload.code)?.players.length, 1);
    assert.equal(findAvailableRoom(now)?.id, publicState.roomId);
  });
}

test("back-to-back duplicate and fresh-ID joins add one member and start the wait only once", { timeout: 5000 }, async t => {
  let now = 1000; const { connect } = await fixture(t, () => now);
  const host = await connect();
  joined(await host.request(createPlayerJoinMessage("Host", "req_1")));
  const initial = update(await host.next());
  const client = await connect();
  const request = createJoinByCodeMessage("Friend", initial.payload.code, "req_1");
  for (const message of [request, request, { ...request, requestId: "req_2" }])
    client.socket.send(JSON.stringify(message));
  const accepted = joined(await client.next());
  const snapshot = update(await client.next());
  assert.deepEqual(await client.next(), accepted);
  assert.equal(joined(await client.next()).roomId, initial.roomId);
  assert.deepEqual(update(await host.next()), snapshot);
  assert.equal(snapshot.payload.players.length, 2);
  assert.equal(snapshot.payload.deadlineMs, 21_000);
  now = 2000;
  assert.equal(joined(await client.request({ ...request, requestId: "req_3" })).roomId, initial.roomId);
  await client.barrier(); await host.barrier();
  assert.equal(client.messages.filter(isRoomUpdateMessage).length, 1);
  assert.equal(host.messages.filter(isRoomUpdateMessage).length, 2);
  assert.equal(getRoomByPlayer(client.playerId)?.deadlineMs, 21_000);
  assert.equal(getRoomByPlayer(client.playerId)?.players.filter(player => player.id === client.playerId).length, 1);
});

for (const phase of ["waiting", "countdown"] as const) {
  test(`empty ${phase} cleanup survives stale maintenance and removes room handlers/code/Host/deadlines`, { timeout: 5000 }, async t => {
    t.mock.timers.enable({ apis: ["setInterval"] });
    let now = 1000; const { connect, connections } = await fixture(t, () => now);
    const host = await connect();
    joined(await host.request(createPlayerJoinMessage("Host", "req_1")));
    const initial = update(await host.next());
    const members = [host];
    for (let index = 1; index < (phase === "countdown" ? 4 : 2); index++) {
      const client = await connect();
      joined(await client.request(createJoinByCodeMessage(`Member ${index}`, initial.payload.code, "req_1")));
      const snapshot = update(await client.next());
      for (const prior of members) assert.deepEqual(update(await prior.next()), snapshot);
      members.push(client);
    }
    const room = getRoom(initial.roomId)!;
    assert.equal(room.phase, phase); assert.notEqual(room.deadlineMs, null);
    const serverSockets = members.map(member => connections.get(member.playerId)!.socket);
    for (const member of members) await member.close();
    assert.equal(connections.size, 0);
    assert.equal(getRoom(initial.roomId), undefined);
    assert.equal(getRoomByCode(initial.payload.code), undefined);
    assert.equal(room.hostPlayerId, null); assert.equal(room.deadlineMs, null);
    assert.deepEqual(room.players, []);
    for (const socket of serverSockets) assert.equal(socket.listenerCount("message"), 0);
    now = 100_000; t.mock.timers.tick(5000);
    assert.deepEqual(applyRoomDeadlines(now), []);
    assert.equal(findAvailableRoom(now), undefined);
    const next = await connect();
    error(await next.request(createJoinByCodeMessage("Next", initial.payload.code, "req_1")), "ROOM_NOT_FOUND");
    assert.equal(getRoomByPlayer(next.playerId), undefined);
    const fresh = joined(await next.request(createPlayerJoinMessage("Next", "req_2")));
    assert.notEqual(fresh.roomId, initial.roomId);
    const snapshot = update(await next.next());
    assert.equal(snapshot.payload.hostPlayerId, next.playerId);
    assert.equal(snapshot.payload.deadlineMs, null);
    assert.equal(snapshot.payload.mapId, "super_meth_lab");
    t.mock.timers.tick(1000); await next.barrier();
    assert.equal(next.messages.filter(isRoomUpdateMessage).length, 1);
  });
}
