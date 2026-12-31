import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { setTimeout as wait } from "node:timers/promises";
import { hostedRoom } from "../fixtures/hosted-room.js";
import type { OrchestratorOptions } from "../../src/server/orchestrator.js";

type Room = Awaited<ReturnType<typeof hostedRoom>>;
type Peer = Room["host"];

const latest = async (peer: Peer) => { await peer.flush(); return peer.frames.filter(frame => frame.type === "room:update").at(-1)!.payload; };
const send = (peer: Peer, type: string, payload: object = {}, fields: object = {}) =>
  peer.socket.send(JSON.stringify({ protocolVersion: 1, type, payload, ...fields }));
async function until(condition: () => boolean) {
  for (let i = 0; i < 1_000 && !condition(); i++) await wait(2);
  assert.ok(condition(), condition.toString());
}

/** A two-person room whose guest's join result, with its secret, is known. */
async function pair(t: TestContext, options: OrchestratorOptions = {}) {
  const room = await hostedRoom(t, options);
  const { roomCode } = await latest(room.host);
  const guest = await room.connect();
  const seat = (await guest.request("player:join", { mode: "code", code: roomCode, nickname: "Guest" })).data;
  const live = () => room.server.getRooms().get(room.roomId);
  return {
    room, guest, seat, live,
    ready: (peer: Peer, value: unknown = true) => peer.request("room:ready", { ready: value }, { roomId: room.roomId }),
    async back() {
      const peer = await room.connect();
      return { peer, result: await peer.request("player:resume", { seatToken: seat.seatToken }) };
    },
    async drop(peer: Peer) {
      const away = () => live()?.players.filter(member => member.away).length ?? 0;
      const before = away();
      peer.socket.close();
      await until(() => away() > before);
    },
  };
}

test("a refresh in the lobby keeps the seat, and nobody else learns its secret", async t => {
  const { room, guest, seat, back, drop, ready } = await pair(t);
  await room.host.request("chat:send", { text: "still there?" }, { roomId: room.roomId });
  send(guest, "lobby:move", { direction: "right", inputSeq: 40 }, { requestId: "req_90", roomId: room.roomId });
  await drop(guest);
  assert.equal((await latest(room.host)).players[seat.playerId].away, true);
  const { peer, result } = await back();
  assert.equal(result.status, "accepted");
  assert.deepEqual(result.data, { ...seat, phase: "waiting" }, "the same person, room and character");
  const after = await latest(peer);
  assert.equal(after.players[seat.playerId].away, undefined);
  assert.equal(Object.keys(after.players).length, 2);
  assert.ok(peer.frames.some(frame => frame.type === "chat:message" && frame.payload.text === "still there?"));
  send(peer, "lobby:move", { direction: "none", inputSeq: 1 }, { requestId: "req_90", roomId: room.roomId });
  await ready(peer);
  assert.equal((await latest(peer)).lobby.positions[seat.playerId].settledInputSeq, 1, "a new page numbers its inputs from one");
  assert.ok(!JSON.stringify(room.host.frames).includes(seat.seatToken));
});

test("the only person in a lobby can refresh, and an abandoned lobby closes", async t => {
  const room = await hostedRoom(t, { seatHoldMs: 60 });
  const token = room.server.getRooms().get(room.roomId)!.players[0]!.seatToken;
  room.host.socket.close();
  await until(() => room.server.getRooms().get(room.roomId)!.players[0]!.away);
  const peer = await room.connect();
  assert.equal((await peer.request("player:resume", { seatToken: token })).status, "accepted");
  await wait(100);
  assert.equal(room.server.getRooms().size, 1, "coming back stops the timer");
  peer.socket.close();
  await until(() => room.server.getRooms().size === 0);
  const late = await room.connect();
  assert.equal((await late.request("player:resume", { seatToken: token })).code, "SEAT_GONE");
});

test("a refresh in a match: a bot plays meanwhile, then the person continues where the match is now", async t => {
  const { room, guest, seat, back, drop, live } = await pair(t, { countdownDurationMs: 30, lobbyWaitMs: 0 });
  const { matchId } = await guest.find(frame => frame.type === "game:start");
  room.advance(200);
  send(guest, "player:move", { direction: "left", inputSeq: 500 }, { roomId: room.roomId, matchId });
  await guest.flush();
  await drop(guest);
  const spot = { ...live()!.match!.players[seat.playerId]! };
  for (let i = 0; i < 40; i++) room.advance(50);
  const driven = live()!.match!.players[seat.playerId]!;
  assert.ok(Math.hypot(driven.x - spot.x, driven.y - spot.y) > 0.3, "a bot keeps the character alive");
  assert.equal(live()!.match!.outcome, null);

  const { peer } = await back();
  const start = await peer.find(frame => frame.type === "game:start");
  assert.equal(start.matchId, matchId);
  assert.equal(start.tick, live()!.match!.tick);
  assert.ok(Object.keys(start.payload.state.players).length === 2 && start.payload.map.walls.length > 0);
  assert.equal(start.payload.state.players[seat.playerId].ackSeq, 0);
  send(peer, "player:move", { direction: "none", inputSeq: 1 }, { roomId: room.roomId, matchId });
  await peer.flush();
  for (let i = 0; i < 4; i++) room.advance(50);
  const update = await peer.find(frame => frame.type === "game:update");
  assert.equal(update.seq, Number(start.seq) + 1, "nothing is missing after the restart");
  assert.equal(live()!.match!.players[seat.playerId]!.ackSeq, 1, "a new page numbers its inputs from one");
  assert.deepEqual(live()!.match!.bots, []);
});

test("leaving a match never ends it for the others, and the seat is really gone", async t => {
  const { room, guest, seat, back, live } = await pair(t, { countdownDurationMs: 30, lobbyWaitMs: 0 });
  await room.host.find(frame => frame.type === "game:start");
  await guest.request("player:leave", {});
  for (let i = 0; i < 20; i++) room.advance(50);
  assert.equal(live()!.match!.outcome, null);
  assert.deepEqual(live()!.match!.bots, [seat.playerId]);
  assert.equal((await back()).result.code, "SEAT_GONE");
  assert.ok(!room.host.frames.some(frame => frame.type === "game:end"));
});

test("a seat that stays empty is flagged as left, and still opens again until the match ends", async t => {
  const { room, guest, seat, back, drop, live } = await pair(t, { countdownDurationMs: 30, lobbyWaitMs: 0, seatHoldMs: 40 });
  await guest.find(frame => frame.type === "game:start");
  await drop(guest);
  await until(() => live()!.match!.bots.includes(seat.playerId));
  assert.equal(live()!.match!.stats[seat.playerId]!.departed, true);
  assert.equal((await back()).result.status, "accepted");
  assert.deepEqual(live()!.match!.bots, []);
  assert.equal(live()!.match!.stats[seat.playerId]!.departed, false);
});

test("a match nobody returns to is closed", async t => {
  const { room, guest, drop } = await pair(t, { countdownDurationMs: 30, lobbyWaitMs: 0, seatHoldMs: 40 });
  await guest.find(frame => frame.type === "game:start");
  await drop(guest);
  room.host.socket.close();
  await until(() => room.server.getRooms().size === 0);
});

test("a refresh on the results shows them again", async t => {
  const { guest, room, seat, back, drop, live } = await pair(t, { countdownDurationMs: 30, lobbyWaitMs: 0 });
  await guest.find(frame => frame.type === "game:start");
  Object.assign(live()!.match!.players[seat.playerId]!, { lives: 0, eliminated: true });
  room.advance(50);
  const end = await guest.find(frame => frame.type === "game:end");
  await drop(guest);
  const { peer } = await back();
  const start = await peer.find(frame => frame.type === "game:start");
  assert.equal(start.payload.state.outcome, null);
  assert.equal(Number(start.seq) + 1, end.seq);
  assert.deepEqual(await peer.find(frame => frame.type === "game:end"), end);
  assert.equal((await peer.request("player:join", { mode: "rematch", nickname: "Guest" })).status, "accepted");
});

test("a second tab takes the seat over and the first one is told", async t => {
  const { guest, seat, back, live } = await pair(t);
  const { result } = await back();
  assert.equal(result.status, "accepted");
  await guest.find(frame => frame.type === "seat:moved");
  guest.socket.close();
  await wait(50);
  assert.equal(live()!.players.find(member => member.id === seat.playerId)!.away, false, "the old tab cannot take the seat with it");
});

test("the first tab comes back as somebody else, and the room still closes when both are gone", async t => {
  const { room, guest, seat, back, live } = await pair(t, { seatHoldMs: 40 });
  const { peer } = await back();
  await guest.find(frame => frame.type === "seat:moved");
  const again = await guest.request("player:join", { mode: "code", code: seat.roomCode, nickname: "First tab" });
  assert.equal(again.status, "accepted");
  assert.notEqual(again.data.playerId, seat.playerId);
  assert.equal(Object.keys((await latest(peer)).players).length, 3, "everyone sees all three people");
  await guest.request("player:leave", {});
  assert.ok(live()!.players.some(member => member.id === seat.playerId), "leaving in one tab keeps the seat of the other");
  for (const { socket } of [room.host, guest, peer]) socket.close();
  await until(() => room.server.getRooms().size === 0);
});

test("choosing a private room from the results goes to the rematch and leaves no empty room behind", async t => {
  const { guest, room, seat, live } = await pair(t, { countdownDurationMs: 30, lobbyWaitMs: 0, seatHoldMs: 40 });
  await guest.find(frame => frame.type === "game:start");
  Object.assign(live()!.match!.players[seat.playerId]!, { lives: 0, eliminated: true });
  room.advance(50);
  await guest.find(frame => frame.type === "game:end");
  const joined = await guest.request("player:join", { mode: "room", roomId: room.roomId, nickname: "Guest" });
  assert.equal(joined.status, "accepted");
  assert.notEqual(joined.data.roomId, room.roomId);
  for (const { socket } of [room.host, guest]) socket.close();
  await until(() => room.server.getRooms().size === 0);
});

test("resume refuses nonsense and people who already sit somewhere", async t => {
  const { room, guest, seat } = await pair(t);
  assert.equal((await guest.request("player:resume", { seatToken: seat.seatToken })).code, "SEAT_GONE");
  const peer = await room.connect();
  assert.equal((await peer.request("player:resume", { seatToken: "33333333-3333-4333-8333-333333333333" })).code, "SEAT_GONE");
  send(peer, "player:resume", { seatToken: 7 }, { requestId: "req_70" });
  await peer.find(frame => frame.type === "system:error" && frame.requestId === "req_70");
});

test("everyone ready starts the countdown early; one person changes their mind in time", async t => {
  const { room, guest, ready, seat } = await pair(t);
  assert.equal((await latest(room.host)).phase, "waiting");
  await ready(guest);
  assert.equal((await latest(room.host)).players[seat.playerId].ready, true);
  await ready(guest, false);
  await ready(room.host);
  assert.equal((await latest(room.host)).phase, "waiting");
  await ready(guest);
  assert.equal((await latest(room.host)).phase, "countdown");
  assert.equal((await ready(guest, false)).status, "rejected");
});

test("ready needs somebody to play with, a member and a real answer", async t => {
  const { room, guest, ready } = await pair(t);
  assert.equal((await ready(await room.connect())).code, "FORBIDDEN_AUTHORITY");
  assert.equal((await ready(guest, "yes")).code, "INVALID_REQUEST");
  await guest.request("player:leave", {});
  await ready(room.host);
  assert.equal((await latest(room.host)).phase, "waiting", "alone without bots nothing starts");
  await room.host.request("room:set-bots", { botCount: 1 }, { roomId: room.roomId });
  assert.equal((await latest(room.host)).phase, "countdown", "adding a bot completes the room");
});

test("someone away does not block the ready people, and the host's controls pass on meanwhile", async t => {
  const { room, guest, ready, drop, live } = await pair(t);
  await ready(guest);
  const third = await room.join("Third");
  await drop(room.host);
  assert.equal((await third.request("room:set-bot-difficulty", { botDifficulty: "easy" }, { roomId: room.roomId })).status, "rejected");
  assert.equal((await guest.request("room:set-bot-difficulty", { botDifficulty: "easy" }, { roomId: room.roomId })).status, "accepted");
  assert.equal((await latest(third)).botDifficulty, "easy");
  assert.equal((await guest.request("room:set-bot-difficulty", { botDifficulty: "brutal" }, { roomId: room.roomId })).status, "rejected");
  await ready(third);
  assert.equal(live()!.phase, "countdown");
});
