import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { createApp } from "Rel3c";
import { clearGameplayInput, createMovementInput, registerGameplayInput } from "../../src/client/gameplay/movement-input.js";
import type { KeyTransition, RefreshScheduler } from "../../src/client/input/controller.js";
import {
  connect, disconnect, getMatchId, sendJoin, sendMovement, subscribeRoomMessages,
} from "../../src/client/network/connection.js";
import { createRequestSender } from "../../src/client/network/requests.js";
import { createNicknameScreen } from "../../src/client/screens/nickname.js";
import { applyMatchUpdate, createMatchView, formatClock, matchRemainingMs } from "../../src/client/screens/match-movement.js";
import { createPlayerConnectedMessage } from "../../src/shared/protocol/connection.js";
import type { GameStartMessage, GameUpdateMessage, MoveDirection } from "../../src/shared/protocol/game.js";
import { createPlayerJoinedMessage, createRoomUpdateMessage, type RoomServerMessage } from "../../src/shared/protocol/room.js";

const me = "11111111-1111-4111-8111-111111111111";
const rival = "22222222-2222-4222-8222-222222222222";
const roomId = "room_33333333-3333-4333-8333-333333333333";
const otherRoomId = "room_55555555-5555-4555-8555-555555555555";
const matchId = "match_44444444-4444-4444-8444-444444444444";
const otherMatchId = "match_66666666-6666-4666-8666-666666666666";

class FakeSocket extends EventTarget {
  static OPEN = 1;
  static instances: FakeSocket[] = [];
  readyState = 1;
  sent: string[] = [];
  adds = 0;
  removes = 0;
  constructor(readonly url: string) { super(); FakeSocket.instances.push(this); }
  send(message: string) { this.sent.push(message); }
  override addEventListener(...args: Parameters<EventTarget["addEventListener"]>) { this.adds++; super.addEventListener(...args); }
  override removeEventListener(...args: Parameters<EventTarget["removeEventListener"]>) { this.removes++; super.removeEventListener(...args); }
  receive(message: unknown) { this.dispatchEvent(new MessageEvent("message", { data: typeof message === "string" ? message : JSON.stringify(message) })); }
  close() { this.readyState = 3; this.dispatchEvent(Object.assign(new Event("close"), { code: 1000 })); }
}
function installSocket(t: TestContext) {
  const originalSocket = globalThis.WebSocket;
  const originalLocation = Object.getOwnPropertyDescriptor(globalThis, "location");
  globalThis.WebSocket = FakeSocket as unknown as typeof WebSocket;
  Object.defineProperty(globalThis, "location", { configurable: true, value: { protocol: "http:", host: "localhost:5173" } });
  FakeSocket.instances = [];
  t.after(() => {
    disconnect();
    globalThis.WebSocket = originalSocket;
    if (originalLocation) Object.defineProperty(globalThis, "location", originalLocation);
    else Reflect.deleteProperty(globalThis, "location");
  });
}
class ManualScheduler implements RefreshScheduler {
  now = 0;
  tasks = new Map<number, { at: number; callback: () => void }>();
  next = 0;
  after(delay: number, callback: () => void) {
    const id = ++this.next;
    this.tasks.set(id, { at: this.now + delay, callback });
    return () => { this.tasks.delete(id); };
  }
  advance(ms: number) {
    this.now += ms;
    for (const [id, task] of [...this.tasks]) if (task.at <= this.now && this.tasks.delete(id)) task.callback();
  }
}
const key = (code: string, type: KeyTransition["type"] = "keydown", overrides: Partial<KeyTransition> = {}): KeyTransition => ({
  type, code, key: code, location: 0, repeat: false, isComposing: false, altKey: false, ctrlKey: false, metaKey: false, ...overrides,
});

const state = (nickname: string, x: number, y: number, seq = 0, direction: MoveDirection = "none") => ({
  nickname, x, y, facing: "down" as const, speedTilesPerSecond: 3,
  movement: { settledInputSeq: seq, acceptedInputSeq: seq, direction, appliedAtMatchTimeMs: 0, expiresAtServerTimeMs: 500 },
});
const roomSnapshot = (phase: "waiting" | "countdown" | "playing" = "playing", id = roomId) => ({
  id, phase, code: "KQMPTR", mapId: "super_meth_lab" as const, mapSize: 15 as const, visibility: "public" as const, hostPlayerId: me,
  deadlineMs: null, players: [{ id: me, nickname: "Bader" }, { id: rival, nickname: "Qasim" }],
});
const startMessage = (overrides: Partial<GameStartMessage> = {}): GameStartMessage => ({
  protocolVersion: 1, type: "game:start", roomId, matchId, seq: 0, tick: 0, matchTimeMs: 0,
  payload: {
    rulesVersion: "movement-slice-1",
    configuration: { matchLimitMs: 300000 },
    map: {
      settingId: "super_meth_lab", layoutId: "generic_pillars", columns: 5, rows: 5,
      walls: ["#####", "#...#", "#.#.#", "#...#", "#####"], blocks: [{ x: 3, y: 1 }],
      starts: { [me]: { x: 1, y: 1 }, [rival]: { x: 3, y: 3 } },
    },
    state: { players: { [me]: state("Bader", 1.5, 1.5), [rival]: state("Qasim", 3.5, 3.5) } },
  },
  ...overrides,
});
const updateMessage = (seq: number, overrides: Partial<GameUpdateMessage> = {}): GameUpdateMessage => ({
  protocolVersion: 1, type: "game:update", roomId, matchId, seq, tick: seq * 3, matchTimeMs: seq * 50,
  payload: { state: { players: { [me]: state("Bader", 1.5 + seq * 0.15, 1.5, seq), [rival]: state("Qasim", 3.5, 3.5) } } },
  ...overrides,
});

// A socket that has joined a room and received the match start, as the page sees it.
function inMatch(t: TestContext) {
  installSocket(t);
  connect();
  const socket = FakeSocket.instances[0]!;
  socket.receive(createPlayerConnectedMessage(me));
  assert.deepEqual(sendJoin("Bader"), { ok: true });
  socket.receive(createPlayerJoinedMessage(me, roomId, "req_1"));
  socket.receive(createRoomUpdateMessage(roomSnapshot()));
  const received: RoomServerMessage[] = [];
  const off = subscribeRoomMessages(message => received.push(message));
  t.after(off);
  socket.receive(startMessage());
  return { socket, received };
}
const sentTypes = (socket: FakeSocket) => socket.sent.map(text => JSON.parse(text) as { type: string; requestId: string; matchId?: string; payload: Record<string, unknown> });

test("one session socket: repeated connect, app creation and disposal never open another", t => {
  installSocket(t);
  connect();
  connect();
  for (let i = 0; i < 5; i++) {
    const app = createApp(createNicknameScreen(() => ({ ok: true }), {
      createLobby: () => ({ ok: true }), joinByCode: () => ({ ok: true }), leave() {}, connect, sendMovement, registerGameplayInput, clearGameplayInput,
    }));
    connect();
    app.dispose();
  }
  assert.equal(FakeSocket.instances.length, 1);
});

test("movement is sent on the current open connection as direction plus numbering, and nothing else", t => {
  const { socket } = inMatch(t);
  assert.equal(getMatchId(), matchId);
  assert.deepEqual(sendMovement("right"), { ok: true, inputSeq: 1 });
  assert.deepEqual(sendMovement("up"), { ok: true, inputSeq: 2 });
  assert.deepEqual(sendMovement("none"), { ok: true, inputSeq: 3 });
  const [first, second, stop] = sentTypes(socket).slice(1);
  assert.deepEqual(first, { protocolVersion: 1, type: "player:move", requestId: "req_2", matchId, payload: { inputSeq: 1, direction: "right" } });
  assert.deepEqual(second, { protocolVersion: 1, type: "player:move", requestId: "req_3", matchId, payload: { inputSeq: 2, direction: "up" } });
  assert.equal(stop!.payload.direction, "none");
  for (const message of sentTypes(socket).slice(1)) {
    // No client-authoritative field of any kind, and no identity.
    assert.deepEqual(Object.keys(message).sort(), ["matchId", "payload", "protocolVersion", "requestId", "type"]);
    assert.deepEqual(Object.keys(message.payload).sort(), ["direction", "inputSeq"]);
  }
  assert.equal(FakeSocket.instances.length, 1);
});

test("sending is refused outside a match, on a closed socket, or with an invalid direction", t => {
  installSocket(t);
  assert.deepEqual(sendMovement("up"), { ok: false, reason: "not_in_match" });
  connect();
  const socket = FakeSocket.instances[0]!;
  socket.receive(createPlayerConnectedMessage(me));
  sendJoin("Bader");
  socket.receive(createPlayerJoinedMessage(me, roomId, "req_1"));
  socket.receive(createRoomUpdateMessage(roomSnapshot()));
  assert.deepEqual(sendMovement("up"), { ok: false, reason: "not_in_match" }, "joining a room is not a match");
  socket.receive(startMessage());
  assert.deepEqual(sendMovement("diagonal" as MoveDirection), { ok: false, reason: "invalid_direction" });
  assert.equal(socket.sent.length, 1, "only the join was sent");
  assert.deepEqual(sendMovement("up"), { ok: true, inputSeq: 1 });
  socket.readyState = 3;
  assert.deepEqual(sendMovement("up"), { ok: false, reason: "not_connected" });
  assert.equal(socket.sent.length, 2, "nothing is queued or retried for a closed socket");
  assert.equal(FakeSocket.instances.length, 1, "the existing connection is reused, never reopened");
});

test("movement numbering is per match, consumed only by a sent message, and never reused", () => {
  const sent: string[] = [];
  let open = true;
  const transport = { get readyState() { return open ? 1 : 3; }, send: (text: string) => { sent.push(text); } };
  const original = globalThis.WebSocket;
  globalThis.WebSocket = { OPEN: 1 } as unknown as typeof WebSocket;
  try {
    const sender = createRequestSender(transport);
    assert.deepEqual(sender.move(matchId, "left"), { ok: true, inputSeq: 1 });
    assert.deepEqual(sender.move(matchId, "left"), { ok: true, inputSeq: 2 });
    assert.deepEqual(sender.move("match_66666666-6666-4666-8666-666666666666", "down"), { ok: true, inputSeq: 1 });
    open = false;
    assert.deepEqual(sender.move(matchId, "left"), { ok: false, reason: "not_connected" });
    assert.deepEqual(sender.move(matchId, "diagonal" as MoveDirection), { ok: false, reason: "invalid_direction" });
    open = true;
    // A fresh number follows the last one actually sent for that match context.
    assert.deepEqual(sender.move("match_66666666-6666-4666-8666-666666666666", "up"), { ok: true, inputSeq: 2 });
    assert.deepEqual(sent.map(text => JSON.parse(text).requestId), ["req_1", "req_2", "req_3", "req_4"]);
  } finally {
    globalThis.WebSocket = original;
  }
});

test("Bader's controller turns Up and Right into approved intentions, refreshes at 100 ms, and Stop on release", () => {
  const scheduler = new ManualScheduler();
  const sent: MoveDirection[] = [];
  const input = createMovementInput({ sendMovement: direction => { sent.push(direction); }, scheduler });
  input.controller.setFocused(true);
  input.controller.handle(key("ArrowUp"));
  assert.deepEqual(sent, ["up"], "a direction change is sent immediately");
  scheduler.advance(100);
  scheduler.advance(100);
  assert.deepEqual(sent, ["up", "up", "up"], "held direction refreshes every 100 ms");
  input.controller.handle(key("KeyD"));
  assert.deepEqual(sent.at(-1), "right", "last pressed key wins");
  input.controller.handle(key("KeyD", "keyup"));
  assert.deepEqual(sent.at(-1), "up", "releasing restores the remaining held key");
  input.controller.handle(key("ArrowUp", "keyup"));
  assert.deepEqual(sent.at(-1), "none");
  const count = sent.length;
  scheduler.advance(1000);
  assert.equal(sent.length, count, "no periodic movement while stopped");
  // Bombs are not part of this task: Space is neither sent nor consumed.
  assert.equal(input.controller.handle(key("Space")), false);
  assert.equal(sent.length, count);
  input.dispose();
});

test("chat focus, lost focus, blur/hidden and disposal clear held input and send a stop through the normal path", () => {
  const scheduler = new ManualScheduler();
  const sent: MoveDirection[] = [];
  const input = createMovementInput({ sendMovement: direction => { sent.push(direction); }, scheduler });
  const unregister = registerGameplayInput({ reset: () => input.controller.reset() });
  input.controller.setFocused(true);

  input.controller.handle(key("KeyW"));
  clearGameplayInput(); // chat box took focus
  assert.deepEqual(sent, ["up", "none"]);
  scheduler.advance(500);
  assert.deepEqual(sent, ["up", "none"], "the refresh timer is gone");
  // A key-repeat after a reset is handled but never restores the held direction.
  input.controller.handle(key("KeyW", "keydown", { repeat: true }));
  assert.deepEqual(sent, ["up", "none"]);

  input.controller.handle(key("KeyW", "keyup")); // returning to play needs a fresh press
  input.controller.handle(key("KeyS"));
  input.controller.setFocused(false); // arena lost focus
  assert.equal(sent.at(-1), "none");

  input.controller.setFocused(true);
  input.controller.handle(key("KeyA"));
  input.controller.handle({ ...key("", "reset") }); // window blur / hidden document
  assert.equal(sent.at(-1), "none");

  input.controller.setFocused(true); // focus returns, but held keys are not restored
  input.controller.handle(key("KeyD"));
  assert.equal(sent.at(-1), "right");
  const before = sent.length;
  input.dispose();
  assert.equal(sent.at(-1), "none", "disposal stops held movement");
  assert.equal(sent.length, before + 1);
  scheduler.advance(1000);
  assert.equal(sent.length, before + 1, "no refresh after disposal");
  assert.equal(scheduler.tasks.size, 0);
  input.dispose(); // idempotent
  assert.equal(sent.length, before + 1);
  unregister();
  clearGameplayInput();
  assert.equal(sent.length, before + 1);
});

test("valid server messages reach subscribers as fresh normalized copies; extra fields stay out", t => {
  const { socket, received } = inMatch(t);
  const start = received.find(message => message.type === "game:start")!;
  assert.deepEqual(start, startMessage());
  socket.receive({ ...updateMessage(1), extra: true, payload: { state: { players: {
    [me]: { ...state("Bader", 1.65, 1.5, 1), extra: "ignored" }, [rival]: state("Qasim", 3.5, 3.5),
  } }, extra: "ignored" } });
  const update = received.at(-1)!;
  assert.deepEqual(update, updateMessage(1));
  socket.receive(updateMessage(2));
  assert.deepEqual(received.map(message => message.type), ["game:start", "game:update", "game:update"]);
  (received.at(-1) as GameUpdateMessage).payload.state.players[me]!.x = 99;
  socket.receive(updateMessage(3));
  assert.equal((received.at(-1) as GameUpdateMessage).payload.state.players[me]!.x, 1.5 + 3 * 0.15);
});

test("stale, foreign, duplicate and malformed match data is ignored before it can reach any subscriber", t => {
  const { socket, received } = inMatch(t);
  const accepted = () => received.filter(message => message.type === "game:update").length;
  socket.receive(updateMessage(1));
  socket.receive(updateMessage(2));
  assert.equal(accepted(), 2);
  const rejected: unknown[] = [
    updateMessage(2), updateMessage(1), // duplicate and older sequence
    updateMessage(5, { tick: 3 }), updateMessage(5, { matchTimeMs: 10 }), // time reversal
    updateMessage(5, { matchId: otherMatchId }), // another match
    updateMessage(5, { roomId: otherRoomId }), // another room
    updateMessage(5, { payload: { state: { players: { [me]: state("Bader", 1.5, 1.5) } } } }), // missing player
    updateMessage(5, { payload: { state: { players: { [me]: state("Bader", 99, 1.5), [rival]: state("Qasim", 3.5, 3.5) } } } }), // outside the map
    updateMessage(5, { payload: { state: { players: { [me]: state("Bader", 1.5, 1.5), "33333333-3333-4333-8333-333333333333": state("Hank", 2.5, 1.5) } } } }), // unknown player
    updateMessage(5, { payload: { state: { players: { [me]: { ...state("Bader", 1.5, 1.5), x: "1.5" }, [rival]: state("Qasim", 3.5, 3.5) } } } } as never),
    { ...updateMessage(5), seq: -1 }, { ...updateMessage(5), type: "game:updated" }, "{", { protocolVersion: 2 },
    startMessage({ matchId: otherMatchId }), // a second start never replaces the current match
  ];
  for (const message of rejected) socket.receive(message);
  assert.equal(accepted(), 2);
  assert.equal(getMatchId(), matchId);
  // The next valid newer update still applies: bad data did not advance the baseline.
  socket.receive(updateMessage(3));
  assert.equal(accepted(), 3);
});

test("updates before a start, for a start in another room, or after a new socket are ignored", t => {
  installSocket(t);
  connect();
  const socket = FakeSocket.instances[0]!;
  socket.receive(createPlayerConnectedMessage(me));
  sendJoin("Bader");
  socket.receive(createPlayerJoinedMessage(me, roomId, "req_1"));
  socket.receive(createRoomUpdateMessage(roomSnapshot()));
  const received: RoomServerMessage[] = [];
  const off = subscribeRoomMessages(message => received.push(message));
  t.after(off);
  socket.receive(updateMessage(1)); // no start yet
  socket.receive(startMessage({ roomId: otherRoomId })); // a room this session never joined
  assert.equal(received.length, 0);
  assert.equal(getMatchId(), undefined);
  socket.receive(startMessage());
  assert.equal(getMatchId(), matchId);
  socket.receive(updateMessage(1));
  assert.equal(received.length, 2);

  // Closing retires the match context; a fresh socket starts from nothing.
  disconnect();
  assert.equal(getMatchId(), undefined);
  assert.deepEqual(sendMovement("up"), { ok: false, reason: "not_in_match" });
  connect();
  const fresh = FakeSocket.instances[1]!;
  fresh.receive(createPlayerConnectedMessage(me));
  sendJoin("Bader");
  fresh.receive(createPlayerJoinedMessage(me, roomId, "req_1"));
  fresh.receive(createRoomUpdateMessage(roomSnapshot()));
  const count = received.length;
  fresh.receive(updateMessage(2)); // the old match's data on the new session
  socket.receive(updateMessage(3)); // and on the retired socket
  assert.equal(received.length, count);
  assert.equal(getMatchId(), undefined);
});

test("disposal detaches every native handler and later events reach nobody", t => {
  const { socket, received } = inMatch(t);
  assert.equal(socket.adds, 4, "open, error, message and close");
  assert.equal(socket.removes, 0);
  const count = received.length;
  disconnect();
  assert.equal(socket.removes, 4);
  socket.receive(updateMessage(1));
  socket.dispatchEvent(new Event("open"));
  socket.close();
  assert.equal(received.length, count);
  assert.equal(FakeSocket.instances.length, 1);
  // A natural close detaches too, and a disposed session cannot send.
  connect();
  const next = FakeSocket.instances[1]!;
  next.close();
  assert.equal(next.removes, 4);
  assert.deepEqual(sendMovement("up"), { ok: false, reason: "not_in_match" });
});

function plainData(value: unknown, path = "state"): void {
  assert.notEqual(typeof value, "function", `${path} is a function`);
  assert.notEqual(typeof value, "symbol", path);
  if (value === null || typeof value !== "object") return;
  assert.ok(!(value instanceof Event) && !(value instanceof Promise) && !(value instanceof EventTarget), `${path} holds a native object`);
  const proto = Object.getPrototypeOf(value);
  assert.ok(proto === Object.prototype || proto === Array.prototype || proto === null, `${path} is not plain data`);
  for (const [name, child] of Object.entries(value)) plainData(child, `${path}.${name}`);
}

test("recorded Rel3c state holds only normalized plain data: no sockets, events or callbacks", t => {
  const { socket } = inMatch(t);
  const app = createApp(createNicknameScreen(() => ({ ok: true }), {
    createLobby: () => ({ ok: true }), joinByCode: () => ({ ok: true }), leave() {}, connect, sendMovement, registerGameplayInput, clearGameplayInput,
  }));
  t.after(() => app.dispose());
  const unsubscribe = subscribeRoomMessages(message => {
    if (message.type === "room:update") app.actions.showRoom({ id: message.roomId, ...message.payload } as never);
    if (message.type === "game:start") app.actions.startMatch(message);
    if (message.type === "game:update") app.actions.updateMatch(message);
  });
  t.after(unsubscribe);
  socket.receive(createRoomUpdateMessage(roomSnapshot()));
  // The start arrived before this subscriber existed; deliver the room, then the match.
  app.actions.startMatch(startMessage());
  socket.receive(updateMessage(1));
  assert.equal(app.state.match?.id, matchId);
  assert.equal(app.state.match?.seq, 1);
  assert.equal(app.state.match?.players.find(p => p.id === me)?.x, 1.5 + 0.15);
  plainData(app.state);
  assert.deepEqual(JSON.parse(JSON.stringify(app.state)), JSON.parse(JSON.stringify(structuredClone(app.state))));
  // Native events and connection objects are rejected at the action boundary.
  assert.throws(() => app.actions.updateMatch(new Event("message") as never));
  assert.throws(() => app.actions.updateMatch(socket as never));
  assert.throws(() => app.actions.startMatch(Promise.resolve(startMessage()) as never));
  assert.equal(app.state.match?.seq, 1);
  plainData(app.state);
});

test("the Rel3c match slice keeps stable keyed players, applies only newer same-match data, and resets with the room", t => {
  const app = createApp(createNicknameScreen(() => ({ ok: true })));
  t.after(() => app.dispose());
  app.actions.showRoom(roomSnapshot());
  app.actions.startMatch(startMessage({ roomId: otherRoomId }));
  assert.equal(app.state.match, null, "a start for another room is ignored");
  app.actions.startMatch(startMessage());
  const match = app.state.match!;
  assert.deepEqual(match.players.map(p => [p.id, p.slot, p.nickname]), [[me, 0, "Bader"], [rival, 1, "Qasim"]]);
  assert.deepEqual(match.cells.filter(c => c.kind === "block"), [{ id: "block:3,1", x: 3, y: 1, kind: "block" }]);
  assert.equal(match.cells.filter(c => c.kind === "wall").length, 16 + 1);
  app.actions.startMatch(startMessage({ matchId: otherMatchId }));
  assert.equal(app.state.match!.id, matchId, "a second start does not replace the current match");

  app.actions.updateMatch(updateMessage(1));
  assert.equal(app.state.match!.players[0]!.x, 1.65);
  assert.deepEqual(app.state.match!.players.map(p => p.id), [me, rival], "player order and keys persist");
  app.actions.updateMatch(updateMessage(1, { payload: { state: { players: { [me]: state("Bader", 9, 9), [rival]: state("Qasim", 9, 9) } } } }));
  assert.equal(app.state.match!.players[0]!.x, 1.65, "a duplicate sequence changes nothing");
  app.actions.updateMatch(updateMessage(2, { matchId: otherMatchId }));
  app.actions.updateMatch(updateMessage(2, { roomId: otherRoomId }));
  assert.equal(app.state.match!.seq, 1, "another match or room cannot mutate current state");
  app.actions.updateMatch(updateMessage(2));
  assert.equal(app.state.match!.seq, 2);
  assert.equal(app.state.match!.tick, 6);

  assert.throws(() => app.actions.updateMatch({ ...updateMessage(3), payload: { state: { players: {} } } } as never));
  assert.equal(app.state.match!.seq, 2);

  app.actions.showRoom(roomSnapshot("playing", otherRoomId));
  assert.equal(app.state.match, null, "moving to another room drops the old match");
  app.actions.showRoom(roomSnapshot());
  app.actions.startMatch(startMessage());
  app.actions.exitRoom("left");
  assert.equal(app.state.match, null);
});

test("the pure view helpers never act on another match or an older update", () => {
  const view = createMatchView(startMessage());
  assert.equal(applyMatchUpdate(view, updateMessage(1, { matchId: otherMatchId })), false);
  assert.equal(applyMatchUpdate(view, updateMessage(1)), true);
  assert.equal(applyMatchUpdate(view, updateMessage(1)), false);
  assert.equal(applyMatchUpdate(view, updateMessage(0)), false);
  assert.equal(view.seq, 1);
});

test("the HUD limit comes only from the server's start; remaining time derives from authoritative match time and clamps at zero", () => {
  const view = createMatchView(startMessage());
  assert.equal(view.matchLimitMs, 300000);
  assert.equal(matchRemainingMs(view), 300000);
  assert.equal(applyMatchUpdate(view, updateMessage(1)), true);
  assert.equal(view.matchTimeMs, 50);
  assert.equal(view.matchLimitMs, 300000, "an update never changes the limit");
  assert.equal(matchRemainingMs(view), 299950);
  // Reaching or passing the limit is display only: remaining stays at zero and nothing finalizes.
  const late = updateMessage(2, { tick: 18000, matchTimeMs: 300000 });
  assert.equal(applyMatchUpdate(view, late), true);
  assert.equal(matchRemainingMs(view), 0);
  assert.equal(applyMatchUpdate(view, updateMessage(3, { tick: 18003, matchTimeMs: 300050 })), true, "no local final state: play data still applies");
  assert.equal(matchRemainingMs(view), 0);
  assert.deepEqual(Object.keys(view).sort(), ["cells", "columns", "id", "matchLimitMs", "matchTimeMs", "players", "rows", "seq", "tick"]);
  assert.deepEqual([300000, 299999, 299001, 61000, 1, 0, -5].map(formatClock), ["5:00", "5:00", "5:00", "1:01", "0:01", "0:00", "0:00"]);
});

test("a start without a usable limit never reaches the page or becomes the current match", t => {
  installSocket(t);
  connect();
  const socket = FakeSocket.instances[0]!;
  socket.receive(createPlayerConnectedMessage(me));
  assert.deepEqual(sendJoin("Bader"), { ok: true });
  socket.receive(createPlayerJoinedMessage(me, roomId, "req_1"));
  socket.receive(createRoomUpdateMessage(roomSnapshot()));
  const received: RoomServerMessage[] = [];
  t.after(subscribeRoomMessages(message => received.push(message)));
  const good = startMessage();
  for (const configuration of [undefined, {}, { matchLimitMs: 0 }, { matchLimitMs: "300000" }, { matchLimitMs: 12.5 }]) {
    socket.receive({ ...good, payload: { ...good.payload, configuration } });
  }
  assert.equal(getMatchId(), undefined);
  assert.equal(received.some(message => message.type === "game:start"), false);
  socket.receive(good);
  assert.equal(getMatchId(), matchId);
  assert.equal((received.find(message => message.type === "game:start") as GameStartMessage).payload.configuration.matchLimitMs, 300000);
});

test("a new match view starts at time zero with its own limit; a delayed update from the old match cannot change it", () => {
  const matchA = createMatchView(startMessage());
  applyMatchUpdate(matchA, updateMessage(4));
  assert.equal(matchA.matchTimeMs, 200);
  const matchB = createMatchView(startMessage({ matchId: otherMatchId }));
  assert.deepEqual([matchB.id, matchB.seq, matchB.tick, matchB.matchTimeMs, matchB.matchLimitMs], [otherMatchId, 0, 0, 0, 300000]);
  assert.equal(applyMatchUpdate(matchB, updateMessage(5)), false, "Match A's late update is for another match");
  assert.deepEqual([matchB.seq, matchB.tick, matchB.matchTimeMs], [0, 0, 0]);
  assert.equal(matchRemainingMs(matchB), 300000);
});
