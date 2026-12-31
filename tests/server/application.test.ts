import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtemp, mkdir, rm, symlink, writeFile } from "node:fs/promises";
import { request, type IncomingHttpHeaders } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test, { type TestContext } from "node:test";
import { createServer } from "vite"; // Loading it from a busy disk can take longer than a test may.
import WebSocket from "ws";
import { createApplication } from "../../src/server/application.js";
import { readServerConfig, serverUrl } from "../../src/server/config.js";

async function fixture(t: TestContext, built = true) {
  const directory = await mkdtemp(join(tmpdir(), "bombing-bad-server-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const frontendDir = join(directory, "dist");
  await mkdir(join(frontendDir, "assets"), { recursive: true });
  await writeFile(join(frontendDir, "index.html"), "<h1>Bombing Bad</h1>");
  await writeFile(join(frontendDir, "assets", "app.js"), "export const ready = true;");
  await mkdir(join(directory, "private"));
  await writeFile(join(directory, "private", "secret.txt"), "private source");
  // Directory junctions exercise realpath containment without Windows symlink privileges.
  await symlink(join(directory, "private"), join(frontendDir, "leak"), process.platform === "win32" ? "junction" : "dir");
  const application = await createApplication({ frontendDir: built ? frontendDir : null });
  const clients: WebSocket[] = [];
  t.after(async () => {
    for (const client of clients) client.terminate();
    await application.close();
  });
  const address = await application.listen({ host: "127.0.0.1", port: 0 });
  const origin = `http://127.0.0.1:${address.port}`;
  return {
    ...application,
    directory,
    origin,
    connect(url = origin.replace("http:", "ws:") + "/ws") {
      const client = new WebSocket(url);
      clients.push(client);
      return once(client, "open").then(() => client);
    },
  };
}

type HttpResult = { status: number | undefined; headers: IncomingHttpHeaders; body: string };

function portOf(server: { address(): string | import("node:net").AddressInfo | null }): number {
  const address = server.address();
  assert.ok(address && typeof address === "object");
  return address.port;
}

function get(origin: string, path: string, method = "GET"): Promise<HttpResult> {
  return new Promise((resolve, reject) => {
    const req = request(origin, { path, method }, response => {
      const chunks: Buffer[] = [];
      response.on("data", chunk => chunks.push(chunk));
      response.on("end", () => resolve({
        status: response.statusCode,
        headers: response.headers,
        body: Buffer.concat(chunks).toString(),
      }));
      response.on("error", reject);
    });
    req.on("error", reject);
    req.end();
  });
}

test("local runtime defaults and overrides are validated", () => {
  assert.deepEqual(readServerConfig({}), { host: "127.0.0.1", port: 3000 });
  assert.deepEqual(readServerConfig({ SERVER_HOST: "0.0.0.0", SERVER_PORT: "3001" }), { host: "0.0.0.0", port: 3001 });
  for (const SERVER_PORT of ["", "0", "65536", "3.5", "3000x", " 3000"]) {
    assert.throws(() => readServerConfig({ SERVER_PORT }), /SERVER_PORT/);
  }
  for (const SERVER_HOST of ["", " ", "http://localhost", "[::1]"]) {
    assert.throws(() => readServerConfig({ SERVER_HOST }), /SERVER_HOST/);
  }
  assert.equal(serverUrl({ host: "0.0.0.0", port: 3000 }), "http://127.0.0.1:3000");
  assert.equal(serverUrl({ host: "::", port: 3000 }), "http://[::1]:3000");
});

test("built frontend serves the entry and assets with GET and HEAD", async t => {
  const app = await fixture(t);
  const page = await get(app.origin, "/?example=1");
  assert.equal(page.status, 200);
  assert.equal(page.body, "<h1>Bombing Bad</h1>");
  assert.equal(page.headers["content-type"], "text/html; charset=utf-8");
  const asset = await get(app.origin, "/assets/app.js?v=1");
  assert.equal(asset.status, 200);
  assert.equal(asset.body, "export const ready = true;");
  assert.equal(asset.headers["content-type"], "text/javascript; charset=utf-8");
  const head = await get(app.origin, "/assets/app.js", "HEAD");
  assert.equal(head.status, 200);
  assert.equal(head.body, "");
  assert.equal(head.headers["content-length"], asset.headers["content-length"]);
  const post = await get(app.origin, "/", "POST");
  assert.equal(post.status, 405);
  assert.equal(post.headers.allow, "GET, HEAD");
});

test("the address of a lobby, match, result or solo game opens the page itself", async t => {
  const app = await fixture(t);
  for (const path of ["/lobby/KQMPTR", "/match/KQMPTR", "/results/KQMPTR?x=1", "/lobby/kqmptr/", "/solo"]) {
    const response = await get(app.origin, path);
    assert.equal(response.status, 200, path);
    assert.equal(response.body, "<h1>Bombing Bad</h1>", path);
  }
  for (const path of ["/lobby", "/lobby/ABC", "/lobby/KQMPTR/app.js", "/solo/x", "/other/KQMPTR"]) {
    assert.equal((await get(app.origin, path)).status, 404, path);
  }
});

test("unknown paths, traversal, directories, and escaping symlinks expose no source", async t => {
  const app = await fixture(t);
  for (const path of ["/missing", "/package.json", "/assets/", "/../private/secret.txt", "/%2e%2e/private/secret.txt", "/assets/%2e%2e/%2e%2e/private/secret.txt", "/leak/secret.txt"]) {
    const response = await get(app.origin, path);
    assert.equal(response.status, 404, path);
    assert.equal(response.body, "");
  }
  for (const path of ["/%zz", "/%00", "/%5c..%5cprivate.txt"]) {
    assert.equal((await get(app.origin, path)).status, 400, path);
  }
});

test("development backend serves no frontend or repository files", async t => {
  const app = await fixture(t, false);
  const health = await get(app.origin, "/health");
  assert.equal(health.status, 200);
  assert.deepEqual(JSON.parse(health.body), { status: "ok" });
  assert.equal((await get(app.origin, "/")).status, 404);
  assert.equal((await get(app.origin, "/src/client/main.js")).status, 404);
  const client = await app.connect();
  assert.equal(client.extensions, "");
});

test("startup fails clearly when the built frontend is missing", async t => {
  const directory = await mkdtemp(join(tmpdir(), "bombing-bad-missing-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  await assert.rejects(createApplication({ frontendDir: directory }), /npm run build/);
});

test("receiver failure stays local and repeated shutdown releases HTTP and WebSockets", { timeout: 3000 }, async t => {
  const app = await fixture(t);
  const oversized = await app.connect();
  const rejected = once(oversized, "close");
  oversized.send("x".repeat(8193));
  assert.equal((await rejected)[0], 1009);
  assert.equal((await get(app.origin, "/")).status, 200);
  const healthy = await app.connect();
  const disconnected = once(healthy, "close");
  await Promise.all([app.close(), app.close(), disconnected]);
  assert.equal(app.server.listening, false);
  assert.equal(app.transport.clients.size, 0);
});

test("occupied ports fail rather than silently choosing another port", async t => {
  const app = await fixture(t);
  const other = await createApplication();
  t.after(() => other.close());
  await assert.rejects(other.listen({ host: "127.0.0.1", port: portOf(app.server) }), { code: "EADDRINUSE" });
});

test("the real Vite config proxies two independent clients through /ws", { timeout: 10000 }, async t => {
  const app = await fixture(t, false);
  const previousPort = process.env.SERVER_PORT;
  const previousHost = process.env.SERVER_HOST;
  process.env.SERVER_PORT = String(portOf(app.server));
  process.env.SERVER_HOST = "127.0.0.1";
  t.after(() => {
    if (previousPort === undefined) delete process.env.SERVER_PORT;
    else process.env.SERVER_PORT = previousPort;
    if (previousHost === undefined) delete process.env.SERVER_HOST;
    else process.env.SERVER_HOST = previousHost;
  });
  const starting = createServer({
    configFile: fileURLToPath(new URL("../../vite.config.ts", import.meta.url)),
    server: { port: 0 },
    optimizeDeps: { noDiscovery: true }, // No page is opened, so its imports need no scan.
    logLevel: "silent",
  });
  t.after(async () => (await starting).close()); // Also when it starts too late.
  const vite = await starting;
  if (t.signal.aborted) return;
  await vite.listen();
  const url = `ws://127.0.0.1:${portOf(vite.httpServer!)}/ws`;
  const clients = await Promise.all([app.connect(url), app.connect(url)]);
  const rooms = new Set<string>();
  for (const [index, client] of clients.entries()) {
    const answered = once(client, "message");
    client.send(JSON.stringify({ protocolVersion: 1, type: "player:join", requestId: "req_1", payload: { mode: "create_lobby", nickname: `مرحبا ${index}` } }));
    const { payload } = JSON.parse((await answered)[0].toString());
    assert.equal(payload.status, "accepted");
    assert.equal(payload.data.nickname, `مرحبا ${index}`);
    rooms.add(payload.data.roomId);
    assert.equal(client.extensions, "");
  }
  assert.equal(rooms.size, 2);
});
