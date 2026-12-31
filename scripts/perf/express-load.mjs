// node --import tsx scripts/perf/express-load.mjs <checkout>[,<checkout>] [rounds] [seconds] [sizes] [built frontend]
// Loopback only. The child owns the HTTP/ws server so CPU and memory exclude clients.
// With a built frontend, three visitors keep loading the page during the matches.
// With two checkouts (before,after) the arms alternate and the run ends in a verdict.
// Joined with + (first+second+last) they run at the same moment, which cancels the
// clock speed and other programs, and the last one is judged against each earlier one.
// Each has its own player process, and all of them measure in the same seconds.
// The same checkout may appear twice, written differently ("../a" and "../a/."), as a control.
import assert from "node:assert/strict";
import { execFile, fork } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
import { get } from "node:http";
import { syncBuiltinESMExports } from "node:module";
import { cpus, release, totalmem } from "node:os";
import { resolve } from "node:path";
import { monitorEventLoopDelay, PerformanceObserver } from "node:perf_hooks";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";
import WebSocket from "ws";

const [checkout = ".", rounds = "3", seconds = "3", sizes = "1,2,4,8,10,25,50,100", frontend = ""] = process.argv.slice(2);
const host = "127.0.0.1";
const stats = values => {
  const sorted = values.toSorted((a, b) => a - b);
  const q = p => sorted[Math.ceil(sorted.length * p) - 1] ?? null;
  return { n: sorted.length, p50: q(.5), p95: q(.95), p99: q(.99), max: q(1) };
};

// Limits fixed before the first measured comparison (Review 1, AR-10). A metric
// fails when the median after is worse than the median before by more than both
// the share and the absolute amount. 100 clients already overload the original,
// so that size is reported as stress and never decides the verdict.
const gateSizes = [4, 10, 25, 50];
const limits = [
  ["WS round trip p95 ms", row => row.wsMs.p95, .1, 1],
  ["HTTP p95 ms", row => row.httpMs.p95, .1, 1],
  ["Update interval p95 ms", row => row.snapshotMs.p95, .1, 3],
  ["Cold page p95 ms", row => row.pages?.coldMs.p95, .15, 5],
  ["Unchanged page p95 ms", row => row.pages?.unchangedMs.p95, .15, 3],
  ["Event loop p99 ms", row => row.loopMs.p99, .1, 3],
  ["CPU % of one core", row => row.cpuPct, .1, 3],
  ["Memory MiB", row => row.rss / 2 ** 20, .15, 10],
  ["Startup ms", row => row.startupMs, .2, 200],
  ["Steps missing per room second", row => Math.max(0, 60 - row.ticksPerRoomSecond), .1, .6],
  ["Discarded steps", row => row.discarded, .1, 1],
  ["Sequence gaps", row => row.gaps, 0, 0],
];

async function serve() {
  // Count every file the frontend handler opens, in either version.
  const files = { opened: 0, closed: 0 };
  const open = fs.createReadStream;
  fs.createReadStream = (...args) => {
    files.opened++;
    return open(...args).on("close", () => files.closed++);
  };
  syncBuiltinESMExports();
  const { createApplication } = await import(pathToFileURL(resolve(checkout, "src/server/application.ts")).href);
  const app = await createApplication({ enableOrchestrator: true, frontendDir: frontend ? resolve(frontend) : null, orchestratorOptions: {
    countdownDurationMs: 300, lobbyWaitMs: 0, seatHoldMs: 0, createSeed: () => 42,
  } });
  const { port } = await app.listen({ host, port: 0 });
  const loop = monitorEventLoopDelay({ resolution: 2 });
  const collections = [];
  const observer = new PerformanceObserver(list => collections.push(...list.getEntries().map(e => e.duration)));
  let started, cpu, mainCpu, initial;
  process.on("message", async command => {
    if (command === "start") {
      observer.observe({ entryTypes: ["gc"] });
      loop.enable();
      initial = app.orchestrator.getMatchTiming();
      cpu = process.cpuUsage();
      mainCpu = process.threadCpuUsage();
      started = performance.now();
      process.send("measuring");
    } else if (command === "stop") {
      const elapsed = performance.now() - started;
      const usage = process.cpuUsage(cpu);
      const main = process.threadCpuUsage(mainCpu); // Without V8's helper threads: compiling and collecting.
      loop.disable();
      observer.disconnect();
      const timing = app.orchestrator.getMatchTiming();
      const { rss, heapUsed } = process.memoryUsage();
      process.send({ elapsed, rss, heapUsed, cpuPct: (usage.user + usage.system) / elapsed / 10,
        mainThreadPct: (main.user + main.system) / elapsed / 10,
        gcMs: stats(collections), loopMs: { p50: loop.percentile(50)/1e6, p95: loop.percentile(95)/1e6, p99: loop.percentile(99)/1e6 },
        open: app.transport.clients.size, rooms: timing.rooms, active: timing.activeRooms,
        ticksPerRoomSecond: timing.activeRooms ? (timing.executedSteps - initial.executedSteps) * 1000 / elapsed / timing.activeRooms : null,
        discarded: timing.discardedSteps - initial.discardedSteps });
    } else {
      await app.close();
      for (let i = 0; files.closed < files.opened && i < 100; i++) await delay(10);
      process.send({ files, open: app.transport.clients.size, rooms: app.orchestrator.getRooms().size, listening: app.server.listening });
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

// Resolves with the ETag, or null when the visitor gives up on purpose.
function load(port, path, { etag, abandon = false } = {}) {
  return new Promise((ok, fail) => {
    const request = get({ host, port, path, headers: { "Accept-Encoding": "gzip", ...(etag ? { "If-None-Match": etag } : {}) } }, res => {
      if (abandon) {
        res.once("data", () => { res.on("error", () => {}); request.destroy(); ok(null); });
        return;
      }
      let received = 0;
      res.on("data", chunk => received += chunk.length).on("error", fail).on("end", () => {
        try {
          assert.equal(res.statusCode, etag ? 304 : 200, path);
          if (!etag) assert.equal(received, Number(res.headers["content-length"]), path);
          ok(res.headers.etag);
        } catch (error) { fail(error); }
      });
    });
    request.on("error", error => abandon ? ok(null) : fail(error));
  });
}

async function visit(port, paths, active, record) {
  for (let turn = 0; active(); turn++) {
    let start = performance.now();
    const etags = await Promise.all(paths.map(path => load(port, path)));
    record("cold", performance.now() - start);
    start = performance.now();
    await Promise.all(paths.map((path, i) => load(port, path, { etag: etags[i] })));
    record("unchanged", performance.now() - start);
    if (turn % 4 === 0) {
      await load(port, paths.at(-1), { abandon: true });
      record("abandoned");
    }
    await delay(100);
  }
}

async function measure(count, checkout) {
  const start = performance.now();
  const child = fork(new URL(import.meta.url), [checkout, rounds, seconds, sizes, frontend]);
  const peers = [];
  const receive = async () => (await once(child, "message", { signal: AbortSignal.timeout(20000) }))[0];
  const command = action => { child.send(action); return receive(); };
  let measured = false, messages = 0, bytes = 0, gaps = 0;
  const http = [], ws = [], intervals = [];
  const pages = { cold: [], unchanged: [], abandoned: 0 };
  let visiting = Boolean(frontend), visitors;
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
    if (frontend) {
      const html = fs.readFileSync(resolve(frontend, "index.html"), "utf8");
      const built = [...html.matchAll(/(?:src|href)="(\/assets\/index-[^"]+)"/g)].map(match => match[1]);
      assert.equal(built.length, 2, "the page names one script and one stylesheet");
      const paths = ["/", ...built, "/assets/audio/home-music.mp3", "/assets/players/walter_white/idle-purity.png"];
      visitors = Promise.all(Array.from({ length: 3 }, () => visit(port, paths, () => visiting, (kind, ms) => {
        if (!measured) return;
        if (kind === "abandoned") pages.abandoned++;
        else pages[kind].push(ms);
      })));
      visitors.catch(() => {}); // Reported by the await below, after the timed window.
    }
    const warm = performance.now() + 1000;
    const together = Number(process.env.PERF_MEASURE_AT ?? 0);
    assert.ok(!together || Date.now() + 500 < together, "this one was not ready in time");
    while (performance.now() < warm || Date.now() < together) await probe();
    await command("start");
    measured = true;
    const end = performance.now() + Number(seconds) * 1000;
    while (performance.now() < end) await probe();
    measured = false;
    const metrics = await command("stop");
    visiting = false;
    await visitors;
    assert.equal(metrics.open, count);
    assert.equal(metrics.active, count > 1 ? Math.ceil(count / 4) : 0);
    const { files, ...cleanup } = await command("close");
    assert.deepEqual(cleanup, { open: 0, rooms: 0, listening: false });
    assert.equal(files.closed, files.opened, "every opened file must close");
    if (frontend) assert.ok(files.opened > 0, "page loads must read files");
    return { count, startupMs, ...metrics, httpMs: stats(http), wsMs: stats(ws), snapshotMs: stats(intervals),
      ...(frontend ? { pages: { coldMs: stats(pages.cold), unchangedMs: stats(pages.unchanged), abandoned: pages.abandoned } } : {}),
      messages, bytes, gaps, files, cleanup };
  } finally {
    visiting = false;
    for (const peer of peers) peer.socket.terminate();
    if (child.connected) child.kill();
  }
}

function verdict(rows, [before, after]) {
  const lines = [];
  for (const count of gateSizes.filter(size => rows.some(row => row.count === size))) {
    for (const [name, read, share, amount] of limits) {
      const values = arm => rows.filter(row => row.count === count && row.checkout === arm).map(read);
      const [was, now] = [stats(values(before)), stats(values(after))];
      if (was.p50 === undefined || was.p50 === null) continue;
      const worse = now.p50 - was.p50;
      lines.push({ count, metric: name, before: was.p50, beforeRange: [Math.min(...values(before)), was.max],
        after: now.p50, afterRange: [Math.min(...values(after)), now.max], ok: !(worse > was.p50 * share && worse > amount) });
    }
  }
  return lines;
}

if (process.send) await serve();
else {
  const together = checkout.includes("+");
  const arms = checkout.split(together ? "+" : ",");
  assert.ok(together || arms.length <= 2, "one checkout, or before,after");
  const keep = row => { rows.push(row); console.log(JSON.stringify(row)); };
  console.log(JSON.stringify({ node: process.version, os: [process.platform, release()], cpu: cpus()[0].model, cores: cpus().length, memory: totalmem(), rounds, seconds, frontend: Boolean(frontend) }));
  const rows = [];
  for (let round = 1; round <= Number(rounds); round++) {
    for (const count of sizes.split(",").map(Number)) {
      assert.ok(Number.isInteger(count) && count >= 1 && count <= 100);
      if (together) {
        // Another one starts first in every round.
        const order = arms.map((_, index) => arms[(index + round) % arms.length]);
        const env = { ...process.env, PERF_MEASURE_AT: String(Date.now() + 9000) };
        const measured = await Promise.all(order.map(arm => promisify(execFile)(process.execPath,
          [...process.execArgv, fileURLToPath(import.meta.url), arm, "1", seconds, String(count), frontend], { env })));
        measured.forEach(({ stdout }, index) => keep({ ...JSON.parse(stdout.trim().split("\n").at(-1)), round, checkout: order[index] }));
        continue;
      }
      for (const arm of round % 2 ? arms : arms.toReversed()) keep({ round, checkout: arm, ...await measure(count, arm) });
    }
  }
  for (const before of arms.slice(0, -1)) {
    const lines = verdict(rows, [before, arms.at(-1)]);
    for (const line of lines) console.log(JSON.stringify({ against: before, ...line }));
    if (lines.some(line => !line.ok)) process.exitCode = 1;
  }
}
