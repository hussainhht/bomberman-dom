import assert from "node:assert/strict";
import { once } from "node:events";
import test, { type TestContext } from "node:test";
import WebSocket from "ws";
import { createApplication } from "../../src/server/application.js";
import { trackConnections } from "../../src/server/connections.js";
import { createAuthoritativeDelivery } from "../../src/server/authoritative-delivery.js";
import { getRoom, getRoomByPlayer, getChatHistory } from "../../src/server/rooms.js";
import { createPlayAgainRequest } from "../../src/shared/protocol/lifecycle.js";
import { createLobbyMove } from "../../src/shared/protocol/lobby-movement.js";
import { createPlayerJoinMessage, createJoinByCodeMessage } from "../../src/shared/protocol/join.js";
import { createClockPingMessage } from "../../src/shared/protocol/clock.js";
import { parseCommonMessage, type CommonMessage } from "../../src/shared/protocol/common.js";
import { authorityState, fixtureCodec } from "../fixtures/authority.js";
import type { MatchDeparture } from "../../src/server/matches.js";

async function fixture(t: TestContext, nowMs: () => number) {
  const app = await createApplication();
  app.orchestrator.dispose(); // These tests still drive the retired modules.
  const logs: string[] = [];
  const departures: MatchDeparture[] = [];
  const connections = trackConnections(app.transport, line => logs.push(line), nowMs, { onMatchDeparture: departure => departures.push(departure) });
  const address = await app.listen({ host: "127.0.0.1", port: 0 });
  const clients: WebSocket[] = [];
  t.after(async () => { clients.forEach(client => client.terminate()); await app.close(); });
  return {
    connections, logs, departures, close: () => app.close(), origin: `http://127.0.0.1:${address.port}`,
    async connect(autoPong = true) {
      const socket = new WebSocket(`ws://127.0.0.1:${address.port}/ws`, { autoPong });
      clients.push(socket);
      const queue: CommonMessage[] = [];
      const waiters: { type: string; predicate: (message: CommonMessage) => boolean; resolve: (message: CommonMessage) => void }[] = [];
      socket.on("message", data => {
        const parsed = parseCommonMessage(data.toString()); assert.ok(parsed.ok);
        const message = parsed.message;
        const index = waiters.findIndex(w => w.type === message.type && w.predicate(message));
        if (index >= 0) waiters.splice(index, 1)[0]!.resolve(message);
        else { assert.ok(queue.length < 1000); queue.push(message); }
      });
      const next = (type: string, predicate: (message: CommonMessage) => boolean = () => true): Promise<CommonMessage> => {
        const index = queue.findIndex(message => message.type === type && predicate(message));
        if (index >= 0) return Promise.resolve(queue.splice(index, 1)[0]!);
        return new Promise(resolve => waiters.push({ type, predicate, resolve }));
      };
      await once(socket, "open");
      const identity = await next("player:connected");
      const playerId = identity.payload.playerId as string;
      let counter = 0;
      const id = () => `req_${++counter}`;
      const request = (message: object) => socket.send(JSON.stringify(message));
      const barrier = async () => { const requestId = id(); request(createClockPingMessage(requestId)); await next("clock:pong", m => m.requestId === requestId); };
      return { socket, playerId, next, request, id, barrier,
        async join(name: string, code?: string) {
          const requestId = id(); request(code ? createJoinByCodeMessage(name, code, requestId) : createPlayerJoinMessage(name, requestId));
          return next("player:joined", m => m.requestId === requestId);
        },
      };
    },
  };
}

test("native ping/pong keeps an idle peer healthy; a silent peer's deadline input cannot prevent one departure", { timeout: 5000 }, async t => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  let now = 0; const f = await fixture(t, () => now);
  const silent = await f.connect(false); const healthy = await f.connect();
  const joined = await silent.join("Silent"); await healthy.join("Healthy");
  await healthy.barrier();
  const room = getRoom(joined.roomId as string)!;
  for (let i = 1; i <= 9; i++) { now = i * 1000; t.mock.timers.tick(1000); await healthy.barrier(); }
  const closed = once(silent.socket, "close");
  now = 10_000;
  silent.request({ protocolVersion: 1, type: "chat:send", requestId: silent.id(), payload: { text: "Too late" } });
  await closed;
  await healthy.barrier();
  assert.equal(f.connections.has(silent.playerId), false);
  assert.equal(room.hostPlayerId, healthy.playerId); assert.equal(room.players.length, 1); assert.equal(room.deadlineMs, null);
  assert.deepEqual(getChatHistory(room.id), []);
  assert.equal(f.logs.filter(line => line.includes("disconnected: #1")).length, 1);
  assert.equal(healthy.socket.readyState, WebSocket.OPEN);
});

test("deadline wake starts once near the actual countdown deadline rather than up to a second after it", { timeout: 5000 }, async t => {
  const f = await fixture(t, () => performance.now());
  const first = await f.connect(); const second = await f.connect();
  const joined = await first.join("First"); await second.join("Second");
  const room = getRoom(joined.roomId as string)!;
  room.phase = "countdown"; room.deadlineMs = performance.now() + 125;
  const due = room.deadlineMs;
  await first.barrier(); // reschedule against the supplied test deadline
  const start = await first.next("game:start");
  const observed = performance.now();
  assert.ok(observed >= due, "must not start early");
  assert.ok(observed - due < 350, `start late by ${observed - due} ms`);
  assert.deepEqual(await second.next("game:start"), start);
  await first.barrier();
  assert.equal(f.logs.filter(line => line.startsWith("[match] started:")).length, 1);
});

test("oversize receiver failure retires membership immediately and preserves the approved 1009 close status", { timeout: 5000 }, async t => {
  const f = await fixture(t, () => performance.now());
  const bad = await f.connect(); const joined = await bad.join("Oversize");
  const closed = once(bad.socket, "close"); bad.socket.send("x".repeat(8193));
  assert.equal((await closed)[0], 1009);
  assert.equal(f.connections.has(bad.playerId), false); assert.equal(getRoom(joined.roomId as string), undefined);
  const healthy = await f.connect(); await healthy.join("Oversize"); assert.equal(healthy.socket.readyState, WebSocket.OPEN);
});

test("five real clients receive room-owned lobby positions; forged, duplicate and boarding inputs cannot move players", { timeout: 5000 }, async t => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  let now = 1000; const f = await fixture(t, () => now);
  const clients = await Promise.all(Array.from({ length: 5 }, () => f.connect()));
  const joined = [];
  for (let i = 0; i < clients.length; i++) joined.push(await clients[i]!.join(`Guest ${i}`));
  const room = getRoom(joined[0]!.roomId as string)!;
  assert.equal(room.players.length, 4); assert.notEqual(joined[4]!.roomId, room.id);
  const first = clients[0]!; const original = room.lobby!.positions[first.playerId]!.x;
  const move = createLobbyMove(room.id, 1, "right", first.id());
  first.request(move); await first.barrier();
  now += 100; t.mock.timers.tick(1000);
  const snapshot = await first.next("room:update", m => (m.payload.lobby as { positions: Record<string, { x: number }> } | undefined)?.positions[first.playerId]?.x !== original);
  for (const peer of clients.slice(1, 4)) assert.deepEqual(await peer.next("room:update", m => m.revision === snapshot.revision), snapshot);
  assert.ok(room.lobby!.positions[first.playerId]!.x > original);
  const expires = now + 500;
  first.request(move); // duplicate request never refreshes held input
  first.request({ ...createLobbyMove(room.id, 2, "left", first.id()), payload: { inputSeq: 2, direction: "left", x: 999, playerId: clients[1]!.playerId } });
  await first.next("system:error");
  now = expires; t.mock.timers.tick(1000); await first.barrier();
  assert.equal(room.lobby!.positions[first.playerId]!.direction, "none");
  const stopped = room.lobby!.positions[first.playerId]!.x;
  now = room.deadlineMs! - 3000;
  first.request(createLobbyMove(room.id, 3, "left", first.id())); await first.barrier();
  t.mock.timers.tick(1000);
  assert.equal(room.lobby!.positions[first.playerId]!.x, stopped);
  assert.equal(getRoomByPlayer(clients[4]!.playerId)?.players.length, 1);
});

test("a supplied authoritative final state enables one shared wire rematch, reservations, expiry notice and explicit started-destination rejection", { timeout: 5000 }, async t => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  let now = 1000; const f = await fixture(t, () => now);
  const clients = await Promise.all(Array.from({ length: 4 }, () => f.connect()));
  const source = (await clients[0]!.join("First")).roomId as string;
  for (let i = 1; i < 4; i++) await clients[i]!.join(`Member ${i}`);
  const old = getRoom(source)!; old.phase = "playing"; old.deadlineMs = null;
  const delivery = createAuthoritativeDelivery({ roomId: source, matchId: "match_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", rulesVersion: "transport-fixture-only", codec: fixtureCodec,
    connections: f.connections, nowMs: () => now, maxFrameBytes: 100_000, maxTransitionsPerStep: 16, stopSimulation() {} });
  t.after(() => delivery.dispose());
  const state = authorityState(old.players);
  delivery.start({ tick: 0, matchTimeMs: 0, state, outcome: null });
  for (const [id, player] of Object.entries(state.players)) if (id !== clients[1]!.playerId) { player.lives = 0; player.eliminated = true; }
  delivery.completeStep({ tick: 1, matchTimeMs: 1000 / 60, state, outcome: { kind: "winner", winnerPlayerId: clients[1]!.playerId, reason: "fixture_final" }, transitions: [], important: true });
  const final = await clients[0]!.next("game:end");
  for (const peer of clients.slice(1)) assert.deepEqual(await peer.next("game:end"), final);
  const requests = clients.slice(0, 2).map(peer => createPlayAgainRequest(source, peer.id()));
  clients.slice(0, 2).forEach((peer, i) => peer.request(requests[i]!));
  const results = await Promise.all(clients.slice(0, 2).map(peer => peer.next("request:result")));
  assert.ok(results.every(result => result.payload.status === "accepted"));
  const destination = getRoomByPlayer(clients[0]!.playerId)!;
  assert.equal(getRoomByPlayer(clients[1]!.playerId), destination);
  assert.notEqual(destination.code, old.code); assert.equal(destination.players.length, 2);
  assert.equal(destination.hostPlayerId, clients[0]!.playerId);
  assert.deepEqual(getChatHistory(destination.id), []);
  clients[0]!.request(requests[0]!);
  assert.deepEqual(await clients[0]!.next("request:result"), results[0]);
  assert.equal(destination.players.length, 2);
  const stranger = await f.connect(); stranger.request(createJoinByCodeMessage("Stranger", destination.code, stranger.id()));
  assert.equal((await stranger.next("system:error")).payload.code, "ROOM_RESERVED");
  now += 60_000; t.mock.timers.tick(1000);
  assert.equal((await clients[2]!.next("room:expired")).roomId, source);
  assert.equal(getRoom(source), undefined); assert.equal(clients[2]!.socket.readyState, WebSocket.OPEN);
  // Two returnees' original 20+10-second deadline has elapsed: explicit failure,
  // with no rerouting or restoration of the active participant.
  clients[2]!.request(createPlayAgainRequest(source, clients[2]!.id()));
  assert.equal((await clients[2]!.next("request:result")).payload.status, "rejected");
  assert.equal(getRoomByPlayer(clients[2]!.playerId), undefined);
});

test("one returnee can wait beyond results expiry; a healthy late return retains identity and joins that same room", { timeout: 5000 }, async t => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  let now = 1000; const f = await fixture(t, () => now);
  const first = await f.connect(); const second = await f.connect();
  const source = (await first.join("First")).roomId as string; await second.join("Second");
  const room = getRoom(source)!; room.phase = "playing"; room.deadlineMs = null;
  const delivery = createAuthoritativeDelivery({ roomId: source, matchId: "match_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", rulesVersion: "fixture", codec: fixtureCodec,
    connections: f.connections, nowMs: () => now, maxFrameBytes: 100_000, maxTransitionsPerStep: 4, stopSimulation() {} });
  t.after(() => delivery.dispose());
  const state = authorityState(room.players); delivery.start({ tick: 0, matchTimeMs: 0, state, outcome: null });
  for (const player of Object.values(state.players)) { player.lives = 0; player.eliminated = true; }
  delivery.completeStep({ tick: 1, matchTimeMs: 1000 / 60, state, outcome: { kind: "draw", winnerPlayerId: null, reason: "fixture_final" }, transitions: [], important: true });
  first.request(createPlayAgainRequest(source, first.id())); await first.next("request:result");
  const target = getRoomByPlayer(first.playerId)!;
  now = 61_000; t.mock.timers.tick(1000); await second.next("room:expired");
  assert.equal(getRoom(source), undefined); assert.equal(getRoomByPlayer(second.playerId), undefined);
  second.request(createPlayAgainRequest(source, second.id()));
  assert.equal((await second.next("request:result")).payload.status, "accepted");
  assert.equal(getRoomByPlayer(second.playerId), target); assert.equal(target.players.length, 2);
  assert.equal(f.connections.get(second.playerId)?.socket.readyState, WebSocket.OPEN);
  assert.equal(target.deadlineMs, 81_000);
});

test("active socket closure produces one normalized rule departure; shutdown/recreation releases old memberships and never restores an identity", { timeout: 5000 }, async t => {
  const f = await fixture(t, () => performance.now());
  const first = await f.connect(); const second = await f.connect();
  const source = (await first.join("First")).roomId as string; await second.join("Second");
  const room = getRoom(source)!; room.phase = "countdown"; room.deadlineMs = performance.now() + 30;
  await first.barrier(); await first.next("game:start");
  const closed = once(second.socket, "close"); second.socket.close(); await closed;
  await first.barrier();
  assert.equal(f.departures.length, 1); assert.equal(f.departures[0]!.playerId, second.playerId);
  assert.equal(f.departures[0]!.roomId, source); assert.ok(f.departures[0]!.serverTimeMs >= 0);
  await f.close(); assert.equal(getRoom(source), undefined); assert.equal(f.connections.size, 0);
  const restarted = await fixture(t, () => performance.now());
  const fresh = await restarted.connect(); assert.notEqual(fresh.playerId, first.playerId);
  fresh.request(createJoinByCodeMessage("First", room.code, fresh.id()));
  assert.equal((await fresh.next("system:error")).payload.code, "ROOM_NOT_FOUND");
  assert.equal((await fetch(`${restarted.origin}/health`)).status, 200);
  await fresh.join("First"); assert.notEqual(getRoomByPlayer(fresh.playerId)?.id, source);
});
