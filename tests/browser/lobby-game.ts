// Default product acceptance, using an independently installed Playwright.
// No application dependency, test hook, DOM patch or alternate simulation.
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { isAbsolute as absolutePath } from "node:path";
import { parseCommonMessage, type CommonMessage } from "../../src/shared/protocol/common.js";
import { readLobbyPositions } from "../../src/shared/protocol/lobby-movement.js";

interface Locator {
  fill(value: string): Promise<void>; click(options?: { position: { x: number; y: number } }): Promise<void>;
  selectOption(value: string): Promise<unknown>; inputValue(): Promise<string>;
  count(): Promise<number>; textContent(): Promise<string | null>; getAttribute(name: string): Promise<string | null>;
  waitFor(options?: { state?: "attached" | "visible"; timeout?: number }): Promise<void>;
}
interface Page {
  goto(url: string): Promise<unknown>; bringToFront(): Promise<void>;
  locator(selector: string): Locator; getByRole(role: string, options: { name: string; exact?: boolean }): Locator;
  evaluate<T>(source: string): Promise<T>; waitForFunction(source: string, arg?: unknown, options?: { timeout: number }): Promise<void>;
  on(event: "pageerror", callback: (error: Error) => void): void;
  on(event: "console", callback: (message: { type(): string; text(): string }) => void): void;
  on(event: "websocket", callback: (socket: { on(event: "framereceived" | "framesent", callback: (frame: { payload: string | Buffer }) => void): void }) => void): void;
  setViewportSize(size: { width: number; height: number }): Promise<void>;
  screenshot(options: { path: string; fullPage: boolean }): Promise<unknown>;
  keyboard: { down(key: string): Promise<void>; up(key: string): Promise<void>; press(key: string): Promise<void> };
}
interface CDP { send(method: string, options?: Record<string, unknown>): Promise<Record<string, unknown>>; on(event: string, callback: (data: { value?: unknown[] }) => void): void }
interface Context { newPage(): Promise<Page>; newCDPSession(page: Page): Promise<CDP>; grantPermissions(permissions: string[]): Promise<void>; close(): Promise<void> }
interface Browser { newContext(options?: Record<string, unknown>): Promise<Context>; close(): Promise<void>; version(): string }
interface Automation { chromium: { launch(): Promise<Browser> }; firefox: { launch(options?: { executablePath: string }): Promise<Browser> } }
interface Client { page: Page; context: Context; received: CommonMessage[]; sent: CommonMessage[] }
async function until<T>(read: () => T | undefined | Promise<T | undefined>, label: string, timeout = 12000): Promise<T> {
  const end = performance.now() + timeout;
  while (performance.now() < end) { const value = await read(); if (value !== undefined) return value; await new Promise(resolve => setTimeout(resolve, 20)); }
  throw new Error(`Timed out: ${label}`);
}
const modulePath = process.env.BROWSER_AUTOMATION_MODULE ?? "playwright";
const automation = await import(absolutePath(modulePath) ? pathToFileURL(modulePath).href : modulePath) as Automation;
const choice = process.argv.includes("--browser=firefox") ? "firefox" : "chromium";

const artifact = `restaurant-lobby-${choice}`;
const browser = choice === "firefox" ? await automation.firefox.launch(process.env.FIREFOX_EXECUTABLE ? { executablePath: process.env.FIREFOX_EXECUTABLE } : undefined) : await automation.chromium.launch();
const clients: Client[] = [], errors: string[] = [];
let checkpoint = "entry";
const origin = process.env.BROWSER_TEST_ORIGIN ?? "http://127.0.0.1:3000/";
function room(client: Client) {
  const message = client.received.findLast(message => message.type === "room:update");
  assert.ok(message);
  const lobby = readLobbyPositions(message.payload.lobby, Object.keys(message.payload.players ?? {}));
  assert.ok(lobby);
  return { message, lobby };
}
const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
/** Everyone presses Ready, so the countdown starts without the one minute wait. */
async function ready(crew: Client[]) {
  for (const client of crew) {
    const button = client.page.locator(".lobby-ready-button");
    if (await button.getAttribute("aria-pressed") !== "true") { await client.page.bringToFront(); await button.click(); }
  }
  for (const client of crew) await until(() => room(client).message.payload.phase === "countdown" ? true : undefined, "countdown once everyone is ready");
}
try {
  await mkdir("test-results", { recursive: true });
  for (let i = 0; i < 4; i++) {
    const context = await browser.newContext({ reducedMotion: i === 2 ? "reduce" : "no-preference" });
    const page = await context.newPage();
    const client: Client = { context, page, received: [], sent: [] }; clients.push(client);
    page.on("pageerror", error => errors.push(`${checkpoint}: ${error.message}`));
    page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
    page.on("websocket", socket => {
      for (const [event, messages] of [["framereceived", client.received], ["framesent", client.sent]] as const)
        socket.on(event, frame => { const parsed = parseCommonMessage(frame.payload.toString()); if (parsed.ok) { messages.push(parsed.message); if (messages.length > 3000) messages.shift(); } });
    });
    await page.goto(origin);
    await page.locator("#nickname-input").fill(`Crew ${i + 1}`);
    // Decode the existing sprite sheets before the timed walking sample. Asset
    // loading/first-paint costs are separate from steady display intervals.
    assert.equal(await page.evaluate<boolean>(`Promise.all(['walter_white','jesse','mike','hank','gus'].flatMap(name => ['idle','walk'].map(sheet => new Promise(resolve => { const img = new Image(); img.onload = () => img.decode().then(() => resolve(img.naturalHeight === 1024), () => resolve(false)); img.onerror = () => resolve(false); img.src = '/assets/players/' + name + '/' + sheet + '.png'; })))).then(results => results.every(Boolean))`), true);
    await page.evaluate("document.fonts.ready.then(() => true)");
  }
  const host = clients[0]!, guest = clients[1]!;
  await host.page.bringToFront();
  await host.page.getByRole("button", { name: "Create Lobby", exact: true }).click();
  await host.page.locator("#mode-card-classic").click();
  await host.page.locator(".is-local .pollos-avatar-sprite").waitFor();
  await host.page.getByRole("button", { name: "11×11", exact: true }).click();
  await until(() => room(host).message.payload.mapSize === 11 ? true : undefined, "host map size");
  const code = await host.page.locator(".room-code-value").textContent(); assert.ok(code);
  if (choice === "chromium") {
    await host.context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await host.page.getByRole("button", { name: "Copy", exact: true }).click();
    assert.equal(await host.page.evaluate<string>("navigator.clipboard.readText()"), code);
  }
  const hostId = await host.page.locator(".pollos-avatar.is-local").getAttribute("data-player-id"); assert.ok(hostId);
  assert.equal(await host.page.locator(".pollos-floor img").count(), 2);
  assert.equal(await host.page.evaluate<boolean>(`(() => {
    const art = [...document.querySelectorAll('#lobby-world img')];
    const expected = ['dining-room', 'forecourt', 'ground-shadow', 'body', 'door-closed', 'door-open', 'foreground-occlusion'];
    return Promise.all(art.map(img => img.decode())).then(() =>
      art.length === expected.length && art.every((img, i) => img.dataset.art === expected[i] && img.naturalWidth > 0));
  })()`), true, "both paintings and all five RV layers load");
  await host.page.evaluate("window.retainedLobbyNodes = [...document.querySelectorAll('.pollos-floor img, .pollos-object, .pollos-avatar')]");
  checkpoint = "resize";
  assert.equal(await host.page.locator('#room-chat-input').count(), 0, "composer is closed initially");
  for (const size of [{ width: 1024, height: 576 }, { width: 1280, height: 720 }, { width: 1366, height: 768 }, { width: 1920, height: 1080 }, { width: 2560, height: 1080 }, { width: 600, height: 900 }, { width: 390, height: 844 }]) {
    await host.page.setViewportSize(size);
    await host.page.waitForFunction(`(() => {
      const w = document.querySelector('.pollos-world').getBoundingClientRect(), c = document.querySelector('.lobby-screen-wrapper').getBoundingClientRect();
      const m = new DOMMatrix(getComputedStyle(document.querySelector('.lobby-camera')).transform);
      return w.left <= 1 && w.top <= 1 && w.right >= innerWidth - 1 && w.bottom >= innerHeight - 1 && c.left === 0 && c.top === 0 && c.width === innerWidth && c.height === innerHeight && m.a === m.d && document.documentElement.scrollHeight === innerHeight;
    })()`);
    await host.page.screenshot({ path: `test-results/${artifact}-${size.width}.png`, fullPage: true });
  }
  await host.page.setViewportSize({ width: 1280, height: 720 });
  checkpoint = "lobby settings";
  assert.equal(await host.page.locator(".lobby-footer-hud, .btn-leave-lobby").count(), 0);
  await host.page.locator("#lobby-world").click();
  await host.page.keyboard.press("Escape");
  await host.page.waitForFunction("document.activeElement?.id === 'arena-menu-heading'");
  assert.ok(await host.page.locator(".arena-menu-key").count() > 0);
  assert.ok(await host.page.locator(".arena-settings-toggle input").count() > 0);
  await host.page.keyboard.press("Escape");
  await host.page.waitForFunction("document.activeElement?.id === 'lobby-world' && !document.querySelector('#arena-menu-panel')");
  checkpoint = "host settings";
  await host.page.locator('.lobby-visibility-option[data-visibility="public"]').click();
  await until(() => room(host).message.payload.visibility === 'public' ? true : undefined, 'public visibility');
  await host.page.locator('.lobby-visibility-option[data-visibility="private"]').click();
  await until(() => room(host).message.payload.visibility === 'private' ? true : undefined, 'private visibility');
  // Free walking and collision before the second player starts the countdown.
  checkpoint = "free walking";
  await host.page.locator("#lobby-world").click({ position: { x: 100, y: 300 } });
  for (const [key, facing] of [["ArrowLeft", "left"], ["KeyD", "right"], ["KeyW", "up"], ["KeyS", "down"]]) {
    await host.page.keyboard.down(key!); await delay(220); await host.page.keyboard.up(key!);
    await until(async () => await host.page.locator('.pollos-avatar.is-local').getAttribute('data-facing') === facing ? true : undefined, `facing ${facing}`);
  }
  assert.ok(room(host).lobby.positions[hostId]!.x >= 1.35);
  await host.page.waitForFunction("window.retainedLobbyNodes.every(node => node.isConnected) && document.querySelectorAll('.pollos-floor img').length === 2");
  // Chat focus and the native blur reset must release held keys.
  checkpoint = "keyboard chat";
  await host.page.keyboard.down("ArrowRight"); await delay(160);
  await host.page.keyboard.press("KeyT");
  await host.page.waitForFunction("document.activeElement?.id === 'room-chat-input'");
  assert.equal(await host.page.locator('#room-chat-input').inputValue(), '', 'opening T is not inserted');
  await until(() => host.sent.findLast(message => message.type === "lobby:move")?.payload.direction === "none" ? true : undefined, "focus stop");
  await host.page.keyboard.up("ArrowRight");
  const beforeTyping = host.sent.length;
  await host.page.locator("#room-chat-input").fill("WASD stays in chat");
  const beforeComposition = host.sent.filter(message => message.type === 'chat:send').length;
  await host.page.evaluate("document.querySelector('#room-chat-input').dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }))");
  await host.page.keyboard.press('Enter');
  assert.equal(host.sent.filter(message => message.type === 'chat:send').length, beforeComposition, 'composition Enter does not submit');
  await host.page.evaluate("document.querySelector('#room-chat-input').dispatchEvent(new CompositionEvent('compositionend', { bubbles: true }))");
  await host.page.keyboard.press("KeyW");
  assert.equal(host.sent.slice(beforeTyping).some(message => message.type === "lobby:move" && message.payload.direction !== "none"), false);
  const draft = await host.page.locator('#room-chat-input').inputValue();
  await host.page.keyboard.press('Escape');
  await host.page.waitForFunction("document.activeElement?.id === 'lobby-world' && !document.querySelector('#room-chat-input')");
  await host.page.keyboard.press('KeyT');
  await host.page.waitForFunction("document.activeElement?.id === 'room-chat-input'");
  assert.equal(await host.page.locator('#room-chat-input').inputValue(), draft, 'Escape preserves draft');
  await host.page.locator('#room-chat-input').fill('');
  await host.page.keyboard.press('Enter');
  await host.page.waitForFunction("document.querySelector('#room-chat-feedback').textContent.includes('Enter a message')");
  assert.equal(await host.page.locator('#room-chat-input').count(), 1);
  for (let i = 0; i < 3; i++) {
    await host.page.locator('#room-chat-input').fill(`Confirmed message ${i}`);
    const before = host.sent.filter(message => message.type === 'chat:send').length;
    await host.page.keyboard.down('Enter'); await host.page.keyboard.down('Enter'); await host.page.keyboard.up('Enter');
    await host.page.waitForFunction("document.activeElement?.id === 'lobby-world' && !document.querySelector('#room-chat-input')");
    assert.equal(host.sent.filter(message => message.type === 'chat:send').length, before + 1, 'repeated Enter sends once');
    await host.page.keyboard.press('KeyT');
    await host.page.waitForFunction("document.activeElement?.id === 'room-chat-input'");
    assert.equal(await host.page.locator('#room-chat-input').inputValue(), '', 'accepted response clears draft');
  }
  await host.page.locator('#room-chat-input').fill('Keep this rate-limited draft');
  await host.page.keyboard.press('Enter');
  await host.page.waitForFunction("document.querySelector('#room-chat-feedback').textContent.includes('too fast')");
  assert.equal(await host.page.locator('#room-chat-input').inputValue(), 'Keep this rate-limited draft');
  await host.page.screenshot({ path: `test-results/${artifact}-chat.png`, fullPage: true });
  await host.page.keyboard.press('Escape');
  assert.ok(await host.page.locator('.room-chat-preview .room-chat-message').count() <= 3);
  await until(async () => await host.page.locator('.room-chat-preview .room-chat-message').count() === 0 ? true : undefined, 'previews expire', 9000);
  checkpoint = "blur reset";
  await host.page.locator("#lobby-world").click(); await host.page.keyboard.down("ArrowRight"); await delay(120);
  await host.page.evaluate("window.dispatchEvent(new Event('blur'))");
  await until(() => host.sent.findLast(message => message.type === "lobby:move")?.payload.direction === "none" ? true : undefined, "window blur stop");
  await host.page.keyboard.up("ArrowRight"); await guest.page.bringToFront();
  const join = async (client: Client) => {
    await client.page.bringToFront(); await client.page.locator("#room-code-input").fill(code);
    await client.page.getByRole("button", { name: "Join Code", exact: true }).click();
    await client.page.locator(".is-local .pollos-avatar-sprite").waitFor();
    assert.equal(await client.page.evaluate<boolean>("Promise.all([...document.images].map(img => img.decode().then(() => true, () => false))).then(results => results.every(Boolean))"), true);
  };
  await join(guest);
  checkpoint = "shared chat";
  assert.equal(await guest.page.locator('.lobby-size-button').count(), 0, 'guest has no host controls');
  await guest.page.keyboard.press('KeyT');
  await guest.page.waitForFunction("document.activeElement?.id === 'room-chat-input'");
  assert.equal(room(guest).message.payload.mapSize, 11, "guest map size");
  await guest.page.locator("#room-chat-input").fill("Shared crew chat <b>text</b>");
  await guest.page.getByRole("button", { name: "Send", exact: true }).click();
  for (const client of [host, guest]) await until(() => client.received.some(message => message.type === "chat:message" && message.payload.text === "Shared crew chat <b>text</b>") ? true : undefined, "shared chat");
  assert.equal(await host.page.locator(".room-chat-text b").count(), 0);
  await guest.page.waitForFunction("!document.querySelector('#room-chat-input')");
  await guest.page.locator("#lobby-world").click();
  const guestId = await guest.page.locator(".is-local").getAttribute("data-player-id"); assert.ok(guestId);
  const guestX = room(guest).lobby.positions[guestId]!.x;
  await guest.page.keyboard.down("ArrowRight");
  await until(() => room(host).lobby.positions[guestId]!.x > guestX ? true : undefined, "remote walking");
  await guest.page.keyboard.up("ArrowRight");
  checkpoint = "boarding cancellation";
  await ready([host, guest]);
  await until(async () => await guest.page.locator("#lobby-world").getAttribute("data-stage") === "boarding" ? true : undefined, "first boarding");
  const movementBeforeBoard = guest.sent.filter(message => message.type === "lobby:move").length;
  await guest.page.keyboard.down("ArrowLeft"); await guest.page.keyboard.up("ArrowLeft"); await delay(80);
  assert.equal(guest.sent.filter(message => message.type === "lobby:move").length, movementBeforeBoard);
  // The arena vote covers the lobby buttons; Escape still opens the menu.
  await guest.page.keyboard.press("Escape");
  await guest.page.getByRole("button", { name: "Leave Lobby", exact: true }).click();
  await until(() => room(host).message.payload.phase === "waiting" ? true : undefined, "countdown cancellation");
  await host.page.waitForFunction("document.querySelector('#lobby-world').dataset.stage === 'gathering' && document.querySelector('.pollos-avatar').dataset.boarded === 'false'");
  // A fresh countdown supports 2/3/4 participants, including a reduced-motion client.
  checkpoint = "four-player countdown";
  await join(guest); await join(clients[2]!); await join(clients[3]!);
  for (const client of clients) await until(() => Object.keys(room(client).lobby.positions).length === 4 ? true : undefined, "four avatars");
  assert.equal(await host.page.locator(".pollos-avatar").count(), 4);
  // A full room needs no Ready: the fourth arrival starts the countdown.
  for (const client of clients) await until(() => room(client).message.payload.phase === "countdown" ? true : undefined, "countdown for a full room");
  const deadlines = clients.map(client => room(client).message.payload.countdownEndsAtMs);
  assert.ok(typeof deadlines[0] === "number" && deadlines.every(deadline => deadline === deadlines[0]));
  await host.page.screenshot({ path: `test-results/${artifact}-four.png`, fullPage: true });
  // A composer may still have focus when the authoritative start removes the
  // whole lobby. It must not leave a native focus event in the render lane.
  await guest.page.bringToFront(); await guest.page.keyboard.press('KeyT');
  await guest.page.locator('#room-chat-input').fill('Draft at match transition');
  let cdp: CDP | undefined;
  const trace: unknown[] = [];
  if (choice === "chromium") {
    cdp = await host.context.newCDPSession(host.page);
    cdp.on("Tracing.dataCollected", data => trace.push(...data.value ?? []));
    await cdp.send("Tracing.start", { categories: "devtools.timeline,blink.user_timing", options: "record-as-much-as-possible" });
  }
  // Real render workload, not a nominal FPS claim. Trace is retained for analysis.
  // The arena vote covers the floor, so focus it without a click.
  await host.page.bringToFront(); await host.page.evaluate("document.querySelector('#lobby-world').focus()"); await host.page.keyboard.down("ArrowRight");
  const intervals = await host.page.evaluate<number[]>(`new Promise(resolve => { const gaps = []; let previous = performance.now(); const until = previous + 2000; function tick(now) { gaps.push(now - previous); previous = now; if (now < until) requestAnimationFrame(tick); else resolve(gaps); } requestAnimationFrame(tick); })`);
  if (cdp) { await cdp.send("Tracing.end"); await delay(300); await writeFile(`test-results/${artifact}-trace.json`, JSON.stringify({ traceEvents: trace })); }
  await until(async () => await host.page.locator("#lobby-world").getAttribute("data-stage") === "boarding" ? true : undefined, "four-player boarding");
  // Another page may be a frame behind the host's.
  await until(async () => await clients[2]!.page.evaluate<string>("getComputedStyle(document.querySelector('.pollos-avatar')).visibility") === "hidden" ? true : undefined, "boarding without motion");
  let suspended: CDP | undefined;
  if (choice === "chromium") {
    suspended = await clients[2]!.context.newCDPSession(clients[2]!.page);
    await suspended.send("Page.setWebLifecycleState", { state: "frozen" });
  }
  await host.page.screenshot({ path: `test-results/${artifact}-boarding.png`, fullPage: true });
  await host.page.waitForFunction(`(() => {
    const passenger = [...document.querySelectorAll('.pollos-rv-passenger')].find(node => getComputedStyle(node).visibility === 'visible');
    if (!passenger) return false;
    const ground = document.querySelector('[data-player-id="' + passenger.dataset.passengerId + '"]');
    const open = document.querySelector('[data-art="door-open"]'), closed = document.querySelector('[data-art="door-closed"]');
    return getComputedStyle(ground).opacity === '0' && getComputedStyle(open).visibility === 'visible' && getComputedStyle(closed).visibility === 'hidden';
  })()`, undefined, { timeout: 4000 });
  await host.page.screenshot({ path: `test-results/${artifact}-portal.png`, fullPage: true });
  await until(async () => await host.page.locator("#lobby-world").getAttribute("data-stage") === "departing" ? true : undefined, "departure");
  assert.equal(await host.page.locator('[data-boarded="true"]').count(), 4);
  await host.page.screenshot({ path: `test-results/${artifact}-departure.png`, fullPage: true });
  await until(() => host.received.some(message => message.type === "game:start") ? true : undefined, "foreground arena start");
  if (suspended) await suspended.send("Page.setWebLifecycleState", { state: "active" });
  for (const client of clients) await until(() => client.received.some(message => message.type === "game:start") ? true : undefined, "real arena start / suspended client catch-up");
  await host.page.locator(".arena-screen-wrapper").waitFor();
  checkpoint = "arena";
  const start = host.received.find(message => message.type === "game:start")!;
  const startMap = start.payload.map as { columns: number; rows: number; settingId: string; walls: string[] };
  assert.equal(startMap.columns, 11);
  assert.equal(startMap.rows, 11);
  assert.equal(clients.every(client => client.received.some(message => message.type === "game:start" && message.matchId === start.matchId)), true);
  assert.equal(host.sent.some(message => message.type === "player:move"), false, "lobby held keys cannot enter the match");
  await host.page.keyboard.up("ArrowRight");
  await host.page.locator(`section.arena.map-pieces-${startMap.settingId}`).waitFor();
  assert.equal(await host.page.locator(".entity-layer .wall").count(), 0);
  assert.equal(await host.page.locator(".hitbox-layer").count(), 0);
  await host.page.locator("section.arena").click();
  const developerArenaTools = await host.page.locator(".arena-dev-controls").count() > 0;
  await host.page.keyboard.press("h");
  if (developerArenaTools) {
    await host.page.locator(".hitbox-layer").waitFor();
    assert.equal(await host.page.locator(".hitbox-layer .hitbox-wall").count(), startMap.walls.join("").split("#").length - 1);
    await host.page.keyboard.press("h");
    await host.page.waitForFunction("!document.querySelector('.hitbox-layer')");
  } else {
    await host.page.evaluate("new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))");
    assert.equal(await host.page.locator(".hitbox-layer").count(), 0, "production gameplay keeps hitboxes hidden");
  }
  await host.page.keyboard.press("Space");
  await until(() => host.sent.some(message => message.type === "player:bomb") ? true : undefined, "real bomb request");
  await until(() => host.received.some(message => {
    const snapshot = message.payload.state;
    return message.type === "game:update" && snapshot !== null && typeof snapshot === "object" && "bombs" in snapshot &&
      snapshot.bombs !== null && typeof snapshot.bombs === "object" && Object.keys(snapshot.bombs).length > 0;
  }) ? true : undefined, "real bomb snapshot");
  await host.page.waitForFunction("document.querySelectorAll('.entity-layer .player[data-entity]').length === 4");
  await host.page.evaluate(`window.retainedArenaPlayers = Array.from(document.querySelectorAll('.entity-layer .player[data-entity]'),
    node => ({ node, start: node.style.transform }));`);
  await host.page.keyboard.down("ArrowRight");
  try {
    await host.page.waitForFunction(`window.retainedArenaPlayers.every(({ node }) => node.isConnected) &&
      window.retainedArenaPlayers.some(({ node, start }) => node.style.transform !== start)`);
  } finally {
    await host.page.keyboard.up("ArrowRight");
  }
  assert.equal(host.sent.some(message => message.type === "player:move" && message.payload.direction === "right"), true);
  await host.page.screenshot({ path: `test-results/${artifact}-arena.png`, fullPage: true });
  assert.deepEqual(errors, []);
  const sorted = intervals.slice(1).sort((a, b) => a - b);
  const callbackDurations = trace.flatMap(event => event !== null && typeof event === "object" && "name" in event && event.name === "FireAnimationFrame" &&
    "ph" in event && event.ph === "X" && "dur" in event && typeof event.dur === "number" ? [event.dur / 1000] : []);
  const report = { browser: choice, version: browser.version(), clients: 4, checks: "textures/camera/settings/stable DOM/responsive/sprites/input/focus/chat/sync/cancel/boarding/door portal/departure/real arena/hitbox visibility/bomb/retained moving player nodes",
    developerArenaTools,
    displaySample: { samples: sorted.length, medianMs: sorted[Math.floor(sorted.length / 2)], p95Ms: sorted[Math.floor(sorted.length * .95)], over25Ms: sorted.filter(ms => ms > 25).length },
    capturedRafCallbacks: { count: callbackDurations.length, maxMs: callbackDurations.length ? Math.max(...callbackDurations) : null, scope: "individual traced callbacks, not complete frame cost" },
    performanceQualification: "2-second same-machine sample; full 60 FPS qualification and cross-machine testing remain pending", errors };
  await writeFile(`test-results/${artifact}.json`, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report));
} finally { await Promise.all(clients.map(client => client.context.close())); await browser.close(); }
