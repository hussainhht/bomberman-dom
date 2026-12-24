import assert from "node:assert/strict";
import test from "node:test";
import {
  addPlayer, admitLobby, applyRoomDeadlines, createRoom, deleteRoom, departPlayer,
  findAvailableRoom, finishRoom, getRoom, getRoomByCode, getRoomByPlayer, joinRematch,
  updateLobbyControl,
  type LobbyEntry,
} from "../../src/server/rooms.js";
import { createMapChoiceMessage, createVisibilityMessage } from "../../src/shared/protocol/lobby-controls.js";
import { generateRoomCode } from "../../src/server/room-codes.js";
import { isRoomCode } from "../../src/shared/room-code.js";
import type { Room } from "../../src/shared/types.js";

const ids = new Set<string>();
let sequence = 0;
function allocate() { const id = `lobby-${++sequence}`; ids.add(id); return id; }
function room(visibility: Room["visibility"] = "public", code?: string) {
  return createRoom(allocate(), { visibility, ...(code ? { candidate: () => code } : {}) });
}
function admit(id: string, entry: LobbyEntry = { kind: "quick" }, now = 1000, nickname = id) {
  return admitLobby({ id, nickname }, entry, now, allocate).room;
}
function populate(target: Room, count: number, now = 1000) {
  for (let i = 1; i <= count; i++) addPlayer(target.id, { id: `${target.id}-${i}`, nickname: `Player ${i}` }, now);
}
function codeError(code: string) { return (error: unknown) => error instanceof Error && "code" in error && error.code === code; }
test.afterEach(() => { for (const id of ids) deleteRoom(id); ids.clear(); assert.equal(findAvailableRoom(), undefined); });

test("Quick play creates a public room then joins its oldest eligible room", () => {
  const first = admit("Bader");
  assert.equal(first.visibility, "public");
  assert.equal(first.hostPlayerId, "Bader");
  assert.equal(first.deadlineMs, null);
  assert.ok(isRoomCode(first.code));
  assert.equal(admit("Qasim"), first);
  assert.equal(first.deadlineMs, 21_000);
  const newer = room();
  assert.equal(admit("Hussain"), first);
  assert.equal(newer.players.length, 0);
});

test("oldest eligibility uses creation order, ignoring private/full/playing/finished rooms", () => {
  const privateRoom = room("private");
  const full = room(); populate(full, 4);
  const playing = room(); playing.phase = "playing";
  const finished = room(); finished.phase = "finished";
  const oldest = room(); populate(oldest, 3);
  const newer = room(); populate(newer, 1);
  assert.equal(admit("arrival"), oldest);
  assert.equal(oldest.players.length, 4);
  assert.equal(admit("fifth"), newer);
  assert.equal(privateRoom.players.length, 0);
  assert.equal(full.players.length, 4);
  assert.equal(playing.players.length, 0);
  assert.equal(finished.players.length, 0);
});

test("concurrent Quick play last-slot requests commit in order and never overfill", async () => {
  const target = room(); populate(target, 3);
  const results = await Promise.all(["Fourth", "Fifth"].map(id => Promise.resolve().then(() => admit(id))));
  assert.equal(results.filter(result => result === target).length, 1);
  assert.equal(target.players.length, 4);
  assert.notEqual(results[0], results[1]);
});

test("Quick play name conflicts reject in the oldest room without rerouting", () => {
  const oldest = admit("Bader", { kind: "quick" }, 1000, "  Bader   A ");
  const newer = room();
  const before = structuredClone(oldest);
  assert.throws(() => admit("Qasim", { kind: "quick" }, 1000, "bader\u00a0 a"), codeError("NICKNAME_TAKEN"));
  assert.deepEqual(oldest, before);
  assert.equal(newer.players.length, 0);
  assert.equal(getRoomByPlayer("Qasim"), undefined);
});

for (const kind of ["quick", "private"] as const) {
  test(`${kind} creation validates nickname before allocating UUID/code/resources`, () => {
    let allocations = 0;
    assert.throws(() => admitLobby({ id: "bad", nickname: "<script>" }, { kind }, 1000, () => { allocations++; return allocate(); }), codeError("INVALID_NICKNAME"));
    assert.equal(allocations, 0);
    assert.equal(findAvailableRoom(), undefined);
    assert.equal(getRoomByPlayer("bad"), undefined);
  });
}

test("Create lobby atomically admits its creator as Host of a code-only private room", () => {
  const target = admit("Bader", { kind: "private" });
  assert.equal(target.visibility, "private");
  assert.equal(target.hostPlayerId, "Bader");
  assert.deepEqual(target.players, [{ id: "Bader", nickname: "Bader" }]);
  assert.ok(isRoomCode(target.code));
  assert.notEqual(target.code, target.id);
  assert.equal(getRoomByCode(target.code), target);
  assert.notEqual(admit("Qasim"), target);
  assert.equal(admit("Hussain", { kind: "code", code: target.code }), target);
  assert.equal(admit("Bader", { kind: "private" }), target);
  assert.equal(target.players.length, 2);
});

for (const visibility of ["public", "private"] as const) {
  test(`code admission reaches a ${visibility} target and normalizes ASCII lowercase/outer whitespace`, () => {
    const target = room(visibility, "KQMPTR");
    assert.equal(admit("Bader", { kind: "code", code: " kqmptr \t" }), target);
    assert.equal(admit("Qasim", { kind: "code", code: "KQMPTR" }), target);
    assert.equal(target.hostPlayerId, "Bader");
  });
}

for (const code of ["", "ABCDE", "ABCDEFG", "KQM1TR", "KQM TR", "KQMITR", "KQMOTR", "KQMPTR", "ＫＱＭＰＴＲ", "KQMP\nTR"]) {
  test(`invalid code ${JSON.stringify(code)} has no fallback or mutation`, () => {
    const available = room();
    const before = structuredClone(available);
    assert.throws(() => admit("Bader", { kind: "code", code }), codeError("INVALID_ROOM_CODE"));
    assert.deepEqual(available, before);
    assert.equal(getRoomByPlayer("Bader"), undefined);
  });
}

test("unknown/deleted/expired codes reject without automatic assignment", () => {
  const available = room();
  const target = room("private"); const code = target.code;
  deleteRoom(target.id);
  assert.equal(getRoomByCode(code), undefined);
  assert.throws(() => admit("Bader", { kind: "code", code }), codeError("ROOM_NOT_FOUND"));
  assert.equal(available.players.length, 0);
  const ended = room(); populate(ended, 2); const endedCode = ended.code;
  ended.phase = "playing"; finishRoom(ended.id, 1000);
  assert.throws(() => admit("Hussain", { kind: "code", code: endedCode }, 61_000), codeError("ROOM_NOT_FOUND"));
  assert.equal(getRoomByCode(endedCode), undefined);
});

for (const phase of ["playing", "finished"] as const) {
  test(`explicit ${phase} target rejects even with a free eligible public room`, () => {
    const target = room(); target.phase = phase;
    const available = room();
    assert.throws(() => admit("Bader", { kind: "code", code: target.code }), codeError("ROOM_CLOSED"));
    assert.equal(available.players.length, 0);
    assert.equal(target.players.length, 0);
  });
}

test("full target and normalized nickname collision reject without mutation", () => {
  const target = room(); populate(target, 4);
  const before = structuredClone(target);
  assert.throws(() => admit("fifth", { kind: "code", code: target.code }), codeError("ROOM_FULL"));
  assert.deepEqual(target, before);
  const privateRoom = admit("Bader", { kind: "private" }, 1000, "José");
  assert.throws(() => admit("imposter", { kind: "code", code: privateRoom.code }, 1000, "Jose\u0301"), codeError("NICKNAME_TAKEN"));
  assert.equal(admit("other", { kind: "private" }, 1000, "JOSÉ").players.length, 1);
});

test("code join never transfers a member; repeated valid requests keep name/Host/deadline", () => {
  const target = admit("Bader"); const other = room();
  assert.equal(admit("Bader", { kind: "code", code: target.code }, 2000, "Different"), target);
  assert.equal(admit("Bader", { kind: "quick" }, 2000, "Different"), target);
  assert.equal(target.players[0]?.nickname, "Bader");
  assert.equal(target.hostPlayerId, "Bader");
  assert.equal(target.deadlineMs, null);
  assert.throws(() => admit("Bader", { kind: "code", code: other.code }), codeError("ALREADY_JOINED"));
  assert.equal(other.players.length, 0);
});

test("waiting/countdown deadlines apply before admission, preserve joins, and close exactly at expiry", () => {
  const target = room(); populate(target, 2, 1000);
  assert.equal(target.deadlineMs, 21_000);
  admit("third", { kind: "code", code: target.code }, 21_000);
  assert.equal(target.phase, "countdown");
  assert.equal(target.deadlineMs, 31_000);
  admit("fourth", { kind: "code", code: target.code }, 30_999);
  assert.equal(target.deadlineMs, 31_000);
  assert.throws(() => admit("late", { kind: "code", code: target.code }, 31_000), codeError("ROOM_CLOSED"));
  assert.equal(target.phase, "playing");
  assert.equal(target.deadlineMs, null);
  assert.notEqual(admit("new", { kind: "quick" }, 31_000), target);
  assert.equal(target.players.length, 4);
  const delayed = room(); populate(delayed, 2, 40_000);
  assert.notEqual(admit("delayed", { kind: "quick" }, 70_000), delayed);
  assert.equal(delayed.phase, "playing");
});

test("departures preserve deadlines with two players, cancel below two, and transfer Host in admission order", () => {
  const target = room(); populate(target, 3);
  const first = target.players[0]!.id;
  departPlayer(first, 2000);
  assert.equal(target.hostPlayerId, target.players[0]!.id);
  assert.equal(target.deadlineMs, 21_000);
  departPlayer(target.players[0]!.id, 3000);
  assert.equal(target.phase, "waiting"); assert.equal(target.deadlineMs, null);
  admit("next", { kind: "code", code: target.code }, 4000);
  assert.equal(target.deadlineMs, 24_000);
  applyRoomDeadlines(21_000);
  assert.equal(target.phase, "waiting");
  applyRoomDeadlines(24_000);
  assert.equal(target.phase, "countdown");
  departPlayer("next", 25_000);
  assert.equal(target.phase, "waiting"); assert.equal(target.deadlineMs, null);
  const code = target.code;
  departPlayer(target.players[0]!.id, 26_000);
  applyRoomDeadlines(100_000);
  assert.equal(getRoom(target.id), undefined); assert.equal(getRoomByCode(code), undefined);
  assert.equal(target.hostPlayerId, null); assert.equal(target.deadlineMs, null);
});

for (const visibility of ["public", "private"] as const) {
  test(`rematch inherits ${visibility}, gets a fresh code/Host and protects seats/names`, () => {
    const source = room(visibility); populate(source, 4);
    const players = [...source.players]; source.phase = "playing"; finishRoom(source.id, 1000);
    const destination = joinRematch(players[0]!.id, 1000, allocate, { candidate: (() => {
      let count = 0; return () => ++count === 1 ? source.code : "KQMPTR";
    })() });
    assert.equal(destination.visibility, visibility);
    assert.notEqual(destination.code, source.code);
    assert.equal(destination.hostPlayerId, players[0]!.id);
    assert.notEqual(admit("ordinary"), destination);
    assert.throws(() => admit("outsider", { kind: "code", code: destination.code }), codeError("ROOM_RESERVED"));
    assert.throws(() => admit("imposter", { kind: "code", code: destination.code }, 1000, players[1]!.nickname), codeError("NICKNAME_TAKEN"));
    applyRoomDeadlines(61_000);
    assert.equal(getRoomByCode(source.code), undefined);
    if (visibility === "public") assert.equal(admit("after", { kind: "quick" }, 61_000), destination);
    else assert.notEqual(admit("after", { kind: "quick" }, 61_000), destination);
    assert.equal(admit("invited", { kind: "code", code: destination.code }, 61_000), destination);
  });
}

test("all generated codes are six letters in the approved alphabet and live rooms remain unique", () => {
  const codes = new Set<string>();
  for (let i = 0; i < 100; i++) { assert.ok(isRoomCode(generateRoomCode())); const created = room(); codes.add(created.code); }
  assert.equal(codes.size, 100);
});

for (const collisions of [1, 15, 16]) {
  test(`${collisions} forced collisions are bounded; the 16th candidate is the final opportunity`, () => {
    const existing = room("public", "AAAAAA");
    const before = structuredClone(existing);
    const id = allocate(); let attempts = 0;
    const create = () => admitLobby({ id: "creator", nickname: "Creator" }, { kind: "private" }, 1000, () => id,
      { candidate: () => ++attempts <= collisions ? "AAAAAA" : "BBBBBB" });
    if (collisions < 16) {
      const created = create().room;
      assert.equal(created.code, "BBBBBB"); assert.equal(created.hostPlayerId, "creator");
      assert.equal(attempts, collisions + 1); assert.equal(getRoomByCode("BBBBBB"), created);
    } else {
      assert.throws(create, codeError("ROOM_CREATION_FAILED"));
      assert.equal(attempts, 16); assert.equal(getRoom(id), undefined);
      assert.equal(getRoomByCode("BBBBBB"), undefined); assert.equal(getRoomByPlayer("creator"), undefined);
      applyRoomDeadlines(100_000); assert.equal(getRoom(id), undefined);
      const retry = admitLobby({ id: "creator", nickname: "Creator" }, { kind: "private" }, 100_000, () => id, { candidate: () => "BBBBBB" }).room;
      assert.equal(retry.deadlineMs, null); assert.equal(retry.players.length, 1);
    }
    assert.equal(getRoomByCode("AAAAAA"), existing); assert.deepEqual(existing, before);
  });
}

test("UUID collision/random source exception leaves no partial room, code, member, Host or deadline", () => {
  const existing = room("private", "AAAAAA");
  let attempts = 0;
  assert.throws(() => admitLobby({ id: "creator", nickname: "Creator" }, { kind: "private" }, 1000, () => existing.id,
    { candidate: () => { attempts++; return "BBBBBB"; } }), /Room already exists/);
  assert.equal(attempts, 0);
  const id = allocate();
  assert.throws(() => admitLobby({ id: "creator", nickname: "Creator" }, { kind: "private" }, 1000, () => id,
    { candidate: () => { throw new Error("entropy failure"); } }), /entropy failure/);
  assert.equal(getRoom(id), undefined); assert.equal(getRoomByCode("BBBBBB"), undefined);
  assert.equal(getRoomByPlayer("creator"), undefined); assert.equal(existing.hostPlayerId, null);
  assert.equal(existing.deadlineMs, null);
});

test("deleting a room frees its live code; future fresh generation may coincidentally reuse it", () => {
  const target = room("private", "AAAAAA"); populate(target, 2);
  const member = target.players[0]!.id;
  deleteRoom(target.id);
  assert.equal(getRoomByPlayer(member), undefined); assert.equal(getRoomByCode("AAAAAA"), undefined);
  assert.equal(target.players.length, 0); assert.equal(target.hostPlayerId, null); assert.equal(target.deadlineMs, null);
  assert.equal(room("public", "AAAAAA").code, "AAAAAA");
});

test("concurrent private creations cannot claim the same live code", async () => {
  const results = await Promise.all(["Bader", "Qasim"].map(id => Promise.resolve().then(() => {
    let attempt = 0;
    return admitLobby({ id, nickname: id }, { kind: "private" }, 1000, allocate,
      { candidate: () => ++attempt === 1 ? "AAAAAA" : "BBBBBB" }).room;
  })));
  assert.notEqual(results[0]!.code, results[1]!.code);
  for (const target of results) {
    assert.equal(getRoomByCode(target.code), target);
    assert.equal(target.players.length, 1);
    assert.equal(target.hostPlayerId, target.players[0]!.id);
  }
});

test("admission failure after room allocation rolls back its code/Host/deadline and membership", () => {
  const existing = room("private", "AAAAAA");
  const id = allocate();
  // Fault injection at the supplied UUID allocator: a prior authoritative
  // membership appears before commit. The commit must recheck it and roll back.
  assert.throws(() => admitLobby({ id: "creator", nickname: "Creator" }, { kind: "private" }, 1000, () => {
    addPlayer(existing.id, { id: "creator", nickname: "Creator" }, 1000);
    return id;
  }, { candidate: () => "BBBBBB" }), /Player already exists/);
  assert.equal(getRoom(id), undefined); assert.equal(getRoomByCode("BBBBBB"), undefined);
  assert.equal(getRoomByPlayer("creator"), existing); assert.equal(existing.players.length, 1);
  assert.equal(existing.hostPlayerId, "creator"); assert.equal(existing.deadlineMs, null);
});

test("one code survives joins, departures, Host/settings changes and every normal room phase", () => {
  const target = admit("First");
  const code = target.code;
  const stable = () => {
    assert.equal(target.code, code);
    assert.equal(getRoomByCode(code), target);
  };
  stable();
  updateLobbyControl("First", createMapChoiceMessage(target.id, "desert_rv", "req_1"), 1000);
  for (const visibility of ["private", "public"] as const) {
    updateLobbyControl("First", createVisibilityMessage(target.id, visibility, "req_2"), 1000);
    stable();
  }
  for (const id of ["Second", "Third"]) {
    assert.equal(admit(id, { kind: "code", code }), target);
    stable();
  }
  departPlayer("First", 2000);
  assert.equal(target.hostPlayerId, "Second");
  assert.equal(target.deadlineMs, 21_000);
  stable();
  admit("Fourth", { kind: "code", code }, 3000);
  applyRoomDeadlines(21_000);
  assert.equal(target.phase, "countdown");
  assert.equal(target.deadlineMs, 31_000);
  assert.equal(target.mapId, "desert_rv");
  target.mapVote!.votes = { Third: target.mapVote!.candidates[1]! };
  const voted = target.mapVote!.candidates[1];
  stable();
  departPlayer("Second", 22_000);
  assert.equal(target.hostPlayerId, "Third");
  assert.equal(target.deadlineMs, 31_000);
  stable();
  assert.deepEqual(applyRoomDeadlines(31_000), [target]);
  assert.equal(target.phase, "playing");
  stable();
  assert.deepEqual(applyRoomDeadlines(32_000), []);
  finishRoom(target.id, 32_000);
  assert.equal(target.phase, "finished");
  assert.equal(target.mapId, voted);
  stable();
  departPlayer("Third", 33_000);
  stable();
  departPlayer("Fourth", 34_000);
  assert.equal(getRoom(target.id), undefined);
  assert.equal(getRoomByCode(code), undefined);
});

test("shared rematches allocate once, keep fresh codes, and never redirect a deleted source code", () => {
  const source = admit("First");
  admit("Second");
  const oldCode = source.code;
  finishRoom(source.id, 31_000);
  let attempts = 0;
  const destination = joinRematch("Second", 31_000, allocate, {
    candidate: () => ++attempts === 1 ? oldCode : (oldCode === "AAAAAA" ? "BBBBBB" : "AAAAAA"),
  });
  assert.equal(attempts, 2);
  assert.notEqual(destination.id, source.id);
  assert.ok(isRoomCode(destination.code));
  assert.notEqual(destination.code, oldCode);
  assert.equal(destination.hostPlayerId, "Second");
  assert.equal(getRoomByCode(oldCode), source);
  assert.throws(() => admit("Outsider", { kind: "code", code: oldCode }, 31_000), codeError("ROOM_CLOSED"));
  const noAllocation = () => { throw new Error("Repeated return must not allocate"); };
  assert.equal(joinRematch("Second", 31_001, noAllocation), destination);
  assert.equal(joinRematch("First", 31_002, noAllocation), destination);
  assert.equal(getRoom(source.id), undefined);
  assert.equal(getRoomByCode(oldCode), undefined);
  assert.throws(() => admit("Outsider", { kind: "code", code: oldCode }, 31_003), codeError("ROOM_NOT_FOUND"));
  assert.equal(getRoomByPlayer("Outsider"), undefined);
  assert.deepEqual(destination.players.map(player => player.id), ["Second", "First"]);
  assert.equal(getRoomByCode(destination.code), destination);
});

for (const first of ["code", "quick"] as const) {
  test(`mixed last-slot race with ${first} first commits exactly one admission to the target`, async () => {
    const target = room(); populate(target, 3);
    const order = first === "code" ? ["code", "quick"] as const : ["quick", "code"] as const;
    const results = await Promise.allSettled(order.map(kind => Promise.resolve().then(() =>
      admit(kind, kind === "code" ? { kind, code: target.code } : { kind }),
    )));
    assert.equal(target.players.length, 4);
    assert.equal(new Set(target.players.map(player => player.id)).size, 4);
    assert.equal(results.filter(result => result.status === "fulfilled" && result.value === target).length, 1);
    assert.equal(getRoomByPlayer(first), target);
    if (first === "quick") {
      const rejected = results[1]!;
      assert.equal(rejected.status, "rejected");
      if (rejected.status === "rejected") assert.ok(codeError("ROOM_FULL")(rejected.reason));
      assert.equal(getRoomByPlayer("code"), undefined);
    } else assert.notEqual(getRoomByPlayer("quick"), target);
  });
}

for (const phase of ["waiting", "countdown"] as const) {
  test(`Host transfer during ${phase} immediately revokes old authority and preserves lobby settings/deadline`, () => {
    const target = admit("OldHost");
    updateLobbyControl("OldHost", createMapChoiceMessage(target.id, "desert_rv", "req_1"), 1000);
    for (const id of ["Zebra", "Aaron", ...(phase === "countdown" ? ["Fourth"] : [])])
      admit(id, { kind: "code", code: target.code });
    const before = structuredClone(target);
    departPlayer("OldHost", 2000);
    const transferred = { ...before, hostPlayerId: "Zebra", players: before.players.slice(1) };
    assert.deepEqual(target, transferred);
    for (const actor of ["OldHost", "Aaron"]) {
      assert.throws(() => updateLobbyControl(actor, createVisibilityMessage(target.id, "private", "req_2"), 2000), codeError("FORBIDDEN_AUTHORITY"));
      assert.throws(() => updateLobbyControl(actor, createMapChoiceMessage(target.id, "super_meth_lab", "req_3"), 2000), codeError("FORBIDDEN_AUTHORITY"));
      assert.deepEqual(target, transferred);
    }
    updateLobbyControl("Zebra", createVisibilityMessage(target.id, "private", "req_4"), 2000);
    assert.deepEqual(target, { ...transferred, visibility: "private" });
    if (phase === "waiting") {
      updateLobbyControl("Zebra", createMapChoiceMessage(target.id, "super_meth_lab", "req_5"), 2000);
      assert.deepEqual(target, { ...transferred, visibility: "private", mapId: "super_meth_lab" });
    }
  });
}
