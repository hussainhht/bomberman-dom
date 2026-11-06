"""Bakes public/assets/arena/desert_rv/border-frame.png: a rock wall along the outer ring.

Run from the repo root: python3 assets/source/environments/map-pieces-desert_rv-v1/bake-border-frame.py
Seeded, so it reproduces the same image. Every rock stays inside the ring cells; the art
always keeps its front face at the bottom, so rocks are never rotated for the side columns.
"""
import random
from PIL import Image, ImageEnhance, ImageFilter, ImageOps

SRC = 'assets/source/environments/map-pieces-desert_rv-v1/'
CELL, COLUMNS, ROWS = 88, 13, 11  # 2x the 44px game cell
WIDTH, HEIGHT = COLUMNS * CELL, ROWS * CELL
random.seed(7)

rock = Image.open(SRC + 'original-border.png').convert('RGBA')
rock = rock.crop(rock.getchannel('A').point(lambda a: 255 if a > 8 else 0).getbbox())


def scaled(height, flip):
    image = rock.resize((round(rock.width * height / rock.height), height), Image.LANCZOS)
    return ImageOps.mirror(image) if flip else image


def spots():
    """(x, y, height) for rocks walking the ring; x, y is the rock's top-left."""
    found = []
    for bottom in (False, True):  # top and bottom rows
        x = -20
        while x < WIDTH:
            height = random.randint(70, 86)
            found.append((x, (HEIGHT - CELL if bottom else 0) + random.randint(0, CELL - height), height))
            x += random.randint(52, 68)
    for right in (False, True):  # side columns
        y = CELL - 30
        while y < HEIGHT - CELL:
            height = random.randint(70, 86)
            width = round(rock.width * height / rock.height)
            found.append(((WIDTH - CELL if right else 0) + random.randint(0, max(0, CELL - width)), y, height))
            y += random.randint(44, 56)
    return sorted(found, key=lambda s: s[1] + s[2])  # lower rocks in front


# Darkened band texture fills the outer part of the ring so no sand shows behind the rocks.
band = Image.open(SRC + 'original-border-band.png').convert('RGB').resize((176, 176), Image.LANCZOS)
band = ImageEnhance.Brightness(band).enhance(.45)
back = Image.new('RGBA', (WIDTH, HEIGHT))
for y in range(0, HEIGHT, 176):
    for x in range(0, WIDTH, 176):
        back.paste(band, (x, y))
mask = Image.new('L', (WIDTH, HEIGHT), 255)
mask.paste(0, (58, 58, WIDTH - 58, HEIGHT - 58))
back.putalpha(mask)

rocks = Image.new('RGBA', (WIDTH, HEIGHT))
for x, y, height in spots():
    image = scaled(height, random.random() < .5)
    tone = ImageEnhance.Brightness(image.convert('RGB')).enhance(random.uniform(.82, 1.04)).convert('RGBA')
    tone.putalpha(image.getchannel('A'))
    rocks.alpha_composite(tone, (max(0, x), max(0, y)) if x >= 0 and y >= 0 else (0, 0),
                          (max(0, -x), max(0, -y)))
inner = Image.new('L', (WIDTH, HEIGHT), 255)
inner.paste(0, (CELL, CELL, WIDTH - CELL, HEIGHT - CELL))  # nothing solid over walkable cells
rocks.putalpha(Image.composite(rocks.getchannel('A'), Image.new('L', rocks.size, 0), inner))

solid = Image.alpha_composite(back, rocks)
shadow = Image.new('RGBA', (WIDTH, HEIGHT), (30, 16, 8, 0))
shadow.putalpha(solid.getchannel('A').filter(ImageFilter.GaussianBlur(7)).point(lambda a: a * 55 // 100))
frame = Image.new('RGBA', (WIDTH, HEIGHT))
frame.alpha_composite(shadow, (6, 8))
frame.alpha_composite(solid)
frame.save('public/assets/arena/desert_rv/border-frame.png', optimize=True)
