"""Mechanical six-pose export only. Never writes v1/v2 or invents pose pixels."""
from collections import deque
from pathlib import Path
import hashlib
import json
import shutil
from PIL import Image, PngImagePlugin

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / 'assets/source/players/walter-sample-v3'
OUT = ROOT / 'public/assets/review/walter-sample-v3'
LEGACY = ROOT / 'public/assets/review/walter-sample-v1'
DIRECTIONS = ['up', 'right', 'down', 'left']


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def extract(path):
    image = Image.open(path).convert('RGBA')
    w, h = image.size
    mask = bytearray(a >= 128 for a in image.getchannel('A').getdata())
    components = []
    for start in range(w*h):
        if not mask[start]:
            continue
        mask[start] = 0
        queue, pixels = deque([start]), []
        while queue:
            i = queue.popleft()
            pixels.append(i)
            x, y = i % w, i // w
            neighbors = ([i-1] if x else []) + ([i+1] if x+1 < w else []) + ([i-w] if y else []) + ([i+w] if y+1 < h else [])
            for j in neighbors:
                if mask[j]:
                    mask[j] = 0
                    queue.append(j)
        if len(pixels) > 10000:
            xs, ys = [i % w for i in pixels], [i // w for i in pixels]
            box = (min(xs), min(ys), max(xs)+1, max(ys)+1)
            assert 0 < box[0] < box[2] < w and 0 < box[1] < box[3] < h
            crop = image.crop(box)
            alpha = Image.new('L', crop.size)
            for i in pixels:
                alpha.putpixel((i % w-box[0], i // w-box[1]), 255)
            crop.putalpha(alpha)
            components.append((crop, box))
    assert len(components) == 6, (path, len(components))
    components.sort(key=lambda value: value[1][1])
    return [part for offset in [0, 3] for part in sorted(components[offset:offset+3], key=lambda value: value[1][0])]


def head_center(frame):
    top = frame.getbbox()[1]
    xs = [x for y in range(top, min(top+14, 64)) for x in range(48)
          for r, g, b, a in [frame.getpixel((x, y))]
          if a and r > 100 and b > 45 and r > g*1.1 and g > b*1.1 and b > r*.3]
    assert xs
    return (min(xs)+max(xs)+1)/2


def main():
    sources = {direction: SOURCE/f'{direction}-cycle-{"arms" if direction in ["up", "left"] else "corrected"}.png' for direction in DIRECTIONS}
    rows = {direction: extract(path) for direction, path in sources.items()}
    # All four source atlases have the same pixel resolution. One shared scale
    # preserves proportions across every pose, including lifted feet and knees.
    all_parts = [part for parts in rows.values() for part in parts]
    scale = min(47/max(crop.height for crop, box in all_parts), 38/max(crop.width for crop, box in all_parts))
    old_walk = Image.open(LEGACY/'walk.png').convert('RGBA')
    idle = Image.open(LEGACY/'idle.png').convert('RGBA')
    colors = sorted({pixel[:3] for pixel in old_walk.getdata() if pixel[3]})
    palette = Image.new('P', (1, 1))
    palette.putpalette([c for color in colors for c in color] + list(colors[0])*(256-len(colors)))
    walk = Image.new('RGBA', (288, 256))
    records = []
    for row, direction in enumerate(DIRECTIONS):
        target_head = head_center(idle.crop((0, row*64, 48, (row+1)*64)))
        row_frames = []
        for column, (crop, box) in enumerate(rows[direction]):
            crop = crop.resize((round(crop.width*scale), round(crop.height*scale)), Image.Resampling.NEAREST)
            alpha = crop.getchannel('A')
            crop = crop.convert('RGB').quantize(palette=palette, dither=Image.Dither.NONE).convert('RGBA')
            crop.putalpha(alpha)
            x, y = 24-crop.width//2, 56-crop.height
            frame = Image.new('RGBA', (48, 64))
            frame.alpha_composite(crop, (x, y))
            dx = round(target_head-head_center(frame))
            # Crown registration removes whole-body shifts introduced by source
            # layout, without scaling poses to identical silhouette bounds.
            dy = 9-frame.getbbox()[1]
            frame = Image.new('RGBA', (48, 64))
            frame.alpha_composite(crop, (x+dx, y+dy))
            bounds = frame.getbbox()
            assert bounds and bounds[0] >= 2 and bounds[2] <= 46 and bounds[1] >= 6 and bounds[3] <= 60, (direction, column, bounds)
            assert sum(a > 0 for a in frame.getchannel('A').getdata()) == sum(a > 0 for a in crop.getchannel('A').getdata()), 'No clipped source pixels'
            walk.alpha_composite(frame, (column*48, row*64))
            row_frames.append({'column': column, 'sourceBox': box, 'exportBounds': bounds,
                               'translation': [dx, dy], 'headCenterX': head_center(frame),
                               'pixelSha256': hashlib.sha256(frame.tobytes()).hexdigest()})
        records.append({'direction': direction, 'frames': row_frames})
    OUT.mkdir(parents=True, exist_ok=True)
    png = PngImagePlugin.PngInfo()
    png.add(b'sRGB', b'\x00')
    walk.save(OUT/'walk.png', pnginfo=png, optimize=True)
    shutil.copyfile(LEGACY/'idle.png', OUT/'idle.png')
    metadata = json.loads((LEGACY/'sprite.json').read_text())
    metadata['sheets']['walk']['columns'] = 6
    (OUT/'sprite.json').write_text(json.dumps(metadata, indent=2)+'\n')
    # Vite serves public files unchanged and warns on direct source imports.
    # Snapshot the actual versioned metadata for the synchronous preview. Tests
    # and the checker require this catalog to match every public file exactly.
    catalog = {version: json.loads((ROOT/f'public/assets/review/walter-sample-{version}/sprite.json').read_text())
               for version in ['v1', 'v2', 'v3']}
    (SOURCE/'preview-metadata.json').write_text(json.dumps(catalog, indent=2)+'\n')
    record = {'candidate': 'walter-v3', 'sources': {str(path.relative_to(ROOT)): sha(path) for path in sources.values()},
              'method': 'six generated silhouettes per directional sheet, alpha>=128, one common scale, nearest-neighbor, v1 palette, rigid crown/head registration; no drawing, mirroring, duplicated poses or interpolated artwork',
              'alphaThreshold': 128, 'sharedScale': scale, 'frameBox': [48, 64], 'anchor': [24, 56],
              'sourceLayout': '3 columns x 2 rows, row-major; each figure used once', 'rows': records,
              'idleSource': 'public/assets/review/walter-sample-v1/idle.png', 'idleSha256': sha(LEGACY/'idle.png'),
              'paletteSource': 'public/assets/review/walter-sample-v1/walk.png', 'paletteSha256': sha(LEGACY/'walk.png'),
              'previewMetadataCatalog': str((SOURCE/'preview-metadata.json').relative_to(ROOT)),
              'previewMetadataSha256': sha(SOURCE/'preview-metadata.json'),
              'outputs': {name: sha(OUT/name) for name in ['idle.png', 'walk.png', 'sprite.json']},
              'acceptance': 'Export format and distinct source cells do not establish natural walking; inspect the actual loop.'}
    (SOURCE/'export-record.json').write_text(json.dumps(record, indent=2)+'\n')
    print(json.dumps({'sharedScale': scale, 'outputs': record['outputs'], 'rows': records}, indent=2))


if __name__ == '__main__':
    main()
