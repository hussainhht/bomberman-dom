// Diagnostic production variants only. Never changes application/dependency files.
import { build } from 'vite';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
const variant = process.argv[2] ?? 'baseline';
const phase2 = /^phase2-[a-z0-9-]+$/.test(variant);
const phase3 = /^phase3-[a-z0-9-]+$/.test(variant);
if (!phase2 && !phase3 && !['baseline', 'disabled', 'no-status', 'fixed', 'optimized', 'legacy'].includes(variant)) throw Error('Unknown variant');
const expose = code => code
  .replace('this.app.startRecording(this.policy);', 'this.app.startRecording(this.policy); globalThis.__perfCaptureApp = this.app;')
  .replace('replayStore.saveReplay(replay);', 'replayStore.saveReplay(replay); globalThis.__perfReplay = replay;');
await build({
  configFile: false,
  resolve: phase2 || phase3 ? undefined : { alias: { Rel3c: resolve(['fixed', 'optimized'].includes(variant) ? 'node_modules/Rel3c/src/index.js' : 'tmp/rel3c-stale/src/index.js') } },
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
    const files = ['src/client/replay/capture.ts', 'src/client/replay/recorder.ts', 'src/client/replay/match-schema.ts', 'src/client/replay/player.ts', 'src/client/replay/types.ts', 'src/client/app.ts', 'src/client/state.ts', 'src/client/arena/map-pieces.ts', 'src/client/arena/desert-terrain.ts', 'src/client/arena/match-consumer.ts'];
    const file = files.find(file => path.endsWith('/' + file));
    if (!file) return;
    if (variant === 'optimized' || phase2) {
      if (process.env.PERF_EXPOSE === '1' && file.endsWith('/recorder.ts')) return expose(code);
      if (process.env.PERF_CAPTURE_DISABLED === '1' && phase2 && file.endsWith('/capture.ts')) {
        return code.replace('this.abortCapture();', 'this.abortCapture(); return false;');
      }
      return;
    }
    code = execFileSync('git', ['show', `169291e:${file}`], { encoding: 'utf8' });
    if (process.env.PERF_EXPOSE === '1' && file.endsWith('/recorder.ts')) code = expose(code);
    if (file.endsWith('/capture.ts')) {
      if (variant === 'disabled') code = code.replace('this.abortCapture();', 'this.abortCapture(); return false;');
      if (variant === 'no-status') {
        const changed = code.replace(/    const status = this.recorder.getStatus\(\);[\s\S]*?\n    this.app.actions.updateMatch/, '    this.app.actions.updateMatch');
        if (changed === code) throw Error('Diagnostic status removal did not match source');
        code = changed;
      }
    }
    return code;
  } }],
});
