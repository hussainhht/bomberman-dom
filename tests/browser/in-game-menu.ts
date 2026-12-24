import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { isAbsolute, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import { createApplication } from "../../src/server/application.js";
import type { GameEndPayload, GameUpdatePayload } from "../../src/client/arena/match-consumer.js";
import type { PlayerSettings } from "../../src/client/input/settings.js";
import type { MatchPauseState, PauseStateMessage } from "../../src/shared/protocol/pause.js";
import type { CommonMessage } from "../../src/shared/protocol/common.js";

type RoleOptions = { name: string | RegExp; exact?: boolean };
interface BrowserElement {
  evaluate<T, A>(callback: (node: object, argument: A) => T, argument: A): Promise<T>;
}
interface Locator {
  fill(value: string): Promise<void>;
  click(): Promise<void>;
  count(): Promise<number>;
  first(): Locator;
  focus(): Promise<void>;
  check(): Promise<void>;
  uncheck(): Promise<void>;
  isVisible(): Promise<boolean>;
  isEnabled(): Promise<boolean>;
  elementHandle(): Promise<BrowserElement>;
  evaluate<T>(callback: (node: object) => T): Promise<T>;
  textContent(): Promise<string | null>;
  innerText(): Promise<string>;
  getByRole(role: string, options: RoleOptions): Locator;
  getByText(text: string | RegExp): Locator;
  press(key: string): Promise<void>;
  pressSequentially(text: string): Promise<void>;
  waitFor(options?: { timeout?: number; state?: "visible" | "hidden" | "attached" | "detached" }): Promise<void>;
}
interface Socket {
  url(): string;
  on(event: "close", callback: () => void): void;
  on(event: "framesent" | "framereceived", callback: (frame: { payload: string | Buffer }) => void): void;
}
interface Page {
  setDefaultTimeout(timeout: number): void;
  on(event: "pageerror", callback: (error: Error) => void): void;
  on(event: "websocket", callback: (socket: Socket) => void): void;
  locator(selector: string): Locator;
  getByRole(role: string, options: RoleOptions): Locator;
  url(): string;
  goto(url: string): Promise<unknown>;
  reload(): Promise<unknown>;
  close(): Promise<void>;
  bringToFront(): Promise<void>;
  screenshot(options: { path: string }): Promise<unknown>;
  evaluate<T>(source: string): Promise<T>;
  evaluate<T>(callback: () => T): Promise<T>;
  evaluate<T, A>(callback: (argument: A) => T, argument: A): Promise<T>;
  keyboard: { press(key: string): Promise<void>; down(key: string): Promise<void>; up(key: string): Promise<void> };
}
interface BrowserContext {
  newPage(): Promise<Page>;
  setOffline(offline: boolean): Promise<void>;
  newCDPSession(page: Page): Promise<{ send(method: string, options: Record<string, unknown>): Promise<unknown> }>;
}
interface Browser {
  newContext(options: { viewport: { width: number; height: number } }): Promise<BrowserContext>;
  close(): Promise<void>;
  version(): string;
}
interface BrowserEngine {
  launch(options?: { executablePath: string }): Promise<Browser>;
}
interface Client {
  name: string;
  page: Page;
  context: BrowserContext;
  sent: CommonMessage[];
  received: CommonMessage[];
  sockets: number;
  connectionsClosed: number;
}

// Only the callbacks serialized into Playwright use these browser globals.
declare const document: { activeElement: object | null; querySelector(selector: string): object | null };
declare const window: { menuFrameIntervals: number[] | null };
declare const localStorage: { getItem(key: string): string | null };

const engine = process.argv[2] ?? "chromium";
const count = Number(process.argv[3] ?? 4);
assert.ok(engine === "chromium" || engine === "firefox");
assert.ok([2, 3, 4].includes(count));
const modulePath = process.env.BROWSER_AUTOMATION_MODULE ?? "playwright";
const automation = await import(isAbsolute(modulePath) ? pathToFileURL(modulePath).href : modulePath) as Record<typeof engine, BrowserEngine>;
const executablePath = engine === "firefox" ? process.env.FIREFOX_EXECUTABLE : process.env.CHROME_EXECUTABLE;
const output = resolve(`test-results/in-game-menu/${engine}-${count}`);
await mkdir(output, { recursive: true });

const app = await createApplication({ frontendDir: resolve(process.env.ARENA_TEST_DIST ?? "dist"), enableOrchestrator: true,
  orchestratorOptions: { lobbyWaitMs: 0, countdownDurationMs: 1500, pauseVoteDurationMs: 3000,
    pauseRequestCooldownMs: 1500, maxPauseDurationMs: 6200 } });
let browser: Browser | undefined;
let stage = "startup";
const errors: string[] = [];

async function until<T>(condition: () => T | Promise<T>, description: string, timeout = 10000): Promise<NonNullable<T>> {
  const deadline = performance.now() + timeout;
  while (performance.now() < deadline) {
    const result = await condition();
    if (result) return result;
    await delay(25);
  }
  throw new Error(`Timed out waiting for ${description}`);
}

const board = (page: Page) => page.locator("#match-arena");
const menu = (page: Page) => page.locator("#arena-menu-panel");
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const accept = (page: Page) => page.getByRole("button", { name: /^Accept\b/ });
const latest = (client: Client, ...types: string[]) => client.received.findLast(message => types.includes(message.type));
const pause = (client: Client) => latest(client, "game:pause-state") as PauseStateMessage | undefined;
const phase = (client: Client) => pause(client)?.payload.pause.phase;
const update = (client: Client) => {
  const frame = latest(client, "game:start", "game:update", "game:end");
  assert.ok(frame && typeof frame.matchTimeMs === "number", "received a gameplay snapshot");
  return frame as CommonMessage & { matchTimeMs: number; payload: GameUpdatePayload };
};
const combatCount = (client: Client, type: string) => client.sent.filter(message => message.type === type).length;
const press = (page: Page, key: string) => page.keyboard.press(key);

try {
  const { port } = await app.listen({ host: "127.0.0.1", port: 0 });
  const origin = `http://127.0.0.1:${port}`;
  browser = await automation[engine].launch(executablePath ? { executablePath } : undefined);
  const clients: Client[] = [];
  for (const name of ["Walter", "Jesse", "Hank", "Gus"].slice(0, count)) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    const client: Client = { name, context, page, sent: [], received: [], sockets: 0, connectionsClosed: 0 };
    clients.push(client);
    page.on("pageerror", error => errors.push(`${stage} (${name}): ${error.stack ?? error.message}`));
    page.on("websocket", socket => {
      if (!socket.url().endsWith("/ws")) return;
      client.sockets++;
      socket.on("close", () => client.connectionsClosed++);
      socket.on("framesent", ({ payload }) => client.sent.push(JSON.parse(payload.toString())));
      socket.on("framereceived", ({ payload }) => client.received.push(JSON.parse(payload.toString())));
    });
    if (engine === "chromium") {
      const session = await context.newCDPSession(page);
      await session.send("Emulation.setFocusEmulationEnabled", { enabled: true });
    }
    await page.goto(origin);
    await page.locator("#nickname-input").fill(name);
  }
  const [host, responder] = clients;
  assert.ok(host && responder);
  const page = host.page;
  await button(page, "Create Lobby").click();
  await page.locator("#mode-card-classic").click();
  const code = await page.locator(".room-code-value").textContent();
  assert.ok(code);
  await Promise.all(clients.slice(1).map(async ({ page: guest }) => {
    await guest.locator("#room-code-input").fill(code);
    await button(guest, "Join Code").click();
  }));
  await Promise.all(clients.map(client => board(client.page).waitFor()));
  assert.equal(Object.keys(update(host).payload.state.players).length, count);
  stage = "menu, fresh movement, and confirm cancellation";
  await page.bringToFront();
  await board(page).focus();
  const originalBoard = await board(page).elementHandle();
  const initialClock = update(host).matchTimeMs;
  const initialMoves = combatCount(host, "player:move");
  await page.keyboard.down("w");
  await until(() => combatCount(host, "player:move") > initialMoves, "movement before menu");
  await page.keyboard.down("Escape");
  await menu(page).waitFor();
  await page.keyboard.down("Escape");
  await page.keyboard.up("Escape");
  assert.equal(await menu(page).isVisible(), true, "repeated Escape leaves the menu open");
  await until(() => host.sent.findLast(message => message.type === "player:move")?.payload.direction === "none", "stop intent");
  const moves = combatCount(host, "player:move");
  const bombs = combatCount(host, "player:bomb");
  await press(page, "Space");
  assert.equal(combatCount(host, "player:bomb"), bombs);
  assert.equal(await menu(page).isVisible(), true);
  await button(page, "Leave Match").click();
  await button(page, "Cancel").waitFor();
  await press(page, "Escape");
  await button(page, "Resume Game").waitFor();
  await press(page, "Escape");
  await menu(page).waitFor({ state: "hidden" });
  await page.keyboard.down("w");
  await delay(150);
  assert.equal(combatCount(host, "player:move"), moves, "held repeat stays suppressed");
  await page.keyboard.up("w");
  await press(page, "w");
  await until(() => combatCount(host, "player:move") > moves, "fresh movement after menu");
  assert.ok(update(host).matchTimeMs > initialClock);
  assert.equal(await originalBoard.evaluate((node, selector) => node === document.querySelector(selector), "#match-arena"), true);
  assert.match(page.url().slice(origin.length), /^\/match\/[A-Z]{6}$/, "the address names the match, so a refresh returns to it");
  assert.equal(host.sockets, 1);
  assert.equal(host.connectionsClosed, 0);

  stage = "chat, conflict, rebinding, and settings validation";
  await press(page, "t");
  const chat = page.locator("#room-chat-input");
  await chat.waitFor();
  await chat.pressSequentially("wasd ");
  assert.equal(combatCount(host, "player:bomb"), bombs);
  await press(page, "Escape");
  await chat.waitFor({ state: "hidden" });
  assert.equal(await menu(page).isVisible(), false);
  await press(page, "Escape");
  await button(page, "Settings").click();
  await page.getByRole("button", { name: /^Open Chat,.*T$/i }).click();
  await press(page, "w");
  await until(() => menu(page).getByText(/already (?:used|assigned|bound)/i).count(), "key conflict feedback");
  await press(page, "Escape");
  await page.getByRole("button", { name: /^Open Chat,.*T$/i }).click();
  await press(page, "y");
  if (count === 2) {
    const checkbox = (name: string) => menu(page).getByRole("checkbox", { name, exact: true });
    const fps = page.locator(".arena-fps");
    const preview = page.locator(".room-chat-preview");
    const reduced = page.locator(".arena-screen-wrapper[data-reduced-motion='true']");
    const hints = page.locator(".arena-stage-controls .arena-key-explanation").first();
    await checkbox("Show FPS").check();
    await checkbox("Reduced Motion").check();
    await checkbox("Show Gameplay Hints").uncheck();
    await checkbox("Chat HUD Visibility").uncheck();
    await until(async () => /^\d+ FPS$/.test(await fps.innerText()), "live FPS display");
    await reduced.waitFor();
    await preview.waitFor({ state: "detached" });
    await press(page, "Escape");
    await button(page, "Resume Game").click();
    await page.locator(".arena-menu-shortcut").waitFor();
    await hints.waitFor({ state: "detached" });
    await press(page, "Escape");
    await button(page, "Settings").click();
    await checkbox("Show FPS").uncheck();
    await checkbox("Reduced Motion").uncheck();
    await checkbox("Show Gameplay Hints").check();
    await checkbox("Chat HUD Visibility").check();
    await fps.waitFor({ state: "detached" });
    await reduced.waitFor({ state: "detached" });
    await preview.waitFor({ state: "attached" });
  }
  const settingsKey = "bombing-bad:player-settings";
  const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key) ?? "null") as { settings: PlayerSettings }, settingsKey);
  assert.deepEqual(saved.settings.bindings.chat, ["KeyY"]);
  const refresh = await host.context.newPage();
  await refresh.goto(origin);
  await refresh.reload();
  assert.deepEqual(await refresh.evaluate(key => JSON.parse(localStorage.getItem(key) ?? "null"), settingsKey), saved);
  await refresh.close();
  await page.bringToFront();
  await press(page, "Escape");
  await button(page, "Help").click();
  await menu(page).getByRole("heading", { name: "Help", exact: true }).waitFor();
  await menu(page).getByRole("tab", { name: "Controls", exact: true }).click();
  await until(async () => /chat[\s\S]*\bY\b/i.test(await menu(page).innerText()), "Help shows the rebound chat key");
  await press(page, "Escape");
  await button(page, "Resume Game").click();
  await until(() => board(page).evaluate(node => document.activeElement === node), "arena focus restored after Resume Game");
  await press(page, "y");
  await chat.waitFor();
  await press(page, "Escape");
  await chat.waitFor({ state: "hidden" });

  const requestPause = async () => {
    await page.bringToFront();
    if (!await menu(page).isVisible()) await press(page, "Escape");
    await button(page, "Request Pause").click();
    await until(() => clients.every(client => phase(client) === "voting"), "authoritative vote for every client");
  };
  const waitRunning = (reason: Extract<MatchPauseState, { phase: "running" }>["reason"]) => until(() => clients.every(client => {
    const state = pause(client)?.payload.pause;
    return state?.phase === "running" && state.reason === reason;
  }), `running after ${reason}`);

  stage = "declined and expired votes";
  await requestPause();
  await responder.page.getByRole("button", { name: /^Decline\b/ }).click();
  await waitRunning("declined");
  await delay(1500);
  await requestPause();
  const votingTime = update(host).matchTimeMs;
  await waitRunning("expired");
  assert.ok(update(host).matchTimeMs > votingTime + 1200, "combat runs during vote");

  stage = "live bomb, unanimous pause, chat, synchronized manual resume";
  await page.bringToFront();
  if (await menu(page).isVisible()) await press(page, "Escape");
  await menu(page).waitFor({ state: "hidden" });
  await board(page).focus();
  await until(() => board(page).evaluate(node => document.activeElement === node), "live arena focus");
  await press(page, "Space");
  await until(() => combatCount(host, "player:bomb") > bombs, "fresh bomb intention");
  await until(() => Object.keys(update(host).payload.state.bombs ?? {}).length, "live bomb");
  await requestPause();
  await Promise.all(clients.slice(1).map(({ page: guest }) => accept(guest).click()));
  await until(() => clients.every(client => phase(client) === "paused"), "unanimous pause");
  await button(page, "Resume Match").waitFor();
  const frozen = pause(host);
  assert.ok(frozen);
  const pausedClock = await page.locator(".match-time-digits").innerText();
  const frozenSnapshot = update(host);
  assert.ok(Object.keys(frozenSnapshot.payload.state.bombs ?? {}).length);
  await press(page, "y");
  await chat.fill("Pause chat works");
  await chat.press("Enter");
  await until(() => responder.page.locator(".room-chat-preview").getByText("Pause chat works").count(), "pause chat delivered");
  await delay(1100);
  assert.equal(update(host).matchTimeMs, frozenSnapshot.matchTimeMs);
  assert.equal(await page.locator(".match-time-digits").innerText(), pausedClock);
  await page.screenshot({ path: resolve(output, "paused.png") });
  await button(responder.page, "Resume Match").click();
  await until(() => clients.every(client => phase(client) === "resuming"), "resume countdown for every client");
  const countdown = pause(host);
  assert.ok(countdown && countdown.payload.pause.phase === "resuming");
  for (const client of clients) assert.deepEqual(pause(client)?.payload, countdown.payload);
  assert.ok(Math.abs(countdown.payload.pause.deadlineMs - countdown.serverTimeMs - 3000) < 0.1);
  assert.equal(countdown.matchTimeMs, frozen.matchTimeMs);
  await waitRunning("resumed");
  await until(() => update(host).matchTimeMs > frozen.matchTimeMs, "first fresh step");
  assert.ok(update(host).matchTimeMs - frozen.matchTimeMs < 250, "no simulation debt on resume");

  stage = "automatic resume and frame intervals with combat, chat, and menu";
  await page.bringToFront();
  // Keep the serialized probe independent of tsx's function-name helpers.
  await page.evaluate(`(() => {
    window.menuFrameIntervals = [];
    const sample = previous => requestAnimationFrame(now => {
      if (window.menuFrameIntervals === null) return;
      window.menuFrameIntervals.push(now - previous);
      sample(now);
    });
    requestAnimationFrame(sample);
  })()`);
  await until(() => Object.keys(update(host).payload.state.flames ?? {}).length, "post-resume live explosion");
  await requestPause();
  await Promise.all(clients.slice(1).map(({ page: guest }) => accept(guest).click()));
  await until(() => clients.every(client => phase(client) === "paused"), "second pause");
  await press(page, "y");
  await chat.fill("Automatic resume test");
  await chat.press("Enter");
  await until(() => clients.every(client => phase(client) === "resuming"), "maximum pause auto-resume");
  await waitRunning("resumed");
  const intervals = await page.evaluate(() => {
    const intervals = window.menuFrameIntervals;
    window.menuFrameIntervals = null;
    return intervals;
  });
  assert.ok(intervals?.length);

  stage = "reset bindings, leave confirmation, finish, and offline replay";
  if (!await menu(page).isVisible()) await press(page, "Escape");
  await button(page, "Settings").click();
  await button(page, "Reset to Defaults").click();
  await page.getByRole("button", { name: /^Open Chat,.*T$/i }).waitFor();
  await press(page, "Escape");
  await requestPause();
  await Promise.all(clients.slice(1).map(({ page: guest }) => accept(guest).click()));
  await until(() => clients.every(client => phase(client) === "paused"), "pause before departure");
  const departurePause = pause(host);
  assert.ok(departurePause);
  for (const { page: guest } of clients.slice(1)) {
    await guest.bringToFront();
    if (!await menu(guest).isVisible()) await press(guest, "Escape");
    await button(guest, "Leave Match").click();
    await menu(guest).getByRole("button", { name: "Leave Match", exact: true }).click();
    await guest.locator("#nickname-input").waitFor();
  }
  await menu(page).waitFor({ state: "hidden" });
  await page.bringToFront();
  await until(() => update(host).matchTimeMs > departurePause.matchTimeMs + 1000, "the match goes on after everyone else left");
  assert.equal(latest(host, "game:end"), undefined, "bots stand in for the players who left");
  await board(page).focus();
  const end = await until(async () => {
    await page.keyboard.press("Space");
    await delay(400);
    return latest(host, "game:end");
  }, "match end once the last person is out", 60_000);
  assert.equal((end.payload as unknown as GameEndPayload).state.outcome.kind, "winner");
  const watch = button(page, "Watch Replay");
  await until(() => watch.isEnabled(), "complete capture");
  await host.context.setOffline(true);
  await watch.click();
  await page.locator(".replay-overlay").waitFor();
  await page.locator(".replay-overlay").getByRole("button", { name: "Play", exact: true }).click();
  await until(async () => (await page.locator(".replay-overlay .match-time-digits").innerText()) !== "05:00", "replay advances");
  await page.locator(".replay-overlay .replay-outcome-banner").waitFor({ timeout: Number(end.matchTimeMs) + 6000 });

  stage = "fresh match in the same client";
  await host.context.setOffline(false);
  await button(page, "Back to Results").click();
  await button(page, "Leave Room").click();
  await page.locator("#nickname-input").waitFor();
  await page.locator("#nickname-input").fill(host.name);
  if (await button(page, "Connect").isVisible()) await button(page, "Connect").click();
  await button(page, "Create Lobby").click();
  await page.locator("#mode-card-classic").click();
  const newCode = await page.locator(".room-code-value").textContent();
  assert.ok(newCode);
  await responder.page.locator("#nickname-input").fill(responder.name);
  if (await button(responder.page, "Connect").isVisible()) await button(responder.page, "Connect").click();
  await responder.page.locator("#room-code-input").fill(newCode);
  await button(responder.page, "Join Code").click();
  await Promise.all([board(page).waitFor(), board(responder.page).waitFor()]);
  const restartedMatch = latest(host, "game:start");
  assert.ok(restartedMatch);
  assert.notEqual(restartedMatch.matchId, end.matchId);
  assert.deepEqual(restartedMatch.payload.pause, { phase: "running" });
  assert.equal(await menu(page).isVisible(), false);
  await page.bringToFront();
  await board(page).focus();
  await press(page, "Escape");
  await button(page, "Request Pause").click();
  await until(() => phase(host) === "voting", "new match pause vote");
  const newVote = pause(host)?.payload.pause;
  assert.ok(newVote && newVote.phase === "voting");
  assert.equal(newVote.voteId, 1);
  assert.equal(host.sent.filter(message => message.type === "game:pause-request" &&
    message.matchId === restartedMatch.matchId).length, 1);
  assert.deepEqual(errors, []);

  const ordered = intervals.toSorted((a, b) => a - b);
  const summary = { engine, version: browser.version(), count, viewport: "1280x720",
    samples: intervals.length, meanFps: 1000 * intervals.length / intervals.reduce((sum, ms) => sum + ms, 0),
    p95Ms: ordered[Math.floor(ordered.length * 0.95)], intervalsOver25ms: intervals.filter(ms => ms > 25).length };
  await writeFile(resolve(output, "summary.json"), JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(summary));
} catch (error) {
  if (errors.length) console.error([...new Set(errors)].join("\n"));
  throw new Error(`In-game menu browser check failed during ${stage}`, { cause: error });
} finally {
  await browser?.close();
  await app.close();
}
