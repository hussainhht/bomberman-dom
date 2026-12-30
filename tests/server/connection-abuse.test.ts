import assert from "node:assert/strict";
import { once } from "node:events";
import { connect } from "node:net";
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
