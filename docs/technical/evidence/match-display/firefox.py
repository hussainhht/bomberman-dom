from pathlib import Path
import urllib.request,urllib.error,json,base64,time
out=Path('/private/tmp/bombing-bad-match-display-20261016');driver='http://127.0.0.1:4476'
def raw(method,path,body=None,base=driver):
 data=None if body is None else json.dumps(body).encode()
 try:r=json.load(urllib.request.urlopen(urllib.request.Request(base+path,data=data,method=method,headers={'Content-Type':'application/json'}),timeout=30))['value']
 except urllib.error.HTTPError as e:raise RuntimeError(e.read().decode())
 if isinstance(r,dict) and r.get('error'):raise RuntimeError(r)
 return r
session=raw('POST','/session',{'capabilities':{'alwaysMatch':{'browserName':'firefox','moz:firefoxOptions':{'binary':'/Applications/Firefox.app/Contents/MacOS/firefox','args':['-headless']}}}})
(out/'firefox-capabilities.json').write_text(json.dumps(session,indent=2));base=driver+'/session/'+session['sessionId']
def req(method,path,body=None):return raw(method,path,body,base)
def js(source,*args):return req('POST','/execute/sync',{'script':source,'args':args})
def wait(source):
 for n in range(150):
  if js('return ('+source+')'):return
  time.sleep(.03)
 raise AssertionError(source)
def clock_hook():
 js('if(!window.artPending){const raf=requestAnimationFrame,caf=cancelAnimationFrame;window.artPending=new Map();window.requestAnimationFrame=fn=>{const id=raf(now=>{artPending.delete(id);fn(now)});if(fn.toString().includes("artReview"))artPending.set(id,fn);return id};window.cancelAnimationFrame=id=>{artPending.delete(id);caf(id)}}')
def click(text):
 clock_hook()
 wait(f'getComputedStyle(document.querySelector(".design-stage")).visibility==="visible" && Array.from(document.querySelectorAll("button")).find(e=>(e.getAttribute("aria-label")||e.textContent)==={json.dumps(text)})?.getBoundingClientRect().width>0')
 e=js('return Array.from(document.querySelectorAll("button")).find(e=>(e.getAttribute("aria-label")||e.textContent)===arguments[0])',text)
 req('POST','/element/'+e['element-6066-11e4-a52e-4f735466cecf']+'/click',{})
check=(out/'check-page.js').read_text();reports=[]
try:
 for serving,url in [('dev','http://127.0.0.1:5196/'),('build','http://127.0.0.1:5216/')]:
  for mode in ['two','four']:
   for crowd in [False,True]:
    for width,height in [(1280,720),(1024,576),(1920,1080)]:
     req('POST','/window/rect',{'width':width,'height':height})
     for n in range(3):
      w,h=js('return [innerWidth,innerHeight]')
      if [w,h]==[width,height]:break
      r=req('GET','/window/rect');req('POST','/window/rect',{'width':r['width']+width-w,'height':r['height']+height-h})
     req('POST','/url',{'url':url+'?art=walter-v4&pose=walk&facing=down&typography=sample'});wait('document.querySelector(".design-stage") && getComputedStyle(document.querySelector(".design-stage")).visibility==="visible"')
     if mode=='four':click('Show four players')
     if crowd:click('Apply sample update')
     click('Show match samples');wait('!!document.querySelector(".match-time-digits")')
     js('window.clockNode=document.querySelector(".match-time-digits");window.timerNodes=[...document.querySelectorAll(".timer-digits")];window.savedNodes=[...document.querySelectorAll("[data-cell],[data-entity],[data-player-label],[data-player-card]")].map(e=>{const name=["data-cell","data-entity","data-player-label","data-player-card"].find(n=>e.hasAttribute(n));return [`[${name}="${e.getAttribute(name)}"]`,e]});for(const e of document.querySelectorAll(".player-body"))savedNodes.push([`[data-entity="${e.parentElement.dataset.entity}"] .player-body`,e]);')
     for index,example in enumerate(['start','elapsed','last-second','zero','winner','time-draw']):
      if index and index<4:click('Next time sample')
      elif index>3:click('Winner sample' if example=='winner' else 'Time draw sample')
      expected={'start':'05:00','elapsed':'02:57','last-second':'00:01','zero':'00:00','winner':'02:38','time-draw':'00:00'}[example]
      wait('document.querySelector(".match-time-digits")?.textContent==='+json.dumps(expected)+' && !!document.querySelector(".match-result")==='+json.dumps(example in ['winner','time-draw']))
      data=js('return ('+check+')(...arguments)',dict(mode=mode,crowd=crowd,example=example,width=width,height=height));reports.append(dict(serving=serving,**data))
      if serving=='dev' and mode=='four' and width==1024 and crowd:
       (out/f'firefox-{width}-four-crowd-{example}.png').write_bytes(base64.b64decode(req('GET','/screenshot')))
     for n in range(3):click('Reset match samples');click('Winner sample')
     click('Reset match samples');wait('!document.querySelector(".match-result") && document.querySelector(".match-time-digits").textContent==="05:00"');click('Hide match samples');wait('!!document.querySelector(".input-tools") && !document.querySelector(".match-tools,.match-time")')
     print(serving,mode,crowd,width,'PASS',flush=True)
 (out/'firefox-matrix.json').write_text(json.dumps(reports,indent=2))
 compatibility=[]
 for serving,url in [('dev','http://127.0.0.1:5196/'),('build','http://127.0.0.1:5216/')]:
  req('POST','/window/rect',{'width':1024,'height':576})
  for n in range(3):
   w,h=js('return [innerWidth,innerHeight]')
   if [w,h]==[1024,576]:break
   r=req('GET','/window/rect');req('POST','/window/rect',{'width':r['width']+1024-w,'height':r['height']+576-h})
  for version in ['v1','v2','v3','v4']:
   for pose in ['idle','walk']:
    for row,facing in enumerate(['up','right','down','left']):
     req('POST','/url',{'url':f'{url}?art=walter-{version}&pose={pose}&facing={facing}&typography=sample'})
     wait('document.querySelector(".design-stage") && getComputedStyle(document.querySelector(".design-stage")).visibility==="visible"')
     click('Show match samples');click('Show four players');click('Apply sample update')
     click('Time draw sample')
     wait('!!document.querySelector(".match-result")')
     wait('[...document.fonts].length===4&&[...document.fonts].every(f=>f.status==="loaded")')
     if pose=='walk':wait('artPending.size===1')
     data=js('const e=document.querySelector(".walter-review-sprite"),s=getComputedStyle(e);return {sheet:s.backgroundSize,bg:s.backgroundImage,y:parseFloat(s.backgroundPositionY),pending:artPending.size,nodes:[...document.querySelectorAll(".timer-digits")].map(e=>[e.offsetWidth,e.offsetHeight,e.textContent]),panel:document.querySelector(".side-panel").scrollHeight<=625}')
     columns=2 if version in ['v1','v2'] else 6
     assert data['sheet']==f'{48 if pose=="idle" else 48*columns}px 256px' and data['y']==-64*row and data['pending']==(1 if pose=='walk' else 0) and data['panel'],data
     assert f'walter-sample-{version}/{pose}.png' in data['bg'] and data['nodes']==[[144,42,'05:00'],[144,42,'00:00']],data
     frames=[]
     if pose=='walk' and facing=='down':
      frames=req('POST','/execute/async',{'script':'const done=arguments[arguments.length-1],seen=[],start=performance.now();const tick=now=>{const f=-parseFloat(getComputedStyle(document.querySelector(".walter-review-sprite")).backgroundPositionX)/48;if(seen.at(-1)!==f)seen.push(f);if(now-start>1000)done(seen);else requestAnimationFrame(tick)};requestAnimationFrame(tick)','args':[]})
      assert len(set(frames))==columns and any(a==columns-1 and b==0 for a,b in zip(frames,frames[1:])),frames
     compatibility.append(dict(serving=serving,version=version,pose=pose,facing=facing,data=data,frames=frames))
  for four in [False,True]:
   for crowd in [False,True]:
    req('POST','/url',{'url':url});wait('document.querySelector(".design-stage") && getComputedStyle(document.querySelector(".design-stage")).visibility==="visible"');clock_hook()
    if four:click('Show four players')
    if crowd:click('Apply sample update')
    assert js('return !document.querySelector(".walter-review-sprite,.typography-sample,.combat-tools,[data-combat]") && !!document.querySelector(".input-tools") && artPending.size===0')
    compatibility.append(dict(serving=serving,ordinary=True,width=1024,four=four,crowd=crowd))
 (out/'firefox-compatibility.json').write_text(json.dumps(compatibility,indent=2))
 # Trusted key/focus wiring against actual component actions.
 req('POST','/url',{'url':'http://127.0.0.1:5196/?art=walter-v4&pose=walk&facing=down&typography=sample'});wait('!!document.querySelector(".arena")');click('Show match samples');click('Winner sample')
 js('const s=document.createElement("script");s.type="module";s.textContent=`window.combatApp=(await import(document.querySelector(\'script[src*="main.ts"]\').src)).app;`;document.head.append(s)');wait('!!window.combatApp')
 def key(kind,value):return req('POST','/actions',{'actions':[{'type':'key','id':'combat','actions':[{'type':kind,'value':value}]}]})
 js('document.querySelector(".arena").focus()');key('keyDown','w');assert js('return combatApp.state.input.direction')=='up'
 key('keyDown','d');assert js('return combatApp.state.input.direction')=='right';key('keyUp','d');assert js('return combatApp.state.input.direction')=='up'
 js('document.querySelector("input").focus()');assert js('return combatApp.state.input.direction')=='none';key('keyUp','w')
 frozen=js('return JSON.stringify(combatApp.state.matchSample.data)');time.sleep(1.1);assert js('return JSON.stringify(combatApp.state.matchSample.data)')==frozen
 before=js('return {scene:JSON.stringify(combatApp.state.scene),bombs:combatApp.state.input.bombCount}')
 js('document.querySelector(".arena").focus()');key('keyDown',' ');key('keyDown',' ');key('keyUp',' ');assert js('return combatApp.state.input.bombCount')==before['bombs']+1
 js('document.querySelector("input").focus()');key('keyDown',' ');key('keyUp',' ');assert js('return combatApp.state.input.bombCount')==before['bombs']+1;assert js('return JSON.stringify(combatApp.state.scene)')==before['scene'];req('DELETE','/actions')
 # Actual mounted scopes and mocked scheduler cleanup, stale callbacks/detached UI.
 chrome=(out/'browser.mjs').read_text();body=chrome.split('const lifecycle=await p.evaluate(async()=>{')[1].split('\n });')[0].replace('testApp.dispose()','combatApp.dispose()')
 js('const s=document.createElement("script");s.type="module";s.textContent=arguments[0];document.head.append(s)','try{window.combatLifecycle=await(async()=>{'+body+'})();}catch(e){window.combatLifecycleError=String(e)}');wait('!!window.combatLifecycle || !!window.combatLifecycleError');assert not js('return window.combatLifecycleError')
 lifecycle=js('return window.combatLifecycle')
 for r in lifecycle:assert r['pendingBefore']==1 and r['pendingAfter']==0 and r['final']==r['after'] and r['tasks']==0 and r['removed'] and not any(r['resources'].values()),r
 (out/'firefox-results.json').write_text(json.dumps({'browser':session['capabilities']['browserVersion'],'build':session['capabilities']['moz:buildID'],'headless':True,'reports':reports,'compatibility':compatibility,'trustedInput':True,'spaceIsolated':True,'lifecycle':lifecycle},indent=2));print('PASS Firefox combat matrix',len(reports),'plus input and five disposals',flush=True)
finally:req('DELETE','')
