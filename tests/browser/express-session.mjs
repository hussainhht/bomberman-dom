// node --import tsx tests/browser/express-session.mjs [--browser=firefox]
// Use an independent Playwright installation just like the other browser suites.
// SESSION_ROOT selects the built checkout. SESSION_OUTPUT stores screenshots,
// session.json and, with SESSION_TRACE=1, a host trace. Trace runs add overhead.
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { isAbsolute, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import { voteForMap } from "./vote.ts";
import { CHARACTER_IDS } from "../../src/shared/constants.ts";

const engine = process.argv.find(arg => arg.startsWith("--browser="))?.slice(10) ?? "chromium";
assert.ok(["chromium", "firefox"].includes(engine));
const modulePath = process.env.BROWSER_AUTOMATION_MODULE ?? "playwright";
const automation = await import(isAbsolute(modulePath) ? pathToFileURL(modulePath).href : modulePath);
const root = resolve(process.env.SESSION_ROOT ?? ".");
const { createApplication } = await import(pathToFileURL(resolve(root, "src/server/application.ts")).href);
const output = resolve(process.env.SESSION_OUTPUT ?? `test-results/session-${engine}`);
await mkdir(output, { recursive: true });

const seed = 213;
const app = await createApplication({
  frontendDir: resolve(root, "dist"),
  enableOrchestrator: true,
  orchestratorOptions: { createSeed: () => seed, seatHoldMs: 250 },
});
const report = {
  engine, seed, seatHoldMs: 250, errors: [], failedRequests: [], httpErrors: [], checkpoints: [],
};
const contexts = [];
let browser, origin;
const trace = process.env.SESSION_TRACE === "1";

async function until(read, description, timeout = 20_000) {
  const deadline = performance.now() + timeout;
  while (performance.now() < deadline) {
    const value = read();
    if (value) return value;
    await delay(20);
  }
  throw new Error("Timed out waiting for " + description);
}

async function player(index) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  contexts[index] = context;
  if (trace && index === 0) await context.tracing.start({ screenshots: true, snapshots: true });
  const page = await context.newPage();
  const frames = [], rooms = [], chats = [];
  const nickname = "Session " + (index + 1);
  const error = message => report.errors.push({ index, message });
  page.on("pageerror", err => error(err.message));
  page.on("console", entry => { if (entry.type() === "error") error(entry.text()); });
  page.on("requestfailed", req => report.failedRequests.push({
    index, path: new URL(req.url()).pathname, error: req.failure()?.errorText,
  }));
  page.on("response", res => {
    if (res.status() >= 400) report.httpErrors.push({ index, path: new URL(res.url()).pathname, status: res.status() });
  });
  let connections = 0;
  page.on("websocket", socket => {
    if (new URL(socket.url()).pathname !== "/ws") return error("Unexpected WebSocket path");
    connections++;
    socket.on("socketerror", message => error(String(message)));
    socket.on("framereceived", frame => {
      const message = JSON.parse(frame.payload.toString());
      if (["game:start", "game:update", "game:end"].includes(message.type)) frames.push(message);
      if (message.type === "room:update") rooms.push(message);
      if (message.type === "chat:message") chats.push(message.payload.text);
      if (message.type === "request:result" && message.payload.status === "rejected") error(message.payload.code);
    });
  });
  await page.goto(origin);
  await page.locator(".status-dot.connected").waitFor();
  await page.locator("#nickname-input").fill(nickname);
  await page.locator(".character-picker-entry .character-option").nth(index).click();
  return { page, nickname, frames, rooms, chats, get connections() { return connections; } };
}

function frameStats(intervals) {
  assert.ok(intervals.length, "host requestAnimationFrame samples");
  intervals.sort((a, b) => a - b);
  const at = p => Number(intervals[Math.ceil(intervals.length * p) - 1].toFixed(2));
  return {
    samples: intervals.length, p50Ms: at(0.5), p95Ms: at(0.95), p99Ms: at(0.99),
    over25Ms: intervals.filter(ms => ms > 25).length,
  };
}

async function play() {
  const players = await Promise.all([0, 1, 2, 3].map(player));
  const [host, ...guests] = players;
  const { page, frames } = host;
  const checkpoint = async name => {
    report.checkpoints.push(name);
    await page.screenshot({ path: resolve(output, name + ".png") });
  };
  await page.getByRole("button", { name: "Create Lobby", exact: true }).click();
  await page.locator("#mode-card-classic").click();
  const code = await page.locator(".room-code-value").textContent();
  const hostId = await page.locator(".pollos-avatar.is-local").getAttribute("data-player-id");
  const position = () => host.rooms.at(-1)?.payload.lobby?.positions[hostId];
  const spawn = await until(position, "host spawn");
  await page.locator("#lobby-world").click();
  await page.keyboard.down("KeyD");
  try {
    await until(() => position()?.x > spawn.x, "server-confirmed lobby walk");
  } finally {
    await page.keyboard.up("KeyD");
  }
  for (const guest of guests) {
    await guest.page.locator("#room-code-input").fill(code);
    await guest.page.getByRole("button", { name: "Join Code", exact: true }).click();
    await guest.page.locator(".pollos-world").waitFor();
    if (guest === guests[0]) {
      await page.locator("#lobby-world").press("KeyT");
      const composer = page.locator("#room-chat-input");
      await composer.fill("Meet at the arena");
      await composer.press("Enter");
      await until(() => guest.chats.includes("Meet at the arena"), "room chat");
      await guest.page.locator(".room-chat-preview .room-chat-text").waitFor();
      await checkpoint("lobby");
    }
  }
  const maps = await Promise.all(players.map(p => voteForMap(p.page, "desert_rv")));
  assert.equal(new Set(maps).size, 1);
  const voted = await Promise.all(players.map(p => until(() => p.rooms.find(room =>
    room.payload.phase === "countdown" && room.payload.playerCount === 4 &&
    Object.keys(room.payload.mapVote?.votes ?? {}).length === 4), "four synchronized votes")));
  for (const room of voted) assert.deepEqual(room, voted[0]);
  await Promise.all(players.map(p => p.page.locator("#match-arena").waitFor()));
  const start = await until(() => frames[0], "first snapshot");
  assert.equal(start.type, "game:start");
  assert.equal(start.payload.map.settingId, maps[0]);
  report.map = maps[0];
  const roster = players.map((p, i) => {
    const entry = Object.values(start.payload.state.players).find(item => item.nickname === p.nickname);
    assert.ok(entry, p.nickname + " was admitted");
    assert.equal(entry.characterId, CHARACTER_IDS[i]);
    return entry;
  });
  await checkpoint("arena");
  await page.evaluate(() => {
    window.intervals = [];
    let last;
    function sample(time) {
      if (last !== undefined) window.intervals.push(time - last);
      last = time;
      window.sampleId = requestAnimationFrame(sample);
    }
    window.sampleId = requestAnimationFrame(sample);
  });
  const headings = roster.map(p => p.x < start.payload.map.columns / 2 ? "KeyD" : "KeyA");
  await Promise.all(players.map(p => p.page.locator("#match-arena").click()));
  const movementStart = performance.now();
  try {
    await Promise.all(players.map((p, i) => p.page.keyboard.down(headings[i])));
    await until(() => frames.find(frame => roster.every(p =>
      Math.abs(frame.payload.state.players[p.id].x - p.x) > 0.1)), "simultaneous movement");
    report.allMovedWithinMs = Math.round(performance.now() - movementStart);
  } finally {
    await Promise.all(players.map((p, i) => p.page.keyboard.up(headings[i])));
  }

  // One deliberate keypress per player per round. Stay on the tile through detonation.
  report.damageTicks = [];
  for (const lives of [2, 1, 0]) {
    await Promise.all(guests.map(p => p.page.keyboard.press("Space")));
    const damaged = await until(() => frames.find(frame => roster.slice(1).every(p =>
      frame.payload.state.players[p.id].lives === lives)), "three guests at " + lives + " lives");
    report.damageTicks.push(damaged.tick);
    if (lives) await until(() => frames.at(-1).matchTimeMs > damaged.matchTimeMs + 500, "flame expiry");
  }
  await Promise.all(players.map(p => until(() => p.frames.at(-1)?.type === "game:end", "match end")));
  report.frameTiming = frameStats(await page.evaluate(() => {
    cancelAnimationFrame(window.sampleId);
    return window.intervals;
  }));
  report.publications = frames.length;
  report.peakConcurrentFlames = Math.max(...frames.map(f => Object.keys(f.payload.state.flames ?? {}).length));
  assert.ok(report.peakConcurrentFlames >= 3);
  assert.equal(frames.at(-1).payload.state.outcome.winnerPlayerId, hostId);
  for (let i = 1; i < frames.length; i++) assert.equal(frames[i].seq, frames[i - 1].seq + 1);
  for (const guest of guests) {
    assert.equal(guest.frames.length, frames.length);
    for (const [i, frame] of frames.entries()) assert.deepEqual(guest.frames[i], frame);
  }
  await Promise.all(players.map(p => p.page.locator(".post-match-panel").waitFor()));
  await checkpoint("results");
  await page.locator(".watch-replay-btn").click();
  await page.locator(".replay-play-btn:enabled").click();
  await page.waitForFunction(() => {
    const time = document.querySelector(".replay-overlay .clock-digits")?.textContent;
    return time && time !== "05:00";
  });
  assert.equal(await page.locator(".replay-overlay .arena .entity-layer .player").count(), 4);
  await checkpoint("replay");
  await page.locator(".replay-back-btn").click();
  await Promise.all(players.map(p => p.page.getByRole("button", { name: "Play Again", exact: true }).click()));
  const rematch = await Promise.all(players.map(p => until(() => p.frames.find(frame =>
    frame.type === "game:start" && frame.matchId !== start.matchId), "rematch start", 30_000)));
  for (const frame of rematch) assert.deepEqual(frame, rematch[0]);
  assert.notEqual(rematch[0].roomId, start.roomId);
  assert.equal(Object.keys(rematch[0].payload.state.players).length, 4);
  for (const p of players) assert.equal(p.connections, 1);
  await Promise.all(players.map(p => p.page.locator("#match-arena").waitFor()));
  await checkpoint("rematch");
}

try {
  const address = await app.listen({ host: "127.0.0.1", port: 0 });
  origin = `http://127.0.0.1:${address.port}/`;
  browser = await automation[engine].launch();
  report.version = browser.version();
  try {
    await play();
  } finally {
    if (trace) await contexts[0]?.tracing.stop({ path: resolve(output, "trace.zip") });
    await Promise.all(contexts.map(context => context.close()));
  }
  await until(() => !app.transport.clients.size && !app.orchestrator.getRooms().size, "socket and room release");
  report.cleanup = { sockets: app.transport.clients.size, rooms: app.orchestrator.getRooms().size };
  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.httpErrors, []);
  assert.deepEqual(report.failedRequests, []);
  report.passed = true;
} catch (error) {
  report.passed = false;
  throw error;
} finally {
  await Promise.all([browser?.close(), app.close()]);
  await writeFile(resolve(output, "session.json"), JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify(report));
}
