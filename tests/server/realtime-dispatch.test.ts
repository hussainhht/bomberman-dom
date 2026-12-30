import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import { hostedRoom } from "../fixtures/hosted-room.js";

type Peer = Awaited<ReturnType<typeof hostedRoom>>["host"];

function send(peer: Peer, type: string, requestId: string, fields: object): void {
  peer.socket.send(JSON.stringify({ protocolVersion: 1, type, payload: {}, requestId, ...fields }));
}

test("an oversized live message closes only its sender with status 1009", async t => {
  const { host, join, roomId } = await hostedRoom(t, { seatHoldMs: 0 });
  const guest = await join("Guest");
  await host.flush();
  const before = host.frames.length;
  const closed = once(guest.socket, "close");
  guest.socket.send("x".repeat(8193));
  assert.equal((await closed)[0], 1009);
  const update = await host.find(frame => frame.type === "room:update", before);
  assert.equal(update.payload.playerCount, 1);
  assert.equal((await host.request("chat:send", { text: "Still here" }, { roomId })).status, "accepted");
});

test("an oversized message closes with 1009 and keeps the sender's seat for a return", async t => {
  const { host, join, connect, roomId, server } = await hostedRoom(t);
  const guest = await join("Guest");
  await host.flush();
  const seat = server.getRooms().get(roomId)!.players[1]!;
  const before = host.frames.length;
  const closed = once(guest.socket, "close");
  guest.socket.send("x".repeat(8193));
  assert.equal((await closed)[0], 1009);
  const update = await host.find(frame => frame.type === "room:update", before);
  assert.equal(update.payload.players[seat.id].away, true);
  assert.equal(update.payload.playerCount, 2);
  assert.equal((await (await connect()).request("player:resume", { seatToken: seat.seatToken })).status, "accepted");
});

test("dispatch preserves chat publication, private reply, error and clock order", async t => {
  const { host, join, roomId } = await hostedRoom(t);
  const guest = await join("Guest");
  await Promise.all([host.flush(), guest.flush()]);
  const before = host.frames.length;
  const guestBefore = guest.frames.length;
  send(host, "chat:send", "req_77", { roomId, payload: { text: "One line" } });
  host.socket.send("{");
  send(host, "unknown:event", "req_78", {});
  await host.flush();
  await guest.flush();
  const frames = host.frames.slice(before);
  assert.deepEqual(frames.map(frame => frame.type), ["chat:message", "request:result", "system:error", "clock:pong"]);
  assert.equal(frames[1]!.requestId, "req_77");
  assert.equal(frames[1]!.payload.data.messageId, frames[0]!.payload.messageId);
  assert.equal(frames[2]!.payload.code, "INVALID_MESSAGE");
  assert.deepEqual(guest.frames.slice(guestBefore, -1), [frames[0]]);
});

test("live pause results evict the oldest of 257, expire at exactly 30 seconds, and remain connection-local", async t => {
  const { host, connect, roomId, advance } = await hostedRoom(t);
  const context = { roomId, matchId: "match_00000000-0000-4000-8000-000000000001" };
  const request = (peer: Peer, id: number) => send(peer, "game:pause-request", `req_${id}`, context);
  const lastCode = async (peer: Peer, id: number) => {
    request(peer, id);
    await peer.flush();
    const frame = peer.frames.at(-2)!;
    assert.equal(frame.requestId, `req_${id}`);
    return frame.payload.code;
  };
  for (let id = 1; id <= 256; id++) request(host, id);
  assert.equal(await lastCode(host, 1), "MATCH_NOT_ACTIVE");
  request(host, 257);
  assert.equal(await lastCode(host, 1), "STALE_REQUEST", "the duplicate did not change eviction order");
  assert.equal(await lastCode(await connect(), 1), "MATCH_NOT_ACTIVE");
  advance(29_999);
  assert.equal(await lastCode(host, 2), "MATCH_NOT_ACTIVE");
  advance(1);
  assert.equal(await lastCode(host, 2), "STALE_REQUEST");
});

test("seat transfer retires pending combat inputs and the old socket cannot drive the new seat", async t => {
  const { host, join, connect, roomId, server, advance } = await hostedRoom(t, {
    lobbyWaitMs: 0, countdownDurationMs: 0, createSeed: () => 42,
  });
  const guest = await join("Guest");
  const { matchId } = await guest.find(frame => frame.type === "game:start");
  const room = server.getRooms().get(roomId)!;
  const seat = room.players[1]!;
  const context = { roomId, matchId };
  send(guest, "player:bomb", "req_20", context);
  send(guest, "player:move", "req_21", { ...context, payload: { inputSeq: 99, direction: "left" } });
  await guest.flush();
  assert.equal(room.activeMatch!.inputs.queuedInputs.length, 2);

  const replacement = await connect();
  assert.equal((await replacement.request("player:resume", { seatToken: seat.seatToken })).status, "accepted");
  send(guest, "player:bomb", "req_22", context);
  send(guest, "player:move", "req_23", { ...context, payload: { inputSeq: 100, direction: "left" } });
  await guest.flush();
  assert.equal(room.activeMatch!.inputs.queuedInputs.length, 0);
  assert.equal(room.activeMatch!.inputs.pendingRequests.size, 0);
  send(replacement, "player:move", "req_2", { ...context, payload: { inputSeq: 1, direction: "left" } });
  await replacement.flush();
  advance(51);
  const published = await host.find(frame => frame.type === "game:update");
  assert.deepEqual(published, await replacement.find(frame => frame.type === "game:update"));
  assert.equal(published.payload.state.players[seat.id].ackSeq, 1);
  assert.deepEqual(published.payload.state.bombs, {});
  await guest.flush();
  assert.ok(!guest.frames.some(frame => frame.type === "game:update"));
});
