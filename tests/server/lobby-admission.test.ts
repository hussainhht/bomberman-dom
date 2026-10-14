import assert from "node:assert/strict";
import crypto from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import test, { type TestContext } from "node:test";
import WebSocket from "ws";
import { trackConnections } from "../../src/server/connections.js";
import { createGameWebSocketServer } from "../../src/server/websocket.js";
import { createRoom, deleteRoom, findAvailableRoom, getRoomByCode, getRoomByPlayer } from "../../src/server/rooms.js";
import { parseCommonMessage, isRoomId, type CommonMessage } from "../../src/shared/protocol/common.js";
import { isPlayerConnectedMessage } from "../../src/shared/protocol/connection.js";
import { createPlayerJoinMessage, createPrivateLobbyMessage, createJoinByCodeMessage } from "../../src/shared/protocol/join.js";
import { isPlayerJoinedMessage, isRoomUpdateMessage, isLobbyRoomUpdateMessage, isSystemErrorMessage } from "../../src/shared/protocol/room.js";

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
