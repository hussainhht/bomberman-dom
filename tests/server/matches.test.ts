import assert from "node:assert/strict";
import test from "node:test";
import { WebSocket } from "ws";
import type { Connection } from "../../src/server/connections.js";
import { createMatchManager, MAX_STEPS_PER_ROOM_PER_PASS, PASS_WORK_BUDGET_MS } from "../../src/server/matches.js";
import { STEP_INTERVAL_MS } from "../../src/server/movement-match.js";
import { createPlayerMoveMessage, type GameStartMessage, type GameUpdateMessage } from "../../src/shared/protocol/game.js";
import type { Room } from "../../src/shared/types.js";

const ids = [
  "11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222",
  "33333333-3333-4333-8333-333333333333", "44444444-4444-4444-8444-444444444444",
];
const MATCH_A = "match_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const MATCH_B = "match_bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

function fakeConnection(playerId: string) {
  const sent: string[] = [];
  const socket = { readyState: WebSocket.OPEN, send: (text: string) => { sent.push(text); } };
  return { connection: Object.freeze({ playerId, socket }) as unknown as Connection, sent };
}
function room(id: string, members: [string, string][], phase: Room["phase"] = "playing"): Room {
  return {
    id, code: "KQMPTR", visibility: "public", mapId: "super_meth_lab", mapSize: 15, hostPlayerId: members[0]![0], deadlineMs: null,
    players: members.map(([playerId, nickname]) => ({ id: playerId, nickname })), phase,
  };
}
function fixture() {
  let now = 1000;
  const peers = new Map(ids.map(id => [id, fakeConnection(id)]));
  const connections = new Map([...peers].map(([id, peer]) => [id, peer.connection]));
  const matchIds = [MATCH_A, MATCH_B];
  const logs: string[] = [];
  const manager = createMatchManager({
    connections, nowMs: () => now, workMs: () => 0, autoSchedule: false,
    createMatchId: () => matchIds.shift()!, createSeed: () => 7, log: line => logs.push(line),
  });
  const roomA = room("room_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", [[ids[0]!, "Bader"], [ids[1]!, "Qasim"]]);
  const roomB = room("room_bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", [[ids[2]!, "Hussain"], [ids[3]!, "Fourth"]]);
  const messages = (id: string) => peers.get(id)!.sent.map(text => JSON.parse(text) as GameStartMessage | GameUpdateMessage);
  return {
    manager, roomA, roomB, messages, sent: (id: string) => peers.get(id)!.sent, logs,
    setNow: (value: number) => { now = value; },
  };
}

test("a room's match starts once, only for a playing 2-4 player room, and only its members receive game:start", () => {
  const { manager, roomA, roomB, messages } = fixture();
  manager.ensureStarted({ ...roomA, phase: "countdown" });
  manager.ensureStarted({ ...roomA, players: roomA.players.slice(0, 1) });
  assert.equal(manager.activeMatches, 0);
  manager.ensureStarted(roomA);
  manager.ensureStarted(roomA);
  assert.equal(manager.activeMatches, 1);
  for (const id of [ids[0]!, ids[1]!]) {
    assert.deepEqual(messages(id).map(m => [m.type, m.seq, (m as GameStartMessage).matchId]), [["game:start", 0, MATCH_A]]);
  }
  for (const id of [ids[2]!, ids[3]!]) assert.deepEqual(messages(id), []);
  manager.ensureStarted(roomB);
  assert.equal(manager.activeMatches, 2);
  assert.deepEqual(messages(ids[2]!).map(m => (m as GameStartMessage).matchId), [MATCH_B]);
  assert.deepEqual(messages(ids[0]!).length, 1);
  manager.dispose();
});

test("routine updates go to the moving player's room only, as the same serialized message", () => {
  const { manager, roomA, roomB, messages, sent, setNow } = fixture();
  manager.ensureStarted(roomA);
  manager.ensureStarted(roomB);
  assert.deepEqual(manager.submitMovement(ids[0]!, createPlayerMoveMessage(MATCH_A, 1, "right", "req_1"), 1000),
    { status: "accepted", inputSeq: 1 });
  for (let step = 1; step <= 6; step++) {
    setNow(1000 + step * STEP_INTERVAL_MS);
    manager.runPass();
  }
  const a = messages(ids[0]!).filter(m => m.type === "game:update");
  const b = messages(ids[1]!).filter(m => m.type === "game:update");
  assert.deepEqual(a.map(m => m.seq), [1, 2]);
  assert.deepEqual(sent(ids[0]!), sent(ids[1]!));
  const final = a.at(-1)!.payload.state.players;
  assert.ok(Math.abs(final[ids[0]!]!.x - 1.8) < 1e-6);
  assert.deepEqual(final, b.at(-1)!.payload.state.players);
  // Room B has its own match and sequence, and never sees Room A's players.
  for (const id of [ids[2]!, ids[3]!]) {
    const updates = messages(id).filter(m => m.type === "game:update");
    assert.deepEqual(updates.map(m => m.seq), [1, 2]);
    for (const update of updates) assert.deepEqual(Object.keys(update.payload.state.players), [ids[2]!, ids[3]!]);
    assert.ok(updates.every(update => (update as GameUpdateMessage).matchId === MATCH_B));
  }
  manager.dispose();
});

test("movement outside the sender's own match is ignored: no match, wrong match ID, other room's ID", () => {
  const { manager, roomA, roomB, setNow, messages } = fixture();
  const move = (id: string, matchId: string, seq: number) => manager.submitMovement(id, createPlayerMoveMessage(matchId, seq, "right", `req_${seq}`), 1000);
  assert.deepEqual(move(ids[0]!, MATCH_A, 1), { status: "ignored", reason: "no_match" });
  manager.ensureStarted(roomA);
  manager.ensureStarted(roomB);
  assert.deepEqual(move(ids[0]!, MATCH_B, 1), { status: "ignored", reason: "wrong_match" });
  assert.deepEqual(move(ids[2]!, MATCH_A, 1), { status: "ignored", reason: "wrong_match" });
  assert.deepEqual(move("99999999-9999-4999-8999-999999999999", MATCH_A, 1), { status: "ignored", reason: "no_match" });
  for (let step = 1; step <= 30; step++) { setNow(1000 + step * STEP_INTERVAL_MS); manager.runPass(); }
  for (const id of ids) {
    const last = messages(id).filter(m => m.type === "game:update").at(-1)!;
    const players = Object.values(last.payload.state.players);
    assert.ok(players.every(p => p.movement.acceptedInputSeq === 0 && p.movement.direction === "none"));
  }
  manager.dispose();
});

test("a pass runs at most five steps per room, then yields and continues from the retained backlog", () => {
  const { manager, roomA, setNow, messages } = fixture();
  manager.ensureStarted(roomA);
  setNow(1000 + 12 * STEP_INTERVAL_MS);
  manager.runPass();
  assert.equal(manager.matchForRoom(roomA.id)!.tick, MAX_STEPS_PER_ROOM_PER_PASS);
  manager.runPass();
  assert.equal(manager.matchForRoom(roomA.id)!.tick, 10);
  manager.runPass();
  assert.equal(manager.matchForRoom(roomA.id)!.tick, 12);
  assert.deepEqual(messages(ids[0]!).filter(m => m.type === "game:update").map(m => m.tick), [3, 6, 9, 12]);
  manager.dispose();
});

test("the shared work budget stops a pass between steps and no due step is lost", () => {
  let now = 1000;
  let work = 0;
  const peers = new Map(ids.map(id => [id, fakeConnection(id)]));
  const connections = new Map([...peers].map(([id, peer]) => [id, peer.connection]));
  const manager = createMatchManager({
    connections, nowMs: () => now,
    // Each look at the work clock costs 3 ms, so the 5 ms budget allows two steps.
    workMs: () => (work += 3), autoSchedule: false, createMatchId: () => MATCH_A, createSeed: () => 7,
  });
  const live = room("room_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", [[ids[0]!, "Bader"], [ids[1]!, "Qasim"]]);
  manager.ensureStarted(live);
  now = 1000 + 10 * STEP_INTERVAL_MS;
  manager.runPass();
  const first = manager.matchForRoom(live.id)!.tick;
  assert.ok(first > 0 && first < MAX_STEPS_PER_ROOM_PER_PASS, String(first));
  assert.ok(PASS_WORK_BUDGET_MS > 0);
  for (let pass = 0; pass < 10; pass++) manager.runPass();
  assert.equal(manager.matchForRoom(live.id)!.tick, 10);
  manager.dispose();
});

test("rooms take turns: one step per due room per round", () => {
  const { manager, roomA, roomB, setNow } = fixture();
  manager.ensureStarted(roomA);
  manager.ensureStarted(roomB);
  setNow(1000 + 3 * STEP_INTERVAL_MS);
  manager.runPass();
  assert.equal(manager.matchForRoom(roomA.id)!.tick, 3);
  assert.equal(manager.matchForRoom(roomB.id)!.tick, 3);
  manager.dispose();
});

test("departure stops that player's input and publication to them; the last one retires the match", () => {
  const { manager, roomA, setNow, messages, logs } = fixture();
  manager.ensureStarted(roomA);
  manager.submitMovement(ids[1]!, createPlayerMoveMessage(MATCH_A, 1, "left", "req_1"), 1000);
  setNow(1000 + 3 * STEP_INTERVAL_MS);
  manager.runPass();
  const before = messages(ids[1]!).length;
  manager.handleDeparture(ids[1]!);
  assert.equal(manager.matchForPlayer(ids[1]!), undefined);
  assert.equal(manager.activeMatches, 1);
  setNow(1000 + 9 * STEP_INTERVAL_MS);
  manager.runPass();
  manager.runPass();
  assert.equal(messages(ids[1]!).length, before, "a departed player receives nothing more");
  const last = messages(ids[0]!).filter(m => m.type === "game:update").at(-1)!;
  assert.equal(last.payload.state.players[ids[1]!]!.movement.direction, "none");
  assert.deepEqual(manager.submitMovement(ids[1]!, createPlayerMoveMessage(MATCH_A, 5, "left", "req_5"), 2000), { status: "ignored", reason: "no_match" });
  manager.handleDeparture(ids[0]!);
  assert.equal(manager.activeMatches, 0);
  assert.equal(manager.matchForRoom(roomA.id), undefined);
  assert.ok(logs.some(line => line.includes("started")) && logs.some(line => line.includes("ended")));
  manager.handleDeparture(ids[0]!);
  manager.dispose();
});

test("an automatic driver advances a match by itself and dispose stops every timer", { timeout: 5000 }, async t => {
  const peers = new Map(ids.map(id => [id, fakeConnection(id)]));
  const connections = new Map([...peers].map(([id, peer]) => [id, peer.connection]));
  const manager = createMatchManager({ connections, createMatchId: () => MATCH_A, createSeed: () => 7 });
  t.after(() => manager.dispose());
  manager.ensureStarted(room("room_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", [[ids[0]!, "Bader"], [ids[1]!, "Qasim"]]));
  const updates = () => peers.get(ids[0]!)!.sent.map(text => JSON.parse(text) as GameUpdateMessage).filter(m => m.type === "game:update");
  const deadline = performance.now() + 3000;
  while (updates().length < 3 && performance.now() < deadline) await new Promise(resolve => setTimeout(resolve, 20));
  assert.ok(updates().length >= 3, "the driver should publish routine updates without help");
  assert.deepEqual(updates().map(m => m.seq), updates().map((_, index) => index + 1));
  manager.dispose();
  const count = peers.get(ids[0]!)!.sent.length;
  await new Promise(resolve => setTimeout(resolve, 150));
  assert.equal(peers.get(ids[0]!)!.sent.length, count);
});

test("all four members of one room receive the same start, limit and logical time", () => {
  const { manager, messages, sent, setNow } = fixture();
  const full = room("room_cccccccc-cccc-4ccc-8ccc-cccccccccccc", ids.map((id, index) => [id, `Player${index + 1}`]));
  manager.ensureStarted(full);
  assert.equal(manager.activeMatches, 1);
  const starts = ids.map(id => sent(id)[0]!);
  assert.equal(new Set(starts).size, 1, "one serialized start for the whole room");
  const start = messages(ids[0]!)[0] as GameStartMessage;
  assert.deepEqual([start.type, start.seq, start.tick, start.matchTimeMs, start.payload.configuration], ["game:start", 0, 0, 0, { matchLimitMs: 300_000 }]);
  for (let step = 1; step <= 6; step++) { setNow(1000 + step * STEP_INTERVAL_MS); manager.runPass(); }
  const texts = ids.map(id => sent(id).slice(1));
  assert.equal(texts[0]!.length, 2);
  for (const list of texts) assert.deepEqual(list, texts[0], "identical routine publications for every member");
  const updates = messages(ids[0]!).filter((m): m is GameUpdateMessage => m.type === "game:update");
  assert.deepEqual(updates.map(m => [m.seq, m.tick]), [[1, 3], [2, 6]]);
  // Logical time is tick x 1,000/60 ms; the binary quotient is not an exact decimal.
  for (const update of updates) assert.ok(Math.abs(update.matchTimeMs - update.tick * STEP_INTERVAL_MS) < 1e-9);
  assert.ok(Math.abs(updates[1]!.matchTimeMs - 100) < 1e-9);
  manager.dispose();
});

test("a later match for the same players is a new match: new ID, sequence 0, time 0, limit again, cadence from tick 3", () => {
  const { manager, roomA, setNow, messages, sent } = fixture();
  manager.ensureStarted(roomA);
  manager.submitMovement(ids[0]!, createPlayerMoveMessage(MATCH_A, 1, "right", "req_1"), 1000);
  for (let step = 1; step <= 30; step++) { setNow(1000 + step * STEP_INTERVAL_MS); manager.runPass(); }
  const first = messages(ids[0]!).filter((m): m is GameUpdateMessage => m.type === "game:update");
  assert.deepEqual([first.length, first.at(-1)!.seq, first.at(-1)!.tick], [10, 10, 30]);
  assert.ok(Math.abs(first.at(-1)!.matchTimeMs - 500) < 1e-9);
  const framesBefore = sent(ids[0]!).length;
  manager.handleDeparture(ids[0]!);
  manager.handleDeparture(ids[1]!);
  assert.equal(manager.activeMatches, 0);

  // Rematch admission (C7) creates a new room; the manager sees only another playing room.
  const rematchRoom = room("room_dddddddd-dddd-4ddd-8ddd-dddddddddddd", [[ids[0]!, "Bader"], [ids[1]!, "Qasim"]]);
  setNow(1000 + 400 * STEP_INTERVAL_MS);
  manager.ensureStarted(rematchRoom);
  const secondFrames = sent(ids[0]!).slice(framesBefore);
  const second = JSON.parse(secondFrames[0]!) as GameStartMessage;
  assert.deepEqual([second.type, second.matchId, second.roomId, second.seq, second.tick, second.matchTimeMs], ["game:start", MATCH_B, rematchRoom.id, 0, 0, 0]);
  assert.deepEqual(second.payload.configuration, { matchLimitMs: 300_000 });
  assert.equal(manager.matchForRoom(roomA.id), undefined);
  // The old match number can no longer move anyone; the new one can.
  assert.deepEqual(manager.submitMovement(ids[0]!, createPlayerMoveMessage(MATCH_A, 2, "right", "req_2"), 2000), { status: "ignored", reason: "wrong_match" });
  assert.equal(manager.submitMovement(ids[0]!, createPlayerMoveMessage(MATCH_B, 1, "right", "req_3"), 2000).status, "accepted");
  for (let step = 1; step <= 6; step++) { setNow(1000 + (400 + step) * STEP_INTERVAL_MS); manager.runPass(); }
  const next = sent(ids[0]!).slice(framesBefore + 1).map(text => JSON.parse(text) as GameUpdateMessage);
  assert.deepEqual(next.map(m => [m.matchId, m.seq, m.tick]), [[MATCH_B, 1, 3], [MATCH_B, 2, 6]]);
  assert.ok(Math.abs(next[0]!.matchTimeMs - 50) < 1e-9, "match time restarted from zero, not from the earlier 500 ms");
  // Nothing from the first match is republished into the second.
  assert.ok(!secondFrames.some(text => text.includes(MATCH_A)));
  manager.dispose();
});
