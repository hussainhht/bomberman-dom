import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { connect, disconnect, getRoomId, getPlayerId, sendJoin, sendPlayAgain, sendChat, subscribeRoomMessages, getRoomState } from "../../src/client/network/connection.js";
import { createPlayerConnectedMessage } from "../../src/shared/protocol/connection.js";
import { createPlayerJoinedMessage, createRoomUpdateMessage, type RoomServerMessage } from "../../src/shared/protocol/room.js";
import { createRoomExpiredMessage } from "../../src/shared/protocol/lifecycle.js";
const me = "11111111-1111-4111-8111-111111111111";
const source = "room_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const destination = "room_bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
class Socket extends EventTarget {
  static OPEN = 1; static instances: Socket[] = []; readyState = 1; sent: string[] = [];
  constructor(readonly url: string) { super(); Socket.instances.push(this); }
  send(text: string) { this.sent.push(text); }
  receive(message: unknown) { this.dispatchEvent(new MessageEvent("message", { data: JSON.stringify(message) })); }
  close() { this.readyState = 3; this.dispatchEvent(Object.assign(new Event("close"), { code: 1000 })); }
}
function fixture(t: TestContext) {
  const original = globalThis.WebSocket; const location = Object.getOwnPropertyDescriptor(globalThis, "location");
  globalThis.WebSocket = Socket as unknown as typeof WebSocket;
  Object.defineProperty(globalThis, "location", { configurable: true, value: { protocol: "http:", host: "localhost" } });
  Socket.instances = []; connect(); const socket = Socket.instances[0]!;
  t.after(() => { disconnect(); globalThis.WebSocket = original; if (location) Object.defineProperty(globalThis, "location", location); else Reflect.deleteProperty(globalThis, "location"); });
  socket.receive(createPlayerConnectedMessage(me)); sendJoin("Hussain"); socket.receive(createPlayerJoinedMessage(me, source, "req_1"));
  const received: RoomServerMessage[] = []; const unsub = subscribeRoomMessages(m => received.push(m)); t.after(unsub);
  const update = (roomId: string, revision: number, mapId: "desert_rv" | "super_meth_lab" = "super_meth_lab") => createRoomUpdateMessage({ id: roomId, code: "KQMPTR", phase: "finished", visibility: "public", mapId, mapSize: 15, hostPlayerId: me, deadlineMs: null, players: [{ id: me, nickname: "Hussain" }] }, revision);
  return { socket, received, update };
}
test("room revisions reject stale/duplicate data and reset to zero only after a correlated rematch transfer", t => {
  const f = fixture(t); f.socket.receive(f.update(source, 9, "desert_rv"));
  f.socket.receive(f.update(source, 8)); f.socket.receive(f.update(source, 9));
  assert.equal(getRoomState()?.mapId, "desert_rv"); assert.equal(f.received.length, 1);
  const request = sendPlayAgain(source); assert.equal(request.ok, true);
  assert.equal(sendPlayAgain(source).ok, false); // one pending, no retry
  f.socket.receive(createPlayerJoinedMessage(me, destination, "req_2")); assert.equal(getRoomId(), source);
  f.socket.receive({ protocolVersion: 1, type: "request:result", requestId: "req_2", payload: { status: "accepted", data: { sourceRoomId: source, roomId: destination } } });
  assert.equal(getRoomId(), source); // keep old view until admission acknowledgement
  f.socket.receive(createPlayerJoinedMessage(me, destination, "req_2"));
  f.socket.receive(f.update(destination, 0));
  assert.equal(getRoomId(), destination); assert.equal(getPlayerId(), me); assert.equal(Socket.instances.length, 1);
  f.socket.receive(f.update(source, 100)); assert.equal(getRoomState()?.mapId, "super_meth_lab");
});
test("expiry clears online room access without closing a healthy connection; stale admission and old socket events cannot restore it", t => {
  const f = fixture(t); f.socket.receive(f.update(source, 1));
  f.socket.receive(createRoomExpiredMessage(source));
  assert.equal(getRoomId(), undefined); assert.equal(getPlayerId(), me); assert.equal(f.socket.readyState, 1);
  assert.equal(sendChat("Too late").ok, false);
  f.socket.receive(createPlayerJoinedMessage(me, source, "req_1")); f.socket.receive(f.update(source, 2));
  assert.equal(getRoomId(), undefined);
  disconnect(); connect(); f.socket.receive(createPlayerJoinedMessage(me, destination, "req_100"));
  assert.equal(getRoomId(), undefined); assert.equal(Socket.instances.length, 2);
});
test("rematch rejection preserves old membership, drafts belong to the UI, and a later explicit request is possible", t => {
  const f = fixture(t); assert.equal(sendPlayAgain(source).ok, true);
  f.socket.receive({ protocolVersion: 1, type: "request:result", requestId: "req_2", payload: { status: "rejected", code: "REMATCH_UNAVAILABLE", message: "Already started" } });
  assert.equal(getRoomId(), source); assert.equal(sendPlayAgain(source).ok, true);
});
