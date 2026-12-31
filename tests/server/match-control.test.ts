import assert from "node:assert/strict";
import test from "node:test";
import type { WebSocket } from "ws";
import { MatchInputs } from "../../src/server/match-inputs.js";
import { MatchPause, PAUSE_DEFAULTS } from "../../src/server/match-pause.js";
import { PauseReplies } from "../../src/server/pause-replies.js";
import type { PauseRequest } from "../../src/shared/protocol/pause.js";

const context = {
  protocolVersion: 1, roomId: "room_00000000-0000-4000-8000-000000000001", matchId: "match_00000000-0000-4000-8000-000000000001",
} as const;
const ask = (id = 1): PauseRequest => ({ ...context, requestId: `req_${id}`, type: "game:pause-request", payload: {} });
const vote = (voteId: number, accept = true): PauseRequest => ({ ...context, requestId: "req_9", type: "game:pause-vote", payload: { voteId, accept } });
const resume = (voteId: number): PauseRequest => ({ ...context, requestId: "req_9", type: "game:resume-request", payload: { voteId } });

function table(...names: string[]) {
  const calls: string[] = [];
  let voters = names.map(nickname => ({ id: nickname.toLowerCase(), nickname }));
  const pause: MatchPause = new MatchPause(PAUSE_DEFAULTS, {
    voters: () => voters,
    mayReturn: () => true,
    publish: now => { calls.push(`${pause.state.phase}@${now}#${pause.revision}`); },
    stopInputs: () => { calls.push("stop inputs"); },
    publishFrozen: () => { calls.push("frozen position"); },
    restartClock: now => { calls.push(`clock@${now}`); },
  });
  return { pause, calls, seat(...ids: string[]) { voters = voters.filter(({ id }) => ids.includes(id)); } };
}

test("a pause stops inputs before it is announced and restarts the clock before play goes on", () => {
  const { pause, calls } = table("Ann", "Bo");
  assert.equal(pause.deadlineMs, Infinity);
  assert.deepEqual(pause.apply("ann", ask(), 100), { status: "accepted", data: { voteId: 1 } });
  assert.equal(pause.frozen, false);
  assert.equal(pause.apply("bo", vote(1), 200).status, "accepted");
  assert.equal(pause.frozen, true);
  assert.equal(pause.deadlineMs, 60_200);
  assert.equal(pause.apply("bo", resume(1), 300).status, "accepted");
  pause.advance(3_299);
  pause.advance(3_300);
  assert.deepEqual(calls, ["voting@100#1", "stop inputs", "paused@200#2", "frozen position", "resuming@300#3", "clock@3300", "running@3300#4"]);
});

test("one voter pauses at once, a refusal ends the vote, and asking again has to wait", () => {
  const alone = table("Ann");
  alone.pause.apply("ann", ask(), 0);
  assert.deepEqual(alone.calls, ["stop inputs", "paused@0#1", "frozen position"]);

  const { pause } = table("Ann", "Bo", "Cy");
  pause.apply("ann", ask(), 0);
  pause.apply("bo", vote(1, false), 1);
  assert.deepEqual(pause.state, { phase: "running", reason: "declined" });
  const again = pause.apply("ann", ask(), 29_999);
  assert.ok(again.status === "rejected" && again.code === "PAUSE_COOLDOWN");
  assert.equal(pause.apply("ann", ask(), 30_000).status, "accepted");
  assert.equal(pause.apply("nobody", ask(), 30_000).status, "rejected");
});

test("a vote ends when someone leaves or time runs out; a pause goes on for those who stay", () => {
  const { pause, seat } = table("Ann", "Bo", "Cy");
  pause.apply("ann", ask(), 0);
  const late = pause.apply("bo", vote(1), 15_000); // Nothing else has noticed the deadline yet.
  assert.ok(late.status === "rejected" && late.code === "PAUSE_VOTE_INACTIVE");
  assert.deepEqual(pause.state, { phase: "running", reason: "expired" });
  pause.apply("bo", ask(), 15_000);
  seat("ann", "bo");
  pause.rosterChanged(15_001);
  assert.deepEqual(pause.state, { phase: "running", reason: "roster_changed" });
  pause.apply("ann", ask(), 40_000);
  pause.apply("bo", vote(3), 40_000);
  seat("bo");
  pause.rosterChanged(40_001);
  assert.ok(pause.state.phase === "paused");
  assert.deepEqual(pause.state.eligiblePlayerIds, ["bo"]);
});

test("a repeated pause request acts once and keeps its answer for 30 seconds", () => {
  const replies = new PauseReplies();
  let applied = 0;
  const apply = () => ({ status: "accepted" as const, data: { voteId: ++applied } });
  const first = replies.answer(ask(5), 0, apply);
  assert.equal(replies.answer(ask(5), 29_999, apply), first);
  for (const [request, now] of [[ask(4), 1], [{ ...vote(1), requestId: "req_5" }, 1], [ask(5), 30_000]] as const) {
    const stale = replies.answer(request, now, apply);
    assert.ok(stale.status === "rejected" && stale.code === "STALE_REQUEST");
  }
  assert.equal(applied, 1);
});

test("inputs wait for their step in order of receipt and leave with their player", () => {
  const inputs = new MatchInputs();
  const socket = {} as WebSocket;
  inputs.move("ann", "left", 1, 10);
  inputs.move("ann", "right", 1, 11); // An old number never replaces a newer one.
  assert.equal(inputs.press("bomb", { playerId: "bo", requestId: "req_1", socket }, 12), true);
  assert.equal(inputs.press("bomb", { playerId: "bo", requestId: "req_1", socket }, 13), true);
  assert.equal(inputs.queuedInputs.length, 2);
  assert.deepEqual(inputs.take(9), []);
  assert.deepEqual(inputs.take(10).map(input => input.kind), ["move"]);
  assert.deepEqual(inputs.take(12).map(input => input.kind), ["bomb"]);
  assert.equal(inputs.answer("bo", "req_1")?.requestId, "req_1");
  assert.equal(inputs.answer("bo", "req_1"), undefined);

  for (let seq = 2; seq <= 40; seq++) inputs.move("ann", "up", seq, 20);
  assert.equal(inputs.queuedInputs.length, 32);
  assert.equal(inputs.press("ability", { playerId: "ann", requestId: "req_2", socket }, 21), false);
  inputs.press("ability", { playerId: "bo", requestId: "req_3", socket }, 21);
  inputs.forget("ann");
  assert.equal(inputs.queuedInputs.length, 1);
  assert.equal(inputs.press("bomb", { playerId: "ann", requestId: "req_4", socket }, 22), true, "a returning player starts with an empty queue");
  inputs.forget("ann");
  assert.deepEqual(inputs.clear().map(({ requestId }) => requestId), ["req_3"]);
  assert.equal(inputs.pendingInputCounts.size + inputs.pendingRequests.size + inputs.queuedInputs.length, 0);
});
