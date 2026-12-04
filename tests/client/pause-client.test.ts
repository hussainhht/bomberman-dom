import assert from "node:assert/strict";
import { test } from "node:test";
import { createPauseClient } from "../../src/client/arena/pause-client.js";
import { createRequestIdAllocator } from "../../src/client/input/boundary.js";
import type { CommonMessage } from "../../src/shared/protocol/common.js";
import type { MatchPauseState } from "../../src/shared/protocol/pause.js";

const identity = {
  roomId: "room_00000000-0000-4000-8000-000000000001",
  matchId: "match_00000000-0000-4000-8000-000000000002",
  playerId: "00000000-0000-4000-8000-000000000003",
};
const requester = "00000000-0000-4000-8000-000000000004";
const vote = {
  voteId: 1,
  requesterPlayerId: requester,
  requesterNickname: "Crewmate",
  eligiblePlayerIds: [requester, identity.playerId],
  deadlineMs: 16_000,
};

function publication(pause: MatchPauseState, revision: number): CommonMessage {
  return {
    protocolVersion: 1, type: "game:pause-state", roomId: identity.roomId, matchId: identity.matchId,
    revision, tick: 30, matchTimeMs: 500, serverTimeMs: 1000, payload: { pause },
  };
}

function setup() {
  const sent: CommonMessage[] = [];
  const client = createPauseClient({
    send(message) { sent.push(message); return { ok: true }; },
    getStatus: () => "open",
  }, createRequestIdAllocator());
  return { client, sent };
}

test("pause UI recovers a newer snapshot and keeps input frozen when the deadline reaches zero", () => {
  const { client } = setup();
  const voting = publication({ ...vote, phase: "voting", acceptedPlayerIds: [requester] }, 1);
  assert.equal(client.accept({ ...voting, roomId: "other" }, identity, 30), false);
  assert.equal(client.accept(voting, identity, 30), true);
  assert.equal(client.project(identity, true, null, 30).canVote, true);
  assert.equal(client.project(identity, false, null, 30).canVote, false);
  assert.equal(client.seconds(null, 1030), 14);

  const paused = publication({ ...vote, phase: "paused" }, 2);
  assert.equal(client.accept({ ...paused, type: "game:update", payload: { ...paused.payload, pauseRevision: 2 } }, identity, 40), true);
  assert.equal(client.accept(voting, identity, 50), false);
  assert.equal(client.accept(paused, identity, 50), false);
  assert.equal(client.frozenMatchTime(), 500);
  assert.equal(client.project(identity, true, null, 60).canResume, true);
  assert.equal(client.project(identity, true, 17_000, 70).seconds, 0);
  assert.equal(client.isFrozen(), true);
  assert.equal(client.accept(publication({ phase: "running", reason: "resumed" }, 3), identity, 80), true);
  assert.equal(client.isFrozen(), false);
  assert.equal(client.project(identity, true, null, 90).canRequest, true);
});

test("pause commands are scoped, pending replies are correlated, and late replies leave a new match alone", () => {
  const { client, sent } = setup();
  client.accept(publication({ ...vote, phase: "voting", acceptedPlayerIds: [requester] }, 1), identity, 30);
  client.send("game:pause-vote", identity, 31, false);
  client.send("game:pause-vote", identity, 32, true);
  assert.deepEqual(sent, [{
    protocolVersion: 1, type: "game:pause-vote", requestId: "req_1",
    roomId: identity.roomId, matchId: identity.matchId, payload: { voteId: 1, accept: false },
  }]);
  const rejection: CommonMessage = {
    protocolVersion: 1, type: "request:result", requestId: "req_1",
    payload: { status: "rejected", message: "This vote expired." },
  };
  assert.equal(client.handleReply({ ...rejection, requestId: "req_99" }, 33), false);
  assert.equal(client.handleReply(rejection, 34), true);
  assert.equal(client.project(identity, true, null, 35).notice, "This vote expired.");
  client.reset();
  assert.equal(client.handleReply(rejection, 36), true);
  assert.equal(client.project(identity, true, null, 37).notice, null);
});
