import assert from "node:assert/strict";
import { once } from "node:events";
import type { IncomingMessage } from "node:http";
import { test, type TestContext } from "node:test";
import WebSocket from "ws";
import { createApplication } from "../../src/server/application.js";
import type { OrchestratorOptions } from "../../src/server/orchestrator.js";
import { isPlayerId } from "../../src/shared/protocol/common.js";
import { hostedRoom } from "../fixtures/hosted-room.js";

type Room = Awaited<ReturnType<typeof hostedRoom>>;
type Peer = Room["host"];

/** Two matches of two people each on one server, both started at the same server time. */
async function twoMatches(t: TestContext, options: OrchestratorOptions = {}) {
  const room = await hostedRoom(t, { lobbyWaitMs: 0, countdownDurationMs: 50, ...options });
  const guest = await room.join("Guest");
  const otherHost = await room.connect();
  const made = (await otherHost.request("player:join", { mode: "create_lobby", nickname: "Other" })).data;
  const otherGuest = await room.connect();
  await otherGuest.request("player:join", { mode: "code", code: made.roomCode, nickname: "Fourth" });
  const match = async (roomId: string, first: Peer, second: Peer) => {
    const start = await first.find(frame => frame.type === "game:start");
    await second.find(frame => frame.type === "game:start");
    return { peers: [first, second], start, context: { roomId, matchId: start.matchId }, state: room.server.getRooms().get(roomId)! };
  };
  return { room, a: await match(room.roomId, room.host, guest), b: await match(made.roomId, otherHost, otherGuest) };
}

/** Everything about its match that this connection has had. */
const publications = async (peer: Peer) => { await peer.flush(); return peer.frames.filter(frame => frame.type.startsWith("game:")); };
/** The players as the newest publication shows them. */
const shown = async (peer: Peer) => (await publications(peer)).at(-1)!.payload.state.players;

/** Lets match time pass, one scheduler pass for every 50 ms. */
function run(room: Room, ms: number): void {
  for (let passed = 0; passed < ms; passed += 50) room.advance(50);
}

let moves = 0;
/** A movement message exactly as given; the server answers none of them. */
async function move(peer: Peer, payload: object, fields: object): Promise<void> {
  peer.socket.send(JSON.stringify({ protocolVersion: 1, type: "player:move", requestId: `req_${1_000 + ++moves}`, payload, ...fields }));
  await peer.flush();
}

test("a match starts once, and each room gets only its own publications, the same for its members", async t => {
  const { room, a, b } = await twoMatches(t);
  assert.notEqual(a.start.matchId, b.start.matchId);
  room.advance(51);
  room.advance(50);
  room.advance(50);

  for (const match of [a, b]) {
    const [first, second] = match.peers;
    const frames = await publications(first!);
    assert.deepEqual(await publications(second!), frames, "every member has the same publications");
    assert.deepEqual(frames.map(frame => [frame.type, frame.seq, frame.tick, Number(frame.matchTimeMs)]),
      [["game:start", 1, 0, 0], ["game:update", 2, 3, 50], ["game:update", 3, 6, 100], ["game:update", 4, 9, 150]],
      "one start, then one update every third step");
    for (const frame of frames) {
      assert.deepEqual([frame.roomId, frame.matchId], [match.context.roomId, match.context.matchId]);
      assert.deepEqual(Object.keys(frame.payload.state.players), match.state.players.map(({ id }) => id));
    }
  }
});

test("movement moves only its sender, stops at walls, blocks and the input limit, and ignores what is not its match", async t => {
  const { room, a, b } = await twoMatches(t);
  const [host, guest] = a.peers as [Peer, Peer];
  const [otherHost] = b.peers as [Peer, Peer];
  const [hostId, guestId] = a.state.players.map(({ id }) => id) as [string, string];
  a.state.match!.blocks = { wall: { id: "wall", x: 6, y: 1 } };
  const spawns = a.start.payload.state.players;
  assert.deepEqual([spawns[hostId].x, spawns[hostId].y], [1.5, 1.5]);
  const still = async (peer: Peer) => Object.values<any>(await shown(peer)).map(({ x, y, ackSeq }) => [x, y, ackSeq]);
  const spawned = await Promise.all([still(host), still(otherHost)]);

  // Another match's number, another room's number, somebody in no room, and values that make no sense.
  const right = { direction: "right", inputSeq: 1 };
  const outsider = await room.connect();
  await move(outsider, right, a.context);
  await move(otherHost, right, { matchId: a.context.matchId });
  await move(host, right, { matchId: b.context.matchId });
  await move(host, right, { matchId: a.context.matchId, roomId: b.context.roomId });
  for (const [direction, inputSeq] of [["sideways", 1], ["right", "5"], ["right", 0], ["right", 1.5]]) {
    await move(host, { direction, inputSeq }, a.context);
  }
  host.socket.send("{not json");
  await host.find(frame => frame.type === "system:error" && frame.payload.code === "INVALID_MESSAGE");
  run(room, 200);
  assert.deepEqual(await Promise.all([still(host), still(otherHost)]), spawned);

  // Claims about who and where are not believed. The sender is the connection.
  const claim = { playerId: hostId, x: 5.5, y: 5.5, speedTilesPerSecond: 99 };
  await move(guest, { direction: "left", inputSeq: 1, ...claim }, { ...a.context, ...claim });
  run(room, 100);
  await move(guest, { direction: "none", inputSeq: 2 }, a.context);
  run(room, 100);
  assert.deepEqual([(await shown(host))[hostId].x, (await shown(host))[hostId].y], [1.5, 1.5]);
  const moved = (await shown(host))[guestId];
  assert.equal(moved.y, spawns[guestId].y);
  assert.ok(moved.x > spawns[guestId].x - 0.5 && moved.x <= spawns[guestId].x, `x = ${moved.x}`);

  // One message carries on for half a second, then the player stands.
  const x = async () => (await shown(guest))[hostId].x as number;
  await move(host, { direction: "right", inputSeq: 1 }, a.context);
  run(room, 1_000);
  const stopped = await x();
  assert.ok(stopped > 2.8 && stopped <= 3 + 1e-9, `x = ${stopped}`);
  run(room, 1_000);
  assert.equal(await x(), stopped);
  // A later message goes on from there and does not make up the time in between.
  await move(host, { direction: "right", inputSeq: 2 }, a.context);
  run(room, 50);
  const resumed = await x();
  assert.ok(resumed - stopped > 0.09 && resumed - stopped < 0.16, `moved ${resumed - stopped}`);

  let inputSeq = 2;
  const hold = async (direction: string, times: number) => {
    for (let i = 0; i < times; i++) {
      await move(host, { direction, inputSeq: ++inputSeq }, a.context);
      run(room, 100);
    }
  };
  await hold("right", 15);
  assert.ok(Math.abs(await x() - 5.65) < 1e-9, "flush against the block");
  await hold("left", 20);
  assert.ok(Math.abs(await x() - 1.35) < 1e-9, "flush against the border wall");

  // An old number, or the same one again, changes nothing.
  await hold("none", 1);
  for (const old of [inputSeq - 1, inputSeq]) await move(host, { direction: "right", inputSeq: old }, a.context);
  run(room, 200);
  assert.ok(Math.abs(await x() - 1.35) < 1e-9);
  assert.deepEqual(await shown(host), await shown(guest));
  assert.deepEqual(await still(otherHost), spawned[1], "the other match never moved");
});

test("a bomb's answer is private and each blast is told once", async t => {
  const { room, a } = await twoMatches(t);
  const [host, guest] = a.peers as [Peer, Peer];
  a.state.match!.blocks = {};
  const placing = host.request("player:bomb", {}, a.context);
  await host.flush();
  room.advance(50);
  assert.equal((await placing).status, "accepted");
  run(room, 3_200);

  const frames = await publications(guest);
  const told = frames.flatMap(frame => frame.payload.transitions ?? []).filter(({ kind }) => kind === "detonation");
  assert.equal(told.length, 1);
  const at = frames.findIndex(frame => frame.payload.transitions?.some(({ kind }: { kind: string }) => kind === "detonation"));
  assert.ok(at >= 0 && frames.length > at + 1, "an update follows the blast");
  assert.equal(frames[at + 1]!.payload.transitions, undefined, "the next update does not repeat it");
  assert.ok(!guest.frames.some(frame => frame.type === "request:result" && frame.payload.data?.bombId), "the answer is private");
});

test("when one pass runs out of time, the rooms take turns and no step is lost", async t => {
  let work = 0;
  // Every look at the work clock costs 3 ms, so the 5 ms budget allows two steps in a pass.
  const { room, a, b } = await twoMatches(t, { workMs: () => (work += 3) });
  room.advance(50); // Three steps are due in each room.
  assert.deepEqual([a.state.match!.tick, b.state.match!.tick], [1, 1]);
  assert.equal(room.server.getMatchTiming().budgetYields, 1);
  room.server.runMatchTimingPass();
  room.server.runMatchTimingPass();
  assert.deepEqual([a.state.match!.tick, b.state.match!.tick], [3, 3]);
  assert.equal(room.server.getMatchTiming().pendingSteps, 0);
  for (const match of [a, b]) assert.equal((await publications(match.peers[0]!)).at(-1)!.tick, 3);
});

test("someone who leaves a match gets no more of it, and what they had pressed never happens", async t => {
  const { room, a } = await twoMatches(t);
  const [host, guest] = a.peers as [Peer, Peer];
  guest.socket.send(JSON.stringify({ protocolVersion: 1, type: "player:bomb", requestId: "req_900", payload: {}, ...a.context }));
  assert.equal((await guest.request("player:leave", {})).status, "accepted");
  const had = (await publications(guest)).length;
  run(room, 200);
  assert.equal((await publications(guest)).length, had);
  assert.ok(!guest.frames.some(frame => frame.requestId === "req_900"), "the press got no answer");
  const frames = await publications(host);
  assert.ok(frames.length > 1, "the match goes on");
  assert.deepEqual(frames.at(-1)!.payload.state.bombs, {});
});

test("the server alone decides who a connection is", async t => {
  const room = await hostedRoom(t);
  const claimed = "22222222-2222-4222-8222-222222222222";
  const { code } = room.server.getRooms().get(room.roomId)!;
  const peer = await room.connect();
  const result = await peer.request("player:join", { mode: "code", code, nickname: "Guest", playerId: claimed, id: claimed });
  assert.equal(result.status, "accepted");
  const ids = room.server.getRooms().get(room.roomId)!.players.map(({ id }) => id);
  assert.equal(ids[1], result.data.playerId);
  assert.ok(ids.every(isPlayerId) && new Set(ids).size === 2 && !ids.includes(claimed), ids.join());
});

test("the game socket takes 8192 bytes, whole or in pieces, closes on one more and never compresses", { timeout: 10_000 }, async t => {
  const app = await createApplication();
  const sockets: WebSocket[] = [];
  t.after(async () => {
    for (const socket of sockets) socket.terminate();
    await app.close();
  });
  const { port } = await app.listen({ host: "127.0.0.1", port: 0 });
  async function connect() {
    const socket = new WebSocket(`ws://127.0.0.1:${port}/ws`, { perMessageDeflate: true });
    sockets.push(socket);
    socket.on("error", () => {});
    const upgraded = once(socket, "upgrade") as Promise<[IncomingMessage]>;
    await once(socket, "open");
    const [response] = await upgraded;
    assert.equal(response.headers["sec-websocket-extensions"], undefined);
    assert.equal(socket.extensions, "");
    return socket;
  }
  /** A chat request from outside any room, so the server answers it once it has read it. Padded with 2- and 4-byte characters. */
  function message(bytes: number): Buffer {
    const request = { protocolVersion: 1, type: "chat:send", requestId: "req_1", payload: { text: "مرحبا 🔬" } };
    request.payload.text += "x".repeat(bytes - Buffer.byteLength(JSON.stringify(request)));
    const data = Buffer.from(JSON.stringify(request));
    assert.equal(data.length, bytes);
    return data;
  }
  function send(socket: WebSocket, data: Buffer, pieces: boolean): void {
    if (!pieces) return socket.send(data, { binary: false });
    socket.send(data.subarray(0, 4096), { binary: false, fin: false });
    socket.send(data.subarray(4096), { binary: false, fin: true });
  }

  const healthy = await connect();
  for (const pieces of [false, true]) {
    const answer = once(healthy, "message", { signal: AbortSignal.timeout(2_000) });
    send(healthy, message(8192), pieces);
    assert.equal(JSON.parse(String((await answer)[0])).payload.code, "NOT_IN_ROOM");

    const oversized = await connect();
    let answered = false;
    oversized.on("message", () => { answered = true; });
    const closed = once(oversized, "close", { signal: AbortSignal.timeout(2_000) });
    send(oversized, message(8193), pieces);
    assert.equal((await closed)[0], 1009);
    assert.equal(answered, false, "it was never read");
  }
  const answer = once(healthy, "message", { signal: AbortSignal.timeout(2_000) });
  send(healthy, message(200), false);
  assert.equal(JSON.parse(String((await answer)[0])).payload.code, "NOT_IN_ROOM");
});
