import assert from "node:assert/strict";
import { once } from "node:events";
import { connect } from "node:net";
import type { Duplex } from "node:stream";
import test from "node:test";
import { WebSocket } from "ws";
import { createApplication } from "../../src/server/application.js";

const local = { host: "127.0.0.1", port: 0 };

test("a peer that pings without reading is dropped instead of filling memory", { timeout: 30_000 }, async t => {
  const app = await createApplication({ enableOrchestrator: true });
  t.after(() => app.close());
  const { port } = await app.listen(local);
  const socket = connect({ ...local, port });
  socket.on("error", () => {});
  t.after(() => socket.destroy());
  socket.write(`GET /ws HTTP/1.1\r\nHost: localhost\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n` +
    `Sec-WebSocket-Version: 13\r\nSec-WebSocket-Key: ${Buffer.alloc(16).toString("base64")}\r\n\r\n`);
  await once(socket, "data");
  socket.pause();
  const [client] = app.transport.clients;
  assert.ok(client);
  let closed = false;
  client.once("close", () => { closed = true; });

  // A masked ping with the largest allowed body. The zero mask leaves it readable.
  const ping = Buffer.concat([Buffer.from([0x89, 0x80 | 125, 0, 0, 0, 0]), Buffer.alloc(125)]);
  const burst = Buffer.concat(Array<Buffer>(2_000).fill(ping));
  let peak = 0;
  for (let sent = 0; !closed && sent < 64 * 1024 * 1024; sent += burst.length) {
    socket.write(burst);
    await new Promise(resolve => setImmediate(resolve));
    peak = Math.max(peak, client.bufferedAmount);
  }
  if (!closed) await once(client, "close", { signal: AbortSignal.timeout(5_000) });
  assert.ok(peak < 1024 * 1024, `the server queued ${peak} bytes of replies`);

  const other = new WebSocket(`ws://127.0.0.1:${port}/ws`);
  t.after(() => other.terminate());
  await once(other, "open");
});

for (const path of ["/nope", "/ws"]) {
  for (const moment of ["before", "after"] as const) {
    test(`an upgrade to ${path} reset ${moment} the answer leaves the server running`, { timeout: 5_000 }, async t => {
      const app = await createApplication({ enableOrchestrator: true });
      t.after(() => app.close());
      const { port } = await app.listen(local);
      const socket = connect({ ...local, port });
      socket.on("error", () => {});
      const gone = once(socket, "close");
      // Runs ahead of the application's own handler, so its answer meets a connection that is already lost.
      const upgraded = new Promise<Duplex>(resolve => app.server.prependOnceListener("upgrade", (_request, serverSide) => {
        if (moment === "before") socket.resetAndDestroy();
        resolve(serverSide);
      }));
      socket.write(`GET ${path} HTTP/1.1\r\nHost: localhost\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n` +
        `Sec-WebSocket-Version: 13\r\nSec-WebSocket-Key: ${Buffer.alloc(16).toString("base64")}\r\n\r\n`);
      const serverSide = await upgraded;
      if (moment === "after") {
        await once(socket, "data");
        socket.resetAndDestroy();
      }
      await gone;
      if (!serverSide.destroyed) await new Promise<void>(resolve => serverSide.once("close", () => resolve()));
      assert.equal((await fetch(`http://127.0.0.1:${port}/health`)).status, 200);
    });
  }
}

test("a refused upgrade is closed while the server runs, and a closed one is forgotten", { timeout: 5_000 }, async t => {
  const app = await createApplication({ enableOrchestrator: true });
  t.after(() => app.close());
  const { port } = await app.listen(local);
  const upgrade = async (path: string) => {
    // Never closes its own half, so only the server can end this connection.
    const socket = connect({ ...local, port, allowHalfOpen: true });
    socket.on("error", () => {});
    t.after(() => socket.destroy());
    const arrived = once(app.server, "upgrade");
    socket.write(`GET ${path} HTTP/1.1\r\nHost: localhost\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n` +
      `Sec-WebSocket-Version: 13\r\nSec-WebSocket-Key: ${Buffer.alloc(16).toString("base64")}\r\n\r\n`);
    const [, serverSide] = await arrived as [unknown, Duplex];
    await once(socket, "data");
    return { socket, serverSide };
  };
  const refused = await upgrade("/nope");
  if (!refused.serverSide.destroyed) await once(refused.serverSide, "close", { signal: AbortSignal.timeout(2_000) });
  const player = await upgrade("/ws");
  const gone = once(player.serverSide, "close");
  player.socket.destroy();
  await gone;
  // Closing the server destroys what it still holds. These two are not among it.
  const late = [refused, player].map(({ serverSide }) => t.mock.method(serverSide, "destroy"));
  await app.close();
  assert.deepEqual(late.map(destroy => destroy.mock.callCount()), [0, 0]);
});
