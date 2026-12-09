// Convert browser.mjs artifacts to one JSON record per run. Host trace totals
// require the CDP frame id or an explicit host marker in the trace.
import { readFile } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { SourceMap } from 'node:module';
import { basename, dirname, join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { parseArgs } from 'node:util';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    build: { type: 'string' },
    'no-trace': { type: 'boolean' },
    'refresh-hz': { type: 'string', default: '60' },
  },
});
const refreshHz = Number(values['refresh-hz']);
if (!positionals.length || !Number.isFinite(refreshHz) || refreshHz <= 0) {
  throw Error('Usage: node scripts/perf/phase2-analysis.mjs [--build dist-dir] [--no-trace] [--refresh-hz 60] RUN_DIR ...');
}

async function json(path, optional = false) {
  try {
    return JSON.parse(await readFile(path, 'utf8'));
  } catch (error) {
    if (optional && error.code === 'ENOENT') return null;
    throw error;
  }
}

const rounded = value => Number.isFinite(value) ? Math.round(value * 1000) / 1000 : null;
const total = values => values.reduce((sum, value) => sum + value, 0);
const mean = values => values.length ? total(values) / values.length : NaN;
const quantile = (sorted, q) => sorted[Math.max(0, Math.ceil(sorted.length * q) - 1)];
const metricValues = value => Object.fromEntries((value?.metrics ?? []).map(({ name, value }) => [name, value]));

function summarizeFrames(host, horizonMs) {
  if (!host) return null;
  const frames = host.frames.filter(([at]) => at <= horizonMs).map(([, interval]) => interval).sort((a, b) => a - b);
  const longTasks = host.longTasks.filter(({ at }) => at >= 0 && at <= horizonMs);
  const refreshInterval = 1000 / refreshHz;
  return {
    frames: frames.length,
    meanFps: rounded(1000 / mean(frames)),
    medianMs: rounded(quantile(frames, .5)),
    p95Ms: rounded(quantile(frames, .95)),
    p99Ms: rounded(quantile(frames, .99)),
    onePercentLowFps: rounded(1000 / mean(frames.slice(-Math.ceil(frames.length * .01)))),
    over25Ms: frames.filter(duration => duration > 25).length,
    estimatedMissedVsyncs: total(frames.map(duration => Math.max(0, Math.round(duration / refreshInterval) - 1))),
    assumedRefreshHz: refreshHz,
    longTasks: longTasks.length,
    longTaskMs: rounded(total(longTasks.map(({ duration }) => duration))),
    longestTaskMs: rounded(Math.max(0, ...longTasks.map(({ duration }) => duration))),
    authoritativeLogicalMs: host.endMessage?.matchTimeMs ?? host.latest?.matchTimeMs ?? null,
    endReceivedAfterMs: rounded(host.endReceivedAtMs),
    endDispatchMs: rounded(host.endProcessedAtMs - host.endReceivedAtMs),
    updates: host.updates ?? null,
    transitions: host.transitions ?? {},
  };
}

function summarizeMetrics(raw) {
  const first = metricValues(raw.metricsStart);
  const last = metricValues(raw.checkpoints?.at(-1));
  const seconds = last.Timestamp - first.Timestamp;
  if (!(seconds > 0)) return null;
  const delta = key => (last[key] - first[key]) * 1000;
  const heap = raw.checkpoints.map(point => metricValues(point).JSHeapUsedSize).filter(Number.isFinite);
  return {
    seconds: rounded(seconds),
    scriptMs: rounded(delta('ScriptDuration')),
    scriptMsPerWallSecond: rounded(delta('ScriptDuration') / seconds),
    layoutMs: rounded(delta('LayoutDuration')),
    styleMs: rounded(delta('RecalcStyleDuration')),
    mainThreadCpuMs: rounded(delta('ThreadTime')),
    initialHeapMiB: rounded(first.JSHeapUsedSize / 2 ** 20),
    sampledPeakHeapMiB: rounded(Math.max(...heap) / 2 ** 20),
    finalHeapMiB: rounded(last.JSHeapUsedSize / 2 ** 20),
    postGcHeapMiB: rounded(metricValues(raw.postGcMetrics).JSHeapUsedSize / 2 ** 20),
  };
}

function createSourceLookup(buildDir) {
  const maps = new Map();
  const locations = new Map();
  return async frame => {
    const { url, lineNumber, columnNumber, functionName } = frame;
    if (!url || lineNumber < 0) return { name: functionName || '(anonymous)', source: null };
    const key = `${url}:${lineNumber}:${columnNumber}:${functionName}`;
    if (locations.has(key)) return locations.get(key);
    if (!maps.has(url)) {
      let map = null;
      if (/^https?:/.test(url)) {
        const filename = basename(new URL(url).pathname);
        const contents = await json(join(buildDir, 'assets', `${filename}.map`), true);
        if (contents) map = { sourceMap: new SourceMap(contents), contents, sourceLines: new Map() };
      }
      maps.set(url, map);
    }
    const map = maps.get(url);
    const original = map?.sourceMap.findEntry(lineNumber, columnNumber);
    const source = original?.originalSource
      ?.replaceAll('\\', '/')
      .replace(/^(?:.*\/)?(src\/(?:client|game|shared)\/|node_modules\/Rel3c\/)/i, '$1');
    let location = { name: functionName || '(anonymous)', source: `${url}:${lineNumber + 1}:${columnNumber + 1}` };
    if (source) {
      if (!map.sourceLines.has(source)) {
        const scriptIndex = map.contents.sources.findIndex(path => path.replaceAll('\\', '/').endsWith(source));
        map.sourceLines.set(source, map.contents.sourcesContent?.[scriptIndex]?.split('\n') ?? []);
      }
      const sourceLine = map.sourceLines.get(source)[original.originalLine];
      const declaration = sourceLine?.match(/^\s*(?:(?:export|async)\s+)*function ([\w$]+)\s*\(/)?.[1]
        ?? sourceLine?.match(/^\s*(?:export\s+)?(?:const|let) ([\w$]+)\s*=\s*(?:async\s+)?(?:\([^)]*\)|[\w$]+)\s*=>/)?.[1];
      location = { name: original.name || declaration || location.name, source: `${source}:${original.originalLine + 1}:${original.originalColumn + 1}` };
    }
    locations.set(key, location);
    return location;
  };
}

function profileGroup(location) {
  const { name, source } = location;
  if (/^\((idle|program|garbage collector)\)$/.test(name)) return name;
  if (name === 'syncTick' || (source?.includes('src/client/app.ts:') && /syncTick/.test(name))) return 'application animation callback';
  if (name === 'recordUpdate' || name === 'recordEnd' || name === 'startCapture' || source?.includes('src/client/replay/')) return 'application replay';
  if (name === 'onmessage' || name.endsWith('.onmessage') || source?.includes('src/client/network/')) return 'WebSocket handler';
  if (source?.includes('src/client/arena/movement-sync.ts:')) return 'prediction and interpolation';
  if (source?.includes('src/client/arena/scene-equality.ts:') || name === 'compareDepth') return 'scene comparison and depth order';
  if (source?.includes('/runtime/dom/renderer.js:')) return 'Rel3c DOM and render';
  if (source?.includes('/runtime/scheduler.js:')) return 'Rel3c scheduler';
  if (source?.includes('/runtime/reactivity/')) return 'Rel3c reactivity';
  if (source?.includes('/runtime/state/') || source?.includes('/runtime/actions/')) return 'Rel3c state and actions';
  if (source?.includes('/runtime/serialization/') || source?.includes('/runtime/recording/')) return 'Rel3c serialization and recording';
  return null;
}

async function summarizeProfile(profile, lookup) {
  if (!profile) return null;
  const nodes = new Map();
  const parents = new Map();
  for (const node of profile.nodes) {
    nodes.set(node.id, await lookup(node.callFrame));
    for (const id of node.children ?? []) parents.set(id, node.id);
  }
  const leaves = new Map();
  const inclusive = new Map();
  const exclusive = new Map();
  const add = (table, key, delta, location = {}) => {
    if (!table.has(key)) table.set(key, { ...location, microseconds: 0, samples: 0 });
    const entry = table.get(key);
    entry.microseconds += delta;
    entry.samples++;
  };
  for (const [index, id] of profile.samples.entries()) {
    const delta = profile.timeDeltas[index];
    if (!Number.isFinite(delta) || delta < 0) continue;
    const leaf = nodes.get(id);
    if (!leaf) continue;
    add(leaves, `${leaf.source ?? ''}\0${leaf.name}`, delta, leaf);
    const group = profileGroup(leaf) ?? 'unclassified';
    add(exclusive, group, delta, { group });
    const stack = new Set();
    for (let cursor = id; cursor !== undefined; cursor = parents.get(cursor)) {
      const label = profileGroup(nodes.get(cursor));
      if (label) stack.add(label);
    }
    for (const label of stack) add(inclusive, label, delta, { group: label });
  }
  const seconds = (profile.endTime - profile.startTime) / 1e6;
  const rank = (table, count = table.size) => [...table.values()]
    .sort((a, b) => b.microseconds - a.microseconds).slice(0, count)
    .map(({ microseconds, ...row }) => ({ ...row, sampledMs: rounded(microseconds / 1000), sampledMsPerWallSecond: rounded(microseconds / 1000 / seconds) }));
  return {
    seconds: rounded(seconds),
    samples: profile.samples.length,
    exclusiveLeafFunctions: rank(leaves, 30),
    exclusiveLeafGroups: rank(exclusive),
    inclusiveStackGroups: rank(inclusive),
    // The interval between V8 samples is elapsed time. CDP ThreadTime and
    // trace tdur provide CPU measurements without that attribution assumption.
    durations: 'Sample-interval weighted elapsed estimates. Inclusive groups overlap and must not be added.',
  };
}

function intervalTotal(intervals) {
  intervals.sort((a, b) => a[0] - b[0]);
  let end = -Infinity;
  let measured = 0;
  for (const [start, nextEnd] of intervals) {
    measured += Math.max(0, nextEnd - Math.max(start, end));
    end = Math.max(end, nextEnd);
  }
  return measured;
}

function traceIntervals(complete) {
  const cpu = complete.filter(event => Number.isFinite(event.tts) && Number.isFinite(event.tdur));
  const wallDurations = complete.map(event => event.dur / 1000).sort((a, b) => a - b);
  const cpuDurations = cpu.map(event => event.tdur / 1000).sort((a, b) => a - b);
  return {
    events: complete.length,
    inclusiveWallMs: rounded(intervalTotal(complete.map(event => [event.ts, event.ts + event.dur])) / 1000),
    inclusiveCpuMs: cpu.length ? rounded(intervalTotal(cpu.map(event => [event.tts, event.tts + event.tdur])) / 1000) : null,
    p95WallMs: rounded(quantile(wallDurations, .95)),
    p95CpuMs: rounded(quantile(cpuDurations, .95)),
  };
}

// CDP writes one trace event per line. Stream this format so full matches do
// not require a several-hundred-MB string plus the entire parsed trace in RAM.
async function* traceEvents(path) {
  const input = createReadStream(path, { encoding: 'utf8' });
  const lines = createInterface({ input, crlfDelay: Infinity });
  let header = true;
  try {
    for await (const line of lines) {
      if (header) {
        header = false;
        if (line === '{"traceEvents":[') continue;
        yield* JSON.parse(line).traceEvents;
        break;
      }
      const metadata = line.lastIndexOf('],"metadata":');
      const event = (metadata < 0 ? line : line.slice(0, metadata)).replace(/,$/, '');
      if (event.startsWith('{')) yield JSON.parse(event);
      if (metadata >= 0 || line.startsWith(']')) break;
    }
  } finally {
    lines.close();
    input.destroy();
  }
}

async function summarizeTrace(path, raw, lookup) {
  const threads = new Set();
  const matched = new Set();
  const retained = new Map();
  const names = new Set(['FireAnimationFrame', 'UpdateLayoutTree', 'Layout', 'Paint', 'MinorGC',
    'MajorGC', 'V8.GC_MC_INCREMENTAL', 'WebSocketReceive', 'FunctionCall']);
  try {
    for await (const event of traceEvents(path)) {
      const key = `${event.pid}:${event.tid}`;
      if (event.name === 'thread_name' && event.args?.name === 'CrRendererMain') threads.add(key);
      const data = event.args?.data;
      if ((raw.hostFrameId && (data?.frame ?? event.args?.beginData?.frame) === raw.hostFrameId)
        || (event.name === 'TimeStamp' && data?.message === 'bombing-bad-perf-host')) matched.add(key);
      if (threads.has(key) && names.has(event.name) && ['X', 'I'].includes(event.ph)) {
        if (!retained.has(key)) retained.set(key, []);
        retained.get(key).push(event);
      }
    }
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
  const candidates = [...matched].filter(key => threads.has(key));
  const host = candidates.length === 1 ? candidates[0] : threads.size === 1 ? [...threads][0] : null;
  if (!host) return { unavailable: 'Ambiguous host renderer thread in this trace. Capture Page.getFrameTree().frameTree.frame.id.' };
  const hostEvents = retained.get(host) ?? [];
  const summarize = select => traceIntervals(hostEvents.filter(event => event.ph === 'X' && select(event)));
  const calls = new Map();
  for (const event of hostEvents) {
    const data = event.args?.data;
    if (event.name !== 'FunctionCall' || event.ph !== 'X' || !data) continue;
    const { name, source } = await lookup({ ...data, lineNumber: data.lineNumber - 1, columnNumber: data.columnNumber - 1 });
    const key = `${name}:${source}`;
    if (!calls.has(key)) calls.set(key, { name, source, events: [] });
    calls.get(key).events.push(event);
  }
  const callbackFunctions = [...calls.values()]
    .map(({ name, source, events }) => ({ name, source, ...traceIntervals(events) }))
    .sort((a, b) => b.inclusiveWallMs - a.inclusiveWallMs).slice(0, 12);
  const ws = hostEvents.filter(event => event.name === 'WebSocketReceive');
  return {
    host,
    hostSelection: candidates.length === 1 ? 'CDP page frame or marker' : 'single renderer main thread',
    animationCallbacks: summarize(event => event.name === 'FireAnimationFrame'),
    style: summarize(event => event.name === 'UpdateLayoutTree'),
    layout: summarize(event => event.name === 'Layout'),
    paint: summarize(event => event.name === 'Paint'),
    minorMajorGc: summarize(event => event.name === 'MinorGC' || event.name === 'MajorGC'),
    incrementalGc: summarize(event => event.name === 'V8.GC_MC_INCREMENTAL'),
    webSocketDispatch: summarize(event => event.name === 'FunctionCall' && /(?:^|\.)onmessage$/.test(event.args?.data?.functionName ?? '')),
    webSocketReceives: ws.length,
    webSocketReceivedBytes: total(ws.map(event => event.args?.data?.dataLength ?? 0)),
    callbackFunctions,
    compositorDroppedFrames: null,
    scope: 'Host renderer main thread only. Categories overlap across the trace. Socket receipt events do not provide wire or queue latency. Main-thread paint events do not measure compositor drops.',
  };
}

const results = [];
for (const pathname of positionals) {
  const directory = resolve(pathname);
  const raw = await json(join(directory, 'raw.json'));
  const profile = raw.profileEnabled === false ? null : await json(join(directory, 'cpu.cpuprofile'), true);
  const buildDir = values.build ?? join(dirname(directory), raw.variant, 'dist');
  const lookup = createSourceLookup(buildDir);
  results.push({
    directory: pathname,
    browser: raw.browser,
    clients: raw.count,
    requestedSeconds: raw.seconds,
    profiled: Boolean(profile),
    frames: summarizeFrames(raw.data?.[0], (raw.seconds ?? Infinity) * 1000),
    cdp: summarizeMetrics(raw),
    profile: await summarizeProfile(profile, lookup),
    trace: values['no-trace'] || raw.profileEnabled === false
      ? null : await summarizeTrace(join(directory, 'trace.json'), raw, lookup),
    errors: raw.errors ?? [],
  });
}
console.log(JSON.stringify(results, null, 2));
