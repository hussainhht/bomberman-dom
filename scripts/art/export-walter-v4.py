"""Isolated three-cell source preparation; no changes to v1/v2/v3 exports."""
from pathlib import Path
import hashlib, json, shutil, importlib.util
from PIL import Image, PngImagePlugin
ROOT=Path(__file__).resolve().parents[2]
SOURCE=ROOT/'assets/source/players/walter-sample-v4'
OUT=ROOT/'public/assets/review/walter-sample-v4'
V3=ROOT/'public/assets/review/walter-sample-v3'
spec=importlib.util.spec_from_file_location('v3export', ROOT/'scripts/art/export-walter-v3.py')
v3=importlib.util.module_from_spec(spec);spec.loader.exec_module(v3)
sha=lambda p: hashlib.sha256(p.read_bytes()).hexdigest()
pixels=lambda im: hashlib.sha256(im.tobytes()).hexdigest()
DIRECTIONS=['up','right','down','left']

def main():
 old=Image.open(V3/'walk.png').convert('RGBA'); walk=old.copy()
 legacy=Image.open(ROOT/'public/assets/review/walter-sample-v1/walk.png').convert('RGBA')
 colors=sorted({p[:3] for p in legacy.getdata() if p[3]})
 palette=Image.new('P',(1,1));palette.putpalette([c for color in colors for c in color]+list(colors[0])*(256-len(colors)))
 record3=json.loads((ROOT/'assets/source/players/walter-sample-v3/export-record.json').read_text())
 scale=record3['sharedScale']; records=[]
 for row,direction in enumerate(DIRECTIONS):
  for col in range(6):
   cellbox=(col*48,row*64,(col+1)*48,(row+1)*64); before=old.crop(cellbox)
   rec={'direction':direction,'frame':col+1,'v3PixelSha256':pixels(before),'reused':direction=='left' or col!=3}
   if not rec['reused']:
    path=SOURCE/f'{direction}-frame4-attempt{2 if direction=="right" else 1}.png'; original=Image.open(path).convert('RGBA')
    alpha=original.getchannel('A').point(lambda a:255 if a>=128 else 0)
    box=alpha.getbbox(); crop=original.crop(box);crop.putalpha(alpha.crop(box))
    # Generated single figures have different native resolutions. Normalize each
    # uniformly to its target's source height, then use the frozen v3 scale.
    target=record3['rows'][row]['frames'][col]['sourceBox'];target_h=target[3]-target[1]
    factor=target_h/crop.height
    size=(round(crop.width*factor*scale),round(crop.height*factor*scale))
    crop=crop.resize(size,Image.Resampling.NEAREST)
    a=crop.getchannel('A');crop=crop.convert('RGB').quantize(palette=palette,dither=Image.Dither.NONE).convert('RGBA');crop.putalpha(a)
    x,y=24-crop.width//2,56-crop.height;frame=Image.new('RGBA',(48,64));frame.alpha_composite(crop,(x,y))
    dx=round(v3.head_center(before)-v3.head_center(frame));dy=9-frame.getbbox()[1]
    frame=Image.new('RGBA',(48,64));frame.alpha_composite(crop,(x+dx,y+dy))
    assert sum(a>0 for a in frame.getchannel('A').getdata())==sum(a>0 for a in crop.getchannel('A').getdata()),'clipping'
    walk.paste(frame,(col*48,row*64))
    rec.update(source=str(path.relative_to(ROOT)),sourceSha256=sha(path),alphaBox=box,uniformNormalization=factor,scaledSize=size,translation=[dx,dy])
   else: frame=before
   rec.update(pixelSha256=pixels(frame),bounds=frame.getbbox());records.append(rec)
 OUT.mkdir(parents=True,exist_ok=True);png=PngImagePlugin.PngInfo();png.add(b'sRGB',b'\x00')
 walk.save(OUT/'walk.png',pnginfo=png,optimize=True)
 for name in ['idle.png','sprite.json']:shutil.copyfile(V3/name,OUT/name)
 catalog={v:json.loads((ROOT/f'public/assets/review/walter-sample-{v}/sprite.json').read_text()) for v in ['v1','v2','v3','v4']}
 (SOURCE/'preview-metadata.json').write_text(json.dumps(catalog,indent=2)+'\n')
 record={'candidate':'walter-v4','v3Scale':scale,'method':'21 runtime cells copied byte-for-byte; 3 imagegen single-pose replacements, alpha>=128, uniform source-height normalization to v3 contact, frozen v3 scale/palette, nearest-neighbor, rigid head/crown registration. No stretching, drawing, mirroring or timing changes.','cells':records,'catalogSha256':sha(SOURCE/'preview-metadata.json'),'outputs':{n:sha(OUT/n) for n in ['idle.png','walk.png','sprite.json']},'acceptance':'Source identity/anatomy and gait require visual review; pixel checks do not establish acceptance.'}
 (SOURCE/'export-record.json').write_text(json.dumps(record,indent=2)+'\n')
 print(json.dumps({'outputs':record['outputs'],'changed':[r for r in records if not r['reused']]},indent=2))
if __name__=='__main__':main()
