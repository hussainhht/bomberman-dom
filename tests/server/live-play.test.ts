import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { gunzipSync } from "node:zlib";
import { request, type IncomingHttpHeaders } from "node:http";
import WebSocket, { type ClientOptions } from "ws";
import { createApplication } from "../../src/server/application.js";
import { readServerConfig, shareOrigin } from "../../src/server/config.js";
import type { OrchestratorOptions } from "../../src/server/orchestrator.js";

async function live(t: TestContext, orchestratorOptions: OrchestratorOptions = {}) {
  const application = await createApplication({ enableOrchestrator: true, orchestratorOptions: { countdownDurationMs: 40, ...orchestratorOptions } });
  const sockets: WebSocket[] = [];
  t.after(async () => {
    for (const socket of sockets) socket.terminate();
    await application.close();
  });
  const { port } = await application.listen({ host: "127.0.0.1", port: 0 });
  return async (nickname: string, options: ClientOptions = {}) => {
    const socket = new WebSocket(`ws://127.0.0.1:${port}/ws`, options);
    sockets.push(socket);
    const seen: any[] = [];
    const waiting = new Set<() => void>();
    socket.on("message", data => { seen.push(JSON.parse(data.toString())); for (const check of waiting) check(); });
    const next = (matches: (message: any) => boolean) => new Promise<any>(resolve => {
      const check = () => {
        const found = seen.find(matches);
        if (found) { waiting.delete(check); resolve(found); }
      };
      waiting.add(check);
      check();
    });
    await once(socket, "open");
    socket.send(JSON.stringify({ protocolVersion: 1, type: "player:join", requestId: "join", payload: { nickname, mode: "quick_play" } }));
    await next(message => message.type === "request:result" && message.requestId === "join");
    return { socket, seen, next };
  };
}

test("each live match gets its own block layout and drops", { timeout: 10_000 }, async t => {
  const layouts: string[] = [];
  for (let round = 0; round < 2; round++) {
    const join = await live(t);
    const [first] = [await join("Walter"), await join("Jesse")];
    const start = await first.next(message => message.type === "game:start");
    layouts.push(JSON.stringify(start.payload.map.blocks));
  }
  assert.notEqual(layouts[0], layouts[1]);
});

test("supplied seeds still reproduce a match exactly", { timeout: 10_000 }, async t => {
  const layouts: string[] = [];
  for (let round = 0; round < 2; round++) {
    const join = await live(t, { createSeed: () => 7 });
    const [first] = [await join("Walter"), await join("Jesse")];
    layouts.push(JSON.stringify((await first.next(message => message.type === "game:start")).payload.map.blocks));
  }
  assert.equal(layouts[0], layouts[1]);
});

test("a player whose network vanished leaves the room without closing the socket", { timeout: 15_000 }, async t => {
  let skippedMs = 0;
  const join = await live(t, { countdownDurationMs: 600_000, nowMs: () => performance.now() + skippedMs });
  const present = await join("Walter");
  const vanished = await join("Jesse", { autoPong: false });
  await present.next(message => message.type === "room:update" && Object.keys(message.payload.players).length === 2);
  const closed = once(vanished.socket, "close");
  present.seen.length = 0;
  // Two jumps below the stall limit pass the pong window with a probe outstanding.
  skippedMs += 6_000;
  await new Promise(resolve => setTimeout(resolve, 1_200));
  skippedMs += 6_000;
  await closed;
  const update = await present.next(message => message.type === "room:update" && Object.keys(message.payload.players).length === 1);
  assert.deepEqual(Object.values<{ nickname: string }>(update.payload.players).map(player => player.nickname), ["Walter"]);
  assert.equal(present.socket.readyState, WebSocket.OPEN);
});

test("hosted ports and shared addresses come from the environment and the network", () => {
  assert.equal(readServerConfig({ PORT: "8080" }).port, 8080);
  assert.equal(readServerConfig({ PORT: "8080", SERVER_PORT: "4000" }).port, 4000);
  const address = (value: string, internal = false) => [{ address: value, internal, family: "IPv4" as const, netmask: "", mac: "", cidr: null }];
  const interfaces = { "vEthernet (WSL)": address("172.20.0.1"), Loopback: address("127.0.0.1", true), "Wi-Fi": address("192.168.1.20") };
  assert.equal(shareOrigin({ host: "0.0.0.0", port: 3000 }, interfaces), "http://192.168.1.20:3000");
  assert.equal(shareOrigin({ host: "0.0.0.0", port: 3000 }, { "vEthernet (WSL)": address("172.20.0.1") }), "http://172.20.0.1:3000");
  assert.equal(shareOrigin({ host: "0.0.0.0", port: 3000 }, { Loopback: address("127.0.0.1", true) }), null);
  assert.equal(shareOrigin({ host: "127.0.0.1", port: 3000 }, interfaces), null);
});

test("built files revalidate, compress and expose the invite address", async t => {
  const directory = await mkdtemp(join(tmpdir(), "bombing-bad-http-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  await mkdir(join(directory, "assets"));
  await writeFile(join(directory, "index.html"), "<h1>Bombing Bad</h1>");
  await writeFile(join(directory, "assets", "index-AbCd1234.js"), "export const ready = true;".repeat(40));
  await writeFile(join(directory, "assets", "sprite.png"), "image bytes");
  const application = await createApplication({ frontendDir: directory, shareOrigin: "http://192.168.1.20:3000" });
  t.after(() => application.close());
  const { port } = await application.listen({ host: "127.0.0.1", port: 0 });
  const get = (path: string, headers: Record<string, string> = {}) =>
    new Promise<{ status: number | undefined; headers: IncomingHttpHeaders; body: Buffer }>((resolve, reject) => {
      request({ host: "127.0.0.1", port, path, headers }, response => {
        const chunks: Buffer[] = [];
        response.on("data", chunk => chunks.push(chunk));
        response.on("end", () => resolve({ status: response.statusCode, headers: response.headers, body: Buffer.concat(chunks) }));
      }).on("error", reject).end();
    });

  assert.deepEqual(JSON.parse((await get("/share-origin")).body.toString()), { origin: "http://192.168.1.20:3000" });

  const script = await get("/assets/index-AbCd1234.js", { "accept-encoding": "gzip" });
  assert.equal(script.headers["content-encoding"], "gzip");
  assert.match(String(script.headers["cache-control"]), /immutable/);
  assert.equal(gunzipSync(script.body).toString(), "export const ready = true;".repeat(40));

  const image = await get("/assets/sprite.png", { "accept-encoding": "gzip" });
  assert.equal(image.headers["content-encoding"], undefined);
  assert.equal(image.headers["cache-control"], "no-cache");
  const again = await get("/assets/sprite.png", { "if-none-match": String(image.headers.etag) });
  assert.equal(again.status, 304);
  assert.equal(again.body.length, 0);
  // A replaced file must never be answered from an older copy.
  await writeFile(join(directory, "assets", "sprite.png"), "different image bytes");
  const replaced = await get("/assets/sprite.png", { "if-none-match": String(image.headers.etag) });
  assert.equal(replaced.status, 200);
  assert.equal(replaced.body.toString(), "different image bytes");
});
