// Isolate the public framework checkpoint hash (validation + its JS SHA-256).
// Unlike the reference native hash in recorder.mjs this hashes current state,
// not accumulated recording text. No private runtime import is used.
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { mkdir, writeFile } from 'node:fs/promises';
const sizes = [100, 500, 1000, 5000, 10000], samples = [];
for (const [label, entry] of [['stale', 'tmp/rel3c-stale/src/index.js'], ['fixed', 'node_modules/Rel3c/src/index.js']]) {
  const { createApp, createActionSchema, hashSnapshot } = await import(pathToFileURL(resolve(entry)).href);
  const schema = createActionSchema({ version: 'perf/1' })(({ action }) => ({ set: action(value => typeof value === 'number', (d, n) => { d.n = n; }) }));
  const app = createApp({ schema, initialState: { n: 0, text: 'fixed state' } });
  try {
    for (let count = 1; count <= sizes.at(-1); count++) {
      app.actions.set(count);
      if (!sizes.includes(count)) continue;
      const snapshot = app.snapshot();
      for (let warm = 0; warm < 10; warm++) hashSnapshot(snapshot);
      const start = performance.now();
      for (let sample = 0; sample < 100; sample++) hashSnapshot(snapshot);
      samples.push({ label, count, snapshotBytes: Buffer.byteLength(snapshot), samples: 100, publicHashMeanMs: (performance.now() - start) / 100 });
    }
  } finally { app.dispose(); }
}
await mkdir('test-results/replay', { recursive: true });
await writeFile('test-results/replay/checkpoint-hash.json', JSON.stringify({ node: process.version, samples }, null, 2));
console.table(samples);
