import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import test from "node:test";
import WebSocket from "ws";
import { parseCommonMessage, type CommonMessage } from "../../src/shared/protocol/common.js";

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
    const socket = new WebSocket(`${origin.replace("http:", "ws:")}/ws`);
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
    return {
      send(type: string, requestId: string, payload: CommonMessage["payload"]) {
        socket.send(JSON.stringify({ protocolVersion: 1, type, requestId, payload }));
      },
      next,
    };
  }

  const host = await connect();
  const guest = await connect();
  host.send("player:join", "req_1", { mode: "create_lobby", nickname: "Bader" });
  const joined = await host.next("request:result");
  assert.equal(joined.requestId, "req_1");
  assert.equal(joined.payload.status, "accepted");
  const hostIdentity = joined.payload.data as { playerId: string; roomId: string };
  assert.equal(typeof hostIdentity.playerId, "string");
  const initialRoom = await host.next("room:update");
  assert.equal(initialRoom.roomId, hostIdentity.roomId);
  assert.equal(typeof initialRoom.payload.roomCode, "string");
  guest.send("player:join", "req_1", { mode: "code", nickname: "Hussain", code: initialRoom.payload.roomCode });
  const guestJoined = await guest.next("request:result");
  assert.equal(guestJoined.requestId, "req_1");
  assert.equal(guestJoined.payload.status, "accepted");
  const guestIdentity = guestJoined.payload.data as typeof hostIdentity;
  assert.equal(guestIdentity.roomId, hostIdentity.roomId);
  assert.equal(typeof guestIdentity.playerId, "string");
  assert.notEqual(guestIdentity.playerId, hostIdentity.playerId);
  const sharedRoom = await host.next("room:update");
  assert.equal(sharedRoom.payload.playerCount, 2);
  assert.deepEqual(await guest.next("room:update"), sharedRoom);

  host.send("chat:send", "req_2", { text: "مرحبا from startup" });
  const result = await host.next("request:result");
  assert.equal(result.requestId, "req_2");
  assert.equal(result.payload.status, "accepted");
  const chat = await host.next("chat:message");
  assert.equal(chat.payload.playerId, hostIdentity.playerId);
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
