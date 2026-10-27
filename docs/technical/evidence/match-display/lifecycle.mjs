import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {chromium} from '/private/tmp/bombing-bad-heart-browser/node_modules/playwright/index.mjs';
const out='/private/tmp/bombing-bad-match-display-20261016';const check=await readFile(`${out}/check-page.js`,'utf8');
const b=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});const reports=[],errors=[];
try {const p=await b.newPage();await p.addInitScript(()=>{const raf=requestAnimationFrame,caf=cancelAnimationFrame;window.artPending=new Map();window.requestAnimationFrame=fn=>{const id=raf(now=>{artPending.delete(id);fn(now)});if(fn.toString().includes('artReview'))artPending.set(id,fn);return id};window.cancelAnimationFrame=id=>{artPending.delete(id);caf(id)}});p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 await p.goto('http://127.0.0.1:5196/?art=walter-v4&pose=walk&facing=down',{waitUntil:'networkidle'});await p.evaluate(async()=>window.testApp=(await import(document.querySelector('script[src*="main.ts"]').src)).app);
 const lifecycle=await p.evaluate(async()=>{
  testApp.dispose();const {createArenaFixtureApp}=await import('/src/client/arena/app.ts');const source=await(await fetch('/src/client/arena/app.ts')).text();const entry=source.match(/from "([^"]*Rel3c[^"]*)"/)[1];const {createDiagnostics}=await import(entry);
  const results=[];window.tasks=new Map();window.callbacks=[];let id=0;
  for(let n=0;n<5;n++){
   let calls=0;const current=createArenaFixtureApp(document.getElementById('app'),{artReview:{version:'v4',pose:'walk',facing:'down'},typographySample:true,scheduler:{after:(delay,fn)=>{const key=++id;tasks.set(key,fn);callbacks.push(fn);return()=>tasks.delete(key)}},commandsFor:()=>({move:()=>calls++,bomb:()=>calls++})});const diag=createDiagnostics(current);current.mount(document.getElementById('app'));current.actions.toggleMatchSamples();current.actions.matchExample("winner");current.actions.resize({width:1280,height:720});current.flush();
   const a=document.querySelector('.arena');a.focus();a.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyW',key:'w',bubbles:true}));const detached=document.querySelector('[aria-label="Reset match samples"]');const before=calls;const pendingBefore=artPending.size;const stale=artPending.values().next().value;current.dispose();const after=calls;if(stale)stale(performance.now()+10000);for(const fn of callbacks)fn();detached.click();a.dispatchEvent(new KeyboardEvent('keydown',{code:'Space',key:' ',bubbles:true}));
   results.push({before,after,final:calls,pendingBefore,pendingAfter:artPending.size,tasks:tasks.size,resources:diag.snapshot().resources,removed:document.querySelector('main')===null});
  }return results;
 });
 for(const r of lifecycle){assert.equal(r.final,r.after);assert.equal(r.tasks,0);assert.equal(r.removed,true);assert.equal(r.pendingBefore,1);assert.equal(r.pendingAfter,0);assert.ok(Object.values(r.resources).every(v=>v===0))}
 for(const r of lifecycle)assert.ok(r.before>0);const result=JSON.parse(await readFile(`${out}/chrome-results.json`,'utf8'));result.lifecycle=lifecycle;result.activeInputDisposal=true;await writeFile(`${out}/chrome-results.json`,JSON.stringify(result,null,2));console.log('Chrome active input disposals PASS',lifecycle);
}finally{await b.close()}
