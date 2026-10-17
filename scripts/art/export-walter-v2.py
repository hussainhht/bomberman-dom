"""Prepare v2 from generated poses; never overwrite v1 or synthesize pose pixels.

Python 3 + Pillow, offline only. Each independently generated source has its own
pixel resolution. Use a uniform reduction (no axis stretching), then rigidly
register the head horizontally and the ground contact vertically.
"""
from collections import deque
from pathlib import Path
import hashlib
import json
import shutil
from PIL import Image, PngImagePlugin

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / 'assets/source/players/walter-sample-v2'
OUT = ROOT / 'public/assets/review/walter-sample-v2'
V1 = ROOT / 'public/assets/review/walter-sample-v1'
DIRECTIONS = ['up', 'right', 'down', 'left']


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def silhouettes(path, count=1):
    image = Image.open(path).convert('RGBA')
    w, h = image.size
    mask = bytearray(a >= 128 for a in image.getchannel('A').getdata())
    components = []
    for start in range(w * h):
        if not mask[start]:
            continue
        mask[start] = 0
        queue = deque([start])
        pixels = []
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
            components.append(pixels)
    assert len(components) == count, (path, len(components))
    result = []
    for pixels in components:
        xs = [i % w for i in pixels]
        ys = [i // w for i in pixels]
        box = (min(xs), min(ys), max(xs)+1, max(ys)+1)
        crop = image.crop(box)
        clean = Image.new('L', crop.size)
        for i in pixels:
            clean.putpixel((i % w-box[0], i // w-box[1]), 255)
        crop.putalpha(clean)
        result.append((crop, box))
    return sorted(result, key=lambda item: item[1][1])


def head_center(frame):
    # Skin only in the head region; exclude yellow clothing and stray edge noise.
    top = frame.getbbox()[1]
    points = [(x, y) for y in range(top, min(top+13, 64)) for x in range(48)
              for r, g, b, a in [frame.getpixel((x, y))]
              if a and r > 100 and b > 45 and r > g * 1.1 and g > b * 1.1 and b > r * .3]
    assert points
    return (min(x for x, y in points) + max(x for x, y in points) + 1) / 2


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    old = Image.open(V1 / 'walk.png').convert('RGBA')
    # Select open-stride A poses from a retained generation, not v1's standing
    # pose or its narrower passing pose. Its source rows are up/down/right/left.
    a_path = SOURCE / 'attempt-4-reverse.png'
    source_a = silhouettes(a_path, 4)
    a_scale = min(48 / max(crop.height for crop, box in source_a),
                  40 / max(crop.width for crop, box in source_a))
    walk = Image.new('RGBA', (96, 256))
    sources = {}
    frames = []
    # Both phases use v1's opaque colors for stable palette/identity. Quantization changes
    # colors only, never limb geometry or lighting by reflection.
    colors = sorted({pixel[:3] for pixel in old.getdata() if pixel[3]})
    palette = Image.new('P', (1, 1))
    palette.putpalette([channel for color in colors for channel in color] + list(colors[0]) * (256-len(colors)))
    def prepare(crop, scale):
        size = (round(crop.width * scale), round(crop.height * scale))
        crop = crop.resize(size, Image.Resampling.NEAREST)
        alpha = crop.getchannel('A')
        crop = crop.convert('RGB').quantize(palette=palette, dither=Image.Dither.NONE).convert('RGBA')
        crop.putalpha(alpha)
        return crop
    for row, direction in enumerate(DIRECTIONS):
        a_crop, a_box = source_a[[0, 2, 1, 3][row]]
        a_crop = prepare(a_crop, a_scale)
        a = Image.new('RGBA', (48, 64))
        ax, ay = 24-a_crop.width//2, 56-a_crop.height
        a.alpha_composite(a_crop, (ax, ay))
        reference = old.crop((48, row*64, 96, (row+1)*64))
        ax += round(head_center(reference) - head_center(a))
        a = Image.new('RGBA', (48, 64))
        a.alpha_composite(a_crop, (ax, ay))
        path = SOURCE / f'{direction}-reverse.png'
        crop, source_box = silhouettes(path)[0]
        scale = min(48 / crop.height, 32 / crop.width)
        crop = prepare(crop, scale)
        size = crop.size
        b = Image.new('RGBA', (48, 64))
        x, y = 24 - crop.width//2, 56 - crop.height
        b.alpha_composite(crop, (x, y))
        # A changing arm/leg silhouette must not translate the head sideways.
        dx = round(head_center(a) - head_center(b))
        # Register the crown as well. Feet may extend slightly below the shared
        # between-feet anchor during a stride; do not stretch changing limbs to
        # identical silhouette bounds just to force every boot to y=56.
        dy = a.getbbox()[1] - b.getbbox()[1]
        b = Image.new('RGBA', (48, 64))
        b.alpha_composite(crop, (x+dx, y+dy))
        assert b.getbbox()[0] >= 4 and b.getbbox()[2] <= 44
        walk.alpha_composite(a, (0, row*64))
        walk.alpha_composite(b, (48, row*64))
        sources[str(path.relative_to(ROOT))] = sha(path)
        frames.append({'direction': direction, 'aSource': str(a_path.relative_to(ROOT)),
                       'aSourceBox': a_box, 'aUniformScale': a_scale,
                       'bSource': str(path.relative_to(ROOT)), 'sourceBox': source_box,
                       'uniformScale': scale, 'preparedSize': size, 'headTranslationX': dx, 'headTranslationY': dy,
                       'aBounds': a.getbbox(), 'bBounds': b.getbbox(),
                       'aHeadCenterX': head_center(a), 'bHeadCenterX': head_center(b)})
    png = PngImagePlugin.PngInfo()
    png.add(b'sRGB', b'\x00')
    walk.save(OUT / 'walk.png', pnginfo=png, optimize=True)
    # Idle stays byte-for-byte v1. No idle bob or new animation state.
    for name in ['idle.png', 'sprite.json']:
        shutil.copyfile(V1 / name, OUT / name)
    record = {'candidate': 'walter-v2', 'method': 'generated opposite poses; alpha>=128 largest component; uniform nearest-neighbor reduction; v1 palette; rigid registration; no drawing, reflection or anisotropic stretching',
              'alphaThreshold': 128, 'aSource': str(a_path.relative_to(ROOT)),
              'aSourceSha256': sha(a_path), 'paletteSource': 'public/assets/review/walter-sample-v1/walk.png',
              'paletteSourceSha256': sha(V1 / 'walk.png'), 'idlePreservedSha256': sha(V1 / 'idle.png'),
              'sources': sources, 'frames': frames,
              'outputs': {name: sha(OUT / name) for name in ['idle.png', 'walk.png', 'sprite.json']},
              'acceptance': 'Format checks are separate from visual gait and team acceptance.'}
    (SOURCE / 'export-record.json').write_text(json.dumps(record, indent=2) + '\n')
    print(json.dumps(record, indent=2))


if __name__ == '__main__':
    main()
