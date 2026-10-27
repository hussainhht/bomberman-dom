#!/usr/bin/env python3
"""Mechanically pack generated artwork; never draw or synthesize sprite poses.

This candidate remains unaccepted: unique pixel hashes do not prove a valid gait.
"""
from collections import deque
import hashlib
import json
from pathlib import Path
from statistics import median

from PIL import Image, PngImagePlugin

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "assets/source/players/jesse-generated-v1"
OUT = ROOT / "public/assets/review/jesse-generated-v1"
DIRECTIONS = ["up", "right", "down", "left"]


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def extract(path):
    image = Image.open(path).convert("RGBA")
    w, h = image.size
    mask = bytearray(a >= 160 for a in image.getchannel("A").getdata())
    components = []
    for start in range(w * h):
        if not mask[start]:
            continue
        mask[start] = 0
        queue, pixels = deque([start]), []
        while queue:
            i = queue.popleft()
            pixels.append(i)
            x, y = i % w, i // w
            neighbors = ([i - 1] if x else []) + ([i + 1] if x + 1 < w else [])
            neighbors += ([i - w] if y else []) + ([i + w] if y + 1 < h else [])
            for j in neighbors:
                if mask[j]:
                    mask[j] = 0
                    queue.append(j)
        if len(pixels) < 1000:
            continue
        xs, ys = [i % w for i in pixels], [i // w for i in pixels]
        box = (min(xs), min(ys), max(xs) + 1, max(ys) + 1)
        assert 0 < box[0] < box[2] < w and 0 < box[1] < box[3] < h
        crop = image.crop(box)
        alpha = Image.new("L", crop.size)
        for i in pixels:
            alpha.putpixel((i % w - box[0], i // w - box[1]), 255)
        crop.putalpha(alpha)
        components.append((crop, box))
    assert len(components) == 28, len(components)
    components.sort(key=lambda part: part[1][1])
    return [part for row in range(4)
            for part in sorted(components[row * 7:(row + 1) * 7], key=lambda part: part[1][0])]


def main():
    source = SOURCE / "atlas-attempt-1.png"
    parts = extract(source)
    scale = min(47 / max(crop.height for crop, _ in parts),
                38 / max(crop.width for crop, _ in parts))
    # A single palette and source scale apply to every direction/pose.
    colors = [pixel[:3] for crop, _ in parts for pixel in crop.getdata() if pixel[3]]
    swatch = Image.new("RGB", (len(colors), 1))
    swatch.putdata(colors)
    palette = swatch.quantize(colors=40, method=Image.Quantize.MEDIANCUT)
    idle, walk = Image.new("RGBA", (48, 256)), Image.new("RGBA", (288, 256))
    records = []
    for index, (crop, box) in enumerate(parts):
        row, column = divmod(index, 7)
        crop = crop.resize((round(crop.width * scale), round(crop.height * scale)), Image.Resampling.NEAREST)
        alpha = crop.getchannel("A")
        crop = crop.convert("RGB").quantize(palette=palette, dither=Image.Dither.NONE).convert("RGBA")
        crop.putalpha(alpha)
        # Crown registration removes source-atlas layout drift without changing
        # individual pose proportions or creating/altering animation phases.
        head_xs = [x for y in range(min(12, crop.height)) for x in range(crop.width)
                   if crop.getpixel((x, y))[3]]
        x, y = round(24 - median(head_xs)), 9
        frame = Image.new("RGBA", (48, 64))
        frame.alpha_composite(crop, (x, y))
        assert sum(a > 0 for a in frame.getchannel("A").getdata()) == sum(a > 0 for a in alpha.getdata()), "Clipped source"
        bounds = frame.getbbox()
        assert bounds and bounds[0] >= 1 and bounds[2] <= 47 and bounds[3] <= 60
        target = idle if column == 0 else walk
        target.alpha_composite(frame, (0 if column == 0 else (column - 1) * 48, row * 64))
        records.append({"direction": DIRECTIONS[row], "pose": "idle" if column == 0 else "walk",
                        "column": max(0, column - 1), "sourceBox": box, "bounds": bounds,
                        "pixelSha256": hashlib.sha256(frame.tobytes()).hexdigest()})
    OUT.mkdir(parents=True, exist_ok=True)
    png = PngImagePlugin.PngInfo()
    png.add(b"sRGB", b"\x00")
    idle.save(OUT / "idle.png", pnginfo=png, optimize=True)
    walk.save(OUT / "walk.png", pnginfo=png, optimize=True)
    # The HUD crop derives from the generated front-left idle, never a drawn face.
    idle.crop((8, 134, 40, 166)).save(OUT / "portrait.png", pnginfo=png, optimize=True)
    metadata = {"assetFormatVersion": 1, "frameWidthPx": 48, "frameHeightPx": 64,
                "anchorPx": {"x": 24, "y": 56}, "directionRows": DIRECTIONS,
                "sheets": {"idle": {"file": "idle.png", "columns": 1, "rows": 4, "frameDurationMs": None},
                           "walk": {"file": "walk.png", "columns": 6, "rows": 4, "frameDurationMs": 120}}}
    (OUT / "sprite.json").write_text(json.dumps(metadata, indent=2) + "\n")
    (SOURCE / "preview-metadata.json").write_text(json.dumps(metadata, indent=2) + "\n")
    record = {"source": str(source.relative_to(ROOT)), "sourceSha256": sha(source),
              "method": "alpha components >=160, shared nearest-neighbor scale, 40-color palette, crown registration; no drawn, mirrored, interpolated or duplicated poses",
              "scale": scale, "frames": records,
              "outputs": {name: sha(OUT / name) for name in ["idle.png", "walk.png", "portrait.png", "sprite.json"]},
              "acceptance": "Candidate only. Repeated anatomical phases remain; pixel uniqueness and export checks do not establish a correct six-phase walk."}
    (SOURCE / "export-record.json").write_text(json.dumps(record, indent=2) + "\n")
    print(json.dumps({"exportedCells": len(records), "sharedScale": scale, "status": record["acceptance"]}))


if __name__ == "__main__":
    main()
