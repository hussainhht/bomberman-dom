import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import { hostedRoom } from "../fixtures/hosted-room.js";
import type { OrchestratorOptions } from "../../src/server/orchestrator.js";
import { createLobbyStepper, DEFAULT_LOBBY_MOTION } from "../../src/server/lobby-movement.js";
import { createLobbyMove, type LobbyPositions } from "../../src/shared/protocol/lobby-movement.js";
import { LOBBY_SPAWNS, moveInLobby } from "../../src/shared/lobby-world.js";

type Room = Awaited<ReturnType<typeof hostedRoom>>;
type Peer = Room["host"];

const send = (peer: Peer, type: string, payload: object = {}, fields: object = {}) =>
  peer.socket.send(JSON.stringify({ protocolVersion: 1, type, payload, ...fields }));
const updates = (peer: Peer) => peer.frames.filter(frame => frame.type === "room:update");
const starts = (peer: Peer) => peer.frames.filter(frame => frame.type === "game:start");
/** The room as this connection sees it now. */
const latest = async (peer: Peer) => { await peer.flush(); return updates(peer).at(-1)!.payload; };
const live = (room: Room, roomId = room.roomId) => room.server.getRooms().get(roomId)!;
const ready = (peer: Peer, roomId: string) => peer.request("room:ready", { ready: true }, { roomId });
const byCode = (peer: Peer, code: string, nickname: string) => peer.request("player:join", { mode: "code", code, nickname });
const rematch = (peer: Peer, nickname: string) => peer.request("player:join", { mode: "rematch", nickname });
const chat = (peer: Peer, roomId: string) => peer.request("chat:send", { text: "Hello" }, { roomId });

/** A new connection that asks to join by code. */
async function arrive(room: Room, code: string, nickname: string) {
  const peer = await room.connect();
  return { peer, result: await byCode(peer, code, nickname) };
}

/**
 * A second lobby on the same server, started after whatever happened before.
 * Once its own start timer has run, every earlier timer of the same length has run too.
 */
async function laterLobby(room: Room) {
  const first = await room.connect();
  const { roomCode } = (await first.request("player:join", { mode: "create_lobby", nickname: "Later" })).data;
  assert.equal((await arrive(room, roomCode, "Pair")).result.status, "accepted");
  return first;
}

/** Everyone presses Ready if needed, the match starts, and only the first seat survives it. */
async function playMatch(room: Room, roomId: string, peers: Peer[]) {
  for (const peer of peers) {
    if (live(room, roomId).phase === "waiting") assert.equal((await ready(peer, roomId)).status, "accepted");
  }
  await peers[0]!.find(frame => frame.type === "game:start" && frame.roomId === roomId);
  const game = live(room, roomId);
  for (const { id } of game.players.slice(1)) Object.assign(game.match!.players[id]!, { lives: 0, eliminated: true });
  room.advance(50);
  await Promise.all(peers.map(peer => peer.find(frame => frame.type === "game:end" && frame.roomId === roomId)));
}

test("a clock ping is answered with server time before joining and creates nothing", async t => {
  const room = await hostedRoom(t);
  const peer = await room.connect();
  const ping = async (requestId: string) => {
    send(peer, "clock:ping", {}, { requestId });
    return (await peer.find(frame => frame.type === "clock:pong" && frame.requestId === requestId)).payload;
  };
  assert.deepEqual(await ping("req_70"), { receivedAtMs: 1_000, sentAtMs: 1_000 });
  room.advance(2_500);
  assert.deepEqual(await ping("req_71"), { receivedAtMs: 3_500, sentAtMs: 3_500 });
  assert.equal(room.server.getRooms().size, 1, "only the host's room exists");
  assert.equal(updates(peer).length, 0, "no membership");

  // A bad request ID, no request ID and a server answer sent by a client.
  send(peer, "clock:ping", {}, { requestId: "req_0" });
  send(peer, "clock:ping");
  send(peer, "clock:pong", { receivedAtMs: 1, sentAtMs: 2 }, { requestId: "req_72" });
  await peer.flush();
  assert.ok(!peer.frames.some(frame => frame.type === "clock:pong" && frame.requestId === "req_0"));
  assert.equal(room.server.getRooms().size, 1);
  assert.equal((await byCode(peer, live(room).code, "Guest")).status, "accepted");
});

test("the default 60 s wait and 10 s countdown are one server deadline for everyone", async t => {
  // Hand both timers back to the server: the fixture sets its own.
  const serverDefaults = { lobbyWaitMs: undefined, countdownDurationMs: undefined } as unknown as OrchestratorOptions;
  const room = await hostedRoom(t, serverDefaults);
  const alone = await latest(room.host);
  assert.deepEqual([alone.phase, alone.waitEndsAtMs, alone.countdownEndsAtMs], ["waiting", null, null]);

  const second = await room.join("Second");
  assert.equal((await latest(second)).waitEndsAtMs, 61_000);
  room.advance(5_000);
  const third = await room.join("Third");
  const waiting = await latest(third);
  assert.deepEqual([waiting.phase, waiting.waitEndsAtMs, waiting.countdownEndsAtMs], ["waiting", 61_000, null]);

  room.advance(1_000);
  const fourth = await room.join("Fourth");
  for (const peer of [room.host, second, third, fourth]) {
    const { phase, waitEndsAtMs, countdownEndsAtMs } = await latest(peer);
    assert.deepEqual([phase, waitEndsAtMs, countdownEndsAtMs], ["countdown", null, 17_000]);
    assert.equal(updates(peer).at(-1)!.serverTimeMs, 7_000, "the time the deadline is counted from");
  }
});

test("late arrivals and the replaced wait timer never move the countdown, and one match starts", async t => {
  const room = await hostedRoom(t, { lobbyWaitMs: 150, countdownDurationMs: 1_500 });
  const { roomId } = room;
  const guest = await room.join("Guest");
  await ready(room.host, roomId);
  await ready(guest, roomId);
  const { phase, countdownEndsAtMs } = await latest(room.host);
  assert.equal(phase, "countdown");

  // Server time moves on, so a restarted countdown would carry a later deadline.
  room.advance(50);
  const third = await room.join("Third");
  assert.equal((await latest(third)).countdownEndsAtMs, countdownEndsAtMs);
  // The wait that Ready cut short would have ended by now.
  const later = await laterLobby(room);
  await later.find(frame => frame.type === "room:update" && frame.payload.phase === "countdown");
  assert.equal((await latest(room.host)).countdownEndsAtMs, countdownEndsAtMs);

  const start = await room.host.find(frame => frame.type === "game:start");
  assert.deepEqual(await third.find(frame => frame.type === "game:start"), start);
  // The later lobby's countdown is as long, so a second timer for this room would have run as well.
  await later.find(frame => frame.type === "game:start");
  await room.host.flush();
  assert.equal(starts(room.host).length, 1);
  assert.equal(room.server.getMatchTiming().activeRooms, 2);
  assert.equal((await arrive(room, live(room).code, "Late")).result.code, "MATCH_ALREADY_STARTED");
});

test("leaving two or more behind keeps the countdown and its deadline, even for the host", async t => {
  const room = await hostedRoom(t, { countdownDurationMs: 1_500 });
  const { roomId } = room;
  const second = await room.join("Second");
  const third = await room.join("Third");
  const fourthLeaver = await room.join("Fourth");
  // Four people start a countdown. One of them leaving keeps it.
  const { countdownEndsAtMs } = await latest(second);
  room.advance(50);
  await fourthLeaver.request("player:leave", {});
  assert.equal((await latest(second)).countdownEndsAtMs, countdownEndsAtMs);
  // So does the host, whose role passes on.
  await room.host.request("player:leave", {});
  const after = await latest(third);
  assert.deepEqual([after.phase, after.countdownEndsAtMs, after.playerCount], ["countdown", countdownEndsAtMs, 2]);
  assert.equal(after.hostPlayerId, live(room).players[0]!.id);
  const start = await second.find(frame => frame.type === "game:start");
  assert.equal(start.roomId, roomId);
  assert.equal(Object.keys(start.payload.state.players).length, 2);
});

test("a departure during the wait that leaves two keeps its deadline", async t => {
  const room = await hostedRoom(t);
  await room.join("Second");
  const third = await room.join("Third");
  const { waitEndsAtMs } = await latest(room.host);
  assert.equal(typeof waitEndsAtMs, "number");
  room.advance(5_000);
  await third.request("player:leave", {});
  const after = await latest(room.host);
  assert.deepEqual([after.phase, after.waitEndsAtMs, after.playerCount], ["waiting", waitEndsAtMs, 2]);
});

test("a wait or countdown that lost its players never starts anything", async t => {
  const room = await hostedRoom(t, { lobbyWaitMs: 150, countdownDurationMs: 1_000 });
  const { roomId } = room;
  const code = live(room).code;

  // The wait is cancelled.
  const first = await room.join("First");
  await first.request("player:leave", {});
  assert.deepEqual([live(room).phase, (await latest(room.host)).waitEndsAtMs], ["waiting", null]);
  let later = await laterLobby(room);
  await later.find(frame => frame.type === "game:start");
  await room.host.flush();
  assert.equal(live(room).phase, "waiting");
  assert.ok(updates(room.host).every(frame => frame.payload.phase === "waiting"));

  // The countdown is cancelled.
  const second = await room.join("Second");
  await ready(room.host, roomId);
  await ready(second, roomId);
  assert.equal(live(room).phase, "countdown");
  await second.request("player:leave", {});
  const cancelled = await latest(room.host);
  assert.deepEqual([cancelled.phase, cancelled.waitEndsAtMs, cancelled.countdownEndsAtMs], ["waiting", null, null]);
  assert.equal(cancelled.mapVote, undefined);
  assert.equal(cancelled.players[cancelled.hostPlayerId].ready, undefined, "Ready has to be pressed again");
  later = await laterLobby(room);
  await later.find(frame => frame.type === "game:start");
  await room.host.flush();
  assert.equal(starts(room.host).length, 0);
  assert.equal(live(room).phase, "waiting");

  // A new pair gets a new wait, counted from now.
  room.advance(1_000);
  assert.equal((await arrive(room, code, "Third")).result.status, "accepted");
  await room.host.find(frame => frame.type === "game:start");
  const waits = updates(room.host).map(frame => frame.payload.waitEndsAtMs).filter(at => at !== null);
  assert.equal(waits.at(-1), 2_150);
});

test("a countdown everybody left closes the room for good", async t => {
  const room = await hostedRoom(t, { countdownDurationMs: 1_000 });
  const { roomId } = room;
  const { code, players: [host] } = live(room);
  await room.host.request("room:set-bots", { botCount: 3 }, { roomId });
  await ready(room.host, roomId);
  assert.equal(live(room).phase, "countdown");
  await room.host.request("player:leave", {});
  assert.equal(room.server.getRooms().size, 0);
  assert.equal((await arrive(room, code, "Late")).result.code, "ROOM_NOT_FOUND");
  assert.equal((await (await room.connect()).request("player:resume", { seatToken: host!.seatToken })).code, "SEAT_GONE");

  const later = await room.connect();
  const made = (await later.request("player:join", { mode: "create_lobby", nickname: "Later" })).data;
  await later.request("room:set-bots", { botCount: 1 }, { roomId: made.roomId });
  await ready(later, made.roomId);
  await later.find(frame => frame.type === "game:start");
  assert.equal(room.server.getMatchTiming().activeRooms, 1, "nothing started in the closed room");
});

test("no client message starts a countdown or a match, or sets a deadline", async t => {
  const room = await hostedRoom(t);
  const { roomId } = room;
  const guest = await room.join("Guest");
  const outsider = await room.connect();
  const forge = async () => {
    for (const peer of [room.host, guest, outsider]) {
      for (const [type, payload] of [
        ["room:start", {}], ["match:start", { roomId }], ["game:start", {}], ["countdown:finished", { deadlineMs: 0 }],
        ["lobby:countdown", { deadlineMs: 1, phase: "playing" }], ["room:update", { phase: "playing", waitEndsAtMs: 1 }],
        ["room:set-phase", { phase: "playing" }], ["room:set-countdown", { countdownEndsAtMs: 1 }],
      ] as const) send(peer, type, payload, { roomId, requestId: "req_900" });
      await peer.flush();
    }
  };
  const view = async () => {
    const { phase, waitEndsAtMs, countdownEndsAtMs } = await latest(room.host);
    return { phase, waitEndsAtMs, countdownEndsAtMs };
  };

  const waiting = await view();
  await forge();
  assert.deepEqual(await view(), waiting);
  assert.equal(live(room).phase, "waiting");

  await ready(room.host, roomId);
  await ready(guest, roomId);
  const counting = await view();
  assert.equal(counting.phase, "countdown");
  room.advance(1_000);
  await forge();
  assert.deepEqual(await view(), counting);
  assert.equal(live(room).phase, "countdown");
  assert.equal(starts(room.host).length, 0);

  // Authority fields on a real join are ignored.
  const made = await outsider.request("player:join", {
    mode: "quick_play", nickname: "Mallory", phase: "playing", waitEndsAtMs: 1, countdownEndsAtMs: 1, hostPlayerId: "x",
  });
  assert.equal(made.status, "accepted");
  const own = await latest(outsider);
  assert.deepEqual([own.phase, own.waitEndsAtMs, own.countdownEndsAtMs, own.hostPlayerId], ["waiting", null, null, made.data.playerId]);
});

test("each room has its own code, players and deadlines", async t => {
  const room = await hostedRoom(t);
  const guest = await room.join("Guest");
  const other = await room.connect();
  const made = (await other.request("player:join", { mode: "create_lobby", nickname: "Other" })).data;
  assert.notEqual(made.roomCode, live(room).code);
  const before = await latest(room.host);
  const seen = [room.host, guest].map(peer => updates(peer).length);

  room.advance(5_000);
  for (const nickname of ["Two", "Three", "Four"]) await arrive(room, made.roomCode, nickname);
  assert.equal((await latest(other)).phase, "countdown");
  await Promise.all([room.host.flush(), guest.flush()]);
  assert.deepEqual([room.host, guest].map(peer => updates(peer).length), seen, "nothing from the other room");
  assert.deepEqual([live(room).phase, live(room).waitEndsAtMs, live(room).players.length], ["waiting", before.waitEndsAtMs, 2]);
});

test("a fifth person cannot enter a full room, and Quick play takes them elsewhere", async t => {
  const room = await hostedRoom(t);
  await room.host.request("room:set-visibility", { visibility: "public" }, { roomId: room.roomId });
  const members = [room.host, await room.join("Second"), await room.join("Third"), await room.join("Fourth")];
  const { phase, countdownEndsAtMs } = await latest(room.host);
  assert.equal(phase, "countdown");
  await Promise.all(members.map(peer => peer.flush()));
  const seen = members.map(peer => updates(peer).length);

  room.advance(1_000);
  const { peer, result } = await arrive(room, live(room).code, "Fifth");
  assert.equal(result.code, "ROOM_FULL");
  const quick = await peer.request("player:join", { mode: "quick_play", nickname: "Fifth" });
  assert.equal(quick.status, "accepted");
  assert.notEqual(quick.data.roomId, room.roomId);
  const elsewhere = await latest(peer);
  assert.deepEqual([elsewhere.phase, elsewhere.waitEndsAtMs, elsewhere.countdownEndsAtMs], ["waiting", null, null]);
  await Promise.all(members.map(member => member.flush()));
  assert.deepEqual(members.map(member => updates(member).length), seen, "the full room did not notice");
  assert.equal(live(room).countdownEndsAtMs, countdownEndsAtMs);
});

test("a name is unique in its room however it is typed, and free again after its owner leaves", async t => {
  const room = await hostedRoom(t);
  const code = live(room).code;
  const first = await arrive(room, code, "  Bader\u00a0  A ");
  assert.equal(first.result.data.nickname, "Bader A");
  assert.equal((await arrive(room, code, "bader a")).result.code, "NICKNAME_TAKEN");
  assert.equal((await arrive(room, code, " BADER  A ")).result.code, "NICKNAME_TAKEN");
  assert.equal((await arrive(room, code, "Jos\u00e9")).result.status, "accepted");
  assert.equal((await arrive(room, code, "JOSE\u0301")).result.code, "NICKNAME_TAKEN");

  // Two asking at once: one of them gets the name.
  const racers = [await room.connect(), await room.connect()];
  const race = await Promise.all([byCode(racers[0]!, code, " RACE "), byCode(racers[1]!, code, "race")]);
  assert.deepEqual(race.map(result => result.status).sort(), ["accepted", "rejected"]);
  assert.equal(live(room).players.length, 4);

  const other = await room.connect();
  assert.equal((await other.request("player:join", { mode: "create_lobby", nickname: "Bader A" })).status, "accepted");
  await first.peer.request("player:leave", {});
  assert.equal((await arrive(room, code, "BADER A")).result.status, "accepted");
});

test("a silent connection is dropped once, and what it sends too late is ignored", async t => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const room = await hostedRoom(t, { seatHoldMs: 0 });
  const { roomId } = room;
  const silent = room.host;
  const healthy = await room.join("Healthy");
  // It answered the first probe. It answers no later one.
  silent.socket.pong = () => {};
  const tick = async () => {
    room.advance(1_000);
    t.mock.timers.tick(1_000);
    // Two round trips: the second ping leaves after the pong for any probe.
    await healthy.flush();
    await healthy.flush();
  };
  // The next probe leaves after 5 s and may be answered for 10 s.
  for (let second = 0; second < 14; second++) await tick();
  assert.equal(live(room).players.length, 2, "still inside the answer window");

  const closed = once(silent.socket, "close", { signal: AbortSignal.timeout(4_000) });
  room.advance(1_000);
  send(silent, "chat:send", { text: "Too late" }, { roomId, requestId: "req_80" });
  await closed;
  const after = await latest(healthy);
  assert.deepEqual([after.playerCount, after.waitEndsAtMs], [1, null]);
  assert.equal(after.hostPlayerId, live(room).players[0]!.id);
  assert.ok(!healthy.frames.some(frame => frame.type === "chat:message"));
  assert.equal(healthy.socket.readyState, healthy.socket.OPEN);
});

test("lobby walking takes input in order of receipt and stops when the countdown is cancelled", () => {
  type Lobby = { id: string; phase: string; players: { id: string }[]; lobby?: LobbyPositions };
  const lobby: Lobby = { id: "room_11111111-1111-4111-8111-111111111111", phase: "waiting", players: [{ id: "a" }, { id: "b" }] };
  let deadline: number | null = null;
  const registry = {
    getRoom: (id: string) => id === lobby.id ? lobby : undefined, deadline: () => deadline,
    move: moveInLobby, spawn: (index: number) => LOBBY_SPAWNS[index]!,
  };
  const walking = createLobbyStepper<Lobby>(DEFAULT_LOBBY_MOTION, registry);
  const move = (playerId: string, inputSeq: number, direction: "left" | "right", atMs: number) =>
    walking.submit(playerId, createLobbyMove(lobby.id, inputSeq, direction, "req_1"), atMs);
  const at = () => lobby.lobby!.positions.a!;
  walking.sync(lobby, 0);
  const spawn = at().x;

  assert.equal(move("stranger", 1, "right", 0), false);
  assert.equal(move("a", 1, "right", 40), true);
  walking.advance(40);
  assert.equal(at().x, spawn, "no step begins before the input arrived");
  walking.advance(100);
  assert.ok(at().x > spawn);

  // A repeated message does not keep the key held: the walk ends half a second after the first one.
  assert.equal(move("a", 1, "right", 400), false);
  for (let now = 150; now <= 600; now += 50) walking.advance(now);
  assert.equal(at().direction, "none");

  lobby.phase = "countdown";
  deadline = 10_000;
  walking.sync(lobby, 600);
  move("a", 2, "left", 600);
  walking.advance(700);
  assert.equal(at().direction, "left");
  lobby.phase = "waiting";
  deadline = null;
  walking.sync(lobby, 700);
  const stopped = at().x;
  walking.advance(800);
  assert.deepEqual([at().x, at().direction, at().settledInputSeq], [stopped, "none", 2]);

  for (const bad of [{ speed: Number.NaN }, { stepMs: 0 }, { columns: 2 }]) {
    assert.throws(() => createLobbyStepper({ ...DEFAULT_LOBBY_MOTION, ...bad }, registry));
  }
});

test("a rematch keeps seats for those still on the results for exactly 60 s", async t => {
  const room = await hostedRoom(t, { countdownDurationMs: 1_000 });
  const { roomId } = room;
  await room.host.request("room:set-visibility", { visibility: "public" }, { roomId });
  const [first, third, fourth] = [await room.join("First"), await room.join("Third"), await room.join("Fourth")];
  assert.equal((await chat(room.host, roomId)).status, "accepted");
  await playMatch(room, roomId, [room.host, first, third, fourth]);
  const ids = live(room).players.map(player => player.id);
  const oldCode = live(room).code;

  // The one who was not the host returns first, so they host the rematch.
  const one = await rematch(first, "First");
  assert.equal(one.status, "accepted");
  assert.equal(one.data.playerId, ids[1], "the same identity on the same connection");
  assert.notEqual(one.data.roomId, roomId);
  assert.notEqual(one.data.roomCode, oldCode);
  const two = await rematch(room.host, "Host");
  assert.deepEqual([two.data.roomId, two.data.playerId], [one.data.roomId, ids[0]]);
  const next = await latest(room.host);
  assert.deepEqual([next.hostPlayerId, next.visibility, next.playerCount], [ids[1], "public", 2]);
  assert.deepEqual(live(room).players.map(player => player.id), [ids[2], ids[3]], "nobody is in two rooms");
  // Chat starts again in the new room and does not reach the results.
  const heard = third.frames.length;
  assert.equal((await chat(first, one.data.roomId)).data.messageId, "chat_1");
  await third.flush();
  assert.ok(!third.frames.slice(heard).some(frame => frame.type === "chat:message"));

  // Neither a code, a finished player's name, Quick play nor asking for a rematch gets a kept seat.
  const stranger = await arrive(room, one.data.roomCode, "Third");
  assert.equal(stranger.result.code, "ROOM_RESERVED");
  assert.equal((await rematch(stranger.peer, "Third")).code, "REMATCH_UNAVAILABLE");
  const quick = await (await room.connect()).request("player:join", { mode: "quick_play", nickname: "Quick" });
  assert.equal(quick.status, "accepted");
  assert.notEqual(quick.data.roomId, one.data.roomId);

  // No server time has passed since the match ended.
  room.advance(59_999);
  assert.equal((await byCode(stranger.peer, one.data.roomCode, "Stranger")).code, "ROOM_RESERVED");
  room.advance(1);
  assert.equal((await byCode(stranger.peer, one.data.roomCode, "Stranger")).status, "accepted");

  // A late return still finds the same room, under the same identity, while there is space.
  const late = await rematch(third, "Third");
  assert.deepEqual([late.status, late.data.roomId, late.data.playerId], ["accepted", one.data.roomId, ids[2]]);
  assert.equal((await rematch(fourth, "Fourth")).code, "ROOM_FULL", "no seat is kept any more");
  assert.equal((await chat(fourth, roomId)).status, "accepted", "still on the results");
});

test("Leave gives up the way back, and an empty rematch room is replaced by a new one", async t => {
  const room = await hostedRoom(t, { countdownDurationMs: 100 });
  const { roomId } = room;
  const [second, third] = [await room.join("Second"), await room.join("Third")];
  await playMatch(room, roomId, [room.host, second, third]);

  // Leaving the results, while the others are still there.
  await third.request("player:leave", {});
  assert.equal((await rematch(third, "Third")).code, "REMATCH_UNAVAILABLE");
  const own = (await third.request("player:join", { mode: "create_lobby", nickname: "Third" })).data;

  // Leaving the rematch room that one person had opened.
  const gone = (await rematch(room.host, "Host")).data;
  assert.notEqual(gone.roomId, own.roomId);
  await room.host.request("player:leave", {});
  assert.ok(!room.server.getRooms().has(gone.roomId));
  assert.equal((await rematch(room.host, "Host")).code, "REMATCH_UNAVAILABLE");
  const fresh = (await rematch(second, "Second")).data;
  assert.notEqual(fresh.roomId, gone.roomId);
  assert.equal(live(room, fresh.roomId).players.length, 1);
  assert.ok(!room.server.getRooms().has(roomId), "the finished room closed behind the last one");
  assert.equal((await rematch(third, "Third")).code, "REMATCH_UNAVAILABLE", "another lobby is no way back either");
});

test("two returning at once share one room, again after every match", async t => {
  const room = await hostedRoom(t, { countdownDurationMs: 100 });
  const { roomId } = room;
  const [second, third] = [await room.join("Second"), await room.join("Third")];
  await playMatch(room, roomId, [room.host, second, third]);
  const ids = live(room).players.map(player => player.id);

  const both = await Promise.all([rematch(room.host, "Host"), rematch(second, "Second")]);
  assert.deepEqual(both.map(result => result.status), ["accepted", "accepted"]);
  const next = both[0]!.data.roomId;
  assert.equal(both[1]!.data.roomId, next);
  assert.equal(room.server.getRooms().size, 2);
  assert.equal(live(room, next).players.length, 2);

  // Once the rematch has started, the one still on the results keeps their place there.
  for (const peer of [room.host, second]) await ready(peer, next);
  await room.host.find(frame => frame.type === "game:start" && frame.roomId === next);
  assert.equal((await rematch(third, "Third")).code, "REMATCH_ALREADY_STARTED");
  assert.equal((await chat(third, roomId)).status, "accepted");
  await third.request("player:leave", {});
  assert.ok(!room.server.getRooms().has(roomId));

  await playMatch(room, next, [room.host, second]);
  const again = await Promise.all([rematch(second, "Second"), rematch(room.host, "Host")]);
  assert.equal(again[0]!.data.roomId, again[1]!.data.roomId);
  assert.notEqual(again[0]!.data.roomId, next);
  assert.deepEqual(again.map(result => result.data.playerId), [ids[1], ids[0]]);
  assert.deepEqual([...room.server.getRooms().keys()], [again[0]!.data.roomId]);
});
