"""Mechanical export of generated source pixels; no drawing or synthesized poses.
Run with Python 3 + Pillow. Original generated PNGs are never overwritten.
"""
from collections import deque
from pathlib import Path
import json, hashlib
from PIL import Image, PngImagePlugin

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / 'assets/source/players/walter-sample-v1/atlas-gait-revision.png'
OUT = ROOT / 'public/assets/review/walter-sample-v1'
im = Image.open(SOURCE).convert('RGBA')
alpha = im.getchannel('A')
mask = bytearray(1 if a >= 128 else 0 for a in alpha.getdata())
w, h = im.size
components = []
for start in range(w * h):
    if not mask[start]:
        continue
    mask[start] = 0
    queue = deque([start]); pixels = []
    while queue:
        i = queue.popleft(); pixels.append(i)
        x, y = i % w, i // w
        for j in ([i-1] if x else []) + ([i+1] if x+1 < w else []) + ([i-w] if y else []) + ([i+w] if y+1 < h else []):
            if mask[j]:
                mask[j] = 0; queue.append(j)
    if len(pixels) >= 10000:
        xs = [i % w for i in pixels]; ys = [i // w for i in pixels]
        components.append({'box': (min(xs), min(ys), max(xs)+1, max(ys)+1), 'pixels': pixels})
assert len(components) == 12, f'Expected 12 separated generated figures, found {len(components)}'
# The generator did not honor an exact grid; use separated silhouettes, not
# guessed equal crops that would clip a head/boot. Source rows are up/down/right/left.
components.sort(key=lambda c: c['box'][1])
rows = [sorted(components[r:r+3], key=lambda c: c['box'][0]) for r in range(0, 12, 3)]
ordered = [rows[r] for r in [0, 2, 1, 3]]
scale = min(48 / max(c['box'][3]-c['box'][1] for c in components),
            32 / max(c['box'][2]-c['box'][0] for c in components))
frames = []
records = []
for row in ordered:
    for c in row:
        left, top, right, bottom = c['box']
        crop = im.crop(c['box'])
        clean = Image.new('L', crop.size)
        for i in c['pixels']:
            clean.putpixel((i % w-left, i // w-top), 255)
        crop.putalpha(clean)
        size = (round(crop.width*scale), round(crop.height*scale))
        crop = crop.resize(size, Image.Resampling.NEAREST)
        frame = Image.new('RGBA', (48, 64))
        x = 24 - crop.width//2; y = 56 - crop.height
        frame.alpha_composite(crop, (x, y))
        frames.append(frame)
        records.append({'sourceBox': list(c['box']), 'exportBox': [x,y,x+size[0],y+size[1]]})
# One common bounded palette for all frames; preserve hard binary alpha.
atlas = Image.new('RGBA', (144,256))
for i, frame in enumerate(frames): atlas.alpha_composite(frame, ((i%3)*48,(i//3)*64))
atlas = atlas.quantize(colors=32, method=Image.Quantize.FASTOCTREE).convert('RGBA')
idle = Image.new('RGBA',(48,256)); walk = Image.new('RGBA',(96,256))
for row in range(4):
    idle.alpha_composite(atlas.crop((0,row*64,48,(row+1)*64)), (0,row*64))
    # The generated last two poses remain too alike at runtime size. Use the
    # generated contact/idle pose plus passing pose for this review-only cycle.
    walk.alpha_composite(atlas.crop((0,row*64,96,(row+1)*64)), (0,row*64))
png = PngImagePlugin.PngInfo(); png.add(b'sRGB',b'\x00')
OUT.mkdir(parents=True,exist_ok=True)
for name,sheet in [('idle.png',idle),('walk.png',walk)]: sheet.save(OUT/name,pnginfo=png,optimize=True)
metadata={'assetFormatVersion':1,'frameWidthPx':48,'frameHeightPx':64,'anchorPx':{'x':24,'y':56},'directionRows':['up','right','down','left'],'sheets':{'idle':{'file':'idle.png','columns':1,'rows':4,'frameDurationMs':None},'walk':{'file':'walk.png','columns':2,'rows':4,'frameDurationMs':120}}}
(OUT/'sprite.json').write_text(json.dumps(metadata,indent=2)+'\n')
export={'source':str(SOURCE.relative_to(ROOT)),'sourceSha256':hashlib.sha256(SOURCE.read_bytes()).hexdigest(),'alphaThreshold':128,'walkSourceColumns':[0,1],'walkNote':'Generated contact/idle pose plus passing pose; third source pose remains too similar. Gait needs team review.','scale':scale,'method':'largest separated source silhouettes, shared scale, nearest-neighbor, bottom-center registration at (24,56), common 32-color quantization','sourceRowOrder':['up','down','right','left'],'exportRowOrder':metadata['directionRows'],'frames':records,'outputs':{p.name:hashlib.sha256(p.read_bytes()).hexdigest() for p in sorted(OUT.iterdir()) if p.is_file()}}
(ROOT/'assets/source/players/walter-sample-v1/export-record.json').write_text(json.dumps(export,indent=2)+'\n')
print(json.dumps({'sourceSize':im.size,'figures':len(frames),'scale':scale,'outputs':export['outputs']},indent=2))
