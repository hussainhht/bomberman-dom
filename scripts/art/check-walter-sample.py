"""Inspect candidate export pixels/lineage; requires Python 3 + Pillow."""
from pathlib import Path
from PIL import Image, ImageChops
import hashlib, json
root = Path(__file__).resolve().parents[2]
base = root/'public/assets/review/walter-sample-v1'
record = json.loads((root/'assets/source/players/walter-sample-v1/export-record.json').read_text())
assert hashlib.sha256((root/record['source']).read_bytes()).hexdigest() == record['sourceSha256']
results = {}
for name, size, cols in [('idle.png',(48,256),1), ('walk.png',(96,256),2)]:
    im = Image.open(base/name)
    assert im.size == size and im.mode == 'RGBA'
    assert im.info.get('srgb') == 0
    assert set(im.getchannel('A').getdata()) == {0,255}
    assert len(im.getcolors()) <= 32
    boxes=[]
    for row in range(4):
        for col in range(cols):
            frame=im.crop((col*48,row*64,(col+1)*48,(row+1)*64))
            box=frame.getbbox(); assert box
            assert box[0] >= 8 and box[2] <= 40 and box[1] >= 8 and box[3] == 56,box
            boxes.append(box)
    results[name]={'size':size,'alpha':'binary transparent/opaque','colors':len(im.getcolors()),'frameBounds':boxes,'sha256':hashlib.sha256((base/name).read_bytes()).hexdigest()}
    assert results[name]['sha256'] == record['outputs'][name]
walk=Image.open(base/'walk.png'); differences=[]
for row in range(4):
    a=walk.crop((0,row*64,48,(row+1)*64));b=walk.crop((48,row*64,96,(row+1)*64))
    changed=sum(x!=y for x,y in zip(a.getdata(),b.getdata()));assert changed>50
    differences.append(changed)
results['walkChangedPixelsByRow']=differences
results['status']='export checks passed; visual gait/reference/mixed-asset approval still pending'
(root/'assets/source/players/walter-sample-v1/export-checks.json').write_text(json.dumps(results,indent=2)+'\n')
print(json.dumps(results,indent=2))
