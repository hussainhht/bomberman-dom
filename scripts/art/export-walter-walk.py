#!/usr/bin/env python3
"""Mechanically pack generated Walter walk art; requires Pillow.

PNG sheets are for DOM/CSS; animated lossless WebPs are review files only.
No drawing, mirroring, limb warping, palette reduction or synthetic poses.
"""
import argparse
import hashlib
import io
import json
from pathlib import Path

from PIL import Image, PngImagePlugin

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "assets/source/players/walter-neckmask-walk-v1"
OUT = ROOT / "public/assets/review/walter-neckmask-walk-v1"
DIRECTIONS = ["up", "right", "down", "left"]
WIDTH, HEIGHT, RATIO = 192, 256, 4
ANCHOR_X, ANCHOR_Y = 96, 224


def sha(data):
    return hashlib.sha256(data).hexdigest()


def json_bytes(value):
    return (json.dumps(value, indent=2) + "\n").encode()


def encode(image, animation=False, following=()):
    output = io.BytesIO()
    if animation:
        image.save(output, format="WEBP", save_all=True, append_images=following,
                   duration=120, loop=0, lossless=True, minimize_size=False)
    else:
        info = PngImagePlugin.PngInfo()
        info.add(b"sRGB", b"\x00")
        image.save(output, format="PNG", pnginfo=info, optimize=True)
    return output.getvalue()


def build():
    selections = json.loads((SOURCE / "selection.json").read_text())
    sheet = Image.new("RGBA", (WIDTH * 6, HEIGHT * 4))
    rows, all_frames, outputs = [], [], {}
    for row, direction in enumerate(DIRECTIONS):
        parts, records = [], []
        for selection in selections[direction]:
            path = SOURCE / selection["file"]
            with Image.open(path) as image:
                assert image.mode == "RGBA" and image.format == "PNG", path
                columns, row_count = selection["grid"]
                index = selection["cell"]
                x, y = index % columns, index // columns
                region = (x * image.width // columns, y * image.height // row_count,
                          (x + 1) * image.width // columns, (y + 1) * image.height // row_count)
                region = tuple(selection.get("region", region))
                part = image.crop(region)
                # Conservative source speck cleanup; retain all resampled alpha.
                part.putalpha(part.getchannel("A").point(lambda a: a if a > 8 else 0))
                box = part.getchannel("A").getbbox()
                assert box and 0 < box[0] < box[2] < part.width and 0 < box[1] < box[3] < part.height, (direction, index, box)
                part = part.crop(box)
                crown = part.getchannel("A").crop((0, 0, part.width, part.height // 4)).getbbox()
                assert crown
                center = (crown[0] + crown[2]) / 2
                parts.append((part, center))
                records.append({"source": selection, "sourceSha256": sha(path.read_bytes()),
                                "sourceSize": image.size, "region": region, "alphaBoundsAbove8": box})
        assert len(parts) == 6
        # Normalize separate atlases once each, then share a facing-wide scale.
        # The opposite-step right atlas has a different original raster density.
        heights = {}
        for (part, _), record in zip(parts, records):
            name = record["source"]["file"]
            heights[name] = max(heights.get(name, 0), part.height)
        reference_height = next(iter(heights.values()))
        normalizations = [reference_height / heights[r["source"]["file"]] for r in records]
        # Registered crown centers and
        # lowest visible boot keep the body origin stable without altering limbs.
        scale = min(184 / reference_height,
                    88 / max(max(c, p.width - c) * n for (p, c), n in zip(parts, normalizations)))
        assert scale <= 1
        prepared = []
        for column, ((part, center), record, normalization) in enumerate(zip(parts, records, normalizations)):
            factor = scale * normalization
            resized = part.resize((round(part.width * factor), round(part.height * factor)), Image.Resampling.LANCZOS)
            x, y = round(ANCHOR_X - center * resized.width / part.width), ANCHOR_Y - resized.height
            assert 0 < x and x + resized.width < WIDTH and 0 < y
            frame = Image.new("RGBA", (WIDTH, HEIGHT))
            frame.alpha_composite(resized, (x, y))
            bounds = frame.getchannel("A").getbbox()
            assert bounds and bounds[0] > 0 and bounds[1] > 0 and bounds[2] < WIDTH and bounds[3] <= ANCHOR_Y
            assert any(0 < alpha < 255 for alpha in frame.getchannel("A").getdata()), "Smooth alpha lost"
            sheet.alpha_composite(frame, (column * WIDTH, row * HEIGHT))
            prepared.append(frame)
            record.update({"column": column, "atlasNormalization": normalization, "sourceScale": factor, "rasterBounds": bounds,
                           "crownCenterRaster": x + center * resized.width / part.width,
                           "pixelSha256": sha(frame.tobytes())})
        assert len({sha(frame.tobytes()) for frame in prepared}) == 6, "Repeated cells"
        outputs[OUT / f"{direction}.webp"] = encode(prepared[0], True, prepared[1:])
        all_frames.append(prepared)
        rows.append({"direction": direction, "sharedScale": scale, "frames": records})
    outputs[OUT / "walk.png"] = encode(sheet)
    overview = []
    for column in range(6):
        frame = Image.new("RGBA", (WIDTH * 2, HEIGHT * 2))
        for row in range(4):
            frame.alpha_composite(all_frames[row][column], ((row % 2) * WIDTH, (row // 2) * HEIGHT))
        overview.append(frame)
    outputs[OUT / "preview.webp"] = encode(overview[0], True, overview[1:])
    metadata = {"assetFormatVersion": 1, "frameWidthPx": 48, "frameHeightPx": 64,
                "sourcePixelRatio": RATIO, "anchorPx": {"x": 24, "y": 56}, "directionRows": DIRECTIONS,
                "sheets": {"walk": {"file": "walk.png", "columns": 6, "rows": 4, "frameDurationMs": 120}}}
    outputs[OUT / "sprite.json"] = json_bytes(metadata)
    record = {"method": "Generated original cells only; alpha <=8 cleanup; shared scale per facing after per-atlas density normalization; Lanczos retaining resampled alpha; crown-centered and lowest-boot registered. No drawing, mirroring, duplicated poses or palette reduction.",
              "frameBoxCss": [48, 64], "frameBoxRaster": [WIDTH, HEIGHT], "sourcePixelRatio": RATIO,
              "anchorCss": [24, 56], "frameDurationMs": 120, "cycleDurationMs": 720,
              "rows": rows, "outputs": {str(p.relative_to(ROOT)): sha(data) for p, data in outputs.items()},
              "limits": "Candidate artwork; natural gait, last-to-first continuity, idle-to-walk scale match and native-size arena/lobby/Chrome/Firefox/performance acceptance remain pending. Unique pixel hashes do not establish anatomical gait quality."}
    outputs[SOURCE / "export-record.json"] = json_bytes(record)
    return outputs


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    for path, data in build().items():
        if args.check:
            assert path.read_bytes() == data, f"Stale export: {path}"
        else:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)
        print(f"{sha(data)}  {path.relative_to(ROOT)}")
