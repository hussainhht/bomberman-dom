// Real browser sessions and WebSockets. The test server stages a
// corridor at tick zero, then runs the normal rules, scheduler and publication.
import { voteForMap } from "./vote.js";
import { MAP_IDS } from "../../src/shared/constants.js";
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { isAbsolute, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { createServer } from "vite";
import { createApplication } from "../../src/server/application.ts";
import { PLAYER_COLLISION_SIZE } from "../../src/game/player-collision.ts";
import { ARENA, FRAMES, TILE_SIZE } from "../../src/client/arena/geometry.ts";

const option = (name, fallback) => process.argv.find(arg => arg.startsWith(`--${name}=`))?.split("=")[1] ?? fallback;
const engine = option("browser", "chromium");
const mode = option("mode", "production");
const count = Number(option("players", "4"));
let map = option("map", "super_meth_lab");
const size = Number(option("size", "11"));
const captureImages = option("screenshots", "1") !== "0";
assert.ok(["chromium", "firefox"].includes(engine));
assert.ok(["dev", "production"].includes(mode));
assert.ok([2, 3, 4].includes(count));
assert.ok([11, 13, 15].includes(size));
assert.ok(MAP_IDS.includes(map));
const output = resolve(`test-results/player-collision/${mode}-${engine}-${count}-${map}`);
await mkdir(output, { recursive: true });
const modulePath = process.env.BROWSER_AUTOMATION_MODULE ?? "playwright";
const automation = await import(isAbsolute(modulePath) ? pathToFileURL(modulePath).href : modulePath);
const executablePath = engine === "firefox" ? process.env.FIREFOX_EXECUTABLE : process.env.CHROME_EXECUTABLE;
const app = await createApplication({ frontendDir: mode === "production" ? resolve(process.env.ARENA_TEST_DIST ?? "dist") : null, enableOrchestrator: true,
  orchestratorOptions: { lobbyWaitMs: 0, countdownDurationMs: 4000, autoScheduleMatches: false, seatHoldMs: 1 } });
const delay = ms => new Promise(done => setTimeout(done, ms));
async function until(condition, label, timeout = 10000) {
  const deadline = performance.now() + timeout;
  while (performance.now() < deadline) {
    const value = await condition();
    if (value) return value;
    await delay(20);
  }
  throw new Error(`Timed out waiting for ${label}`);
}

const contactSize = PLAYER_COLLISION_SIZE;
const replayPosition = (page, id) => page.locator(`.replay-overlay [data-entity="${id}"]`).evaluate(
  (node, { origin, anchor, size }) => (new DOMMatrix(node.style.transform).m41 - origin + anchor) / size,
  { origin: ARENA.originX, anchor: FRAMES.player.anchorX, size: TILE_SIZE });

const clients = [];
const errors = [];
let browser;
let vite;
let timer;
let shapeTraffic = false;
let phase = "startup";
try {
  const { port } = await app.listen({ host: "127.0.0.1", port: 0 });
  let origin = `http://127.0.0.1:${port}`;
  if (mode === "dev") {
    vite = await createServer({ cacheDir: resolve(output, ".vite"), server: { port: 0,
      watch: { ignored: ["**/tmp/**", "**/test-results/**"] },
      proxy: { "^/ws(?:\\?|$)": { target: origin, ws: true } } } });
    await vite.listen();
    origin = `http://127.0.0.1:${vite.httpServer.address().port}`;
  }
  browser = await automation[engine].launch({ executablePath });
  for (const name of ["Heisenberg", "Pinkman", "Gus", "Hank"].slice(0, count)) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await context.newPage();
    const client = { context, page, name, received: [], delivered: [], sent: [] };
    clients.push(client);
    page.on("pageerror", error => errors.push(`${name}: ${error.message}`));
    if (engine === "chromium") {
      const session = await context.newCDPSession(page);
      await session.send("Emulation.setFocusEmulationEnabled", { enabled: true });
    }
    await page.routeWebSocket(/\/ws$/, connection => {
      const server = connection.connectToServer();
      // Maintain frame order when applying deterministic one-way jitter.
      const ordered = send => {
        const queue = [];
        let pending = false;
        let index = 0;
        const schedule = () => {
          if (!queue.length) { pending = false; return; }
          pending = true;
          setTimeout(() => {
            while (queue[0]?.due <= performance.now()) send(queue.shift().raw);
            schedule();
          }, Math.max(0, Math.ceil(queue[0].due - performance.now())));
        };
        return (raw, shaped) => {
          if (!shaped && !pending) { send(raw); return; }
          queue.push({ raw, due: performance.now() + (shaped ? [25, 55, 35, 45][index++ % 4] : 0) });
          if (!pending) schedule();
        };
      };
      const outbound = ordered(payload => server.send(payload));
      const inbound = ordered(payload => {
        const message = JSON.parse(payload.toString());
        if (message.matchId && Number.isInteger(message.seq)) client.delivered.push(message.seq);
        connection.send(payload);
      });
      connection.onMessage(raw => {
        const message = JSON.parse(raw.toString());
        client.sent.push(message);
        outbound(raw, shapeTraffic && message.type === "player:move");
      });
      server.onMessage(raw => {
        const message = JSON.parse(raw.toString());
        client.received.push(message);
        inbound(raw, shapeTraffic && message.type === "game:update");
      });
    });
  }
  await Promise.all(clients.map(async ({ name, page }) => {
    await page.goto(origin, { waitUntil: "domcontentloaded" });
    await page.locator("#nickname-input").fill(name);
  }));
  const [host, guest] = clients;
  const board = client => client.page.locator("#match-arena");
  const key = async (client, direction) => {
    await board(client).focus();
    await client.page.keyboard.down(direction);
  };
  const release = (client, direction) => client.page.keyboard.up(direction);
  const latest = client => client.received.findLast(m => m.type === "game:update" || m.type === "game:end");
  const player = client => latest(host)?.payload.state.players[client.id];
  const gap = () => player(guest).x - player(host).x;
  const held = () => Math.abs(gap() - contactSize) < 1e-7;
  const screenshot = name => captureImages ? host.page.screenshot({ path: resolve(output, `${name}.png`) }) : Promise.resolve();

  phase = "admission";
  await host.page.getByRole("button", { name: "Create Lobby", exact: true }).click();
  await host.page.locator("#mode-card-classic").click();
  const code = await host.page.locator(".room-code-value").textContent();
  await host.page.getByRole("button", { name: `${size}×${size}`, exact: true }).click();
  await until(() => host.received.findLast(m => m.type === "room:update")?.payload.mapSize === size, "map size");
  await Promise.all(clients.slice(1).map(async ({ page }) => {
    await page.locator("#room-code-input").fill(code);
    await page.getByRole("button", { name: "Join Code", exact: true }).click();
  }));
  map = await voteForMap(host.page, map);
  const start = await until(() => host.received.find(m => m.type === "game:start"), "match start");
  assert.equal(start.payload.map.settingId, map);
  assert.equal(start.payload.map.columns, size);
  assert.equal(Object.keys(start.payload.state.players).length, count);
  for (const client of clients) {
    client.id = Object.values(start.payload.state.players).find(p => p.nickname === client.name).id;
  }
  const fixture = app.orchestrator.getRooms().get(start.roomId).match;
  assert.equal(fixture.tick, 0);
  for (const block of Object.values(fixture.blocks)) {
    if (block.y === 1 && block.x < 9) delete fixture.blocks[block.id];
  }
  fixture.blocks.block_900 = { id: "block_900", x: 5, y: 1 };
  clients.forEach(({ id }, index) => Object.assign(fixture.players[id], { x: [2.5, 4.25, 6.5, 7.7][index], y: 1.5 }));
  fixture.players[guest.id].lives = 1;
  fixture.pickups.pickup_901 = { id: "pickup_901", x: 2, y: 1, kind: "speed" };
  fixture.pickups.pickup_902 = { id: "pickup_902", x: 3, y: 1, kind: "speed" };
  timer = setInterval(() => app.orchestrator.runMatchTimingPass(), 8);
  await Promise.all(clients.map(client => board(client).waitFor()));
  await until(() => player(host)?.speedLevel === 1, "first speed pickup");

  phase = "stationary contact";
  await host.page.bringToFront();
  await board(host).focus();
  const hostBox = board(host).locator(`[data-hitbox="${host.id}"]`);
  const guestBox = board(host).locator(`[data-hitbox="${guest.id}"]`);
  if (mode === "dev") {
    await host.page.keyboard.press("KeyH");
    await hostBox.waitFor({ timeout: 5000 });
  }
  await key(host, "ArrowRight");
  const stationary = await until(() => player(host).speedLevel === 2 && held() && latest(host), "upgraded player stops at stationary blocker");
  assert.equal(player(guest).x, 4.25);
  await delay(200);
  assert.ok(held());
  assert.equal(player(guest).x, 4.25);
  await screenshot("01-stationary-contact");
  if (mode === "dev") {
    const width = await hostBox.evaluate(node => Number.parseFloat(node.style.width));
    assert.ok(Math.abs(width - TILE_SIZE * contactSize) < 1e-6);
    const [hostBounds, guestBounds] = await Promise.all([hostBox.boundingBox(), guestBox.boundingBox()]);
    assert.ok(Math.abs(hostBounds.x + hostBounds.width - guestBounds.x) < 1, "visible hitboxes touch");
  }
  await release(host, "ArrowRight");
  await key(host, "ArrowLeft");
  const separated = await until(() => player(host).x < 2.85 && latest(host), "immediate separation");
  await release(host, "ArrowLeft");

  phase = "head-on with jitter";
  shapeTraffic = true;
  const before = clients.map(player);
  const directions = ["ArrowRight", "ArrowLeft", "ArrowRight", "ArrowLeft"];
  await Promise.all(clients.map((client, index) => key(client, directions[index])));
  const headOn = await until(() => held() && player(guest).x < before[1].x - 0.1 && latest(host), "both moving players reach contact");
  await delay(300);
  assert.ok(held());
  assert.ok(Math.abs(player(host).x - headOn.payload.state.players[host.id].x) < 1e-7);
  assert.ok(Math.abs(player(guest).x - headOn.payload.state.players[guest.id].x) < 1e-7);
  const displayPair = { a: host.id, b: guest.id, width: TILE_SIZE * contactSize };
  await host.page.waitForFunction(({ a, b, width }) => {
    const x = id => new DOMMatrix(document.querySelector(`#match-arena [data-entity="${id}"]`).style.transform).m41;
    return Math.abs((x(b) - x(a)) / width - 1) < 0.025;
  }, displayPair, { timeout: 4000 });
  const renderedGap = await host.page.evaluate(async ({ a, b, width }) => {
    const playerX = id => new DOMMatrix(document.querySelector(`#match-arena [data-entity="${id}"]`).style.transform).m41;
    const widths = [];
    for (let i = 0; i < 20; i++) {
      await new Promise(requestAnimationFrame);
      widths.push((playerX(b) - playerX(a)) / width);
    }
    return { min: Math.min(...widths), max: Math.max(...widths) };
  }, displayPair);
  assert.ok(renderedGap.min >= 0.98 && renderedGap.max <= 1.04, `sustained displayed contact: ${JSON.stringify(renderedGap)}`);
  const visualContact = await host.page.evaluate(({ a, b }) => {
    const bounds = (id, selector) => document.querySelector(`[data-entity="${id}"] ${selector}`).getBoundingClientRect();
    const tag = id => document.querySelector(`[data-player-label="${id}"]`).getBoundingClientRect();
    const tile = document.querySelector("#match-arena .tile").getBoundingClientRect().width;
    const overlap = (first, second) => first.left < second.right && second.left < first.right &&
      first.top < second.bottom && second.top < first.bottom;
    return { scale: bounds(a, ".player-sprite").width / tile,
      shadowsOverlap: overlap(bounds(a, ".player-shadow"), bounds(b, ".player-shadow")),
      labelsOverlap: overlap(tag(a), tag(b)) };
  }, displayPair);
  assert.ok(Math.abs(visualContact.scale - 48 * 0.72 / TILE_SIZE) < 0.002);
  assert.equal(visualContact.shadowsOverlap, false);
  assert.equal(visualContact.labelsOverlap, false);
  await screenshot("02-head-on-jitter");
  await Promise.all(clients.map((client, index) => release(client, directions[index])));
  shapeTraffic = false;

  phase = "bomb and elimination";
  await guest.page.bringToFront();
  await key(guest, "ArrowRight");
  await until(() => player(guest).x >= 4.65, "guest reaches block beside the bomb cell");
  await release(guest, "ArrowRight");
  await host.page.bringToFront();
  await key(host, "ArrowLeft");
  await until(() => player(host).x < 2.15, "host clears blast reach");
  await release(host, "ArrowLeft");
  await guest.page.bringToFront();
  await board(guest).focus();
  await guest.page.keyboard.press("Space");
  await until(() => host.received.some(m => m.type === "game:update" &&
    Object.values(m.payload.state.bombs).some(bomb => bomb.ownerPlayerId === guest.id)), "placed bomb");
  const eliminated = await until(() => host.received.find(m => (m.type === "game:update" || m.type === "game:end") &&
    m.payload.state.players[guest.id].eliminated), "bomb eliminates guest");
  assert.ok(eliminated.payload.transitions.some(t => t.kind === "detonation"));
  assert.ok(eliminated.payload.transitions.some(t => t.kind === "block_destroyed"));
  assert.equal(player(host).lives, 3);
  if (count > 2) {
    await until(() => !Object.keys(latest(host).payload.state.flames).length, "flames expire");
    await host.page.bringToFront();
    await key(host, "ArrowRight");
    await until(() => player(host).x > player(guest).x + 0.12, "host crosses eliminated player's position");
    await release(host, "ArrowRight");
    await screenshot("03-crossing-after-elimination");
  }

  phase = "compare authority";
  const range = host.received.filter(m => m.type === "game:update" && m.seq >= stationary.seq && m.seq <= headOn.seq);
  for (const client of clients.slice(1)) {
    await until(() => client.received.some(m => m.seq === headOn.seq && m.matchId === start.matchId), "peer receives contested movement");
    const bySequence = new Map(client.received.filter(m => m.matchId === start.matchId).map(m => [m.seq, m]));
    for (const sample of range) assert.deepEqual(bySequence.get(sample.seq)?.payload.state.players, sample.payload.state.players);
  }
  const updates = host.received.filter(m => m.type === "game:update" || m.type === "game:end");
  for (const update of updates) {
    const players = Object.values(update.payload.state.players).filter(p => !p.eliminated);
    for (const [i, a] of players.entries()) for (const b of players.slice(i + 1)) {
      assert.ok(Math.abs(a.x - b.x) >= contactSize - 1e-8 || Math.abs(a.y - b.y) >= contactSize - 1e-8,
        `Published overlap at tick ${update.tick}`);
    }
  }
  for (const client of clients.slice(1)) await client.context.close();
  // Bots stand in for the players who left, so the match ends once the last person is out.
  await board(host).focus();
  await until(async () => {
    await host.page.keyboard.press("Space");
    await delay(400);
    return latest(host)?.type === "game:end";
  }, "final outcome", 60000);

  phase = "offline worker replay";
  const watch = host.page.locator(".watch-replay-btn");
  assert.deepEqual(host.delivered, host.received.filter(m => m.matchId === start.matchId && Number.isInteger(m.seq)).map(m => m.seq));
  await until(async () => {
    const status = await host.page.evaluate(() => document.querySelector(".replay-preparation")?.textContent ?? "");
    assert.doesNotMatch(status, /unavailable/i);
    return watch.isEnabled();
  }, "completed capture", 30000);
  await host.context.setOffline(true);
  await watch.click();
  const play = host.page.locator(".replay-play-btn");
  await play.waitFor();
  await until(async () => await play.getAttribute("aria-disabled") !== "true", "prepared playback", 30000);
  await play.click();
  await until(async () => Math.abs(await replayPosition(host.page, host.id) - stationary.payload.state.players[host.id].x) < 0.035 &&
    Math.abs(await replayPosition(host.page, guest.id) - stationary.payload.state.players[guest.id].x) < 0.035, "recorded stationary contact");
  await screenshot("04-offline-replay-contact");
  await until(async () => await replayPosition(host.page, host.id) < separated.payload.state.players[host.id].x + 0.05, "recorded separation");
  await host.page.locator(`.replay-overlay [data-entity="${guest.id}"].eliminated`).waitFor({ state: "attached" });
  if (count > 2) await until(async () => await replayPosition(host.page, host.id) > player(guest).x + 0.12, "recorded movement after elimination");
  await host.page.locator(".replay-outcome-banner").waitFor();
  assert.deepEqual(errors, []);
  const result = { mode, engine, version: browser.version(), map, size, players: count, samples: updates.length,
    matchingPeerSamples: range.length, stationaryTick: stationary.tick, headOnTick: headOn.tick, eliminatedTick: eliminated.tick,
    upgradedSpeed: stationary.payload.state.players[host.id].speedTilesPerSecond, renderedGap, visualContact,
    timing: app.orchestrator.getMatchTiming(), errors };
  await writeFile(resolve(output, "summary.json"), JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result));
} catch (error) {
  console.error(`Player collision failed during ${phase}`);
  await writeFile(resolve(output, "failure.json"), JSON.stringify({ phase, errors, clients: clients.map(client => ({
    name: client.name,
    sent: client.sent.filter(m => m.type === "player:move" || m.type === "player:bomb").slice(-20),
    last: client.received.findLast(m => m.type === "game:update" || m.type === "game:end")?.payload.state.players[client.id],
  })) }, null, 2));
  if (captureImages) await clients[0]?.page.screenshot({ path: resolve(output, "failure.png"), timeout: 5000 }).catch(() => {});
  throw error;
} finally {
  clearInterval(timer);
  await browser?.close();
  await vite?.close();
  await app.close();
}
