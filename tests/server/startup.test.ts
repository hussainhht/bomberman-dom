import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import test from "node:test";
import WebSocket from "ws";
import { createChatSendMessage, isChatMessage, isChatResult } from "../../src/shared/protocol/chat.js";
import { parseCommonMessage, type CommonMessage } from "../../src/shared/protocol/common.js";
import { isPlayerConnectedMessage } from "../../src/shared/protocol/connection.js";
import { createJoinByCodeMessage, createPrivateLobbyMessage } from "../../src/shared/protocol/join.js";
import { isPlayerJoinedMessage, isRoomUpdateMessage } from "../../src/shared/protocol/room.js";

test("real startup composes configured HTTP serving with identity, lobby and chat, then shuts down", { timeout: 10_000 }, async t => {
  const reserve = createServer();
  reserve.listen(0, "127.0.0.1");
  await once(reserve, "listening");
  const address = reserve.address();
  assert.ok(address && typeof address === "object");
  const port = address.port;
  await new Promise<void>(resolve => reserve.close(() => resolve()));

  const root = fileURLToPath(new URL("../../", import.meta.url));
  const child = spawn(process.execPath, ["--import", "tsx", "src/server/main.ts", "--dev"], {
    cwd: root,
    env: { ...process.env, SERVER_HOST: "127.0.0.1", SERVER_PORT: String(port) },
    stdio: ["ignore", "pipe", "pipe"],
  });
  const exited = once(child, "exit");
  const clients: WebSocket[] = [];
  t.after(async () => {
    for (const client of clients) client.terminate();
    if (child.exitCode === null && child.signalCode === null) child.kill("SIGTERM");
    await exited;
  });
  let output = "";
  child.stderr.on("data", chunk => { output = (output + chunk.toString()).slice(-16_384); });
  const ready = new Promise<void>(resolve => {
    child.stdout.on("data", chunk => {
      output = (output + chunk.toString()).slice(-16_384);
      if (output.includes(`Bombing Bad server: http://127.0.0.1:${port}`)) resolve();
    });
  });
  await Promise.race([ready, exited.then(() => { throw new Error(`Startup exited early: ${output}`); })]);
  const origin = `http://127.0.0.1:${port}`;
  const health = await fetch(`${origin}/health`);
  assert.equal(health.status, 200);
  assert.deepEqual(await health.json(), { status: "ok" });
  assert.equal((await fetch(`${origin}/`)).status, 404);

  async function connect() {
    const socket = new WebSocket(`${origin.replace("http:", "ws:")}/ws/lobby`);
    clients.push(socket);
    const queue: CommonMessage[] = [];
    let waiter: { type: string; resolve: (message: CommonMessage) => void } | undefined;
    socket.on("message", data => {
      const parsed = parseCommonMessage(data.toString());
      assert.ok(parsed.ok);
      if (waiter?.type === parsed.message.type) {
        const pending = waiter;
        waiter = undefined;
        pending.resolve(parsed.message);
      } else queue.push(parsed.message);
    });
    const next = (type: string): Promise<CommonMessage> => {
      const index = queue.findIndex(message => message.type === type);
      if (index >= 0) return Promise.resolve(queue.splice(index, 1)[0]!);
      assert.equal(waiter, undefined);
      return new Promise(resolve => { waiter = { type, resolve }; });
    };
    await once(socket, "open");
    const identity = await next("player:connected");
    assert.ok(isPlayerConnectedMessage(identity));
    return { socket, next, playerId: identity.payload.playerId };
  }

  const host = await connect();
  const guest = await connect();
  assert.notEqual(host.playerId, guest.playerId);
  host.socket.send(JSON.stringify(createPrivateLobbyMessage("Bader", "req_1")));
  const joined = await host.next("player:joined");
  assert.ok(isPlayerJoinedMessage(joined));
  const initialRoom = await host.next("room:update");
  assert.ok(isRoomUpdateMessage(initialRoom));
  assert.equal(typeof initialRoom.payload.code, "string");
  guest.socket.send(JSON.stringify(createJoinByCodeMessage("Hussain", initialRoom.payload.code as string, "req_1")));
  const guestJoined = await guest.next("player:joined");
  assert.ok(isPlayerJoinedMessage(guestJoined));
  assert.equal(guestJoined.roomId, joined.roomId);
  const sharedRoom = await host.next("room:update");
  assert.ok(isRoomUpdateMessage(sharedRoom));
  assert.equal(sharedRoom.payload.players.length, 2);
  assert.deepEqual(await guest.next("room:update"), sharedRoom);

  host.socket.send(JSON.stringify(createChatSendMessage("مرحبا from startup", "req_2")));
  const result = await host.next("request:result");
  assert.ok(isChatResult(result));
  assert.equal(result.payload.status, "accepted");
  const chat = await host.next("chat:message");
  assert.ok(isChatMessage(chat));
  assert.equal(chat.payload.playerId, host.playerId);
  assert.equal(chat.payload.text, "مرحبا from startup");
  assert.deepEqual(await guest.next("chat:message"), chat);

  const closed = clients.map(client => once(client, "close"));
  child.kill("SIGTERM");
  // Windows implements child.kill(SIGTERM) as forced termination. HTTP/WS
  // cleanup is covered in-process; a real Ctrl+C check remains manual there.
  assert.deepEqual(await exited, process.platform === "win32" ? [null, "SIGTERM"] : [0, null]);
  await Promise.all(closed);
  const rebound = createServer();
  rebound.listen(port, "127.0.0.1");
  await once(rebound, "listening");
  await new Promise<void>(resolve => rebound.close(() => resolve()));
});
