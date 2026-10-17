import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
const out='/Users/baderal3foo/git/reboot01/Projects/bomberman-dom/assets/source/players/walter-sample-v2/review';
await mkdir(`${out}/frames`,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
try{
 const p=await browser.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 await p.addInitScript(()=>{
  const raf=requestAnimationFrame,caf=cancelAnimationFrame;window.artPending=new Map();
  window.requestAnimationFrame=fn=>{const id=raf(now=>{artPending.delete(id);fn(now)});if(fn.toString().includes('artReview'))artPending.set(id,fn);return id};
  window.cancelAnimationFrame=id=>{artPending.delete(id);caf(id)};
 });
 for(const [width,height] of [[1920,1080],[1280,720],[1024,576]])for(const facing of ['up','right','down','left'])for(const version of ['v1','v2']){
  await p.setViewportSize({width,height});
  await p.goto(`http://127.0.0.1:5174/?art=walter-${version}&pose=walk&facing=${facing}`,{waitUntil:'networkidle'});
  await p.waitForFunction(()=>getComputedStyle(document.querySelector('.design-stage')).visibility==='visible');
  const xs=new Set();
  // Inspect native display changes first. Freeze only to produce reproducible
  // screenshots of each bound frame, not as proof that the live clock works.
  for(let i=0;i<4;i++){
   const before=await p.locator('.walter-review-sprite').evaluate(e=>getComputedStyle(e).backgroundPositionX);xs.add(before);
   await p.waitForFunction(x=>getComputedStyle(document.querySelector('.walter-review-sprite')).backgroundPositionX!==x,before);
  }
  assert.equal(xs.size,2);
  await p.evaluate(async()=>{
   window.reviewApp=(await import(document.querySelector('script[src*="main.ts"]').src)).app;
   for(const id of artPending.keys())cancelAnimationFrame(id);
  });
  const s=width/1280;
  for(const frame of [0,1]){
   await p.evaluate(frame=>{reviewApp.actions.artFrame(frame);reviewApp.flush()},frame);
   assert.equal(await p.locator('.walter-review-sprite').evaluate(e=>getComputedStyle(e).backgroundPositionX),frame?'48px'.replace('48','-48'):'0px');
   await p.screenshot({path:`${out}/frames/${width}-${facing}-${version}-${frame}.png`,clip:{x:400*s,y:174*s,width:128*s,height:112*s}});
   if(version==='v2'&&facing==='down'&&frame===1&&width!==1280)await p.screenshot({path:`${out}/${width}-v2-arena.png`});
  }
  if(version==='v2'&&facing==='down'&&width===1024){
   await p.getByRole('button',{name:'Show four players',exact:true}).click();await p.getByRole('button',{name:'Apply sample update',exact:true}).click();await p.waitForFunction(()=>document.querySelector('.sample-status').textContent.includes('crowd'));await p.screenshot({path:`${out}/1024-v2-crowd.png`});
  }
  await p.evaluate(()=>reviewApp.dispose());
 }
 assert.deepEqual(errors,[]);console.log(JSON.stringify({browser:browser.version(),nativeWalkLoops:24,capturedFramePairs:24,errors},null,2));
}finally{await browser.close()}
