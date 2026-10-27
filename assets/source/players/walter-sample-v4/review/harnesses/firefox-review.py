from pathlib import Path
import urllib.request,json,base64,time
out=Path('/private/tmp/walter-v4');sid=json.loads((out/'firefox-session.json').read_text())['value']['sessionId'];base='http://127.0.0.1:4464/session/'+sid

def req(method,path,body=None):
 data=None if body is None else json.dumps(body).encode()
 r=json.load(urllib.request.urlopen(urllib.request.Request(base+path,data=data,method=method,headers={'Content-Type':'application/json'}),timeout=30))['value']
 if isinstance(r,dict) and r.get('error'):raise RuntimeError(r)
 return r

def js(code,*args):return req('POST','/execute/sync',{'script':code,'args':args})
reports=[]
try:
 for width,height in [(1920,1080),(1280,720),(1024,576)]:
  req('POST','/window/rect',{'width':width,'height':height})
  for n in range(3):
   w,h=js('return [innerWidth,innerHeight]')
   if [w,h]==[width,height]:break
   rect=req('GET','/window/rect');req('POST','/window/rect',{'width':rect['width']+width-w,'height':rect['height']+height-h})
  assert js('return [innerWidth,innerHeight]')==[width,height]
  for facing in ['up','right','down','left']:
   for version in ['v1','v2','v3','v4']:
    req('POST','/url',{'url':f'http://127.0.0.1:5173/?art=walter-{version}&pose=walk&facing={facing}'})
    for n in range(60):
     if js('return !!document.querySelector(".walter-review-sprite") && getComputedStyle(document.querySelector(".design-stage")).visibility === "visible"'):break
     time.sleep(.05)
    js('document.querySelector(".fixture-switch").click();window.savedSprite=document.querySelector(".walter-review-sprite");window.savedEntity=savedSprite.parentElement;window.savedLabel=document.querySelector("[data-player-label=example-walter]")')
    for scene in ['corners','crowd']:
     if scene=='crowd':js('Array.from(document.querySelectorAll("button")).find(e=>e.textContent==="Apply sample update").click()')
     data=req('POST','/execute/async',{'script':'''const done=arguments[arguments.length-1],start=performance.now(),seq=[];const step=now=>{const e=document.querySelector('.walter-review-sprite'),f=-parseFloat(getComputedStyle(e).backgroundPositionX)/48;if(seq.at(-1)?.frame!==f)seq.push({at:now-start,frame:f});if(now-start>1100){const r=document.querySelector('.design-stage').getBoundingClientRect();done({seq,elapsed:now-start,inner:[innerWidth,innerHeight],dpr:devicePixelRatio,stage:[r.x,r.y,r.width,r.height],bg:getComputedStyle(e).backgroundImage,frame:[e.offsetWidth,e.offsetHeight],sheet:getComputedStyle(e).backgroundSize,reused:e===savedSprite&&e.parentElement===savedEntity&&document.querySelector('[data-player-label=example-walter]')===savedLabel,tiles:document.querySelectorAll('.tile').length,players:document.querySelectorAll('.player-card').length,overflow:document.documentElement.scrollWidth>innerWidth||document.documentElement.scrollHeight>innerHeight,canvas:document.querySelectorAll('canvas').length})}else requestAnimationFrame(step)};requestAnimationFrame(step)''','args':[]})
     assert f'walter-sample-{version}/walk.png' in data['bg'] and data['frame']==[48,64],data
     cols=6 if version in ['v3','v4'] else 2
     assert sorted(set(v['frame'] for v in data['seq']))==list(range(cols)),data
     assert any(a['frame']==cols-1 and b['frame']==0 for a,b in zip(data['seq'],data['seq'][1:])),data
     assert data['sheet']==('288px 256px' if version in ['v3','v4'] else '96px 256px')
     assert data['tiles']==143 and data['players']==4 and data['reused'] and not data['overflow'] and data['canvas']==0
     assert data['stage']==[0,0,width,height],data
     reports.append(dict(width=width,height=height,facing=facing,version=version,scene=scene,**data))
     if version in ['v3','v4'] and facing in ['up','down']:
      (out/f'firefox-{version}-{width}-{facing}-{scene}.png').write_bytes(base64.b64decode(req('GET','/screenshot')))
    print(width,facing,version,'pass',flush=True)
 (out/'firefox-native.json').write_text(json.dumps(reports,indent=2))
 print('Firefox158 native matrix PASS',len(reports),flush=True)
except:
 (out/'firefox-native-partial.json').write_text(json.dumps(reports,indent=2));raise
