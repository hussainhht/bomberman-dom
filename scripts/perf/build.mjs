// Diagnostic production variants only. Never changes application/dependency files.
import { build } from 'vite';
const variant = process.argv[2] ?? 'optimized';
const phase2 = /^phase2-[a-z0-9-]+$/.test(variant);
const phase3 = /^phase3-[a-z0-9-]+$/.test(variant);
if (!phase2 && !phase3 && variant !== 'optimized') throw Error('Unknown variant');
const expose = code => code
  .replace('this.app.startRecording(this.policy);', 'this.app.startRecording(this.policy); globalThis.__perfCaptureApp = this.app;')
  .replace('replayStore.saveReplay(replay);', 'replayStore.saveReplay(replay); globalThis.__perfReplay = replay;');
await build({
  configFile: false,
  build: { outDir: `test-results/replay/${variant}/dist`, emptyOutDir: true, sourcemap: phase2 || phase3 },
  plugins: [{ name: 'replay-diagnostic', enforce: 'pre', transform(code, id) {
    const path = id.replaceAll('\\', '/');
    if (phase3) {
      if (process.env.PERF_EXPOSE !== '1') return;
      if (path.endsWith('/src/client/replay/store.ts')) {
        const anchor = 'latestCompleteReplay = replay;';
        if (!code.includes(anchor)) throw Error('Replay store diagnostics could not be installed');
        return code.replace(anchor, `${anchor} globalThis.__perfReplay = replay;`);
      }
      if (path.endsWith('/src/client/app.ts')) {
        const anchor = 'let sessionController: ClientSessionController;';
        if (!code.includes(anchor)) throw Error('Capture diagnostics could not be installed');
        return code.replace(anchor, `${anchor} globalThis.__perfWorkerCapture = captureSession;`);
      }
      return;
    }
    if (process.env.PERF_EXPOSE === '1' && path.endsWith('/src/client/replay/recorder.ts')) return expose(code);
    if (process.env.PERF_CAPTURE_DISABLED === '1' && phase2 && path.endsWith('/src/client/replay/capture.ts')) {
      return code.replace('this.abortCapture();', 'this.abortCapture(); return false;');
    }
  } }],
});
