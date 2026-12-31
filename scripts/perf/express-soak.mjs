// node --expose-gc --import tsx scripts/perf/express-soak.mjs [minutes] [checkout] [built frontend]
// One server stays up while four players play one round after another: move, chat, pause, lose a
// connection and take the seat back, bomb each other until the match ends, and start a rematch.
// Meanwhile other connections come and go. After each round nothing may be left.
// With a built frontend, the page is loaded once a second as well, fresh and unchanged.
import assert from "node:assert/strict";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import { connect as openSocket } from "node:net";
import { resolve } from "node:path";
import { monitorEventLoopDelay } from "node:perf_hooks";
import { setTimeout as delay } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import WebSocket from "ws";

/** Each round also opens 200 connections, so a leak of 1 KiB for each of them is far above this. */
const MAX_GROWTH_KIB_PER_ROUND = 64;
/** The first rounds fill caches and compile code. */
const WARM_UP_ROUNDS = 4;

const [minutes = "15", checkout = ".", frontend = ""] = process.argv.slice(2);

// Timers started by the server's own code. Node's list leaves out the ones that do not keep the
// process alive, which are most of them, and would count the timers of this script's HTTP client.
const timers = new Set();
for (const [start, stop] of [["setTimeout", "clearTimeout"], ["setInterval", "clearInterval"]]) {
  const create = globalThis[start], cancel = globalThis[stop];
  globalThis[start] = (callback, ...rest) => {
    const timer = create((...args) => { if (start === "setTimeout") timers.delete(timer); callback(...args); }, ...rest);
    if (/[\\/]src[\\/]server[\\/]/.test(new Error().stack)) timers.add(timer);
    return timer;
  };
  globalThis[stop] = timer => { timers.delete(timer); cancel(timer); };
}

const { createApplication } = await import(pathToFileURL(resolve(checkout, "src/server/application.ts")).href);
const app = await createApplication({ enableOrchestrator: true, frontendDir: frontend ? resolve(frontend) : null,
  orchestratorOptions: { createSeed: () => 42, seatHoldMs: 1_000, countdownDurationMs: 300, resumeCountdownMs: 500 } });
const server = app.orchestrator;
const { port } = await app.listen({ host: "127.0.0.1", port: 0 });
const standingTimers = timers.size;
const loop = monitorEventLoopDelay({ resolution: 10 });
const start = performance.now();
const signal = () => AbortSignal.timeout(10_000);
const report = row => console.log(JSON.stringify({ elapsedSeconds: (performance.now() - start) / 1000, ...row }));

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

/** Ten connections that ask for the time and leave, and ten upgrades to an address that does not exist. */
async function passersBy() {
  await Promise.all(Array.from({ length: 10 }, async () => {
    const socket = new WebSocket(`ws://127.0.0.1:${port}/ws`);
    await once(socket, "open", { signal: signal() });
    socket.send(JSON.stringify({ protocolVersion: 1, type: "clock:ping", payload: {}, requestId: "req_1" }));
    await once(socket, "message", { signal: signal() });
    socket.close();
    await once(socket, "close", { signal: signal() });
  }));
  await Promise.all(Array.from({ length: 10 }, async () => {
    const socket = openSocket({ host: "127.0.0.1", port });
    socket.write("GET /nope HTTP/1.1\r\nHost: localhost\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n\r\n");
    socket.resume();
    await once(socket, "close", { signal: signal() });
  }));
}

async function connect() {
  const socket = new WebSocket(`ws://127.0.0.1:${port}/ws`);
  const peer = { socket, last: {}, counts: {}, results: new Map(), seq: undefined, inputSeq: 0 };
  let counter = 0;
  socket.on("message", raw => {
    const message = JSON.parse(raw);
    peer.last[message.type] = message;
    peer.counts[message.type] = (peer.counts[message.type] ?? 0) + 1;
    if (message.type === "request:result") peer.results.set(message.requestId, message.payload);
    if (message.type === "game:start") peer.seq = message.seq;
    if (message.type === "game:update") {
      assert.equal(message.seq, peer.seq + 1, "no update may be missed");
      peer.seq = message.seq;
    }
  });
  peer.send = (type, payload = {}, context = {}) => {
    const requestId = `req_${++counter}`;
    socket.send(JSON.stringify({ protocolVersion: 1, type, payload, requestId, ...context }));
    return requestId;
  };
  peer.ask = async (...message) => {
    const id = peer.send(...message);
    await until(() => peer.results.has(id), `an answer to ${message[0]}`);
    return peer.results.get(id);
  };
  await once(socket, "open", { signal: signal() });
  return peer;
}

async function until(done, what, ms = 10_000) {
  const deadline = performance.now() + ms;
  while (!done()) {
    assert.ok(performance.now() < deadline, `timed out waiting for ${what}`);
    await delay(5);
  }
}

async function round() {
  const peers = [];
  const latencies = [];
  async function everySecond() {
    const second = delay(1_000);
    const sent = performance.now();
    const response = await fetch(`http://127.0.0.1:${port}/health`);
    assert.deepEqual(await response.json(), { status: "ok" });
    latencies.push(performance.now() - sent);
    await loadPage();
    await second;
  }
  try {
    let seat;
    for (let i = 0; i < 4; i++) {
      const peer = await connect();
      peers.push(peer);
      const { status, data } = await peer.ask("player:join", { nickname: `Soak${i}`, ...(seat ? { mode: "code", code: seat.roomCode } : { mode: "create_lobby" }) });
      assert.equal(status, "accepted");
      peer.seatToken = data.seatToken;
      seat ??= data;
    }
    const started = count => until(() => peers.every(peer => peer.counts["game:start"] >= count), `match ${count}`);
    await started(1);
    const room = { roomId: seat.roomId };
    const match = { ...room, matchId: peers[0].last["game:start"].matchId };
    const move = (peer, direction) => peer.send("player:move", { inputSeq: ++peer.inputSeq, direction }, match);

    for (let second = 0; second < 10; second++) {
      peers.forEach((peer, i) => move(peer, ["right", "down", "left", "up"][(second + i) % 4]));
      peers[second % 4].send("chat:send", { text: `second ${second}` }, room);
      await Promise.all([everySecond(), passersBy()]);
      if (second === 3) {
        assert.equal((await peers[0].ask("game:pause-request", {}, match)).status, "accepted");
        const { voteId } = peers[0].last["game:pause-state"].payload.pause;
        for (const peer of peers.slice(1)) await peer.ask("game:pause-vote", { voteId, accept: true }, match);
        const phase = name => until(() => peers.every(peer => peer.last["game:pause-state"]?.payload.pause.phase === name), name);
        await phase("paused");
        await peers[0].ask("game:resume-request", { voteId }, match);
        await phase("running");
      }
      if (second === 6) {
        const lost = peers[1];
        lost.socket.terminate();
        await until(() => [...server.getRooms().values()].some(room => room.players.some(player => player.away)), "the lost player");
        const back = await connect();
        assert.equal((await back.ask("player:resume", { seatToken: lost.seatToken })).status, "accepted");
        await until(() => back.last["game:start"], "the running match");
        peers[1] = back;
      }
    }
    for (const peer of peers) move(peer, "none");
    for (let second = 0; !peers.every(peer => peer.last["game:end"]); second++) {
      assert.ok(second < 60, "the match must end");
      for (const peer of peers) peer.send("player:bomb", {}, match);
      await everySecond();
    }
    const updates = Math.min(...peers.map(peer => peer.seq));
    for (const [i, peer] of peers.entries()) {
      delete peer.last["game:start"];
      assert.equal((await peer.ask("player:join", { mode: "rematch", nickname: `Soak${i}` })).status, "accepted");
    }
    await until(() => peers.every(peer => peer.last["game:start"]), "the rematch");
    await everySecond();
    latencies.sort((a, b) => a - b);
    return { updates, httpP95Ms: latencies[Math.ceil(latencies.length * 0.95) - 1] };
  } finally {
    for (const { socket } of peers) socket.terminate();
  }
}

/** Heap kept per round after the warm-up: the slope of a straight line through the values. */
function growthKiB(heaps) {
  const values = heaps.slice(WARM_UP_ROUNDS);
  const middle = (values.length - 1) / 2, mean = values.reduce((a, b) => a + b, 0) / values.length;
  const slope = values.reduce((sum, value, i) => sum + (i - middle) * (value - mean), 0) / values.reduce((sum, _, i) => sum + (i - middle) ** 2, 0);
  return slope / 1024;
}

const heaps = [];
let finished = false;
try {
  for (let cycle = 1; performance.now() - start < Number(minutes) * 60_000; cycle++) {
    loop.enable();
    const match = await round();
    // Lost seats are held for a second, and the list of rooms is sent a moment later.
    await until(() => app.transport.clients.size === 0 && server.getRooms().size === 0 && timers.size === standingTimers, "an empty server");
    loop.disable();
    const { rooms, activeRooms, discardedSteps } = server.getMatchTiming();
    const open = app.transport.clients.size;
    assert.deepEqual([open, rooms, activeRooms], [0, 0, 0], "connections, rooms and matches left");
    await delay(100); // Lets closed sockets finish.
    global.gc?.();
    const { rss, heapUsed } = process.memoryUsage();
    heaps.push(heapUsed);
    report({ cycle, ...match, open, rooms, activeRooms, serverTimers: timers.size, discardedSteps, rss, heapUsed,
      loopP95Ms: loop.percentile(95) / 1e6, connectionListeners: app.transport.listenerCount("connection") });
    loop.reset();
  }
  finished = true;
} finally {
  await app.close();
  const judged = Boolean(global.gc) && heaps.length >= WARM_UP_ROUNDS + 4;
  const growth = judged ? growthKiB(heaps) : null;
  const ok = finished && !(growth > MAX_GROWTH_KIB_PER_ROUND) && timers.size === 0;
  report({ closed: !app.server.listening, open: app.transport.clients.size, rooms: server.getRooms().size, timersLeft: timers.size,
    connectionListeners: app.transport.listenerCount("connection"), rounds: heaps.length,
    growthKiBPerRound: growth, limitKiBPerRound: judged ? MAX_GROWTH_KIB_PER_ROUND : "not judged: too few rounds or no --expose-gc", ok });
  if (!ok) process.exitCode = 1;
}
