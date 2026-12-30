// node --import tsx scripts/perf/express-differential.mjs <original checkout> [candidate checkout]
// A disposable test process. Control session entropy as well as the game seed so
// IDs, their use as object keys, and tie ordering can all be compared exactly.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import { once } from "node:events";
import { mkdir, mkdtemp, rm, utimes, writeFile } from "node:fs/promises";
import { request } from "node:http";
import { syncBuiltinESMExports } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import WebSocket from "ws";
import { connect as openSocket } from "node:net";
import { playScenario } from "./live-scenario.mjs";

const [before, after = "."] = process.argv.slice(2);
assert.ok(before, "Supply a checkout of the original revision");
const root = await mkdtemp(join(tmpdir(), "express-compare-"));
const asset = "/assets/main-Abc_1234.js";
const { randomUUID, randomInt } = crypto;
const digest = value => crypto.createHash("sha256").update(JSON.stringify(value)).digest("hex");

/** The commit of a checkout, marked when files differ from it. */
function commitOf(directory) {
  try {
    return execFileSync("git", ["describe", "--always", "--dirty", "--abbrev=12", "--exclude=*"], { cwd: resolve(directory), encoding: "utf8" }).trim();
  } catch { return "not a Git checkout"; }
}

async function exercise(directory) {
  let id = 0, now = 1000;
  crypto.randomUUID = () => "00000000-0000-4000-8000-" + String(++id).padStart(12, "0");
  crypto.randomInt = max => ++id % max;
  syncBuiltinESMExports();
  const { createApplication } = await import(pathToFileURL(resolve(directory, "src/server/application.ts")).href);
  const app = await createApplication({ frontendDir: root, shareOrigin: "http://192.0.2.1:3000", enableOrchestrator: true,
    orchestratorOptions: { nowMs: () => now, workMs: () => 0, autoScheduleMatches: false,
      createSeed: () => 42, seatHoldMs: 0, lobbyWaitMs: 0, countdownDurationMs: 0 } });
  const peers = [], http = [];
  try {
    const { port } = await app.listen({ host: "127.0.0.1", port: 0 });
    const fetchRaw = (path, method = "GET", headers = {}) => new Promise((ok, fail) => {
      request({ host: "127.0.0.1", port, path, method, headers }, async response => {
        const chunks = [];
        try {
          for await (const chunk of response) chunks.push(chunk);
          const { date, ...stable } = response.headers;
          const row = { path, method, headers, status: response.statusCode, response: stable, body: Buffer.concat(chunks).toString("base64") };
          http.push(row);
          ok(row);
        } catch (error) { fail(error); }
      }).on("error", fail).end();
    });
    for (const path of ["/", "/health", "/health?", "/Health", "/health/", "/share-origin", "/share-origin?a", "/share-origin/",
      "/solo", "/solo/", "/lobby/ABCDEF", "/lobby/IOiobc/", "/match/abcdef?x", "/results/abcd12", "/%73olo",
      "/assets/", asset, "/favicon.ico", "/missing", "/%00", "/%zz", "/%5c", "/../outside", "/%2e%2e/secret", "//health"]) {
      for (const method of ["GET", "HEAD", "OPTIONS", "POST"]) await fetchRaw(path, method);
    }
    for (const encoding of ["gzip", "identity", "gzip;q=0"]) {
      const headers = { "accept-encoding": encoding };
      const entry = await fetchRaw(asset, "GET", headers);
      await fetchRaw(asset, "HEAD", headers);
      await fetchRaw(asset, "GET", { ...headers, "if-none-match": entry.response.etag });
      await fetchRaw(asset, "GET", { ...headers, "if-none-match": "*" });
    }
    // Request lines that HTTP clients refuse to send, byte for byte apart from the date.
    const raw = [];
    for (const line of ["GET http://[::1/", "HEAD http://[::1/", "POST http://[::1/", "OPTIONS http://[::1/", "GET http://h/health", "GET *",
      "OPTIONS *", "GET ?x", "GET /health#x", "GET //a@[::1/#", "GET //h/health", "GET /\\health", "GET /health;x", "get /health", "CONNECT h:80"]) {
      const socket = openSocket({ host: "127.0.0.1", port });
      socket.write(`${line} HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n`);
      let text = "";
      for await (const chunk of socket) text += chunk;
      raw.push({ line, text: text.replace(/^Date: .*\r\n/m, "") });
    }
    async function connect() {
      const socket = new WebSocket(`ws://127.0.0.1:${port}/ws?test=1`);
      const frames = [];
      let counter = 0;
      const send = (type, payload = {}, extra = {}) => socket.send(JSON.stringify({
        protocolVersion: 1, type, payload, requestId: "req_" + ++counter, ...extra,
      }));
      socket.on("message", data => frames.push(JSON.parse(data)));
      async function until(type) {
        const from = frames.length;
        const signal = AbortSignal.timeout(10000);
        while (!frames.slice(from).some(frame => frame.type === type)) await once(socket, "message", { signal });
      }
      const flush = () => { send("clock:ping"); return until("clock:pong"); };
      peers.push({ socket, frames });
      await once(socket, "open");
      return { frames, socket, until, flush, send };
    }
    const a = await connect(), b = await connect();
    a.socket.send("{");
    a.send("player:join", { mode: "create_lobby", nickname: "Alpha" });
    await a.flush();
    const { roomId, roomCode } = a.frames.find(m => m.type === "request:result").payload.data;
    a.send("chat:send", { text: "hello" }, { roomId });
    await a.flush();
    b.send("player:join", { mode: "code", nickname: "Beta", code: roomCode });
    await Promise.all([a.until("game:start"), b.until("game:start")]);
    const { matchId } = a.frames.find(m => m.type === "game:start");
    a.send("player:move", { inputSeq: 1, direction: "right" }, { roomId, matchId });
    await a.flush();
    for (let bomb = 0; bomb < 3; bomb++) {
      b.send("player:bomb", {}, { roomId, matchId });
      await b.flush();
      for (let step = 0; step < 80; step++) {
        now += 50;
        app.orchestrator.runMatchTimingPass();
      }
      await Promise.all([a.flush(), b.flush()]);
    }
    assert.ok(a.frames.filter(m => m.type === "game:update").length >= 210);
    assert.equal(a.frames.filter(m => m.type === "game:end").length, 1);
    a.send("player:join", { mode: "rematch", nickname: "Alpha" });
    await a.flush();
    b.send("player:join", { mode: "rematch", nickname: "Beta" });
    await Promise.all([a.until("game:start"), b.until("game:start")]);
    assert.equal(a.frames.filter(m => m.type === "game:start").length, 2);
    b.send("player:leave");
    await b.flush();
    await a.flush();
    const frames = peers.map(p => p.frames);
    const timing = app.orchestrator.getMatchTiming();
    const { log, timing: scenarioTiming, types } = await playScenario(createApplication);
    return { http, raw, frames, timing, scenario: log, scenarioTiming, scenarioTypes: types };
  } finally {
    for (const peer of peers) peer.socket.terminate();
    await app.close();
    assert.equal(app.transport.clients.size, 0);
    assert.equal(app.orchestrator.getRooms().size, 0);
  }
}
try {
  await mkdir(join(root, "assets"));
  await writeFile(join(root, asset), "export const test = 1;");
  await writeFile(join(root, "index.html"), "<title>Test</title>");
  // ETags contain the file time. A fixed one gives every run the same digest.
  for (const file of ["index.html", asset]) await utimes(join(root, file), 1_700_000_000, 1_700_000_000);
  const original = await exercise(before);
  const candidate = await exercise(after);
  for (const [part, expected] of Object.entries(original)) {
    const actual = candidate[part];
    if (Array.isArray(expected)) {
      assert.equal(actual.length, expected.length);
      expected.forEach((value, i) => assert.deepEqual(actual[i], value, part + " index " + i));
    } else assert.deepEqual(actual, expected);
  }
  console.log(JSON.stringify({ compared: [commitOf(before), commitOf(after)], http: original.http.length, statuses: Object.fromEntries([...new Set(original.http.map(r => r.status))].map(s => [s, original.http.filter(r => r.status === s).length])),
    frames: original.frames.map(list => list.length), frameTypes: [...new Set(original.frames.flat().map(m => m.type))],
    rawRequestLines: original.raw.length, timing: original.timing, scenarioSends: original.scenario.length, scenarioTypes: original.scenarioTypes,
    scenarioTiming: original.scenarioTiming, original: digest(original), candidate: digest(candidate), cleanup: "both empty" }, null, 2));
} finally {
  Object.assign(crypto, { randomUUID, randomInt });
  syncBuiltinESMExports();
  await rm(root, { recursive: true, force: true });
}
