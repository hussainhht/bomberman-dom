import assert from "node:assert/strict";
import crypto from "node:crypto";
import { test, type TestContext } from "node:test";
import { hostedRoom } from "../fixtures/hosted-room.js";
import { generateRoomCode } from "../../src/server/room-codes.js";
import { isRoomCode } from "../../src/shared/room-code.js";

// Who gets into which room, who is in charge of it, and when it goes away.

type Room = Awaited<ReturnType<typeof hostedRoom>>;
type Peer = Room["host"];

/** The fixture's lobby wait and countdown. Tests that need them to pass run setTimeout by hand. */
const WAIT_MS = 60_000;
const COUNTDOWN_MS = 60_000;

const join = (peer: Peer, payload: object) => peer.request("player:join", payload);
const byCode = (peer: Peer, code: unknown, nickname: string) => join(peer, { mode: "code", code, nickname });
const quick = (peer: Peer, nickname: string) => join(peer, { mode: "quick_play", nickname });
const create = (peer: Peer, nickname: string) => join(peer, { mode: "create_lobby", nickname });
const rematch = (peer: Peer, nickname: string) => join(peer, { mode: "rematch", nickname });
const leave = (peer: Peer) => peer.request("player:leave", {});
const control = (peer: Peer, type: string, payload: object, roomId: string) => peer.request(type, payload, { roomId });
const send = (peer: Peer, message: object) => peer.socket.send(JSON.stringify({ protocolVersion: 1, payload: {}, ...message }));

/** What this member was last told about their room. */
const latest = async (peer: Peer) => {
  await peer.flush();
  return peer.frames.filter(frame => frame.type === "room:update").at(-1)!.payload;
};
const ids = (payload: { players: Record<string, unknown> }) => Object.keys(payload.players);
/** Only a member can chat, so this is how a person learns that they are in no room. */
const inNoRoom = async (peer: Peer) =>
  assert.equal((await peer.request("chat:send", { text: "hello" })).code, "NOT_IN_ROOM");
const get = (room: Room, roomId: string) => room.server.getRooms().get(roomId)!;

/** Somebody else's new room, with its maker. */
async function open(room: Room, nickname: string, mode: "quick_play" | "create_lobby" = "create_lobby") {
  const peer = await room.connect();
  const { data } = await join(peer, { mode, nickname });
  return { peer, ...data as { playerId: string; roomId: string; roomCode: string } };
}

/** Knocks out everyone but the first player and waits for the result. */
async function finish(room: Room, roomId: string, peer: Peer) {
  const players = Object.values(get(room, roomId).match!.players);
  for (const player of players.slice(1)) Object.assign(player, { lives: 0, eliminated: true });
  room.advance(50);
  await peer.find(frame => frame.type === "game:end");
}

/** Makes every new room code one repeated letter, chosen per candidate. */
function codeLetters(t: TestContext, letterFor: (candidate: number) => number) {
  let calls = 0;
  const mock = t.mock.method(crypto, "randomInt", () => letterFor(Math.floor(calls++ / 6)));
  return { candidates: () => calls / 6, restore: () => mock.mock.restore() };
}

test("Quick play fills the oldest public room that still has a seat, and nothing else", async t => {
  const room = await hostedRoom(t); // The fixture's room is older than all the others, but private.
  t.mock.timers.enable({ apis: ["setTimeout"] });

  // A public room that is already playing: one person and three bots.
  const playing = await open(room, "Playing", "quick_play");
  assert.equal(get(room, playing.roomId).visibility, "public");
  assert.equal((await latest(playing.peer)).hostPlayerId, playing.playerId);
  assert.ok(isRoomCode(playing.roomCode));
  await control(playing.peer, "room:set-bots", { botCount: 3 }, playing.roomId);
  await control(playing.peer, "room:ready", { ready: true }, playing.roomId);
  t.mock.timers.tick(COUNTDOWN_MS);
  assert.equal(get(room, playing.roomId).phase, "playing");

  // A public room with four people.
  const full = await open(room, "Full", "quick_play");
  assert.notEqual(full.roomId, playing.roomId, "a playing room takes nobody");
  for (const name of ["B", "C", "D"]) assert.equal((await quick(await room.connect(), name)).data.roomId, full.roomId);

  const oldest = await open(room, "Oldest", "quick_play");
  assert.ok(![room.roomId, playing.roomId, full.roomId].includes(oldest.roomId), "a full room takes nobody");
  const newer = await open(room, "Newer");
  await control(newer.peer, "room:set-visibility", { visibility: "public" }, newer.roomId);

  const arrive = async (name: string) => (await quick(await room.connect(), name)).data.roomId;
  assert.equal(await arrive("E"), oldest.roomId);
  await control(oldest.peer, "room:set-visibility", { visibility: "private" }, oldest.roomId);
  assert.equal(await arrive("F"), newer.roomId, "a room turned private is left alone");
  await control(oldest.peer, "room:set-visibility", { visibility: "public" }, oldest.roomId);
  assert.equal(await arrive("G"), oldest.roomId, "age counts from when the room was made");

  await finish(room, playing.roomId, playing.peer);
  assert.equal(await arrive("H"), oldest.roomId, "a finished room takes nobody");
  assert.equal(get(room, room.roomId).players.length, 1);
});

test("a code opens exactly the room it names, public or private, however it is typed", async t => {
  const room = await hostedRoom(t);
  const { roomCode } = await latest(room.host);
  const other = await open(room, "Public", "quick_play");
  assert.ok(isRoomCode(roomCode) && isRoomCode(other.roomCode));
  assert.notEqual(roomCode, other.roomCode);

  const friend = await room.connect();
  const joined = await byCode(friend, ` \t${roomCode.toLowerCase()} \n`, "Friend");
  assert.equal(joined.data.roomId, room.roomId, "the private room, although a public one is open");
  assert.equal(joined.data.roomCode, roomCode);
  assert.equal((await latest(friend)).hostPlayerId, (await latest(room.host)).hostPlayerId);
  assert.deepEqual(await latest(friend), await latest(room.host));
  // The answer arrives before the first picture of the room.
  assert.ok(friend.frames.findIndex(frame => frame.type === "request:result") <
    friend.frames.findIndex(frame => frame.type === "room:update"));

  // Asking again for your own room changes nothing about your seat.
  const seated = await latest(room.host);
  await byCode(friend, roomCode, "Renamed");
  assert.deepEqual(await latest(room.host), seated);

  const second = await room.connect();
  assert.equal((await byCode(second, other.roomCode, "Second")).data.roomId, other.roomId);
  assert.equal(room.server.getRooms().size, 2);
});

test("a wrong, unknown, full or closed code is refused and never leads somewhere else", async t => {
  const room = await hostedRoom(t);
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { roomCode } = await latest(room.host);
  for (const name of ["B", "C", "D"]) await room.join(name);
  const spare = await open(room, "Spare", "quick_play"); // Open to anyone, so a fallback would show.

  const person = await room.connect();
  const unchanged = () => {
    assert.equal(room.server.getRooms().size, 2);
    assert.equal(get(room, spare.roomId).players.length, 1);
    assert.equal(get(room, room.roomId).players.length, 4);
  };
  const badCodes = ["", "ABCDE", "ABCDEFG", "KQM1TR", "KQM TR", "KQM\nTR", "KQMITR", "KQMOTR", "ＫＱＭＰＴＲ", 123456, null];
  for (const code of badCodes) {
    assert.equal((await byCode(person, code, "Late")).code, "INVALID_CODE", JSON.stringify(code));
  }
  const unused = ["KQMPTR", "KQMPTS", "KQMPTT"].find(code => code !== roomCode && code !== spare.roomCode)!;
  assert.equal((await byCode(person, unused, "Late")).code, "ROOM_NOT_FOUND");
  assert.equal((await byCode(person, roomCode, "Late")).code, "ROOM_FULL");
  unchanged();
  t.mock.timers.tick(COUNTDOWN_MS);
  assert.equal((await byCode(person, roomCode, "Late")).code, "MATCH_ALREADY_STARTED", "playing");
  await finish(room, room.roomId, room.host);
  assert.equal((await byCode(person, roomCode, "Late")).code, "MATCH_ALREADY_STARTED", "finished");
  unchanged();
  await inNoRoom(person);
  assert.ok(!person.frames.some(frame => frame.type === "room:update"));
  assert.equal((await byCode(person, spare.roomCode, "Late")).status, "accepted", "the same person can still join");
});

test("two people asking for the last seat at once: one gets it, and four start the countdown", async t => {
  const room = await hostedRoom(t);
  t.mock.timers.enable({ apis: ["setTimeout"] });
  await room.join("Second");
  await room.join("Third");
  await control(room.host, "room:set-visibility", { visibility: "public" }, room.roomId);
  const before = await latest(room.host);
  assert.equal(before.phase, "waiting");

  const racers = [await room.connect(), await room.connect()];
  const results = await Promise.all([byCode(racers[0]!, before.roomCode, "Fourth"), byCode(racers[1]!, before.roomCode, "Fifth")]);
  assert.deepEqual(results.map(result => result.status).sort(), ["accepted", "rejected"]);
  assert.equal(results.find(result => result.status === "rejected")!.code, "ROOM_FULL");
  await inNoRoom(racers[results.findIndex(result => result.status === "rejected")]!);

  const after = await latest(room.host);
  assert.equal(ids(after).length, 4);
  assert.equal(after.phase, "countdown");
  assert.equal(typeof after.countdownEndsAtMs, "number");
  for (const field of ["roomCode", "hostPlayerId", "mapId", "mapSize", "visibility"]) assert.equal(after[field], before[field], field);

  // A code and Quick play racing for one seat: still only one of them sits down here.
  const next = await open(room, "Next", "quick_play");
  await byCode(await room.connect(), next.roomCode, "Two");
  await byCode(await room.connect(), next.roomCode, "Three");
  const [viaCode, viaQuick] = [await room.connect(), await room.connect()];
  const [coded, quicked] = await Promise.all([byCode(viaCode, next.roomCode, "Code"), quick(viaQuick, "Quick")]);
  assert.equal(get(room, next.roomId).players.length, 4);
  const seated = [coded, quicked].filter(result => result.data?.roomId === next.roomId);
  assert.equal(seated.length, 1);
  if (coded.status === "rejected") assert.equal(coded.code, "ROOM_FULL");
  else assert.notEqual(quicked.data.roomId, next.roomId);
});

test("a bad nickname creates nothing, a taken one is refused where it is taken, and leaving frees it", async t => {
  const room = await hostedRoom(t);
  const { roomCode } = await latest(room.host);
  const person = await room.connect();
  const bad = ["", "   ", "<script>", "😀", "...", "Bad\u202eer", "Bad\ner", "A".repeat(17), 7, null, undefined];
  for (const nickname of bad) {
    for (const payload of [{ mode: "quick_play" }, { mode: "create_lobby" }, { mode: "code", code: roomCode }]) {
      assert.equal((await join(person, { ...payload, nickname })).code, "INVALID_NICKNAME", JSON.stringify([payload, nickname]));
    }
  }
  assert.equal(room.server.getRooms().size, 1);
  assert.equal(get(room, room.roomId).players.length, 1);
  await inNoRoom(person);

  const oldest = await open(room, "  Jose\u0301   Pinkman ", "quick_play");
  assert.equal((await latest(oldest.peer)).players[oldest.playerId].nickname, "José Pinkman", "stored tidied up");
  const newer = await open(room, "Newer");
  await control(newer.peer, "room:set-visibility", { visibility: "public" }, newer.roomId);
  for (const nickname of ["josé pinkman", " JOSÉ\u00a0 PINKMAN "]) {
    assert.equal((await byCode(person, oldest.roomCode, nickname)).code, "NICKNAME_TAKEN", nickname);
    assert.equal((await quick(person, nickname)).code, "NICKNAME_TAKEN", "Quick play does not try the next room");
  }
  assert.equal(get(room, oldest.roomId).players.length, 1);
  assert.equal(get(room, newer.roomId).players.length, 1);
  await inNoRoom(person);

  const twins = [await room.connect(), await room.connect()];
  const asked = await Promise.all([byCode(twins[0]!, newer.roomCode, "Twin"), byCode(twins[1]!, newer.roomCode, " TWIN ")]);
  assert.deepEqual(asked.map(result => result.status).sort(), ["accepted", "rejected"], "one name, one person");

  assert.equal((await byCode(person, roomCode, "José Pinkman")).status, "accepted", "another room may use the name");
  await leave(person);
  const again = await room.connect();
  assert.equal((await byCode(again, roomCode, "Host")).code, "NICKNAME_TAKEN");
  await leave(oldest.peer);
  await byCode(person, newer.roomCode, "Newer two");
  assert.equal((await create(await room.connect(), "José Pinkman")).status, "accepted");
  await leave(room.host);
  assert.equal((await byCode(again, roomCode, "Host")).code, "ROOM_NOT_FOUND", "the empty room closed");
  await leave(person);
  assert.equal((await byCode(person, newer.roomCode, "Fresh name")).status, "accepted");
  await leave(newer.peer);
  assert.equal((await byCode(again, newer.roomCode, "Newer")).status, "accepted", "the name is free again");
});

test("a broken or forged request creates nothing and gives nobody another identity, room or power", async t => {
  const room = await hostedRoom(t);
  const { roomCode, hostPlayerId } = await latest(room.host);
  const person = await room.connect();
  const refused = async (raw: string, code: string) => {
    const from = person.frames.length;
    person.socket.send(raw);
    assert.equal((await person.find(frame => frame.type === "system:error", from)).payload.code, code, raw);
  };
  const envelope = { protocolVersion: 1, type: "player:join", requestId: "req_90", payload: { mode: "create_lobby", nickname: "Broken" } };
  for (const raw of [
    "{", "{}", "[]", "null",
    JSON.stringify({ ...envelope, protocolVersion: undefined }),
    JSON.stringify({ ...envelope, type: "join" }),
    JSON.stringify({ ...envelope, payload: undefined }),
  ]) await refused(raw, "INVALID_MESSAGE");
  await refused(JSON.stringify({ ...envelope, requestId: undefined }), "INVALID_REQUEST");
  const beforeVersion = person.frames.length;
  person.socket.send(JSON.stringify({ ...envelope, protocolVersion: 2 }));
  await person.find(frame => frame.type === "system:error", beforeVersion);
  for (const mode of [undefined, "spectate", 1]) {
    assert.equal((await join(person, { mode, nickname: "Broken" })).code, "INVALID_REQUEST", String(mode));
  }
  // Messages only the server sends change nothing when a client sends them.
  send(person, { type: "room:update", roomId: room.roomId, payload: { hostPlayerId: "me", phase: "playing" } });
  send(person, { type: "player:joined", requestId: "req_91", roomId: room.roomId, payload: { playerId: hostPlayerId } });
  await person.flush();
  assert.equal(room.server.getRooms().size, 1);
  await inNoRoom(person);

  const joined = await person.request("player:join", {
    mode: "code", code: roomCode, nickname: "Honest", playerId: hostPlayerId, roomId: "room_forged",
    seatToken: get(room, room.roomId).players[0]!.seatToken, host: true, lives: 99,
  }, { playerId: hostPlayerId, roomId: "room_forged" });
  assert.equal(joined.status, "accepted", "the same connection is still usable");
  assert.notEqual(joined.data.playerId, hostPlayerId);
  assert.equal(joined.data.roomId, room.roomId);
  assert.equal((await latest(person)).hostPlayerId, hostPlayerId);

  await person.request("player:leave", { playerId: hostPlayerId }, { playerId: hostPlayerId });
  assert.deepEqual(ids(await latest(room.host)), [hostPlayerId], "only the sender left");
});

test("only this room's host changes its options, only to real values, and everyone sees them", async t => {
  const room = await hostedRoom(t, { lobbyWaitMs: WAIT_MS });
  const stranger = await open(room, "Other host");
  const guest = await room.join("Guest");
  const before = await latest(room.host);

  for (const [type, payload, field] of [
    ["room:set-map", { mapId: "desert_rv" }, "mapId"],
    ["room:set-map-size", { mapSize: 13 }, "mapSize"],
    ["room:set-map-size", { mapSize: 11 }, "mapSize"],
    ["room:set-visibility", { visibility: "public" }, "visibility"],
  ] as const) {
    assert.equal((await control(room.host, type, payload, room.roomId)).status, "accepted", type);
    const shown = await latest(guest);
    assert.equal(shown[field], Object.values(payload)[0], type);
    assert.deepEqual(shown, await latest(room.host));
    assert.equal(shown.roomCode, before.roomCode);
    assert.equal(shown.hostPlayerId, before.hostPlayerId);
    assert.equal(shown.waitEndsAtMs, before.waitEndsAtMs, "a setting does not restart the wait");
  }

  const settled = await latest(room.host);
  const outsider = await room.connect();
  for (const actor of [guest, stranger.peer, outsider]) {
    for (const [type, payload] of [
      ["room:set-map", { mapId: "super_meth_lab" }], ["room:set-map-size", { mapSize: 15 }],
      ["room:set-visibility", { visibility: "private" }],
    ] as const) assert.equal((await control(actor, type, payload, room.roomId)).code, "FORBIDDEN_AUTHORITY", type);
  }
  assert.equal((await control(room.host, "room:set-map", { mapId: "super_meth_lab" }, stranger.roomId)).code,
    "FORBIDDEN_AUTHORITY", "a host has no say in another room");
  for (const [type, payload] of [
    ["room:set-map", {}], ["room:set-map", { mapId: "random" }], ["room:set-map", { mapId: 7 }],
    ["room:set-map-size", { mapSize: 12 }], ["room:set-map-size", { mapSize: "13" }],
    ["room:set-visibility", { visibility: "secret" }],
    ["room:set-visibility", { visibility: "private", hostPlayerId: before.hostPlayerId }],
    ["room:set-visibility", { visibility: "private", isHost: true }],
    ["room:set-owner", { visibility: "private" }],
  ] as const) {
    assert.equal((await control(room.host, type, payload, room.roomId)).code, "INVALID_REQUEST", JSON.stringify([type, payload]));
  }
  const from = room.host.frames.length;
  send(room.host, { type: "room:set-visibility", roomId: room.roomId, payload: { visibility: "private" } });
  await room.host.find(frame => frame.type === "system:error", from);
  assert.deepEqual(await latest(room.host), settled);
  assert.equal(get(room, stranger.roomId).mapId, "super_meth_lab");
  assert.equal(get(room, stranger.roomId).visibility, "private");
});

test("the wait runs out into a countdown that locks the arena but not who may come", async t => {
  const room = await hostedRoom(t);
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const guest = await room.join("Guest");
  assert.equal((await latest(room.host)).waitEndsAtMs, 1_000 + WAIT_MS);
  t.mock.timers.tick(WAIT_MS - 1);
  assert.equal((await latest(room.host)).phase, "waiting");
  assert.equal((await control(room.host, "room:set-map", { mapId: "desert_rv" }, room.roomId)).status, "accepted");
  t.mock.timers.tick(1);
  const counting = await latest(guest);
  assert.equal(counting.phase, "countdown");

  for (const [type, payload] of [["room:set-map", { mapId: "super_meth_lab" }], ["room:set-map-size", { mapSize: 11 }]] as const) {
    assert.equal((await control(room.host, type, payload, room.roomId)).code, "INVALID_REQUEST", type);
  }
  assert.equal((await latest(guest)).mapId, "desert_rv");
  for (const visibility of ["public", "private"]) {
    assert.equal((await control(room.host, "room:set-visibility", { visibility }, room.roomId)).status, "accepted");
    const shown = await latest(guest);
    assert.equal(shown.visibility, visibility);
    assert.equal(shown.countdownEndsAtMs, counting.countdownEndsAtMs);
    assert.equal(shown.roomCode, counting.roomCode);
  }

  t.mock.timers.tick(COUNTDOWN_MS);
  await guest.find(frame => frame.type === "game:start");
  assert.equal((await control(room.host, "room:set-visibility", { visibility: "public" }, room.roomId)).code, "INVALID_REQUEST");
  assert.equal(get(room, room.roomId).visibility, "private");
  assert.equal(get(room, room.roomId).code, counting.roomCode);
});

test("when the host leaves, whoever came next takes over and no timer starts again", async t => {
  const room = await hostedRoom(t);
  t.mock.timers.enable({ apis: ["setTimeout"] });
  // Joining order, not the alphabet, decides.
  const zebra = await room.join("Zebra");
  const aaron = await room.join("Aaron");
  await control(room.host, "room:set-map", { mapId: "desert_rv" }, room.roomId);
  const waiting = await latest(room.host);
  const [first, second, third] = ids(waiting);
  assert.equal(waiting.hostPlayerId, first);

  room.advance(2_000);
  await leave(room.host);
  const passed = await latest(aaron);
  assert.equal(passed.hostPlayerId, second);
  assert.equal(passed.waitEndsAtMs, waiting.waitEndsAtMs);
  assert.equal(passed.mapId, "desert_rv");
  assert.equal(passed.roomCode, waiting.roomCode);
  for (const actor of [room.host, aaron]) {
    assert.equal((await control(actor, "room:set-visibility", { visibility: "public" }, room.roomId)).code, "FORBIDDEN_AUTHORITY");
  }
  assert.equal((await control(zebra, "room:set-map", { mapId: "super_meth_lab" }, room.roomId)).status, "accepted");

  await room.join("Fourth");
  await room.join("Fifth");
  const counting = await latest(aaron);
  assert.equal(counting.phase, "countdown");
  room.advance(2_000);
  await leave(zebra);
  const again = await latest(aaron);
  assert.equal(again.hostPlayerId, third);
  assert.equal(again.phase, "countdown");
  assert.equal(again.countdownEndsAtMs, counting.countdownEndsAtMs);
  assert.equal((await control(zebra, "room:set-visibility", { visibility: "public" }, room.roomId)).code, "FORBIDDEN_AUTHORITY");
  assert.equal((await control(aaron, "room:set-visibility", { visibility: "public" }, room.roomId)).status, "accepted");
});

test("one person left cancels the countdown, keeps the settings, and the next pair waits afresh", async t => {
  const room = await hostedRoom(t);
  t.mock.timers.enable({ apis: ["setTimeout"] });
  await control(room.host, "room:set-map", { mapId: "desert_rv" }, room.roomId);
  await control(room.host, "room:set-map-size", { mapSize: 11 }, room.roomId);
  const guest = await room.join("Guest");
  t.mock.timers.tick(WAIT_MS);
  assert.equal((await latest(room.host)).phase, "countdown");

  await leave(guest);
  const alone = await latest(room.host);
  assert.equal(alone.phase, "waiting");
  assert.equal(alone.waitEndsAtMs, null);
  assert.equal(alone.countdownEndsAtMs, null);
  assert.equal(alone.mapId, "desert_rv");
  assert.equal(alone.mapSize, 11);
  t.mock.timers.tick(WAIT_MS + COUNTDOWN_MS);
  assert.equal((await latest(room.host)).phase, "waiting");
  assert.ok(!room.host.frames.some(frame => frame.type === "game:start"), "the old countdown is gone");
  assert.equal((await control(room.host, "room:set-map", { mapId: "super_meth_lab" }, room.roomId)).status, "accepted");

  room.advance(100_000);
  await room.join("Back");
  const paired = await latest(room.host);
  assert.equal(paired.waitEndsAtMs, 101_000 + WAIT_MS);
  t.mock.timers.tick(WAIT_MS - 1);
  assert.equal((await latest(room.host)).phase, "waiting");
  t.mock.timers.tick(1);
  assert.equal((await latest(room.host)).phase, "countdown");
});

test("the last person to go closes the room: nothing starts later and its code leads nowhere", async t => {
  const room = await hostedRoom(t, { seatHoldMs: 0 });
  t.mock.timers.enable({ apis: ["setTimeout"] });
  await control(room.host, "room:set-map", { mapId: "desert_rv" }, room.roomId);
  await control(room.host, "room:set-map-size", { mapSize: 11 }, room.roomId);
  await control(room.host, "room:set-bots", { botCount: 2 }, room.roomId);
  const guest = await room.join("Guest");
  const { roomCode, phase } = await latest(room.host);
  assert.equal(phase, "countdown");
  await leave(guest);
  assert.equal((await latest(room.host)).phase, "countdown", "bots keep the countdown running");
  await leave(room.host);
  assert.equal(room.server.getRooms().size, 0);
  t.mock.timers.tick(COUNTDOWN_MS);
  assert.equal(room.server.getMatchTiming().activeRooms, 0, "bots alone play no match");

  // A lost connection closes a room in the same way.
  const lonely = await open(room, "Lonely");
  lonely.peer.socket.close();
  const next = await room.connect();
  await next.flush();
  await next.find(() => room.server.getRooms().size === 0);

  for (const code of [roomCode, lonely.roomCode]) assert.equal((await byCode(next, code, "Next")).code, "ROOM_NOT_FOUND");
  await inNoRoom(next);
  const fresh = await quick(next, "Next");
  const shown = await latest(next);
  assert.notEqual(fresh.data.roomId, room.roomId);
  assert.equal(shown.hostPlayerId, fresh.data.playerId);
  assert.equal(shown.phase, "waiting");
  assert.equal(shown.waitEndsAtMs, null);
  assert.equal(shown.mapId, "super_meth_lab");
  assert.equal(shown.mapSize, 15);
  assert.equal(shown.botCount, 0);
});

test("open rooms never share a code, and creation gives up cleanly after sixteen taken ones", async t => {
  for (let i = 0; i < 200; i++) assert.ok(isRoomCode(generateRoomCode()));
  const room = await hostedRoom(t);
  const A = 0, B = 1, C = 2;
  let letters = codeLetters(t, () => A);
  const first = await open(room, "First");
  assert.equal(first.roomCode, "AAAAAA");
  letters.restore();

  letters = codeLetters(t, candidate => candidate < 15 ? A : B);
  const second = await open(room, "Second");
  assert.equal(second.roomCode, "BBBBBB", "the sixteenth candidate still counts");
  assert.equal(letters.candidates(), 16);
  letters.restore();

  letters = codeLetters(t, candidate => candidate < 16 ? A : C);
  const person = await room.connect();
  for (const mode of ["create_lobby", "quick_play"]) {
    // Quick play finds no public room, so it has to make one too.
    const result = await join(person, { mode, nickname: "Third" });
    if (mode === "create_lobby") {
      assert.equal(result.code, "CODE_ALLOCATION_FAILED");
      assert.equal(letters.candidates(), 16, "no seventeenth try");
      assert.equal(room.server.getRooms().size, 3);
      await inNoRoom(person);
    } else assert.equal(result.data.roomCode, "CCCCCC", "a new request tries again");
  }
  letters.restore();
  assert.equal(get(room, first.roomId).players.length, 1);
  assert.equal(get(room, second.roomId).players.length, 1);

  // A closed room gives its code back.
  await leave(first.peer);
  letters = codeLetters(t, () => A);
  assert.equal((await open(room, "Fourth")).roomCode, "AAAAAA");
  letters.restore();
});

test("a rematch is one shared room with a new code, the same settings and the first one back as host", async t => {
  const room = await hostedRoom(t, { lobbyWaitMs: 0 });
  t.mock.timers.enable({ apis: ["setTimeout"] });
  await control(room.host, "room:set-map-size", { mapSize: 11 }, room.roomId);
  await control(room.host, "room:set-visibility", { visibility: "public" }, room.roomId);
  const guest = await room.join("Guest");
  const { roomCode, mapVote } = await latest(room.host);
  const voted = mapVote.candidates.find((id: string) => id !== "super_meth_lab");
  await control(room.host, "room:vote-map", { mapId: voted }, room.roomId);
  t.mock.timers.tick(COUNTDOWN_MS);
  const stranger = await room.connect();
  assert.equal((await rematch(stranger, "Stranger")).code, "REMATCH_UNAVAILABLE");
  await finish(room, room.roomId, room.host);
  assert.equal((await rematch(stranger, "Stranger")).code, "REMATCH_UNAVAILABLE");

  // The first candidate for the new room is the finished room's own code.
  const sourceLetters = [...roomCode as string].map(letter => "ABCDEFGHJKLMNPQRSTUVWXYZ".indexOf(letter));
  const other = roomCode === "BBBBBB" ? 2 : 1;
  let calls = 0;
  const random = t.mock.method(crypto, "randomInt", () => calls < 6 ? sourceLetters[calls++]! : (calls++, other));
  const back = await rematch(guest, "Guest");
  random.mock.restore();
  assert.equal(back.status, "accepted");
  assert.notEqual(back.data.roomId, room.roomId);
  assert.notEqual(back.data.roomCode, roomCode);
  assert.ok(isRoomCode(back.data.roomCode));
  const shown = await latest(guest);
  assert.equal(shown.hostPlayerId, back.data.playerId);
  assert.equal(shown.visibility, "public");
  assert.equal(shown.mapSize, 11);
  assert.equal(shown.mapId, voted);

  const returned = await rematch(room.host, "Host");
  assert.equal(returned.data.roomId, back.data.roomId);
  assert.equal((await latest(room.host)).hostPlayerId, back.data.playerId);
  await rematch(room.host, "Host"); // Asking again makes no second room and no second seat.
  assert.deepEqual(ids(await latest(guest)), [back.data.playerId, returned.data.playerId], "each person once");
  assert.equal(room.server.getRooms().size, 1, "the finished room is gone");
  assert.equal((await byCode(stranger, roomCode, "Stranger")).code, "ROOM_NOT_FOUND");
});

test("a rematch keeps places for the people of the match until the reservation ends", async t => {
  const room = await hostedRoom(t, { lobbyWaitMs: 0, rematchReservationMs: 60_000 });
  t.mock.timers.enable({ apis: ["setTimeout"] });
  await control(room.host, "room:set-visibility", { visibility: "public" }, room.roomId);
  const [second, third, fourth] = [await room.join("Second"), await room.join("Third"), await room.join("Fourth")];
  t.mock.timers.tick(COUNTDOWN_MS);
  await finish(room, room.roomId, room.host);
  const { data } = await rematch(second, "Second");

  const early = await room.connect();
  assert.equal((await byCode(early, data.roomCode, "Early")).code, "ROOM_RESERVED");
  const elsewhere = await quick(await room.connect(), "Passer");
  assert.notEqual(elsewhere.data.roomId, data.roomId, "Quick play leaves kept places alone");
  assert.equal((await rematch(third, "Third")).data.roomId, data.roomId);

  room.advance(59_999);
  assert.equal((await byCode(early, data.roomCode, "Early")).code, "ROOM_RESERVED");
  room.advance(1);
  assert.equal((await byCode(early, data.roomCode, "Early")).status, "accepted");
  assert.equal((await rematch(room.host, "Host")).data.roomId, data.roomId, "a late player takes a free seat");
  assert.equal((await rematch(fourth, "Fourth")).code, "ROOM_FULL");
  assert.equal(get(room, data.roomId).players.length, 4);
});

test("a place and a name in the rematch stay with the people of the match, until they leave", async t => {
  const room = await hostedRoom(t, { lobbyWaitMs: 0 });
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const [second, third, fourth] = [await room.join("Second"), await room.join("Third"), await room.join("Fourth")];
  t.mock.timers.tick(COUNTDOWN_MS);
  await finish(room, room.roomId, room.host);
  const { data } = await rematch(second, "Somebody else");
  assert.equal(data.nickname, "Second", "people keep their name from match to match");

  const stranger = await room.connect();
  assert.equal((await byCode(stranger, data.roomCode, "Stranger")).code, "ROOM_RESERVED");
  await leave(fourth);
  // There is a free seat now, but the names of those still on the results are not up for grabs.
  assert.equal((await byCode(stranger, data.roomCode, " THIRD ")).code, "NICKNAME_TAKEN");
  assert.equal((await byCode(stranger, data.roomCode, "Fourth")).status, "accepted", "leaving gives up the place and the name");
  assert.equal((await byCode(await room.connect(), data.roomCode, "Fifth")).code, "ROOM_RESERVED");
  assert.equal((await rematch(third, "Third")).data.roomId, data.roomId);
  assert.equal((await rematch(room.host, "Host")).data.roomId, data.roomId);
  assert.deepEqual(get(room, data.roomId).players.map(player => player.nickname), ["Second", "Fourth", "Third", "Host"]);
});

test("someone whose name was taken after the reservation ended can still come under another", async t => {
  const room = await hostedRoom(t, { lobbyWaitMs: 0, rematchReservationMs: 60_000 });
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const second = await room.join("Second");
  t.mock.timers.tick(COUNTDOWN_MS);
  await finish(room, room.roomId, room.host);
  const { data } = await rematch(second, "Second");
  room.advance(60_000);
  assert.equal((await byCode(await room.connect(), data.roomCode, "HOST")).status, "accepted");
  assert.equal((await rematch(room.host, "Host")).code, "NICKNAME_TAKEN");
  const late = await rematch(room.host, "Host Two");
  assert.deepEqual([late.status, late.data.roomId, late.data.nickname], ["accepted", data.roomId, "Host Two"]);
});

test("a vote leaves with the person who gave it", async t => {
  const room = await hostedRoom(t);
  const [second] = [await room.join("Second"), await room.join("Third"), await room.join("Fourth")];
  const { mapVote } = await latest(room.host);
  await control(room.host, "room:vote-map", { mapId: mapVote.candidates[0] }, room.roomId);
  await control(second, "room:vote-map", { mapId: mapVote.candidates[1] }, room.roomId);
  const { hostPlayerId, mapVote: before } = await latest(second);
  assert.equal(Object.keys(before.votes).length, 2);
  await leave(second);
  assert.deepEqual((await latest(room.host)).mapVote.votes, { [hostPlayerId]: mapVote.candidates[0] });
});

test("a rematch that finds no free code leads nowhere else and can be asked for again", async t => {
  const room = await hostedRoom(t, { lobbyWaitMs: 0 });
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const guest = await room.join("Guest");
  t.mock.timers.tick(COUNTDOWN_MS);
  await finish(room, room.roomId, room.host);
  const A = 0, B = 1;
  let letters = codeLetters(t, () => A);
  await open(room, "Neighbour");
  letters.restore();

  letters = codeLetters(t, candidate => candidate < 16 ? A : B);
  assert.equal((await rematch(guest, "Guest")).code, "CODE_ALLOCATION_FAILED");
  assert.equal(room.server.getRooms().size, 2);
  assert.equal((await guest.request("chat:send", { text: "still here" })).status, "accepted");
  const [first, next] = [await rematch(guest, "Guest"), await rematch(room.host, "Host")];
  letters.restore();
  assert.equal(first.data.roomCode, "BBBBBB");
  assert.equal(next.data.roomId, first.data.roomId, "one rematch for everybody");
});

test("only text in this version of the protocol is a message", async t => {
  const room = await hostedRoom(t);
  const person = await room.connect();
  const message = { protocolVersion: 1, type: "player:join", requestId: "req_1", payload: { mode: "create_lobby", nickname: "Sender" } };
  person.socket.send(Buffer.from(JSON.stringify(message)), { binary: true });
  person.socket.send(JSON.stringify({ ...message, protocolVersion: 2 }));
  await person.flush();
  assert.deepEqual(person.frames.filter(frame => frame.type === "system:error").map(frame => frame.payload.code), ["INVALID_MESSAGE", "UNSUPPORTED_VERSION"]);
  assert.ok(!person.frames.some(frame => frame.type === "request:result"));
  assert.equal(room.server.getRooms().size, 1);
  person.socket.send(JSON.stringify(message));
  assert.equal((await person.find(frame => frame.type === "request:result")).payload.status, "accepted");
});
