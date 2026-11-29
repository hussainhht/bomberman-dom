import { readdir, readFile, writeFile } from 'node:fs/promises';
const root = 'test-results/replay';
const requestedHorizon = Number(process.argv[2]) || null;
const rows = [];
for (const name of await readdir(root)) {
  let raw; try { raw = JSON.parse(await readFile(`${root}/${name}/raw.json`, 'utf8')); } catch { continue; }
  const horizon = requestedHorizon ?? raw.seconds;
  const p = raw.data[0], frames = p.frames.filter(f => f[0] <= horizon * 1000).map(f => f[1]).sort((a,b)=>a-b);
  const mean = values => values.reduce((a,b)=>a+b,0)/values.length;
  const q = v => frames[Math.min(frames.length - 1, Math.floor(frames.length*v))];
  const start = Object.fromEntries(raw.metricsStart.metrics.map(m=>[m.name,m.value]));
  const checkpoints = raw.checkpoints.filter(c=>c.target<=horizon);
  const end = Object.fromEntries(checkpoints.at(-1).metrics.map(m=>[m.name,m.value]));
  const heaps = checkpoints.map(c => c.metrics.find(m=>m.name==='JSHeapUsedSize')?.value ?? 0);
  const tasks = p.longTasks.filter(t=>t.at<=horizon*1000);
  rows.push({ name, horizon, fps: 1000/mean(frames), medianMs:q(.5), p95Ms:q(.95), p99Ms:q(.99), low1Fps:1000/mean(frames.slice(-Math.max(1,Math.ceil(frames.length*.01)))), frames:frames.length,
    slowFrames:frames.filter(v=>v>25).length, slowPercent:100*frames.filter(v=>v>25).length/frames.length,
    estimatedMissedVsyncs:frames.reduce((n,v)=>n+Math.max(0,Math.round(v/(1000/60))-1),0),
    longTasks:tasks.length, longTaskMs:tasks.reduce((n,t)=>n+t.duration,0),
    metricIntervalSec:end.Timestamp-start.Timestamp, scriptMs:(end.ScriptDuration-start.ScriptDuration)*1000,
    scriptMsPerSec:(end.ScriptDuration-start.ScriptDuration)*1000/(end.Timestamp-start.Timestamp),
    layoutMs:(end.LayoutDuration-start.LayoutDuration)*1000, recalcMs:(end.RecalcStyleDuration-start.RecalcStyleDuration)*1000,
    tracePaintMs:raw.paintMs, heapStartMiB:heaps[0]/2**20, sampledPeakHeapMiB:Math.max(...heaps)/2**20, heapEndMiB:heaps.at(-1)/2**20,
    authoritativeAtLastSampleMs:checkpoints.at(-1).state.matchTimeMs, errors:raw.errors });
}
await writeFile(`${root}/summary${requestedHorizon ? `-${requestedHorizon}` : ''}.json`, JSON.stringify(rows,null,2));
console.table(rows.map(({name,fps,p95Ms,p99Ms,low1Fps,slowPercent,longTasks,sampledPeakHeapMiB,scriptMsPerSec})=>({name,fps,p95Ms,p99Ms,low1Fps,slowPercent,longTasks,sampledPeakHeapMiB,scriptMsPerSec})));
