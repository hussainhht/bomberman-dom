import assert from "node:assert/strict";
import test from "node:test";
import { createSwitchableConnection } from "../../src/client/local/switch.js";
import type { BrowserConnection, ConnectionNotification, ConnectionStatus } from "../../src/client/network/connection.js";

function fake(connects = true) {
  let status: ConnectionStatus = "idle";
  const listeners = new Set<(event: ConnectionNotification) => void>();
  const sent: unknown[] = [];
  const emit = (event: ConnectionNotification) => { for (const listener of listeners) listener(event); };
  const set = (next: ConnectionStatus) => { if (status !== next) { status = next; emit({ kind: "status", status }); } };
  const connection: BrowserConnection = {
    connect: () => set(connects ? "open" : "closed"), disconnect: () => set("closed"), dispose: () => set("disposed"),
    getStatus: () => status, subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    send(message) { sent.push(message); return { ok: true }; },
  };
  return { connection, sent, set, say: (type: string) => emit({ kind: "message", message: { protocolVersion: 1, type, payload: {} } as never }) };
}

test("solo play replaces the server and gives it back", () => {
  const online = fake(), solo = fake();
  const connection = createSwitchableConnection(online.connection, solo.connection);
  const seen: string[] = [];
  connection.subscribe(event => seen.push(event.kind === "status" ? event.status : event.kind === "message" ? event.message.type : event.kind));
  connection.connect();
  connection.playSolo();
  assert.deepEqual(seen, ["open", "closed", "open"], "the old side closes before the new one opens");
  assert.equal(online.connection.getStatus(), "closed", "no server seat is held during solo play");
  online.say("room:update");
  solo.say("game:start");
  connection.send({ protocolVersion: 1, type: "player:move", payload: {} } as never);
  assert.equal(seen.at(-1), "game:start", "late server messages are not heard");
  assert.equal(seen.includes("room:update"), false);
  assert.deepEqual([online.sent.length, solo.sent.length], [0, 1]);
  connection.playOnline();
  assert.equal(connection.getStatus(), "open");
  assert.equal(solo.connection.getStatus(), "closed");
  connection.playOnline();
  assert.deepEqual(seen, ["open", "closed", "open", "game:start", "closed", "open"], "switching twice changes nothing");
});

test("solo play works when the server cannot be reached", () => {
  const online = fake(false), solo = fake();
  const connection = createSwitchableConnection(online.connection, solo.connection);
  connection.connect();
  assert.equal(connection.getStatus(), "closed");
  connection.playSolo();
  assert.equal(connection.getStatus(), "open");
});
