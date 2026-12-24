import assert from "node:assert/strict";
import { once } from "node:events";
import { test, type TestContext } from "node:test";
import { setTimeout as wait } from "node:timers/promises";
import WebSocket from "ws";
import { createApplication } from "../../src/server/application.js";
import type { OrchestratorOptions } from "../../src/server/orchestrator.js";
import { parseCommonMessage, type CommonMessage } from "../../src/shared/protocol/common.js";

type Frame = CommonMessage & { roomId: string; matchId: string; payload: any };

async function fixture(t: TestContext, options: OrchestratorOptions = {}) {
  let now = 1_000;
  const app = await createApplication({ enableOrchestrator: true, orchestratorOptions: {
    lobbyWaitMs: 60_000, countdownDurationMs: 60_000, nowMs: () => now, workMs: () => 0, autoScheduleMatches: false, ...options,
  } });
  const peers: WebSocket[] = [];
  t.after(async () => { for (const peer of peers) peer.terminate(); await app.close(); });
  const { port } = await app.listen({ host: "127.0.0.1", port: 0 });
  async function connect() {
    const socket = new WebSocket(`ws://127.0.0.1:${port}/ws`);
    peers.push(socket);
    const frames: Frame[] = [];
    socket.on("message", data => { const parsed = parseCommonMessage(String(data)); assert.ok(parsed.ok); frames.push(parsed.message as Frame); });
    await once(socket, "open");
    let counter = 0;
    const find = async (predicate: (frame: Frame) => boolean, from = 0) => {
      const deadline = performance.now() + 4_000;
      while (performance.now() < deadline) {
        const frame = frames.slice(from).find(predicate);
        if (frame) return frame;
        await wait(2);
      }
      assert.fail("no such message");
    };
    const request = async (type: string, payload: object, context: object = {}) => {
      const requestId = `req_${++counter}`; const from = frames.length;
      socket.send(JSON.stringify({ protocolVersion: 1, type, payload, requestId, ...context }));
      return (await find(frame => frame.type === "request:result" && frame.requestId === requestId, from)).payload;
    };
    const flush = async () => {
      const requestId = `req_${++counter}`;
      socket.send(JSON.stringify({ protocolVersion: 1, type: "clock:ping", payload: {}, requestId }));
      await find(frame => frame.type === "clock:pong" && frame.requestId === requestId);
    };
    const mode = async () => { await flush(); return frames.filter(frame => frame.type === "room:update").at(-1)?.payload.gameMode; };
    return { socket, frames, find, request, mode, flush };
  }
  const host = await connect();
  const made = await host.request("player:join", { mode: "create_lobby", nickname: "Host" });
  const { roomId, roomCode } = made.data;
  const join = async (nickname: string) => {
    const peer = await connect();
    const result = await peer.request("player:join", { mode: "code", code: roomCode, nickname });
    assert.equal(result.status, "accepted");
    return peer;
  };
  const server = app.orchestrator!;
  return { host, join, roomId, server, connect, setMode: (peer: typeof host, gameMode: unknown) => peer.request("room:set-mode", { gameMode }, { roomId }),
    advance(ms: number) { now += ms; server.runMatchTimingPass(); } };
}

test("a new room has no mode until its host picks one, and everyone sees the choice", async t => {
  const f = await fixture(t);
  assert.equal(await f.host.mode(), null);
  const guest = await f.join("Guest");
  assert.equal(await guest.mode(), null);
  assert.equal((await f.setMode(f.host, "bad_blood")).status, "accepted");
  assert.equal(await f.host.mode(), "bad_blood");
  assert.equal(await guest.mode(), "bad_blood");
  assert.equal(await (await f.join("Late")).mode(), "bad_blood", "a late joiner gets the current mode");
});

test("guests, outsiders and unknown modes are refused and change nothing", async t => {
  const f = await fixture(t);
  const guest = await f.join("Guest");
  assert.equal((await f.setMode(guest, "bad_blood")).status, "rejected");
  assert.equal((await f.setMode(await f.connect(), "bad_blood")).status, "rejected");
  assert.equal((await f.setMode(f.host, "sudden_death")).status, "rejected");
  assert.equal(await f.host.mode(), null);
});

test("rooms do not share a mode", async t => {
  const f = await fixture(t);
  const other = await f.connect();
  await other.request("player:join", { mode: "create_lobby", nickname: "Other" });
  await f.setMode(f.host, "bad_blood");
  assert.equal(await other.mode(), null);
});

test("the next host takes over the choice when the host leaves first", async t => {
  const f = await fixture(t);
  const guest = await f.join("Guest");
  await f.host.request("player:leave", {});
  assert.equal((await f.setMode(guest, "classic")).status, "accepted");
  assert.equal(await guest.mode(), "classic");
});

test("an unanswered choice becomes Classic at the countdown, where the mode locks", async t => {
  // No lobby wait: the second player starts the countdown at once.
  const f = await fixture(t, { lobbyWaitMs: 0 });
  const guest = await f.join("Guest");
  assert.equal(await guest.mode(), "classic");
  assert.equal(f.server.getRooms().get(f.roomId)!.phase, "countdown");
  assert.equal((await f.setMode(f.host, "bad_blood")).status, "rejected");
  assert.equal(await guest.mode(), "classic");
});

for (const gameMode of ["classic", "bad_blood"] as const) {
  test(`${gameMode} reaches the match, survives the rematch, and stays locked while playing`, async t => {
    const f = await fixture(t, { lobbyWaitMs: 0, countdownDurationMs: 200 });
    await f.setMode(f.host, gameMode);
    const guest = await f.join("Guest");
    const start = await guest.find(frame => frame.type === "game:start");
    assert.equal(start.payload.gameMode ?? "classic", gameMode);
    const context = { roomId: f.roomId, matchId: start.matchId };
    assert.equal((await f.setMode(f.host, "classic")).status, "rejected");

    const ability = f.host.request("player:ability", {}, context);
    await f.host.flush();
    f.advance(17);
    assert.equal((await ability).code, gameMode === "classic" ? "ABILITIES_DISABLED" : "ABILITY_NOT_READY");

    // One player leaves, which ends the match.
    await guest.request("player:leave", {});
    f.advance(34);
    const end = await f.host.find(frame => frame.type === "game:end");
    assert.equal(end.payload.state.outcome.standings.length, 2);
    assert.equal(f.host.frames.filter(frame => frame.type === "game:end").length, 1, "the result is published once");
    const again = await f.host.request("player:join", { mode: "rematch", nickname: "Host" });
    assert.equal(again.status, "accepted", JSON.stringify(again));
    assert.equal(await f.host.mode(), gameMode, "no second choice after a match");
  });
}
