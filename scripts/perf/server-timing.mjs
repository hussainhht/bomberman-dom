// Node 24: node --import tsx scripts/perf/server-timing.mjs [seconds] [stall-ms] [players-per-room] [rooms]
// The server and real loopback WebSocket peers share one process. A stall burns
// that process's event loop. PERF_SERVER_SOURCE can point at another source tree.
import { once } from 'node:events';
import { resolve } from 'node:path';
import { monitorEventLoopDelay, performance } from 'node:perf_hooks';
import { setTimeout as wait } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import WebSocket from 'ws';

const [seconds = 10, stallMs = 0, playerCount = 4, roomCount = 1] = process.argv.slice(2).map(Number);
if (!Number.isFinite(seconds) || seconds < 2 || !Number.isFinite(stallMs) || stallMs < 0 || stallMs > 5000 ||
    ![2, 4].includes(playerCount) || !Number.isSafeInteger(roomCount) || roomCount < 1) {
  throw new Error('Use at least two seconds, a stall of 0–5,000 ms, two or four players per room, and at least one room');
}

const source = process.env.PERF_SERVER_SOURCE
  ? pathToFileURL(resolve(process.env.PERF_SERVER_SOURCE, 'server/application.ts')).href
  : new URL('../../src/server/application.ts', import.meta.url).href;
const { createApplication } = await import(source);
const app = await createApplication({ enableOrchestrator: true, orchestratorOptions: { lobbyWaitMs: 0, countdownDurationMs: 600 } });
const server = app.orchestrator;
const histogram = monitorEventLoopDelay({ resolution: 5 });
const peers = [];
const publications = new Map();
const serialization = [];
const broadcasts = [];
const startBroadcasts = [];
const steps = [];
const hosts = [];
let maxBufferedBytes = 0;
let stalls = 0;
let totalStallWallMs = 0;
let moveTimer;
let stallTimer;
const isPublication = value => value && ['game:start', 'game:update', 'game:end'].includes(value.type);
const publicationKey = message => `${message.matchId}:${message.seq}`;

// Instrument this process only. The wrappers keep the original receiver, data
// and synchronous call order and deliberately run on both comparison revisions.
const stringify = JSON.stringify;
const broadcast = server.broadcastToRoom;
const tick = server.onMatchTick;
JSON.stringify = function (value, ...args) {
  if (!isPublication(value)) return stringify(value, ...args);
  const started = performance.now();
  const text = stringify(value, ...args);
  serialization.push(performance.now() - started);
  return text;
};
server.broadcastToRoom = function (roomId, message) {
  if (!isPublication(message)) return broadcast.call(this, roomId, message);
  const started = performance.now();
  publications.set(publicationKey(message), { started, bytes: 0, deliveries: [], matchId: message.matchId });
  const result = broadcast.call(this, roomId, message);
  const elapsed = performance.now() - started;
  broadcasts.push(elapsed);
  if (message.type === 'game:start') startBroadcasts.push(elapsed);
  return result;
};
server.onMatchTick = function (...args) {
  const started = performance.now();
  const result = tick.apply(this, args);
  steps.push(performance.now() - started);
  return result;
};

function send(peer, type, payload, extra = {}) {
  peer.socket.send(JSON.stringify({ protocolVersion: 1, type, payload, ...extra }));
}

async function connect(addr, index) {
  const socket = new WebSocket(addr);
  const peer = { socket, seq: 0, lastSeq: 0, matchId: null, publications: 0, lost: 0 };
  peers.push(peer);
  socket.on('message', raw => {
    const receivedAt = performance.now();
    const message = JSON.parse(raw.toString('utf8'));
    if (!isPublication(message)) return;
    const entry = publications.get(publicationKey(message));
    entry.bytes = raw.length;
    entry.deliveries.push(receivedAt - entry.started);
    if (peer.lastSeq && message.seq !== peer.lastSeq + 1) peer.lost++;
    peer.lastSeq = message.seq;
    peer.publications++;
    peer.matchId = message.matchId;
    if (index === 0) {
      if (message.type === 'game:start') peer.firstAt = receivedAt;
      peer.lastAt = receivedAt;
      peer.lastTick = message.tick;
      peer.lastMatchTimeMs = message.matchTimeMs;
    }
  });
  await once(socket, 'open');
  return peer;
}

async function startRoom(url, roomIndex) {
  const group = await Promise.all(Array.from({ length: playerCount }, (_, index) => connect(url, index)));
  const host = group[0];
  const created = nextMessage(host.socket, msg => msg.type === 'request:result' && msg.requestId === 'perf_create');
  send(host, 'player:join', { nickname: `Perf${roomIndex}P0`, mode: 'create_lobby' }, { requestId: 'perf_create' });
  const { roomId, roomCode } = (await created).payload.data;
  const selected = nextMessage(host.socket, msg => msg.type === 'request:result' && msg.requestId === 'req_2');
  send(host, 'room:set-map-size', { mapSize: 15 }, { roomId, requestId: 'req_2' });
  if ((await selected).payload.status !== 'accepted') throw new Error('Host map size selection failed');
  for (const [index, peer] of group.entries()) {
    if (index === 0) continue;
    send(peer, 'player:join', { nickname: `Perf${roomIndex}P${index}`, mode: 'code', code: roomCode }, { requestId: `perf_join_${index}` });
  }
  return host;
}

async function nextMessage(socket, matches) {
  const timeout = AbortSignal.timeout(2_000);
  for (;;) {
    const [raw] = await once(socket, 'message', { signal: timeout });
    const message = JSON.parse(raw.toString('utf8'));
    if (matches(message)) return message;
  }
}

function distribution(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const total = values.reduce((sum, v) => sum + v, 0);
  const q = p => sorted[Math.ceil(sorted.length * p) - 1] ?? null;
  return { count: values.length, totalMs: total, meanMs: values.length ? total / values.length : null, p50Ms: q(0.50), p95Ms: q(0.95), p99Ms: q(0.99), maxMs: q(1) };
}

try {
  const { port } = await app.listen({ host: '127.0.0.1', port: 0 });
  const url = `ws://127.0.0.1:${port}/ws`;
  hosts.push(...await Promise.all(Array.from({ length: roomCount }, (_, index) => startRoom(url, index))));
  const deadline = performance.now() + 2_000;
  while (peers.some(peer => !peer.matchId) && performance.now() < deadline) await wait(5);
  if (peers.some(peer => !peer.matchId)) throw new Error('Match start not received by every peer');
  histogram.enable();
  const utilization = performance.eventLoopUtilization();
  const cpuStart = process.cpuUsage();
  const measuredAt = performance.now();
  let slots = 0;
  moveTimer = setInterval(() => {
    const slot = Math.floor(slots++ / 8);
    peers.forEach((peer, index) => send(peer, 'player:move', { inputSeq: ++peer.seq, direction: (slot + index) % 2 ? 'left' : 'right' }, { matchId: peer.matchId }));
    for (const peer of app.transport.clients) maxBufferedBytes = Math.max(maxBufferedBytes, peer.bufferedAmount);
  }, 100);
  if (stallMs > 0) {
    stallTimer = setInterval(() => {
      const started = performance.now();
      while (performance.now() - started < stallMs) { /* deliberate event-loop stall */ }
      stalls++;
      totalStallWallMs += performance.now() - started;
    }, Math.max(1000, stallMs + 500));
  }
  await wait(seconds * 1000);
  histogram.disable();

  // The wrappers above replace two private methods by name. If a refactor stops
  // calling them, fail instead of reporting times for work nobody measured.
  const executed = server.getMatchTiming?.().executedSteps;
  if (!steps.length || !broadcasts.length || broadcasts.length !== publications.size ||
      (executed !== undefined && steps.length !== executed)) {
    throw new Error(`Instrumentation missed work: ${steps.length} of ${executed} steps, ${broadcasts.length} broadcasts`);
  }

  const publicationRows = [...publications.values()];
  const loopUtilization = performance.eventLoopUtilization(utilization);
  const cpu = process.cpuUsage(cpuStart);
  const measuredMs = performance.now() - measuredAt;
  const payloadBytes = publicationRows.reduce((sum, row) => sum + row.bytes, 0);
  const broadcastMs = broadcasts.reduce((sum, ms) => sum + ms, 0);
  const stepMs = steps.reduce((sum, ms) => sum + ms, 0);
  const toMs = nanoseconds => nanoseconds / 1e6;
  const roomResults = hosts.map(host => {
    const wallMs = host.lastAt - host.firstAt;
    const rows = publicationRows.filter(row => row.matchId === host.matchId);
    const payloadBytes = rows.reduce((sum, row) => sum + row.bytes, 0);
    return {
      wallMs, logicalMs: host.lastMatchTimeMs, lastTick: host.lastTick,
      ticksPerWallSecond: host.lastTick / wallMs * 1000,
      updatesPerWallSecond: (rows.length - 1) / wallMs * 1000,
      payloadBytes, payloadBytesPerSecondPerPeer: payloadBytes / wallMs * 1000,
    };
  });
  console.log(JSON.stringify({
    node: process.version, platform: process.platform, seconds, playerCount, roomCount, stallMs, stalls, totalStallWallMs,
    ...roomResults[0], roomResults, allRoomPayloadBytes: payloadBytes,
    peerPublicationCounts: peers.map(peer => peer.publications), peerSequenceGaps: peers.map(peer => peer.lost),
    serverBufferedBytesMaxSample: maxBufferedBytes,
    scheduler: server.getMatchTiming?.() ?? null,
    cpu: { userMs: cpu.user / 1000, systemMs: cpu.system / 1000, percentOfOneCore: (cpu.user + cpu.system) / measuredMs / 10, measuredMs },
    eventLoop: { utilization: loopUtilization.utilization, p50Ms: toMs(histogram.percentile(50)), p95Ms: toMs(histogram.percentile(95)), p99Ms: toMs(histogram.percentile(99)), maxMs: toMs(histogram.max) },
    stepInclusive: distribution(steps),
    // Start broadcast is outside any tick. The remaining measured broadcasts
    // are nested inside ticks. Private responses and rule/snapshot work remain.
    stepExcludingMatchBroadcastTotalMs: stepMs - broadcastMs + startBroadcasts.reduce((sum, ms) => sum + ms, 0),
    broadcastInclusive: distribution(broadcasts),
    stringifyNestedInBroadcast: distribution(serialization),
    stringifyCallsPerPublication: serialization.length / publicationRows.length,
    loopbackPublishToReceive: distribution(publicationRows.flatMap(row => row.deliveries)),
  }, null, 2));
} finally {
  clearInterval(moveTimer);
  clearInterval(stallTimer);
  JSON.stringify = stringify;
  for (const { socket } of peers) socket.terminate();
  await app.close();
}
