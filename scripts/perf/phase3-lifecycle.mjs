// Run full-duration matches on a saved production build in the same browser
// sessions. No changes to duration, map, rules, or authoritative publications.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createWriteStream } from 'node:fs';
import { mkdir, stat, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { isAbsolute, resolve } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { installMatchProbe, summarizeFrames } from './match-probe.mjs';
import { installResourceProbe, trackWorkerHeaps } from './chromium-resources.mjs';

const [variant = 'phase3-integrated', countArg = '4', roundsArg = '3'] = process.argv.slice(2);
const count = Number(countArg), rounds = Number(roundsArg), port = Number(process.env.PERF_PORT ?? 3151);
assert.match(variant, /^phase3-[a-z0-9-]+$/);
assert.ok([2, 4].includes(count) && Number.isSafeInteger(rounds) && rounds > 0);
const modulePath = process.env.BROWSER_AUTOMATION_MODULE ?? 'playwright';
const { chromium } = await import(isAbsolute(modulePath) ? pathToFileURL(modulePath).href : modulePath);
const origin = `http://127.0.0.1:${port}/`;
const output = resolve(`test-results/replay/${variant}-${count}-lifecycle`);
const map = process.env.PERF_MAP ?? 'super_meth_lab';
const short = process.env.PERF_SHORT === '1';
const trackTimers = process.env.PERF_TRACK_TIMERS === '1';
const testReplayUi = process.env.PERF_REPLAY_UI !== '0';
await mkdir(output, { recursive: true });

const server = spawn(process.execPath, ['--expose-gc', '--import', 'tsx', 'scripts/perf/serve.ts', variant, String(port)],
  { stdio: ['ignore', 'inherit', 'inherit', 'ipc'] });
const diagnostics = [], errors = [], peers = [], roundResults = [];
let browser, host, cdp, workerHeaps, serverMessageId = 0, uploadPath = null;

// Stream the already-retained Blob to a test-only loopback listener. Exporting
// through Playwright page.evaluate would decode and clone the entire recording.
const upload = createServer((request, response) => {
  if (request.method !== 'POST' || request.url !== '/recording' || uploadPath === null) {
    response.writeHead(404).end();
    return;
  }
  pipeline(request, createWriteStream(uploadPath)).then(
    () => response.writeHead(204).end(),
    error => { errors.push(String(error)); response.writeHead(500).end(); },
  );
});

function serverSample(gc) {
  return new Promise((resolveSample, reject) => {
    const id = ++serverMessageId;
    const listener = sample => {
      if (sample.id !== id) return;
      clearTimeout(timer);
      server.off('message', listener);
      resolveSample(sample);
    };
    const timer = setTimeout(() => {
      server.off('message', listener);
      reject(Error('Server resource sample timed out'));
    }, 5000);
    server.on('message', listener);
    server.send({ command: 'sample', id, gc });
  });
}

async function snapshot(stage, round, gc = false) {
  if (gc) await cdp.send('HeapProfiler.collectGarbage');
  const [main, dom, workers, resources, server] = await Promise.all([
    cdp.send('Runtime.getHeapUsage'), cdp.send('Memory.getDOMCounters'), workerHeaps(),
    host.page.evaluate(() => ({ resources: window.__perfResources,
      capture: window.__perfWorkerCapture?.getDiagnostics() ?? null,
      latestTimeMs: window.__perf.latest?.matchTimeMs ?? 0,
      retainedReplay: window.__perfReplay?.matchId ?? null })), serverSample(gc),
  ]);
  const row = { stage, round, gc, main, dom, workers, ...resources, server };
  diagnostics.push(row);
  await writeFile(resolve(output, 'resources.json'), JSON.stringify(diagnostics, null, 2));
  return row;
}

async function readyServer() {
  for (let attempt = 0; attempt < 100; attempt++) {
    try { if ((await fetch(new URL('/health', origin))).ok) return; } catch {}
    await sleep(100);
  }
  throw Error('Performance server did not start');
}

async function captureFile(directory) {
  uploadPath = resolve(directory, 'recording.txt');
  try {
    const url = `http://127.0.0.1:${upload.address().port}/recording`;
    const metadata = await host.page.evaluate(async destination => {
      const replay = window.__perfReplay;
      if (!replay) throw Error('Build must enable PERF_EXPOSE=1');
      const { recordingBlob, recordingText, ...metadata } = replay;
      const body = recordingBlob ?? new Blob([recordingText]);
      await fetch(destination, { method: 'POST', mode: 'no-cors', body });
      return { ...metadata, bytes: body.size };
    }, url);
    assert.ok(metadata.bytes > 0 && metadata.bytes === (await stat(uploadPath)).size);
    await writeFile(resolve(directory, 'replay-metadata.json'), JSON.stringify(metadata, null, 2));
    return metadata;
  } finally {
    uploadPath = null;
  }
}

async function replayInteraction(round, label, { cancel = false, expiry = false } = {}) {
  const page = host.page;
  const overlay = page.locator('.replay-overlay');
  const clock = overlay.locator('.clock-digits');
  const play = overlay.locator('.replay-play-btn:enabled');
  const timelineStart = await page.evaluate(() => performance.now() - window.__perf.start);
  const longTasks = () => page.evaluate(since => window.__perf.longTasks.filter(task => task.at >= since), timelineStart);
  const start = performance.now();
  await page.locator('.watch-replay-btn:enabled').click();
  await overlay.waitFor({ timeout: 15000 });
  const shellMs = performance.now() - start;
  if (cancel) {
    const back = performance.now();
    await overlay.locator('.replay-back-btn').click();
    await overlay.waitFor({ state: 'detached' });
    return { label, shellMs, cancellationMs: performance.now() - back, longTasks: await longTasks() };
  }

  await play.waitFor({ timeout: 120000 });
  await clock.waitFor({ timeout: 120000 });
  const readyMs = performance.now() - start;
  const initialClock = await clock.textContent();
  await play.click();
  await page.waitForFunction(initial => document.querySelector('.replay-overlay .clock-digits')?.textContent !== initial, initialClock);
  await play.click();
  const pausedClock = await clock.textContent();
  await sleep(300);
  assert.equal(await clock.textContent(), pausedClock);
  await snapshot(label + '-paused', round);

  const restart = performance.now();
  await overlay.locator('.replay-restart-btn').click();
  await page.waitForFunction(initial => document.querySelector('.replay-overlay .clock-digits')?.textContent === initial, initialClock);
  const restartBaselineMs = performance.now() - restart;
  await play.waitFor({ timeout: 120000 });
  const restartReadyMs = performance.now() - restart;
  await snapshot(label + '-restart-ready', round);
  if (expiry) {
    await page.waitForFunction(() => window.__perf.roomExpiredAt !== null, null, { timeout: 75000 });
    assert.equal(await overlay.count(), 1);
    await host.context.setOffline(true);
    await play.click();
    await page.waitForFunction(initial => document.querySelector('.replay-overlay .clock-digits')?.textContent !== initial, initialClock);
    await play.click();
    await snapshot('replay-after-room-expiry-offline', round);
  }
  await overlay.locator('.replay-back-btn').click();
  await overlay.waitFor({ state: 'detached' });
  await snapshot(label + '-disposed', round, true);
  return { label, shellMs, readyMs, restartBaselineMs, restartReadyMs, initialClock, pausedClock, expiry,
    longTasks: await longTasks() };
}

try {
  await readyServer();
  upload.listen({ host: '127.0.0.1', port: 0 });
  await once(upload, 'listening');
  browser = await chromium.launch({ executablePath: process.env.PERF_BROWSER_EXECUTABLE,
    headless: process.env.PERF_HEADED !== '1', args: ['--disable-background-timer-throttling',
      '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
  for (let index = 0; index < count; index++) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, reducedMotion: 'no-preference' });
    await context.addInitScript(installMatchProbe, { index, workload: short ? 'idle' : 'combat',
      suicide: short, held: !short, measureResults: true, survive: !short });
    if (index === 0) await context.addInitScript(installResourceProbe, { trackTimers });
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(`peer ${index}: ${error.message}`));
    await page.goto(origin, { waitUntil: 'domcontentloaded' });
    await page.locator('#nickname-input').pressSequentially(`Perf${index}`);
    peers.push({ page, context });
  }
  host = peers[0];
  cdp = await host.context.newCDPSession(host.page);
  workerHeaps = await trackWorkerHeaps(cdp);
  await snapshot('entry', 0, true);
  await host.page.getByRole('button', { name: 'Create Lobby', exact: true }).click();
  await host.page.getByRole('button', { name: '15×15', exact: true }).click();
  await host.page.locator('#lobby-map-select').selectOption(map);
  const code = await host.page.locator('.room-code-value').textContent();
  for (const peer of peers.slice(1)) {
    await peer.page.locator('#room-code-input').fill(code);
    await peer.page.getByRole('button', { name: 'Join Code', exact: true }).click();
  }
  await snapshot('lobby', 0);
  let previous = null;
  for (let round = 1; round <= rounds; round++) {
    if (previous !== null) await Promise.all(peers.map(({ page }) => page.locator('.play-again-btn').click()));
    await host.page.waitForFunction(id => window.__perf.startMessage !== null && window.__perf.startMessage.matchId !== id,
      previous, { timeout: 60000 });
    const initial = await snapshot('arena-entry', round);
    if (previous !== null) assert.equal(initial.retainedReplay, previous, 'Previous complete replay must survive rematch start');

    const started = performance.now();
    for (;;) {
      const ended = await host.page.evaluate(() => window.__perf.endMessage !== null);
      if (ended) break;
      assert.ok(performance.now() - started < 590000, 'Match did not end under the harness deadline');
      try { await host.page.waitForFunction(() => window.__perf.endMessage !== null, null, { timeout: 10000 }); }
      catch (error) { if (error.name !== 'TimeoutError') throw error; }
      const sample = await snapshot('match-sample', round);
      console.log(`Round ${round}/${rounds}: ${(sample.latestTimeMs / 1000).toFixed(2)} logical seconds`);
    }

    await host.page.locator('.results-active .leave-btn:enabled, .arena-results-card .leave-btn:enabled').waitFor();
    const atResult = await snapshot('results', round);
    await host.page.locator('.watch-replay-btn:enabled').waitFor({ timeout: 120000 });
    await host.page.waitForFunction(() => window.__perf.resultAt !== null && window.__perf.replayReadyAt !== null);
    const data = await host.page.evaluate(() => { window.__perf.stopped = true; return window.__perf; });
    const durationMs = data.endMessage.matchTimeMs;
    if (!short) assert.equal(durationMs, 300000, 'Full match must reach the actual gameplay deadline');
    const expectedId = data.endMessage.matchId;
    const results = await Promise.all(peers.map(({ page }) => page.evaluate(() => window.__perf.endMessage)));
    assert.ok(results.every(end => end?.matchId === expectedId && end.seq === data.endMessage.seq));
    const directory = resolve(output, `round-${round}`);
    await mkdir(directory, { recursive: true });
    await snapshot('results-ready', round, true);
    // Measure replay before copying the recording to disk.
    const interaction = [];
    if (testReplayUi) {
      if (round === 1) interaction.push(await replayInteraction(round, 'cancelled-open', { cancel: true }));
      const expiry = round === rounds && process.env.PERF_EXPIRY !== '0';
      interaction.push(await replayInteraction(round, 'onscreen-replay', { expiry }));
      if (expiry) {
        interaction.push(await replayInteraction(round, 'reopen-offline'));
        await host.context.setOffline(false);
      }
    }
    const metadata = await captureFile(directory);
    assert.equal(metadata.matchId, expectedId);
    assert.equal(metadata.completeness, 'complete');
    const row = { matchId: expectedId, durationMs, endTick: data.endMessage.tick, endSeq: data.endMessage.seq,
      wallMs: data.endAt, resultsMs: data.resultAt - data.endAt, replayReadyMs: data.replayReadyAt - data.endAt,
      replayTasks: data.longTasks.filter(task => task.at + task.duration >= data.endAt),
      resultsControlBeforeReplayReady: atResult.retainedReplay !== expectedId,
      frames: summarizeFrames(data.frames.filter(([at]) => at <= data.endAt)),
      first35Seconds: summarizeFrames(data.frames.filter(([at]) => at <= 35000)),
      transitions: data.transitions, maxSimultaneousDetonations: data.maxSimultaneousDetonations,
      recordingBytes: metadata.bytes, roots: metadata.matchTimes?.length, interaction };
    roundResults.push(row);
    await writeFile(resolve(directory, 'raw.json'), JSON.stringify({ data: [data], ...row }));
    await writeFile(resolve(output, 'summary.json'), JSON.stringify({ node: process.version,
      browser: browser.version(), map, short, count, testReplayUi, roundResults, errors }, null, 2));
    console.log(JSON.stringify(row));
    previous = expectedId;
  }
  for (const { page } of peers) await page.locator('.leave-btn').click();
  await host.page.locator('#nickname-input').waitFor();
  assert.equal(await host.page.locator('#nickname-input').inputValue(), 'Perf0');
  await snapshot('left-results', rounds, true);
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  upload.close();
  if (server.exitCode === null && server.signalCode === null) {
    const closed = once(server, 'exit');
    if (server.connected) server.send({ command: 'close' });
    const fallback = setTimeout(() => server.kill(), 5000).unref();
    await closed;
    clearTimeout(fallback);
  }
}
