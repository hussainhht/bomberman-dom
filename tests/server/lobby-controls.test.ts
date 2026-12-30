import { roomPublication } from "../../src/server/websocket.js";
import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import test, { type TestContext } from "node:test";
import WebSocket from "ws";
import { trackConnections } from "../../src/server/connections.js";
import { createGameWebSocketServer } from "../../src/server/realtime/transport.js";
import { applyRoomDeadlines, getRoom, getRoomByCode, getRoomByPlayer, finishRoom, joinRematch, deleteRoom } from "../../src/server/rooms.js";
import { createMapChoiceMessage, createMapSizeMessage, createVisibilityMessage, isLobbyControlResult } from "../../src/shared/protocol/lobby-controls.js";
import { createPlayerJoinMessage, createPrivateLobbyMessage, createJoinByCodeMessage } from "../../src/shared/protocol/join.js";
import { parseCommonMessage, type CommonMessage } from "../../src/shared/protocol/common.js";
import { isPlayerConnectedMessage } from "../../src/shared/protocol/connection.js";
import { isLobbyRoomUpdateMessage, isPlayerJoinedMessage, isSystemErrorMessage } from "../../src/shared/protocol/room.js";
import type { MapId, RoomVisibility } from "../../src/shared/constants.js";

async function fixture(t: TestContext) {
  let now = 1000;
  const server = createServer(); const transport = createGameWebSocketServer(server);
  const connections = trackConnections(transport, () => {}, () => now);
  t.after(async () => {
    const closed = [...transport.clients].map(socket => once(socket, "close"));
    for (const socket of transport.clients) socket.terminate();
    await Promise.all(closed);
    await new Promise<void>(resolve => transport.close(() => resolve()));
    await new Promise<void>(resolve => server.close(() => resolve()));
  });
  server.listen(0, "127.0.0.1"); await once(server, "listening");
  const address = server.address(); assert.ok(address && typeof address !== "string");
  const port = address.port;
  async function client() {
    const socket = new WebSocket(`ws://127.0.0.1:${port}/ws`);
    const queue: CommonMessage[] = []; let receive: ((value: CommonMessage) => void) | undefined;
    socket.on("message", data => {
      const parsed = parseCommonMessage(data.toString()); assert.ok(parsed.ok);
      if (receive) { const next = receive; receive = undefined; next(parsed.message); }
      else queue.push(parsed.message);
    });
    const next = () => queue.length ? Promise.resolve(queue.shift()!) : new Promise<CommonMessage>(resolve => { receive = resolve; });
    await once(socket, "open"); const identity = await next(); assert.ok(isPlayerConnectedMessage(identity));
    let counter = 1;
    return {
      socket, playerId: identity.payload.playerId, next,
      id: () => `req_${counter++}`,
      request: async (message: object) => { socket.send(JSON.stringify(message)); return next(); },
      close: async (leave = false) => {
        const done = once(connections.get(identity.payload.playerId)!.socket, "close");
        if (leave) socket.send(JSON.stringify({ protocolVersion: 1, type: "player:leave", requestId: `req_${counter++}`, payload: {} }));
        else socket.close();
        await done;
      },
    };
  }
  const host = await client();
  const joined = await host.request(createPrivateLobbyMessage("Bader", host.id())); assert.ok(isPlayerJoinedMessage(joined));
  const initial = update(await host.next()); const room = getRoom(joined.roomId)!;
  const members = [host];
  async function add(nickname: string, quick = false) {
    const member = await client();
    const result = await member.request(quick ? createPlayerJoinMessage(nickname, member.id()) : createJoinByCodeMessage(nickname, room.code, member.id()));
    assert.ok(isPlayerJoinedMessage(result));
    const snapshot = update(await member.next());
    if (result.roomId === room.id) {
      for (const prior of members) assert.deepEqual(update(await prior.next()), snapshot);
      members.push(member);
    }
    return { member, snapshot, roomId: result.roomId };
  }
  return { host, room, initial, client, add, members, at: (value: number) => { now = value; } };
}
function update(message: CommonMessage) { assert.ok(isLobbyRoomUpdateMessage(message), JSON.stringify(message)); return message; }
function result(message: CommonMessage, status: "accepted" | "rejected", code?: string) {
  assert.ok(isLobbyControlResult(message), JSON.stringify(message)); assert.equal(message.payload.status, status);
  if (status === "rejected") { assert.equal(message.payload.status, "rejected"); if (message.payload.status === "rejected") assert.equal(message.payload.code, code); }
}

test("the host chooses 15, 13, or 11 before the countdown, and the size locks with the destination", { timeout: 5000 }, async t => {
  const { host, room, initial, add, members, at } = await fixture(t);
  assert.equal(initial.payload.mapSize, 15);
  await add("Qasim");
  const before = structuredClone(room);
  for (const mapSize of [13, 11, 15] as const) {
    result(await host.request(createMapSizeMessage(room.id, mapSize, host.id())), "accepted");
    for (const member of members) assert.equal(update(await member.next()).payload.mapSize, mapSize);
    assert.equal(room.mapSize, mapSize);
    assert.equal(room.mapId, before.mapId);
  }
  result(await host.request({ ...createMapSizeMessage(room.id, 15, host.id()), payload: { mapSize: 12 } }), "rejected", "INVALID_REQUEST");
  result(await host.request({ ...createMapSizeMessage(room.id, 15, host.id()), payload: { mapSize: 14 } }), "rejected", "INVALID_REQUEST");
  assert.equal(room.mapSize, 15);
  const wait = room.deadlineMs!;
  at(wait);
  host.socket.send(JSON.stringify(createMapSizeMessage(room.id, 11, host.id())));
  for (const member of members) assert.equal(update(await member.next()).payload.phase, "countdown");
  result(await host.next(), "rejected", "INVALID_REQUEST");
  assert.equal(room.mapSize, 15);
  assert.equal(room.phase, "countdown");
});

test("independent clients agree on the complete room after joins, settings, countdown and Host departure", { timeout: 5000 }, async t => {
  const { host, room, initial, add, members } = await fixture(t);
  assert.equal(initial.payload.hostPlayerId, host.playerId); assert.equal(initial.payload.mapId, "super_meth_lab");
  await add("Qasim"); await add("Hussain");
  const before = structuredClone(room);
  for (const mapId of ["desert_rv", "super_meth_lab"] as const) {
    result(await host.request(createMapChoiceMessage(room.id, mapId, host.id())), "accepted");
    for (const member of members) assert.deepEqual(update(await member.next()), roomPublication(room));
    assert.deepEqual(room, { ...before, mapId });
  }
  for (const visibility of ["public", "private"] as const) {
    result(await host.request(createVisibilityMessage(room.id, visibility, host.id())), "accepted");
    for (const member of members) assert.deepEqual(update(await member.next()), roomPublication(room));
    assert.deepEqual(room, { ...before, visibility });
  }
  await add("Fourth");
  assert.equal(room.phase, "countdown");
  const deadline = room.deadlineMs;
  await host.close(); members.shift();
  assert.equal(room.hostPlayerId, members[0]!.playerId);
  assert.equal(room.deadlineMs, deadline);
  for (const member of members) assert.deepEqual(update(await member.next()), roomPublication(room));
  const newHost = members[0]!;
  result(await newHost.request(createVisibilityMessage(room.id, "public", newHost.id())), "accepted");
  for (const member of members) assert.deepEqual(update(await member.next()), roomPublication(room));
  await members[1]!.close(); members.splice(1, 1);
  for (const member of members) assert.deepEqual(update(await member.next()), roomPublication(room));
  assert.equal(room.players.length, 2);
  assert.equal(room.deadlineMs, deadline);
});

test("non-host, non-member, cross-room, invalid and authority-claim requests cannot change state", { timeout: 5000 }, async t => {
  const { host, room, add, client } = await fixture(t); const { member } = await add("Qasim"); const outsider = await client();
  const before = structuredClone(room);
  for (const actor of [member, outsider]) {
    for (const request of [createMapChoiceMessage(room.id, "desert_rv", actor.id()), createMapSizeMessage(room.id, 11, actor.id()), createVisibilityMessage(room.id, "public", actor.id())])
      result(await actor.request(request), "rejected", "FORBIDDEN_AUTHORITY");
  }
  for (const request of [
    createMapChoiceMessage(room.id, "random" as MapId, host.id()),
    createVisibilityMessage(room.id, "secret" as RoomVisibility, host.id()),
    { ...createMapChoiceMessage(room.id, "desert_rv", host.id()), payload: {} },
    { ...createMapChoiceMessage(room.id, "desert_rv", host.id()), roomId: "room_11111111-1111-4111-8111-111111111111" },
    { ...createVisibilityMessage(room.id, "public", host.id()), payload: { visibility: "public", hostPlayerId: host.playerId } },
  ]) { const reply = await host.request(request); assert.ok(isLobbyControlResult(reply)); assert.equal(reply.payload.status, "rejected"); }
  const malformed = await host.request({ protocolVersion: 1, type: "room:set-map", roomId: room.id, payload: { mapId: "desert_rv" } });
  assert.ok(isSystemErrorMessage(malformed)); assert.equal(malformed.payload.code, "INVALID_MESSAGE");
  assert.deepEqual(room, before);
});

test("Private excludes Quick play; Public admits automatic joins; both retain code admission", { timeout: 5000 }, async t => {
  const { host, room, add, members } = await fixture(t);
  const quick = await add("Other", true);
  assert.notEqual(quick.roomId, room.id);
  assert.equal(quick.snapshot.payload.mapId, "super_meth_lab");
  assert.equal(quick.snapshot.payload.visibility, "public");
  await add("Friend"); // code admission into Private
  result(await host.request(createVisibilityMessage(room.id, "public", host.id())), "accepted");
  for (const member of members) await member.next();
  assert.equal((await add("Quick", true)).roomId, room.id);
  result(await host.request(createVisibilityMessage(room.id, "private", host.id())), "accepted");
  for (const member of members) await member.next();
  assert.notEqual((await add("After switch", true)).roomId, room.id);
  await add("Code"); // code admission into Private still works
});

for (const leave of [true, false]) test(`Host ${leave ? "Leave" : "disconnect"} during countdown transfers authority without restarting it`, { timeout: 5000 }, async t => {
  const { host, room, add, members, at } = await fixture(t);
  await add("Zebra"); await add("Aaron"); await add("Fourth");
  assert.equal(room.phase, "countdown"); const deadline = room.deadlineMs;
  const expected = members[1]!.playerId;
  at(2000); await host.close(leave); members.shift();
  for (const member of members) { const state = update(await member.next()); assert.equal(state.payload.hostPlayerId, expected); assert.equal(state.payload.deadlineMs, deadline); }
  const nextHost = members[0]!;
  const before = structuredClone(room);
  result(await nextHost.request(createMapChoiceMessage(room.id, "desert_rv", nextHost.id())), "rejected", "INVALID_REQUEST");
  assert.deepEqual(room, before);
  result(await members[1]!.request(createVisibilityMessage(room.id, "public", members[1]!.id())), "rejected", "FORBIDDEN_AUTHORITY");
  result(await nextHost.request(createVisibilityMessage(room.id, "public", nextHost.id())), "accepted");
  for (const member of members) assert.equal(update(await member.next()).payload.deadlineMs, deadline);
});

test("countdown locks maps at the exact wait deadline; visibility preserves countdown, then closes at start", { timeout: 5000 }, async t => {
  const { host, room, add, members, at } = await fixture(t); const { member: guest } = await add("Second");
  const wait = room.deadlineMs!;
  at(wait - 1); result(await host.request(createMapChoiceMessage(room.id, "desert_rv", host.id())), "accepted");
  for (const member of members) await member.next();
  const beforeCountdown = structuredClone(room);
  // A skipped ID later arrives after a newer one: it must never execute.
  const staleId = host.id();
  at(wait);
  // Due phase publication precedes rejection, even with no maintenance callback.
  host.socket.send(JSON.stringify(createMapChoiceMessage(room.id, "super_meth_lab", host.id())));
  for (const member of members) assert.deepEqual(update(await member.next()), roomPublication(room));
  const locked = { ...beforeCountdown, phase: "countdown" as const, deadlineMs: wait + 10_000, mapVote: structuredClone(room.mapVote!) };
  assert.equal(locked.mapVote.candidates.length, 3);
  assert.equal(locked.mapVote.endsAtMs, wait + 10_000);
  result(await host.next(), "rejected", "INVALID_REQUEST");
  assert.deepEqual(room, locked);
  result(await host.request(createMapChoiceMessage(room.id, "super_meth_lab", host.id())), "rejected", "INVALID_REQUEST");
  assert.deepEqual(room, locked);
  result(await guest.request(createMapChoiceMessage(room.id, "super_meth_lab", guest.id())), "rejected", "FORBIDDEN_AUTHORITY");
  assert.deepEqual(room, locked);
  for (const mapId of ["random", null, 7]) {
    result(await host.request({ ...createMapChoiceMessage(room.id, "super_meth_lab", host.id()), payload: { mapId } }), "rejected", "INVALID_REQUEST");
    assert.deepEqual(room, locked);
  }
  const stale = await host.request(createMapChoiceMessage(room.id, "super_meth_lab", staleId));
  assert.ok(isSystemErrorMessage(stale)); assert.equal(stale.payload.code, "RESULT_UNAVAILABLE");
  assert.deepEqual(room, locked);
  const deadline = room.deadlineMs; assert.equal(deadline, wait + 10_000);
  for (const visibility of ["public", "private"] as const) {
    result(await host.request(createVisibilityMessage(room.id, visibility, host.id())), "accepted");
    for (const member of members) { const state = update(await member.next()); assert.equal(state.payload.deadlineMs, deadline); assert.equal(state.payload.mapId, "desert_rv"); }
  }
  at(deadline!);
  host.socket.send(JSON.stringify(createVisibilityMessage(room.id, "public", host.id())));
  for (const member of members) assert.equal(update(await member.next()).payload.phase, "playing");
  // The playing snapshot is followed by the match start for every member of this room.
  for (const member of members) assert.equal((await member.next()).type, "game:start");
  result(await host.next(), "rejected", "INVALID_REQUEST"); assert.equal(room.visibility, "private");
  const before = structuredClone(room);
  result(await host.request(createMapChoiceMessage(room.id, "super_meth_lab", host.id())), "rejected", "INVALID_REQUEST");
  assert.deepEqual(room, before);
});

test("fourth admission starts countdown without changing the chosen map or existing room properties", { timeout: 5000 }, async t => {
  const { host, room, add, members, at } = await fixture(t);
  await add("Second"); await add("Third");
  result(await host.request(createMapChoiceMessage(room.id, "desert_rv", host.id())), "accepted");
  for (const member of members) await member.next();
  const before = structuredClone(room);
  at(1500); const fourth = await add("Fourth");
  const expected = { ...before, lobby: structuredClone(room.lobby!), mapVote: structuredClone(room.mapVote!), phase: "countdown" as const, deadlineMs: 11_500,
    players: [...before.players, { id: fourth.member.playerId, nickname: "Fourth" }] };
  assert.equal(expected.mapVote.candidates.length, 3);
  assert.equal(expected.mapVote.endsAtMs, 11_500);
  assert.equal(fourth.roomId, before.id);
  assert.deepEqual(room, expected);
  assert.deepEqual(fourth.snapshot, roomPublication(room));
  assert.equal(getRoomByCode(before.code), room);
  result(await host.request(createMapChoiceMessage(room.id, "super_meth_lab", host.id())), "rejected", "INVALID_REQUEST");
  assert.deepEqual(room, expected);
});

test("countdown cancellation retains map and restores the new Host's map control", { timeout: 5000 }, async t => {
  const { host, room, add, members, at } = await fixture(t); await add("Second");
  result(await host.request(createMapChoiceMessage(room.id, "desert_rv", host.id())), "accepted");
  for (const member of members) await member.next();
  at(room.deadlineMs!); host.socket.send(JSON.stringify(createMapChoiceMessage(room.id, "super_meth_lab", host.id())));
  for (const member of members) await member.next(); result(await host.next(), "rejected", "INVALID_REQUEST");
  await host.close(); members.shift(); const nextHost = members[0]!;
  const state = update(await nextHost.next()); assert.equal(state.payload.phase, "waiting"); assert.equal(state.payload.mapId, "desert_rv");
  result(await nextHost.request(createMapChoiceMessage(room.id, "super_meth_lab", nextHost.id())), "accepted");
  assert.equal(update(await nextHost.next()).payload.mapId, "super_meth_lab"); assert.equal(room.deadlineMs, null);
});

test("duplicate control results never reapply an old value; changed content/context and stale rejected IDs stay rejected", { timeout: 5000 }, async t => {
  const { host, room, add, members } = await fixture(t); const { member } = await add("Second");
  const request = createMapChoiceMessage(room.id, "desert_rv", host.id());
  const accepted = await host.request(request); result(accepted, "accepted"); for (const actor of members) await actor.next();
  result(await host.request(createMapChoiceMessage(room.id, "super_meth_lab", host.id())), "accepted"); for (const actor of members) await actor.next();
  assert.deepEqual(await host.request({ ...request, clientLabel: "ignored" }), accepted); assert.equal(room.mapId, "super_meth_lab");
  for (const changed of [{ ...request, payload: { mapId: "super_meth_lab" } }, { ...request, roomId: "room_11111111-1111-4111-8111-111111111111" }]) {
    const reply = await host.request(changed); assert.ok(isSystemErrorMessage(reply)); assert.equal(reply.payload.code, "REQUEST_ID_CONFLICT");
  }
  const forbidden = createMapChoiceMessage(room.id, "desert_rv", member.id()); const rejection = await member.request(forbidden);
  result(rejection, "rejected", "FORBIDDEN_AUTHORITY");
  await host.close(); members.shift(); await member.next();
  assert.deepEqual(await member.request(forbidden), rejection); assert.equal(room.mapId, "super_meth_lab");
  result(await member.request(createMapChoiceMessage(room.id, "desert_rv", member.id())), "accepted"); await member.next();
});

test("empty lobby removes Host/options with the room; a new lobby gets Lab and a fresh Host", { timeout: 5000 }, async t => {
  const { host, room, client } = await fixture(t); const id = room.id; const code = room.code;
  result(await host.request(createMapChoiceMessage(id, "desert_rv", host.id())), "accepted"); await host.next();
  await host.close(); assert.equal(getRoom(id), undefined); assert.equal(getRoomByCode(code), undefined); assert.equal(room.hostPlayerId, null);
  const next = await client(); const joined = await next.request(createPlayerJoinMessage("Fresh", next.id())); assert.ok(isPlayerJoinedMessage(joined));
  const state = update(await next.next()); assert.equal(state.payload.mapId, "super_meth_lab"); assert.equal(state.payload.hostPlayerId, next.playerId);
  assert.equal(getRoomByPlayer(host.playerId), undefined);
});

for (const mapId of ["super_meth_lab", "desert_rv"] as const) test(`rematch retains completed ${mapId} and first returnee's Host with prior visibility`, { timeout: 5000 }, async t => {
  const { host, room, add, at } = await fixture(t); const { member } = await add("Second");
  result(await host.request(createMapChoiceMessage(room.id, mapId, host.id())), "accepted"); await host.next(); await member.next();
  applyRoomDeadlines(21_000);
  // The cards are drawn at random, so make sure this arena is offered and voted for.
  const others = (["super_meth_lab", "desert_rv", "car_wash"] as const).filter(id => id !== mapId);
  room.mapVote = { ...room.mapVote!, candidates: [others[0]!, mapId, others[1]!], votes: { [host.playerId]: mapId } };
  at(31_000); // Existing supplied-time room API, no new replay/rematch wire flow.
  finishRoom(room.id, 31_000);
  const rematchId = "room_99999999-9999-4999-8999-999999999999";
  t.after(() => deleteRoom(rematchId));
  const destination = joinRematch(member.playerId, 31_000, () => rematchId);
  assert.equal(destination.mapId, mapId); assert.equal(destination.visibility, "private"); assert.equal(destination.hostPlayerId, member.playerId);
  assert.equal(joinRematch(host.playerId, 31_000, () => { throw new Error("already created"); }).mapId, mapId);
});
