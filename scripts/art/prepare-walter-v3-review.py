"""Compose runtime-scale Chrome captures; never resample or edit sprite pixels."""
from pathlib import Path
from PIL import Image, ImageDraw

BASE = Path(__file__).resolve().parents[2]/'assets/source/players/walter-sample-v3/review'
DIRECTIONS = ['up', 'right', 'down', 'left']
for width in [1920, 1280, 1024]:
    for scene in ['corners', 'crowd']:
        files = list((BASE/'frames').glob(f'{width}-*-*-{scene}-*.png'))
        assert len(files) == 40, (width, scene, len(files))
        sizes = [Image.open(path).size for path in files]
        w, h = max(size[0] for size in sizes), max(size[1] for size in sizes)
        animation = []
        still = Image.new('RGB', (6*w, 4*(h+24)+24), '#191d20')
        labels = ImageDraw.Draw(still)
        for frame in range(6):
            labels.text((frame*w+8, 5), f'v3 frame {frame+1}', fill='white')
        for frame in range(6):
            image = Image.new('RGB', (3*w, 4*(h+24)+24), '#191d20')
            draw = ImageDraw.Draw(image)
            for column, version in enumerate(['v1', 'v2', 'v3']):
                draw.text((column*w+8, 5), version, fill='white')
                for row, facing in enumerate(DIRECTIONS):
                    y = 24+row*(h+24)
                    draw.text((column*w+8, y), facing, fill='white')
                    cell = frame if version == 'v3' else frame % 2
                    capture = Image.open(BASE/f'frames/{width}-{facing}-{version}-{scene}-{cell}.png').convert('RGB')
                    image.paste(capture, (column*w, y+24))
                    if version == 'v3':
                        still.paste(capture, (frame*w, y+24))
                        if frame == 0:
                            labels.text((8, y), facing, fill='white')
            animation.append(image)
        animation[0].save(BASE/f'comparison-{width}-{scene}.gif', save_all=True,
                          append_images=animation[1:], duration=120, loop=0)
        still.save(BASE/f'v3-frames-{width}-{scene}.png')
print('Six 720-ms v1/v2/v3 comparison GIFs and six all-pose sheets prepared without resizing captures.')
