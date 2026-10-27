"""One-time v3 pose reference extraction before v4 edits; never rewrites a baseline."""
from pathlib import Path
import json,hashlib,importlib.util
from PIL import Image,ImageDraw
root=Path(__file__).resolve().parents[2]; out=root/'assets/source/players/walter-sample-v4';out.mkdir(parents=True,exist_ok=True)
spec=importlib.util.spec_from_file_location('v3',root/'scripts/art/export-walter-v3.py');m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
paths=[]
for v in ['v1','v2','v3']:
 for prefix in ['assets/source/players','public/assets/review']:
  paths += [p for p in (root/prefix/f'walter-sample-{v}').rglob('*') if p.is_file()]
paths += [p for p in (root/'scripts/art').glob('*') if p.is_file()]
assert not (out/'preservation-baseline.json').exists(), 'Never overwrite the original preservation baseline'
(out/'preservation-baseline.json').write_text(json.dumps({str(p.relative_to(root)):hashlib.sha256(p.read_bytes()).hexdigest() for p in paths},indent=2)+'\n')
for d in ['up','right','down']:
 p=root/f'assets/source/players/walter-sample-v3/{d}-cycle-{"arms" if d=="up" else "corrected"}.png'
 parts=m.extract(p)
 for i in [2,3,4,5]: parts[i][0].save(out/f'{d}-v3-frame{i+1}-reference.png')
 # reference neighbors plus edit target on one board, original native scale
 board=Image.new('RGBA',(1600,850),(30,33,36,255));draw=ImageDraw.Draw(board)
 for j,i in enumerate([2,3,4]):
  im=parts[i][0];board.alpha_composite(im,(j*530+(530-im.width)//2,65));draw.text((j*530+80,20),f'{d} FRAME {i+1} '+('EDIT TARGET' if i==3 else 'KEEP REFERENCE'),fill='white')
 board.save(out/f'{d}-frame4-context.png')
print(out)

# Neighbor board for the conditional down6 attempt (generated only after the
# three-cell native assessment; retained even though that attempt was rejected).
parts=m.extract(root/'assets/source/players/walter-sample-v3/down-cycle-corrected.png')
parts[0][0].save(out/'down-v3-frame1-reference.png')
board=Image.new('RGBA',(1600,850),'#202326');draw=ImageDraw.Draw(board)
for col,i in enumerate([4,5,0]):
 im=parts[i][0];board.alpha_composite(im,(col*530+(530-im.width)//2,65))
 draw.text((col*530+40,20),f'down frame{i+1} '+('EDIT TARGET' if i==5 else 'REFERENCE'),fill='white')
board.save(out/'down-frame6-context.png')
