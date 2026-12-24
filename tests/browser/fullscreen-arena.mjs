// Real browser and WebSocket acceptance. Requires an independent Playwright install.
import { voteForMap } from "./vote.js";
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { isAbsolute, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { createServer } from "vite";
import { createApplication } from "../../src/server/application.ts";

const option = (name, fallback) => process.argv.find(arg => arg.startsWith(`--${name}=`))?.split("=")[1] ?? fallback;
const mode = option("mode", "dev");
const engine = option("browser", "chromium");
const peerCount = Number(option("players", "4"));
let map = option("map", peerCount === 4 ? "super_meth_lab" : "desert_rv");
assert.ok(["dev", "production"].includes(mode));
assert.ok(["chromium", "firefox"].includes(engine));
assert.ok([2, 4].includes(peerCount));
const output = resolve(`test-results/shared-room-chat/${mode}-${engine}-${peerCount}-${map}`);
const modulePath = process.env.BROWSER_AUTOMATION_MODULE ?? "playwright";
const automation = await import(isAbsolute(modulePath) ? pathToFileURL(modulePath).href : modulePath);
const executablePath = engine === "firefox" ? process.env.FIREFOX_EXECUTABLE : process.env.CHROME_EXECUTABLE;
await mkdir(output, { recursive: true });
const application = await createApplication({
  frontendDir: mode === "production" ? resolve(process.env.ARENA_TEST_DIST ?? "dist") : null,
  enableOrchestrator: true,
  orchestratorOptions: { lobbyWaitMs: peerCount === 4 ? 60000 : 24000, countdownDurationMs: peerCount === 4 ? 5000 : 1000 },
});
const delay = ms => new Promise(resolveDelay => setTimeout(resolveDelay, ms));
async function until(read, label, timeout = 12000) {
  const end = performance.now() + timeout;
  while (performance.now() < end) {
    const value = await read();
    if (value) return value;
    await delay(25);
  }
  throw new Error(`Timed out waiting for ${label}`);
}

const clients = [];
const errors = [];
const sizes = [];
let holdBombs = false;
const queuedBombs = [];
let heldChatText = null;
let forwardChat;
let heldChatRequestId;
let forwardChatResult;
const chatEvidence = {};
let phase = "startup";
let browser;
let vite;
try {
  const address = await application.listen({ host: "127.0.0.1", port: 0 });
  const backend = `http://127.0.0.1:${address.port}`;
  let origin = backend;
  if (mode === "dev") {
    vite = await createServer({ cacheDir: resolve(output, ".vite"),
      server: { port: 0, watch: null, proxy: { "^/ws(?:\\?|$)": { target: backend, ws: true } } } });
    await vite.listen();
    const devAddress = vite.httpServer.address();
    origin = `http://127.0.0.1:${devAddress.port}`;
  }
  browser = await automation[engine].launch(executablePath ? { executablePath } : {});
  for (const name of ["Heisenberg", "Pinkman", "Gus", "Hank"].slice(0, peerCount)) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await context.newPage();
    const client = { name, page, context, received: [], sent: [], heldRematch: null, attempts: 0, socket: null };
    clients.push(client);
    page.on("pageerror", error => errors.push(`${phase} (${name}): ${error.message}`));
    // The intercepted connections forward the real server's messages. Hold a
    // single rematch request at its boundary to exercise pending admission.
    await page.routeWebSocket(/\/ws$/, socket => {
      if (client.offline) { void socket.close(); return; }
      const server = socket.connectToServer();
      client.socket = server;
      socket.onMessage(raw => {
        const message = JSON.parse(raw.toString());
        client.sent.push(message);
        if (name === "Heisenberg" && message.type === "player:join" && message.payload.mode === "rematch") {
          client.attempts++;
          client.heldRematch = () => server.send(raw);
        } else if (holdBombs && message.type === "player:bomb") {
          queuedBombs.push(() => server.send(raw));
        } else if (heldChatText !== null && message.type === "chat:send" && message.payload.text === heldChatText) {
          heldChatRequestId = message.requestId;
          forwardChat = () => server.send(raw);
        } else server.send(raw);
      });
      server.onMessage(raw => {
        const message = JSON.parse(raw.toString());
        client.received.push(message);
        if (name === "Heisenberg" && message.type === "request:result" && message.requestId === heldChatRequestId) {
          assert.equal(message.payload.status, "accepted");
          forwardChatResult = () => socket.send(raw);
        } else socket.send(raw);
      });
    });
  }
  await Promise.all(clients.map(async ({ name, page }) => {
    await page.goto(origin, { waitUntil: "domcontentloaded" });
    await page.locator("#nickname-input").fill(name);
  }));
  const [host, guest] = clients;
  const page = host.page;
  const board = page.locator("#match-arena");
  const chat = page.locator("#room-chat-input");
  const latest = client => client.received.findLast(message => message.type === "game:update" || message.type === "game:end");
  const screenshot = (name, viewer = page) => viewer.screenshot({ path: resolve(output, `${name}.jpg`), type: "jpeg", quality: 82 });
  const composer = client => client.page.locator("#room-chat-input");
  const history = client => client.page.locator("#room-chat-history");
  const previewFor = (client, message) => client.page.locator(".room-chat-preview .room-chat-message").filter({ hasText: message });
  const historyMessage = (client, message) => history(client).getByText(message, { exact: true });
  const openChat = async (client, focusTarget) => {
    await client.page.bringToFront();
    if (focusTarget) await client.page.locator(focusTarget).press("KeyT");
    else await client.page.keyboard.press("KeyT");
    await client.page.waitForFunction(() => document.activeElement?.id === "room-chat-input");
  };
  const chatStyle = viewer => viewer.evaluate(() => {
    const styles = (selector, properties) => {
      const style = getComputedStyle(document.querySelector(selector));
      return properties.map(property => style.getPropertyValue(property));
    };
    return {
      panel: styles(".room-chat-overlay", ["background-color", "border-top-color", "border-top-width", "padding", "box-shadow"]),
      heading: styles(".room-chat-heading", ["color", "font-size", "font-family", "letter-spacing"]),
      input: styles(".room-chat-input", ["background-color", "color", "font-size", "border-color"]),
      send: styles(".room-chat-send", ["background-color", "color", "font-size", "border-color"]),
      close: styles(".room-chat-close", ["background-color", "color", "font-size", "border-color"]),
    };
  });
  const exchangeChatWhileMoving = async ({ name, scene, sceneAnchor, moveType, key, direction, message, reply, bombOwner }) => {
    assert.equal(await composer(host).count(), 0);
    assert.equal(await composer(guest).count(), 0);
    await openChat(host, scene);
    assert.equal(await composer(host).inputValue(), "", "opening key stays out of the draft");
    if (name === "arena") {
      assert.equal(await history(host).getByText(lobbyMessage, { exact: true }).count(), 1, "lobby history continues into the arena once");
    }
    const historyBefore = await history(host).locator(".room-chat-text").allTextContents();
    const sentBefore = host.sent.filter(event => event.type === "chat:send").length;
    await composer(host).fill(" ");
    await composer(host).press("Enter");
    await page.getByText("Enter a message before sending.", { exact: true }).waitFor();
    assert.deepEqual(await history(host).locator(".room-chat-text").allTextContents(), historyBefore);
    assert.equal(host.sent.filter(event => event.type === "chat:send").length, sentBefore);
    await composer(host).fill(message);
    chatEvidence[name] = { style: await chatStyle(page) };
    await screenshot(`${name}-chat-open`);
    heldChatText = message;
    await composer(host).press("Enter");
    await until(() => forwardChat, "pending real chat send");
    assert.equal(await historyMessage(host, message).count(), 0, "pending request does not add history");
    for (const client of clients) assert.equal(await previewFor(client, message).count(), 0, "pending request does not add previews");

    await guest.page.bringToFront();
    const target = guest.page.locator(scene);
    await target.click();
    const bounds = await target.boundingBox();
    await guest.page.evaluate(selector => { window.chatSceneAnchor = document.querySelector(selector); }, sceneAnchor);
    await guest.page.keyboard.down(key);
    const matchesDirection = event => event.type === moveType && event.payload.direction === direction;
    try {
      await until(() => guest.sent.some(matchesDirection), "receiver sends movement before the preview");
      const delivery = guest.sent.length;
      forwardChat();
      forwardChat = undefined;
      heldChatText = null;
      const preview = previewFor(guest, message);
      await preview.waitFor();
      assert.equal(await preview.locator(".room-chat-sender").textContent(), `${host.name}: `);
      assert.equal(await preview.locator(".room-chat-text").textContent(), message);
      assert.equal(await preview.locator("b").count(), 0);
      assert.equal(await composer(guest).count(), 0, "the preview leaves chat closed");
      assert.equal(await guest.page.evaluate(() => document.activeElement?.id), scene.slice(1));
      assert.equal(await preview.evaluate(node => getComputedStyle(node).animationDuration), "7s");
      assert.equal(await preview.evaluate(node => getComputedStyle(node).pointerEvents), "none");
      if (name === "arena" && peerCount === 4) {
        const hudCard = guest.page.locator(".arena-roster > .arena-player-card").nth(2);
        const [previewBox, cardBox] = await Promise.all([preview.boundingBox(), hudCard.boundingBox()]);
        assert.ok(previewBox.y + previewBox.height <= cardBox.y, "the preview clears the bottom-left HUD card");
      }
      await until(() => guest.sent.slice(delivery).some(matchesDirection), "held movement refresh while preview is visible");
      assert.equal(guest.sent.slice(delivery).some(event => event.type === moveType && event.payload.direction === "none"), false);
      if (bombOwner) {
        await guest.page.keyboard.press("Space");
        await until(() => Object.values(latest(guest)?.payload.state.bombs ?? {}).some(bomb => bomb.ownerPlayerId === bombOwner), "authoritative bomb placement with a preview visible");
      }
      assert.deepEqual(await target.boundingBox(), bounds);
      assert.equal(await guest.page.evaluate(selector => window.chatSceneAnchor === document.querySelector(selector), sceneAnchor), true);
      await screenshot(`${name}-chat-preview`, guest.page);
    } finally {
      await guest.page.keyboard.up(key);
    }
    // Let the server broadcast normally while holding only the sender's acknowledgement
    // so Escape can exercise closing the still-open composer after delivery.
    await historyMessage(host, message).waitFor();
    await until(() => forwardChatResult, "sender acknowledgement");
    const hostPreview = previewFor(host, message);
    await hostPreview.waitFor({ state: "attached" });
    assert.equal(await hostPreview.isVisible(), false, "the composer hides the passive feed");
    await page.bringToFront();
    await page.keyboard.press("Escape");
    await composer(host).waitFor({ state: "detached" });
    forwardChatResult();
    heldChatRequestId = undefined;
    forwardChatResult = undefined;
    await hostPreview.waitFor();
    const animation = await hostPreview.evaluateHandle(node => node.getAnimations()[0]);
    await screenshot(`${name}-chat-sender-preview`);

    await delay(1500);
    await openChat(host, scene);
    await openChat(guest, scene);
    await composer(guest).fill(reply);
    await composer(guest).press("Enter");
    await composer(guest).waitFor({ state: "detached" });
    await historyMessage(host, reply).waitFor();
    await page.bringToFront();
    await page.keyboard.press("Escape");
    await page.waitForFunction(id => document.activeElement?.id === id && !document.getElementById("room-chat-input"), scene.slice(1));
    assert.ok(await hostPreview.evaluate((node, animation) => node.getAnimations()[0] === animation && animation.currentTime >= 1500, animation),
      "reopening and closing chat preserves the original fade timeline");
    await animation.dispose();
    const previewRows = client => client.page.locator(".room-chat-preview .room-chat-text");
    // Players three and four join after the lobby exchange.
    await Promise.all((name === "lobby" ? [host, guest] : clients).map(async client => {
      await previewFor(client, reply).waitFor();
      assert.deepEqual(await previewRows(client).allTextContents(), [message, reply], "both confirmed previews appear once in order");
      const first = previewFor(client, message);
      const second = previewFor(client, reply);
      assert.ok(await first.isVisible());
      assert.equal(await first.evaluate(node => node.getAnimations()[0].effect.getTiming().duration), 7000);
      assert.equal(await second.evaluate(node => node.getAnimations()[0].effect.getTiming().duration), 7000);
      await until(async () => first.evaluate(node => Number(getComputedStyle(node).opacity) < 0.95, undefined, { timeout: 500 }).catch(() => false), "first preview fades", 8000);
      await first.waitFor({ state: "detached", timeout: 9000 });
      assert.ok(await second.isVisible(), "reply outlives the first message");
      await second.waitFor({ state: "detached", timeout: 9000 });
    }));
    for (const client of [host, guest]) {
      await openChat(client, scene);
      for (const text of [message, reply]) assert.equal(await historyMessage(client, text).count(), 1, "expired preview remains once in history");
      await client.page.keyboard.press("Escape");
      await composer(client).waitFor({ state: "detached" });
      assert.equal(await previewRows(client).count(), 0, "reopening history does not revive expired previews");
    }
    assert.deepEqual(await target.boundingBox(), bounds);
  };

  phase = "admission";
  await page.getByRole("button", { name: "Create Lobby", exact: true }).click();
  await page.locator("#mode-card-classic").click();
  const code = await page.locator(".room-code-value").textContent();
  assert.ok(code);
  await screenshot("restaurant");
  const joinRoom = peers => Promise.all(peers.map(async ({ page: peerPage }) => {
    await peerPage.locator("#room-code-input").fill(code);
    await peerPage.getByRole("button", { name: "Join Code", exact: true }).click();
  }));
  await joinRoom([guest]);
  const lobbyMessage = "Hello";
  phase = "lobby chat previews";
  await exchangeChatWhileMoving({ name: "lobby", scene: "#lobby-world", sceneAnchor: ".pollos-floor img",
    moveType: "lobby:move", key: "KeyD", direction: "right", message: lobbyMessage, reply: "Ready for departure" });
  phase = "match admission";
  // A full room counts down at once, and its map vote covers the lobby.
  await joinRoom(clients.slice(2));
  map = await voteForMap(page, map);
  const start = await until(() => host.received.find(m => m.type === "game:start"), "authoritative match start", 45000);
  assert.equal(start.payload.map.settingId, map);
  assert.equal(Object.keys(start.payload.state.players).length, peerCount);
  const localId = Object.values(start.payload.state.players).find(player => player.nickname === host.name).id;
  const guestId = Object.values(start.payload.state.players).find(player => player.nickname === guest.name).id;
  await Promise.all(clients.map(client => client.page.locator("#match-arena").waitFor()));
  await page.bringToFront();
  await page.locator("#match-arena .entity.block").first().waitFor();
  await page.evaluate(() => new Promise(ready => requestAnimationFrame(() => requestAnimationFrame(ready))));
  await screenshot("gameplay");

  phase = "fit";
  const viewportMatrix = [[1024, 576], [1280, 720], [1366, 768], [1920, 1080], [2560, 1440], [390, 844], [1280, 255], [900, 650]];
  await page.evaluate(() => { window.firstTerrainNode = document.querySelector("#match-arena [data-cell]"); });
  for (const [width, height] of viewportMatrix) {
    await page.setViewportSize({ width, height });
    await until(async () => page.evaluate(({ width, height, map: size, peerCount }) => {
      const board = document.getElementById("match-arena");
      const rect = board.getBoundingClientRect();
      const cards = [...document.querySelectorAll("[data-player-card]")];
      const cornerNames = [[0, 0], [size.columns - 1, 0], [0, size.rows - 1], [size.columns - 1, size.rows - 1]];
      const inFrame = bounds => bounds.width > 0 && bounds.height > 0 && bounds.left >= -1 && bounds.top >= -1 && bounds.right <= width + 1 && bounds.bottom <= height + 1;
      const corners = cornerNames.every(([column, row]) => {
        const tile = board.querySelector(`[data-cell="cell-${column}-${row}"]`);
        return tile && inFrame(tile.getBoundingClientRect());
      });
      const clear = cards.length === peerCount && cards.every(card => {
        const box = card.getBoundingClientRect();
        return inFrame(box) && (box.right <= rect.left + 1 || box.left >= rect.right - 1 || box.bottom <= rect.top + 1 || box.top >= rect.bottom - 1);
      });
      const scroll = document.documentElement;
      return window.firstTerrainNode === board.querySelector("[data-cell]") && inFrame(rect) && corners && clear &&
        Math.abs(rect.width / rect.height - size.columns / size.rows) < 0.005 &&
        Math.abs((rect.left + rect.right) / 2 - width / 2) < 1 && scroll.scrollWidth <= width && scroll.scrollHeight <= height;
    }, { width, height, map: start.payload.map, peerCount }), `${width}×${height} unclipped board and HUD`);
    const box = await board.boundingBox();
    sizes.push({ width, height, board: box });
    if (width === 390 || width === 2560 || width === 1024) await screenshot(`gameplay-${width}`);
  }
  await page.setViewportSize({ width: 1280, height: 720 });

  phase = "arena chat previews";
  assert.equal(await previewFor(host, "Ready for departure").count(), 0, "lobby messages are history on arena entry");
  const guestMovesRight = start.payload.state.players[guestId].x < start.payload.map.columns / 2;
  await exchangeChatWhileMoving({ name: "arena", scene: "#match-arena", sceneAnchor: "#match-arena [data-cell]",
    moveType: "player:move", key: guestMovesRight ? "KeyD" : "KeyA", direction: guestMovesRight ? "right" : "left",
    message: "Watch the north lane <b>crew</b>", reply: "Arena lane clear", bombOwner: guestId });
  assert.deepEqual(chatEvidence.arena.style, chatEvidence.lobby.style, "shared panel and controls have matching computed styles");
  await page.bringToFront();

  phase = "chat and movement";
  await board.click();
  assert.equal(await chat.count(), 0);
  await page.keyboard.down("KeyD");
  const initialPosition = start.payload.state.players[localId];
  await until(() => latest(host)?.payload.state.players[localId]?.x > initialPosition.x + .1, "authoritative movement");
  const movementIndex = host.sent.length;
  const beforeChat = await board.boundingBox();
  await page.keyboard.down("KeyT");
  await page.waitForFunction(() => document.activeElement?.id === "room-chat-input");
  await page.keyboard.down("KeyT");
  assert.equal(await chat.inputValue(), "");
  await until(() => host.sent.slice(movementIndex).some(m => m.type === "player:move" && m.payload.direction === "none"), "opening chat sequenced stop");
  const typingIndex = host.sent.length;
  await page.keyboard.up("KeyT");
  await page.keyboard.up("KeyD");
  await chat.pressSequentially("wasd <b>literal text</b>");
  assert.equal(await chat.inputValue(), "wasd <b>literal text</b>");
  assert.deepEqual(await board.boundingBox(), beforeChat);
  assert.equal(await page.evaluate(() => window.firstTerrainNode === document.querySelector("#match-arena [data-cell]")), true);
  await screenshot("chat");
  await chat.dispatchEvent("compositionstart", { data: "x" });
  await page.keyboard.press("Enter");
  assert.equal(host.sent.slice(typingIndex).filter(m => m.type === "chat:send").length, 0);
  await chat.dispatchEvent("compositionend", { data: "x" });
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => document.activeElement?.id === "match-arena" && !document.getElementById("room-chat-input"));
  assert.deepEqual(await board.boundingBox(), beforeChat);
  await page.keyboard.press("KeyT");
  await chat.waitFor();
  assert.equal(await chat.inputValue(), "wasd <b>literal text</b>");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => document.activeElement?.id === "match-arena" && !document.getElementById("room-chat-input"));
  await until(() => guest.received.some(m => m.type === "chat:message" && m.payload.text === "wasd <b>literal text</b>"), "room chat acknowledgement and delivery");
  assert.equal(host.sent.slice(typingIndex).some(m => m.type === "player:bomb" || (m.type === "player:move" && m.payload.direction !== "none")), false);
  await page.keyboard.press("KeyA");
  await until(() => host.sent.slice(typingIndex).some(m => m.type === "player:move" && m.payload.direction === "left"), "fresh movement after chat");

  phase = "combat";
  if (peerCount === 4) {
    const bombStart = latest(host).matchTimeMs;
    const guestLives = latest(host).payload.state.players[guestId].lives;
    const bombers = clients.slice(1);
    holdBombs = true;
    for (const client of bombers) {
      await client.page.bringToFront();
      await client.page.locator("#match-arena").press("Space");
    }
    await until(() => queuedBombs.length === bombers.length, "one real bomb press from each bomber");
    holdBombs = false;
    for (const send of queuedBombs) send();
    const overlapping = await until(() => host.received.find(message => message.type === "game:update" && message.matchTimeMs >= bombStart &&
      Object.values(message.payload.state.flames ?? {}).filter(flame => flame.startedAtMs >= bombStart).length >= 2), "overlapping real explosions");
    assert.ok(overlapping.payload.transitions.some(transition => transition.kind === "detonation"));
    await until(() => latest(host)?.payload.state.players[guestId]?.lives === guestLives - 1, "authoritative damage");
    const card = page.locator(`[data-player-card="${guestId}"]`);
    await card.getByLabel(`${guestLives - 1} lives remaining`).waitFor();
  }
  const eliminate = async client => {
    const read = () => Object.values(latest(host).payload.state.players).find(player => player.nickname === client.name);
    for (let remaining = read().lives - 1; remaining >= 0; remaining--) {
      await until(() => {
        const player = read();
        return latest(host).matchTimeMs >= player.protectedUntilMs && player.placedBombs === 0;
      }, `${client.name} vulnerable and ready to place a bomb`);
      await client.page.locator("#match-arena").press("Space");
      await until(() => read().lives <= remaining, `${client.name} reduced to ${remaining} lives`);
    }
  };
  await guest.page.bringToFront();
  await eliminate(guest);
  if (peerCount === 4) {
    await guest.page.bringToFront();
    await guest.page.locator(`[data-player-card="${guestId}"]`).getByText("Eliminated", { exact: false }).waitFor();
    await screenshot("eliminated", guest.page);
    await guest.page.locator("#match-arena").press("KeyT");
    const guestChat = guest.page.locator("#room-chat-input");
    await guestChat.fill("Still here");
    await guestChat.press("Enter");
    await until(() => host.received.some(m => m.type === "chat:message" && m.payload.text === "Still here"), "eliminated player's chat");
    guest.offline = true;
    await guest.socket.close();
    const lost = guest.page.getByRole("heading", { name: "Connection lost" });
    await lost.waitFor();
    assert.equal(await guest.page.locator(".room-chat-overlay, .room-chat-preview, .room-chat-toggle").count(), 0);
    await screenshot("connection-lost", guest.page);
    guest.offline = false;
    await lost.waitFor({ state: "detached", timeout: 20000 });
    await guest.page.locator(`[data-player-card="${guestId}"]`).getByText("Eliminated", { exact: false }).waitFor();
    await Promise.all(clients.slice(2).map(eliminate));
  }

  phase = "results";
  await page.bringToFront();
  const final = await until(() => host.received.find(m => m.type === "game:end"), "authoritative finish");
  await page.locator(".victory-scene").waitFor();
  await page.locator(".leaderboard").waitFor();
  await page.getByRole("heading", { name: `${host.name} wins`, exact: true }).waitFor();
  await page.locator(".victory-scene").waitFor({ state: "detached" });
  assert.equal(await page.locator(".leaderboard-rows .lb-row").count(), peerCount - 1, "everyone but the winner has a row");
  assert.equal(final.payload.state.outcome.winnerPlayerId, localId);
  assert.equal(await page.evaluate(() => window.firstTerrainNode === document.querySelector("#match-arena [data-cell]")), true);
  const clock = await page.locator(".match-time-digits").textContent();
  await screenshot("results");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator(".leaderboard").waitFor();
  for (const action of await page.locator(".leaderboard .arena-result-action").all()) {
    const box = await action.boundingBox();
    assert.ok(box && box.x >= 0 && box.y >= 0 && box.x + box.width <= 390 && box.y + box.height <= 844);
  }
  await page.setViewportSize({ width: 1280, height: 720 });
  assert.equal(await page.locator(".match-time-digits").textContent(), clock);
  await openChat(host);
  assert.equal(await history(host).getByText(lobbyMessage, { exact: true }).count(), 1);
  assert.equal(await history(host).getByText("Arena lane clear", { exact: true }).count(), 1);
  assert.deepEqual(await chatStyle(page), chatEvidence.lobby.style);
  await screenshot("results-chat-open");
  if (peerCount === 2) {
    await composer(host).fill("Good game from results");
    await composer(host).press("Enter");
    await previewFor(guest, "Good game from results").waitFor();
    assert.equal(await composer(guest).count(), 0);
  } else {
    await page.getByRole("button", { name: "Close chat", exact: true }).click();
  }
  await page.waitForFunction(() => document.activeElement?.id === "match-results-heading");

  if (peerCount === 2) {
    phase = "rematch admission";
    const play = page.getByRole("button", { name: "Play Again", exact: true });
    await play.click();
    await until(() => host.heldRematch, "intercepted admission request");
    const pending = page.getByRole("button", { name: "Joining…", exact: true });
    await pending.waitFor();
    await pending.press("Enter");
    await screenshot("rematch-pending");
    assert.equal(host.attempts, 1);
    assert.equal(await page.locator(".lobby-screen-wrapper").count(), 0);
    await guest.page.getByRole("button", { name: "Play Again", exact: true }).click();
    const rematchCode = await guest.page.locator(".room-code-value").textContent();
    host.heldRematch();
    await until(async () => await page.locator(".room-code-value").count() && await page.locator(".room-code-value").textContent() === rematchCode, "shared fullscreen rematch lobby");
    assert.notEqual(rematchCode, code);
    assert.equal(await page.locator(".room-chat-preview .room-chat-message").count(), 0);
    await openChat(host, "#lobby-world");
    assert.equal(await history(host).locator(".room-chat-message").count(), 0, "new room starts with fresh history");
    await composer(host).fill("Ready for the next round");
    await page.getByRole("button", { name: "Send", exact: true }).click();
    const preview = previewFor(guest, "Ready for the next round");
    await preview.waitFor();
    assert.equal(await preview.count(), 1, "new room has one live preview");
    await openChat(guest, "#lobby-world");
    assert.equal(await history(guest).locator(".room-chat-message").count(), 1, "returning to the lobby adds no duplicate handlers");
    await guest.page.keyboard.press("Escape");
    await guest.page.getByRole("button", { name: "Settings", exact: true }).click();
    await guest.page.getByRole("button", { name: "Leave Lobby", exact: true }).click();
    await guest.page.locator("#nickname-input").waitFor();
    assert.equal(await guest.page.locator(".room-chat-overlay, .room-chat-preview, .room-chat-toggle").count(), 0);
  } else {
    phase = "finished room stays open, then Leave";
    await delay(3000);
    assert.equal(await page.locator(".room-chat-toggle").count(), 1, "the finished room keeps its chat");
    assert.equal(await page.getByRole("button", { name: "Play Again", exact: true }).isEnabled(), true);
    const watch = page.locator(".watch-replay-btn:enabled");
    await watch.waitFor();
    await screenshot("results-open");
    await watch.click();
    await page.locator(`.replay-stage-host .map-pieces-${map}`).waitFor();
    assert.equal(await page.locator(".room-chat-overlay, .room-chat-preview, .room-chat-toggle").count(), 0);
    await page.getByRole("button", { name: "Back to Results", exact: true }).click();
    await page.waitForFunction(() => document.activeElement?.id === "match-results-heading");
    await page.getByRole("button", { name: "Leave Room", exact: true }).click();
    await page.locator("#nickname-input").waitFor();
    assert.equal(await page.locator("#nickname-input").inputValue(), host.name);
  }
  assert.deepEqual(errors, []);
  await writeFile(resolve(output, "results.json"), JSON.stringify({ mode, engine, version: browser.version(), peerCount, map,
    sizes, chatEvidence, final: { matchTimeMs: final.matchTimeMs, clock, outcome: final.payload.state.outcome }, errors }, null, 2));
  console.log(`${mode} ${engine} ${browser.version()}, ${peerCount} players, ${map}: ${phase} passed`);
} catch (error) {
  for (const [index, client] of clients.entries()) {
    await client.page.screenshot({ path: resolve(output, `failure-${index}.jpg`), type: "jpeg", timeout: 3000 }).catch(() => {});
  }
  console.error(`Failed during ${phase}`, errors);
  throw error;
} finally {
  await browser?.close();
  await vite?.close();
  await application.close();
}
