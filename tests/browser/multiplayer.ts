// Optional real-browser acceptance script. Requires an independently available
// Playwright installation/browsers; it adds no project dependency. Never counted
// as passed when that environment is absent. Start the real app first.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { parseCommonMessage, type CommonMessage } from "../../src/shared/protocol/common.js";

interface Locator {
  fill(value: string): Promise<void>; click(): Promise<void>; textContent(): Promise<string | null>;
  inputValue(): Promise<string>; isDisabled(): Promise<boolean>; count(): Promise<number>;
}
interface Page {
  goto(url: string): Promise<unknown>;
  locator(selector: string): Locator;
  getByRole(role: string, options: { name: string; exact?: boolean }): Locator;
  on(event: "websocket", callback: (socket: { on(event: "framereceived" | "framesent", callback: (event: { payload: string | Buffer }) => void): void }) => void): void;
  screenshot(options: { path: string; fullPage: boolean }): Promise<unknown>;
  keyboard: { down(key: string): Promise<void>; up(key: string): Promise<void> };
  reload(): Promise<unknown>;
}
interface Browser {
  newContext(): Promise<{ newPage(): Promise<Page>; close(): Promise<void> }>;
  close(): Promise<void>; version(): string;
}
interface Automation { chromium: { launch(options?: { channel: string }): Promise<Browser> }; firefox: { launch(): Promise<Browser> } }

async function until<T>(read: () => T | undefined, label: string): Promise<T> {
  const deadline = performance.now() + 8000;
  while (performance.now() < deadline) {
    const result = read(); if (result !== undefined) return result;
    await new Promise(resolve => setTimeout(resolve, 20));
  }
  throw new Error(`Timed out: ${label}`);
}
const moduleName = process.env.BROWSER_AUTOMATION_MODULE ?? "playwright";
let automation: Automation;
try { automation = await import(moduleName) as Automation; }
catch { throw new Error("Browser checks unavailable: provide Playwright via BROWSER_AUTOMATION_MODULE (absolute ESM module path or installed package), with Chromium/Firefox installed. No browser checks passed."); }
const choice = process.argv.find(arg => arg.startsWith("--browser="))?.split("=")[1] ?? "chromium";
if (!["chromium", "chrome", "firefox"].includes(choice)) throw new Error("Use --browser=chromium, chrome, or firefox");
const browser = choice === "firefox" ? await automation.firefox.launch() : await automation.chromium.launch(choice === "chrome" ? { channel: "chrome" } : undefined);
const contexts: { close(): Promise<void> }[] = [];
const origin = process.env.BROWSER_TEST_ORIGIN ?? "http://127.0.0.1:3000/";
type Client = { page: Page; received: CommonMessage[]; sent: CommonMessage[] };
const clients: Client[] = [];
try {
  for (let i = 0; i < 5; i++) {
    const context = await browser.newContext(); contexts.push(context);
    const page = await context.newPage();
    const received: CommonMessage[] = []; const sent: CommonMessage[] = [];
    page.on("websocket", socket => {
      for (const [event, messages] of [["framereceived", received], ["framesent", sent]] as const)
        socket.on(event, frame => { const parsed = parseCommonMessage(frame.payload.toString()); if (parsed.ok) { messages.push(parsed.message); if (messages.length > 3000) messages.shift(); } });
    });
    clients.push({ page, received, sent });
    await page.goto(origin);
    await until(() => received.find(m => m.type === "player:connected"), "connection assignment");
    await page.locator("#nickname").fill(`Browser ${i + 1}`);
  }
  const join = async (index: number) => {
    const client = clients[index]!;
    await client.page.getByRole("button", { name: "Quick play", exact: true }).click();
    await until(() => client.received.find(m => m.type === "player:joined"), "admission");
  };
  // Do slower input/chat checks with two players, before the fourth admission
  // starts the ten-second countdown. Browser creation itself consumes no seats.
  await join(0); await join(1);
  const first = clients[0]!; const fifth = clients[4]!;
  const room = first.received.find(m => m.type === "player:joined")!.roomId;
  const code = (await first.page.locator("#lobby-code").textContent())!;
  assert.match(code, /^[A-HJ-NP-Z]{6}$/);
  const chat = "مرحبا <b>room isolation</b>";
  await first.page.locator("#chat-input").fill(chat);
  await first.page.getByRole("button", { name: "Send", exact: true }).click();
  for (const client of clients.slice(0, 2)) {
    await until(() => client.received.find(m => m.type === "chat:message" && m.payload.text === chat), "shared room chat");
    assert.equal(await client.page.locator(".chat-text").textContent(), chat);
    assert.equal(await client.page.locator(".chat-text b").count(), 0);
  }
  assert.equal(fifth.received.some(m => m.type === "chat:message" && m.payload.text === chat), false);
  const guest = clients[1]!;
  await guest.page.locator("#lobby-scene").click();
  await guest.page.keyboard.down("ArrowRight");
  await until(() => guest.sent.find(m => m.type === "lobby:move" && m.payload.direction === "right"), "walking intention");
  await guest.page.keyboard.up("ArrowRight");
  await until(() => guest.sent.find(m => m.type === "lobby:move" && m.payload.direction === "none"), "walking stop");
  const sentBeforeChat = guest.sent.length;
  await guest.page.locator("#chat-input").fill("Typing W does not move");
  await guest.page.keyboard.down("KeyW"); await guest.page.keyboard.up("KeyW");
  assert.equal(guest.sent.slice(sentBeforeChat).some(m => m.type === "lobby:move" && m.payload.direction !== "none"), false);
  await join(2); await join(3); await join(4);
  for (const client of clients.slice(0, 4)) {
    await until(() => client.received.find(m => m.type === "room:update" && m.payload.players instanceof Array && m.payload.players.length === 4), "four-player roster");
    assert.equal(client.received.find(m => m.type === "player:joined")!.roomId, room);
    assert.equal(await client.page.locator(".chat-text").textContent(), chat);
  }
  assert.notEqual(fifth.received.find(m => m.type === "player:joined")!.roomId, room);
  await fifth.page.getByRole("button", { name: "Leave lobby", exact: true }).click();
  const identities = fifth.received.filter(m => m.type === "player:connected").length;
  await fifth.page.getByRole("button", { name: "Connect", exact: true }).click();
  await until(() => fifth.received.filter(m => m.type === "player:connected").length > identities ? true : undefined, "manual new connection");
  await fifth.page.locator("#room-code").fill(code);
  await fifth.page.getByRole("button", { name: "Join by code", exact: true }).click();
  await until(() => fifth.received.find(m => m.type === "system:error" && m.payload.code === "ROOM_FULL"), "explicit full-room failure");
  assert.equal(await fifth.page.locator("#nickname").inputValue(), "Browser 5");
  assert.equal(await fifth.page.locator("#room-code").inputValue(), code);
  await mkdir("test-results", { recursive: true });
  await first.page.screenshot({ path: `test-results/lobby-${choice}.png`, fullPage: true });
  console.log(JSON.stringify({ browser: choice, version: browser.version(), clients: 5, connection: "real same-machine HTTP/WebSocket", checks: 8, passed: 8, failed: 0 }));
} finally {
  await Promise.all(contexts.map(context => context.close()));
  await browser.close();
}
