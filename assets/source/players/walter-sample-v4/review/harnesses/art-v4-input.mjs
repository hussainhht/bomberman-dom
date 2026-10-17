import assert from 'node:assert/strict';
import { chromium, firefox } from '/private/tmp/bombing-bad-heart-browser/node_modules/playwright/index.mjs';
const browser = await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
const results = [];
try {
const page = await browser.newPage({viewport:{width:1280,height:720}});
const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
await page.addInitScript(()=>{const Native=ResizeObserver;window.resizeActive=0;window.ResizeObserver=class extends Native{observe(...args){if(!this.active){this.active=true;resizeActive++}return super.observe(...args)}disconnect(){if(this.active){this.active=false;resizeActive--}return super.disconnect()}}});
await page.goto('http://127.0.0.1:5173/',{waitUntil:'networkidle'});
await page.evaluate(async()=>{
 const {app}=await import(document.querySelector('script[src*="main.ts"]').src);app.dispose();
 const {createArenaFixtureApp}=await import('/src/client/arena/app.ts');
 const source=await (await fetch('/src/client/arena/app.ts')).text();const entry=source.match(/from \"([^\"]*Rel3c[^\"]*)\"/)[1];window.createDiagnostics=(await import(entry)).createDiagnostics;
 window.factory=createArenaFixtureApp;window.calls=[];window.tasks=new Map();window.nextTask=0;
 window.mountFixture=()=>{
  window.testApp=createArenaFixtureApp(document.getElementById('app'),{
   artReview:{version:'v4',pose:'walk',facing:'down'},
   commandsFor:destination=>({move:direction=>calls.push({destination,kind:'move',direction}),bomb:()=>calls.push({destination,kind:'bomb'})}),
   scheduler:{after:(delay,callback)=>{const id=++nextTask;tasks.set(id,{delay,callback});return()=>tasks.delete(id)}}
  });window.diag=createDiagnostics(testApp);testApp.mount(document.getElementById('app'));
 };
 mountFixture();
});
await page.waitForFunction(()=>testApp.state.layout.width>0 && getComputedStyle(document.querySelector('.design-stage')).visibility==='visible');
await page.getByRole('button',{name:'Show four players',exact:true}).click();await page.waitForFunction(()=>document.querySelectorAll('.player-card').length===4);
const arena=page.locator('.arena');
const state=()=>page.evaluate(()=>({...testApp.state.input}));
const calls=()=>page.evaluate(()=>calls);
const expectDir=async d=>assert.equal((await state()).direction,d);
const pending=()=>page.evaluate(()=>tasks.size);
const click=async name=>page.getByRole('button',{name,exact:true}).evaluate(el=>el.click());
const key=async(type,code,key=code,extra={})=>arena.dispatchEvent(type,{code,key,bubbles:true,cancelable:true,...extra});
await arena.focus();
await page.keyboard.down('w');await expectDir('up');assert.equal(await pending(),1);
await page.keyboard.down('s');await expectDir('down');
await page.keyboard.down('w');await expectDir('down');
await page.keyboard.down('d');await expectDir('right');
await page.keyboard.up('d');await expectDir('down');
await page.keyboard.up('s');await expectDir('up');
await page.keyboard.up('w');await expectDir('none');assert.equal(await pending(),0);
await page.keyboard.down('w');await page.keyboard.down('ArrowUp');await page.keyboard.up('ArrowUp');await expectDir('up');await page.keyboard.up('w');await expectDir('none');
results.push('trusted WASD/arrows opposing priority, aliases, repeat priority and release fallback');
let n=(await state()).bombCount;
await page.keyboard.down('Space');await page.keyboard.down('Space');assert.equal((await state()).bombCount,n+1);assert.equal(await pending(),0);
await page.keyboard.up('Space');await page.keyboard.press('Space');assert.equal((await state()).bombCount,n+2);
await click('Combat: on');await page.keyboard.press('Space');assert.equal((await state()).bombCount,n+2);await click('Combat: off');
results.push('trusted held/repeated Space is one fresh intention; combat gate and no bomb refresh');
await page.keyboard.down('w');
let before=(await calls()).length;
await page.evaluate(()=>{const [id,task]=tasks.entries().next().value;tasks.delete(id);if(task.delay!==100)throw Error('cadence');task.callback()});
assert.equal((await calls()).length,before+1);assert.equal(await pending(),1);
await page.locator('input').focus();await expectDir('none');assert.equal(await pending(),0);
await page.keyboard.type('hello ');assert.equal((await calls()).length,before+2);
await arena.focus();await page.keyboard.down('w');await expectDir('none');await page.keyboard.up('w');await page.keyboard.down('w');await expectDir('up');await page.keyboard.up('w');
results.push('actual arena-to-text focus stops immediately; typing safe; returning held-repeat needs fresh press');
await page.keyboard.down('Space');n=(await state()).bombCount;await page.locator('input').focus();await arena.focus();await page.keyboard.down('Space');assert.equal((await state()).bombCount,n);await page.keyboard.up('Space');await page.keyboard.press('Space');assert.equal((await state()).bombCount,n+1);
await key('keydown','KeyW','w');await expectDir('up');
await arena.dispatchEvent('compositionstart',{bubbles:true,data:''});await expectDir('none');await key('keydown','Space',' ',{isComposing:true});assert.equal((await state()).bombCount,n+1);await arena.dispatchEvent('compositionend',{bubbles:true,data:''});await key('keydown','KeyW','w',{repeat:true});await expectDir('none');await key('keyup','KeyW','w');
for(const modifier of ['ctrlKey','altKey','metaKey']) {
 await key('keydown','KeyW','w');await expectDir('up');
 const prevented=await arena.evaluate((el,modifier)=>{const e=new KeyboardEvent('keydown',{code:'KeyD',key:'d',bubbles:true,cancelable:true,[modifier]:true});el.dispatchEvent(e);return e.defaultPrevented},modifier);
 assert.equal(prevented,false);await expectDir('none');await key('keyup','KeyW','w');
}
results.push('Space focus-resume guard; composition and ctrl/alt/meta shortcuts suppressed without cancelling browser defaults');
for(const code of ['', 'Unidentified']) {
 await key('keydown',code,'w');await key('keydown',code,'ArrowRight');await expectDir('right');await key('keyup',code,'ArrowRight');await expectDir('up');
 await page.evaluate(()=>window.dispatchEvent(new Event('blur')));await expectDir('none');assert.equal(await pending(),0);
 await key('keydown',code,'w',{repeat:true});await expectDir('none');await key('keyup',code,'w');
 await key('keydown',code,'w');await expectDir('up');
 await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:true});Object.defineProperty(document,'visibilityState',{configurable:true,value:'hidden'});document.dispatchEvent(new Event('visibilitychange'))});await expectDir('none');assert.equal(await pending(),0);
 await page.evaluate(()=>{delete document.hidden;delete document.visibilityState});await key('keydown',code,'w',{repeat:true});await expectDir('none');await key('keyup',code,'w');
}
results.push('synthetic empty/Unidentified fallback aliases retain framework blur/hidden reset; no repeat restart');
await key('keydown','KeyW','z');await expectDir('up');await key('keyup','KeyW','z');
await key('keydown','KeyZ','w');await expectDir('none');
await key('keydown','ArrowLeft','ArrowLeft');await click('Disable');await expectDir('none');assert.equal(await pending(),0);await click('Enable');await key('keydown','ArrowLeft','ArrowLeft',{repeat:true});await expectDir('none');await key('keyup','ArrowLeft','ArrowLeft');
await key('keydown','KeyW','w');await page.evaluate(()=>window.oldRefresh=tasks.values().next().value.callback);
before=(await calls()).length;await click('Input target A/B');assert.deepEqual((await calls()).slice(before),[{destination:'A',kind:'move',direction:'none'}]);
await page.evaluate(()=>oldRefresh());assert.equal((await calls()).length,before+1);await expectDir('none');assert.equal((await state()).destination,'B');await key('keydown','KeyW','w',{repeat:true});await expectDir('none');await key('keyup','KeyW','w');await key('keydown','KeyD','d');assert.deepEqual((await calls()).at(-1),{destination:'B',kind:'move',direction:'right'});
before=(await calls()).length;await click('Usable: yes');await expectDir('none');assert.equal((await calls()).length,before);assert.equal(await pending(),0);await click('Usable: no');assert.equal((await calls()).length,before);await key('keydown','KeyD','d',{repeat:true});await expectDir('none');await key('keyup','KeyD','d');
results.push('physical-code authority, enabled neutral resume, captured A stop before B swap, stale timer ignored, unusable drops without queues');
await page.evaluate(()=>window.originalNodes=[...document.querySelectorAll('[data-entity], [data-cell]')]);
const scene=await page.evaluate(()=>JSON.stringify(testApp.state.scene));await page.keyboard.press('w');assert.equal(await page.evaluate(()=>JSON.stringify(testApp.state.scene)),scene);
await click('Apply sample update');await page.waitForFunction(()=>document.querySelectorAll('.life-slot.empty').length===1);assert.equal(await page.evaluate(()=>originalNodes.every(n=>n.isConnected)),true);await click('Reset sample');
for(const [width,height] of [[1920,1080],[1280,720],[1024,576],[800,500]]) {
 await page.setViewportSize({width,height});await page.waitForFunction(([w,h])=>testApp.state.layout.width===w&&testApp.state.layout.height===h,[width,height]);
 await page.waitForTimeout(60);
 const layout=await page.evaluate(()=>{const panel=document.querySelector('.side-panel'); const stage=document.querySelector('.design-stage').getBoundingClientRect();return {panel:[panel.scrollHeight,panel.clientHeight],page:[document.documentElement.scrollWidth,innerWidth,document.documentElement.scrollHeight,innerHeight],stage:{x:stage.x,y:stage.y,right:stage.right,bottom:stage.bottom},tiles:document.querySelectorAll('[data-cell]').length}});
 assert.equal(layout.tiles,143);assert.ok(layout.panel[0]<=layout.panel[1]+1,JSON.stringify({width,height,layout}));assert.ok(layout.page[0]<=width&&layout.page[2]<=height);assert.ok(layout.stage.x>=-1&&layout.stage.y>=-1&&layout.stage.right<=width+1&&layout.stage.bottom<=height+1);
 await page.screenshot({path:`/private/tmp/walter-v4/v4-input-dev-${width}.png`});
}
results.push('sample update/reset reuses nodes, keys leave scene unchanged, no page/panel overflow at FHD/reference/minimum/small sizes');
await arena.focus();await page.keyboard.down('w');before=(await calls()).length;await page.evaluate(()=>{window.detachedArena=document.querySelector('.arena');window.staleTask=tasks.values().next().value.callback;testApp.dispose();staleTask();detachedArena.dispatchEvent(new KeyboardEvent('keydown',{key:'d',code:'KeyD',bubbles:true}))});
assert.equal(await page.evaluate(()=>resizeActive),0);assert.ok(Object.values(await page.evaluate(()=>diag.snapshot().resources)).every(n=>n===0));assert.equal(await pending(),0);assert.deepEqual((await calls()).slice(before),[{destination:'B',kind:'move',direction:'none'}]);
await page.keyboard.up('w');
for(let i=0;i<5;i++){await page.evaluate(()=>mountFixture());await page.waitForFunction(()=>testApp.state.layout.width>0 && getComputedStyle(document.querySelector('.design-stage')).visibility==='visible');await arena.focus();before=(await calls()).length;await page.keyboard.press('w');assert.equal((await calls()).length,before+2);await page.evaluate(()=>testApp.dispose());assert.equal(await pending(),0);assert.equal(await page.evaluate(()=>resizeActive),0);assert.ok(Object.values(await page.evaluate(()=>diag.snapshot().resources)).every(n=>n===0))}
results.push('dispose stops old destination; cancelled callbacks/detached events inert; five remounts have no duplicated intentions or timers');
assert.deepEqual(errors,[]);
console.log(JSON.stringify({browser:await browser.version(),dev:results,errors},null,2));
} finally {await browser.close()}
try {const f=await firefox.launch({headless:true});console.log('Firefox available');await f.close()}catch(e){console.log('FIREFOX_UNVERIFIED: '+e.message.split('\n')[0])}
