// Node 24. Build phase2-terrain and save the pre-change phase2-baseline first.
// Set BROWSER_AUTOMATION_MODULE and optionally PERF_BROWSER_EXECUTABLE.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { setTimeout as wait } from 'node:timers/promises';

const common = {
  ...process.env,
  PERF_PROFILE: '0',
  PERF_MAP: 'super_meth_lab',
  PERF_HELD: '0',
  PERF_SUICIDE: '0',
  PERF_UNTIL_END: '0',
  PERF_REMATCH: '0',
  PERF_REMATCH_COUNT: '0',
  PERF_EXPORT: '0',
  PERF_REPLAY_UI: '0',
  PERF_FINISH: '0',
  PERF_PROTOCOL_PEER: '0',
  PERF_CAPTURE_DISABLED: '0',
};
delete common.PERF_ORIGIN;

function run(args, overrides = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, { env: { ...common, ...overrides }, stdio: 'inherit' });
    child.on('error', reject);
    child.on('exit', code => code === 0 ? resolve() : reject(Error(`${args.join(' ')} exited ${code}`)));
  });
}

function sample(spec, label, overrides = {}) {
  return run(['scripts/perf/suite.mjs', spec], { PERF_RUN_LABEL: label, ...overrides });
}

async function stop(child) {
  if (child.exitCode === null && child.signalCode === null) {
    const done = once(child, 'exit');
    child.kill();
    await done;
  }
}

async function ready(url) {
  for (let attempt = 0; attempt < 100; attempt++) {
    try {
      if ((await fetch(url)).ok) return;
    } catch {}
    await wait(100);
  }
  throw Error(`Server did not become ready at ${url}`);
}

const selection = new Set(process.argv.slice(2));
for (const name of selection) {
  if (!['compare', 'idle', 'dev', 'rematch'].includes(name)) throw Error(`Unknown case ${name}`);
}
const includes = name => !selection.size || selection.has(name);
if (includes('compare')) {
  await sample('phase2-baseline:4:35', 'unprofiled');
  await sample('phase2-terrain:4:35', 'unprofiled');
  await run(['scripts/perf/build.mjs', 'phase2-capture-disabled'], { PERF_CAPTURE_DISABLED: '1' });
  await sample('phase2-capture-disabled:4:35', 'unprofiled');
}
const idle = { PERF_WORKLOAD: 'idle', PERF_MAP: 'desert_rv' };
if (includes('idle')) {
  await sample('phase2-terrain:2:12', 'idle-two-renderers', idle);
  await sample('phase2-terrain:2:12', 'idle-one-renderer', { ...idle, PERF_PROTOCOL_PEER: '1' });
}
if (includes('dev')) {
  const serverPort = '3121';
  const viteOrigin = 'http://127.0.0.1:5178/';
  const backend = spawn(process.execPath, ['--import', 'tsx', 'scripts/perf/serve.ts', 'phase2-terrain', serverPort],
    { env: common, stdio: 'inherit' });
  const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--port', '5178'],
    { env: { ...common, SERVER_PORT: serverPort }, stdio: 'inherit' });
  try {
    await ready(`http://127.0.0.1:${serverPort}/health`);
    await ready(viteOrigin);
    await run(['scripts/perf/browser.mjs', 'phase2-dev', '2', '12'],
      { ...idle, PERF_ORIGIN: viteOrigin, PERF_RUN_LABEL: 'idle-two-renderers' });
  } finally {
    await Promise.all([stop(vite), stop(backend)]);
  }
}
if (includes('rematch')) {
  await sample('phase2-terrain:4:60', 'rematches', {
    PERF_MAP: 'desert_rv', PERF_WORKLOAD: 'idle', PERF_SUICIDE: '1',
    PERF_UNTIL_END: '1', PERF_REMATCH_COUNT: '2', PERF_EXPORT: '1',
  });
  await run(['--import', 'tsx', 'scripts/perf/verify-replay.ts', 'test-results/replay/phase2-terrain-4-60-rematches']);
}
