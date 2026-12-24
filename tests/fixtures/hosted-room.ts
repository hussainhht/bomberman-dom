import assert from "node:assert/strict";
import { once } from "node:events";
import type { TestContext } from "node:test";
import { setTimeout as wait } from "node:timers/promises";
import WebSocket from "ws";
import { createApplication } from "../../src/server/application.js";
import type { OrchestratorOptions } from "../../src/server/orchestrator.js";
import { parseCommonMessage, type CommonMessage } from "../../src/shared/protocol/common.js";

type Frame = CommonMessage & { roomId: string; matchId: string; payload: any };

/** A private room on a real server, with match time under the test's control. */
export async function hostedRoom(t: TestContext, options: OrchestratorOptions = {}) {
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
