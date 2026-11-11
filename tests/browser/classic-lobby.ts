// Run against the development server with an independently installed Playwright.
import assert from "node:assert/strict";
import { isAbsolute } from "node:path";
import { pathToFileURL } from "node:url";
import { parseCommonMessage, type CommonMessage } from "../../src/shared/protocol/common.js";
import { readGameStart } from "../../src/shared/protocol/game.js";

interface Locator {
  fill(value: string): Promise<void>;
  click(): Promise<void>;
  textContent(): Promise<string | null>;
  waitFor(options?: { timeout?: number }): Promise<void>;
  count(): Promise<number>;
}
interface Page {
  goto(url: string): Promise<unknown>;
  locator(selector: string): Locator;
  getByRole(role: string, options: { name: string; exact?: boolean }): Locator;
  evaluate<T>(source: string): Promise<T>;
  on(event: "pageerror", callback: (error: Error) => void): void;
  on(event: "websocket", callback: (socket: { on(event: "framereceived", callback: (frame: { payload: string | Buffer }) => void): void }) => void): void;
}
interface Context { newPage(): Promise<Page>; close(): Promise<void> }
interface Browser { newContext(): Promise<Context>; close(): Promise<void> }
interface Automation { chromium: { launch(): Promise<Browser> } }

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
const browser = await automation.chromium.launch();
const contexts: Context[] = [];
const errors: string[] = [];
const origin = process.env.BROWSER_TEST_ORIGIN ?? "http://127.0.0.1:5173/";
async function client(nickname: string) {
  const context = await browser.newContext();
  contexts.push(context);
  const page = await context.newPage();
  const received: CommonMessage[] = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("websocket", socket => socket.on("framereceived", frame => {
    const parsed = parseCommonMessage(frame.payload.toString());
    if (parsed.ok) received.push(parsed.message);
  }));
  await page.goto(new URL("?client=lobby", origin).href);
  await page.locator("#nickname").fill(nickname);
  return { page, received };
}
try {
  const host = await client("Bader");
  await host.page.getByRole("button", { name: "Create lobby", exact: true }).click();
  await host.page.locator("#lobby-code").waitFor();
  const code = await host.page.locator("#lobby-code").textContent();
  assert.ok(code);
  await host.page.locator("#lobby-map-size-11").click();
  await host.page.locator("#lobby-map-desert_rv").click();
  await until(() => host.received.findLast(message => message.type === "room:update")?.payload.mapSize === 11
    && host.received.findLast(message => message.type === "room:update")?.payload.mapId === "desert_rv" ? true : undefined, "host map selection");

  const guest = await client("Qasim");
  await guest.page.locator("#room-code").fill(code);
  await guest.page.getByRole("button", { name: "Join by code", exact: true }).click();
  await guest.page.locator("#lobby-code").waitFor();
  assert.equal(await guest.page.locator("#lobby-code").textContent(), code);
  const start = await until(() => host.received.map(readGameStart).find(Boolean), "authoritative game start");
  assert.equal(start.payload.map.columns, 11);
  assert.equal(start.payload.map.rows, 11);
  assert.equal(start.payload.map.settingId, "desert_rv");
  await host.page.locator(".arena-screen-wrapper").waitFor({ timeout: 5000 });
  assert.equal(await host.page.evaluate<string>("location.pathname + location.search"), "/");
  assert.equal(await host.page.locator(".map-pieces-desert_rv").count(), 1);
  assert.equal(await host.page.locator(".floor-layer .tile").count(), 121);
  assert.deepEqual(errors, []);
  console.log("Classic lobby map selection and asset-backed arena transition passed.");
} finally {
  await Promise.all(contexts.map(context => context.close()));
  await browser.close();
}
