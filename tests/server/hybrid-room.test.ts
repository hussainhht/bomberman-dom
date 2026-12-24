import assert from "node:assert/strict";
import { test } from "node:test";
import { hostedRoom } from "../fixtures/hosted-room.js";

type Room = Awaited<ReturnType<typeof hostedRoom>>;
type Peer = Room["host"];
const setBots = (room: Room, peer: Peer, botCount: unknown) => peer.request("room:set-bots", { botCount }, { roomId: room.roomId });
async function lobby(peer: Peer) {
  await peer.flush();
  const { payload } = peer.frames.filter(frame => frame.type === "room:update").at(-1)!;
  const seats = Object.entries(payload.players as Record<string, { nickname: string; characterId: string; bot?: true }>).map(([id, seat]) => ({ id, ...seat }));
  return { payload, bots: seats.filter(seat => seat.bot), people: seats.filter(seat => !seat.bot) };
}

test("the host adds bots, and everyone sees them", async t => {
  const room = await hostedRoom(t);
  assert.equal((await setBots(room, room.host, 2)).status, "accepted");
  const guest = await room.connect();
  const { roomCode } = (await lobby(room.host)).payload;
  assert.equal((await lobby(room.host)).payload.phase, "waiting", "one person and two bots wait for someone");
  await guest.request("player:join", { mode: "code", code: roomCode, nickname: "Guest" });
  const seen = await lobby(guest);
  assert.equal(seen.payload.botCount, 2);
  assert.equal(seen.bots.length, 2);
  assert.equal(seen.payload.playerCount, 4);
  assert.deepEqual(Object.keys(seen.payload.lobby.positions).sort(), [...seen.people, ...seen.bots].map(seat => seat.id).sort());
  assert.equal(seen.payload.phase, "countdown", "two people and two bots are a full room");
});

test("three bots never start a room for one person who is not ready", async t => {
  const room = await hostedRoom(t, { lobbyWaitMs: 0 });
  await setBots(room, room.host, 3);
  assert.equal((await lobby(room.host)).payload.phase, "waiting");
  assert.equal((await room.host.request("room:ready", { ready: true }, { roomId: room.roomId })).status, "accepted");
  assert.equal((await lobby(room.host)).payload.phase, "countdown");
});

test("guests, outsiders and bad counts are refused", async t => {
  const room = await hostedRoom(t);
  const guest = await room.join("Guest");
  assert.equal((await setBots(room, guest, 1)).status, "rejected");
  assert.equal((await setBots(room, await room.connect(), 1)).status, "rejected");
  for (const bad of [4, -1, "2", null]) assert.equal((await setBots(room, room.host, bad)).status, "rejected");
  assert.equal((await lobby(guest)).bots.length, 0);
  await setBots(room, room.host, 2);
  assert.equal((await setBots(room, room.host, 0)).status, "rejected", "the countdown locks the bots");
});

test("people always come first: they take seats, names and characters from bots", async t => {
  const room = await hostedRoom(t);
  await setBots(room, room.host, 2);
  const before = (await lobby(room.host)).bots;
  await room.join(before[0]!.nickname);
  await room.join("Third");
  const three = await lobby(room.host);
  assert.equal(three.bots.length, 1, "a third person replaces a bot, even during the countdown");
  const wanted = three.bots[0]!.characterId;
  assert.equal((await room.host.request("room:select-character", { characterId: wanted }, { roomId: room.roomId })).status, "accepted");
  const swapped = await lobby(room.host);
  assert.notEqual(swapped.bots[0]!.characterId, wanted);
  assert.equal(new Set([...swapped.people, ...swapped.bots].map(seat => seat.characterId)).size, 4);
  const fourth = await room.join("Fourth");
  assert.equal((await lobby(fourth)).bots.length, 0);
});

test("a leaving guest hands the seat back to a bot and the countdown goes on", async t => {
  const room = await hostedRoom(t);
  await setBots(room, room.host, 3);
  const guest = await room.join("Guest");
  assert.equal((await lobby(room.host)).bots.length, 2);
  await guest.request("player:leave", {}, { roomId: room.roomId });
  const after = await lobby(room.host);
  assert.equal(after.bots.length, 3);
  assert.equal(after.payload.phase, "countdown");
  const spots = Object.values(after.payload.lobby.positions as Record<string, { x: number; y: number }>).map(({ x, y }) => `${x},${y}`);
  assert.equal(new Set(spots).size, 4, "nobody stands inside anybody");
});

test("two people and two bots play a whole match, get ranked and rematch with the same bots", async t => {
  const room = await hostedRoom(t, { countdownDurationMs: 30, createSeed: () => 7 });
  await room.setMode(room.host, "bad_blood");
  await setBots(room, room.host, 2);
  const guest = await room.join("Guest");
  const start = await room.host.find(frame => frame.type === "game:start");
  const players = Object.values(start.payload.state.players as Record<string, { id: string; nickname: string }>);
  const bots = players.filter(player => player.nickname.endsWith("CPU")).map(player => player.id);
  assert.equal(players.length, 4);
  assert.equal(bots.length, 2);
  let end;
  for (let i = 0; i < 7_000 && !end; i++) {
    room.advance(50);
    if (i % 100 === 99) { await room.host.flush(); end = room.host.frames.find(frame => frame.type === "game:end"); }
  }
  assert.ok(end, "the match ends");
  const { standings } = end.payload.state.outcome;
  assert.equal(standings.length, 4);
  assert.ok(standings.some((row: any) => bots.includes(row.playerId) && row.cratesDestroyed > 0) ||
    Object.keys(end.payload.state.blocks).length < Object.keys(start.payload.state.blocks).length, "the bots play");
  for (const peer of [room.host, guest]) assert.equal((await peer.request("player:join", { mode: "rematch", nickname: peer === guest ? "Guest" : "Host" })).status, "accepted");
  const again = await lobby(guest);
  assert.equal(again.payload.botCount, 2);
  assert.equal(again.bots.length, 2);
  assert.equal(again.payload.gameMode, "bad_blood");
});

test("a match stops when the last person leaves its bots behind", async t => {
  const room = await hostedRoom(t, { countdownDurationMs: 30 });
  await setBots(room, room.host, 2);
  const guest = await room.join("Guest");
  const { matchId } = await room.host.find(frame => frame.type === "game:start");
  await guest.request("player:leave", {}, { matchId });
  room.advance(100);
  assert.equal(room.server.getRooms().size, 1, "one person still plays on");
  await room.host.request("player:leave", {}, { matchId });
  room.advance(100);
  assert.equal(room.server.getRooms().size, 0);
});
