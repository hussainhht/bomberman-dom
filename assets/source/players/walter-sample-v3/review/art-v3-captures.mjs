import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
const out='/Users/baderal3foo/git/reboot01/Projects/bomberman-dom/assets/source/players/walter-sample-v3/review';
await mkdir(`${out}/frames`,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
const reports=[];
try{
 const p=await browser.newPage();const errors=[];
 p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 await p.addInitScript(()=>{
  const raf=requestAnimationFrame,caf=cancelAnimationFrame;window.artPending=new Map();
  window.requestAnimationFrame=fn=>{const id=raf(now=>{artPending.delete(id);fn(now)});if(fn.toString().includes('artReview'))artPending.set(id,fn);return id};
  window.cancelAnimationFrame=id=>{artPending.delete(id);caf(id)};
 });
 for(const [width,height] of [[1920,1080],[1280,720],[1024,576]])for(const facing of ['up','right','down','left'])for(const version of ['v1','v2','v3'])for(const scene of ['corners','crowd']){
  await p.setViewportSize({width,height});
  await p.goto(`http://127.0.0.1:5174/?art=walter-${version}&pose=walk&facing=${facing}`,{waitUntil:'networkidle'});
  await p.waitForFunction(()=>getComputedStyle(document.querySelector('.design-stage')).visibility==='visible');
  await p.getByRole('button',{name:'Show four players',exact:true}).click();await p.waitForFunction(()=>document.querySelectorAll('.player-card').length===4);
  if(scene==='crowd'){await p.getByRole('button',{name:'Apply sample update',exact:true}).click();await p.waitForFunction(()=>document.querySelector('.sample-status').textContent.includes('crowd'))}
  const columns=version==='v3'?6:2;
  const native=await p.evaluate(async({columns})=>{
   window.reviewApp=(await import(document.querySelector('script[src*="main.ts"]').src)).app;
   const baselineVersion=reviewApp.stateVersion;
   const sequence=[];const start=performance.now();
   await new Promise(resolve=>{const inspect=now=>{const frame=Number(getComputedStyle(document.querySelector('.walter-review-sprite')).backgroundPositionX.replace('px',''))/-48;if(sequence.at(-1)!==frame)sequence.push(frame);if(now-start>=columns*120+260)resolve();else requestAnimationFrame(inspect)};requestAnimationFrame(inspect)});
   const commitCount=reviewApp.stateVersion-baselineVersion;const elapsed=performance.now()-start;const pending=artPending.size;
   for(const id of artPending.keys())cancelAnimationFrame(id);
   return {sequence,commitCount,elapsed,pending};
  },{columns});
  assert.deepEqual([...new Set(native.sequence)].sort(),Array.from({length:columns},(_,i)=>i),JSON.stringify({width,facing,version,scene,native}));
  assert.ok(native.sequence.some((frame,i)=>i>0&&native.sequence[i-1]===columns-1&&frame===0),'native wrap observed');
  assert.ok(native.commitCount<=Math.ceil(native.elapsed/120)+2,'bounded native actions');
  assert.ok(native.sequence.every(frame=>frame>=0&&frame<columns),'metadata-bounded frames');
  assert.equal(native.pending,1);
  const r=await p.locator('[data-entity="example-walter"]').boundingBox(),s=width/1280;
  const clip={x:r.x-32*s,y:r.y-24*s,width:112*s,height:112*s};
  for(let frame=0;frame<columns;frame++){
   await p.evaluate(frame=>{reviewApp.actions.artFrame(frame);reviewApp.flush()},frame);
   assert.equal(await p.locator('.walter-review-sprite').evaluate(e=>Number(getComputedStyle(e).backgroundPositionX.replace('px',''))),frame===0?0:-48*frame);
   await p.screenshot({path:`${out}/frames/${width}-${facing}-${version}-${scene}-${frame}.png`,clip});
   if(version==='v3'&&facing==='down'&&frame===3&&width!==1280)await p.screenshot({path:`${out}/${width}-v3-${scene}.png`});
  }
  await p.evaluate(()=>reviewApp.dispose());
  reports.push({width,height,facing,version,scene,columns,native});
 }
 assert.deepEqual(errors,[]);console.log(JSON.stringify({browser:browser.version(),reports,errors},null,2));
}finally{await browser.close()}
