// node --expose-gc --import tsx scripts/perf/express-soak.mjs [minutes] [checkout] [built frontend]
// Reuse one listening server. End each match by disconnecting the whole room.
// With a built frontend, the page is loaded once a second as well, fresh and unchanged.
import assert from "node:assert/strict";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { monitorEventLoopDelay } from "node:perf_hooks";
import { setTimeout as delay } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import WebSocket from "ws";

const [minutes = "15", checkout = ".", frontend = ""] = process.argv.slice(2);
const { createApplication } = await import(pathToFileURL(resolve(checkout, "src/server/application.ts")).href);
const app = await createApplication({ enableOrchestrator: true, frontendDir: frontend ? resolve(frontend) : null,
  orchestratorOptions: { createSeed: () => 42, seatHoldMs: 0, countdownDurationMs: 300 } });
const server = app.orchestrator;
const { port } = await app.listen({ host: "127.0.0.1", port: 0 });
const loop = monitorEventLoopDelay({ resolution: 10 });
const start = performance.now();
const signal = () => AbortSignal.timeout(10000);
const report = row => console.log(JSON.stringify({ elapsedSeconds: (performance.now() - start)/1000, ...row }));

const paths = frontend ? ["/", "/assets/players/walter_white/idle-purity.png",
  ...[...readFileSync(resolve(frontend, "index.html"), "utf8").matchAll(/(?:src|href)="(\/assets\/index-[^"]+)"/g)].map(match => match[1])] : [];

async function loadPage() {
  await Promise.all(paths.map(async path => {
    const fresh = await fetch(`http://127.0.0.1:${port}${path}`);
    assert.equal(fresh.status, 200);
    await fresh.arrayBuffer();
    const unchanged = await fetch(`http://127.0.0.1:${port}${path}`, { headers: { "If-None-Match": fresh.headers.get("etag") } });
    assert.equal(unchanged.status, 304);
    await unchanged.arrayBuffer();
  }));
}

async function play() {
  const peers = [];
  const updates = new Map();
  let code, matchId;
  try {
    for (let i = 0; i < 4; i++) {
      const socket = new WebSocket(`ws://127.0.0.1:${port}/ws`);
      peers.push(socket);
      socket.on("message", raw => {
        const msg = JSON.parse(raw);
        if (msg.type === "request:result" && msg.requestId === "req_1") {
          assert.equal(msg.payload.status, "accepted");
          code = msg.payload.data.roomCode;
        }
        if (msg.type === "game:start") {
          matchId ??= msg.matchId;
          assert.equal(msg.matchId, matchId);
          updates.set(socket, msg.seq);
        }
        if (msg.type === "game:update") {
          assert.equal(msg.seq, updates.get(socket) + 1);
          updates.set(socket, msg.seq);
        }
      });
      await once(socket, "open", { signal: signal() });
      socket.send(JSON.stringify({ protocolVersion: 1, type: "player:join", requestId: "req_1",
        payload: { nickname: "Soak" + i, ...(i ? { mode: "code", code } : { mode: "create_lobby" }) } }));
      await once(socket, "message", { signal: signal() });
    }
    const deadline = performance.now() + 10000;
    while (updates.size < 4) {
      assert.ok(performance.now() < deadline, "four players must start");
      await delay(10);
    }
    for (const socket of peers) socket.send(JSON.stringify({ protocolVersion: 1,
      type: "player:bomb", matchId, requestId: "req_2", payload: {} }));
    const latencies = [];
    for (let i = 0; i < 30; i++) {
      await delay(1000);
      const sent = performance.now();
      const response = await fetch(`http://127.0.0.1:${port}/health`);
      assert.deepEqual(await response.json(), { status: "ok" });
      latencies.push(performance.now() - sent);
      await loadPage();
    }
    return { minSequence: Math.min(...updates.values()), httpP95Ms: latencies.sort((a, b) => a-b)[28] };
  } finally {
    const closed = [...app.transport.clients].map(socket => once(socket, "close", { signal: signal() }));
    for (const peer of peers) peer.terminate();
    await Promise.all(closed);
  }
}

try {
  for (let cycle = 1; performance.now() - start < Number(minutes) * 60000; cycle++) {
    loop.enable();
    const match = await play();
    loop.disable();
    const { rooms, activeRooms, discardedSteps } = server.getMatchTiming();
    const open = app.transport.clients.size;
    assert.deepEqual([open, rooms, activeRooms], [0, 0, 0]);
    global.gc?.();
    const { rss, heapUsed } = process.memoryUsage();
    report({ cycle, ...match, open, rooms, activeRooms, discardedSteps, rss, heapUsed, loopP95Ms: loop.percentile(95)/1e6,
      connectionListeners: app.transport.listenerCount("connection"),
      timers: process.getActiveResourcesInfo().filter(type => type === "Timeout").length });
    loop.reset();
  }
} finally {
  await app.close();
  report({ closed: !app.server.listening, open: app.transport.clients.size, rooms: server.getRooms().size,
    connectionListeners: app.transport.listenerCount("connection"), activeResources: process.getActiveResourcesInfo() });
}
