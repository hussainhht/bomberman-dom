import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { hostedRoom } from "../fixtures/hosted-room.js";
import { readRoomList } from "../../src/shared/protocol/rooms.js";

type Peer = Awaited<ReturnType<typeof hostedRoom>>["host"];

const send = (peer: Peer, type: string, payload: object = {}, fields: object = {}) =>
  peer.socket.send(JSON.stringify({ protocolVersion: 1, type, payload, ...fields }));

/** The fixture's room is private; a second connection looks at the list from the start screen. */
async function scene(t: TestContext, options: Parameters<typeof hostedRoom>[1] = {}) {
  const room = await hostedRoom(t, options);
  const visitor = await room.connect();
  send(visitor, "rooms:watch");
  const listed = (matches: (rooms: NonNullable<ReturnType<typeof readRoomList>>) => boolean) =>
    visitor.find(frame => { const rooms = readRoomList(frame); return rooms !== null && matches(rooms); });
  let counter = 100;
  /** Asks without waiting for the host's answer. */
  const ask = (peer: Peer, nickname: string) => {
    const requestId = `req_${++counter}`;
    send(peer, "player:join", { mode: "room", roomId: room.roomId, nickname }, { requestId });
    return { answer: () => peer.find(frame => frame.type === "request:result" && frame.requestId === requestId).then(frame => frame.payload) };
  };
  const requests = async () => {
    await room.host.flush();
    return (room.host.frames.filter(frame => frame.type === "room:update").at(-1)!.payload.joinRequests ?? []) as { id: string; nickname: string }[];
  };
  const respond = (peer: Peer, joinRequestId: string, accept: boolean) =>
    peer.request("room:answer-join", { joinRequestId, accept }, { roomId: room.roomId });
  return { room, visitor, listed, ask, requests, respond };
}

test("the start screen sees rooms, their mode and their visibility, but never a code", async t => {
  const { room, visitor, listed } = await scene(t);
  const [entry] = readRoomList(await listed(rooms => rooms.length === 1))!;
  assert.deepEqual(entry, { roomId: room.roomId, hostNickname: "Host", visibility: "private", gameMode: null, people: 1, bots: 0, maxPlayers: 4, phase: "waiting" });
  await room.setMode(room.host, "bad_blood");
  await room.host.request("room:set-bots", { botCount: 2 }, { roomId: room.roomId });
  await room.host.request("room:set-visibility", { visibility: "public" }, { roomId: room.roomId });
  await listed(([only]) => only?.gameMode === "bad_blood" && only.bots === 2 && only.visibility === "public");
  const { code } = room.server.getRooms().get(room.roomId)!;
  assert.ok(!JSON.stringify(visitor.frames).includes(code));
  assert.ok(!room.host.frames.some(frame => frame.type === "rooms:list"), "only people who look get the list");
  await room.host.request("player:leave", {});
  await listed(rooms => rooms.length === 0);
});

test("a public room opens from the list; a bad or closed room does not", async t => {
  const { room, visitor } = await scene(t);
  await room.host.request("room:set-visibility", { visibility: "public" }, { roomId: room.roomId });
  const joined = await visitor.request("player:join", { mode: "room", roomId: room.roomId, nickname: "Visitor" });
  assert.equal(joined.data.roomId, room.roomId);
  const other = await room.connect();
  for (const roomId of ["room_nope", 5, undefined]) {
    assert.equal((await other.request("player:join", { mode: "room", roomId, nickname: "Other" })).code, "ROOM_NOT_FOUND");
  }
});

test("a private room asks its host: accept lets the person in with the normal join result", async t => {
  const { room, visitor, ask, requests, respond } = await scene(t);
  const guest = await room.join("Guest");
  const { answer } = ask(visitor, "Visitor");
  await visitor.flush();
  const [request] = await requests();
  assert.equal(request!.nickname, "Visitor");
  assert.ok(!visitor.frames.some(frame => frame.type === "room:update"), "nothing about the room before the answer");
  assert.equal((await visitor.request("player:join", { mode: "quick_play", nickname: "Visitor" })).code, "JOIN_PENDING");
  assert.equal((await respond(guest, request!.id, true)).code, "FORBIDDEN_AUTHORITY");
  assert.equal((await respond(room.host, request!.id, true)).status, "accepted");
  const result = await answer();
  assert.equal(result.status, "accepted");
  assert.equal(result.data.roomId, room.roomId);
  assert.equal((await requests()).length, 0);
  assert.equal(room.server.getRooms().get(room.roomId)!.players.length, 3);
});

test("decline, cancel, disconnect and a closing room all end a request", async t => {
  const { room, visitor, ask, requests, respond } = await scene(t);
  const first = ask(visitor, "Visitor");
  await visitor.flush();
  await respond(room.host, (await requests())[0]!.id, false);
  assert.equal((await first.answer()).code, "JOIN_DECLINED");
  assert.equal((await ask(visitor, "Visitor").answer()).code, "JOIN_COOLDOWN");
  assert.equal((await respond(room.host, "join_1", true)).code, "INVALID_REQUEST");

  const second = await room.connect();
  const cancelled = ask(second, "Second");
  await second.flush();
  send(second, "room:cancel-join");
  assert.equal((await cancelled.answer()).code, "JOIN_CANCELLED");
  ask(second, "Second");
  await second.flush();
  assert.equal((await requests()).length, 1);
  second.socket.close();
  await room.host.find(() => room.server.getRooms().get(room.roomId)!.joinRequests.length === 0);

  const third = await room.connect();
  const orphan = ask(third, "Third");
  await third.flush();
  await room.host.request("player:leave", {});
  assert.equal((await orphan.answer()).code, "ROOM_NOT_FOUND");
});

test("people still waiting for the host are told when the match starts without them", async t => {
  const { room, visitor, ask, requests } = await scene(t, { lobbyWaitMs: 0, countdownDurationMs: 300 });
  await room.join("Guest");
  const { answer } = ask(visitor, "Visitor");
  await visitor.flush();
  assert.equal((await requests()).length, 1);
  await room.host.find(frame => frame.type === "game:start");
  assert.equal((await answer()).code, "MATCH_ALREADY_STARTED");
  assert.equal((await visitor.request("player:join", { mode: "create_lobby", nickname: "Visitor" })).status, "accepted", "and can go elsewhere");
});

test("a host's late yes does not pull someone out of the match they are in by now", async t => {
  const { room, visitor, requests, respond, ask } = await scene(t, { lobbyWaitMs: 0, countdownDurationMs: 300 });
  const own = await visitor.request("player:join", { mode: "create_lobby", nickname: "Visitor" });
  const { answer } = ask(visitor, "Visitor");
  const friend = await room.connect();
  assert.equal((await friend.request("player:join", { mode: "code", code: own.data.roomCode, nickname: "Friend" })).status, "accepted");
  await visitor.find(frame => frame.type === "game:start");
  assert.equal((await respond(room.host, (await requests())[0]!.id, true)).status, "accepted");
  assert.equal((await answer()).code, "MATCH_ALREADY_STARTED");
  assert.equal(room.server.getRooms().get(own.data.roomId)!.players.length, 2);
  assert.equal(room.server.getRooms().get(room.roomId)!.players.length, 1);
});

test("opening the room to everyone lets the waiting people in", async t => {
  const { room, visitor, ask } = await scene(t);
  const { answer } = ask(visitor, "Visitor");
  await visitor.flush();
  await room.host.request("room:set-visibility", { visibility: "public" }, { roomId: room.roomId });
  assert.equal((await answer()).status, "accepted");
});

test("a taken name or a full room is refused before the host is asked", async t => {
  const { room, visitor, ask, requests } = await scene(t);
  assert.equal((await ask(visitor, "host").answer()).code, "NICKNAME_TAKEN");
  for (const name of ["A", "B", "C"]) await room.join(name);
  assert.equal((await ask(visitor, "Visitor").answer()).code, "ROOM_FULL");
  assert.equal((await requests()).length, 0);
});
