// Public API benchmark: one growing session per revision; status sampled at the
// requested sizes rather than doubling the old quadratic cost on every append.
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import os from 'node:os';
const samples = [], sizes = [100, 500, 1000, 5000, 10000];
for (const [label, entry] of [['stale', 'tmp/rel3c-stale/src/index.js'], ['fixed', 'node_modules/Rel3c/src/index.js']]) {
  const { createApp, createActionSchema, readRecording } = await import(pathToFileURL(resolve(entry)).href);
  const schema = createActionSchema({ version: 'perf/1' })(({ action }) => ({ set: action(value => typeof value === 'number', (d, n) => { d.n = n; }) }));
  global.gc?.();
  const heapBefore = process.memoryUsage().heapUsed;
  const app = createApp({ schema, initialState: { n: 0, text: 'fixed state' } });
  app.startRecording({ mode: 'session', maxActions: 100000, maxBytes: 67108864, keyframeInterval: 600 });
  const append = [];
  let encodedBytes = 0, encodeCalls = 0, statusEncodedBytes = 0, phase = 'append';
  const originalEncode = TextEncoder.prototype.encode;
  TextEncoder.prototype.encode = function (...args) {
    const out = originalEncode.apply(this, args);
    if (phase === 'append') { encodedBytes += out.length; encodeCalls++; }
    if (phase === 'status') statusEncodedBytes += out.length;
    return out;
  };
  try {
    for (let count = 1; count <= sizes.at(-1); count++) {
      phase = 'append'; const appendStart = performance.now(); app.actions.set(count); append.push(performance.now() - appendStart);
      if (count % 1000 === 0) console.log(`${label}: ${count} appends`);
      if (!sizes.includes(count)) continue;
      const heapAfterAppend = process.memoryUsage().heapUsed;
      phase = 'status'; const status = [];
      for (let n = 0; n < 3; n++) { const start = performance.now(); void app.recording; status.push(performance.now() - start); }
      phase = 'other';
      if (count === sizes.at(-1)) app.stopRecording();
      let start = performance.now(); const text = app.exportRecording(); const serializationMs = performance.now() - start;
      start = performance.now(); new TextEncoder().encode(text); const encodingMs = performance.now() - start;
      // Reference cost only: framework uses its own JS SHA-256 on checkpoints.
      start = performance.now(); createHash('sha256').update(text).digest('hex'); const referenceHashMs = performance.now() - start;
      start = performance.now(); const log = readRecording(text); const importMs = performance.now() - start;
      const mean = a => a.reduce((x,y)=>x+y,0)/a.length;
      const result = { label, count, records: log.records.length, appendMeanMs: mean(append), first100AppendMs: mean(append.slice(0,100)), last100AppendMs: mean(append.slice(-100)), statusMeanMs: mean(status), totalAppendMs: append.reduce((a,b)=>a+b,0), serializationMs, encodingMs, referenceHashMs, importMs, encodedBytes, encodeCalls, statusEncodedBytes, wireBytes: Buffer.byteLength(text), heapBefore, heapAfterAppend, heapAfterImport: process.memoryUsage().heapUsed };
      samples.push(result); console.log(JSON.stringify(result));
      await mkdir('test-results/replay', { recursive: true });
      await writeFile('test-results/replay/recorder.json', JSON.stringify({ node: process.version, cpu: os.cpus()[0].model, statusSamples: 3, samples }, null, 2));
    }
  } finally { TextEncoder.prototype.encode = originalEncode; app.dispose(); }
}
