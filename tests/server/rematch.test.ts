import assert from "node:assert/strict";
import test from "node:test";
import {
  addPlayer,
  applyRoomDeadlines,
  createRoom,
  deleteEmptyRoom,
  deleteRoom,
  departPlayer,
  findAvailableRoom,
  finishRoom,
  getRoom,
  getRoomByPlayer,
  joinRematch,
  removePlayer,
} from "../../src/server/rooms.js";
import type { Player, Room } from "../../src/shared/types.js";

const endedAt = 1000;
const deadline = endedAt + 60_000;
const bader: Player = { id: "bader", nickname: "Bader" };
const qasim: Player = { id: "qasim", nickname: "Qasim" };
const hussain: Player = { id: "hussain", nickname: "Hussain" };
const createdIds = new Set<string>();

function room(id: string): Room {
  createdIds.add(id);
  return createRoom(id);
}

function finished(players = [bader, qasim, hussain]): Room {
  const source = room("results");
  for (const player of players) addPlayer(source.id, player, endedAt);
  source.phase = "playing";
  finishRoom(source.id, endedAt);
  return source;
}

let allocations = 0;
function returnPlayer(playerId: string, nowMs = endedAt): Room {
  return joinRematch(playerId, nowMs, () => {
    const id = `rematch-${++allocations}`;
    createdIds.add(id);
    return id;
  });
}

test.afterEach(() => {
  for (const id of createdIds) deleteRoom(id);
  createdIds.clear();
  allocations = 0;
  assert.equal(findAvailableRoom(), undefined);
});

test("membership owns the normalized name and departure releases it in that room", () => {
  const waiting = room("waiting");
  const draft = { ...bader, nickname: " Bader\u00a0  A " };
  addPlayer(waiting.id, draft);
  draft.nickname = "Changed externally";
  assert.equal(waiting.players[0]?.nickname, "Bader A");
  assert.throws(
    () => addPlayer(waiting.id, { ...qasim, nickname: "bader a" }),
    /nickname is already in use/,
  );
  addPlayer(waiting.id, hussain);
  removePlayer(waiting.id, bader.id);
  addPlayer(waiting.id, { ...qasim, nickname: "BADER A" });
  assert.equal(getRoomByPlayer(bader.id), undefined);
  assert.equal(waiting.players.length, 2);
});

test("claims are room-local and deletion leaves no claim for a reused room ID", () => {
  const first = room("first");
  const second = room("second");
  addPlayer(first.id, bader);
  addPlayer(second.id, { ...qasim, nickname: "Bader" });
  deleteRoom(first.id);
  addPlayer(room(first.id).id, { ...hussain, nickname: "bader" });
  assert.equal(getRoomByPlayer(bader.id), undefined);
  assert.equal(second.players[0]?.nickname, "Bader");
});

test("results membership retains names and rematch protects the pending accepted roster", () => {
  const source = finished();
  const destination = returnPlayer(qasim.id);
  assert.deepEqual(source.players, [bader, hussain]);
  assert.equal(findAvailableRoom(endedAt), destination); // One unreserved seat.
  for (const nickname of ["Bader", "bader", " BADER\u00a0 "]) {
    assert.throws(
      () => addPlayer(destination.id, { id: "newcomer", nickname }, endedAt),
      /nickname is already in use/,
    );
  }
  assert.equal(getRoomByPlayer("newcomer"), undefined);
  assert.equal(getRoomByPlayer(bader.id), source);
  assert.deepEqual(destination.players, [qasim]);
  // Reservation compares using the same NFC policy as ordinary membership.
  removePlayer(source.id, hussain.id);
  addPlayer(destination.id, { ...hussain, nickname: "José" }, endedAt);
  assert.throws(
    () => addPlayer(destination.id, { id: "different", nickname: "Jose\u0301" }, endedAt),
    /nickname is already in use/,
  );
});

test("return atomically moves the accepted nickname and repeated returns allocate nothing", () => {
  const source = finished();
  const destination = returnPlayer(qasim.id);
  assert.equal(returnPlayer(bader.id), destination);
  assert.equal(returnPlayer(bader.id), destination);
  assert.equal(allocations, 1);
  assert.deepEqual(destination.players, [qasim, bader]);
  assert.deepEqual(source.players, [hussain]);
  assert.equal(getRoomByPlayer(bader.id), destination);
  assert.throws(() => addPlayer(source.id, bader, endedAt), /Player already exists/);
  assert.throws(() => addPlayer(room("other").id, bader, endedAt), /Player already exists/);
  // A stale old-room removal cannot release the moved membership/name.
  removePlayer(source.id, bader.id);
  assert.throws(
    () => addPlayer(destination.id, { id: "newcomer", nickname: "bader" }, endedAt),
    /nickname is already in use/,
  );
});

test("reserved seats cannot be filled by ordinary arrivals even with distinct names", () => {
  finished([bader, qasim, hussain, { id: "fourth", nickname: "Fourth" }]);
  const destination = returnPlayer(qasim.id);
  assert.equal(findAvailableRoom(endedAt), undefined);
  assert.throws(
    () => addPlayer(destination.id, { id: "outsider", nickname: "Outsider" }, endedAt),
    /Room is full/,
  );
  for (const id of [bader.id, hussain.id, "fourth"]) returnPlayer(id);
  assert.equal(destination.players.length, 4);
  assert.equal(getRoom("results"), undefined);
});

test("nickname text alone never authorizes a reserved return", () => {
  finished();
  const destination = returnPlayer(qasim.id);
  assert.throws(() => returnPlayer("new-bader-connection"), /not eligible/);
  assert.throws(
    () => addPlayer(destination.id, { id: "new-bader-connection", nickname: "Bader" }, endedAt),
    /nickname is already in use/,
  );
  assert.equal(getRoomByPlayer("new-bader-connection"), undefined);
  assert.equal(allocations, 1);
});

test("pending rematch names use shared NFC, case and Unicode-space comparison", () => {
  finished([{ ...bader, nickname: "José" }, { ...qasim, nickname: "Bader A" }, hussain]);
  const destination = returnPlayer(hussain.id);
  for (const nickname of ["Jose\u0301", " JOSÉ ", " bader\u00a0  A "]) {
    assert.throws(
      () => addPlayer(destination.id, { id: "outsider", nickname }, endedAt),
      /nickname is already in use/,
    );
  }
  returnPlayer(bader.id);
  assert.equal(destination.players[1]?.nickname, "José");
});

test("Leave/detected departure releases both the results claim and unused reservation", () => {
  finished();
  const destination = returnPlayer(qasim.id);
  departPlayer(bader.id);
  departPlayer(bader.id); // Idempotent close after Leave.
  addPlayer(destination.id, { id: "new-bader", nickname: "Bader" }, endedAt);
  assert.throws(() => returnPlayer(bader.id), /not eligible/);
  assert.equal(getRoomByPlayer(bader.id), undefined);
  assert.equal(destination.players.length, 2);
});

test("expiry is strict at 60 seconds, releases unused names and retains member claims", () => {
  const source = finished();
  const destination = returnPlayer(qasim.id);
  // Duplicate final-state delivery cannot extend the window.
  finishRoom(source.id, endedAt + 500);
  assert.throws(
    () => addPlayer(destination.id, { id: "new-bader", nickname: "Bader" }, deadline - 1),
    /nickname is already in use/,
  );
  addPlayer(destination.id, { id: "new-bader", nickname: "Bader" }, deadline);
  assert.equal(getRoom(source.id), undefined);
  assert.equal(getRoomByPlayer(bader.id), undefined);
  assert.throws(
    () => addPlayer(destination.id, { id: "new-qasim", nickname: "Qasim" }, deadline),
    /nickname is already in use/,
  );
  assert.throws(() => returnPlayer(bader.id, deadline), /nickname is already in use/);
  assert.deepEqual(destination.players.map((p) => p.id), [qasim.id, "new-bader"]);
});

test("expired results without a destination are cleaned and hold no eligibility", () => {
  finished();
  applyRoomDeadlines(deadline);
  applyRoomDeadlines(deadline);
  assert.equal(getRoom("results"), undefined);
  assert.throws(() => returnPlayer(bader.id, deadline), /not eligible/);
  addPlayer(room("results").id, { id: "new-bader", nickname: "Bader" }, deadline);
});

test("processed expiry cannot revive reservations through legacy untimed room calls", () => {
  finished();
  const destination = returnPlayer(qasim.id);
  applyRoomDeadlines(deadline);
  addPlayer(destination.id, { id: "new-bader", nickname: "Bader" });
  assert.equal(destination.players.length, 2);
});

test("late healthy return retains accepted name without restoring a reservation", () => {
  finished();
  const destination = returnPlayer(qasim.id);
  applyRoomDeadlines(deadline);
  assert.equal(getRoomByPlayer(bader.id), undefined);
  assert.equal(returnPlayer(bader.id, deadline + 1), destination);
  assert.equal(destination.players[1]?.nickname, "Bader");
  assert.equal(returnPlayer(bader.id, deadline + 2), destination);
});

test("close/Leave after results expiry removes the bounded late-return eligibility", () => {
  finished();
  const destination = returnPlayer(qasim.id);
  applyRoomDeadlines(deadline);
  assert.equal(departPlayer(bader.id), undefined);
  assert.throws(() => returnPlayer(bader.id, deadline), /not eligible/);
  addPlayer(destination.id, { id: "new-bader", nickname: "Bader" }, deadline);
});

test("failed allocation and closed-destination admission preserve old membership and claims", () => {
  const source = finished();
  assert.throws(
    () => joinRematch(bader.id, endedAt, () => source.id),
    /Room already exists/,
  );
  assert.deepEqual(source.players, [bader, qasim, hussain]);
  const destination = returnPlayer(qasim.id);
  destination.phase = "playing";
  assert.throws(() => returnPlayer(bader.id), /not accepting players/);
  assert.equal(getRoomByPlayer(bader.id), source);
  assert.deepEqual(source.players, [bader, hussain]);
  destination.phase = "waiting";
  assert.throws(
    () => addPlayer(destination.id, { id: "new-bader", nickname: "Bader" }, endedAt),
    /nickname is already in use/,
  );
  returnPlayer(bader.id);
});

test("destination cleanup drops its protections/reference and can recreate only for eligible results", () => {
  finished();
  const first = returnPlayer(qasim.id);
  departPlayer(qasim.id); // Empty rematch is removed, source still has returnees.
  assert.equal(getRoom(first.id), undefined);
  const second = returnPlayer(bader.id);
  assert.notEqual(second.id, first.id);
  assert.equal(allocations, 2);
  assert.throws(() => returnPlayer(qasim.id), /not eligible/);
  addPlayer(room(first.id).id, { id: "unrelated", nickname: "Hussain" }, endedAt);
  assert.throws(
    () => addPlayer(second.id, { id: "imposter", nickname: "Hussain" }, endedAt),
    /nickname is already in use/,
  );
  deleteRoom("results");
  addPlayer(second.id, { id: "imposter", nickname: "Hussain" }, endedAt);
});

test("destination deletion after results expiry cannot leave an orphan claim or return reference", () => {
  finished();
  const destination = returnPlayer(qasim.id);
  applyRoomDeadlines(deadline);
  deleteRoom(destination.id);
  assert.throws(() => returnPlayer(bader.id, deadline), /not eligible/);
  addPlayer(room(destination.id).id, { id: "new-bader", nickname: "Bader" }, deadline);
  assert.equal(getRoomByPlayer(qasim.id), undefined);
});

test("ordinary fresh admission after expiry abandons previous return eligibility", () => {
  finished();
  returnPlayer(qasim.id);
  const other = room("other");
  addPlayer(other.id, { ...bader, nickname: "New name" }, deadline);
  assert.throws(() => returnPlayer(bader.id, deadline), /not eligible/);
  assert.equal(getRoomByPlayer(bader.id), other);
  assert.equal(other.players.length, 1);
});

test("racing normalized claims have only one owner and racing returns share one destination", async () => {
  const waiting = room("waiting");
  const joins = await Promise.allSettled(
    [bader, qasim].map((p) => Promise.resolve().then(() =>
      addPlayer(waiting.id, { ...p, nickname: p.id === bader.id ? " BADER " : "bader" }),
    )),
  );
  assert.equal(joins.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal(waiting.players.length, 1);
  deleteRoom(waiting.id);
  finished([bader, qasim]);
  const returns = await Promise.all(
    [bader.id, qasim.id, bader.id].map((id) => Promise.resolve().then(() => returnPlayer(id))),
  );
  assert.equal(new Set(returns).size, 1);
  assert.equal(allocations, 1);
  assert.deepEqual(returns[0]?.players, [bader, qasim]);
  assert.equal(getRoom("results"), undefined);
});

test("empty finished/countdown cleanup releases membership claims without deleting active rooms", () => {
  const source = finished([bader, qasim]);
  departPlayer(bader.id);
  departPlayer(qasim.id);
  assert.equal(getRoom(source.id), undefined);
  assert.throws(() => returnPlayer(bader.id), /not eligible/);
  const countdown = room("countdown");
  countdown.phase = "countdown";
  deleteEmptyRoom(countdown.id);
  assert.equal(getRoom(countdown.id), undefined);
  const active = room("active");
  active.phase = "playing";
  deleteEmptyRoom(active.id);
  assert.equal(getRoom(active.id), active);
});

test("repeated matches move claims to each new room and release prior lifecycle records", () => {
  finished([bader, qasim]);
  const first = returnPlayer(bader.id);
  returnPlayer(qasim.id);
  first.phase = "playing";
  finishRoom(first.id, endedAt + 2000);
  const second = returnPlayer(qasim.id, endedAt + 2000);
  assert.notEqual(first.id, second.id);
  assert.throws(
    () => addPlayer(second.id, { id: "new-bader", nickname: "Bader" }, endedAt + 2000),
    /nickname is already in use/,
  );
  returnPlayer(bader.id, endedAt + 2000);
  assert.equal(getRoom(first.id), undefined);
  assert.equal(allocations, 2);
  assert.equal(getRoomByPlayer(bader.id), second);
  assert.equal(getRoomByPlayer(qasim.id), second);
  departPlayer(bader.id);
  addPlayer(second.id, { id: "new-bader", nickname: "Bader" }, endedAt + 2000);
});
