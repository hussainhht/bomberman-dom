import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import test, { type TestContext } from "node:test";
import WebSocket from "ws";
import { createInputController, type KeyTransition, type RefreshScheduler } from "../../src/client/input/controller.js";
import { createRequestSender } from "../fixtures/legacy-requests.js";
import { trackConnections } from "../../src/server/connections.js";
import { createGameWebSocketServer } from "../../src/server/realtime/transport.js";
import { parseCommonMessage, type CommonMessage } from "../../src/shared/protocol/common.js";
import { createPlayerMoveMessage, readGameStart, readGameUpdate, type GameStartMessage, type GameUpdateMessage, type MoveDirection } from "../../src/shared/protocol/game.js";
import { isLobbyRoomUpdateMessage, isPlayerJoinedMessage, isSystemErrorMessage } from "../../src/shared/protocol/room.js";

// Real sockets, the real request sender and Bader's real input controller against the
// real server and Qasim's movement rules. Server session time is the real monotonic
// clock plus a test-controlled jump, so the 30 s lobby timers are crossed without sleeping.
const nodeScheduler: RefreshScheduler = {
  after(delay, callback) {
    const timer = setTimeout(callback, delay);
    return () => clearTimeout(timer);
  },
};
const key = (code: string, type: KeyTransition["type"] = "keydown"): KeyTransition => ({
  type, code, key: code, location: 0, repeat: false, isComposing: false, altKey: false, ctrlKey: false, metaKey: false,
});
const sleep = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

async function fixture(t: TestContext) {
  const server = createServer();
  const transport = createGameWebSocketServer(server);
  let jumpMs = 0;
  const connections = trackConnections(transport, () => {}, () => performance.now() + jumpMs);
  const sockets: WebSocket[] = [];
  const disposers: (() => void)[] = [];
  t.after(async () => {
    for (const dispose of disposers) dispose();
    const closing = [...transport.clients].map(socket => once(socket, "close"));
    for (const socket of sockets) socket.terminate();
    for (const socket of transport.clients) socket.terminate();
    await Promise.all(closing);
    await new Promise<void>(resolve => transport.close(() => resolve()));
    await new Promise<void>(resolve => server.close(() => resolve()));
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");

  async function client() {
    const socket = new WebSocket(`ws://127.0.0.1:${address && typeof address !== "string" ? address.port : 0}/ws`);
    sockets.push(socket);
    const sender = createRequestSender(socket as unknown as Parameters<typeof createRequestSender>[0]);
    const messages: CommonMessage[] = [];
    const frames: string[] = [];
    let room: CommonMessage | undefined;
    let playerId = "";
    socket.on("message", data => {
      const text = data.toString();
      frames.push(text);
      const parsed = parseCommonMessage(text);
      assert.ok(parsed.ok);
      messages.push(parsed.message);
      if (parsed.message.type === "player:connected") playerId = parsed.message.payload.playerId as string;
      if (isLobbyRoomUpdateMessage(parsed.message)) room = parsed.message;
    });
    await once(socket, "open");
    const until = async (done: () => boolean, label = "condition") => {
      const deadline = performance.now() + 6000;
      while (!done()) {
        assert.ok(performance.now() < deadline, `timed out waiting for ${label}`);
        await sleep(10);
      }
    };
    await until(() => playerId !== "", "player:connected");
    const self = {
      socket, sender, messages, frames, until,
      get id() { return playerId; },
      get room() { return room; },
      get start(): GameStartMessage | undefined { return messages.map(m => (m.type === "game:start" ? readGameStart(m) : undefined)).find(Boolean); },
      updates(): GameUpdateMessage[] { return messages.flatMap(m => (m.type === "game:update" ? [readGameUpdate(m)!] : [])); },
      latest: () => self.updates().at(-1),
      me: () => self.latest()?.payload.state.players[playerId],
      join: async (nickname: string, mode: "create" | { code: string }) => {
        const before = messages.length;
        const result = mode === "create" ? sender.createLobby(nickname) : sender.joinByCode(nickname, mode.code);
        assert.ok(result.ok);
        await until(() => messages.slice(before).some(m => isPlayerJoinedMessage(m) || isSystemErrorMessage(m)), "join result");
        assert.ok(messages.slice(before).some(isPlayerJoinedMessage), JSON.stringify(messages.slice(before)));
        await until(() => room !== undefined, "room:update");
      },
      send: (message: object) => socket.send(JSON.stringify(message)),
    };
    return self;
  }
  return { client, jump: (ms: number) => { jumpMs += ms; }, disposers };
}

async function twoRooms(t: TestContext) {
  const { client, jump, disposers } = await fixture(t);
  const [a, b, c, d] = await Promise.all([client(), client(), client(), client()]);
  await a!.join("Walter", "create");
  await c!.join("Hank", "create");
  await Promise.all([
    b!.join("Jesse", { code: a!.room!.payload.code as string }),
    d!.join("Gus", { code: c!.room!.payload.code as string }),
  ]);
  jump(20_001); // both rooms' waiting deadlines
  await Promise.all([a, b, c, d].map(x => x!.until(() => x!.room?.payload.phase === "countdown", "countdown")));
  jump(10_001); // both countdowns
  await Promise.all([a, b, c, d].map(x => x!.until(() => x!.start !== undefined, "game:start")));
  return { a: a!, b: b!, c: c!, d: d!, jump, disposers };
}

function matchInput(matchId: string, sender: ReturnType<typeof createRequestSender>) {
  return createInputController({
    scheduler: nodeScheduler,
    destination: {
      contextId: matchId,
      usable: () => true,
      combat: false,
      commands: { move: direction => sender.move(matchId, direction), bomb() {} },
    },
  });
}

test("two real clients in one room see the same server-calculated positions; another room sees none of it", { timeout: 30_000 }, async t => {
  const { a, b, c, d, disposers } = await twoRooms(t);
  const start = a.start!;
  // Both room members hold identical start data; the other room has its own match.
  assert.deepEqual(b.start, start);
  assert.notEqual(c.start!.matchId, start.matchId);
  assert.deepEqual(Object.keys(start.payload.state.players), [a.id, b.id]);
  assert.deepEqual([start.payload.state.players[a.id]!.x, start.payload.state.players[a.id]!.y], [1.5, 1.5]);
  assert.equal(a.frames.find(f => f.includes('"game:start"')), b.frames.find(f => f.includes('"game:start"')));

  // Walter's real input path: Bader's controller -> request sender -> socket.
  const walter = matchInput(start.matchId, a.sender);
  disposers.push(() => walter.dispose());
  walter.setFocused(true);
  walter.handle(key("KeyD"));
  await sleep(450); // about 1.3 tiles of server-simulated travel, with 100 ms refreshes
  walter.handle(key("KeyD", "keyup"));
  await a.until(() => a.me()?.movement.direction === "none" && a.me()!.movement.settledInputSeq === a.me()!.movement.acceptedInputSeq && a.me()!.movement.acceptedInputSeq >= 2, "stop settled");
  await b.until(() => b.latest()?.seq === a.latest()?.seq, "same latest sequence");

  // Same authoritative coordinates in both browsers, byte for byte, for every sequence.
  const moved = a.me()!;
  assert.ok(moved.x > 2.2 && moved.x < 3.7, `x = ${moved.x}`);
  assert.equal(moved.y, 1.5);
  assert.deepEqual(b.latest(), a.latest());
  const seqs = new Map(a.frames.filter(f => f.includes('"game:update"')).map(f => [(JSON.parse(f) as { seq: number }).seq, f]));
  for (const frame of b.frames.filter(f => f.includes('"game:update"'))) {
    const seq = (JSON.parse(frame) as { seq: number }).seq;
    if (seqs.has(seq)) assert.equal(frame, seqs.get(seq));
  }
  // Jesse did not move: only the sender's connection identity was moved.
  assert.deepEqual([start.payload.map.columns, start.payload.map.rows], [15, 15]);
  assert.deepEqual([a.latest()!.payload.state.players[b.id]!.x, a.latest()!.payload.state.players[b.id]!.y], [start.payload.map.columns - 1.5, start.payload.map.rows - 1.5]);

  // Hold left into the border wall: the server stops the body flush, in both browsers.
  walter.handle(key("KeyA"));
  await a.until(() => a.me()!.x < 1.36, "reach the wall");
  await sleep(300); // keep holding against the wall; it must not penetrate
  walter.handle(key("KeyA", "keyup"));
  await a.until(() => a.me()?.movement.direction === "none" && a.me()!.movement.settledInputSeq === a.me()!.movement.acceptedInputSeq, "stop settled");
  await b.until(() => b.latest()?.seq === a.latest()?.seq, "same latest sequence");
  assert.ok(Math.abs(a.me()!.x - 1.35) < 1e-9, `x = ${a.me()!.x}`);
  assert.ok(Math.abs(b.latest()!.payload.state.players[a.id]!.x - 1.35) < 1e-9);
  assert.ok(a.updates().every(update => update.payload.state.players[a.id]!.x >= 1.35 - 1e-9));

  // The other direction: Jesse's input moves Jesse, and Walter's browser receives it.
  const jesse = matchInput(start.matchId, b.sender);
  disposers.push(() => jesse.dispose());
  jesse.setFocused(true);
  jesse.handle(key("ArrowUp"));
  const jesseStartY = start.payload.map.rows - 1.5;
  await a.until(() => a.latest()!.payload.state.players[b.id]!.y < jesseStartY - 0.4, "Jesse moved in Walter's browser");
  jesse.handle(key("ArrowUp", "keyup"));
  await a.until(() => a.latest()!.payload.state.players[b.id]!.movement.direction === "none", "Jesse stopped");
  await b.until(() => b.latest()?.seq === a.latest()?.seq, "same latest sequence");
  assert.deepEqual(a.latest(), b.latest());
  assert.ok(a.latest()!.payload.state.players[b.id]!.y < jesseStartY - 0.4);
  assert.equal(a.latest()!.payload.state.players[b.id]!.x, start.payload.map.columns - 1.5);

  // The other room never received Room A's identities, match, or movement.
  for (const other of [c, d]) {
    assert.ok(other.updates().length > 0, "the other room runs its own match");
    for (const update of other.updates()) {
      assert.equal(update.matchId, c.start!.matchId);
      assert.deepEqual(Object.keys(update.payload.state.players).sort(), [c.id, d.id].sort());
      assert.equal(update.payload.state.players[c.id]!.x, 1.5);
      assert.equal(update.payload.state.players[d.id]!.x, 13.5);
    }
    assert.ok(!other.frames.some(frame => frame.includes(a.id) || frame.includes(b.id)));
    assert.ok(!other.frames.some(frame => frame.includes(start.matchId)));
  }
  walter.dispose();
  jesse.dispose();
});

test("a malicious client cannot supply positions or identity, address another match, or replay old numbers", { timeout: 30_000 }, async t => {
  const { a, b, c } = await twoRooms(t);
  const matchA = a.start!.matchId;
  const matchB = c.start!.matchId;
  const errors = (client: typeof a) => client.messages.filter(isSystemErrorMessage);
  // A busy computer can need longer than 150 ms for the next updates.
  const settle = async () => {
    const seen = [a, b, c].map(client => client.updates().length);
    await sleep(150);
    await Promise.all([a, b, c].map((client, i) => client.until(() => client.updates().length >= seen[i]! + 2, "two later updates")));
  };
  const unchanged = (client: typeof a) => {
    for (const state of Object.values(client.latest()!.payload.state.players)) {
      assert.equal(state.movement.acceptedInputSeq, 0);
      assert.equal(state.movement.direction, "none");
    }
  };
  // Joining used req_1 on each connection; raw requests continue from req_10.
  const move = (matchId: string, inputSeq: number, direction: MoveDirection, requestId: string) =>
    createPlayerMoveMessage(matchId, inputSeq, direction, requestId);

  // Client-authoritative coordinates are rejected, not trusted: no teleport.
  a.send({ ...move(matchA, 1, "right", "req_10"), payload: { inputSeq: 1, direction: "right", x: 999, y: 999 } });
  // Spoofed identity: a foreign player ID is a forbidden claim and moves nobody.
  a.send({ ...move(matchA, 2, "right", "req_11"), payload: { inputSeq: 2, direction: "right", playerId: b.id } });
  a.send({ ...move(matchA, 3, "right", "req_12"), playerId: b.id });
  // Malformed directions and numbers.
  a.send({ ...move(matchA, 4, "right", "req_13"), payload: { inputSeq: 4, direction: "diagonal" } });
  a.send({ ...move(matchA, 5, "right", "req_14"), payload: { inputSeq: "5", direction: "right" } });
  a.send({ ...move(matchA, 6, "right", "req_15"), payload: { inputSeq: 0, direction: "right" } });
  a.socket.send("{not json");
  await a.until(() => errors(a).length >= 7, "errors for every invalid request");
  assert.deepEqual(errors(a).map(e => e.requestId), ["req_10", "req_11", "req_12", "req_13", "req_14", "req_15", null]);
  await settle();
  unchanged(a);
  assert.equal(a.me()!.x, 1.5);
  assert.equal(b.latest()!.payload.state.players[b.id]!.x, 13.5);

  // A well-formed request for another room's match is ignored and affects neither room.
  a.send(move(matchB, 7, "right", "req_16"));
  await settle();
  unchanged(a);
  unchanged(c);

  // A valid request moves only the sender (Jesse, over Jesse's own connection).
  b.send(move(matchA, 1, "left", "req_10"));
  await a.until(() => a.latest()!.payload.state.players[b.id]!.movement.acceptedInputSeq === 1, "Jesse's intention settled");
  assert.equal(a.latest()!.payload.state.players[a.id]!.movement.acceptedInputSeq, 0);
  await a.until(() => a.latest()!.payload.state.players[b.id]!.x < 13.5, "Jesse moved");

  // Old and duplicate numbers change nothing: a fresh ID with an old number, the exact
  // same request repeated, and a reused ID with different content.
  const before = a.latest()!.payload.state.players[b.id]!.movement.acceptedInputSeq;
  b.send(move(matchA, 1, "up", "req_11"));
  b.send(move(matchA, 1, "left", "req_10"));
  b.send(move(matchA, 9, "up", "req_10"));
  await settle();
  assert.equal(a.latest()!.payload.state.players[b.id]!.movement.acceptedInputSeq, before);
  assert.deepEqual(errors(b).map(e => [e.requestId, e.payload.code]), [["req_10", "REQUEST_ID_CONFLICT"]]);
  b.send(move(matchA, 2, "none", "req_12"));
  await a.until(() => a.latest()!.payload.state.players[b.id]!.movement.direction === "none", "stop");
});

test("four real clients in one room receive the same match ID, 300,000 ms limit and logical time", { timeout: 30_000 }, async t => {
  const { client, jump } = await fixture(t);
  const players = await Promise.all([client(), client(), client(), client()]);
  const [host, ...guests] = players;
  await host!.join("Walter", "create");
  for (const [index, guest] of guests.entries()) await guest.join(["Jesse", "Hank", "Gus"][index]!, { code: host!.room!.payload.code as string });
  jump(20_001);
  // A full room may enter its countdown at once; cross whichever deadline is outstanding.
  await Promise.all(players.map(p => p.until(() => p.start !== undefined || p.room?.payload.phase === "countdown", "countdown or start")));
  if (players.some(p => p.start === undefined)) jump(10_001);
  await Promise.all(players.map(p => p.until(() => p.start !== undefined, "game:start")));
  await Promise.all(players.map(p => p.until(() => p.updates().length >= 3, "three routine updates")));

  const startFrames = players.map(p => p.frames.find(frame => frame.includes('"game:start"'))!);
  assert.equal(new Set(startFrames).size, 1, "byte-identical start for all four");
  const start = host!.start!;
  assert.deepEqual([start.seq, start.tick, start.matchTimeMs, start.payload.configuration], [0, 0, 0, { matchLimitMs: 300_000 }]);
  assert.equal(Object.keys(start.payload.state.players).length, 4);
  for (const p of players) assert.equal(p.start!.matchId, start.matchId);

  // For every sequence number two or more clients received, the frames are identical, and
  // logical time is the tick count times the fixed step, not a browser or wall-clock value.
  const bySeq = new Map<number, Set<string>>();
  for (const p of players) {
    for (const frame of p.frames.filter(f => f.includes('"game:update"'))) {
      const seq = (JSON.parse(frame) as { seq: number }).seq;
      bySeq.set(seq, (bySeq.get(seq) ?? new Set()).add(frame));
    }
    for (const update of p.updates()) {
      assert.equal(update.matchId, start.matchId);
      assert.equal(update.tick, update.seq * 3);
      assert.ok(Math.abs(update.matchTimeMs - update.tick * (1000 / 60)) < 1e-9);
      assert.ok(update.matchTimeMs < 300_000);
    }
  }
  assert.ok(bySeq.size >= 3);
  for (const [seq, frames] of bySeq) assert.equal(frames.size, 1, `update ${seq} differs between clients`);
  // An update carries no configuration: the limit is established once, at the start.
  for (const frame of host!.frames.filter(f => f.includes('"game:update"'))) assert.ok(!frame.includes("matchLimitMs"));
});

test("a client cannot change the match limit: forged limit claims are rejected and the match is unaffected", { timeout: 30_000 }, async t => {
  const { a, b, c } = await twoRooms(t);
  const matchA = a.start!.matchId;
  const errors = (client: typeof a) => client.messages.filter(isSystemErrorMessage);
  const base = createPlayerMoveMessage(matchA, 1, "right", "req_10");
  a.send({ ...base, matchLimitMs: 1000 });
  a.send({ ...createPlayerMoveMessage(matchA, 2, "right", "req_11"), payload: { inputSeq: 2, direction: "right", matchLimitMs: 1000 } });
  a.send({ ...createPlayerMoveMessage(matchA, 3, "right", "req_12"), payload: { inputSeq: 3, direction: "right", configuration: { matchLimitMs: 1000 } } });
  await a.until(() => errors(a).length >= 3, "errors for forged limits");
  assert.deepEqual(errors(a).map(e => [e.requestId, e.payload.code]), [["req_10", "INVALID_MESSAGE"], ["req_11", "INVALID_MESSAGE"], ["req_12", "INVALID_MESSAGE"]]);
  await sleep(150);
  for (const client of [a, b, c]) {
    assert.deepEqual(client.start!.payload.configuration, { matchLimitMs: 300_000 });
    for (const state of Object.values(client.latest()!.payload.state.players)) assert.equal(state.movement.acceptedInputSeq, 0);
    assert.ok(client.frames.every(frame => !frame.includes('"matchLimitMs":1000')));
  }
  // The other room runs its own match with the same fixed limit and sees none of this.
  assert.notEqual(c.start!.matchId, matchA);
  assert.equal(errors(c).length, 0);
});
