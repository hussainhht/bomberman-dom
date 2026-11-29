// Run against a real server with an independently installed Playwright.
import assert from "node:assert/strict";
import { isAbsolute } from "node:path";
import { pathToFileURL } from "node:url";
import { parseCommonMessage, type CommonMessage } from "../../src/shared/protocol/common.js";
import { readLobbyPositions } from "../../src/shared/protocol/lobby-movement.js";
import type { GameStartPayload } from "../../src/client/arena/match-consumer.js";

interface Locator {
  pressSequentially(value: string): Promise<void>;
  fill(value: string): Promise<void>;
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
  bringToFront(): Promise<void>;
  keyboard: { down(key: string): Promise<void>; up(key: string): Promise<void> };
  on(event: "pageerror", callback: (error: Error) => void): void;
  on(event: "websocket", callback: (socket: BrowserSocket) => void): void;
}
interface BrowserSocket {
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
const map = process.argv.includes("--map=super_meth_lab") ? "super_meth_lab" : "desert_rv";
const contexts: Context[] = [];
const errors: string[] = [];
const origin = process.env.BROWSER_TEST_ORIGIN ?? "http://127.0.0.1:5173/";
async function client() {
  const context = await browser.newContext();
  contexts.push(context);
  const page = await context.newPage();
  const received: CommonMessage[] = [];
  const sockets = new Set<BrowserSocket>();
  let connectionCount = 0;
  page.on("pageerror", error => errors.push(error.message));
  page.on("websocket", socket => {
    sockets.add(socket);
    connectionCount++;
    socket.on("close", () => sockets.delete(socket));
    socket.on("framereceived", frame => {
      const parsed = parseCommonMessage(frame.payload.toString());
      if (parsed.ok) received.push(parsed.message);
    });
  });
  await page.goto(new URL("?client=lobby", origin).href);
  await until(async () => (await page.locator(".connection-options").textContent())?.includes("Connected to server.") ? true : undefined, "connected Classic entry");
  assert.ok(await page.evaluate<boolean>(`document.querySelector('.game-frame').getBoundingClientRect().width >= 500`), "Classic frame fills the live shell");
  return { page, received, sockets, get connectionCount() { return connectionCount; } };
}
const roomUpdate = (participant: Awaited<ReturnType<typeof client>>) => participant.received.findLast(message => message.type === "room:update");

try {
  const host = await client();
  const nickname = host.page.locator("#nickname");
  const create = host.page.getByRole("button", { name: "Create lobby", exact: true });
  await nickname.click();
  await nickname.pressSequentially(" ");
  assert.equal(await nickname.inputValue(), " ", "native keyboard events edit the field");
  assert.equal(await create.isEnabled(), false, "whitespace cannot be admitted");
  await nickname.press("Control+a");
  await nickname.pressSequentially("!!!");
  await until(async () => (await host.page.locator("#nickname-feedback").textContent())?.includes("at least one letter or number")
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
  await host.page.locator("#lobby-code").waitFor();
  const code = await host.page.locator("#lobby-code").textContent();
  assert.ok(code);
  assert.match(code, /^[ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/);
  assert.equal(await host.page.locator(".host-badge").textContent(), "Host");
  await host.page.locator("#lobby-map-size-11").click();
  await host.page.locator(`#lobby-map-${map}`).click();
  await until(() => roomUpdate(host)?.payload.mapSize === 11 && roomUpdate(host)?.payload.mapId === map ? true : undefined, "host map selection");
  await host.page.locator("#lobby-room-public").click();
  await until(() => roomUpdate(host)?.payload.visibility === "public" ? true : undefined, "public setting");
  await host.page.locator("#lobby-room-private").click();
  await until(() => roomUpdate(host)?.payload.visibility === "private" ? true : undefined, "private setting");

  const hostId = await host.page.locator(".lobby-avatar").getAttribute("data-player-id");
  assert.ok(hostId);
  const position = () => {
    const room = roomUpdate(host);
    return room && readLobbyPositions(room.payload.lobby, Object.keys(room.payload.players ?? {}))?.positions[hostId];
  };
  const spawn = await until(position, "lobby spawn");
  await host.page.locator("#lobby-scene").click();
  await host.page.keyboard.down("KeyD");
  try {
    await until(() => (position()?.x ?? spawn.x) > spawn.x ? true : undefined, "server-verified lobby movement");
  } finally {
    await host.page.keyboard.up("KeyD");
  }

  const guest = await client();
  await guest.page.locator("#nickname").pressSequentially("Qasim");
  await guest.page.getByRole("button", { name: "Quick play", exact: true }).click();
  await guest.page.locator("#lobby-code").waitFor();
  assert.notEqual(await guest.page.locator("#lobby-code").textContent(), code, "private room is excluded from Quick play");
  await guest.page.getByRole("button", { name: "Leave lobby", exact: true }).click();
  await guest.page.locator("#nickname").waitFor();
  assert.equal(await guest.page.locator("#nickname").inputValue(), "Qasim");
  const join = guest.page.getByRole("button", { name: "Join by code", exact: true });
  assert.equal(await join.isEnabled(), false, "blank room code cannot be sent");
  await guest.page.locator("#room-code").pressSequentially(code.toLowerCase());
  await join.click();
  await guest.page.locator("#lobby-code").waitFor();
  assert.equal(await guest.page.locator("#lobby-code").textContent(), code);
  assert.equal(await guest.page.locator("#lobby-map-size-13").isEnabled(), false);
  await host.page.bringToFront();
  await host.page.locator("#chat-input").pressSequentially("Hello Qasim");
  await host.page.getByRole("button", { name: "Send", exact: true }).click();
  await until(() => guest.received.find(message => message.type === "chat:message" && message.payload.text === "Hello Qasim"), "Classic chat delivered");
  await until(() => roomUpdate(host)?.payload.phase === "countdown" ? true : undefined, "server countdown");
  const start = await until(() => host.received.find(message => message.type === "game:start"), "authoritative game start");
  assert.equal(start.tick, 0);
  assert.equal(start.matchTimeMs, 0);
  const initial = start.payload as unknown as GameStartPayload;
  assert.equal(initial.map.columns, 11);
  assert.equal(initial.map.rows, 11);
  assert.equal(initial.map.settingId, map);
  assert.equal(new Set(Object.values(initial.state.players).map(player => player.characterId)).size, 2);
  await host.page.locator(".arena-screen-wrapper").waitFor({ timeout: 5000 });
  assert.equal(await host.page.evaluate<string>("location.pathname + location.search"), "/");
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
  await host.page.locator(".replay-play-btn").click();
  const replayClock = host.page.locator(".replay-overlay .clock-digits");
  await until(async () => (await replayClock.textContent()) !== "05:00" ? true : undefined, "offline replay clock advances");
  await host.page.locator(".replay-play-btn").click();
  await host.page.locator(".replay-restart-btn").click();
  await until(async () => (await replayClock.textContent()) === "05:00" ? true : undefined, "restart restores the initial clock");
  await host.page.locator(".replay-back-btn").click();
  await guest.page.getByRole("button", { name: "Leave Match", exact: true }).click();
  await guest.page.locator("#nickname-input").waitFor();
  await until(() => guest.sockets.size === 0 ? true : undefined, "results Leave closes the old socket");
  assert.equal(await guest.page.locator("#nickname-input").inputValue(), "Qasim");
  assert.equal(guest.connectionCount, 1, "no automatic socket replacement after results Leave");
  await guest.page.getByRole("button", { name: "Connect", exact: true }).click();
  await until(() => guest.sockets.size === 1 && guest.connectionCount === 2 ? true : undefined, "new socket opens on explicit Connect");
  await guest.page.getByRole("button", { name: "Quick Play (Matchmaking)", exact: true }).click();
  await guest.page.locator(".pollos-world").waitFor();
  assert.equal(await guest.page.locator(".pollos-tile").count(), 200);
  await host.page.getByRole("button", { name: "Play Again", exact: true }).click();
  await host.page.locator(".pollos-world").waitFor();
  const rematch = await host.page.locator(".room-code-value").textContent();
  assert.ok(rematch && rematch !== code);
  assert.equal(host.connectionCount, 1, "rematch retains the healthy original socket");
  assert.deepEqual(errors, []);
  console.log(`${engine} ${browser.version()} ${map}: Classic keyboard entry, admission, host controls, lobby movement/chat, distinct assigned characters, countdown, arena, replay, results Leave/rejoin, rematch and fullscreen lobby passed.`);
} finally {
  await Promise.all(contexts.map(context => context.close()));
  await browser.close();
}
