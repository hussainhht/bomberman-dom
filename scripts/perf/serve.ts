import { resolve } from 'node:path';
import { createApplication } from '../../src/server/application.js';
const variant = process.argv[2] ?? 'fixed';
const port = Number(process.argv[3] ?? 3100);
const app = await createApplication({ frontendDir: resolve(`test-results/replay/${variant}/dist`), enableOrchestrator: true });
await app.listen({ host: '127.0.0.1', port });
console.log(`${variant}: http://127.0.0.1:${port}`);
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, () => void app.close());
