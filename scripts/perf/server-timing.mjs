// Run with Node 24: node --import tsx scripts/perf/server-timing.mjs [seconds] [stall-ms] [players]
// The real server and loopback WebSocket peers share this process. Optional stalls
// occupy its event loop once per second and expose how much time the ticker loses.
import { once } from 'node:events';
import { monitorEventLoopDelay, performance } from 'node:perf_hooks';
import { setTimeout as wait } from 'node:timers/promises';
import WebSocket from 'ws';
import { createApplication } from '../../src/server/application.ts';

const [seconds = 10, stallMs = 0, playerCount = 4] = process.argv.slice(2).map(Number);
if (!Number.isFinite(seconds) || seconds < 2 || !Number.isFinite(stallMs) || stallMs < 0 || stallMs >= 1000 || ![2, 4].includes(playerCount)) {
  throw new Error('Use at least two seconds, a stall of 0–999 ms, and two or four players');
}

const app = await createApplication({ enableOrchestrator: true, orchestratorOptions: { countdownDurationMs: 600 } });
const server = app.orchestrator;
const histogram = monitorEventLoopDelay({ resolution: 5 });
const peers = [];
const publications = new Map();
const serialization = [];
const broadcasts = [];
const steps = [];
let maxBufferedBytes = 0;
let gameStarted = false;
let nextPublicationAt;
let lastTick = 0;
let lastMatchTimeMs = 0;
let firstAt;
let lastAt;
let stalls = 0;
let totalStallWallMs = 0;
let moveTimer;
let stallTimer;

// Instrument this process only. The wrappers keep the original receiver, data
// and synchronous call order and deliberately run on both comparison revisions.
const stringify = JSON.stringify;
const broadcast = server.broadcastToRoom;
const tick = server.onMatchTick;
JSON.stringify = function (value, ...args) {
  const frames = value?.type && ['game:start', 'game:update', 'game:end'].includes(value.type);
  if (!frames) return stringify(value, ...args);
  const started = performance.now();
  const text = stringify(value, ...args);
  serialization.push(performance.now() - started);
  return text;
};
server.broadcastToRoom = function (roomId, message) {
  if (!['game:start', 'game:update', 'game:end'].includes(message.type)) return broadcast.call(this, roomId, message);
  const started = performance.now();
  publications.set(message.seq, { started, bytes: 0, deliveries: [] });
  const result = broadcast.call(this, roomId, message);
  broadcasts.push(performance.now() - started);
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
    if (!['game:start', 'game:update', 'game:end'].includes(message.type)) return;
    const entry = publications.get(message.seq);
    entry.bytes = raw.length;
    entry.deliveries.push(receivedAt - entry.started);
    if (peer.lastSeq && message.seq !== peer.lastSeq + 1) peer.lost++;
    peer.lastSeq = message.seq;
    peer.publications++;
    peer.matchId = message.matchId;
    if (index === 0) {
      if (message.type === 'game:start') {
        firstAt = receivedAt;
        gameStarted = true;
      }
      lastAt = receivedAt;
      lastTick = message.tick;
      lastMatchTimeMs = message.matchTimeMs;
    }
  });
  await once(socket, 'open');
  return peer;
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
  for (let index = 0; index < playerCount; index++) await connect(url, index);
  const host = peers[0];
  const created = nextMessage(host.socket, msg => msg.type === 'request:result' && msg.requestId === 'perf_create');
  send(host, 'player:join', { nickname: 'Perf0', mode: 'create_lobby' }, { requestId: 'perf_create' });
  const { roomId, roomCode } = (await created).payload.data;
  const selected = nextMessage(host.socket, msg => msg.type === 'request:result' && msg.requestId === 'req_2');
  send(host, 'room:set-map-size', { mapSize: 15 }, { roomId, requestId: 'req_2' });
  if ((await selected).payload.status !== 'accepted') throw new Error('Host map size selection failed');
  for (const [index, peer] of peers.entries()) {
    if (index === 0) continue;
    send(peer, 'player:join', { nickname: `Perf${index}`, mode: 'code', code: roomCode }, { requestId: `perf_join_${index}` });
  }
  const deadline = performance.now() + 2_000;
  while ((!gameStarted || peers.some(peer => !peer.matchId)) && performance.now() < deadline) await wait(5);
  if (!gameStarted || peers.some(peer => !peer.matchId)) throw new Error('Match start not received by every peer');
  histogram.enable();
  const utilization = performance.eventLoopUtilization();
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
    }, 1000);
  }
  await wait(seconds * 1000);
  histogram.disable();

  const publicationRows = [...publications.values()];
  const wallMs = lastAt - firstAt;
  const loopUtilization = performance.eventLoopUtilization(utilization);
  const payloadBytes = publicationRows.reduce((sum, row) => sum + row.bytes, 0);
  const broadcastMs = broadcasts.reduce((sum, ms) => sum + ms, 0);
  const stepMs = steps.reduce((sum, ms) => sum + ms, 0);
  const toMs = nanoseconds => nanoseconds / 1e6;
  console.log(JSON.stringify({
    node: process.version, platform: process.platform, seconds, playerCount, stallMs, stalls, totalStallWallMs,
    wallMs, logicalMs: lastMatchTimeMs, lastTick, ticksPerWallSecond: lastTick / wallMs * 1000,
    updatesPerWallSecond: (publicationRows.length - 1) / wallMs * 1000,
    payloadBytes, payloadBytesPerSecondPerPeer: payloadBytes / wallMs * 1000,
    peerPublicationCounts: peers.map(peer => peer.publications), peerSequenceGaps: peers.map(peer => peer.lost),
    serverBufferedBytesMaxSample: maxBufferedBytes,
    eventLoop: { utilization: loopUtilization.utilization, p50Ms: toMs(histogram.percentile(50)), p95Ms: toMs(histogram.percentile(95)), p99Ms: toMs(histogram.percentile(99)), maxMs: toMs(histogram.max) },
    stepInclusive: distribution(steps),
    // Start broadcast is outside any tick. The remaining measured broadcasts
    // are nested inside ticks. Private responses and rule/snapshot work remain.
    stepExcludingMatchBroadcastTotalMs: stepMs - broadcastMs + broadcasts[0],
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
