import assert from 'node:assert/strict';
import {chromium,firefox} from 'playwright';
const browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
const reports=[];
try {
 const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});page.on('response',r=>{if(r.status()>=400)errors.push(`${r.status()} ${r.url()}`)});
 await page.addInitScript(()=>{
  const raf=requestAnimationFrame,caf=cancelAnimationFrame;window.pendingFrames=new Map();window.maxArtFrames=0;
  window.requestAnimationFrame=callback=>{let id=raf(now=>{pendingFrames.delete(id);callback(now)});pendingFrames.set(id,callback);maxArtFrames=Math.max(maxArtFrames,[...pendingFrames.values()].filter(f=>f.toString().includes('artReview')).length);if(callback.toString().includes('artReview'))window.staleArt=callback;return id};
  window.cancelAnimationFrame=id=>{pendingFrames.delete(id);caf(id)};
  const Native=ResizeObserver;window.resizeCount=0;window.ResizeObserver=class extends Native{observe(...args){if(!this.active){this.active=true;resizeCount++}return super.observe(...args)}disconnect(){if(this.active){this.active=false;resizeCount--}return super.disconnect()}};
 });
 for(const [mode,base] of [['dev','http://127.0.0.1:5174/'],['build','http://127.0.0.1:4173/']]){
  for(const version of ['v1','v2','v3'])for(const pose of ['idle','walk'])for(const [row,facing] of ['up','right','down','left'].entries()){
   await page.goto(`${base}?art=walter-${version}&pose=${pose}&facing=${facing}`,{waitUntil:'networkidle'});
   await page.waitForFunction(()=>document.querySelector('.walter-review-sprite')&&getComputedStyle(document.querySelector('.design-stage')).visibility==='visible');
   assert.equal(await page.locator('.walter-review-sprite').count(),1);
   await page.getByRole('button',{name:'Show four players',exact:true}).click();await page.waitForFunction(()=>document.querySelectorAll('.player-card').length===4);
   await page.evaluate(()=>{window.nodes=[...document.querySelectorAll('.tile,.entity,.player-label,.player-card,.walter-review-sprite')];window.savedSprite=document.querySelector('.walter-review-sprite')});
   const positions=new Set();
   for(const [width,height] of [[1920,1080],[1280,720],[1024,576]]){
    await page.setViewportSize({width,height});await page.waitForFunction(w=>Math.abs(document.querySelector('.design-stage').getBoundingClientRect().width-w)<.1,width);
    const check=await page.evaluate(({pose,row})=>{
     const el=document.querySelector('.walter-review-sprite'),style=getComputedStyle(el),p=el.closest('.entity'),stage=document.querySelector('.design-stage').getBoundingClientRect(),arena=document.querySelector('.arena').getBoundingClientRect(),scale=stage.width/1280;
     const a=p.querySelector('.ground-anchor').getBoundingClientRect(),r=el.getBoundingClientRect();const notice=document.querySelector('.art-review-notice').getBoundingClientRect(),panel=document.querySelector('.side-panel');
     return {width:r.width/scale,height:r.height/scale,bg:style.backgroundImage,position:style.backgroundPosition,render:style.imageRendering,size:style.backgroundSize,
      anchor:Math.abs(r.left+24*scale-(a.left+a.right)/2)<.1&&Math.abs(r.top+56*scale-(a.top+a.bottom)/2)<.1,
      retained:nodes.every(e=>e.isConnected)&&el===savedSprite,transparentBacking:style.backgroundColor==='rgba(0, 0, 0, 0)',hatHidden:getComputedStyle(el,'::before').display==='none',
      noOverflow:panel.scrollHeight<=panel.clientHeight+1&&document.documentElement.scrollWidth===innerWidth&&document.documentElement.scrollHeight===innerHeight,
      noticeFits:notice.left>=arena.left&&notice.right<=arena.right+.1&&notice.bottom<=arena.bottom+.1,
      artDrivers:[...pendingFrames.values()].filter(f=>f.toString().includes('artReview')).length,maxArtDrivers:maxArtFrames,
      noCanvas:document.querySelectorAll('canvas').length===0};
    },{pose,row});
    assert.ok(Math.abs(check.width-48)<.01);assert.ok(Math.abs(check.height-64)<.01);assert.ok(check.bg.includes(`walter-sample-${version}/`));assert.ok(check.bg.endsWith(`/${pose}.png")`));assert.equal(Number(check.position.split(' ')[1].replace('px','')),row===0?0:-row*64);assert.equal(check.render,'pixelated');assert.equal(check.size,`${pose==='idle'?48:version==='v3'?288:96}px 256px`);
    for(const key of ['anchor','retained','transparentBacking','hatHidden','noOverflow','noticeFits','noCanvas'])assert.equal(check[key],true,JSON.stringify({mode,pose,facing,width,key,check}));
    assert.equal(check.artDrivers,pose==='walk'?1:0,JSON.stringify({mode,pose,facing,check}));assert.equal(check.maxArtDrivers,pose==='walk'?1:0);
    positions.add(check.position);
    if(width!==1280)await page.screenshot({path:`/private/tmp/bombing-bad-heart-browser/walter-v3-review-${version}-${mode}-${pose}-${facing}-${width}.png`});
   }
   if(pose==='walk'){
    const before=await page.locator('.walter-review-sprite').evaluate(e=>getComputedStyle(e).backgroundPositionX);
    await page.waitForFunction(before=>getComputedStyle(document.querySelector('.walter-review-sprite')).backgroundPositionX!==before,before);
    const after=await page.locator('.walter-review-sprite').evaluate(e=>getComputedStyle(e).backgroundPositionX);assert.notEqual(before,after);
   }else{assert.equal(await page.locator('.walter-review-sprite').evaluate(e=>getComputedStyle(e).backgroundPositionX),'0px')}
   // The sprite and its ground point stay fixed while the sample poses advance.
   const before=await page.locator('[data-entity="example-walter"]').getAttribute('style');
   await page.locator('.arena').focus();await page.keyboard.down('w');await page.waitForFunction(()=>document.querySelector('.input-direction').textContent==='Direction: up');await page.locator('input').focus();await page.waitForFunction(()=>document.querySelector('.input-direction').textContent==='Direction: none');await page.keyboard.up('w');assert.equal(await page.locator('[data-entity="example-walter"]').getAttribute('style'),before);
   await page.getByRole('button',{name:'Apply sample update',exact:true}).click();await page.waitForFunction(()=>document.querySelector('.sample-status').textContent.includes('crowd'));assert.equal(await page.evaluate(()=>nodes.every(e=>e.isConnected)),true);
   if(facing==='down'&&pose==='walk')await page.screenshot({path:`/private/tmp/bombing-bad-heart-browser/walter-v3-review-${version}-${mode}-crowd-min.png`});
   await page.getByRole('button',{name:'Reset sample',exact:true}).click();await page.waitForFunction(()=>document.querySelector('.sample-status').textContent.includes('corner'));
   if(mode==='dev'){
    await page.evaluate(async()=>{window.artApp=(await import(document.querySelector('script[src*="main.ts"]').src)).app;const source=await(await fetch('/src/client/arena/app.ts')).text();const entry=source.match(/from \"([^\"]*Rel3c[^\"]*)\"/)[1];window.artDiag=(await import(entry)).createDiagnostics(artApp);artApp.dispose();if(window.staleArt)staleArt(performance.now()+1000)});
    assert.equal(await page.evaluate(()=>[...pendingFrames.values()].filter(f=>f.toString().includes('artReview')).length),0);assert.equal(await page.evaluate(()=>resizeCount),0);assert.equal(await page.locator('main').count(),0);assert.ok(Object.values(await page.evaluate(()=>artDiag.snapshot().resources)).every(v=>v===0));
   }
   reports.push({mode,version,pose,facing,scales:[1.5,1,.8],rgbaSheets:true,frameAndAnchor:true,nodeReuse:true,inputFocus:true,oneDisposableClock:pose==='walk'});
  }
 }
 assert.deepEqual(errors,[]);console.log(JSON.stringify({browser:browser.version(),reports,errors},null,2));
}finally{await browser.close()}
try{const b=await firefox.launch({headless:true});console.log('Firefox available');await b.close()}catch(e){console.log('FIREFOX_UNVERIFIED: '+e.message.split('\n')[0])}
