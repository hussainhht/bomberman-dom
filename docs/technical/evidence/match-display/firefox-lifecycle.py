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
(out/'firefox-lifecycle-capabilities.json').write_text(json.dumps(session,indent=2));base=driver+'/session/'+session['sessionId']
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
try:
 req('POST','/url',{'url':'http://127.0.0.1:5196/?art=walter-v4&pose=walk&facing=down'});wait('!!document.querySelector(".arena")');clock_hook()
 js('const s=document.createElement("script");s.type="module";s.textContent=`window.combatApp=(await import(document.querySelector(\'script[src*="main.ts"]\').src)).app;`;document.head.append(s)');wait('!!window.combatApp')
 chrome=(out/'browser.mjs').read_text();body=chrome.split('const lifecycle=await p.evaluate(async()=>{')[1].split('\n });')[0].replace('testApp.dispose()','combatApp.dispose()')
 js('const s=document.createElement("script");s.type="module";s.textContent=arguments[0];document.head.append(s)','try{window.combatLifecycle=await(async()=>{'+body+'})();}catch(e){window.combatLifecycleError=String(e)}');wait('!!window.combatLifecycle || !!window.combatLifecycleError');assert not js('return window.combatLifecycleError')
 lifecycle=js('return window.combatLifecycle')
 for r in lifecycle:assert r['before']>0 and r['pendingBefore']==1 and r['pendingAfter']==0 and r['final']==r['after'] and r['tasks']==0 and r['removed'] and not any(r['resources'].values()),r
 result=json.loads((out/'firefox-results.json').read_text());result['lifecycle']=lifecycle;result['activeInputDisposal']=True;(out/'firefox-results.json').write_text(json.dumps(result,indent=2));print('Firefox active input disposal PASS',lifecycle,flush=True)
finally:req('DELETE','')
