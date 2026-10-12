import assert from "node:assert/strict";
import crypto from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import test, { type TestContext } from "node:test";
import WebSocket from "ws";
import { trackConnections } from "../../src/server/connections.js";
import { findAvailableRoom, getRoom, getRoomByPlayer } from "../../src/server/rooms.js";
import { createGameWebSocketServer } from "../../src/server/websocket.js";
import { parseCommonMessage, type CommonMessage } from "../../src/shared/protocol/common.js";
import { isPlayerConnectedMessage } from "../../src/shared/protocol/connection.js";
import { createPlayerJoinMessage } from "../../src/shared/protocol/join.js";
import { isPlayerJoinedMessage, isRoomUpdateMessage, isSystemErrorMessage } from "../../src/shared/protocol/room.js";

async function fixture(t: TestContext) {
  const server = createServer();
  const transport = createGameWebSocketServer(server);
  const connections = trackConnections(transport, () => {});
  const clients: WebSocket[] = [];
  t.after(async () => {
    const closing = [...transport.clients].map(socket => once(socket, "close"));
    for (const client of clients) client.terminate();
    for (const socket of transport.clients) socket.terminate();
    await Promise.all(closing);
    await new Promise<void>(resolve => transport.close(() => resolve()));
    await new Promise<void>(resolve => server.close(() => resolve()));
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address === "object");
  return {
    connections,
    async connect() {
      const socket = new WebSocket(`ws://127.0.0.1:${address.port}/ws`);
      clients.push(socket);
      const messages: CommonMessage[] = [];
      const pending: CommonMessage[] = [];
      let waiting: ((message: CommonMessage) => void) | undefined;
      socket.on("message", (data, binary) => {
        assert.equal(binary, false);
        const parsed = parseCommonMessage(data.toString());
        assert.ok(parsed.ok);
        messages.push(parsed.message);
        if (waiting) { const resolve = waiting; waiting = undefined; resolve(parsed.message); }
        else pending.push(parsed.message);
      });
      const next = (): Promise<CommonMessage> => {
        const message = pending.shift();
        return message ? Promise.resolve(message) : new Promise(resolve => { waiting = resolve; });
      };
      await once(socket, "open");
      const assignment = await next();
      assert.ok(isPlayerConnectedMessage(assignment));
      const playerId = assignment.payload.playerId;
      const connection = connections.get(playerId);
      assert.ok(connection);
      return {
        socket, next, messages, playerId, connection,
        updates: () => messages.filter(isRoomUpdateMessage),
        async barrier() { const pong = once(socket, "pong"); socket.ping(); await pong; },
        async join(nickname: string, requestId = "req_1") {
          socket.send(JSON.stringify(createPlayerJoinMessage(nickname, requestId)));
          const joined = await next();
          assert.ok(isPlayerJoinedMessage(joined));
          assert.equal(joined.requestId, requestId);
          assert.equal(joined.payload.playerId, playerId);
          return joined;
        },
      };
    },
  };
}

test("joins through existing room mutation, retains the connection UUID and acknowledges before update", { timeout: 5000 }, async t => {
  const generate = t.mock.method(crypto, "randomUUID");
  const { connect, connections } = await fixture(t);
  const first = await connect();
  assert.equal(generate.mock.callCount(), 1);
  const joined = await first.join("  Hussain  ");
  assert.equal(generate.mock.callCount(), 2); // Only the new room UUID.
  const update = await first.next();
  assert.deepEqual(joined, {
    protocolVersion: 1, type: "player:joined", requestId: "req_1", roomId: joined.roomId,
    payload: { playerId: first.playerId },
  });
  assert.deepEqual(update, {
    protocolVersion: 1, type: "room:update", roomId: joined.roomId,
    payload: { phase: "waiting", players: [{ id: first.playerId, nickname: "Hussain" }] },
  });
  assert.deepEqual(getRoomByPlayer(first.playerId)?.players, [{ id: first.playerId, nickname: "Hussain" }]);
  assert.equal(connections.get(first.playerId), first.connection);
  assert.deepEqual(Object.keys(first.connection).sort(), ["playerId", "socket"]);

  const second = await connect();
  const callsBeforeJoin = generate.mock.callCount();
  assert.equal((await second.join("بدر")).roomId, joined.roomId);
  assert.equal(generate.mock.callCount(), callsBeforeJoin); // No new player or room ID.
  assert.deepEqual(await first.next(), await second.next());
  assert.equal(getRoom(joined.roomId)?.players.length, 2);

  const count = first.updates().length;
  assert.equal((await first.join("Different name", "req_2")).roomId, joined.roomId);
  await first.barrier();
  assert.equal(first.updates().length, count);
  assert.equal(generate.mock.callCount(), callsBeforeJoin);
  assert.equal(getRoom(joined.roomId)?.players[0]?.nickname, "Hussain");
  assert.equal(getRoom(joined.roomId)?.players.length, 2);
});

test("invalid joins and unknown/wrong-direction/binary messages cannot create rooms or membership", { timeout: 5000 }, async t => {
  const generate = t.mock.method(crypto, "randomUUID");
  const { connect } = await fixture(t);
  const client = await connect();
  const invalid: Array<[string, string]> = [
    ["{}", "INVALID_MESSAGE"], ["{", "INVALID_MESSAGE"],
    [JSON.stringify({ type: "player:join" }), "INVALID_MESSAGE"],
    ...[{}, { nickname: 123 }, { nickname: null }].map(payload => [
      JSON.stringify({ protocolVersion: 1, type: "player:join", requestId: "req_1", payload }), "INVALID_MESSAGE",
    ] as [string, string]),
    ...["", " ", "     ", "\t", "<script>", "😀", "...", "Bader\u202e", "A".repeat(17)].map(nickname => [
      JSON.stringify(createPlayerJoinMessage(nickname, "req_1")), "INVALID_NICKNAME",
    ] as [string, string]),
    [JSON.stringify({ protocolVersion: 2, type: "player:join", payload: { nickname: "Bader" } }), "UNSUPPORTED_VERSION"],
    [JSON.stringify({ protocolVersion: 1, type: "unknown:event", payload: {} }), "INVALID_MESSAGE"],
    [JSON.stringify({ protocolVersion: 1, type: "room:update", payload: {} }), "INVALID_MESSAGE"],
    [JSON.stringify({ protocolVersion: 1, type: "player:leave", payload: {} }), "INVALID_MESSAGE"],
    [JSON.stringify({ protocolVersion: 1, type: "player:join", requestId: "req_0", payload: { nickname: "Bader" } }), "INVALID_MESSAGE"],
  ];
  for (const [raw, code] of invalid) {
    client.socket.send(raw);
    const error = await client.next();
    assert.ok(isSystemErrorMessage(error));
    assert.equal(error.payload.code, code);
    assert.ok(error.payload.message.length > 0);
    assert.equal(getRoomByPlayer(client.playerId), undefined);
    assert.equal(findAvailableRoom(), undefined);
    assert.equal(client.updates().length, 0);
    assert.equal(generate.mock.callCount(), 1);
  }
  client.socket.send(Buffer.from(JSON.stringify(createPlayerJoinMessage("Bader", "req_1"))));
  const error = await client.next();
  assert.ok(isSystemErrorMessage(error) && error.payload.code === "INVALID_MESSAGE");
  // Bad requests preserve the healthy connection and allow correction.
  await client.join("Bader", "req_2");
  assert.ok(isRoomUpdateMessage(await client.next()));
});

test("client authority fields are ignored and normalized name conflicts never reroute", { timeout: 5000 }, async t => {
  const { connect } = await fixture(t);
  const first = await connect();
  first.socket.send(JSON.stringify({
    ...createPlayerJoinMessage(" Bader  A ", "req_1"), playerId: "forged", roomId: "forged",
    payload: { nickname: " Bader  A ", playerId: "forged", roomId: "forged", lives: 99, host: true, character: "forged" },
  }));
  const joined = await first.next();
  assert.ok(isPlayerJoinedMessage(joined));
  assert.equal(joined.payload.playerId, first.playerId);
  await first.next();
  const second = await connect();
  second.socket.send(JSON.stringify(createPlayerJoinMessage("bader a", "req_1")));
  const error = await second.next();
  assert.ok(isSystemErrorMessage(error));
  assert.equal(error.payload.code, "NICKNAME_TAKEN");
  assert.equal(error.requestId, "req_1");
  assert.equal(getRoomByPlayer(second.playerId), undefined);
  await first.barrier();
  assert.equal(first.updates().length, 1);
  assert.equal((await second.join("Qasim", "req_2")).roomId, joined.roomId);
  assert.deepEqual(await first.next(), await second.next());
});

test("four-player cap routes fifth player to another room and broadcasts only within each room", { timeout: 5000 }, async t => {
  const { connect } = await fixture(t);
  const clients = [];
  for (const nickname of ["Hussain", "Bader", "Qasim", "Fourth", "Hussain", "Sixth"]) {
    const client = await connect();
    const joined = await client.join(nickname);
    const update = await client.next();
    assert.ok(isRoomUpdateMessage(update));
    clients.push({ client, roomId: joined.roomId });
    for (const member of clients.slice(0, -1)) {
      if (member.roomId === joined.roomId) assert.deepEqual(await member.client.next(), update);
      else { await member.client.barrier(); assert.equal(member.client.updates().at(-1)?.payload.players.length, 4); }
    }
    assert.ok((getRoom(joined.roomId)?.players.length ?? 0) <= 4);
  }
  assert.equal(new Set(clients.slice(0, 4).map(member => member.roomId)).size, 1);
  assert.notEqual(clients[4]?.roomId, clients[0]?.roomId);
  assert.equal(clients[4]?.roomId, clients[5]?.roomId);
});

for (const explicit of [false, true]) {
  test(`departure removes membership, publishes remaining players and cleans once; explicit: ${explicit}`, { timeout: 5000 }, async t => {
    const { connect, connections } = await fixture(t);
    const first = await connect();
    const roomId = (await first.join("Hussain")).roomId;
    await first.next();
    const second = await connect();
    await second.join("Bader");
    await first.next(); await second.next();
    const third = await connect();
    await third.join("Qasim");
    await first.next(); await second.next(); await third.next();
    const closed = once(second.connection.socket, "close");
    if (explicit) {
      second.socket.send(JSON.stringify({
        protocolVersion: 1, type: "player:leave", requestId: "req_2", roomId: "forged",
        payload: { playerId: first.playerId },
      }));
    } else second.socket.terminate();
    await closed;
    const update = await first.next();
    assert.deepEqual(update, await third.next());
    assert.ok(isRoomUpdateMessage(update));
    assert.deepEqual(update.payload.players.map(player => player.id), [first.playerId, third.playerId]);
    assert.deepEqual(getRoom(roomId)?.players, update.payload.players);
    assert.equal(connections.has(second.playerId), false);
    assert.equal(getRoomByPlayer(second.playerId), undefined);
    assert.equal(second.connection.socket.listenerCount("message"), 0);
    assert.equal(second.connection.socket.listenerCount("error"), 0);
    // A duplicate close cannot repeat removal or publication.
    second.connection.socket.emit("close", 1000, Buffer.alloc(0));
    await first.barrier();
    assert.equal(first.updates().length, 4);
    const otherClosed = once(third.connection.socket, "close");
    third.socket.close(1000); await otherClosed; await first.next();
    const lastClosed = once(first.connection.socket, "close");
    first.socket.close(1000); await lastClosed;
    assert.equal(getRoom(roomId), undefined);
    assert.equal(connections.size, 0);
  });
}

test("disconnect before joining only releases its transport record", { timeout: 5000 }, async t => {
  const { connect, connections } = await fixture(t);
  const client = await connect();
  const closed = once(client.connection.socket, "close");
  client.socket.close(1000); await closed;
  assert.equal(connections.size, 0);
  assert.equal(findAvailableRoom(), undefined);
  assert.equal(getRoomByPlayer(client.playerId), undefined);
  assert.equal(client.updates().length, 0);
});

test("room UUID collision retries preserve existing rooms and closed rooms cannot admit", { timeout: 5000 }, async t => {
  const ids = [
    "11111111-1111-4111-8111-111111111111",
    "22222222-2222-4222-8222-222222222222",
    "33333333-3333-4333-8333-333333333333",
    "22222222-2222-4222-8222-222222222222",
    "44444444-4444-4444-8444-444444444444",
  ] as const;
  let index = 0;
  const generate = t.mock.method(crypto, "randomUUID", () => {
    const id = ids[index++];
    assert.ok(id);
    return id;
  });
  const { connect } = await fixture(t);
  const first = await connect();
  const firstRoomId = (await first.join("Bader")).roomId;
  await first.next();
  const original = getRoom(firstRoomId)!;
  original.phase = "playing";
  const second = await connect();
  const secondRoomId = (await second.join("Bader")).roomId;
  await second.next();
  assert.equal(generate.mock.callCount(), 5);
  assert.equal(secondRoomId, `room_${ids[4]}`);
  assert.equal(getRoom(firstRoomId), original);
  assert.deepEqual(original.players, [{ id: first.playerId, nickname: "Bader" }]);
  await first.barrier();
  assert.equal(first.updates().length, 1);
  original.phase = "waiting"; // This fixture has no active-match lifecycle.
});

test("oversized request after join uses the same single departure path", { timeout: 5000 }, async t => {
  const { connect, connections } = await fixture(t);
  const first = await connect();
  await first.join("Hussain"); await first.next();
  const second = await connect();
  await second.join("Bader"); await second.next(); await first.next();
  const closed = once(second.socket, "close");
  second.socket.send("x".repeat(8193));
  assert.equal((await closed)[0], 1009);
  const update = await first.next();
  assert.ok(isRoomUpdateMessage(update));
  assert.deepEqual(update.payload.players, [{ id: first.playerId, nickname: "Hussain" }]);
  assert.equal(connections.has(second.playerId), false);
  await first.barrier();
  assert.equal(first.updates().length, 3);
});
