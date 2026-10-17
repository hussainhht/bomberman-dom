import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
const sizes=[[1920,1080],[1280,720],[1024,576],[1366,650],[1800,720],[1024,900],[800,450],[3200,1800]];
const reports=[];
try{
 const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 for(const [mode,url] of [['dev','http://127.0.0.1:5174/'],['build','http://127.0.0.1:4173/']]){
  await page.goto(url,{waitUntil:'networkidle'});await page.waitForFunction(()=>getComputedStyle(document.querySelector('.design-stage')).visibility==='visible');
  for(const count of [2,4]){
   if(count===4){await page.getByRole('button',{name:'Show four players',exact:true}).click();await page.waitForFunction(()=>document.querySelectorAll('.player-card').length===4)}
   await page.evaluate(()=>{window.retained=[...document.querySelectorAll('.tile,.entity,.player-label,.player-card,.life-slot')];window.roster=[...document.querySelectorAll('[data-player-card]')].map(e=>e.dataset.playerCard)});
   for(const updated of [false,true]){
    if(updated){await page.getByRole('button',{name:'Apply sample update',exact:true}).click();await page.waitForFunction(()=>document.querySelectorAll('.life-slot.empty').length===1)}
    for(const [width,height] of sizes){
     await page.setViewportSize({width,height});
     const expected=Math.min(width/1280,(height-(width<1024||height<576?64:0))/720,2);
     await page.waitForFunction(s=>Math.abs(document.querySelector('.design-stage').getBoundingClientRect().width-1280*s)<.05,expected);
     const metrics=await page.evaluate(({count,updated})=>{
      const box=e=>{const r=e.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height}};
      const within=(a,b,pad=0)=>a.left>=b.left+pad-.1&&a.top>=b.top+pad-.1&&a.right<=b.right-pad+.1&&a.bottom<=b.bottom-pad+.1;
      const intersect=(a,b)=>a.left<b.right&&b.left<a.right&&a.top<b.bottom&&b.top<a.bottom;
      const stage=box(document.querySelector('.design-stage'));const scale=stage.width/1280;const arena=box(document.querySelector('.arena'));const hud=box(document.querySelector('.hud'));const panel=document.querySelector('.side-panel');
      const names=[...document.querySelectorAll('.player-name')];const players=[...document.querySelectorAll('.entity.player')];const cards=[...document.querySelectorAll('.player-card')];
      const corners={'example-walter':[1.5,1.5],'example-jesse':[11.5,9.5],'example-hank':[11.5,1.5],'example-gus':[1.5,9.5]};
      const crowd={'example-walter':[5.5,5.5],'example-jesse':[6.5,5.5],'example-hank':[6.5,4.5],'example-gus':[5.5,4.5]};
      const sampleTwo={'example-walter':[2.5,1.5],'example-jesse':[10.5,9.5]};const points=updated?(count===4?crowd:sampleTwo):corners;
      const anchors=players.every(e=>{const [x,y]=points[e.dataset.entity];const r=box(e.querySelector('.ground-anchor'));return Math.abs((r.left+r.right)/2-(arena.left+(464+(x-y)*32)*scale))<.15&&Math.abs((r.top+r.bottom)/2-(arena.top+(120+(x+y)*16)*scale))<.15});
      const worldOrder=[...document.querySelectorAll('.entity')].map(e=>e.dataset.entity);const actualPlayerOrder=players.map(e=>e.dataset.entity);
      return {
       count:cards.length,tiles:document.querySelectorAll('.tile').length,slots:document.querySelectorAll('.life-slot').length,
       framesFit:[...document.querySelectorAll('.tile,.entity')].every(e=>within(box(e),arena,32*scale)),namesFit:names.every(e=>within(box(e),arena,32*scale)),
       namesSeparate:names.every((a,i)=>names.slice(i+1).every(b=>!intersect(box(a),box(b)))),namesClearOfBodies:names.every(a=>players.every(b=>!intersect(box(a),box(b.querySelector('.player-body'))))),
       hudFit:cards.every(e=>within(box(e),hud))&&within(box(document.querySelector('.brand')),hud),
       textFits:cards.every(e=>e.scrollWidth<=e.clientWidth+1&&e.querySelector('.card-name').scrollWidth<=e.querySelector('.card-name').clientWidth+1),
       panelFit:panel.scrollHeight<=panel.clientHeight+1&&panel.scrollWidth<=panel.clientWidth+1,
       noPageScroll:document.documentElement.scrollWidth<=innerWidth&&document.documentElement.scrollHeight<=innerHeight,
       stageFits:within(stage,{left:0,top:0,right:innerWidth,bottom:innerHeight}),
       essentialFont:names.every(e=>parseFloat(getComputedStyle(e).fontSize)>=18)&&cards.every(e=>parseFloat(getComputedStyle(e.querySelector('.card-name')).fontSize)>=18),
       retained:window.retained.every(e=>e.isConnected),anchors,actualPlayerOrder,
       stableRoster:count!==4||JSON.stringify(window.roster)===JSON.stringify(cards.map(e=>e.dataset.playerCard)),
       noCanvas:document.querySelectorAll('canvas').length===0,
       leaders:document.querySelectorAll('.name-leader').length,
       glyphs:[...document.querySelectorAll('.life-slot.empty')].map(e=>getComputedStyle(e).color),
       switchOutsideArena:!document.querySelector('.arena').contains(document.querySelector('.fixture-switch')),
       switchClear:names.every(e=>!intersect(box(e),box(document.querySelector('.fixture-switch')))),
       suggestion:!!document.querySelector('.size-suggestion'),
      };
     },{count,updated});
     for(const key of ['framesFit','namesFit','namesSeparate','namesClearOfBodies','hudFit','textFits','panelFit','noPageScroll','stageFits','essentialFont','retained','anchors','stableRoster','noCanvas','switchOutsideArena','switchClear'])assert.equal(metrics[key],true,JSON.stringify({mode,count,updated,width,height,key,metrics}));
     assert.equal(metrics.count,count);assert.equal(metrics.tiles,143);assert.equal(metrics.slots,count*3);assert.equal(metrics.leaders,count);assert.equal(metrics.suggestion,width<1024||height<576);
     assert.deepEqual(metrics.glyphs,updated?['rgb(43, 43, 43)']:[]);
     if(count===4&&updated)assert.deepEqual(metrics.actualPlayerOrder,['example-gus','example-hank','example-walter','example-jesse']);
     if((width===1920||width===1024&&height===576)&&count===4)await page.screenshot({path:`/private/tmp/bombing-bad-heart-browser/four-${mode}-${updated?'crowd':'corners'}-${width}.png`});
    }
   }
   await page.getByRole('button',{name:'Reset sample',exact:true}).click();await page.waitForFunction(()=>document.querySelectorAll('.life-slot.empty').length===0);
   // Try the public instructions with trusted keyboard/focus actions on this mode.
   const arena=page.locator('.arena');const dir=async d=>page.waitForFunction(d=>document.querySelector('.input-direction').textContent===`Direction: ${d}`,d);
   const bomb=()=>page.locator('.input-counts').textContent().then(t=>Number(t.match(/Bomb presses:\s*(\d+)/)[1]));
   const moves=()=>page.locator('.input-counts').textContent().then(t=>Number(t.match(/Movement intentions delivered:\s*(\d+)/)[1]));
   await arena.click({position:{x:350,y:120}});await page.keyboard.down('w');await dir('up');const start=await moves();await page.waitForFunction(n=>Number(document.querySelector('.input-counts').textContent.match(/Movement intentions delivered:\s*(\d+)/)[1])>=n+1,start);
   await page.keyboard.down('s');await dir('down');await page.keyboard.down('w');await dir('down');await page.keyboard.up('s');await dir('up');await page.keyboard.up('w');await dir('none');
   await page.keyboard.down('w');await page.keyboard.down('ArrowUp');await page.keyboard.up('ArrowUp');await dir('up');await page.keyboard.up('w');await dir('none');
   const before=await bomb();await page.keyboard.down('Space');await page.keyboard.down('Space');await page.waitForTimeout(220);assert.equal(await bomb(),before+1);await page.keyboard.up('Space');
   await page.keyboard.down('w');await dir('up');await page.locator('input').click();await dir('none');const stopped=await moves();await page.keyboard.type('hello ');await page.waitForTimeout(120);assert.equal(await moves(),stopped);
   await arena.click({position:{x:350,y:120}});await page.keyboard.down('w');await dir('none');await page.keyboard.up('w');await page.keyboard.press('w');await dir('none');await page.waitForFunction(n=>Number(document.querySelector('.input-counts').textContent.match(/Movement intentions delivered:\s*(\d+)/)[1])>=n+2,stopped);
   // Space on the fixture selector must activate the button, never send a bomb.
   await page.keyboard.down('w');await dir('up');const button=page.locator('.fixture-switch');await button.focus();await dir('none');await page.keyboard.up('w');const bombs=await bomb();await page.keyboard.press('Space');await page.waitForFunction(n=>document.querySelectorAll('.player-card').length!==n,count);assert.equal(await bomb(),bombs);
   await page.keyboard.press('Space');await page.waitForFunction(n=>document.querySelectorAll('.player-card').length===n,count);
   // Verify common players, tiles and their label/card nodes survive mode changes.
   await page.evaluate(()=>window.common=[...document.querySelectorAll('.tile,[data-entity="example-walter"],[data-entity="example-jesse"],[data-player-label="example-walter"],[data-player-label="example-jesse"],[data-player-card="example-walter"],[data-player-card="example-jesse"]')]);
   await button.click();await page.waitForFunction(n=>document.querySelectorAll('.player-card').length!==n,count);assert.equal(await page.evaluate(()=>common.every(e=>e.isConnected)),true);await button.click();await page.waitForFunction(n=>document.querySelectorAll('.player-card').length===n,count);
   reports.push({mode,players:count,sizes:sizes.map(s=>s.join('x')),cornersAndSample:true,anchorsAndReuse:true,labelsSeparate:true,keyboardAndFocus:true,selectorSpaceSafe:true});
  }
  assert.deepEqual(errors,[]);
 }
 console.log(JSON.stringify({browser:browser.version(),reports,errors},null,2));
}finally{await browser.close()}
