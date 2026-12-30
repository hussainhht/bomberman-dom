import assert from "node:assert/strict";
import { once } from "node:events";
import { connect } from "node:net";
import test from "node:test";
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
