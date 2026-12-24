/// <reference lib="dom" />
// Use an independent Playwright install, as in the other browser checks.
import { voteForMap } from "./vote.js";
import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdir, writeFile } from "node:fs/promises";
import { isAbsolute, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import { createServer } from "vite";
import WebSocket from "ws";
import { decodePng, type Image } from "../../scripts/check-map-pieces.js";
import type { GameEndPayload, GameStartPayload, GameUpdatePayload } from "../../src/client/arena/match-consumer.js";
import type { PlaybackRequest, PlaybackResponse, ReplayFrame } from "../../src/client/replay/playback-protocol.js";
import { createApplication } from "../../src/server/application.js";
import { MAP_IDS, type MapId } from "../../src/shared/constants.js";

type Rect = { x: number; y: number; width: number; height: number };
type Frame = { seq: number; tick: number; matchTimeMs: number; matchId: string } & (
  | { type: "game:start"; payload: GameStartPayload }
  | { type: "game:update"; payload: GameUpdatePayload }
  | { type: "game:end"; payload: GameEndPayload }
);
type TraceFrame = { seq: number; time: number; bombs: string[]; flames: string[] };
type WorkerTrace = {
  worker: number; direction: "request" | "response" | "deliver" | "terminate" | "error";
  kind?: string; generation?: number; frames?: TraceFrame[]; message?: string;
};
interface ReplayProbe {
  hold: "ready" | "frames" | null;
  stopAfter: number | null;
  held: { worker: number; kind: string; deliver: () => void }[];
  trace: WorkerTrace[];
  last: TraceFrame | null;
  clockOffset: number;
  arena?: Element | null;
}
declare global { interface Window { replayProbe: ReplayProbe } }

interface Locator {
  count(): Promise<number>;
  first(): Locator;
  click(): Promise<void>;
  fill(value: string): Promise<void>;
  selectOption(value: string): Promise<unknown>;
  textContent(): Promise<string | null>;
  waitFor(options?: { state?: "visible" | "hidden" | "detached"; timeout?: number }): Promise<void>;
  isEnabled(): Promise<boolean>;
  boundingBox(): Promise<Rect | null>;
}
interface Page {
  goto(url: string, options: { waitUntil: "domcontentloaded"; timeout: number }): Promise<unknown>;
  keyboard: { down(key: string): Promise<void>; up(key: string): Promise<void>; press(key: string): Promise<void> };
  setViewportSize(size: { width: number; height: number }): Promise<void>;
  locator(selector: string): Locator;
  evaluate<T, A = undefined>(fn: (args: A) => T | Promise<T>, args?: A): Promise<T>;
  screenshot(options?: { path?: string; style?: string; animations?: "disabled"; timeout?: number }): Promise<Buffer>;
  on(event: "pageerror", callback: (error: Error) => void): void;
  on(event: "console", callback: (message: { type(): string; text(): string }) => void): void;
  on(event: "requestfailed", callback: (request: { url(): string; failure(): { errorText: string } | null }) => void): void;
  on(event: "websocket", callback: (socket: {
    on(event: "framereceived", callback: (frame: { payload: string | Buffer }) => void): void;
  }) => void): void;
}
interface Context {
  addInitScript(source: string): Promise<void>;
  newPage(): Promise<Page>;
  setOffline(offline: boolean): Promise<void>;
}
interface Browser {
  newContext(options: { viewport: { width: number; height: number }; reducedMotion: "reduce" }): Promise<Context>;
  close(): Promise<void>;
  version(): string;
}
interface Automation {
  chromium: { launch(options: { executablePath?: string }): Promise<Browser> };
  firefox: { launch(options: { executablePath?: string }): Promise<Browser> };
}

function installWorkerProbe() {
  const probe: ReplayProbe = { hold: "ready", stopAfter: null, held: [], trace: [], last: null, clockOffset: 0 };
  window.replayProbe = probe;
  const nativeNow = performance.now.bind(performance);
  Object.defineProperty(performance, "now", { value: () => nativeNow() + probe.clockOffset });
  const summarize = (frame: ReplayFrame): TraceFrame => ({
    seq: frame.seq, time: frame.matchTimeMs, bombs: Object.keys(frame.bombs), flames: Object.keys(frame.flames),
  });
  let workers = 0;
  // Keep the real Worker and real responses. Hold delivery only at explicit test checkpoints.
  window.Worker = class extends Worker {
    constructor(url: string | URL, options?: WorkerOptions) {
      super(url, options);
      if (options?.name !== "match-replay-playback") return;
      const worker = ++workers;
      let handler: Worker["onmessage"] = null;
      Object.defineProperty(this, "onmessage", { get: () => handler, set: value => { handler = value; } });
      const postMessage = this.postMessage.bind(this);
      this.postMessage = (message: PlaybackRequest) => {
        probe.trace.push({ worker, direction: "request", kind: message.kind, generation: message.generation });
        postMessage(message);
      };
      const terminate = this.terminate.bind(this);
      this.terminate = () => {
        probe.trace.push({ worker, direction: "terminate" });
        terminate();
      };
      this.addEventListener("error", event => {
        probe.trace.push({ worker, direction: "error", message: event.message });
      });
      this.addEventListener("message", (event: MessageEvent<PlaybackResponse>) => {
        const response = event.data;
        const frames = response.kind === "frames" ? response.frames.map(summarize) : [];
        probe.trace.push({ worker, direction: "response", kind: response.kind, generation: response.generation, frames });
        const callback = handler;
        const deliver = () => {
          if (frames.some(frame => frame.seq === probe.stopAfter)) {
            probe.stopAfter = null;
            probe.hold = "frames";
          }
          probe.last = frames.at(-1) ?? probe.last;
          probe.trace.push({ worker, direction: "deliver", kind: response.kind, generation: response.generation, frames });
          callback?.call(this, event);
        };
        if (probe.hold === response.kind) {
          probe.held.push({ worker, kind: response.kind, deliver });
        } else deliver();
      });
    }
  };
}

function option(name: string, fallback: string): string {
  return process.argv.find(arg => arg.startsWith("--" + name + "="))?.split("=")[1] ?? fallback;
}

async function until<T>(read: () => T | undefined | Promise<T | undefined>, label: string, timeout = 30_000): Promise<T> {
  const end = performance.now() + timeout;
  while (performance.now() < end) {
    const value = await read();
    if (value !== undefined) return value;
    await delay(25);
  }
  throw new Error("Timed out waiting for " + label);
}

function changedPixels(original: Image, masked: Image, rect: Rect): number {
  assert.equal(original.width, masked.width);
  assert.equal(original.height, masked.height);
  let changes = 0;
  for (let y = Math.max(0, Math.ceil(rect.y)); y < Math.min(original.height, rect.y + rect.height); y++) {
    for (let x = Math.max(0, Math.ceil(rect.x)); x < Math.min(original.width, rect.x + rect.width); x++) {
      const index = (y * original.width + x) * 4;
      const difference = Math.abs(original.rgba[index]! - masked.rgba[index]!) +
        Math.abs(original.rgba[index + 1]! - masked.rgba[index + 1]!) +
        Math.abs(original.rgba[index + 2]! - masked.rgba[index + 2]!);
      if (difference > 24) changes++;
    }
  }
  return changes;
}

function intersection(a: Rect, b: Rect): Rect {
  const x = Math.max(a.x, b.x), y = Math.max(a.y, b.y);
  return { x, y, width: Math.min(a.x + a.width, b.x + b.width) - x, height: Math.min(a.y + a.height, b.y + b.height) - y };
}

const mode = option("mode", "dev");
const engine = option("browser", "chromium");
let map = option("map", "desert_rv") as MapId;
const length = option("length", "short");
assert.ok(mode === "dev" || mode === "production", "select --mode=dev or --mode=production");
assert.ok(engine === "chromium" || engine === "firefox", "select --browser=chromium or --browser=firefox");
assert.ok(MAP_IDS.includes(map), "select either arena map");
assert.ok(length === "short" || length === "full", "select --length=short or --length=full");
const output = resolve(process.env.BROWSER_REPLAY_OUTPUT ?? `test-results/replay-render/${mode}-${engine}-${map}-${length}`);
await mkdir(output, { recursive: true });
const modulePath = process.env.BROWSER_AUTOMATION_MODULE ?? "playwright";
const automation = await import(isAbsolute(modulePath) ? pathToFileURL(modulePath).href : modulePath) as Automation;
const executablePath = engine === "firefox" ? process.env.FIREFOX_EXECUTABLE : process.env.CHROME_EXECUTABLE;
const application = await createApplication({
  frontendDir: mode === "production" ? resolve(process.env.BROWSER_REPLAY_DIST ?? "dist") : null,
  enableOrchestrator: true,
  // Accelerate wall scheduling while keeping sustained capture within the real worker queue.
  // The server still runs each ordinary 60 Hz logical step.
  orchestratorOptions: { lobbyWaitMs: 0, countdownDurationMs: 5000, stepIntervalMs: length === "full" ? 12 : 4, rematchReservationMs: 120_000, seatHoldMs: 1 },
});
let browser: Browser | undefined;
let vite: Awaited<ReturnType<typeof createServer>> | undefined;
let page: Page | undefined;
let guest: WebSocket | undefined;
const received: Frame[] = [];
const errors: string[] = [];
const consoleErrors: string[] = [];
const failedRequests: string[] = [];
const paint: Record<string, number> = {};
const checkpoints: Record<string, { seq: number; time: number }> = {};

try {
  const address = await application.listen({ host: "127.0.0.1", port: 0 });
  const backend = `http://127.0.0.1:${address.port}`;
  let origin = backend;
  if (mode === "dev") {
    vite = await createServer({
      cacheDir: resolve(output, ".vite"),
      server: { port: 0, proxy: { "^/ws(?:\\?|$)": { target: backend, ws: true } } },
    });
    await vite.listen();
    const devAddress = vite.httpServer?.address();
    assert.ok(devAddress && typeof devAddress !== "string");
    origin = `http://127.0.0.1:${devAddress.port}`;
  }
  browser = await automation[engine].launch(executablePath ? { executablePath } : {});
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
  // tsx preserves local function names with this helper in the serialized callback.
  await context.addInitScript(`(() => { const __name = fn => fn; (${installWorkerProbe.toString()})(); })();`);
  const viewer = await context.newPage();
  page = viewer;
  viewer.on("pageerror", error => errors.push(error.message));
  viewer.on("console", message => { if (message.type() === "error") consoleErrors.push(message.text()); });
  viewer.on("requestfailed", request => failedRequests.push(request.failure()?.errorText + " " + request.url()));
  viewer.on("websocket", socket => socket.on("framereceived", frame => {
    const message = JSON.parse(frame.payload.toString()) as Frame;
    if (message.type === "game:start" || message.type === "game:update" || message.type === "game:end") received.push(message);
  }));
  await viewer.goto(origin, { waitUntil: "domcontentloaded", timeout: 90_000 });
  await viewer.locator("#nickname-input").fill("Replay Host");
  await viewer.locator("button:has-text('Create Lobby')").click();
  await viewer.locator("#mode-card-classic").click();
  const code = await viewer.locator(".room-code-value").textContent();
  assert.ok(code);
  guest = new WebSocket(backend.replace("http:", "ws:") + "/ws");
  await once(guest, "open");
  guest.send(JSON.stringify({ protocolVersion: 1, type: "player:join", requestId: "req_1",
    payload: { mode: "code", code, nickname: "Replay Guest" } }));
  map = await voteForMap(viewer, map);
  const start = await until(() => received.find((frame): frame is Extract<Frame, { type: "game:start" }> =>
    frame.type === "game:start"), "real game:start");
  assert.equal(start.payload.map.settingId, map);
  const mover = Object.values(start.payload.state.players).find(player => player.nickname === "Replay Host");
  const bomber = Object.values(start.payload.state.players).find(player => player.nickname === "Replay Guest");
  assert.ok(mover && bomber);
  await viewer.locator(".arena-screen-wrapper .arena").click();
  // Spawn corners are drawn at random, so walk away from the nearer side wall.
  const heading = mover.x < start.payload.map.columns / 2 ? { key: "KeyD", sign: 1 } : { key: "KeyA", sign: -1 };
  await viewer.keyboard.down(heading.key);
  const moved = await (async () => {
    try {
      // Live play paints the moving player's walk sheet before testing offline replay.
      await viewer.locator(`.arena-screen-wrapper .arena [data-entity="${mover.id}"] .player-sprite.walk`).waitFor();
      return await until(() => received.find(frame => ((frame.payload.state.players[mover.id]?.x ?? mover.x) - mover.x) * heading.sign > 0.18), "recorded host movement");
    } finally {
      await viewer.keyboard.up(heading.key);
    }
  })();
  checkpoints.move = { seq: moved.seq, time: moved.matchTimeMs };
  await until(() => received.find(frame => frame.matchTimeMs >= moved.matchTimeMs + 600), "distinct movement and bomb frames");
  guest.send(JSON.stringify({ protocolVersion: 1, type: "player:bomb", matchId: start.matchId, payload: {}, requestId: "req_2" }));
  const ownsBomb = (frame: Frame) => Object.values(frame.payload.state.bombs ?? {})
    .find(bomb => bomb.ownerPlayerId === bomber.id);
  const bomb = await until(() => received.find(ownsBomb), "recorded guest bomb placement");
  const bombId = ownsBomb(bomb)!.id;
  checkpoints.bomb = { seq: bomb.seq, time: bomb.matchTimeMs };
  const explosion = await until(() => received.find(frame => frame.type !== "game:start" &&
    frame.payload.transitions?.some(transition => transition.kind === "detonation" && transition.bombId === bombId)), "recorded detonation of guest bomb");
  const flame = Object.values(explosion.payload.state.flames ?? {}).find(flame => flame.startedAtMs === explosion.matchTimeMs);
  assert.ok(flame, "the explosion publishes a visible flame");
  const flameId = flame.id;
  checkpoints.explosion = { seq: explosion.seq, time: explosion.matchTimeMs };
  assert.ok(moved.matchTimeMs <= bomb.matchTimeMs && bomb.matchTimeMs < explosion.matchTimeMs);
  if (length === "short") {
    const expires = flame.endsAtMs;
    await until(() => received.find(frame => frame.matchTimeMs > expires), "expiry of the recorded flames");
    guest.close();
    // A bot stands in for the guest, so the match ends once the last person is out.
    await until(async () => {
      await viewer.keyboard.press("Space");
      return received.some(frame => frame.type === "game:end") ? true : undefined;
    }, "last person out", 60_000);
  }
  const end = await until(() => received.find((frame): frame is Extract<Frame, { type: "game:end" }> =>
    frame.type === "game:end"), "real game:end", 270_000);
  if (length === "full") assert.equal(end.matchTimeMs, 300_000, "capture runs for the entire five-minute match");
  else assert.ok(end.matchTimeMs < 60_000, "short recording ends within the first minute: " + end.matchTimeMs);
  assert.ok(received.every((frame, index) => index === 0 || frame.seq === received[index - 1]!.seq + 1), "no authoritative publications were skipped");

  const overlay = ".replay-overlay";
  const host = overlay + " .replay-stage-host";
  const arena = host + " .map-pieces-" + map;
  const border = arena + " .map-pieces-border";
  const moverEntity = `${arena} [data-entity="${mover.id}"]`;
  const bombSelector = `${arena} [data-entity="${bombId}"]`;
  const flameSelector = `${arena} [data-entity^="${flameId}-"]`;
  const play = viewer.locator(".replay-play-btn");
  const restart = viewer.locator(".replay-restart-btn");
  const back = viewer.locator(".replay-back-btn");
  const watch = viewer.locator(".watch-replay-btn");
  await watch.waitFor();
  await until(async () => {
    if (await watch.isEnabled()) return true;
    const notice = await viewer.evaluate(() => document.querySelector(".replay-preparation")?.textContent);
    if (notice && /unavailable/i.test(notice)) throw new Error(notice);
  }, "available complete replay", 120_000);

  const screenshot = (name: string) => viewer.screenshot({ path: resolve(output, name + ".png"), animations: "disabled", timeout: 15_000 });
  const box = async (selector: string): Promise<Rect> => {
    await viewer.locator(selector).first().waitFor({ timeout: 4_000 });
    const rect = await viewer.locator(selector).first().boundingBox();
    assert.ok(rect && rect.width > 3 && rect.height > 3, selector + " has a visible box");
    return rect;
  };
  const checkGeometry = async (width: number, height: number) => {
    const viewport = await box(overlay);
    const board = await box(border);
    const controls = await box(overlay + " .replay-controls");
    assert.ok(Math.abs(viewport.x) < 0.5 && Math.abs(viewport.y) < 0.5, "replay begins at the viewport origin");
    assert.ok(Math.abs(viewport.width - width) < 0.5 && Math.abs(viewport.height - height) < 0.5, "replay fills the browser content area");
    assert.ok(board.x >= 0 && board.y >= 0 && board.x + board.width <= width + 0.5 &&
      board.y + board.height <= controls.y + 0.5, "all board edges stay visible above the playback controls");
    assert.ok(Math.abs(board.x + board.width / 2 - width / 2) < 0.5, "the board is horizontally centered");
    assert.ok(Math.abs(board.width / board.height - start.payload.map.columns / start.payload.map.rows) < 0.001,
      "the board uses the recorded map aspect ratio");
    assert.equal(await viewer.evaluate(() =>
      document.documentElement.scrollWidth <= window.innerWidth && document.documentElement.scrollHeight <= window.innerHeight), true,
    "replay introduces no document scrolling");
  };
  const moverPosition = async () => {
    const viewport = await box(host);
    const player = await box(moverEntity);
    return { x: player.x - viewport.x, y: player.y - viewport.y };
  };
  const samePosition = (actual: { x: number; y: number }, expected: { x: number; y: number }) => {
    assert.ok(Math.hypot(actual.x - expected.x, actual.y - expected.y) < 0.1, "player returns to the same painted position");
  };
  const checkPaint = async (visible: Buffer, name: string, selectors: string[], minimumPixels = 24) => {
    const view = await box(host);
    const original = decodePng(visible);
    for (const selector of selectors) {
      const area = intersection(view, await box(selector));
      assert.ok(area.width > 3 && area.height > 3, selector + " intersects the replay viewport");
      const masked = decodePng(await viewer.screenshot({
        style: selector + " { visibility: hidden !important; }",
        animations: "disabled", timeout: 15_000,
      }));
      const changed = changedPixels(original, masked, area);
      paint[name + " " + selector] = changed;
      assert.ok(changed > minimumPixels, selector + " contributes visible screenshot pixels (changed " + changed + ")");
    }
  };
  const stopAfter = (seq: number | null) => viewer.evaluate(value => { window.replayProbe.stopAfter = value; }, seq);
  const release = (worker: number, kind: "ready" | "frames", resume = true) => viewer.evaluate(({ worker, kind, resume }) => {
    const probe = window.replayProbe;
    if (resume) probe.hold = null;
    const index = probe.held.findIndex(reply => reply.worker === worker && reply.kind === kind);
    if (index >= 0) probe.held.splice(index, 1)[0]!.deliver();
  }, { worker, kind, resume });
  const waitForHeld = (worker: number, kind: "ready" | "frames") => until(async () => {
    const state = await viewer.evaluate(({ worker, kind }) => ({
      held: window.replayProbe.held.some(reply => reply.worker === worker && reply.kind === kind),
      error: window.replayProbe.trace.find(event => event.worker === worker && (event.direction === "error" || event.kind === "failure")),
    }), { worker, kind });
    assert.equal(state.error, undefined, "real playback worker initialized and verified the recording");
    return state.held ? true : undefined;
  }, "held real " + kind + " response", 120_000);
  const waitForCheckpoint = (seq: number) => until(async () =>
    await viewer.evaluate(value => {
      const probe = window.replayProbe;
      return probe.stopAfter === null && probe.hold === "frames" && (probe.last?.seq ?? 0) >= value;
    }, seq) ? true : undefined, "rendered playback checkpoint " + seq);

  await context.setOffline(true);
  await watch.click();
  await viewer.locator(overlay + " .replay-title").waitFor();
  const initialImage = await screenshot("01-initial");
  assert.equal(await play.isEnabled(), false, "initial arena is painted before worker readiness is delivered");
  assert.match((await viewer.locator(overlay + " .replay-notice").textContent()) ?? "", /Preparing playback/);
  await until(async () => await viewer.evaluate(() => document.activeElement?.matches(".replay-back-btn")) ? true : undefined,
    "focus moves to Back to Results while playback prepares");
  await checkGeometry(1440, 900);
  await viewer.evaluate(selector => { window.replayProbe.arena = document.querySelector(selector); }, arena);
  const initialPosition = await moverPosition();
  const allPlayerSprites = Object.keys(start.payload.state.players).map(id => `${arena} [data-entity="${id}"] .player-sprite`);
  // Some arenas draw their border as one frame, others from single wall pieces.
  const frame = await viewer.evaluate(selector => getComputedStyle(document.querySelector(selector)!).display !== "none", arena + " .map-pieces-frame") ? [arena + " .map-pieces-frame"] : [];
  const initialPieces = [...frame, arena + " .map-piece:first-of-type",
    arena + " .block .obstacle-shape", ...allPlayerSprites];
  await checkPaint(initialImage, "initial", initialPieces);

  await waitForHeld(1, "ready");
  await release(1, "ready");
  await stopAfter(moved.seq);
  await play.click();
  await viewer.evaluate(time => { window.replayProbe.clockOffset = time; }, Math.max(0, moved.matchTimeMs - 700));
  await waitForCheckpoint(moved.seq);
  const active = await screenshot("02-active");
  assert.ok(Math.abs((await moverPosition()).x - initialPosition.x) > 4, "recorded movement changes the painted sprite position");
  await viewer.locator(bombSelector).waitFor({ state: "hidden", timeout: 1_000 });
  await checkPaint(active, "active", allPlayerSprites);
  await stopAfter(bomb.seq);
  await release(1, "frames");
  await waitForCheckpoint(bomb.seq);
  await box(bombSelector);
  await viewer.locator(flameSelector).first().waitFor({ state: "hidden" });
  const placedBomb = await screenshot("02-bomb");
  await checkPaint(placedBomb, "bomb", [bombSelector]);

  // Pause with a real reply waiting, then deliver it to exercise the paused buffer.
  assert.equal(await play.textContent(), "Pause");
  await waitForHeld(1, "frames");
  await play.click();
  const pausedPosition = await moverPosition();
  const pausedImage = decodePng(await screenshot("02-paused"));
  await release(1, "frames");
  await delay(250);
  samePosition(await moverPosition(), pausedPosition);
  assert.equal(changedPixels(pausedImage, decodePng(await viewer.screenshot({ animations: "disabled" })), await box(host)), 0,
    "the full replay viewport stays pixel-identical while paused");

  await stopAfter(explosion.seq);
  await play.click();
  await waitForCheckpoint(explosion.seq);
  await viewer.locator(bombSelector).waitFor({ state: "hidden" });
  const explosionImage = await screenshot("03-explosion");
  await checkPaint(explosionImage, "explosion", [flameSelector + " .combat-glyph"]);
  const delivered = await viewer.evaluate(() => window.replayProbe.trace.flatMap(event => event.direction === "deliver" ? event.frames ?? [] : []));
  assert.ok(delivered.some(frame => frame.seq === bomb.seq && frame.time === bomb.matchTimeMs && frame.bombs.includes(bombId) && !frame.flames.includes(flameId)));
  assert.ok(delivered.some(frame => frame.seq === explosion.seq && frame.time === explosion.matchTimeMs && !frame.bombs.includes(bombId) && frame.flames.includes(flameId)));

  // Restart must show the baseline immediately and ignore an old generation's frame.
  await waitForHeld(1, "frames");
  await restart.click();
  await release(1, "frames");
  await until(async () => await play.isEnabled() ? true : undefined, "ready after restart", 120_000);
  const restartedImage = await screenshot("04-restart");
  samePosition(await moverPosition(), initialPosition);
  await checkPaint(restartedImage, "restart", initialPieces);
  await viewer.locator(bombSelector).waitFor({ state: "hidden" });
  await viewer.locator(flameSelector).first().waitFor({ state: "hidden" });

  // Regress a short browser window where the modal previously clipped the whole board.
  await viewer.setViewportSize({ width: 1280, height: 255 });
  const shortWindow = await screenshot("05-short-window");
  await checkGeometry(1280, 255);
  assert.ok(await viewer.evaluate(selector => window.replayProbe.arena === document.querySelector(selector), arena),
    "resizing the replay retains the same board node");
  await checkPaint(shortWindow, "short-window", [...frame, ...allPlayerSprites], 10);
  await viewer.setViewportSize({ width: 1440, height: 900 });

  // Close during the next real advance and deliver that old callback after reopening.
  await viewer.evaluate(() => { window.replayProbe.hold = "frames"; });
  await play.click();
  await waitForHeld(1, "frames");
  await back.click();
  await viewer.locator(overlay).waitFor({ state: "detached" });
  await watch.waitFor();
  await until(async () => await viewer.evaluate(() => document.activeElement?.id === "match-results-heading") ? true : undefined,
    "Back to Results restores focus to the results heading");
  assert.ok(await viewer.evaluate(() => window.replayProbe.trace.some(event => event.worker === 1 && event.direction === "terminate")));
  await viewer.evaluate(() => { window.replayProbe.hold = "ready"; });
  await watch.click();
  await viewer.locator(overlay + " .replay-title").waitFor();
  const reopened = decodePng(await screenshot("06-reopen"));
  await release(1, "frames", false);
  samePosition(await moverPosition(), initialPosition);
  assert.equal(changedPixels(reopened, decodePng(await viewer.screenshot({ animations: "disabled" })), await box(host)), 0,
    "an old worker callback cannot paint in the new replay session");

  // Fast-forward only the presentation clock. The real worker still verifies and returns every root.
  await waitForHeld(2, "ready");
  await release(2, "ready");
  await play.click();
  await viewer.evaluate(time => { window.replayProbe.clockOffset = time; }, end.matchTimeMs);
  await viewer.locator(overlay + " .replay-outcome-banner").waitFor({ timeout: 240_000 });
  const final = await viewer.evaluate(() => window.replayProbe.last);
  assert.equal(final?.seq, end.seq);
  assert.equal(final?.time, end.matchTimeMs);
  await viewer.keyboard.down("Escape");
  await viewer.keyboard.up("Escape");
  await viewer.locator(overlay).waitFor({ state: "detached" });
  assert.ok(await viewer.evaluate(() => window.replayProbe.trace.some(event => event.worker === 2 && event.direction === "terminate")));
  assert.deepEqual(await viewer.evaluate(() => window.replayProbe.trace.filter(event => event.direction === "error")), []);
  assert.deepEqual(errors, []);
  assert.deepEqual(failedRequests.filter(request => request.includes("/assets/")), [], "replay artwork is available offline");
  console.log(`${mode} ${engine} ${browser.version()} ${map} ${length}: painted replay baseline, movement, bomb, detonation, pause, restart, teardown and final recorded frame passed.`);
} catch (error) {
  await page?.screenshot({ path: resolve(output, "failure.png"), timeout: 5_000 }).catch(() => {});
  throw error;
} finally {
  const browserStats = await page?.evaluate(() => ({
    workerTrace: window.replayProbe.trace,
    dom: [".replay-overlay", ".replay-stage-host", ".replay-stage", ".replay-stage .arena", ".replay-stage .entity"].map(selector => {
      const nodes = document.querySelectorAll(selector);
      const node = nodes[0];
      const style = node ? getComputedStyle(node) : null;
      return { selector, count: nodes.length, rect: node?.getBoundingClientRect().toJSON(),
        display: style?.display, visibility: style?.visibility, opacity: style?.opacity, overflow: style?.overflow };
    }),
  })).catch(() => null);
  await writeFile(resolve(output, "evidence.json"), JSON.stringify({ mode, engine, version: browser?.version(), map, length,
    errors, consoleErrors, failedRequests, paint, checkpoints, publications: received.length, lastMatchTimeMs: received.at(-1)?.matchTimeMs, browserStats }, null, 2));
  guest?.terminate();
  await browser?.close();
  await vite?.close();
  await application.close();
}
