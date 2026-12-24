// Optional real-browser acceptance script. Requires an independently available
// Playwright installation/browsers; it adds no project dependency. Never counted
// as passed when that environment is absent. Start the real app first.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { isAbsolute } from "node:path";
import { pathToFileURL } from "node:url";
import { parseCommonMessage, type CommonMessage } from "../../src/shared/protocol/common.js";

interface Locator {
  fill(value: string): Promise<void>; press(key: string): Promise<void>; click(): Promise<void>; textContent(): Promise<string | null>;
  inputValue(): Promise<string>; count(): Promise<number>;
  waitFor(options?: { timeout: number }): Promise<void>;
}
interface Page {
  goto(url: string): Promise<unknown>;
  bringToFront(): Promise<void>;
  locator(selector: string): Locator;
  getByRole(role: string, options: { name: string; exact?: boolean }): Locator;
  on(event: "websocket", callback: (socket: { on(event: "framereceived" | "framesent", callback: (event: { payload: string | Buffer }) => void): void }) => void): void;
  on(event: "pageerror", callback: (error: Error) => void): void;
  screenshot(options: { path: string; fullPage: boolean }): Promise<unknown>;
  waitForFunction(source: string): Promise<unknown>;
  keyboard: { down(key: string): Promise<void>; up(key: string): Promise<void> };
}
interface Browser {
  newContext(): Promise<{ newPage(): Promise<Page>; close(): Promise<void> }>;
  close(): Promise<void>; version(): string;
}
interface Automation { chromium: { launch(options?: { channel: string }): Promise<Browser> }; firefox: { launch(options?: { executablePath: string }): Promise<Browser> } }

async function until<T>(read: () => T | undefined, label: string, timeoutMs = 8000): Promise<T> {
  const deadline = performance.now() + timeoutMs;
  while (performance.now() < deadline) {
    const result = read(); if (result !== undefined) return result;
    await new Promise(resolve => setTimeout(resolve, 20));
  }
  throw new Error(`Timed out: ${label}`);
}
const moduleName = process.env.BROWSER_AUTOMATION_MODULE ?? "playwright";
let automation: Automation;
try { automation = await import(isAbsolute(moduleName) ? pathToFileURL(moduleName).href : moduleName) as Automation; }
catch { throw new Error("Browser checks unavailable: provide Playwright via BROWSER_AUTOMATION_MODULE (absolute ESM module path or installed package), with Chromium/Firefox installed. No browser checks passed."); }
const choice = process.argv.find(arg => arg.startsWith("--browser="))?.split("=")[1] ?? "chromium";
if (!["chromium", "chrome", "firefox"].includes(choice)) throw new Error("Use --browser=chromium, chrome, or firefox");
const firefoxPath = process.env.FIREFOX_EXECUTABLE;
const browser = choice === "firefox"
  ? await automation.firefox.launch(firefoxPath ? { executablePath: firefoxPath } : undefined)
  : await automation.chromium.launch(choice === "chrome" ? { channel: "chrome" } : undefined);
const contexts: { close(): Promise<void> }[] = [];
const origin = process.env.BROWSER_TEST_ORIGIN ?? "http://127.0.0.1:3000/";
type Client = { page: Page; received: CommonMessage[]; sent: CommonMessage[]; roomId?: string };
const clients: Client[] = [];
const browserErrors: string[] = [];
try {
  for (let i = 0; i < 5; i++) {
    const context = await browser.newContext(); contexts.push(context);
    const page = await context.newPage();
    page.on("pageerror", error => browserErrors.push(error.message));
    const received: CommonMessage[] = []; const sent: CommonMessage[] = [];
    page.on("websocket", socket => {
      for (const [event, messages] of [["framereceived", received], ["framesent", sent]] as const)
        socket.on(event, frame => { const parsed = parseCommonMessage(frame.payload.toString()); if (parsed.ok) { messages.push(parsed.message); if (messages.length > 3000) messages.shift(); } });
    });
    clients.push({ page, received, sent });
    await page.goto(new URL("/", origin).href);
    await page.locator(".status-dot.connected").waitFor();
    await page.locator("#nickname-input").fill(`Browser ${i + 1}`);
  }
  let isolatedCode: string | null = null;
  const admit = async (index: number) => {
    const client = clients[index]!;
    // Keep acceptance clients out of rooms already open in a developer's browser.
    if (index === 0 || index === 4) {
      await client.page.getByRole("button", { name: "Create Lobby", exact: true }).click();
      await client.page.locator("#mode-card-classic").click();
    } else {
      assert.ok(isolatedCode);
      await client.page.locator("#room-code-input").fill(isolatedCode);
      await client.page.getByRole("button", { name: "Join Code", exact: true }).click();
    }
    const room = await until(() => client.received.find(m => m.type === "room:update"), "admission");
    assert.equal(typeof room.roomId, "string");
    client.roomId = room.roomId as string;
    if (index === 0) {
      isolatedCode = await client.page.locator(".room-code-value").textContent();
    }
  };
  // Join an independent room before testing that the first room's chat stays local.
  await admit(0);
  await admit(4);
  await admit(1);
  const first = clients[0]!; const fifth = clients[4]!;
  assert.notEqual(fifth.roomId, first.roomId);
  const code = (await first.page.locator(".room-code-value").textContent())!;
  assert.match(code, /^[A-HJ-NP-Z]{6}$/);
  const chat = "مرحبا <b>room isolation</b>";
  await first.page.bringToFront();
  await first.page.locator("#lobby-world").press("KeyT");
  await first.page.waitForFunction("document.activeElement?.id === 'room-chat-input'");
  const composer = first.page.locator("#room-chat-input");
  await composer.fill(chat);
  assert.equal(await composer.inputValue(), chat);
  await composer.press("Enter");
  // Firefox's Playwright frame observer reports UTF-8 bytes as Latin-1.
  // Assert routing on the wire and check the original Unicode in the recipient's DOM.
  await until(() => first.sent.find(m => m.type === "chat:send" && m.roomId === first.roomId), "chat request");
  for (const client of clients.slice(0, 2)) {
    await until(() => client.received.find(m => m.type === "chat:message" && m.roomId === first.roomId), "shared room chat");
  }
  const guest = clients[1]!;
  assert.equal(await guest.page.locator(".room-chat-preview .room-chat-text").textContent(), chat);
  assert.equal(await guest.page.locator(".room-chat-preview .room-chat-text b").count(), 0);
  assert.equal(fifth.received.some(m => m.type === "chat:message"), false);
  await guest.page.bringToFront();
  await guest.page.locator("#lobby-world").click();
  await guest.page.keyboard.down("ArrowRight");
  await until(() => guest.sent.find(m => m.type === "lobby:move" && m.payload.direction === "right"), "walking intention");
  await guest.page.keyboard.up("ArrowRight");
  await until(() => guest.sent.find(m => m.type === "lobby:move" && m.payload.direction === "none"), "walking stop");
  const sentBeforeChat = guest.sent.length;
  await guest.page.getByRole("button", { name: "Open chat", exact: true }).click();
  await guest.page.locator("#room-chat-input").fill("Typing W does not move");
  await guest.page.keyboard.down("KeyW"); await guest.page.keyboard.up("KeyW");
  assert.equal(guest.sent.slice(sentBeforeChat).some(m => m.type === "lobby:move" && m.payload.direction !== "none"), false);
  await admit(2); await admit(3);
  for (const client of clients.slice(0, 4)) {
    await until(() => client.received.find(m => m.type === "room:update" && m.payload.playerCount === 4), "four-player roster");
    assert.equal(client.roomId, first.roomId);
  }
  await fifth.page.getByRole("button", { name: "Settings", exact: true }).click();
  await fifth.page.getByRole("button", { name: "Leave Lobby", exact: true }).click();
  await fifth.page.locator("#room-code-input").fill(code);
  await fifth.page.getByRole("button", { name: "Join Code", exact: true }).click();
  await until(() => fifth.received.find(m => m.type === "request:result" && m.payload.code === "ROOM_FULL"), "explicit full-room failure");
  assert.equal(await fifth.page.locator("#nickname-input").inputValue(), "Browser 5");
  assert.equal(await fifth.page.locator("#room-code-input").inputValue(), code);
  await mkdir("test-results", { recursive: true });
  await first.page.screenshot({ path: `test-results/lobby-${choice}.png`, fullPage: true });
  await first.page.locator("#match-arena").waitFor({ timeout: 30000 });
  // The arena shell can appear a few frames before the first snapshot fills it.
  await first.page.waitForFunction("document.querySelectorAll('#match-arena .entity-layer .player').length === 4");
  await first.page.screenshot({ path: `test-results/movement-${choice}.png`, fullPage: true });
  // In particular, the final-three-second sampler must cancel cleanly as all
  // four scene scopes are retired. Native rAF cancellation needs a Window call.
  assert.deepEqual(browserErrors, []);
  console.log(JSON.stringify({ browser: choice, version: browser.version(), clients: 5, connection: "real same-machine HTTP/WebSocket", checks: "private room admission, chat isolation and previews, lobby movement and chat input scope, four-player roster and arena, fifth-player rejection" }));
} finally {
  await Promise.all(contexts.map(context => context.close()));
  await browser.close();
}
