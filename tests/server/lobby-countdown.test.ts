import assert from "node:assert/strict";
import test from "node:test";
import {
  AdmissionError, addPlayer, admitLobby, applyRoomDeadlines, createRoom, deleteRoom,
  findAvailableRoom, getRoom, removePlayer, departPlayer,
} from "../../src/server/rooms.js";
import type { Room } from "../../src/shared/types.js";

// C4 transition matrix for the Provisional lobby policy (GAME_RULES.md section 1).
// Every case supplies logical server time. Nothing here sleeps, waits on a timer,
// or reads an ambient clock, so the 20 s / 10 s periods run instantly.
// Literal millisecond values are deliberate: they restate the policy independently
// of the constants inside the implementation.

const created = new Set<string>();
let sequence = 0;
function newRoom(): Room {
  const id = `c4-room-${++sequence}`;
  created.add(id);
  return createRoom(id);
}
const playerId = (target: Room, name: string) => `${target.id}:${name}`;
function join(target: Room, name: string, nowMs: number) {
  return addPlayer(target.id, { id: playerId(target, name), nickname: name }, nowMs);
}
function leave(target: Room, name: string, nowMs: number) {
  return removePlayer(target.id, playerId(target, name), nowMs);
}
// Number of times a room shows up as a phase change to "playing": a match start.
function matchStarts(changed: Room[], target: Room) {
  return changed.filter((room) => room === target && room.phase === "playing").length;
}
const refused = (code: string) => (error: unknown) =>
  error instanceof AdmissionError && error.code === code;
const names = ["Bader", "Hussain", "Qasim", "Walter"];
function fill(target: Room, count: number, nowMs: number) {
  for (const name of names.slice(0, count)) join(target, name, nowMs);
}

test.afterEach(() => {
  for (const id of created) deleteRoom(id);
  created.clear();
  assert.equal(findAvailableRoom(), undefined);
});

test("1. zero or one player: waiting with no deadline, and no amount of time starts a match", () => {
  const target = newRoom();
  assert.equal(target.phase, "waiting");
  assert.equal(target.deadlineMs, null);
  join(target, "Bader", 1000);
  assert.equal(target.phase, "waiting");
  assert.equal(target.deadlineMs, null);
  for (const nowMs of [1000, 21_000, 31_000, 3_600_000])
    assert.deepEqual(applyRoomDeadlines(nowMs), []);
  assert.equal(target.phase, "waiting");
  assert.equal(target.deadlineMs, null);
  assert.equal(target.players.length, 1);
});

test("2. the second player starts one 20,000 ms wait", () => {
  const target = newRoom();
  join(target, "Bader", 500);
  join(target, "Hussain", 1000);
  assert.equal(target.phase, "waiting");
  assert.equal(target.deadlineMs, 21_000);
});

test("3. a third player during the wait keeps the existing waiting deadline", () => {
  const target = newRoom();
  fill(target, 2, 1000);
  join(target, "Qasim", 5000);
  assert.equal(target.players.length, 3);
  assert.equal(target.phase, "waiting");
  assert.equal(target.deadlineMs, 21_000); // not 25,000
});

test("4. a fourth player during the wait ends it and starts one 10,000 ms countdown", () => {
  const target = newRoom();
  fill(target, 2, 1000);
  join(target, "Qasim", 5000);
  join(target, "Walter", 7000);
  assert.equal(target.phase, "countdown");
  assert.equal(target.deadlineMs, 17_000);
  // The replaced wait deadline can never start anything later.
  assert.deepEqual(applyRoomDeadlines(16_999), []);
  assert.deepEqual(applyRoomDeadlines(21_000).map((room) => room.phase), ["playing"]);
});

test("5. two players at the wait deadline start the countdown from that deadline", () => {
  const target = newRoom();
  fill(target, 2, 1000);
  assert.deepEqual(applyRoomDeadlines(20_999), []);
  assert.equal(target.phase, "waiting");
  assert.equal(target.deadlineMs, 21_000);
  assert.deepEqual(applyRoomDeadlines(21_000), [target]);
  assert.equal(target.phase, "countdown");
  assert.equal(target.deadlineMs, 31_000);
});

test("6. three players at the wait deadline start the countdown exactly once", () => {
  const target = newRoom();
  fill(target, 3, 1000);
  assert.deepEqual(applyRoomDeadlines(20_999), []);
  assert.deepEqual(applyRoomDeadlines(21_000), [target]);
  assert.equal(target.phase, "countdown");
  assert.equal(target.deadlineMs, 31_000);
  // Repeated processing neither restarts nor lengthens it.
  assert.deepEqual(applyRoomDeadlines(21_000), []);
  assert.deepEqual(applyRoomDeadlines(25_000), []);
  assert.equal(target.deadlineMs, 31_000);
});

test("5b. a late maintenance pass never extends the countdown deadline", () => {
  const target = newRoom();
  fill(target, 2, 1000);
  assert.deepEqual(applyRoomDeadlines(21_800), [target]);
  assert.equal(target.phase, "countdown");
  assert.equal(target.deadlineMs, 31_000); // wait deadline + 10,000, not 31,800
});

test("7. a third player joining during the countdown preserves its deadline", () => {
  const target = newRoom();
  fill(target, 2, 1000);
  applyRoomDeadlines(21_000);
  join(target, "Qasim", 25_000);
  assert.equal(target.players.length, 3);
  assert.equal(target.phase, "countdown");
  assert.equal(target.deadlineMs, 31_000);
});

test("8. a fourth player joining during the countdown preserves its deadline", () => {
  const target = newRoom();
  fill(target, 3, 1000);
  applyRoomDeadlines(21_000);
  join(target, "Walter", 28_000);
  assert.equal(target.players.length, 4);
  assert.equal(target.phase, "countdown");
  assert.equal(target.deadlineMs, 31_000); // not reset to 38,000, not shortened
});

test("8b. a fourth arrival after the wait expired but before maintenance joins the existing countdown", () => {
  const target = newRoom();
  fill(target, 3, 1000);
  // Nothing has processed the 21,000 deadline yet; admission applies it first.
  join(target, "Walter", 21_500);
  assert.equal(target.players.length, 4);
  assert.equal(target.phase, "countdown");
  assert.equal(target.deadlineMs, 31_000); // not 31,500
  // An arrival exactly at the wait deadline is also a countdown arrival.
  const exact = newRoom();
  fill(exact, 2, 2000);
  join(exact, "Qasim", 22_000);
  assert.equal(exact.phase, "countdown");
  assert.equal(exact.deadlineMs, 32_000);
});

test("9. a leave that leaves two or more preserves the active deadline", () => {
  const countdown = newRoom();
  fill(countdown, 3, 1000);
  applyRoomDeadlines(21_000);
  leave(countdown, "Hussain", 26_000);
  assert.equal(countdown.players.length, 2);
  assert.equal(countdown.phase, "countdown");
  assert.equal(countdown.deadlineMs, 31_000);

  // The Host leaving hands the role on without touching the timer.
  const hosted = newRoom();
  fill(hosted, 3, 1000);
  applyRoomDeadlines(21_000);
  leave(hosted, "Bader", 27_000);
  assert.equal(hosted.hostPlayerId, playerId(hosted, "Hussain"));
  assert.equal(hosted.phase, "countdown");
  assert.equal(hosted.deadlineMs, 31_000);

  const waiting = newRoom();
  fill(waiting, 3, 1000);
  leave(waiting, "Qasim", 8000);
  assert.equal(waiting.players.length, 2);
  assert.equal(waiting.phase, "waiting");
  assert.equal(waiting.deadlineMs, 21_000);

  const full = newRoom();
  fill(full, 4, 1000);
  leave(full, "Walter", 3000);
  assert.equal(full.players.length, 3);
  assert.equal(full.phase, "countdown");
  assert.equal(full.deadlineMs, 11_000);
});

test("9b. a leave with two remaining in the countdown does not restart it when the survivors later start the match", () => {
  const target = newRoom();
  fill(target, 3, 1000);
  applyRoomDeadlines(21_000);
  leave(target, "Qasim", 22_000);
  assert.deepEqual(applyRoomDeadlines(30_999), []);
  assert.deepEqual(applyRoomDeadlines(31_000), [target]);
  assert.equal(target.phase, "playing");
  assert.equal(target.players.length, 2);
});

test("10. dropping below two cancels the timer and returns to waiting", () => {
  const countdown = newRoom();
  fill(countdown, 2, 1000);
  applyRoomDeadlines(21_000);
  assert.equal(countdown.phase, "countdown");
  leave(countdown, "Hussain", 24_000);
  assert.equal(countdown.players.length, 1);
  assert.equal(countdown.phase, "waiting");
  assert.equal(countdown.deadlineMs, null);

  // A wait is cancelled the same way, and so is a countdown that loses three at once.
  const waiting = newRoom();
  fill(waiting, 2, 1000);
  leave(waiting, "Bader", 5000);
  assert.equal(waiting.phase, "waiting");
  assert.equal(waiting.deadlineMs, null);

  const full = newRoom();
  fill(full, 4, 1000);
  assert.equal(full.phase, "countdown");
  leave(full, "Hussain", 2000);
  leave(full, "Qasim", 3000);
  assert.equal(full.phase, "countdown"); // two remain
  leave(full, "Walter", 4000);
  assert.equal(full.phase, "waiting");
  assert.equal(full.deadlineMs, null);
});

test("11. a later second player starts a fresh 20,000 ms wait; the old timer never resumes", () => {
  const target = newRoom();
  fill(target, 2, 1000);
  applyRoomDeadlines(21_000); // countdown to 31,000
  leave(target, "Hussain", 26_000); // cancelled
  // Time passes beyond both old deadlines while one player waits.
  assert.deepEqual(applyRoomDeadlines(31_000), []);
  assert.deepEqual(applyRoomDeadlines(49_999), []);
  assert.equal(target.deadlineMs, null);
  join(target, "Qasim", 50_000);
  assert.equal(target.phase, "waiting");
  assert.equal(target.deadlineMs, 70_000);
  assert.deepEqual(applyRoomDeadlines(69_999), []);
  assert.deepEqual(applyRoomDeadlines(70_000), [target]);
  assert.equal(target.phase, "countdown");
  assert.equal(target.deadlineMs, 80_000);
});

test("12. the countdown deadline starts the match and closes admission", () => {
  const target = newRoom();
  fill(target, 2, 1000);
  applyRoomDeadlines(21_000);
  assert.deepEqual(applyRoomDeadlines(30_999), []);
  assert.equal(target.phase, "countdown");
  assert.equal(matchStarts(applyRoomDeadlines(31_000), target), 1);
  assert.equal(target.phase, "playing");
  assert.equal(target.deadlineMs, null);
  // The match has the current two players; nobody enters it afterwards.
  assert.equal(target.players.length, 2);
  assert.throws(() => join(target, "Qasim", 31_000), refused("ROOM_CLOSED"));
  assert.throws(() => join(target, "Qasim", 60_000), refused("ROOM_CLOSED"));
  assert.equal(target.players.length, 2);
});

test("12b. one delayed pass catches a room all the way up to a single match start", () => {
  const target = newRoom();
  fill(target, 3, 1000);
  assert.equal(matchStarts(applyRoomDeadlines(500_000), target), 1);
  assert.equal(target.phase, "playing");
  assert.equal(target.deadlineMs, null);
});

test("13. processing the same due time again starts no second match", () => {
  const target = newRoom();
  fill(target, 4, 1000);
  assert.equal(target.deadlineMs, 11_000);
  let starts = 0;
  for (const nowMs of [11_000, 11_000, 11_001, 12_000, 99_000])
    starts += matchStarts(applyRoomDeadlines(nowMs), target);
  assert.equal(starts, 1);
  assert.equal(target.phase, "playing");
  assert.equal(target.deadlineMs, null);
  assert.equal(target.players.length, 4);
});

test("13b. a departure after the match started does not reopen a timer", () => {
  const target = newRoom();
  fill(target, 3, 1000);
  applyRoomDeadlines(31_000);
  assert.equal(target.phase, "playing");
  leave(target, "Qasim", 32_000);
  leave(target, "Hussain", 33_000);
  assert.equal(target.phase, "playing"); // active departures follow section 5, not the lobby timer
  assert.equal(target.deadlineMs, null);
  assert.deepEqual(applyRoomDeadlines(1_000_000), []);
});

test("14. a stale callback for a cancelled countdown cannot start a match", () => {
  const target = newRoom();
  fill(target, 2, 1000);
  applyRoomDeadlines(21_000);
  const staleDeadline = target.deadlineMs!;
  assert.equal(staleDeadline, 31_000);
  leave(target, "Hussain", 25_000); // countdown cancelled
  // The callback scheduled for the old deadline fires, once and repeatedly, late and very late.
  for (const nowMs of [staleDeadline, staleDeadline, staleDeadline + 1, 10_000_000]) {
    assert.deepEqual(applyRoomDeadlines(nowMs), []);
    assert.equal(target.phase, "waiting");
    assert.equal(target.deadlineMs, null);
  }
  // A fresh pair is governed only by its own fresh deadline, not the stale one.
  join(target, "Qasim", 40_000_000);
  assert.equal(target.deadlineMs, 40_020_000);
  assert.deepEqual(applyRoomDeadlines(staleDeadline), []);
  assert.equal(target.phase, "waiting");
});

test("14b. a stale callback cannot revive an emptied or deleted room", () => {
  const emptied = newRoom();
  fill(emptied, 2, 1000);
  applyRoomDeadlines(21_000);
  departPlayer(playerId(emptied, "Bader"), 22_000);
  departPlayer(playerId(emptied, "Hussain"), 23_000);
  assert.equal(getRoom(emptied.id), undefined); // empty waiting/countdown rooms are deleted
  assert.deepEqual(applyRoomDeadlines(31_000), []);
  assert.deepEqual(applyRoomDeadlines(1_000_000), []);
  assert.equal(emptied.phase, "waiting");
  assert.equal(emptied.deadlineMs, null);
  assert.deepEqual(emptied.players, []);

  const deleted = newRoom();
  fill(deleted, 2, 1000);
  deleteRoom(deleted.id);
  assert.deepEqual(applyRoomDeadlines(21_000), []);
  assert.equal(deleted.phase, "waiting"); // the discarded object was never advanced
});

test("15. a fifth admission attempt never enters the full room or moves its deadline", () => {
  const target = newRoom();
  fill(target, 4, 1000);
  assert.equal(target.phase, "countdown");
  assert.equal(target.deadlineMs, 11_000);
  const before = JSON.stringify(target);

  assert.throws(() => join(target, "Jesse", 5000), refused("ROOM_FULL"));
  assert.throws(
    () => admitLobby({ id: "fifth-code", nickname: "Jesse" }, { kind: "code", code: target.code }, 6000, () => `c4-extra-${++sequence}`),
    refused("ROOM_FULL"),
  );
  assert.equal(JSON.stringify(target), before);

  // Quick play routes the fifth player to another lobby, leaving this one untouched.
  const quick = admitLobby({ id: "fifth-quick", nickname: "Jesse" }, { kind: "quick" }, 7000, () => {
    const id = `c4-room-${++sequence}`;
    created.add(id);
    return id;
  });
  assert.notEqual(quick.room, target);
  assert.equal(quick.room.players.length, 1);
  assert.equal(quick.room.deadlineMs, null);
  assert.equal(JSON.stringify(target), before);
  assert.equal(target.players.length, 4);
});

test("a join and a due deadline at the same instant resolve the deadline first", () => {
  // Two players, wait expires at 21,000. A join at exactly 21,000 is a countdown
  // join (preserving 31,000); a join at exactly the countdown deadline is closed.
  const target = newRoom();
  fill(target, 2, 1000);
  join(target, "Qasim", 21_000);
  assert.equal(target.deadlineMs, 31_000);
  assert.throws(() => join(target, "Walter", 31_000), refused("ROOM_CLOSED"));
  assert.equal(target.phase, "playing");
  assert.equal(target.players.length, 3);
});
