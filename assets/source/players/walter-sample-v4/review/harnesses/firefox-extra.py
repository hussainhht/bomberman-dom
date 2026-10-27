exec(open('/private/tmp/walter-v4/firefox-review.py').read().split('reports=[]')[0])
req('DELETE','/actions')
req('POST','/url',{'url':'http://127.0.0.1:5173/?art=walter-v4&pose=walk&facing=down'})
for n in range(80):
 if js('return !!document.querySelector(".walter-review-sprite") && document.hasFocus() && getComputedStyle(document.querySelector(".design-stage")).visibility==="visible"'):break
 time.sleep(.05)
js('const s=document.createElement("script");s.type="module";s.textContent=`const {app}=await import(document.querySelector(\'script[src*="main.ts"]\').src);window.review10App=app;`;document.head.append(s)')
for n in range(50):
 if js('return !!window.review10App'):break
 time.sleep(.05)
def key(kind,value):req('POST','/actions',{'actions':[{'type':'key','id':'review10','actions':[{'type':kind,'value':value}]}]})
def state():return js('return {...review10App.state.input}')
time.sleep(.2)
js('document.querySelector(".arena").focus()')
assert state()['focused']
key('keyDown','w');assert state()['direction']=='up'
key('keyDown','d');assert state()['direction']=='right'
key('keyUp','d');assert state()['direction']=='up'
js('document.querySelector("input").focus()');assert state()['direction']=='none'
js('document.querySelector(".arena").focus()');key('keyDown','w');assert state()['direction']=='none'
key('keyUp','w');key('keyDown','w');assert state()['direction']=='up';key('keyUp','w')
before=state()['bombCount'];key('keyDown',' ');key('keyDown',' ');assert state()['bombCount']==before+1;time.sleep(.35);assert state()['bombCount']==before+1;key('keyUp',' ')
js('document.querySelector("input").focus()');key('keyDown',' ');key('keyUp',' ');assert state()['bombCount']==before+1
req('DELETE','/actions')
# Execute timing/lifecycle harness in the actual page's module realm.
text=Path('/private/tmp/walter-v4/art-v4-clock.mjs').read_text()
setup=text.split('await p.addInitScript(()=>{')[1].split('\n });')[0]
js(setup)
body=text.split('const report=await p.evaluate(async()=>{')[1].split('\n });')[0]
source='try {window.clockReviewResult=await (async()=>{'+body+'})();}catch(e){window.clockReviewError=String(e)}'
js('const s=document.createElement("script");s.type="module";s.textContent=arguments[0];document.head.append(s)',source)
for n in range(100):
 data=js('return {report:window.clockReviewResult,error:window.clockReviewError}')
 if data.get('report') or data.get('error'):break
 time.sleep(.05)
assert not data.get('error'),data
r=data['report'];assert [v['frame'] for v in r['samples']]==[0,1,2,3,4,5,0,0,3,3]
assert [v['commits'] for v in r['samples']]==[0,1,2,3,4,5,6,6,7,7]
assert r['before']==r['after'];assert r['idlePending']==r['ordinaryPending']==0
for k in ['retired','legacyRetired','idleRetired','ordinaryRetired']:
 assert r[k]['pending']==0 and not any(r[k]['resources'].values()),r[k]
(out/'firefox-input-clock.json').write_text(json.dumps(data,indent=2));print('Firefox trusted priority/focus/fresh-press/Space and supplied-clock/disposal/stale-callback PASS')
