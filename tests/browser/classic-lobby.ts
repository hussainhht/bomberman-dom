// Run against a real server with an independently installed Playwright.
import { voteForMap } from "./vote.js";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { isAbsolute } from "node:path";
import { pathToFileURL } from "node:url";
import { parseCommonMessage, type CommonMessage } from "../../src/shared/protocol/common.js";
import { readLobbyPositions } from "../../src/shared/protocol/lobby-movement.js";
import type { MapId } from "../../src/shared/constants.js";
import type { GameStartPayload } from "../../src/client/arena/match-consumer.js";

interface Locator {
  pressSequentially(value: string): Promise<void>;
  fill(value: string): Promise<void>;
  selectOption(value: string): Promise<void>;
  press(key: string): Promise<void>;
  click(): Promise<void>;
  inputValue(): Promise<string>;
  isEnabled(): Promise<boolean>;
  getAttribute(name: string): Promise<string | null>;
  textContent(): Promise<string | null>;
  waitFor(options?: { timeout?: number }): Promise<void>;
  count(): Promise<number>;
}
interface Page {
  goto(url: string): Promise<unknown>;
  locator(selector: string): Locator;
  getByRole(role: string, options: { name: string; exact?: boolean }): Locator;
  evaluate<T>(source: string): Promise<T>;
  screenshot(options: { path: string }): Promise<unknown>;
  bringToFront(): Promise<void>;
  keyboard: { down(key: string): Promise<void>; up(key: string): Promise<void> };
  on(event: "pageerror", callback: (error: Error) => void): void;
  on(event: "websocket", callback: (socket: BrowserSocket) => void): void;
}
interface BrowserSocket {
  url(): string;
  on(event: "framereceived", callback: (frame: { payload: string | Buffer }) => void): void;
  on(event: "close", callback: () => void): void;
}
interface Context { newPage(): Promise<Page>; close(): Promise<void> }
interface Browser { newContext(): Promise<Context>; close(): Promise<void>; version(): string }
interface BrowserEngine { launch(options?: { executablePath: string }): Promise<Browser> }
interface Automation { chromium: BrowserEngine; firefox: BrowserEngine }

async function until<T>(read: () => T | undefined | Promise<T | undefined>, label: string, timeout = 25000): Promise<T> {
  const end = performance.now() + timeout;
  while (performance.now() < end) {
    const value = await read();
    if (value !== undefined) return value;
    await new Promise(resolve => setTimeout(resolve, 25));
  }
  throw new Error(`Timed out: ${label}`);
}

const modulePath = process.env.BROWSER_AUTOMATION_MODULE ?? "playwright";
const automation = await import(isAbsolute(modulePath) ? pathToFileURL(modulePath).href : modulePath) as Automation;
const engine = process.argv.includes("--browser=firefox") ? "firefox" : "chromium";
const executablePath = engine === "firefox" ? process.env.FIREFOX_EXECUTABLE : process.env.CHROME_EXECUTABLE;
const browser = await automation[engine].launch(executablePath ? { executablePath } : undefined);
let map: MapId = process.argv.includes("--map=super_meth_lab") ? "super_meth_lab" : "desert_rv";
const contexts: Context[] = [];
const errors: string[] = [];
const origin = process.env.BROWSER_TEST_ORIGIN ?? "http://127.0.0.1:5173/";
const output = process.env.BROWSER_CLASSIC_OUTPUT ?? `test-results/classic-${engine}-${map}`;
async function client(query = "") {
  const context = await browser.newContext();
  contexts.push(context);
  const page = await context.newPage();
  const received: CommonMessage[] = [];
  const sockets = new Set<BrowserSocket>();
  let connectionCount = 0;
  page.on("pageerror", error => errors.push(error.message));
  page.on("websocket", socket => {
    const path = new URL(socket.url()).pathname;
    if (path === "/ws/lobby") errors.push(`Unexpected preview socket at ${path}`);
    if (path !== "/ws") return;
    sockets.add(socket);
    connectionCount++;
    socket.on("close", () => sockets.delete(socket));
    socket.on("framereceived", frame => {
      const parsed = parseCommonMessage(frame.payload.toString());
      if (parsed.ok) received.push(parsed.message);
    });
  });
  await page.goto(new URL(`/${query}`, origin).href);
  await until(async () => (await page.locator(".status-text").textContent()) === "Server connected" ? true : undefined, "connected Classic entry");
  assert.equal(await page.locator(".entry-screen-wrapper").count(), 1);
  assert.equal(await page.locator(".entry-art, .nickname-screen").count(), 0);
  assert.equal(await page.evaluate<string>("location.pathname + location.search"), query ? "/?source=browser-test" : "/");
  assert.equal(sockets.size, 1);
  assert.equal(connectionCount, 1);
  return { page, received, sockets, get connectionCount() { return connectionCount; } };
}
const roomUpdate = (participant: Awaited<ReturnType<typeof client>>) => participant.received.findLast(message => message.type === "room:update");

try {
  await mkdir(output, { recursive: true });
  const host = await client();
  await host.page.screenshot({ path: `${output}/entry.png` });
  const fixtureContext = await browser.newContext();
  contexts.push(fixtureContext);
  const fixturePage = await fixtureContext.newPage();
  let fixtureConnections = 0;
  fixturePage.on("pageerror", error => errors.push(error.message));
  fixturePage.on("websocket", socket => {
    if (["/ws", "/ws/lobby"].includes(new URL(socket.url()).pathname)) fixtureConnections++;
  });
  await fixturePage.goto(new URL("/?client=lobby-preview&fixture=arena", origin).href);
  await fixturePage.locator(".arena").waitFor();
  assert.equal(await fixturePage.evaluate<string>("location.pathname + location.search"), "/?fixture=arena");
  assert.equal(await fixturePage.locator(".entry-screen-wrapper").count(), 0);
  assert.equal(fixtureConnections, 0);
  await fixtureContext.close();
  contexts.pop();
  const nickname = host.page.locator("#nickname-input");
  const create = host.page.getByRole("button", { name: "Create Lobby", exact: true });
  await nickname.click();
  await nickname.pressSequentially(" ");
  assert.equal(await nickname.inputValue(), " ", "native keyboard events edit the field");
  assert.equal(await create.isEnabled(), false, "whitespace cannot be admitted");
  await nickname.press("Control+a");
  await nickname.pressSequentially("!!!");
  await until(async () => (await host.page.locator(".field-hint").textContent())?.includes("at least one letter or number")
    ? true : undefined, "punctuation-only nickname feedback");
  assert.equal(await create.isEnabled(), false);
  assert.equal(await nickname.inputValue(), "!!!", "validation preserves the draft");
  const unicodeNickname = "𐐀".repeat(16);
  await nickname.fill(unicodeNickname);
  await until(async () => await create.isEnabled() ? true : undefined, "sixteen non-BMP letters enable Create");
  assert.equal(await nickname.inputValue(), unicodeNickname);
  await nickname.fill("A".repeat(17));
  await until(async () => await create.isEnabled() ? undefined : true, "seventeen letters disable Create");
  await nickname.press("Control+a");
  await nickname.pressSequentially("Bader");
  assert.equal(await nickname.inputValue(), "Bader");
  await create.click();
  await host.page.locator("#mode-card-classic").click();
  await until(() => host.page.evaluate<boolean>("document.activeElement?.id === 'lobby-world'").then(focused => focused || undefined),
    "choosing the rules hands the keyboard back to the lobby");
  const code = await host.page.locator(".room-code-value").textContent();
  assert.ok(code);
  assert.match(code, /^[ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/);
  assert.equal(await host.page.locator(".lobby-hud select").count(), 0, "the vote alone decides the arena");
  for (const size of [13, 15, 11]) {
    await host.page.getByRole("button", { name: `${size}×${size}`, exact: true }).click();
    await until(() => roomUpdate(host)?.payload.mapSize === size ? true : undefined, `host map size ${size}`);
  }
  await host.page.locator('.lobby-visibility-option[data-visibility="public"]').click();
  await until(() => roomUpdate(host)?.payload.visibility === "public" ? true : undefined, "public setting");
  await host.page.locator('.lobby-visibility-option[data-visibility="private"]').click();
  await until(() => roomUpdate(host)?.payload.visibility === "private" ? true : undefined, "private setting");

  const hostId = await host.page.locator(".pollos-avatar.is-local").getAttribute("data-player-id");
  assert.ok(hostId);
  const position = () => {
    const room = roomUpdate(host);
    return room && readLobbyPositions(room.payload.lobby, Object.keys(room.payload.players ?? {}))?.positions[hostId];
  };
  const spawn = await until(position, "lobby spawn");
  await host.page.screenshot({ path: `${output}/lobby.png` });
  await host.page.locator("#lobby-world").click();
  await host.page.keyboard.down("KeyD");
  try {
    await until(() => (position()?.x ?? spawn.x) > spawn.x ? true : undefined, "server-verified lobby movement");
  } finally {
    await host.page.keyboard.up("KeyD");
  }

  const guest = await client("?client=lobby&source=browser-test");
  await guest.page.locator("#nickname-input").pressSequentially("Qasim");
  await guest.page.getByRole("button", { name: "Quick Play", exact: true }).click();
  await guest.page.locator("#mode-card-classic").click();
  const publicCode = await guest.page.locator(".room-code-value").textContent();
  assert.notEqual(publicCode, code, "private room is excluded from Quick Play");
  await until(() => roomUpdate(guest)?.payload.visibility === "public" ? true : undefined, "Quick Play public room");
  await guest.page.getByRole("button", { name: "Settings", exact: true }).click();
  await guest.page.getByRole("button", { name: "Leave Lobby", exact: true }).click();
  await guest.page.locator("#nickname-input").waitFor();
  assert.equal(await guest.page.locator("#nickname-input").inputValue(), "Qasim");
  const join = guest.page.getByRole("button", { name: "Join Code", exact: true });
  assert.equal(await join.isEnabled(), false, "blank room code cannot be sent");
  await guest.page.locator("#room-code-input").pressSequentially(code.toLowerCase());
  await join.click();
  assert.equal(await guest.page.locator(".room-code-value").textContent(), code);
  assert.equal(await guest.page.locator(".lobby-size-button").count(), 0, "guest has no host controls");
  await host.page.bringToFront();
  await host.page.getByRole("button", { name: "Open chat", exact: true }).click();
  await host.page.locator("#room-chat-input").pressSequentially("Hello Qasim");
  await host.page.getByRole("button", { name: "Send", exact: true }).click();
  await until(() => guest.received.find(message => message.type === "chat:message" && message.payload.text === "Hello Qasim"), "Classic chat delivered");
  await guest.page.locator(".room-chat-preview .room-chat-message:has-text('Hello Qasim')").waitFor();
  assert.equal(await guest.page.locator("#room-chat-input").count(), 0);
  assert.equal(roomUpdate(host)?.payload.phase, "waiting");
  for (const participant of [guest, host]) {
    await participant.page.bringToFront();
    await participant.page.locator(".lobby-ready-button").click();
  }
  await until(() => roomUpdate(host)?.payload.phase === "countdown" ? true : undefined, "server countdown once both are ready");
  map = await voteForMap(host.page, map);
  const start = await until(() => host.received.find(message => message.type === "game:start"), "authoritative game start");
  assert.equal(start.tick, 0);
  assert.equal(start.matchTimeMs, 0);
  const initial = start.payload as unknown as GameStartPayload;
  assert.equal(initial.map.columns, 11);
  assert.equal(initial.map.rows, 11);
  assert.equal(initial.map.settingId, map);
  assert.equal(new Set(Object.values(initial.state.players).map(player => player.characterId)).size, 2);
  await host.page.locator(".arena-screen-wrapper").waitFor({ timeout: 5000 });
  assert.equal(await host.page.evaluate<string>("location.pathname"), `/match/${code}`);
  assert.equal(await guest.page.evaluate<string>("location.pathname"), `/match/${code}`);
  assert.equal(await host.page.locator(`.map-pieces-${map}`).count(), 1);
  assert.equal(await host.page.locator(".floor-layer .tile").count(), 121);
  await guest.page.locator(".arena-screen-wrapper").waitFor();
  await guest.page.bringToFront();
  await guest.page.locator(".arena").click();
  const gameTime = (): number => {
    const time = guest.received.findLast(message => message.type === "game:update")?.matchTimeMs;
    return typeof time === "number" ? time : 0;
  };
  // Three ordinary bombs at the guest's spawn end this short lifecycle test.
  for (const lives of [2, 1]) {
    await guest.page.locator(".arena").press("Space");
    await guest.page.locator(`.player-card:has-text("Qasim") [aria-label="${lives} lives remaining"]`).waitFor({ timeout: 10000 });
    const damageObservedAt = gameTime();
    await until(() => gameTime() >= damageObservedAt + 750 ? true : undefined, "previous bomb flames expire");
  }
  await guest.page.locator(".arena").press("Space");
  await guest.page.locator(".post-match-panel").waitFor();
  await host.page.locator(".post-match-panel").waitFor();
  assert.match((await host.page.locator(".finish-heading").textContent()) ?? "", /Bader/);
  await host.page.locator(".watch-replay-btn").click();
  await host.page.locator(".replay-play-btn:enabled").waitFor();
  await until(async () => await host.page.locator(".replay-overlay .arena .entity-layer .player").count() === 2 ? true : undefined, "both players render in replay");
  await host.page.locator(".replay-play-btn").click();
  const replayClock = host.page.locator(".replay-overlay .clock-digits");
  await until(async () => (await replayClock.textContent()) !== "05:00" ? true : undefined, "offline replay clock advances");
  await host.page.locator(".replay-play-btn").click();
  await host.page.locator(".replay-restart-btn").click();
  await until(async () => (await replayClock.textContent()) === "05:00" ? true : undefined, "restart restores the initial clock");
  await host.page.locator(".replay-back-btn").click();
  await guest.page.getByRole("button", { name: "Leave Room", exact: true }).click();
  await guest.page.locator("#nickname-input").waitFor();
  assert.equal(await guest.page.locator("#nickname-input").inputValue(), "Qasim");
  await until(async () => await guest.page.evaluate<string>("location.pathname") === "/" ? true : undefined, "results Leave returns to the start page");
  assert.equal(guest.sockets.size, 1, "results Leave keeps the healthy socket");
  await guest.page.getByRole("button", { name: "Quick Play", exact: true }).click();
  await guest.page.locator(".pollos-world").waitFor();
  assert.equal(await guest.page.locator(".pollos-floor img").count(), 2);
  await host.page.getByRole("button", { name: "Play Again", exact: true }).click();
  await host.page.locator(".pollos-world").waitFor();
  const rematch = await host.page.locator(".room-code-value").textContent();
  assert.ok(rematch && rematch !== code);
  assert.equal(host.connectionCount, 1, "rematch retains the healthy original socket");
  assert.equal(host.sockets.size, 1);
  assert.equal(guest.connectionCount, 1, "leaving and joining again reuses the first socket");
  assert.equal(guest.sockets.size, 1);
  assert.deepEqual(errors, []);
  console.log(`${engine} ${browser.version()} ${map}: Classic root and obsolete URL, keyboard entry, admission, host controls, lobby movement/chat, distinct assigned characters, countdown, arena, replay, results Leave/rejoin, rematch and fullscreen lobby passed.`);
} finally {
  await Promise.all(contexts.map(context => context.close()));
  await browser.close();
}
