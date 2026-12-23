"""Export and validate map pieces for car_wash, junkyard, super_meth_lab floor v3,
desert_rv square rock border frames (11/13/15), and vote preview banners for all 4 maps.

Run from the repository root: python assets/source/environments/export-new-maps.py
"""
from __future__ import annotations

import collections
import hashlib
import json
import os
import random
import shutil
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter, ImageOps

ROOT = Path.cwd()
BRAIN = Path(
    r"C:\Users\hanwd\.t3\userdata\providers\antigravity"
    r"\ac0a3dfd6dddb20962cecff6ee5fe65e19d3923be20e52c5ab52ff877f7e4c32"
    r"\antigravity-acp\brain\0d455c31-70eb-48fc-9e3d-d0248e91a3fe"
)

SOURCES = {
    "car_wash": {
        "floor": BRAIN / "car_wash_floor_1798044617860.jpg",
        "wall": BRAIN / "original_wall_1798044493104.jpg",
        "block": BRAIN / "original_block_1798044505803.jpg",
        "border": BRAIN / "original_border_1798044518277.jpg",
    },
    "junkyard": {
        "floor": BRAIN / "junkyard_floor_1798044744582.jpg",
        "wall": BRAIN / "original_wall_v3_1798044650597.jpg",
        "block": BRAIN / "original_block_1798044515380.jpg",
        "border": BRAIN / "original_border_1798044526588.jpg",
    },
    "super_meth_lab_floor_v3": BRAIN / "lab_floor_v3_1798044639116.jpg",
}


def sha1_file(path: Path) -> str:
    return hashlib.sha1(path.read_bytes()).hexdigest()


def copy_originals() -> dict[str, dict[str, str]]:
    hashes: dict[str, dict[str, str]] = {}
    for map_id in ("car_wash", "junkyard"):
        dest_dir = ROOT / "assets" / "source" / "environments" / f"map-pieces-{map_id}-v1"
        dest_dir.mkdir(parents=True, exist_ok=True)
        hashes[map_id] = {}
        for piece, src in SOURCES[map_id].items():
            dest = dest_dir / f"original-{piece}.jpg"
            if src.exists() and not dest.exists():
                shutil.copy2(src, dest)
            elif src.exists():
                shutil.copy2(src, dest)
            hashes[map_id][piece] = sha1_file(dest)
    lab_dir = ROOT / "assets" / "source" / "environments" / "map-pieces-super_meth_lab-v1"
    lab_dest = lab_dir / "original-floor-v3.jpg"
    lab_src = SOURCES["super_meth_lab_floor_v3"]
    if lab_src.exists():
        shutil.copy2(lab_src, lab_dest)
    hashes["super_meth_lab"] = {"floor_v3": sha1_file(lab_dest)}
    return hashes


def remove_white_bg_floodfill(img: Image.Image) -> Image.Image:
    """Remove exterior white background via flood-fill from image border while preserving
    interior white highlights, then apply clean antialiased de-fringing along the outline."""
    rgba = img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()

    def is_bg(r: int, g: int, b: int) -> bool:
        # Pure/near-white low-saturation background
        mx = max(r, g, b)
        mn = min(r, g, b)
        return mn >= 228 and (mx - mn) <= 22

    visited = bytearray(w * h)
    q = collections.deque()

    for x in range(w):
        for y in (0, h - 1):
            r, g, b, _ = px[x, y]
            if is_bg(r, g, b):
                idx = y * w + x
                if not visited[idx]:
                    visited[idx] = 1
                    q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            r, g, b, _ = px[x, y]
            if is_bg(r, g, b):
                idx = y * w + x
                if not visited[idx]:
                    visited[idx] = 1
                    q.append((x, y))

    while q:
        x, y = q.popleft()
        px[x, y] = (0, 0, 0, 0)
        for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
            if 0 <= nx < w and 0 <= ny < h:
                nidx = ny * w + nx
                if not visited[nidx]:
                    r, g, b, _ = px[nx, ny]
                    if is_bg(r, g, b):
                        visited[nidx] = 1
                        q.append((nx, ny))

    # Clean 2-pixel bright halo ring touching transparent pixels without touching dark ink.
    for _pass in range(2):
        to_soften = []
        for y in range(h):
            for x in range(w):
                r, g, b, a = px[x, y]
                if a == 0:
                    continue
                # Check if adjacent to transparent pixel
                adj_trans = False
                for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                    if 0 <= nx < w and 0 <= ny < h and px[nx, ny][3] == 0:
                        adj_trans = True
                        break
                if not adj_trans:
                    continue
                lum = (r + g + b) / 3.0
                sat = max(r, g, b) - min(r, g, b)
                if lum >= 205 and sat <= 35:
                    to_soften.append((x, y, 0))
                elif lum >= 145 and sat <= 40:
                    # Semi-transparent antialiased fringe pixel: un-blend against white
                    new_a = max(0, min(255, int((240 - lum) / (240 - 60) * 255)))
                    to_soften.append((x, y, new_a))
        for x, y, new_a in to_soften:
            if new_a == 0:
                px[x, y] = (0, 0, 0, 0)
            else:
                r, g, b, _ = px[x, y]
                # Darken slightly toward ink color so white matte disappears
                factor = 0.35
                px[x, y] = (int(r * factor), int(g * factor), int(b * factor), new_a)

    return rgba


def trim_and_square_resize(rgba: Image.Image, size: int = 256) -> Image.Image:
    bbox = rgba.getchannel("A").point(lambda a: 255 if a > 8 else 0).getbbox()
    if bbox:
        rgba = rgba.crop(bbox)
    w, h = rgba.size
    side = max(w, h)
    canvas = Image.new("RGBA", (side, side), (0, 0, 0, 0))
    canvas.paste(rgba, ((side - w) // 2, (side - h) // 2))
    return canvas.resize((size, size), Image.LANCZOS)


def make_seamless_edges(rgb: Image.Image, blend_px: int = 18) -> Image.Image:
    """Gently cross-blend a narrow perimeter strip so left/right and top/bottom edges
    tile cleanly without visible seams while keeping the interior crisp."""
    img = rgb.convert("RGB")
    w, h = img.size
    out = img.copy()
    src = img.load()
    dst = out.load()

    # Horizontal seam smoothing (left <-> right)
    for x in range(blend_px):
        t = 0.5 * (1.0 - x / blend_px)  # 0.5 at edge -> 0.0 at blend_px
        rx = w - 1 - x
        for y in range(h):
            lr, lg, lb = src[x, y]
            rr, rg, rb = src[rx, y]
            dst[x, y] = (
                round(lr * (1 - t) + rr * t),
                round(lg * (1 - t) + rg * t),
                round(lb * (1 - t) + rb * t),
            )
            dst[rx, y] = (
                round(rr * (1 - t) + lr * t),
                round(rg * (1 - t) + lg * t),
                round(rb * (1 - t) + lb * t),
            )

    # Vertical seam smoothing (top <-> bottom) on the horizontally blended result
    mid = out.copy()
    msrc = mid.load()
    for y in range(blend_px):
        t = 0.5 * (1.0 - y / blend_px)
        by = h - 1 - y
        for x in range(w):
            tr, tg, tb = msrc[x, y]
            br, bg, bb = msrc[x, by]
            dst[x, y] = (
                round(tr * (1 - t) + br * t),
                round(tg * (1 - t) + bg * t),
                round(tb * (1 - t) + bb * t),
            )
            dst[x, by] = (
                round(br * (1 - t) + tr * t),
                round(bg * (1 - t) + tg * t),
                round(bb * (1 - t) + tb * t),
            )
    return out


def tint_car_wash_floor(rgb: Image.Image) -> Image.Image:
    """Give the car wash floor a crisp cool aqua-blue wet bay hue so it reads
    unmistakably distinct from Super Meth Lab's neutral steel grey."""
    r, g, b = rgb.convert("RGB").split()
    r = r.point(lambda v: max(0, min(255, int(v * 0.87))))
    g = g.point(lambda v: max(0, min(255, int(v * 1.04))))
    b = b.point(lambda v: max(0, min(255, int(v * 1.13))))
    merged = Image.merge("RGB", (r, g, b))
    return ImageEnhance.Brightness(merged).enhance(1.03)


def export_car_wash() -> dict[str, str]:
    src_dir = ROOT / "assets" / "source" / "environments" / "map-pieces-car_wash-v1"
    out_dir = ROOT / "public" / "assets" / "arena" / "car_wash"
    out_dir.mkdir(parents=True, exist_ok=True)

    floor = tint_car_wash_floor(Image.open(src_dir / "original-floor.jpg"))
    floor = make_seamless_edges(floor, blend_px=24).resize((256, 256), Image.LANCZOS)
    floor.save(out_dir / "floor.png", optimize=True)

    border = make_seamless_edges(Image.open(src_dir / "original-border.jpg"), blend_px=28).resize((256, 256), Image.LANCZOS)
    border.save(out_dir / "border.png", optimize=True)

    wall = trim_and_square_resize(remove_white_bg_floodfill(Image.open(src_dir / "original-wall.jpg")), 256)
    wall.save(out_dir / "wall.png", optimize=True)

    block = trim_and_square_resize(remove_white_bg_floodfill(Image.open(src_dir / "original-block.jpg")), 256)
    block.save(out_dir / "block.png", optimize=True)

    write_sprite_manifest(out_dir / "sprite.json", "car_wash", "assets/source/environments/map-pieces-car_wash-v1/SOURCE.md")
    return {p: sha1_file(out_dir / f"{p}.png") for p in ("floor", "wall", "block", "border")}


def export_junkyard() -> dict[str, str]:
    src_dir = ROOT / "assets" / "source" / "environments" / "map-pieces-junkyard-v1"
    out_dir = ROOT / "public" / "assets" / "arena" / "junkyard"
    out_dir.mkdir(parents=True, exist_ok=True)

    # Crop 1 quadrant (512x512 from 1024x1024) of junkyard floor so the subtle 2x2 repeat becomes one crisp rich tile
    raw_floor = Image.open(src_dir / "original-floor.jpg").convert("RGB")
    fw, fh = raw_floor.size
    quad = raw_floor.crop((0, 0, fw // 2, fh // 2))
    floor = make_seamless_edges(quad, blend_px=20).resize((256, 256), Image.LANCZOS)
    floor.save(out_dir / "floor.png", optimize=True)

    border = make_seamless_edges(Image.open(src_dir / "original-border.jpg"), blend_px=28).resize((256, 256), Image.LANCZOS)
    border.save(out_dir / "border.png", optimize=True)

    wall = trim_and_square_resize(remove_white_bg_floodfill(Image.open(src_dir / "original-wall.jpg")), 256)
    wall.save(out_dir / "wall.png", optimize=True)

    block = trim_and_square_resize(remove_white_bg_floodfill(Image.open(src_dir / "original-block.jpg")), 256)
    block.save(out_dir / "block.png", optimize=True)

    write_sprite_manifest(out_dir / "sprite.json", "junkyard", "assets/source/environments/map-pieces-junkyard-v1/SOURCE.md")
    return {p: sha1_file(out_dir / f"{p}.png") for p in ("floor", "wall", "block", "border")}


def upgrade_super_meth_lab_floor() -> str:
    src = ROOT / "assets" / "source" / "environments" / "map-pieces-super_meth_lab-v1" / "original-floor-v3.jpg"
    out = ROOT / "public" / "assets" / "arena" / "super_meth_lab" / "floor.png"
    raw = Image.open(src).convert("RGB")
    # Keep contrast calm & low so bombs/flames/pickups read effortlessly
    calm = ImageEnhance.Contrast(raw).enhance(0.84)
    calm = make_seamless_edges(calm, blend_px=20).resize((256, 256), Image.LANCZOS)
    calm.save(out, optimize=True)
    return sha1_file(out)


def bake_desert_square_frames() -> dict[int, str]:
    """Bake rock border frames for 11x11, 13x13, and 15x15 matches so desert_rv shows
    its sculpted canyon rock wall at every real match size (not just the 13x11 fixture)."""
    src = ROOT / "assets" / "source" / "environments" / "map-pieces-desert_rv-v1"
    rock = Image.open(src / "original-border.png").convert("RGBA")
    rock = rock.crop(rock.getchannel("A").point(lambda a: 255 if a > 8 else 0).getbbox())
    band = Image.open(src / "original-border-band.png").convert("RGB").resize((176, 176), Image.LANCZOS)
    band = ImageEnhance.Brightness(band).enhance(0.45)

    def scaled(height: int, flip: bool) -> Image.Image:
        image = rock.resize((round(rock.width * height / rock.height), height), Image.LANCZOS)
        return ImageOps.mirror(image) if flip else image

    result: dict[int, str] = {}
    for grid_size in (11, 13, 15):
        cell = 88  # 2x the 44px game cell
        width = height_px = grid_size * cell
        rng = random.Random(7 + grid_size)
        found = []
        for bottom in (False, True):
            x = -20
            while x < width:
                h = rng.randint(70, 86)
                found.append((x, (height_px - cell if bottom else 0) + rng.randint(0, cell - h), h))
                x += rng.randint(52, 68)
        for right in (False, True):
            y = cell - 30
            while y < height_px - cell:
                h = rng.randint(70, 86)
                w = round(rock.width * h / rock.height)
                found.append(((width - cell if right else 0) + rng.randint(0, max(0, cell - w)), y, h))
                y += rng.randint(44, 56)
        spots = sorted(found, key=lambda s: s[1] + s[2])

        back = Image.new("RGBA", (width, height_px))
        for y in range(0, height_px, 176):
            for x in range(0, width, 176):
                back.paste(band, (x, y))
        mask = Image.new("L", (width, height_px), 255)
        mask.paste(0, (58, 58, width - 58, height_px - 58))
        back.putalpha(mask)

        rocks = Image.new("RGBA", (width, height_px))
        for x, y, h in spots:
            image = scaled(h, rng.random() < 0.5)
            tone = ImageEnhance.Brightness(image.convert("RGB")).enhance(rng.uniform(0.82, 1.04)).convert("RGBA")
            tone.putalpha(image.getchannel("A"))
            rocks.alpha_composite(
                tone,
                (max(0, x), max(0, y)) if x >= 0 and y >= 0 else (0, 0),
                (max(0, -x), max(0, -y)),
            )
        inner = Image.new("L", (width, height_px), 255)
        inner.paste(0, (cell, cell, width - cell, height_px - cell))
        rocks.putalpha(Image.composite(rocks.getchannel("A"), Image.new("L", rocks.size, 0), inner))

        solid = Image.alpha_composite(back, rocks)
        shadow = Image.new("RGBA", (width, height_px), (30, 16, 8, 0))
        shadow.putalpha(solid.getchannel("A").filter(ImageFilter.GaussianBlur(7)).point(lambda a: a * 55 // 100))
        frame = Image.new("RGBA", (width, height_px))
        frame.alpha_composite(shadow, (6, 8))
        frame.alpha_composite(solid)

        out = ROOT / "public" / "assets" / "arena" / "desert_rv" / f"border-frame-{grid_size}.png"
        frame.save(out, optimize=True)
        result[grid_size] = sha1_file(out)
    return result


def bake_vote_previews() -> dict[str, str]:
    """Compose crisp 420x240 miniature arena preview banners for the Map Vote cards
    using each map's actual live floor, border, wall, and block tiles."""
    cols, rows, cell = 7, 4, 60
    width, height = cols * cell, rows * cell
    layout = [
        "#######",
        "#..x.x#",
        "#.x#.#.",
        "#x..x.#",
    ]
    hashes: dict[str, str] = {}
    for map_id in ("super_meth_lab", "desert_rv", "car_wash", "junkyard"):
        folder = ROOT / "public" / "assets" / "arena" / map_id
        floor_tile = Image.open(folder / "floor.png").convert("RGBA").resize((cell, cell), Image.LANCZOS)
        border_tile = Image.open(folder / "border.png").convert("RGBA").resize((cell * 2, cell * 2), Image.LANCZOS)
        wall_tile = Image.open(folder / "wall.png").convert("RGBA").resize((cell, cell), Image.LANCZOS)
        block_tile = Image.open(folder / "block.png").convert("RGBA").resize((cell, cell), Image.LANCZOS)

        canvas = Image.new("RGBA", (width, height))
        # Tile floor across whole preview
        for r in range(rows):
            for c in range(cols):
                canvas.paste(floor_tile, (c * cell, r * cell))

        # Top & side border band (outer ring frame)
        band = Image.new("RGBA", (width, height))
        for y in range(0, height, cell * 2):
            for x in range(0, width, cell * 2):
                band.paste(border_tile, (x, y))
        ring_mask = Image.new("L", (width, height), 0)
        draw = ImageDraw.Draw(ring_mask)
        draw.rectangle([0, 0, width, int(cell * 0.72)], fill=255)
        draw.rectangle([0, 0, int(cell * 0.65), height], fill=255)
        draw.rectangle([width - int(cell * 0.65), 0, width, height], fill=255)
        band.putalpha(ring_mask)

        # Cast shadow under border
        bshadow = Image.new("RGBA", (width, height), (0, 0, 0, 0))
        bshadow.putalpha(ring_mask.filter(ImageFilter.GaussianBlur(8)).point(lambda a: a * 48 // 100))
        canvas.alpha_composite(bshadow, (4, 6))
        canvas.alpha_composite(band)

        # Crisp dark border inner rim line
        rim = ImageDraw.Draw(canvas)
        rim.line(
            [(int(cell * 0.65), int(cell * 0.72)), (width - int(cell * 0.65), int(cell * 0.72))],
            fill=(16, 18, 22, 220),
            width=3,
        )

        # Place representative inner walls & blocks with soft shadows
        placements = [
            (2, 1, "wall"), (4, 1, "wall"),
            (1, 2, "block"), (3, 1, "block"), (5, 2, "block"),
            (2, 3, "block"), (4, 3, "wall"), (3, 2, "block"),
        ]
        # Shift slightly down-left so obstacles sit nicely inside the framed playfield
        ox, oy = 18, 12
        for c, r, kind in sorted(placements, key=lambda item: (item[1], item[0])):
            sprite = wall_tile if kind == "wall" else block_tile
            px_x = ox + (c - 1) * cell + int(cell * 0.5)
            px_y = oy + (r - 1) * cell + int(cell * 0.72)
            if px_x + cell > width - 8 or px_y + cell > height + 10:
                continue
            pad = 12
            padded = Image.new("L", (sprite.width + pad * 2, sprite.height + pad * 2), 0)
            padded.paste(sprite.getchannel("A"), (pad, pad))
            sh = Image.new("RGBA", padded.size, (10, 12, 16, 0))
            sh.putalpha(padded.filter(ImageFilter.GaussianBlur(4)).point(lambda a: a * 40 // 100))
            canvas.alpha_composite(sh, (px_x - pad + 4, px_y - pad + 5))
            canvas.alpha_composite(sprite, (px_x, px_y))

        # Subtle bottom gradient for crisp text contrast when overlaid in cards
        grad = Image.new("RGBA", (width, height), (0, 0, 0, 0))
        gdraw = ImageDraw.Draw(grad)
        for y in range(height // 2, height):
            alpha = int(((y - height // 2) / (height // 2)) ** 1.6 * 125)
            gdraw.line([(0, y), (width, y)], fill=(12, 15, 18, alpha))
        canvas = Image.alpha_composite(canvas, grad).convert("RGB")
        out = folder / "preview.png"
        canvas.save(out, optimize=True)
        hashes[map_id] = sha1_file(out)
    return hashes


def write_sprite_manifest(path: Path, map_id: str, source_sample: str) -> None:
    manifest = {
        "assetFormatVersion": 1,
        "mapId": map_id,
        "status": "placeholder; source sample awaiting shared review",
        "sourceSample": source_sample,
        "tiles": {
            "floor": {
                "file": None,
                "expectedFile": "floor.png",
                "frameWidthPx": 64,
                "frameHeightPx": 32,
                "anchorPx": {"x": 32, "y": 16},
                "placeholderCssClass": f"environment-tile {map_id} floor",
                "status": "placeholder",
            },
            "wall": {
                "file": None,
                "expectedFile": "wall.png",
                "frameWidthPx": 64,
                "frameHeightPx": 64,
                "anchorPx": {"x": 32, "y": 48},
                "placeholderCssClass": f"environment-tile {map_id} wall",
                "status": "placeholder",
            },
            "block": {
                "file": None,
                "expectedFile": "block.png",
                "frameWidthPx": 64,
                "frameHeightPx": 64,
                "anchorPx": {"x": 32, "y": 48},
                "placeholderCssClass": f"environment-tile {map_id} block",
                "status": "placeholder",
            },
        },
    }
    path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    orig_hashes = copy_originals()
    cw_hashes = export_car_wash()
    jy_hashes = export_junkyard()
    lab_hash = upgrade_super_meth_lab_floor()
    desert_frames = bake_desert_square_frames()
    preview_hashes = bake_vote_previews()
    print(json.dumps({
        "originals": orig_hashes,
        "car_wash": cw_hashes,
        "junkyard": jy_hashes,
        "super_meth_lab_floor_v3": lab_hash,
        "desert_square_frames": desert_frames,
        "previews": preview_hashes,
    }, indent=2))
