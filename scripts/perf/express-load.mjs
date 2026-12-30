// node --import tsx scripts/perf/express-load.mjs <checkout> [rounds] [seconds] [sizes]
// Loopback only. The child owns the HTTP/ws server so CPU and memory exclude clients.
import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { once } from "node:events";
import { get } from "node:http";
import { cpus, release, totalmem } from "node:os";
import { resolve } from "node:path";
import { monitorEventLoopDelay, PerformanceObserver } from "node:perf_hooks";
import { setTimeout as delay } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import WebSocket from "ws";

const [checkout = ".", rounds = "3", seconds = "3", sizes = "1,2,4,8,10,25,50,100"] = process.argv.slice(2);
const host = "127.0.0.1";
const stats = values => {
  const sorted = values.toSorted((a, b) => a - b);
  const q = p => sorted[Math.ceil(sorted.length * p) - 1] ?? null;
  return { n: sorted.length, p50: q(.5), p95: q(.95), p99: q(.99), max: q(1) };
};

async function serve() {
  const { createApplication } = await import(pathToFileURL(resolve(checkout, "src/server/application.ts")).href);
  const app = await createApplication({ enableOrchestrator: true, orchestratorOptions: {
    countdownDurationMs: 300, lobbyWaitMs: 0, seatHoldMs: 0, createSeed: () => 42,
  } });
  const { port } = await app.listen({ host, port: 0 });
  const loop = monitorEventLoopDelay({ resolution: 2 });
  const collections = [];
  const observer = new PerformanceObserver(list => collections.push(...list.getEntries().map(e => e.duration)));
  let started, cpu, initial;
  process.on("message", async command => {
    if (command === "start") {
      observer.observe({ entryTypes: ["gc"] });
      loop.enable();
      initial = app.orchestrator.getMatchTiming();
      cpu = process.cpuUsage();
      started = performance.now();
      process.send("measuring");
    } else if (command === "stop") {
      const elapsed = performance.now() - started;
      const usage = process.cpuUsage(cpu);
      loop.disable();
      observer.disconnect();
      const timing = app.orchestrator.getMatchTiming();
      const { rss, heapUsed } = process.memoryUsage();
      process.send({ elapsed, rss, heapUsed, cpuPct: (usage.user + usage.system) / elapsed / 10,
        gcMs: stats(collections), loopMs: { p50: loop.percentile(50)/1e6, p95: loop.percentile(95)/1e6, p99: loop.percentile(99)/1e6 },
        open: app.transport.clients.size, rooms: timing.rooms, active: timing.activeRooms,
        ticksPerRoomSecond: timing.activeRooms ? (timing.executedSteps - initial.executedSteps) * 1000 / elapsed / timing.activeRooms : null,
        discarded: timing.discardedSteps - initial.discardedSteps });
    } else {
      await app.close();
      process.send({ open: app.transport.clients.size, rooms: app.orchestrator.getRooms().size, listening: app.server.listening });
      process.disconnect();
    }
  });
  process.send(port);
}

function health(port) {
  return new Promise((ok, fail) => {
    const start = performance.now();
    get({ host, port, path: "/health" }, res => {
      assert.equal(res.statusCode, 200);
      res.resume().on("end", () => ok(performance.now() - start)).on("error", fail);
    }).on("error", fail);
  });
}

async function measure(count) {
  const start = performance.now();
  const child = fork(new URL(import.meta.url), [checkout]);
  const peers = [];
  const receive = async () => (await once(child, "message", { signal: AbortSignal.timeout(20000) }))[0];
  const command = action => { child.send(action); return receive(); };
  let measured = false, messages = 0, bytes = 0, gaps = 0;
  const http = [], ws = [], intervals = [];
  try {
    const port = await receive();
    await health(port);
    const startupMs = performance.now() - start;
    for (let i = 0; i < count; i++) {
      const socket = new WebSocket(`ws://${host}:${port}/ws`);
      const peer = { socket, pending: new Map(), seq: 0 };
      peers.push(peer);
      socket.on("message", raw => {
        const now = performance.now();
        if (measured) { bytes += raw.length; messages++; }
        const msg = JSON.parse(raw);
        if (msg.type === "game:start") peer.matchId = msg.matchId;
        if (msg.type === "game:update") {
          if (measured && peer.last) {
            intervals.push(now - peer.last);
            if (msg.seq !== peer.seq + 1) gaps++;
          }
          peer.last = now;
          peer.seq = msg.seq;
        }
        if (msg.type === "clock:pong" || msg.type === "request:result") {
          peer.pending.get(msg.requestId)?.(msg);
          peer.pending.delete(msg.requestId);
        }
      });
      await once(socket, "open");
    }
    let id = 0;
    const request = (peer, type, payload) => new Promise((ok, fail) => {
      const requestId = "req_" + ++id;
      const timeout = setTimeout(() => fail(new Error(type + " timed out")), 10000);
      peer.pending.set(requestId, msg => { clearTimeout(timeout); ok(msg); });
      peer.socket.send(JSON.stringify({ protocolVersion: 1, type, requestId, payload }));
    });
    // Avoid a stranded 25th player, splitting the last five as 3+2.
    for (let offset = 0; offset < count;) {
      const n = count - offset === 5 ? 3 : Math.min(4, count - offset);
      let code;
      for (const peer of peers.slice(offset, offset + n)) {
        const result = await request(peer, "player:join", { nickname: "Load" + offset++, ...(code ? { mode: "code", code } : { mode: "create_lobby" }) });
        assert.equal(result.payload.status, "accepted");
        code = result.payload.data.roomCode;
      }
    }
    const deadline = performance.now() + 10000;
    while (count > 1 && peers.some(p => !p.matchId)) {
      assert.ok(performance.now() < deadline, "all peers must receive game:start");
      await delay(10);
    }
    let sample = 0;
    async function probe() {
      const peer = peers[sample++ % peers.length];
      const start = performance.now();
      await request(peer, "clock:ping", {});
      const rtt = performance.now() - start;
      const response = await health(port);
      if (measured) { ws.push(rtt); http.push(response); }
      await delay(10);
    }
    const warm = performance.now() + 1000;
    while (performance.now() < warm) await probe();
    await command("start");
    measured = true;
    const end = performance.now() + Number(seconds) * 1000;
    while (performance.now() < end) await probe();
    measured = false;
    const metrics = await command("stop");
    assert.equal(metrics.open, count);
    assert.equal(metrics.active, count > 1 ? Math.ceil(count / 4) : 0);
    const cleanup = await command("close");
    assert.deepEqual(cleanup, { open: 0, rooms: 0, listening: false });
    return { count, startupMs, ...metrics, httpMs: stats(http), wsMs: stats(ws), snapshotMs: stats(intervals),
      messages, bytes, gaps, cleanup };
  } finally {
    for (const peer of peers) peer.socket.terminate();
    if (child.connected) child.kill();
  }
}

if (process.send) await serve();
else {
  console.log(JSON.stringify({ node: process.version, os: [process.platform, release()], cpu: cpus()[0].model, cores: cpus().length, memory: totalmem(), rounds, seconds }));
  for (let round = 1; round <= Number(rounds); round++) {
    for (const count of sizes.split(",").map(Number)) {
      assert.ok(Number.isInteger(count) && count >= 1 && count <= 100);
      console.log(JSON.stringify({ round, ...await measure(count) }));
    }
  }
}
