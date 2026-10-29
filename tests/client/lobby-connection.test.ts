import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { connect, disconnect, getPlayerId, getRoomId, getRoomState, sendJoin, subscribeRoomMessages } from "../../src/client/network/connection.js";
import { createPlayerConnectedMessage } from "../../src/shared/protocol/connection.js";
import { createPlayerJoinedMessage, createRoomUpdateMessage, createSystemErrorMessage, type RoomServerMessage } from "../../src/shared/protocol/room.js";
import { createApp } from "Rel3c";
import { createChatState, createNicknameScreen } from "../../src/client/screens/nickname.js";

const playerId = "11111111-1111-4111-8111-111111111111";
const otherId = "22222222-2222-4222-8222-222222222222";
const roomId = "room_33333333-3333-4333-8333-333333333333";

class FakeSocket extends EventTarget {
  static OPEN = 1;
  static instances: FakeSocket[] = [];
  readyState = 1;
  sent: string[] = [];
  constructor(readonly url: string) { super(); FakeSocket.instances.push(this); }
  send(message: string) { this.sent.push(message); }
  receive(message: unknown) { this.dispatchEvent(new MessageEvent("message", { data: typeof message === "string" ? message : JSON.stringify(message) })); }
  close() { this.readyState = 3; this.dispatchEvent(Object.assign(new Event("close"), { code: 1000 })); }
}
function fixture(t: TestContext) {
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
  connect();
  const socket = FakeSocket.instances[0]!;
  return socket;
}

test("client accepts matching join results and room updates on the existing single socket", t => {
  const socket = fixture(t);
  const received: RoomServerMessage[] = [];
  const unsubscribe = subscribeRoomMessages(message => received.push(message));
  t.after(unsubscribe);
  connect();
  assert.equal(FakeSocket.instances.length, 1);
  assert.equal(socket.url, "ws://localhost:5173/ws");
  socket.receive(createPlayerConnectedMessage(playerId));
  assert.equal(getPlayerId(), playerId);
  assert.deepEqual(sendJoin("Hussain"), { ok: true });
  socket.receive(createPlayerJoinedMessage(playerId, roomId, "req_1"));
  socket.receive(createRoomUpdateMessage({ id: roomId, phase: "waiting", code: "KQMPTR", mapId: "super_meth_lab" as const, mapSize: 15 as const, visibility: "public", hostPlayerId: playerId, deadlineMs: null, players: [{ id: playerId, nickname: "Hussain" }] }));
  assert.equal(getRoomId(), roomId);
  assert.deepEqual(getRoomState(), { phase: "waiting", code: "KQMPTR", mapId: "super_meth_lab" as const, mapSize: 15 as const, visibility: "public", hostPlayerId: playerId, deadlineMs: null, players: [{ id: playerId, nickname: "Hussain" }] });
  assert.deepEqual(received.map(message => message.type), ["player:joined", "room:update"]);
  const copy = getRoomState()!;
  copy.players[0]!.nickname = "Changed";
  assert.equal(getRoomState()?.players[0]?.nickname, "Hussain");
  assert.equal(socket.sent.length, 1);
  unsubscribe();
  socket.receive(createSystemErrorMessage("INVALID_MESSAGE", "Invalid request.", null));
  assert.equal(received.length, 2);
});

test("client ignores malformed/foreign room data and releases membership on close without reconnect", t => {
  const socket = fixture(t);
  socket.receive(createPlayerConnectedMessage(playerId));
  socket.receive(createPlayerConnectedMessage(otherId));
  socket.receive(createPlayerJoinedMessage(otherId, roomId, "req_1"));
  assert.equal(getRoomId(), undefined);
  socket.receive(createPlayerJoinedMessage(playerId, roomId, "req_1"));
  for (const message of ["{", {}, { protocolVersion: 2 },
    createRoomUpdateMessage({ id: "room_44444444-4444-4444-8444-444444444444", phase: "waiting", code: "KQMPTR", mapId: "super_meth_lab" as const, mapSize: 15 as const, visibility: "public", hostPlayerId: playerId, deadlineMs: null, players: [{ id: playerId, nickname: "Hussain" }] }),
    createRoomUpdateMessage({ id: roomId, phase: "waiting", code: "KQMPTR", mapId: "super_meth_lab" as const, mapSize: 15 as const, visibility: "public", hostPlayerId: playerId, deadlineMs: null, players: [{ id: otherId, nickname: "Bader" }] })]) socket.receive(message);
  assert.equal(getRoomState(), undefined);
  assert.equal(getPlayerId(), playerId);
  socket.close();
  assert.equal(getPlayerId(), undefined);
  assert.equal(getRoomId(), undefined);
  assert.equal(getRoomState(), undefined);
  assert.deepEqual(sendJoin("Hussain"), { ok: false, reason: "not_connected" });
  assert.equal(FakeSocket.instances.length, 1);
  connect();
  const next = FakeSocket.instances[1]!;
  socket.receive(createPlayerConnectedMessage(playerId));
  assert.equal(getPlayerId(), undefined);
  next.receive(createPlayerConnectedMessage(otherId));
  assert.equal(getPlayerId(), otherId);
  assert.deepEqual(sendJoin("Qasim"), { ok: true });
  assert.equal(JSON.parse(next.sent[0]!).requestId, "req_1");
});

test("readable server rejection reaches a Rel3c action while retaining the nickname draft", t => {
  const socket = fixture(t);
  const app = createApp(createNicknameScreen(sendJoin));
  const unsubscribe = subscribeRoomMessages(message => {
    if (message.type === "system:error") app.actions.showFeedback(message.payload.message);
  });
  t.after(() => { unsubscribe(); app.dispose(); });
  app.actions.editNickname("<script>");
  socket.receive(createSystemErrorMessage("INVALID_NICKNAME", "Use letters or numbers.", "req_1"));
  assert.deepEqual(app.state, {
    nicknameDraft: "<script>", codeDraft: "", room: null, localPlayerId: null, feedback: "Use letters or numbers.",
    countdownSeconds: null, sceneTimeMs: null, roomAvailable: false, copyStatus: "idle", chat: createChatState(), match: null,
  });
  assert.equal(socket.sent.length, 0);
});

test("private and code admission reuse the session socket and forward metadata/errors with drafts intact", async t => {
  const { sendCreateLobby, sendJoinByCode, subscribeConnectionClose } = await import("../../src/client/network/connection.js");
  const socket = fixture(t); socket.receive(createPlayerConnectedMessage(playerId));
  let closes = 0; const offClose = subscribeConnectionClose(() => { closes++; }); t.after(offClose);
  sendCreateLobby("Bader"); sendJoinByCode("Qasim", " kqmptr "); sendJoin("Hussain");
  assert.deepEqual(socket.sent.map(message => JSON.parse(message).type), ["room:create", "room:join", "player:join"]);
  assert.deepEqual(socket.sent.map(message => JSON.parse(message).requestId), ["req_1", "req_2", "req_3"]);
  assert.equal(JSON.parse(socket.sent[1]!).payload.code, "KQMPTR");
  assert.equal(FakeSocket.instances.length, 1);
  socket.close(); assert.equal(closes, 1); assert.equal(getRoomState(), undefined);
});

test("unknown additive snapshot/player fields stay outside retained state and subscribers", t => {
  const socket = fixture(t); socket.receive(createPlayerConnectedMessage(playerId));
  socket.receive(createPlayerJoinedMessage(playerId, roomId, "req_1"));
  const message = createRoomUpdateMessage({ id: roomId, phase: "waiting", code: "KQMPTR", mapId: "super_meth_lab" as const, mapSize: 15, visibility: "private",
    hostPlayerId: playerId, deadlineMs: null, players: [{ id: playerId, nickname: "Bader" }] });
  const received: RoomServerMessage[] = []; const off = subscribeRoomMessages(value => received.push(value)); t.after(off);
  socket.receive({ ...message, payload: { ...message.payload, extra: "ignored", players: [{ ...message.payload.players[0], extra: "ignored" }] } });
  assert.deepEqual(getRoomState(), message.payload);
  assert.deepEqual(received, [message]);
});

test("only current-session/context control results reach subscribers; room:update owns accepted settings", async t => {
  const { sendMapChoice, sendVisibility } = await import("../../src/client/network/connection.js");
  const { createLobbyControlResult } = await import("../../src/shared/protocol/lobby-controls.js");
  const socket = fixture(t);
  socket.receive(createPlayerConnectedMessage(playerId));
  sendJoin("Bader"); socket.receive(createPlayerJoinedMessage(playerId, roomId, "req_1"));
  const room = { id: roomId, phase: "waiting" as const, code: "KQMPTR", mapId: "super_meth_lab" as const, mapSize: 15 as const,
    visibility: "public" as const, hostPlayerId: playerId, deadlineMs: null, players: [{ id: playerId, nickname: "Bader" }] };
  socket.receive(createRoomUpdateMessage(room));
  const received: RoomServerMessage[] = [];
  const off = subscribeRoomMessages(message => received.push(message)); t.after(off);
  sendMapChoice(roomId, "desert_rv");
  assert.equal(getRoomState()?.mapId, "super_meth_lab");
  socket.receive(createLobbyControlResult("req_1")); // Not a control request.
  socket.receive(createLobbyControlResult("req_999")); // Unknown request.
  assert.equal(received.length, 0);
  socket.receive({ ...createLobbyControlResult("req_2"), extra: "ignored", payload: { status: "accepted", data: {}, extra: "ignored" } });
  socket.receive(createLobbyControlResult("req_2")); // Settled duplicate.
  assert.equal(received.length, 1);
  assert.deepEqual(received[0], createLobbyControlResult("req_2"));
  assert.equal(getRoomState()?.mapId, "super_meth_lab");
  socket.receive(createRoomUpdateMessage({ ...room, mapId: "desert_rv" }));
  assert.equal(getRoomState()?.mapId, "desert_rv");
  sendVisibility("room_44444444-4444-4444-8444-444444444444", "private");
  socket.receive(createLobbyControlResult("req_3")); // Original room context differs.
  assert.equal(received.length, 2);
  sendVisibility(roomId, "private");
  socket.receive(createLobbyControlResult("req_4", { code: "FORBIDDEN_AUTHORITY", message: "Only the Host." }));
  assert.equal(received.at(-1)?.type, "request:result");
  sendMapChoice(roomId, "super_meth_lab");
  disconnect(); connect();
  const fresh = FakeSocket.instances[1]!;
  socket.receive(createLobbyControlResult("req_5"));
  fresh.receive(createLobbyControlResult("req_5"));
  assert.equal(received.length, 3);
});
