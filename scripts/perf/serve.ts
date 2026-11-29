import { resolve } from 'node:path';
import { monitorEventLoopDelay, performance } from 'node:perf_hooks';
import { createApplication } from '../../src/server/application.js';
const variant = process.argv[2] ?? 'fixed';
const port = Number(process.argv[3] ?? 3100);
const app = await createApplication({ frontendDir: resolve(`test-results/replay/${variant}/dist`), enableOrchestrator: true });
await app.listen({ host: '127.0.0.1', port });
console.log(`${variant}: http://127.0.0.1:${port}`);
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, () => void app.close());

// Only the lifecycle benchmark starts this process with an IPC channel.
if (process.send) {
  const delay = monitorEventLoopDelay({ resolution: 10 });
  delay.enable();
  process.on('message', (message: { command?: string; id?: number; gc?: boolean }) => {
    if (message.command === 'sample') {
      if (message.gc) global.gc?.();
      process.send?.({ id: message.id, atMs: performance.now(), memory: process.memoryUsage(),
        cpu: process.cpuUsage(), utilization: performance.eventLoopUtilization(),
        delayMs: { p95: delay.percentile(95) / 1e6, max: delay.max / 1e6 },
        resources: process.getActiveResourcesInfo(), sockets: app.transport.clients.size,
        timing: app.orchestrator?.getMatchTiming(), });
      delay.reset();
    } else if (message.command === 'close') {
      delay.disable();
      void app.close().finally(() => process.disconnect());
    }
  });
  process.on('disconnect', () => { delay.disable(); void app.close(); });
}
