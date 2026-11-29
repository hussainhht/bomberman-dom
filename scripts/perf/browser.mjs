// Requires independently installed Playwright; no product diagnostics are shipped.
import { pathToFileURL } from 'node:url';
import { resolve, isAbsolute } from 'node:path';
import { mkdir, writeFile } from 'node:fs/promises';
import { once } from 'node:events';
import WebSocket from 'ws';
import { installMatchProbe, summarizeFrames } from './match-probe.mjs';
const modulePath = process.env.BROWSER_AUTOMATION_MODULE ?? 'playwright';
const { chromium } = await import(isAbsolute(modulePath) ? pathToFileURL(modulePath).href : modulePath);
const variant = process.argv[2] ?? 'fixed', count = Number(process.argv[3] ?? 4), seconds = Number(process.argv[4] ?? 65);
const port = Number(process.env.PERF_PORT ?? 3100);
const suffix = process.env.PERF_RUN_LABEL ? `-${process.env.PERF_RUN_LABEL}` : '';
if (suffix && !/^-[a-z0-9-]+$/.test(suffix)) throw Error('Invalid run label');
const output = resolve(`test-results/replay/${variant}-${count}-${seconds}${suffix}`);
const profileEnabled = process.env.PERF_PROFILE !== '0';
const rematchCount = Number(process.env.PERF_REMATCH_COUNT ?? 0);
if (!Number.isSafeInteger(rematchCount) || rematchCount < 0) throw Error('Invalid rematch count');
const workload = process.env.PERF_WORKLOAD ?? 'combat';
if (!['combat', 'movement', 'idle', 'pickup'].includes(workload)) throw Error('Invalid workload');
const protocolPeer = process.env.PERF_PROTOCOL_PEER === '1';
if (protocolPeer && (count !== 2 || workload !== 'idle' || process.env.PERF_REMATCH === '1' || rematchCount)) {
  throw Error('A protocol-only peer is available for two-player idle comparisons');
}
const origin = process.env.PERF_ORIGIN ?? `http://127.0.0.1:${port}/`;
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.PERF_BROWSER_EXECUTABLE, headless: process.env.PERF_HEADED !== '1', args: ['--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
const clients = [], errors = [], checkpoints = [];
let peer;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const until = async (fn, timeout = 60000) => { const end = Date.now() + timeout; while (Date.now() < end) { const v = await fn(); if (v) return v; await sleep(100); } throw Error('Timeout waiting for game'); };
try {
  for (let index = 0; index < count - Number(protocolPeer); index++) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, reducedMotion: 'no-preference' });
    await context.addInitScript(installMatchProbe, { index, suicide: process.env.PERF_SUICIDE === '1',
      workload, held: process.env.PERF_HELD === '1' });
    const page = await context.newPage(); page.on('pageerror', error => { errors.push(error.message); console.log('PAGE ERROR', error.message); });
    await page.goto(origin, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await page.getByRole('button', { name: 'Quick Play (Matchmaking)', exact: true }).waitFor();
    await page.locator('#nickname-input').fill(`Perf${index}`);
    clients.push({ context, page });
  }
  await clients[0].page.getByRole('button', { name: 'Create Lobby', exact: true }).click();
  const code = await clients[0].page.locator('.room-code-value').textContent();
  // Same selected 15x15 map, seed and spawn order across every comparison.
  await clients[0].page.getByRole('button', { name: '15×15', exact: true }).click();
  if (process.env.PERF_MAP) await clients[0].page.locator('#lobby-map-select').selectOption(process.env.PERF_MAP);
  for (const client of clients.slice(1)) { await client.page.locator('#room-code-input').fill(code); await client.page.getByRole('button', { name: 'Join Code', exact: true }).click(); }
  if (protocolPeer) {
    const url = new URL('/ws', origin);
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    peer = new WebSocket(url);
    peer.on('error', error => errors.push(error.message));
    await once(peer, 'open');
    peer.send(JSON.stringify({ protocolVersion: 1, type: 'player:join', requestId: 'perf_protocol_peer',
      payload: { nickname: 'Perf1', mode: 'code', code } }));
  }
  const host = clients[0];
  if (process.env.PERF_SCREENSHOTS === '1') await host.page.screenshot({ path: `${output}/lobby.png` });
  await until(() => host.page.evaluate(() => window.__perf.start !== null));
  const cdp = await host.context.newCDPSession(host.page);
  const { frameTree } = await cdp.send('Page.getFrameTree');
  const hostFrameId = frameTree.frame.id;
  await cdp.send('Performance.enable');
  if (profileEnabled) {
    await cdp.send('Profiler.enable');
    await cdp.send('Profiler.setSamplingInterval', { interval: 1000 });
    await cdp.send('Profiler.start');
    await cdp.send('Tracing.start', { categories: 'devtools.timeline', transferMode: 'ReturnAsStream' });
    await host.page.evaluate(() => console.timeStamp('bombing-bad-perf-host'));
  }
  const metricsStart = await cdp.send('Performance.getMetrics');
  const started = Date.now();
  const targets = [0,5,10,30,60,65,120,180,240,...(process.env.PERF_UNTIL_END === '1' ? [300,360,420,480,540] : []),seconds];
  for (const target of targets.filter((v,i,a) => v <= seconds && a.indexOf(v) === i).sort((a,b)=>a-b)) {
    let ended = false;
    while (Date.now() - started < target * 1000) {
      await sleep(Math.min(1000, target * 1000 - (Date.now() - started)));
      if (process.env.PERF_UNTIL_END === '1' && await host.page.evaluate(() => !!window.__perf.endMessage)) { ended = true; break; }
    }
    checkpoints.push({ target, metrics: (await cdp.send('Performance.getMetrics')).metrics, state: await host.page.evaluate(() => { let captureStatus = null; try { captureStatus = window.__perfCaptureApp?.recording; } catch {} return { matchTimeMs: window.__perf.latest?.matchTimeMs, seq: window.__perf.latest?.seq, complete: !!window.__perf.endMessage, domNodes: document.querySelectorAll('*').length, captureStatus }; }) });
    console.log(`${variant}/${count}: ${target}s ${JSON.stringify(checkpoints.at(-1).state)}`);
    if (ended) break;
  }
  if (process.env.PERF_FINISH === '1') {
    for (const client of clients.slice(1)) await client.context.close();
    await until(() => host.page.evaluate(() => !!window.__perf.endMessage));
  }
  const data = [];
  // Measure the host renderer with all independent clients active. Reading an
  // overloaded background renderer can itself wait behind an unbounded backlog.
  for (const client of clients.slice(0, 1)) {
    const value = await Promise.race([client.page.evaluate(() => { window.__perf.stopped = true; return JSON.stringify(window.__perf); }), sleep(15000).then(() => { throw Error('Renderer did not return performance data in 15s'); })]);
    data.push(JSON.parse(value)); console.log('Collected client', data.length);
  }
  await writeFile(`${output}/host-sample.json`, JSON.stringify({ metricsStart, checkpoints, data, errors }));
  let events = [];
  if (profileEnabled) {
    const { profile } = await cdp.send('Profiler.stop');
    await writeFile(`${output}/cpu.cpuprofile`, JSON.stringify(profile));
    const tracingDone = new Promise(resolve => cdp.once('Tracing.tracingComplete', resolve));
    await cdp.send('Tracing.end');
    const { stream } = await tracingDone;
    const chunks = [];
    for (;;) {
      const chunk = await cdp.send('IO.read', { handle: stream, size: 1048576 });
      chunks.push(chunk.data);
      if (chunk.eof) break;
    }
    await cdp.send('IO.close', { handle: stream });
    const trace = chunks.join('');
    await writeFile(`${output}/trace.json`, trace);
    events = JSON.parse(trace).traceEvents;
  }
  if (process.env.PERF_EXPORT === '1') {
    const recording = await host.page.evaluate(() => window.__perfReplay?.recordingText ?? window.__perfCaptureApp?.exportRecording());
    if (recording) await writeFile(`${output}/recording.txt`, recording);
    const metadata = await host.page.evaluate(() => { if (!window.__perfReplay) return null; const { recordingText, ...metadata } = window.__perfReplay; return metadata; });
    await writeFile(`${output}/replay-metadata.json`, JSON.stringify(metadata, null, 2));
  }
  const marker = events.find(e => e.name === 'TimeStamp' && e.args?.data?.message === 'bombing-bad-perf-host');
  const traceMs = name => marker ? events.filter(e => e.pid === marker.pid && e.tid === marker.tid && e.name === name && e.ph === 'X').reduce((n,e) => n + (e.dur ?? 0)/1000, 0) : null;
  const summary = data.map(p => ({ overall: summarizeFrames(p.frames.filter(f=>f[0]<=seconds*1000)), windows: [0,5,10,30,60,120,180,240].filter(t=>t<seconds).map(t=>({ second: t, ...summarizeFrames(p.frames.filter(f=>f[0]>=t*1000 && f[0]<(t+5)*1000)) })), longTasks: p.longTasks.filter(t=>t.at<=seconds*1000).length, longTaskMs: p.longTasks.filter(t=>t.at<=seconds*1000).reduce((n,t)=>n+t.duration,0), updates: p.updates, finalTimeMs: p.latest?.matchTimeMs, completed: !!p.endMessage, transitions: p.transitions }));
  await cdp.send('HeapProfiler.collectGarbage');
  const postGcMetrics = await cdp.send('Performance.getMetrics');
  const captureLifecycle = await host.page.evaluate(() => window.__perfCaptureApp?.status ?? null);
  if (process.env.PERF_SCREENSHOTS === '1') await host.page.screenshot({ path: `${output}/after-measurement.png` });
  await writeFile(`${output}/raw.json`, JSON.stringify({ variant, count, seconds, workload, profileEnabled, hostFrameId, renderedClients: clients.length, map: process.env.PERF_MAP ?? null, browser: browser.version(), node: process.version, platform: process.platform, errors, metricsStart, checkpoints, paintMs: traceMs('Paint'), layoutMs: traceMs('Layout'), recalcMs: traceMs('UpdateLayoutTree'), postGcMetrics, captureLifecycle, data, summary }, null, 2));
  console.log(JSON.stringify({ variant, count, seconds, errors, summary }));
  if (workload === 'pickup' && (!data[0].transitions.block_destroyed || !data[0].transitions.pickup_spawned ||
    !data[0].transitions.pickup_collected || errors.length)) throw Error('Live block destruction and pickup were not both observed');
  if (process.env.PERF_REPLAY_UI === '1' && data[0].endMessage) {
    await host.page.locator('.watch-replay-btn').click();
    const clock = host.page.locator('.replay-overlay .clock-digits');
    await clock.waitFor({ timeout: 120000 });
    const initialClock = await clock.textContent();
    await host.page.locator('.replay-play-btn').click();
    await sleep(2200);
    await host.page.locator('.replay-play-btn').click();
    const pausedClock = await clock.textContent();
    if (pausedClock === initialClock) throw Error('Replay clock did not advance');
    await sleep(300);
    if (await clock.textContent() !== pausedClock) throw Error('Replay clock advanced while paused');
    await host.page.locator('.replay-restart-btn').click();
    if (await clock.textContent() !== initialClock) throw Error('Replay restart did not restore baseline');
    await host.page.locator('.replay-back-btn').click();
    if (await host.page.locator('.replay-overlay').count()) throw Error('Replay overlay was not disposed');
    await writeFile(`${output}/replay-ui.json`, JSON.stringify({ initialClock, pausedClock, restarted: true, closed: true, errors }));
    console.log('Replay UI play/pause/restart/back passed.');
  }
  if (process.env.PERF_REMATCH === '1' && data[0].endMessage) {
    const previousId = data[0].startMessage.matchId;
    const previousCaptureStatus = await host.page.evaluate(() => window.__perfCaptureApp?.status);
    if (previousCaptureStatus !== 'disposed') throw Error('Finished capture was not disposed');
    for (const client of clients) await client.page.locator('.play-again-btn').click();
    await until(() => host.page.evaluate(id => window.__perf.startMessage?.matchId !== id, previousId));
    const retainedId = await host.page.evaluate(() => window.__perfReplay?.matchId);
    if (retainedId !== previousId) throw Error('Previous replay lost before rematch completion');
    await until(() => host.page.evaluate(() => window.__perf.latest?.matchTimeMs >= 30000 || !!window.__perf.endMessage), 120000);
    for (const client of clients.slice(1)) await client.context.close();
    await until(() => host.page.evaluate(() => !!window.__perf.endMessage));
    const rematch = await host.page.evaluate(() => JSON.stringify(window.__perf));
    const text = await host.page.evaluate(() => window.__perfReplay?.recordingText);
    if (!text) throw Error('Rematch replay missing');
    await mkdir(`${output}/rematch`, { recursive: true });
    await writeFile(`${output}/rematch/raw.json`, JSON.stringify({ data: [JSON.parse(rematch)] }));
    await writeFile(`${output}/rematch/recording.txt`, text);
    await writeFile(`${output}/rematch/replay-metadata.json`, JSON.stringify(await host.page.evaluate(() => { const { recordingText, ...meta } = window.__perfReplay; return meta; }), null, 2));
    await cdp.send('HeapProfiler.collectGarbage');
    const rematchCaptureStatus = await host.page.evaluate(() => window.__perfCaptureApp?.status);
    if (rematchCaptureStatus !== 'disposed') throw Error('Rematch capture was not disposed');
    await writeFile(`${output}/rematch/lifecycle.json`, JSON.stringify({ previousCaptureStatus, rematchCaptureStatus, previousReplayRetained: true, postGcMetrics: await cdp.send('Performance.getMetrics') }));
    console.log('Rematch completed with fresh capture; previous replay retained until replacement.');
  }
  if (rematchCount) {
    if (!data[0].endMessage || process.env.PERF_SUICIDE !== '1') {
      throw Error('Repeated rematches require a completed natural-elimination scenario');
    }
    const rounds = [{ matchId: data[0].startMessage.matchId,
      capturedDurationMs: data[0].endMessage.matchTimeMs, wallDurationMs: data[0].endAt, heap: postGcMetrics }];
    for (let round = 1; round <= rematchCount; round++) {
      const previous = rounds.at(-1).matchId;
      for (const client of clients) await client.page.locator('.play-again-btn').click();
      await until(() => host.page.evaluate(id => window.__perf.startMessage?.matchId !== id, previous));
      if (await host.page.evaluate(() => window.__perfReplay?.matchId) !== previous) throw Error('Previous complete replay was lost before replacement');
      await until(() => host.page.evaluate(() => !!window.__perf.endMessage), 120000);
      const result = await host.page.evaluate(() => ({
        matchId: window.__perf.startMessage.matchId,
        capturedDurationMs: window.__perfReplay?.capturedDurationMs,
        wallDurationMs: window.__perf.endAt,
        captureDisposed: window.__perfCaptureApp?.status === 'disposed',
        complete: window.__perfReplay?.completeness === 'complete' && window.__perfReplay?.matchId === window.__perf.startMessage.matchId,
      }));
      if (!result.complete || !result.captureDisposed) throw Error('Rematch replay did not finalize cleanly');
      await cdp.send('HeapProfiler.collectGarbage');
      rounds.push({ ...result, heap: await cdp.send('Performance.getMetrics') });
      console.log(`Natural rematch ${round} completed with its own replay.`);
    }
    await writeFile(`${output}/repeated-rematches.json`, JSON.stringify({ rounds, errors }, null, 2));
  }
} finally {
  peer?.terminate();
  await browser.close();
}
