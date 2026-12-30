import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { connect, createServer, type AddressInfo, type Socket } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { createApplication } from "../../src/server/application.js";

const local = { host: "127.0.0.1", port: 0 };

test("failed binds remove only their own listeners and allow retry before disposal", async t => {
  const busy = await createApplication();
  const next = await createApplication({ enableOrchestrator: true });
  t.after(async () => { await Promise.all([busy.close(), next.close()]); });
  const { port } = await busy.listen(local);
  const observer = () => {};
  next.server.on("listening", observer);
  const original = next.server.listeners("listening");
  const count = next.server.listenerCount("error");
  await assert.rejects(next.listen({ ...local, port }), { code: "EADDRINUSE" });
  assert.deepEqual(next.server.listeners("listening"), original);
  await assert.rejects(next.listen({ ...local, port: -1 }));
  assert.equal(next.server.listenerCount("error"), count);
  await busy.close();
  assert.equal((await next.listen({ ...local, port })).port, port);
  await next.close();
  await assert.rejects(next.listen(local), /closed/i);
  assert.equal(next.server.listening, false);
});

test("shutdown during a pending bind settles both promises without leaving a listener", { timeout: 5000 }, async () => {
  const app = await createApplication({ enableOrchestrator: true });
  const listeners = app.server.listeners("listening");
  const binding = app.listen(local);
  const closing = app.close();
  await Promise.all([assert.rejects(binding, /closed/i), closing]);
  assert.equal(app.server.listening, false);
  assert.deepEqual(app.server.listeners("listening"), listeners);
  assert.equal(app.server.listenerCount("upgrade"), 0);
});

for (const [name, where] of [
  ["by name", { host: "localhost" }], ["by address", { host: "127.0.0.1" }], ["on every address", {}],
] as const) {
  test(`shutdown while a bind ${name} is failing does not end the process`, { timeout: 5000 }, async t => {
    const busy = createServer();
    t.after(() => busy.close());
    busy.listen({ port: 0, ...where });
    await once(busy, "listening");
    const { port } = busy.address() as AddressInfo;
    const app = await createApplication({ enableOrchestrator: true });
    await Promise.all([assert.rejects(app.listen({ port, ...where }), /closed/i), app.close()]);
    await delay(50); // The runner fails this test if the late error reaches nobody.
    assert.equal(app.server.listening, false);
  });
}

test("a half-open rejected upgrade cannot hold shutdown open", { timeout: 5000 }, async t => {
  const app = await createApplication();
  const { port } = await app.listen(local);
  const socket = connect({ ...local, port, allowHalfOpen: true });
  t.after(async () => { socket.destroy(); await app.close(); });
  socket.write("GET /ws/lobby HTTP/1.1\r\nHost: localhost\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n\r\n");
  const [response] = await once(socket, "data");
  assert.match(String(response), /^HTTP\/1.1 404 /);
  await app.close();
  assert.equal(app.server.listening, false);
});

for (const path of ["/nope", "/ws"]) {
  test(`a peer that never reads cannot hold shutdown open with a refused upgrade to ${path}`, { timeout: 10_000 }, async t => {
    const root = await mkdtemp(join(tmpdir(), "bb-shutdown-"));
    t.after(() => rm(root, { recursive: true, force: true }));
    await writeFile(join(root, "index.html"), "home");
    await writeFile(join(root, "large.png"), Buffer.alloc(30 * 1024 * 1024));
    const app = await createApplication({ frontendDir: root });
    const { port } = await app.listen(local);
    const accepted = once(app.server, "connection");
    const socket = connect({ ...local, port });
    socket.on("error", () => {});
    t.after(async () => { socket.destroy(); await app.close(); });
    socket.pause();
    socket.write("GET /large.png HTTP/1.1\r\nHost: localhost\r\n\r\n");
    const [serverSide] = await accepted as [Socket];
    // Wait until the download is stuck, so the answer to the upgrade has to queue behind it.
    for (let written = -1; !serverSide.writableNeedDrain || serverSide.bytesWritten !== written; await delay(50)) written = serverSide.bytesWritten;
    const upgrade = once(app.server, "upgrade");
    // "/ws" is refused for its missing key.
    socket.write(`GET ${path} HTTP/1.1\r\nHost: localhost\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n\r\n`);
    await upgrade;
    await app.close();
    assert.equal(app.server.listening, false);
  });
}

test("shutdown drops half-sent requests and admits nobody who upgrades meanwhile", { timeout: 5000 }, async t => {
  const app = await createApplication({ enableOrchestrator: true });
  const { port } = await app.listen(local);
  const accepted: Socket[] = [];
  app.server.on("connection", socket => accepted.push(socket));
  const half = connect({ ...local, port });
  const late = connect({ ...local, port });
  t.after(() => { half.destroy(); late.destroy(); });
  for (const socket of [half, late]) socket.on("error", () => {});
  // Both requests have started and are missing their last line.
  half.write("GET /health HTTP/1.1\r\nHost: localhost\r\n");
  late.write(`GET /ws HTTP/1.1\r\nHost: localhost\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n` +
    `Sec-WebSocket-Version: 13\r\nSec-WebSocket-Key: ${Buffer.alloc(16).toString("base64")}\r\n`);
  // Until its first bytes arrive a connection is idle, and Node closes idle ones itself.
  while (accepted.filter(socket => socket.bytesRead > 0).length < 2) await delay(5);
  let admitted = 0;
  let refused: Promise<void> | undefined;
  app.transport.on("connection", () => admitted++);
  const answer = once(late, "close");
  // Deliver the late upgrade while close() is waiting for the transport.
  const closeTransport = app.transport.close.bind(app.transport);
  app.transport.close = done => closeTransport(() => {
    refused = assert.rejects(once(connect({ ...local, port }), "connect"), { code: "ECONNREFUSED" });
    app.server.once("upgrade", () => setImmediate(() => done?.()));
    late.once("close", () => done?.());
    late.write("\r\n");
  });
  let text = "";
  late.on("data", chunk => { text += chunk; });
  await Promise.all([app.close(), answer, once(half, "close")]);
  assert.match(text, /^HTTP\/1.1 503 /);
  assert.equal(admitted, 0);
  assert.ok(refused);
  await refused;
});
