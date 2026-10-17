import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {chromium} from '/private/tmp/bombing-bad-heart-browser/node_modules/playwright/index.mjs';
const out='/private/tmp/bombing-bad-match-display-20261016';const check=await readFile(`${out}/check-page.js`,'utf8');
const b=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});const reports=[],errors=[];
try {const p=await b.newPage();await p.addInitScript(()=>{const raf=requestAnimationFrame,caf=cancelAnimationFrame;window.artPending=new Map();window.requestAnimationFrame=fn=>{const id=raf(now=>{artPending.delete(id);fn(now)});if(fn.toString().includes('artReview'))artPending.set(id,fn);return id};window.cancelAnimationFrame=id=>{artPending.delete(id);caf(id)}});p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 for(const [serving,url] of [['dev','http://127.0.0.1:5196/'],['build','http://127.0.0.1:5216/']])for(const mode of ['two','four'])for(const crowd of [false,true])for(const [width,height] of [[1280,720],[1024,576],[1920,1080]]){
  await p.setViewportSize({width,height});await p.goto(url+'?art=walter-v4&pose=walk&facing=down&typography=sample',{waitUntil:'networkidle'});await p.evaluate(()=>document.fonts.ready);
  if(mode==='four')await p.getByRole('button',{name:'Show four players',exact:true}).click();if(crowd)await p.getByRole('button',{name:'Apply sample update',exact:true}).click();await p.getByRole('button',{name:'Show match samples',exact:true}).click();await p.waitForSelector('.match-time-digits');
  await p.evaluate(()=>{window.clockNode=document.querySelector('.match-time-digits');window.timerNodes=[...document.querySelectorAll('.timer-digits')];window.savedNodes=[...document.querySelectorAll('[data-cell],[data-entity],[data-player-label],[data-player-card]')].map(e=>{const name=['data-cell','data-entity','data-player-label','data-player-card'].find(n=>e.hasAttribute(n));return [`[${name}="${e.getAttribute(name)}"]`,e]});for(const e of document.querySelectorAll('.player-body'))savedNodes.push([`[data-entity="${e.parentElement.dataset.entity}"] .player-body`,e]);});
  for(const [index,example] of ['start','elapsed','last-second','zero','winner','time-draw'].entries()){
   if(index&&index<4)await p.getByRole('button',{name:'Next time sample',exact:true}).click();else if(index>3)await p.getByRole('button',{name:example==='winner'?'Winner sample':'Time draw sample',exact:true}).click();
   await p.waitForFunction(({example})=>{const expected={start:'05:00',elapsed:'02:57','last-second':'00:01',zero:'00:00',winner:'02:38','time-draw':'00:00'};return document.querySelector('.match-time-digits')?.textContent===expected[example]&&!!document.querySelector('.match-result')===['winner','time-draw'].includes(example)}, {example});
   reports.push({serving,...await p.evaluate(`(${check})(${JSON.stringify({mode,crowd,example,width,height})})`)});
   if(serving==='dev'&&((mode==='four'&&width===1024&&crowd)||(mode==='two'&&width===1280&&!crowd)||(mode==='four'&&width===1920&&crowd)))await p.screenshot({path:`${out}/chrome-${width}-${mode}-${crowd?'crowd':'corners'}-${example}.png`});
  }
  for(let n=0;n<3;n++){await p.getByRole('button',{name:'Reset match samples',exact:true}).click();await p.getByRole('button',{name:'Winner sample',exact:true}).click();}
  await p.getByRole('button',{name:'Reset match samples',exact:true}).click();await p.waitForFunction(()=>!document.querySelector('.match-result')&&document.querySelector('.match-time-digits')?.textContent==='05:00');
  console.log(serving,mode,crowd,width,'PASS');
  await p.getByRole('button',{name:'Hide match samples',exact:true}).click();await p.waitForSelector('.input-tools');assert.equal(await p.locator('.input-tools').count(),1);assert.equal(await p.locator('.match-tools,.match-time').count(),0);
 }
 await p.setViewportSize({width:1024,height:576});await p.goto('http://127.0.0.1:5196/?art=walter-v4&pose=walk&facing=down&typography=sample',{waitUntil:'networkidle'});await p.getByRole('button',{name:'Show match samples',exact:true}).click();await p.getByRole('button',{name:'Winner sample',exact:true}).click();
 await p.evaluate(async()=>window.testApp=(await import(document.querySelector('script[src*="main.ts"]').src)).app);
 const frozen=await p.evaluate(()=>JSON.stringify(testApp.state.matchSample.data));await p.waitForTimeout(1100);assert.equal(await p.evaluate(()=>JSON.stringify(testApp.state.matchSample.data)),frozen);
 const arena=p.locator('.arena');await arena.focus();await p.keyboard.down('w');await p.waitForFunction(()=>testApp.state.input.direction==='up');await p.keyboard.down('d');await p.waitForFunction(()=>testApp.state.input.direction==='right');await p.keyboard.up('d');await p.waitForFunction(()=>testApp.state.input.direction==='up');await p.locator('input').focus();await p.waitForFunction(()=>testApp.state.input.direction==='none');await p.keyboard.up('w');
 const scene=await p.evaluate(()=>JSON.stringify(testApp.state.scene));let count=await p.evaluate(()=>testApp.state.input.bombCount);await arena.focus();await p.keyboard.down('Space');await p.keyboard.down('Space');assert.equal(await p.evaluate(()=>testApp.state.input.bombCount),++count);await p.keyboard.up('Space');await p.locator('input').focus();await p.keyboard.type('w ');assert.equal(await p.evaluate(()=>testApp.state.input.bombCount),count);assert.equal(await p.evaluate(()=>JSON.stringify(testApp.state.scene)),scene);assert.equal(await p.evaluate(()=>JSON.stringify(testApp.state.matchSample.data)),frozen);
 for(let n=0;n<6;n++){await p.locator('.fixture-switch').click();await p.waitForFunction(()=>document.querySelector('.match-time-digits')?.textContent==='05:00');await p.getByRole('button',{name:'Time draw sample',exact:true}).click();await p.locator('.combat-toggle').click();await p.waitForSelector('.combat-tools');assert.equal(await p.locator('.match-time,.match-result').count(),0);await p.locator('.match-toggle').click();await p.waitForFunction(()=>document.querySelector('.match-time-digits')?.textContent==='05:00');}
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
 const compatibility=await runCompatibility(p);assert.deepEqual(errors,[]);await writeFile(`${out}/chrome-results.json`,JSON.stringify({browser:b.version(),headless:true,reports,compatibility,trustedInput:true,spaceIsolated:true,repeatedModes:6,lifecycle,errors},null,2));console.log("PASS Chrome",reports.length,"match cases plus compatibility/input/disposal");
}finally{await b.close()}

async function runCompatibility(p){
 const results=[];
 for(const [mode,url]of [['dev','http://127.0.0.1:5196/'],['build','http://127.0.0.1:5216/']]){
  for(const version of ['v1','v2','v3','v4'])for(const pose of ['idle','walk'])for(const [row,facing]of ['up','right','down','left'].entries()){
   await p.setViewportSize({width:1024,height:576});await p.goto(`${url}?art=walter-${version}&pose=${pose}&facing=${facing}&typography=sample`,{waitUntil:'networkidle'});await p.evaluate(()=>document.fonts.ready);
   await p.getByRole('button',{name:'Show match samples',exact:true}).click();await p.getByRole('button',{name:'Show four players',exact:true}).click();await p.getByRole('button',{name:'Apply sample update',exact:true}).click();
   await p.getByRole('button',{name:'Time draw sample',exact:true}).click();
   const data=await p.evaluate(({version,pose,row})=>{const el=document.querySelector('.walter-review-sprite'),s=getComputedStyle(el);return {sheet:s.backgroundSize,bg:s.backgroundImage,y:parseFloat(s.backgroundPositionY),nodes:[...document.querySelectorAll('.timer-digits')].map(e=>[e.offsetWidth,e.offsetHeight,e.textContent]),pending:artPending.size,fonts:[...document.fonts].map(f=>[f.family,f.status]),panelFits:document.querySelector('.side-panel').scrollHeight<=625}}, {version,pose,row});
   assert.equal(data.sheet,`${pose==='idle'?48:(version==='v1'||version==='v2'?96:288)}px 256px`);assert.ok(data.bg.includes(`walter-sample-${version}/${pose}.png`));assert.equal(data.y,-row*64||0);assert.equal(data.pending,pose==='walk'?1:0);assert.equal(data.panelFits,true);assert.ok(data.fonts.every(f=>f[1]==='loaded'));assert.deepEqual(data.nodes,[[144,42,'05:00'],[144,42,'00:00']]);
   let frames=[];if(pose==='walk'&&facing==='down'){frames=await p.evaluate(async()=>{const seen=[],start=performance.now();await new Promise(resolve=>{const tick=now=>{const f=-parseFloat(getComputedStyle(document.querySelector('.walter-review-sprite')).backgroundPositionX)/48;if(seen.at(-1)!==f)seen.push(f);if(now-start>1000)resolve();else requestAnimationFrame(tick)};requestAnimationFrame(tick)});return seen});const columns=version==='v1'||version==='v2'?2:6;assert.equal(new Set(frames).size,columns);assert.ok(frames.some((f,i)=>i&&frames[i-1]===columns-1&&f===0))}
   results.push({mode,version,pose,facing,data,frames});
  }
  // Ordinary fixtures keep both opt-in samples absent and have no art driver.
  for(const width of [1280,1024])for(const four of [false,true])for(const crowd of [false,true]){
   await p.setViewportSize({width,height:width*9/16});await p.goto(url,{waitUntil:'networkidle'});if(four)await p.getByRole('button',{name:'Show four players',exact:true}).click();if(crowd)await p.getByRole('button',{name:'Apply sample update',exact:true}).click();await p.waitForFunction(n=>document.querySelectorAll('.player-card').length===n,four?4:2);
   assert.equal(await p.locator('.walter-review-sprite,.typography-sample,.combat-tools,[data-combat]').count(),0);assert.equal(await p.evaluate(()=>artPending.size),0);await p.waitForSelector('.input-tools');assert.equal(await p.locator('.input-tools').count(),1);
   results.push({mode,ordinary:true,width,four,crowd});
  }
 }
 return results;
}
