import assert from "node:assert/strict";
import test from "node:test";
import { createAuthoritativeDelivery } from "../../src/server/authoritative-delivery.js";
import { createRuleInputQueue, createRuleSession, type RulePort } from "../../src/server/rule-session.js";
import { addPlayer, createRoom, deleteRoom, getRoom } from "../../src/server/rooms.js";
import type { Connection } from "../../src/server/connections.js";
import { authorityState, fixtureCodec, type FixtureState, type FixtureTransition } from "../fixtures/authority.js";
import { readAuthorityFrame } from "../../src/shared/protocol/authority.js";

const ids = ["11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222"];
const roomId = "room_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const matchId = "match_bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
function fixture(t: import("node:test").TestContext, maxFrameBytes = 100_000) {
  const room = createRoom(roomId); ids.forEach((id, i) => addPlayer(roomId, { id, nickname: `Player ${i}` }, 0)); room.phase = "playing";
  const sent = ids.map(() => [] as string[]);
  const connections = new Map(ids.map((id, i) => [id, { playerId: id, socket: { readyState: 1, send: (text: string) => sent[i]!.push(text) } } as unknown as Connection]));
  let stopped = 0;
  const delivery = createAuthoritativeDelivery({ roomId, matchId, rulesVersion: "fixture-only-1", codec: fixtureCodec, connections,
    nowMs: () => 1000, maxFrameBytes, maxTransitionsPerStep: 32, stopSimulation: () => { stopped++; } });
  t.after(() => { delivery.dispose(); deleteRoom(roomId); });
  return { room, delivery, sent, connections, stopped: () => stopped, state: authorityState(room.players) };
}
test("full rule snapshots carry bombs/flames/blocks/lives/pickups and preserve a same-step bomb's ordered transitions", t => {
  const f = fixture(t); f.delivery.start({ tick: 0, matchTimeMs: 0, state: f.state, outcome: null });
  f.delivery.completeStep({ tick: 1, matchTimeMs: 1000 / 60, state: f.state, outcome: null, transitions: [], important: false });
  assert.equal(f.sent[0]!.length, 1);
  const changed = structuredClone(f.state);
  changed.blocks = []; changed.players[ids[1]!]!.lives = 2;
  changed.bombs = [{ id: "bomb_2", ownerPlayerId: ids[0]!, x: 3, y: 3, detonateAtMs: 3030 }];
  changed.flames = [{ id: "flame_1", x: 5, y: 5, endsAtMs: 550 }];
  changed.pickups = [{ id: "pickup_1", kind: "speed", x: 5, y: 5 }];
  const transitions: FixtureTransition[] = [
    { kind: "bomb:placed", id: "bomb_1", atMatchTimeMs: 20 }, { kind: "bomb:exploded", id: "bomb_1", atMatchTimeMs: 25 },
    { kind: "block:destroyed", id: "5,5", atMatchTimeMs: 25 }, { kind: "life:changed", id: ids[1]!, atMatchTimeMs: 25 },
    { kind: "pickup:spawned", id: "pickup_1", atMatchTimeMs: 30 },
  ];
  f.delivery.completeStep({ tick: 2, matchTimeMs: 2000 / 60, state: changed, outcome: null, transitions, important: true });
  assert.deepEqual(f.sent[0], f.sent[1]);
  const frame = JSON.parse(f.sent[0]![1]!);
  assert.deepEqual(frame.payload.state, changed); assert.deepEqual(frame.payload.transitions, transitions);
  assert.equal(frame.seq, 1); assert.equal(frame.tick, 2);
  // Next routine snapshot is still tick 3, with no duplicated effects.
  f.delivery.completeStep({ tick: 3, matchTimeMs: 50, state: changed, outcome: null, transitions: [], important: false });
  assert.deepEqual(JSON.parse(f.sent[0]![2]!).payload.transitions, []);
});
test("one final publication freezes the outcome/time, stops the driver, starts results lifetime and rejects later steps", t => {
  const f = fixture(t); f.delivery.start({ tick: 0, matchTimeMs: 0, state: f.state, outcome: null });
  const outcome = { kind: "draw" as const, winnerPlayerId: null, reason: "no_survivors" };
  for (const player of Object.values(f.state.players)) { player.lives = 0; player.eliminated = true; }
  // Scripted same-step rule outcome, not a transport-computed result.
  f.delivery.completeStep({ tick: 1, matchTimeMs: 1000 / 60, state: f.state, outcome, transitions: [], important: true });
  const frames = f.sent[0]!.map(s => JSON.parse(s));
  assert.deepEqual(frames.map(f => f.type), ["game:start", "game:end", "room:update"]);
  assert.equal(frames[1].seq, 1); assert.deepEqual(frames[1].payload.outcome, outcome);
  assert.equal(getRoom(roomId)?.phase, "finished"); assert.equal(f.stopped(), 1);
  assert.throws(() => f.delivery.completeStep({ tick: 2, matchTimeMs: 2000 / 60, state: f.state, outcome, transitions: [], important: true }));
  assert.equal(f.delivery.resend(ids[0]!), true);
  assert.deepEqual(JSON.parse(f.sent[0]!.at(-1)!), frames[1]);
});
test("malformed rule frames, changed rosters, skipped steps and oversize frames do not advance publication", t => {
  const f = fixture(t); f.delivery.start({ tick: 0, matchTimeMs: 0, state: f.state, outcome: null });
  const bad = structuredClone(f.state); bad.players[ids[0]!]!.lives = 99;
  for (const step of [
    { tick: 2, matchTimeMs: 2000 / 60, state: f.state, outcome: null, transitions: [], important: false },
    { tick: 1, matchTimeMs: 1000 / 60, state: bad, outcome: null, transitions: [], important: false },
  ]) assert.throws(() => f.delivery.completeStep(step));
  assert.equal(f.sent[0]!.length, 1);
  const foreignWinner = { kind: "winner" as const, winnerPlayerId: "33333333-3333-4333-8333-333333333333", reason: "fixture" };
  assert.throws(() => f.delivery.completeStep({ tick: 1, matchTimeMs: 1000 / 60, state: f.state, outcome: foreignWinner, transitions: [], important: true }));
  const raw = JSON.parse(f.sent[0]![0]!); raw.payload.state.players[ids[0]!].x = NaN;
  assert.equal(readAuthorityFrame(raw, fixtureCodec), undefined);
  const small = createAuthoritativeDelivery({ roomId, matchId, rulesVersion: "fixture", connections: f.connections, codec: fixtureCodec, nowMs: () => 0,
    maxFrameBytes: 16, maxTransitionsPerStep: 1, stopSimulation() {} });
  assert.throws(() => small.start({ tick: 0, matchTimeMs: 0, state: f.state, outcome: null }), /budget/);
  small.dispose();
});
test("approved rule function port receives supplied intervals and normalized connection identities, with bounded queues", t => {
  const f = fixture(t); const first = f.connections.get(ids[0]!)!;
  const queue = createRuleInputQueue({ roomId, connections: f.connections, capacity: 2, playerIds: ids });
  assert.equal(queue.intention({ ...first }, { kind: "bomb", requestId: "req_1" }, 0), false);
  assert.equal(queue.intention(first, { kind: "bomb", requestId: "req_1" }, 5), true);
  assert.equal(queue.take({ startMs: 0, endMs: 1000 / 60 }).length, 0);
  assert.equal(queue.intention(first, { kind: "move", requestId: "req_2", inputSeq: 1, direction: "right" }, 5), true);
  assert.equal(queue.intention(first, { kind: "bomb", requestId: "req_3" }, 5), false);
  assert.equal(queue.departure(ids[0]!, 7), true); assert.equal(queue.departure(ids[0]!, 7), false);
  const due = queue.take({ startMs: 20, endMs: 20 + 1000 / 60 });
  assert.deepEqual(due.map(i => i.kind), ["departure"]);
  assert.equal(queue.intention(first, { kind: "bomb", requestId: "req_4" }, 8), false);
  type Script = { tick: number; state: FixtureState };
  const port: RulePort<FixtureState, Script, FixtureState, FixtureTransition, string> = {
    createMatch: state => ({ tick: 0, state }),
    stepMatch(state, input) { assert.equal(input.tick, state.tick + 1); return { state: { ...state, tick: input.tick }, inputResults: input.inputs.map(i => i.playerId), transitions: [], important: false }; },
    getMatchSnapshot: state => ({ tick: state.tick, matchTimeMs: state.tick * 1000 / 60, state: state.state, outcome: null }),
  };
  const session = createRuleSession({ port, creation: f.state, delivery: f.delivery });
  assert.deepEqual(session.step({ tick: 1, interval: { startMs: 0, endMs: 1000 / 60 }, serverTimeMs: 100, inputs: due }), [ids[0]!]);
  assert.throws(() => session.step({ tick: 3, interval: { startMs: 0, endMs: 1000 / 60 }, serverTimeMs: 100, inputs: [] }));
  f.room.phase = "finished";
  assert.equal(queue.intention(f.connections.get(ids[1]!)!, { kind: "bomb", requestId: "req_10" }, 100), false);
  queue.dispose(); session.dispose(); assert.equal(queue.size, 0);
});
