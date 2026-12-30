import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { gunzipSync } from "node:zlib";
import WebSocket from "ws";
import { createApplication } from "../../src/server/application.js";

const shareOrigin = "http://192.0.2.5:3000";
const script = "export const ready = true;";
const asset = "/assets/main-A0_bC-23.js";

async function setup(t: TestContext, built = true) {
  const root = await mkdtemp(join(tmpdir(), "bb-http-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, "assets"));
  await writeFile(join(root, "index.html"), "home");
  await writeFile(join(root, asset), script);
  const app = await createApplication({ frontendDir: built ? root : null, shareOrigin });
  t.after(() => app.close());
  const { port } = await app.listen({ host: "127.0.0.1", port: 0 });
  async function read(path: string, method = "GET", headers: Record<string, string> = {}) {
    const req = request({ host: "127.0.0.1", port, method, path, headers });
    const response = once(req, "response");
    req.end();
    const [res] = await response as [import("node:http").IncomingMessage];
    const chunks: Buffer[] = [];
    for await (const chunk of res) chunks.push(chunk);
    assert.equal(res.headers["x-powered-by"], undefined);
    return { status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) };
  }
  return { app, port, read, root };
}

for (const built of [true, false]) {
  test(`metadata is exact GET only and empty failures stay empty (built=${built})`, async t => {
    const { read } = await setup(t, built);
    for (const path of ["/health", "/share-origin"]) {
      const response = await read(path);
      assert.equal(response.status, 200);
      assert.equal(response.headers["content-type"], "application/json");
      assert.equal(response.headers.etag, undefined);
      assert.equal(response.headers["cache-control"], path === "/health" ? undefined : "no-store");
      assert.equal(response.body.toString(), JSON.stringify(path === "/health" ? { status: "ok" } : { origin: shareOrigin }));
      for (const invalid of [path + "/", path + "?", path + "?q=x", path.toUpperCase(), "/" + path]) {
        assert.equal((await read(invalid)).status, 404, invalid);
      }
      assert.equal((await read(path, "HEAD")).status, 404);
      for (const method of ["POST", "OPTIONS", "PUT", "PATCH", "DELETE"]) {
        const rejected = await read(path, method);
        assert.equal(rejected.status, 405);
        assert.equal(rejected.headers.allow, "GET, HEAD");
        assert.equal(rejected.body.length, 0);
      }
    }
    assert.equal((await read("/%zz", "POST")).status, 405);
    assert.equal((await read("/%zz")).status, 400);
    assert.equal((await read("/lobby/ioABcd/")).status, built ? 200 : 404);
  });
}

test("hashed variants retain gzip, cache and exact validator semantics", async t => {
  const { read } = await setup(t);
  const gzip = { "accept-encoding": "gzip" };
  const identity = await read(asset);
  const compressed = await read(asset + "?v=2", "GET", gzip);
  assert.equal(gunzipSync(compressed.body).toString(), script);
  assert.equal(compressed.headers["content-encoding"], "gzip");
  assert.equal(compressed.headers["cache-control"], "public, max-age=31536000, immutable");
  assert.equal(compressed.headers.vary, "Accept-Encoding");
  assert.equal(compressed.headers["x-content-type-options"], "nosniff");
  assert.notEqual(compressed.headers.etag, identity.headers.etag);
  const head = await read(asset, "HEAD", gzip);
  assert.equal(head.headers["content-length"], String(compressed.body.length));
  assert.equal(head.body.length, 0);
  const validator = { "if-none-match": compressed.headers.etag! };
  const fresh = await read(asset, "GET", { ...gzip, ...validator });
  assert.equal(fresh.status, 304);
  assert.equal(fresh.body.length, 0);
  assert.equal(fresh.headers.etag, compressed.headers.etag);
  assert.equal((await read(asset, "GET", validator)).status, 200);
  assert.equal((await read(asset, "GET", { "if-none-match": "*" })).status, 200);
  assert.equal((await read("/")).headers["cache-control"], "no-cache");
});

test("only the exact upgrade path accepts a query and shutdown isolates two listeners", async t => {
  const a = await setup(t);
  const b = await setup(t, false);
  const open = (path: string) => new WebSocket(`ws://127.0.0.1:${a.port}${path}`);
  for (const path of ["/WS", "/ws/", "/ws/lobby"]) {
    const rejected = open(path);
    await assert.rejects(once(rejected, "open"), /404/);
  }
  const socket = open("/ws?token=test");
  await once(socket, "open");
  assert.equal(socket.extensions, "");
  const closed = once(socket, "close");
  await Promise.all([a.app.close(), closed]);
  assert.equal(a.app.transport.clients.size, 0);
  assert.equal((await b.read("/health")).status, 200);
});
