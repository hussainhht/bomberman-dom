"""V4 lineage/pixel validation. Visual pose acceptance remains separate."""
from pathlib import Path
import hashlib,json
from PIL import Image
ROOT=Path(__file__).resolve().parents[2];S=ROOT/'assets/source/players/walter-sample-v4';O=ROOT/'public/assets/review/walter-sample-v4'
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
r=json.loads((S/'export-record.json').read_text());p=json.loads((S/'provenance.json').read_text());baseline=json.loads((S/'preservation-baseline.json').read_text())
for path,digest in baseline.items():assert sha(ROOT/path)==digest,path
for call in p['calls']:
 for key in ['output','prompt']:assert sha(S/call[key])==call[key+'Sha256']
 for path,digest in call['inputs'].items():assert sha(ROOT/path)==digest,path
for path,digest in p['references'].items():assert sha(ROOT/path)==digest,path
for name,digest in r['outputs'].items():assert sha(O/name)==digest,name
assert sha(S/'preview-metadata.json')==r['catalogSha256']
catalog=json.loads((S/'preview-metadata.json').read_text())
for v in ['v1','v2','v3','v4']:assert catalog[v]==json.loads((ROOT/f'public/assets/review/walter-sample-{v}/sprite.json').read_text())
for n in ['sprite.json','idle.png']:assert (O/n).read_bytes()==(ROOT/'public/assets/review/walter-sample-v3'/n).read_bytes()
meta=catalog['v4'];assert meta==catalog['v3'];assert meta['anchorPx']=={'x':24,'y':56};assert meta['sheets']['walk']['columns']==6 and meta['sheets']['walk']['frameDurationMs']==120
old=Image.open(ROOT/'public/assets/review/walter-sample-v3/walk.png');new=Image.open(O/'walk.png');changed=[]
palette={v for v in Image.open(ROOT/'public/assets/review/walter-sample-v1/walk.png').getdata() if v[3]}
for name,size,cols in [('idle.png',(48,256),1),('walk.png',(288,256),6)]:
 im=Image.open(O/name);assert im.mode=='RGBA' and im.size==size and im.info['srgb']==0
 assert set(im.getchannel('A').getdata())=={0,255};assert len(im.getcolors())<=32
 assert {v for v in im.getdata() if v[3]}<=palette
 for row in range(4):
  hashes=set()
  for col in range(cols):
   f=im.crop((48*col,64*row,48*(col+1),64*(row+1)));box=f.getbbox();assert box and box[0]>=2 and box[2]<=46 and box[1]>=6 and box[3]<=60
   digest=hashlib.sha256(f.tobytes()).hexdigest();hashes.add(digest)
   if name=='walk.png':
    cell=r['cells'][row*6+col];assert digest==cell['pixelSha256'];assert box[1]==9
    before=old.crop((48*col,64*row,48*(col+1),64*(row+1)))
    assert (before.tobytes()==f.tobytes())==cell['reused']
    if not cell['reused']:changed.append([cell['direction'],col+1]);assert sha(ROOT/cell['source'])==cell['sourceSha256']
  assert len(hashes)==cols
assert changed==[['up',4],['right',4],['down',4]],changed
result={'status':'PASS: lineage, legacy preservation, 21 exact reused cells, 3 changed cells, alpha/boxes/palette/metadata/anchors. This does not prove gait/anatomy.','preservedFiles':len(baseline),'changed':changed,'reused':21,'loopMs':720,'outputs':r['outputs']}
(S/'export-checks.json').write_text(json.dumps(result,indent=2)+'\n');print(json.dumps(result,indent=2))
