import assert from "node:assert/strict";
import { once } from "node:events";
import { test, type TestContext } from "node:test";
import { setTimeout as wait } from "node:timers/promises";
import WebSocket from "ws";
import { BOMB_FUSE_MS, FLAME_LIFETIME_MS } from "../../src/game/match.js";
import { createApplication } from "../../src/server/application.js";
import { type OrchestratorOptions } from "../../src/server/orchestrator.js";
import { parseCommonMessage, type CommonMessage } from "../../src/shared/protocol/common.js";
import { readPauseStateMessage } from "../../src/shared/protocol/pause.js";

type Frame = CommonMessage & {
  roomId: string; matchId: string; seq: number; tick: number; matchTimeMs: number; payload: any;
};

async function fixture(t: TestContext, timing: OrchestratorOptions = {}) {
  let now = 1000;
  const app = await createApplication({ orchestratorOptions: {
    lobbyWaitMs: 0, countdownDurationMs: 300, nowMs: () => now, workMs: () => 0, autoScheduleMatches: false, ...timing,
  } });
  const server = app.orchestrator;
  const peers: WebSocket[] = [];
  t.after(async () => {
    for (const socket of peers) socket.terminate();
    await app.close();
  });
  const address = await app.listen({ host: "127.0.0.1", port: 0 });

  async function connect() {
    const socket = new WebSocket(`ws://127.0.0.1:${address.port}/ws`);
    peers.push(socket);
    const frames: Frame[] = [];
    socket.on("message", data => {
      const parsed = parseCommonMessage(String(data));
      assert.ok(parsed.ok);
      frames.push(parsed.message as Frame);
    });
    await once(socket, "open");
    let counter = 0;
    const send = (type: string, payload: object, context: object = {}) =>
      socket.send(JSON.stringify({ protocolVersion: 1, type, payload, ...context }));
    const find = async (predicate: (frame: Frame) => boolean, from = 0) => {
      const expiresAt = performance.now() + 5000;
      while (performance.now() < expiresAt) {
        const frame = frames.slice(from).find(predicate);
        if (frame) return frame;
        await wait(2);
      }
      assert.fail("Timed out waiting for WebSocket publication");
    };
    const request = async (type: string, payload: object, context: object = {}, requestId = `req_${++counter}`) => {
      const from = frames.length;
      send(type, payload, { ...context, requestId });
      return (await find(frame => frame.type === "request:result" && frame.requestId === requestId, from)).payload;
    };
    const flush = async () => {
      const requestId = `req_${++counter}`;
      send("clock:ping", {}, { requestId });
      await find(frame => frame.type === "clock:pong" && frame.requestId === requestId);
    };
    const pauseStates = () => frames.flatMap(frame => {
      const pause = readPauseStateMessage(frame);
      return pause ? [pause] : [];
    });
    return { socket, frames, send, find, request, flush, pauseStates };
  }

  async function match(count: number, prefix = "Cook") {
    const players = await Promise.all(Array.from({ length: count }, () => connect()));
    const host = players[0]!;
    const made = await host.request("player:join", { mode: "create_lobby", nickname: `${prefix}0` });
    assert.equal(made.status, "accepted");
    const { roomId, roomCode } = made.data;
    const joined = await Promise.all(players.slice(1).map((peer, index) => peer.request("player:join",
      { mode: "code", code: roomCode, nickname: `${prefix}${index + 1}` })));
    for (const result of joined) assert.equal(result.status, "accepted");
    const started = await host.find(frame => frame.type === "game:start");
    const context = { roomId, matchId: started.matchId };
    return {
      players, host, room: server.getRooms().get(roomId)!, context,
      ids: [made, ...joined].map(result => result.data.playerId as string),
    };
  }

  function advance(ms: number) {
    now += ms;
    server.runMatchTimingPass();
    for (let i = 0; server.getMatchTiming().pendingSteps; i++) {
      assert.ok(i < 20, "Simulation did not drain ready work");
      server.runMatchTimingPass();
    }
  }
  return { connect, match, advance, now: () => now };
}

test("four clients freeze fuses, flames, protection and movement while chat and another arena run", async t => {
  const f = await fixture(t);
  const [{ players, host, room, context, ids }, other] = await Promise.all([f.match(4), f.match(2, "Other")]);
  const [, guest, third, fourth] = players as [typeof host, typeof host, typeof host, typeof host];
  const a = ids[0]!;
  const firstBomb = host.request("player:bomb", {}, context);
  await host.flush();
  f.advance(17);
  assert.equal((await firstBomb).status, "accepted");
  for (let i = 0; i < 17; i++) f.advance(50);
  const secondBomb = guest.request("player:bomb", {}, context);
  await guest.flush();
  f.advance(34);
  assert.equal((await secondBomb).status, "accepted");
  while (room.match!.matchTimeMs < BOMB_FUSE_MS + 100) f.advance(50);
  assert.equal(Object.keys(room.match!.bombs).length, 1);
  assert.ok(Object.keys(room.match!.flames).length);
  assert.ok(room.match!.players[a]!.protectedUntilMs > room.match!.matchTimeMs);

  const requested = await host.request("game:pause-request", {}, context);
  const voteId = requested.data.voteId;
  assert.equal((await other.host.request("game:pause-vote", { voteId, accept: true }, context)).code, "MATCH_NOT_ACTIVE");
  assert.equal((await guest.request("player:join", { mode: "create_lobby", nickname: "Switch" })).code, "MATCH_ALREADY_STARTED");
  const simultaneous = await guest.request("game:pause-request", {}, context);
  assert.equal(simultaneous.code, "PAUSE_IN_PROGRESS");
  await Promise.all([guest, third].map(player => player.request("game:pause-vote", { voteId, accept: true }, context)));
  const tickWhileVoting = room.match!.tick;
  f.advance(34);
  assert.ok(room.match!.tick > tickWhileVoting);
  assert.equal(host.pauseStates().at(-1)?.payload.pause.phase, "voting");

  host.send("player:move", { direction: "right", inputSeq: 1 }, context);
  const queuedBomb = fourth.request("player:bomb", {}, context);
  await Promise.all([host.flush(), fourth.flush()]);
  assert.equal((await fourth.request("game:pause-vote", { voteId, accept: true }, context)).status, "accepted");
  assert.equal((await queuedBomb).code, "MATCH_PAUSED");
  await Promise.all(players.map(player => player.find(frame => frame.type === "game:pause-state" && frame.payload.pause.phase === "paused")));
  const frozen = structuredClone(room.match!);
  const otherTick = other.room.match!.tick;
  for (const player of players) assert.deepEqual(player.pauseStates().at(-1), host.pauseStates().at(-1));
  assert.equal(frozen.players[a]!.ackSeq, 1);
  assert.equal(frozen.players[a]!.heldDirection, "none");
  host.send("player:move", { direction: "right", inputSeq: 2 }, context);
  assert.equal((await host.request("player:bomb", {}, context)).code, "MATCH_PAUSED");
  assert.equal((await guest.request("chat:send", { text: "Still connected" }, context)).status, "accepted");
  await host.find(frame => frame.type === "chat:message" && frame.payload.text === "Still connected");
  f.advance(1000);
  assert.deepEqual(room.match, frozen);
  assert.ok(other.room.match!.tick > otherTick);
  assert.deepEqual(other.host.pauseStates(), []);

  const resume = await guest.request("game:resume-request", { voteId }, context);
  assert.equal(resume.status, "accepted");
  const countdown = await host.find(frame => frame.type === "game:pause-state" && frame.payload.pause.phase === "resuming");
  assert.equal(countdown.payload.pause.deadlineMs, f.now() + 3000);
  for (const player of players) {
    assert.deepEqual(await player.find(frame => frame.type === "game:pause-state" && frame.payload.pause.phase === "resuming"), countdown);
  }
  f.advance(2999);
  assert.deepEqual(room.match, frozen);
  f.advance(5000);
  assert.deepEqual(room.match, frozen, "late resume wake discards the wall time debt");
  await host.find(frame => frame.type === "game:pause-state" && frame.payload.pause.reason === "resumed");
  f.advance(17);
  assert.equal(room.match!.tick, frozen.tick + 1);
  assert.equal(room.match!.players[a]!.x, frozen.players[a]!.x);
  host.send("player:move", { direction: "right", inputSeq: 3 }, context);
  await host.flush();
  f.advance(34);
  assert.ok(room.match!.players[a]!.x > frozen.players[a]!.x);
  for (let elapsed = 0; elapsed < FLAME_LIFETIME_MS; elapsed += 50) f.advance(50);
  assert.ok(Object.keys(frozen.flames).every(id => !(id in room.match!.flames)));
  while (room.match!.matchTimeMs < Object.values(frozen.bombs)[0]!.explodeAtMs + 50) f.advance(50);
  assert.equal(Object.keys(room.match!.bombs).length, 0);

  await host.flush();
  const publications = host.frames.filter(frame => frame.type === "game:start" || frame.type === "game:update");
  for (let index = 1; index < publications.length; index++) {
    const before = publications[index - 1]!;
    const after = publications[index]!;
    assert.equal(after.seq, before.seq + 1);
    assert.ok(after.tick >= before.tick && after.matchTimeMs >= before.matchTimeMs);
  }
  const frozenFrame = publications.find(frame => frame.payload.pause.phase === "paused")!;
  assert.equal(frozenFrame.tick, frozen.tick);
  assert.equal(frozenFrame.matchTimeMs, frozen.matchTimeMs);
});

test("three clients enforce rejection, expiry, cooldown, eligibility and stale request rules", async t => {
  const f = await fixture(t);
  const { players, host, room, context, ids } = await f.match(3);
  const [, guest, third] = players as [typeof host, typeof host, typeof host];
  const intruder = await f.connect();
  const request = await host.request("game:pause-request", {}, context, "req_10");
  const voteId = request.data.voteId;
  assert.equal(request.status, "accepted");
  assert.equal((await intruder.request("game:pause-vote", { voteId, accept: true }, context)).code, "MATCH_NOT_ACTIVE");
  assert.equal((await guest.request("game:pause-vote", { voteId, accept: "true" }, context)).code, "INVALID_REQUEST");
  assert.equal((await host.request("game:pause-vote", { voteId, accept: true }, context, "req_11")).code, "PAUSE_ALREADY_VOTED");
  const accepted = await guest.request("game:pause-vote", { voteId, accept: true }, context, "req_10");
  assert.deepEqual(await guest.request("game:pause-vote", { voteId, accept: true }, context, "req_10"), accepted);
  assert.equal((await guest.request("game:pause-vote", { voteId, accept: false }, context, "req_10")).code, "STALE_REQUEST");
  assert.equal((await third.request("game:pause-vote", { voteId, accept: false }, context)).status, "accepted");
  await host.find(frame => frame.type === "game:pause-state" && frame.payload.pause.reason === "declined");
  assert.deepEqual(await host.request("game:pause-request", {}, context, "req_10"), request,
    "duplicate intent returns the original response without reopening the vote");
  assert.equal((await host.request("game:pause-request", {}, context, "req_12")).code, "PAUSE_COOLDOWN");

  const second = await third.request("game:pause-request", {}, context);
  assert.notEqual(second.data.voteId, voteId);
  assert.equal((await guest.request("game:pause-vote", { voteId, accept: true }, context, "req_11")).code, "PAUSE_VOTE_INACTIVE");
  f.advance(15_000);
  await guest.find(frame => frame.type === "game:pause-state" && frame.payload.pause.reason === "expired");
  f.advance(15_000);
  assert.equal((await host.request("game:pause-request", {}, context, "req_10")).code, "STALE_REQUEST");
  assert.equal((await host.request("game:pause-request", {}, context, "req_13")).status, "accepted");
  const current = room.match!;
  const target = current.players[ids[1]!]!;
  target.lives = 1;
  current.flames.test = { id: "test", cells: [{ x: Math.floor(target.x), y: Math.floor(target.y) }],
    startedAtMs: current.matchTimeMs, endsAtMs: current.matchTimeMs + FLAME_LIFETIME_MS };
  f.advance(17);
  assert.equal(room.match!.players[target.id]!.eliminated, true);
  await third.find(frame => frame.type === "game:pause-state" && frame.payload.pause.reason === "roster_changed");
  assert.equal((await guest.request("game:pause-request", {}, context, "req_12")).code, "PLAYER_NOT_ACTIVE");
});

test("leaving cancels a vote, and a paused match waits for whoever is still here with its bombs intact", async t => {
  const f = await fixture(t, { maxPauseDurationMs: 80, resumeCountdownMs: 40 });
  const { players, host, room, context, ids } = await f.match(3);
  const [, guest, third] = players as [typeof host, typeof host, typeof host];
  const initial = await guest.request("game:pause-request", {}, context);
  assert.equal(initial.status, "accepted");
  await third.request("player:leave", {}, context);
  await host.find(frame => frame.type === "game:pause-state" && frame.payload.pause.reason === "roster_changed");
  f.advance(34);
  const requested = await host.request("game:pause-request", {}, context);
  assert.equal((await guest.request("game:pause-vote", { voteId: requested.data.voteId, accept: true }, context)).status, "accepted");
  const frozenTick = room.match!.tick;
  f.advance(80);
  const automatic = await host.find(frame => frame.type === "game:pause-state" && frame.payload.pause.phase === "resuming");
  assert.equal(automatic.payload.pause.deadlineMs, f.now() + 40);
  f.advance(39);
  assert.equal(room.match!.tick, frozenTick);
  f.advance(1);
  assert.equal(room.match!.tick, frozenTick);
  await host.find(frame => frame.type === "game:pause-state" && frame.payload.pause.reason === "resumed");

  const realPair = await f.match(2, "Pair");
  const [first, second] = realPair.players as [typeof host, typeof host];
  const placement = second.request("player:bomb", {}, realPair.context);
  await second.flush();
  f.advance(17);
  const bombId = (await placement).data.bombId;
  assert.ok(realPair.room.match!.bombs[bombId]);
  const vote = await first.request("game:pause-request", {}, realPair.context);
  await second.request("game:pause-vote", { voteId: vote.data.voteId, accept: true }, realPair.context);
  const frozen = structuredClone(realPair.room.match!);
  assert.equal((await second.request("player:leave", {}, realPair.context)).status, "accepted");
  await first.find(frame => frame.type === "game:pause-state" && frame.payload.pause.phase === "paused" && frame.payload.pause.eligiblePlayerIds.length === 1);
  f.advance(0);
  const paused = realPair.room.match!;
  assert.equal(paused.outcome, null, "nobody loses or wins because someone left");
  assert.equal(paused.tick, frozen.tick);
  assert.ok(paused.bombs[bombId]);
  assert.deepEqual(paused.bots, [realPair.ids[1]], "a bot takes the empty seat");
  assert.equal(room.match!.players[ids[2]!]!.eliminated, false);
  assert.ok(room.match!.bots.includes(ids[2]!));
});

test("a pause runs out by itself when every player who could end it has dropped", async t => {
  const f = await fixture(t);
  const { players, host, room, context, ids } = await f.match(3);
  const [, guest, spectator] = players as [typeof host, typeof host, typeof host];
  const eliminated = room.match!.players[ids[2]!]!;
  eliminated.lives = 0;
  eliminated.eliminated = true;
  const vote = await host.request("game:pause-request", {}, context);
  await guest.request("game:pause-vote", { voteId: vote.data.voteId, accept: true }, context);
  const pause = await spectator.find(frame => frame.type === "game:pause-state" && frame.payload.pause.phase === "paused");
  assert.equal((await spectator.request("game:resume-request", { voteId: vote.data.voteId }, context)).code, "PLAYER_NOT_ACTIVE");
  host.socket.close();
  guest.socket.close();
  const expires = performance.now() + 3000;
  while (room.players.filter(member => member.away).length < 2) {
    assert.ok(performance.now() < expires, "Disconnects did not reach the server");
    await wait(2);
  }
  f.advance(60_000);
  assert.equal(room.match!.tick, pause.tick);
  f.advance(3_000);
  f.advance(100);
  assert.ok(room.match!.tick > pause.tick, "the spectator still gets a match to watch");
  await spectator.flush();
  assert.equal(spectator.pauseStates().length, spectator.frames.filter(frame => frame.type === "game:pause-state").length, "the client can read every state");
  assert.equal(room.match!.outcome, null);
});

test("a pause ends at once when the last player who could end it leaves for good", async t => {
  const f = await fixture(t);
  const { players, host, room, context, ids } = await f.match(3);
  const [, guest, spectator] = players as [typeof host, typeof host, typeof host];
  Object.assign(room.match!.players[ids[2]!]!, { lives: 0, eliminated: true });
  const vote = await host.request("game:pause-request", {}, context);
  await guest.request("game:pause-vote", { voteId: vote.data.voteId, accept: true }, context);
  await host.request("player:leave", {});
  await spectator.flush();
  assert.equal(spectator.pauseStates().at(-1)!.payload.pause.phase, "paused", "one of them can still resume");
  await guest.request("player:leave", {});
  await spectator.flush();
  assert.deepEqual(spectator.pauseStates().at(-1)!.payload.pause, { phase: "running", reason: "roster_changed" });
  f.advance(100);
  // Only bots are left alive, so the match is decided at once.
  await spectator.find(frame => frame.type === "game:end");
});

test("the live scheduler wakes an otherwise idle paused room and resumes after one countdown", async t => {
  const f = await fixture(t, {
    autoScheduleMatches: true, nowMs: () => performance.now(), maxPauseDurationMs: 350, resumeCountdownMs: 150,
  });
  const { players, host, context } = await f.match(2);
  const guest = players[1]!;
  const requests = await Promise.all(players.map(player => player.request("game:pause-request", {}, context)));
  const index = requests.findIndex(result => result.status === "accepted");
  assert.ok(index >= 0);
  assert.equal(requests[1 - index].code, "PAUSE_IN_PROGRESS");
  const voteId = requests[index].data.voteId;
  assert.equal((await players[1 - index]!.request("game:pause-vote", { voteId, accept: true }, context)).status, "accepted");
  const paused = await host.find(frame => frame.type === "game:pause-state" && frame.payload.pause.phase === "paused");
  const countdown = await guest.find(frame => frame.type === "game:pause-state" && frame.payload.pause.phase === "resuming");
  const resumed = await host.find(frame => frame.type === "game:pause-state" && frame.payload.pause.reason === "resumed");
  assert.ok(Number(countdown.serverTimeMs) >= paused.payload.pause.deadlineMs);
  assert.ok(Number(resumed.serverTimeMs) >= countdown.payload.pause.deadlineMs);
  assert.equal(countdown.tick, paused.tick);
  assert.equal(resumed.tick, paused.tick);
  await host.find(frame => frame.type === "game:update" && frame.tick > resumed.tick);
  assert.equal(host.pauseStates().filter(frame => frame.payload.pause.phase === "resuming").length, 1);
});

test("the live scheduler follows a player who resumes long before the pause runs out", async t => {
  const f = await fixture(t, { autoScheduleMatches: true, nowMs: () => performance.now(), resumeCountdownMs: 100 });
  const { players, host, context } = await f.match(2);
  const { voteId } = (await host.request("game:pause-request", {}, context)).data;
  assert.equal((await players[1]!.request("game:pause-vote", { voteId, accept: true }, context)).status, "accepted");
  await wait(100); // The scheduler now sleeps until the limit, a minute away.
  assert.equal((await host.request("game:resume-request", { voteId }, context)).status, "accepted");
  const resumed = await host.find(frame => frame.type === "game:pause-state" && frame.payload.pause.reason === "resumed");
  await host.find(frame => frame.type === "game:update" && frame.tick > resumed.tick);
});
