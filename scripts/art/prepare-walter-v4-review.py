"""Archive complete native-running cycles; label/pad screenshots without resizing."""
from pathlib import Path
import hashlib,json,shutil,sys
from PIL import Image,ImageDraw
ROOT=Path(__file__).resolve().parents[2];BASE=ROOT/'assets/source/players/walter-sample-v4/review';SRC=Path(sys.argv[1]);OUT=BASE/'native';OUT.mkdir(parents=True,exist_ok=True)
reports=json.loads((SRC/'sequences.json').read_text());selected=[]
assert len(reports)==48
for r in reports:
 frames=r['frames'];start=next(i for i in range(len(frames)-6) if [f['frame'] for f in frames[i:i+7]]==[1,2,3,4,5,6,1])
 cycle=frames[start:start+7];stem=f"{r['width']}-{r['version']}-{r['scene']}-{r['facing']}"
 images=[]
 for f in cycle:
  shutil.copyfile(SRC/f['file'],OUT/f['file']);images.append(Image.open(SRC/f['file']).convert('RGB'))
 durations=[cycle[i+1]['at']-cycle[i]['at'] for i in range(6)]
 assert all(0<x<240 for x in durations),durations
 images[0].save(OUT/f'{stem}.gif',save_all=True,append_images=images[1:6],duration=durations,loop=0)
 selected.append({**r,'frames':cycle,'gif':f'{stem}.gif','durationMs':durations,'note':'Native running app, no frame actions or paused clock. GIF uses measured accepted screenshot intervals (GIF quantizes to 10ms); runtime remains 120ms.'})
(OUT/'sequences.json').write_text(json.dumps(selected,indent=2)+'\n')
for width in [1920,1280,1024]:
 for scene in ['corners','crowd']:
  group=[r for r in selected if r['width']==width and r['scene']==scene]
  w,h=Image.open(OUT/group[0]['frames'][0]['file']).size
  sheet=Image.new('RGB',(6*w,8*(h+24)+24),'#202326');dr=ImageDraw.Draw(sheet)
  for col in range(6):dr.text((col*w+4,4),f'frame {col+1}',fill='white')
  for row,(d,v) in enumerate((d,v) for d in ['up','right','down','left'] for v in ['v3','v4']):
   r=next(r for r in group if r['facing']==d and r['version']==v);y=24+row*(h+24);dr.text((4,y),f'{d} {v}',fill='white')
   for col,f in enumerate(r['frames'][:6]):sheet.paste(Image.open(OUT/f['file']),(col*w,y+24))
  sheet.save(BASE/f'native-poses-{width}-{scene}.png')
html=['<!doctype html><meta charset="utf-8"><title>Walter v3/v4 native capture comparison</title><style>body{background:#202326;color:white;font:16px sans-serif}section{display:flex;gap:20px}img{image-rendering:pixelated}figure{margin:0 0 20px}</style><h1>Native captured cycles, original display sizes</h1><p>Measured capture intervals; runtime is unchanged at 120 ms / 720 ms. Each GIF starts on frame 1. No sprite resampling.</p>']
for width in [1920,1280,1024]:
 for scene in ['corners','crowd']:
  for d in ['up','right','down','left']:
   html.append(f'<h2>{width} {scene} {d}</h2><section>')
   for v in ['v3','v4']:html.append(f'<figure><figcaption>{v}</figcaption><img src="native/{width}-{v}-{scene}-{d}.gif" alt="{v} {d} native loop"></figure>')
   html.append('</section>')
(BASE/'native-comparison.html').write_text('\n'.join(html)+'\n')
print('Archived 48 native cycles / 336 screenshots; six contact sheets, measured GIFs and local comparison page. No sprite pixel resampling.')
