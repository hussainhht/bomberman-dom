import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import WebSocket from "ws";
import { createApplication } from "../../src/server/application.js";
import { parseCommonMessage, type CommonMessage } from "../../src/shared/protocol/common.js";
import { createPrivateLobbyMessage } from "../../src/shared/protocol/join.js";

test("arena and lobby preview sockets have one protocol owner and isolated rooms", { timeout: 5000 }, async t => {
  const application = await createApplication({ enableOrchestrator: true });
  const clients: WebSocket[] = [];
  t.after(async () => {
    for (const client of clients) client.terminate();
    await application.close();
  });
  const address = await application.listen({ host: "127.0.0.1", port: 0 });
  async function connect(path: string) {
    const socket = new WebSocket(`ws://127.0.0.1:${address.port}${path}`);
    clients.push(socket);
    const received: CommonMessage[] = [];
    const pending: { type: string; resolve: (value: CommonMessage) => void }[] = [];
    socket.on("message", data => {
      const parsed = parseCommonMessage(data.toString());
      assert.ok(parsed.ok);
      received.push(parsed.message);
      const index = pending.findIndex(waiter => waiter.type === parsed.message.type);
      if (index >= 0) pending.splice(index, 1)[0]!.resolve(parsed.message);
    });
    await once(socket, "open");
    return {
      socket,
      received,
      next(type: string): Promise<CommonMessage> {
        const message = received.find(message => message.type === type);
        return message ? Promise.resolve(message) : new Promise(resolve => pending.push({ type, resolve }));
      },
    };
  }

  const arena = await connect("/ws");
  const lobby = await connect("/ws/lobby?probe=1");
  await lobby.next("player:connected");
  arena.socket.send(JSON.stringify({
    protocolVersion: 1, type: "player:join", requestId: "req_1",
    payload: { nickname: "Bader", mode: "create_lobby" },
  }));
  const arenaResult = await arena.next("request:result");
  assert.equal(arenaResult.payload.status, "accepted");
  const arenaRoom = await arena.next("room:update");

  lobby.socket.send(JSON.stringify(createPrivateLobbyMessage("Hussain", "req_1")));
  const joined = await lobby.next("player:joined");
  const lobbyRoom = await lobby.next("room:update");
  assert.notEqual(joined.roomId, arenaRoom.roomId);
  assert.equal(arenaResult.payload.data !== undefined, true);
  assert.equal(Array.isArray(lobbyRoom.payload.players), true);
  assert.equal(Array.isArray(arenaRoom.payload.players), false);
  assert.equal(arena.received.some(message => message.type === "player:connected"), false);
  assert.equal(arena.received.some(message => message.type === "system:error"), false);
  assert.equal(lobby.received.some(message => message.type === "system:error"), false);
  assert.equal(arena.received.filter(message => message.requestId === "req_1").length, 1);
  assert.equal(lobby.received.filter(message => message.requestId === "req_1").length, 1);
  assert.equal(application.transport.clients.size, 1);
  assert.equal(application.lobbyTransport?.clients.size, 1);

  const closed = clients.map(client => once(client, "close"));
  await application.close();
  await Promise.all(closed);
  assert.equal(application.transport.clients.size, 0);
  assert.equal(application.lobbyTransport?.clients.size, 0);
  assert.equal(application.server.listening, false);
});
