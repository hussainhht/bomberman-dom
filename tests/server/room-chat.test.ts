import assert from "node:assert/strict";
import { test } from "node:test";
import { createChatAllowance } from "../../src/server/chat.js";
import { hostedRoom } from "../fixtures/hosted-room.js";

type Room = Awaited<ReturnType<typeof hostedRoom>>;
type Peer = Room["host"];

const chat = (peer: Peer, text: unknown, context: object = {}) => peer.request("chat:send", { text }, context);
/** Every chat line this connection has had so far. */
const lines = async (peer: Peer) => { await peer.flush(); return peer.frames.filter(frame => frame.type === "chat:message"); };
const members = (room: Room, roomId = room.roomId) => room.server.getRooms().get(roomId)!.players;

/** A new connection takes the seat over and gets the room's kept lines again. */
async function replayed(room: Room, seatToken: string) {
  const back = await room.connect();
  assert.equal((await back.request("player:resume", { seatToken })).status, "accepted");
  return lines(back);
}

test("chat allowance: three at once, then one every two seconds, never more than three", () => {
  const bucket = createChatAllowance();
  const spend = (...times: number[]) => times.map(at => bucket.spend(at));
  assert.deepEqual(spend(10_000, 10_000, 10_000, 10_000), [true, true, true, false]);
  assert.deepEqual(spend(5_000, 11_000, 11_999), [false, false, false], "an earlier clock gives nothing back");
  assert.deepEqual(spend(12_000, 12_000), [true, false], "parts of a token add up to exactly one");
  assert.deepEqual(spend(13_999, 14_000), [false, true]);
  assert.deepEqual(spend(1_000_000, 1_000_000, 1_000_000, 1_000_000), [true, true, true, false]);
  const other = createChatAllowance();
  assert.deepEqual([other.spend(10_000), other.spend(5_000)], [true, true], "each connection has its own, and an earlier clock takes nothing");
});

test("a chat line reaches its own room only, under the sender the server knows", async t => {
  const room = await hostedRoom(t);
  const guest = await room.join("Guest");
  const otherHost = await room.connect();
  const other = (await otherHost.request("player:join", { mode: "create_lobby", nickname: "Host" })).data;
  const otherGuest = await room.connect();
  await otherGuest.request("player:join", { mode: "code", code: other.roomCode, nickname: "Guest" });
  const [host, sender] = members(room);

  const claims = { playerId: host!.id, nickname: "Host", sender: "Host", roomId: other.roomId };
  const sent = await guest.request("chat:send", { text: " Cafe\u0301 \t <b>مرحبا</b>\n👩‍🔬 ", ...claims });
  assert.equal(sent.status, "accepted");
  const [line] = await lines(room.host);
  assert.equal(line!.roomId, room.roomId);
  assert.deepEqual(line!.payload, {
    messageId: "chat_1", playerId: sender!.id, nickname: "Guest", text: "Café <b>مرحبا</b> 👩‍🔬",
  });
  assert.deepEqual(await lines(guest), [line]);
  assert.deepEqual(await lines(otherHost), []);
  assert.deepEqual(await lines(otherGuest), []);

  // Naming another room in the envelope does not send into it.
  assert.equal((await chat(guest, "over there", { roomId: other.roomId })).code, "NOT_IN_ROOM");
  assert.equal((await chat(otherHost, "our side")).data.messageId, "chat_1", "each room numbers its own lines");
  assert.equal((await lines(otherGuest))[0]!.payload.text, "our side");
  assert.equal((await lines(room.host)).length, 1);
  assert.equal((await lines(guest)).length, 1);

  await guest.request("player:leave", {});
  assert.equal((await chat(guest, "still here?")).code, "NOT_IN_ROOM");
  assert.equal((await chat(room.host, "new topic")).status, "accepted");
  assert.equal((await lines(guest)).length, 1, "someone who left hears nothing more");
});

test("a refused chat line costs no allowance, takes no number and is not kept", async t => {
  const room = await hostedRoom(t);
  const stranger = await room.connect();
  assert.equal((await chat(stranger, "before joining")).code, "NOT_IN_ROOM");

  const refused: [unknown, string][] = [
    ["", "CHAT_EMPTY"], ["   ", "CHAT_EMPTY"], [42, "CHAT_EMPTY"], ["a\u202e", "CHAT_INVALID_TEXT"],
    ["x".repeat(201), "CHAT_TOO_LONG"], ["x" + "\u0301".repeat(400), "CHAT_TOO_MANY_BYTES"],
  ];
  for (const [text, code] of refused) assert.equal((await chat(room.host, text)).code, code, code);
  assert.deepEqual(await lines(room.host), []);

  for (const number of [1, 2, 3]) assert.equal((await chat(room.host, `line ${number}`)).data.messageId, `chat_${number}`);
  assert.equal((await chat(room.host, "too many")).code, "CHAT_RATE_LIMITED");
  room.advance(1_999);
  assert.equal((await chat(room.host, "too soon")).code, "CHAT_RATE_LIMITED");
  room.advance(1);
  assert.equal((await chat(room.host, "x".repeat(200))).data.messageId, "chat_4");
  assert.equal((await chat(room.host, "no second one")).code, "CHAT_RATE_LIMITED");

  const kept = ["line 1", "line 2", "line 3", "x".repeat(200)];
  assert.deepEqual((await lines(room.host)).map(line => line.payload.text), kept);
  assert.deepEqual((await replayed(room, members(room)[0]!.seatToken)).map(line => line.payload.text), kept);
});

test("the allowance stays with the connection through every phase and a rematch, which starts an empty chat", async t => {
  const room = await hostedRoom(t, { countdownDurationMs: 1_500 });
  const guest = await room.join("Guest");
  const [host, second] = members(room);
  /** One token has grown back: exactly one line gets through, and everyone in the room has it. */
  const oneLine = async (text: string) => {
    room.advance(2_000);
    assert.equal((await chat(room.host, text)).status, "accepted", text);
    assert.equal((await chat(room.host, `${text} again`)).code, "CHAT_RATE_LIMITED", text);
    assert.equal((await lines(guest)).at(-1)!.payload.text, text);
  };
  for (const text of ["a", "b", "c"]) assert.equal((await chat(room.host, text)).status, "accepted");
  assert.equal((await chat(room.host, "d")).code, "CHAT_RATE_LIMITED");

  for (const peer of [room.host, guest]) await peer.request("room:ready", { ready: true }, { roomId: room.roomId });
  assert.equal(room.server.getRooms().get(room.roomId)!.phase, "countdown");
  assert.equal((await chat(room.host, "countdown")).code, "CHAT_RATE_LIMITED", "a new phase gives nothing back");
  await oneLine("counting down");

  await guest.find(frame => frame.type === "game:start");
  assert.equal((await chat(room.host, "playing")).code, "CHAT_RATE_LIMITED");
  await oneLine("playing");

  Object.assign(room.server.getRooms().get(room.roomId)!.match!.players[second!.id]!, { lives: 0, eliminated: true });
  room.advance(50);
  await guest.find(frame => frame.type === "game:end");
  assert.equal((await chat(room.host, "results")).code, "CHAT_RATE_LIMITED");
  await oneLine("results");

  const next = (await room.host.request("player:join", { mode: "rematch", nickname: "Host" })).data;
  assert.notEqual(next.roomId, room.roomId);
  assert.equal((await chat(room.host, "moved")).code, "CHAT_RATE_LIMITED", "a new room gives nothing back");
  const before = (await lines(guest)).length;
  room.advance(2_000);
  assert.equal((await chat(room.host, "fresh room")).data.messageId, "chat_1");
  assert.equal((await lines(guest)).length, before, "the results room does not hear the rematch");
  const heard = (await lines(room.host)).length;
  assert.equal((await chat(guest, "still on the results")).status, "accepted");
  assert.equal((await lines(room.host)).length, heard, "and the other way round");

  assert.equal(members(room, next.roomId)[0]!.id, host!.id);
  const kept = await replayed(room, members(room, next.roomId)[0]!.seatToken);
  assert.deepEqual(kept.map(line => [line.roomId, line.payload.text]), [[next.roomId, "fresh room"]]);
});

test("a returning player gets the last 100 lines in order, under the names they were sent with", async t => {
  const room = await hostedRoom(t);
  const guest = await room.join("Jesse");
  const [host, second] = members(room);
  assert.equal((await chat(room.host, "line 1")).status, "accepted");
  assert.equal((await chat(guest, "line 2")).status, "accepted");
  await guest.request("player:leave", {});
  for (let number = 3; number <= 101; number++) {
    room.advance(2_000);
    assert.equal((await chat(room.host, `line ${number}`)).status, "accepted");
  }

  const kept = await replayed(room, host!.seatToken);
  assert.deepEqual(kept.map(line => line.payload.messageId), Array.from({ length: 100 }, (_, index) => `chat_${index + 2}`));
  assert.deepEqual(kept.map(line => line.payload.text), Array.from({ length: 100 }, (_, index) => `line ${index + 2}`));
  assert.deepEqual([kept[0]!.payload.playerId, kept[0]!.payload.nickname], [second!.id, "Jesse"], "the sender has left since");
  assert.deepEqual([kept[1]!.payload.playerId, kept[1]!.payload.nickname], [host!.id, "Host"]);
});

test("someone who joins gets the conversation so far before anything new, and nobody else gets it again", async t => {
  const room = await hostedRoom(t);
  for (const text of ["first", "second"]) assert.equal((await chat(room.host, text)).status, "accepted");
  const guest = await room.join("Guest");
  await chat(room.host, "third");
  assert.deepEqual((await lines(guest)).map(line => [line.payload.messageId, line.payload.text]),
    [["chat_1", "first"], ["chat_2", "second"], ["chat_3", "third"]]);
  assert.equal(guest.frames[0]!.type, "request:result", "the page knows its room before the lines arrive");
  assert.equal((await lines(room.host)).length, 3);

  // Another room starts without them.
  await guest.request("player:leave", {});
  await guest.request("player:join", { mode: "create_lobby", nickname: "Guest" });
  assert.equal((await lines(guest)).length, 3);
});
