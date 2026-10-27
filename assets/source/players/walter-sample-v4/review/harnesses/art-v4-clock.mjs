import assert from 'node:assert/strict';
import {chromium} from '/private/tmp/bombing-bad-heart-browser/node_modules/playwright/index.mjs';
const b=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
try{
 const p=await b.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(()=>{
  const raf=requestAnimationFrame,caf=cancelAnimationFrame;window.suppliedFrames=new Map();window.frameId=-1;
  window.requestAnimationFrame=fn=>{if(fn.toString().includes('artReview')){const id=frameId--;suppliedFrames.set(id,fn);return id}return raf(fn)};
  window.cancelAnimationFrame=id=>{if(id<0)suppliedFrames.delete(id);else caf(id)};
 });
 await p.goto('http://127.0.0.1:5173/',{waitUntil:'networkidle'});
 const report=await p.evaluate(async()=>{
  const initial=(await import(document.querySelector('script[src*="main.ts"]').src)).app;initial.dispose();
  const {createArenaFixtureApp}=await import('/src/client/arena/app.ts');const source=await(await fetch('/src/client/arena/app.ts')).text();const entry=source.match(/from \"([^\"]*Rel3c[^\"]*)\"/)[1];const {createDiagnostics}=await import(entry);
  let current,diag,baselineVersion;
  const mount=review=>{
   Object.defineProperty(performance,'now',{configurable:true,value:()=>1000});
   try{current=createArenaFixtureApp(document.getElementById('app'),{artReview:review});diag=createDiagnostics(current);current.mount(document.getElementById('app'))}finally{delete performance.now}
   baselineVersion=current.stateVersion;
  };
  const fire=at=>{const [id,fn]=suppliedFrames.entries().next().value;suppliedFrames.delete(id);fn(at);current.flush();return {at,frame:current.state.artReview.frame,pending:suppliedFrames.size,commits:current.stateVersion-baselineVersion}};
  const dispose=()=>{current.dispose();return {pending:suppliedFrames.size,resources:diag.snapshot().resources}};
  mount({version:'v4',pose:'walk',facing:'down'});
  const samples=[1119,1120,1240,1360,1480,1600,1720,1800,5000,5000].map(fire);
  const stale=suppliedFrames.values().next().value;const retired=dispose();
  mount({version:'v2',pose:'walk',facing:'up'});const before={frame:current.state.artReview.frame,commits:current.stateVersion-baselineVersion,pending:suppliedFrames.size};stale(100000);const after={frame:current.state.artReview.frame,commits:current.stateVersion-baselineVersion,pending:suppliedFrames.size};
  const legacy=[1120,1240].map(fire);const legacyRetired=dispose();
  mount({version:'v4',pose:'idle',facing:'left'});const idlePending=suppliedFrames.size;const idleRetired=dispose();
  mount(null);const ordinaryPending=suppliedFrames.size;const ordinaryRetired=dispose();
  return {samples,retired,before,after,legacy,legacyRetired,idlePending,idleRetired,ordinaryPending,ordinaryRetired};
 });
 assert.deepEqual(report.samples.map(v=>v.frame),[0,1,2,3,4,5,0,0,3,3]);
 assert.deepEqual(report.samples.map(v=>v.commits),[0,1,2,3,4,5,6,6,7,7]);
 assert.ok(report.samples.every(v=>v.pending===1));assert.deepEqual(report.before,report.after);
 assert.deepEqual(report.legacy.map(v=>v.frame),[1,0]);
 for(const key of ['retired','legacyRetired','idleRetired','ordinaryRetired']){assert.equal(report[key].pending,0);assert.ok(Object.values(report[key].resources).every(v=>v===0))}
 assert.equal(report.idlePending,0);assert.equal(report.ordinaryPending,0);assert.deepEqual(errors,[]);
 console.log(JSON.stringify({browser:b.version(),suppliedClock:true,report,errors},null,2));
}finally{await b.close()}
