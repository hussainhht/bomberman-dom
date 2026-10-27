from pathlib import Path
prefix=Path('/private/tmp/bombing-bad-match-display-20261016/firefox.py').read_text().split('check=(out/')[0]
exec(prefix.replace('firefox-capabilities.json','firefox-fallback-capabilities.json'))
cases=[];combat=[]
try:
 for width,height in [(1024,576),(1280,720)]:
  req('POST','/window/rect',{'width':width,'height':height})
  for n in range(3):
   w,h=js('return [innerWidth,innerHeight]')
   if [w,h]==[width,height]:break
   r=req('GET','/window/rect');req('POST','/window/rect',{'width':r['width']+width-w,'height':r['height']+height-h})
  for four in [False,True]:
   for crowd in [False,True]:
    req('POST','/url',{'url':'http://127.0.0.1:5218/?art=walter-v4&pose=walk&facing=down&typography=sample'});wait('document.querySelector(".design-stage") && getComputedStyle(document.querySelector(".design-stage")).visibility==="visible"')
    if four:click('Show four players')
    if crowd:click('Apply sample update')
    click('Show match samples');wait('[...document.fonts].length===4&&[...document.fonts].every(f=>f.status==="error")')
    for example,text in [('Winner sample','02:38'),('Time draw sample','00:00'),('Reset match samples','05:00')]:
     click(example);wait('document.querySelector(".match-time-digits")?.textContent==='+json.dumps(text))
     data=js('return {fonts:[...document.fonts].map(f=>[f.family,f.status]),clock:[document.querySelector(".match-time-digits").offsetWidth,document.querySelector(".match-time-digits").offsetHeight,document.querySelector(".match-time-digits").textContent],timers:[...document.querySelectorAll(".timer-digits")].map(e=>[e.offsetWidth,e.offsetHeight,e.textContent]),panel:document.querySelector(".side-panel").scrollHeight<=625,buttons:[...document.querySelectorAll(".combat-toggle,.match-toggle")].map(e=>e.offsetHeight)}')
     assert data['panel'] and data['clock']==[126,36,text] and data['timers']==[[144,42,'05:00'],[144,42,'00:00']] and data['buttons']==[44,44],data
     if width==1024 and four and crowd and example=='Winner sample':(out/'firefox-fallback-minimum.png').write_bytes(base64.b64decode(req('GET','/screenshot')))
     cases.append(dict(width=width,height=height,four=four,crowd=crowd,example=example,**data))
    def key(kind,value):req('POST','/actions',{'actions':[{'type':'key','id':'fallback','actions':[{'type':kind,'value':value}]}]})
    js('document.querySelector(".arena").focus()');key('keyDown','w');wait('document.querySelector(".input-direction").textContent==="Direction: up"');js('document.querySelector("input").focus()');wait('document.querySelector(".input-direction").textContent==="Direction: none"');key('keyUp','w')
    field=js('return document.querySelector("input")')['element-6066-11e4-a52e-4f735466cecf'];req('POST','/element/'+field+'/value',{'text':'Bader عبدالرحمن'});assert js('return document.querySelector("input").value')=='Bader عبدالرحمن';req('DELETE','/actions')
 for four in [False,True]:
  for crowd in [False,True]:
   req('POST','/url',{'url':'http://127.0.0.1:5216/?art=walter-v4&pose=walk&facing=down&typography=sample'});wait('document.querySelector(".design-stage") && getComputedStyle(document.querySelector(".design-stage")).visibility==="visible"')
   if four:click('Show four players')
   if crowd:click('Apply sample update')
   click('Show match samples');click('Winner sample');click('Show combat samples');wait('!!document.querySelector(".combat-tools") && !document.querySelector(".match-time,.match-result")')
   for stage in range(5):
    if stage:click('Next combat step')
    wait(f'document.querySelector(".combat-stage")?.textContent.startsWith("Step {stage+1}/5")')
    data=js('return {entities:document.querySelectorAll("[data-combat]").length,panel:document.querySelector(".side-panel").scrollHeight<=625,protected:document.querySelector("[data-entity=example-walter]").classList.contains("protected"),out:document.querySelector("[data-entity=example-jesse]").classList.contains("eliminated")}')
    assert data['entities']==[0,2,9,3,0][stage] and data['panel'] and data['protected']==(stage==2) and data['out']==(stage==4),data
    combat.append(dict(four=four,crowd=crowd,stage=stage,**data))
 (out/'firefox-fallback.json').write_text(json.dumps(dict(browser=session['capabilities']['browserVersion'],genuine503=True,cases=cases,combat=combat),indent=2));print('Firefox fallback PASS',len(cases),'combat regression',len(combat),flush=True)
finally:req('DELETE','')
