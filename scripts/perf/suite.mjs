import { spawn } from 'node:child_process';
import { once } from 'node:events';
const cases = process.argv.slice(2).map(value => value.split(':'));
const port = process.env.PERF_PORT ?? '3110';
const run = (args, env = process.env) => new Promise((resolve, reject) => {
  const child = spawn(process.execPath, args, { stdio: 'inherit', env });
  child.on('error', reject); child.on('exit', code => code === 0 ? resolve() : reject(Error(`${args.join(' ')} exited ${code}`)));
});
for (const [variant, players = '4', seconds = '65'] of cases) {
  const serverScript = process.env.PERF_SERVER_SCRIPT ?? 'scripts/perf/serve.ts';
  const server = spawn(process.env.PERF_SERVER_NODE ?? process.execPath, ['--import', 'tsx', serverScript, variant, port], { stdio: 'inherit' });
  try {
    let ready = false;
    for (let attempt = 0; attempt < 100 && !ready; attempt++) {
      try { ready = (await fetch(`http://127.0.0.1:${port}/health`)).ok; } catch {}
      if (!ready) await new Promise(resolve => setTimeout(resolve, 100));
    }
    if (!ready) throw Error('Performance server did not start');
    await run(['scripts/perf/browser.mjs', variant, players, seconds], { ...process.env, PERF_PORT: port });
  } finally {
    if (server.exitCode === null && server.signalCode === null) {
      const closed = once(server, 'exit');
      server.kill();
      await closed;
    }
  }
}
