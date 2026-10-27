"""Compose captured browser frames without resizing or editing sprite pixels."""
from pathlib import Path
from PIL import Image, ImageDraw

BASE = Path(__file__).resolve().parents[2] / 'assets/source/players/walter-sample-v2/review'
DIRECTIONS = ['up', 'right', 'down', 'left']
for width in [1920, 1280, 1024]:
    sample = Image.open(BASE / f'frames/{width}-up-v1-0.png').convert('RGB')
    w, h = sample.size
    still = Image.new('RGB', (4*w, 4*(h+24)+24), '#191d20')
    draw = ImageDraw.Draw(still)
    for col, label in enumerate(['v1 A', 'v1 B', 'v2 A', 'v2 B']):
        draw.text((col*w+8, 5), label, fill='white')
    animation = []
    for frame in [0, 1]:
        image = Image.new('RGB', (2*w, 4*(h+24)+24), '#191d20')
        labels = ImageDraw.Draw(image)
        labels.text((8, 5), 'v1', fill='white')
        labels.text((w+8, 5), 'v2 candidate', fill='white')
        for row, facing in enumerate(DIRECTIONS):
            y = 24+row*(h+24)
            labels.text((8, y), facing, fill='white')
            labels.text((w+8, y), facing, fill='white')
            if frame == 0:
                draw.text((8, y), facing, fill='white')
            for col, version in enumerate(['v1', 'v2']):
                capture = Image.open(BASE / f'frames/{width}-{facing}-{version}-{frame}.png').convert('RGB')
                assert capture.size == (w, h)
                image.paste(capture, (col*w, y+24))
                still.paste(capture, ((col*2+frame)*w, y+24))
        animation.append(image)
    # GIF quantization applies only to review captures, never runtime sheets.
    animation[0].save(BASE / f'comparison-{width}.gif', save_all=True, append_images=animation[1:], duration=120, loop=0)
    still.save(BASE / f'comparison-{width}.png')
print('Three runtime-scale comparisons prepared from actual Chrome captures; no resampling.')
