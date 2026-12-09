import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import WebSocket from "ws";
import { createApplication } from "../../src/server/application.js";
import { parseCommonMessage, type CommonMessage } from "../../src/shared/protocol/common.js";

test("the sole WebSocket route admits separate private rooms and rejects the retired preview", { timeout: 5000 }, async t => {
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

  const retired = new WebSocket(`ws://127.0.0.1:${address.port}/ws/lobby?probe=1`);
  clients.push(retired);
  await assert.rejects(once(retired, "open"), /Unexpected server response: 404/);
  clients.pop();

  async function createPrivateRoom(path: string, nickname: string) {
    const client = await connect(path);
    client.socket.send(JSON.stringify({
      protocolVersion: 1, type: "player:join", requestId: "req_1",
      payload: { nickname, mode: "create_lobby" },
    }));
    const result = await client.next("request:result");
    const room = await client.next("room:update");
    assert.equal(result.payload.status, "accepted");
    assert.equal(room.payload.visibility, "private");
    assert.equal(room.payload.playerCount, 1);
    return { ...client, roomId: room.roomId };
  }

  const first = await createPrivateRoom("/ws", "Bader");
  const second = await createPrivateRoom("/ws?probe=1", "Hussain");
  assert.notEqual(first.roomId, second.roomId);
  for (const client of [first, second]) {
    assert.equal(client.received.filter(message => message.requestId === "req_1").length, 1);
    assert.ok(client.received.every(message => message.roomId === undefined || message.roomId === client.roomId));
  }
  assert.equal(application.transport.clients.size, 2);

  const closed = clients.map(client => once(client, "close"));
  await application.close();
  await Promise.all(closed);
  assert.equal(application.transport.clients.size, 0);
  assert.equal(application.server.listening, false);
});
