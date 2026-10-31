#!/usr/bin/env python3
"""Pack generated up/right/left walks with the preserved south-facing rows.

Requires Pillow. Generated art is only cropped, uniformly resampled, registered
and packed; no drawing, mirrored directions, synthetic or duplicated poses.
"""
import argparse
import hashlib
import importlib.util
import io
import json
from pathlib import Path

from PIL import Image, PngImagePlugin

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "assets/source/players/roster-directional-walk-v1"
SOUTH = ROOT / "public/assets/review/roster-south-walk-v1"
OUT = ROOT / "public/assets/review/roster-directional-walk-v1"
CHARACTERS = ["jesse", "mike", "hank", "gus"]
DIRECTIONS = ["up", "right", "down", "left"]
NEW_DIRECTIONS = ["up", "right", "left"]
WIDTH, HEIGHT, BAND = 192, 256, 60
spec = importlib.util.spec_from_file_location("walter_crown_registration", ROOT / "scripts/art/export-walter-walk-v2.py")
assert spec and spec.loader
registration = importlib.util.module_from_spec(spec)
spec.loader.exec_module(registration)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def json_bytes(value):
    return (json.dumps(value, indent=2) + "\n").encode()


def encode(image, following=None):
    buffer = io.BytesIO()
    if following is not None:
        image.save(buffer, format="WEBP", save_all=True, append_images=following,
                   duration=120, loop=0, lossless=True, minimize_size=False)
    else:
        info = PngImagePlugin.PngInfo()
        info.add(b"sRGB", b"\x00")
        image.save(buffer, format="PNG", pnginfo=info, optimize=True)
    return buffer.getvalue()


def prepare(character, direction, selection):
    path = SOURCE / selection["file"]
    with Image.open(path) as original:
        assert original.mode == "RGBA" and original.format == "PNG", path
        atlas = original.copy()
    parts, records = [], []
    for index in selection["cells"]:
        column, row = index % 3, index // 3
        region = (column * atlas.width // 3, row * atlas.height // 2,
                  (column + 1) * atlas.width // 3, (row + 1) * atlas.height // 2)
        if "regions" in selection:
            region = tuple(selection["regions"][index])
        cell = atlas.crop(region)
        cell.putalpha(cell.getchannel("A").point(lambda a: a if a > 8 else 0))
        bounds = cell.getchannel("A").getbbox()
        assert bounds and 0 < bounds[0] < bounds[2] < cell.width and 0 < bounds[1] < bounds[3] < cell.height, (character, direction, index, bounds, cell.size)
        parts.append(cell.crop(bounds))
        records.append({"sourceCell": index, "sourceRegion": region, "sourceBoundsAbove8": bounds})
    assert len(parts) == 6
    base_scale = min(184 / max(p.height for p in parts), 168 / max(p.width for p in parts))
    frames, reference = [], None
    for column, (part, record) in enumerate(zip(parts, records)):
        sprite = part.resize((round(part.width * base_scale), round(part.height * base_scale)), Image.Resampling.LANCZOS)
        frame = Image.new("RGBA", (WIDTH, HEIGHT))
        frame.alpha_composite(sprite, ((WIDTH - sprite.width) // 2, 40))
        source_crown = registration.crown_metrics(frame, BAND)
        if reference is None:
            reference = {**source_crown, "centerXRaster": 96, "topRaster": 40}
        frame, factor, offset = registration.register_head(frame, reference, BAND)
        assert .85 < factor < 1.15, (character, direction, column, "Excessive scale correction", factor)
        crown = registration.crown_metrics(frame, BAND)
        assert crown["upperCrownWidthRaster"] == reference["upperCrownWidthRaster"], (character, direction, column, crown)
        assert crown["topRaster"] == reference["topRaster"]
        bounds = frame.getchannel("A").getbbox()
        assert bounds and 0 < bounds[0] < bounds[2] < WIDTH and 0 < bounds[1] < bounds[3] < HEIGHT, (character, direction, column, bounds)
        assert any(0 < a < 255 for a in frame.getchannel("A").getdata())
        record.update({"column": column, "rasterBounds": bounds, "sourceCrown": source_crown,
                       "crown": crown, "uniformCrownScale": factor, "offsetRaster": offset,
                       "pixelSha256": sha(frame.tobytes())})
        frames.append(frame)
    assert len({r["pixelSha256"] for r in records}) == 6, (character, direction, "Repeated cells")
    return frames, {"character": character, "direction": direction, "source": str(path.relative_to(ROOT)),
                    "sourceSize": atlas.size, "sourceSha256": sha(path.read_bytes()),
                    "baseScale": base_scale, "crownReference": reference, "frames": records}


def build():
    selections = json.loads((SOURCE / "selection.json").read_text())
    outputs, records, roster = {}, [], {}
    contacts = {d: Image.new("RGBA", (WIDTH * 6, HEIGHT * 4)) for d in NEW_DIRECTIONS}
    for character_index, character in enumerate(CHARACTERS):
        frames_by_direction = {}
        for direction in NEW_DIRECTIONS:
            frames, record = prepare(character, direction, selections[character][direction])
            frames_by_direction[direction] = frames
            records.append(record)
            for column, frame in enumerate(frames):
                contacts[direction].alpha_composite(frame, (WIDTH * column, HEIGHT * character_index))
        south_path = SOUTH / f"{character}-walk.png"
        with Image.open(south_path) as image:
            assert image.mode == "RGBA" and image.size == (WIDTH * 6, HEIGHT)
            frames_by_direction["down"] = [image.crop((WIDTH * i, 0, WIDTH * (i + 1), HEIGHT)) for i in range(6)]
        records.append({"character": character, "direction": "down", "preservedSource": str(south_path.relative_to(ROOT)),
                        "sourceSha256": sha(south_path.read_bytes()),
                        "frameHashes": [sha(f.tobytes()) for f in frames_by_direction["down"]]})
        sheet = Image.new("RGBA", (WIDTH * 6, HEIGHT * 4))
        for row, direction in enumerate(DIRECTIONS):
            frames = frames_by_direction[direction]
            for column, frame in enumerate(frames):
                sheet.alpha_composite(frame, (WIDTH * column, HEIGHT * row))
            outputs[OUT / character / f"{direction}.webp"] = encode(frames[0], frames[1:])
        outputs[OUT / character / "walk.png"] = encode(sheet)
        metadata = {"assetFormatVersion": 1, "frameWidthPx": 48, "frameHeightPx": 64,
                    "sourcePixelRatio": 4, "anchorPx": {"x": 24, "y": 56}, "directionRows": DIRECTIONS,
                    "sheets": {"walk": {"file": "walk.png", "columns": 6, "rows": 4, "frameDurationMs": 120}}}
        outputs[OUT / character / "sprite.json"] = json_bytes(metadata)
        preview = []
        for column in range(6):
            frame = Image.new("RGBA", (WIDTH * 2, HEIGHT * 2))
            for row, direction in enumerate(DIRECTIONS):
                frame.alpha_composite(frames_by_direction[direction][column], ((row % 2) * WIDTH, (row // 2) * HEIGHT))
            preview.append(frame)
        outputs[OUT / character / "preview.webp"] = encode(preview[0], preview[1:])
        roster[character] = frames_by_direction
    for direction in NEW_DIRECTIONS:
        frames = []
        for column in range(6):
            frame = Image.new("RGBA", (WIDTH * 4, HEIGHT))
            for row, character in enumerate(CHARACTERS):
                frame.alpha_composite(roster[character][direction][column], (WIDTH * row, 0))
            frames.append(frame)
        outputs[OUT / f"{direction}.webp"] = encode(frames[0], frames[1:])
        outputs[OUT / f"{direction}-contact.png"] = encode(contacts[direction])
    preview = []
    for column in range(6):
        frame = Image.new("RGBA", (WIDTH * 4, HEIGHT * 3))
        for row, direction in enumerate(NEW_DIRECTIONS):
            for x, character in enumerate(CHARACTERS):
                frame.alpha_composite(roster[character][direction][column], (WIDTH * x, HEIGHT * row))
        preview.append(frame)
    outputs[OUT / "preview.webp"] = encode(preview[0], preview[1:])
    record = {"method": "Twelve independently generated 3x2 directional atlases, conservative alpha <=8 cleanup, shared initial scale per facing, Lanczos resampling and uniform whole-pose crown width/top registration to that facing's first frame. South-facing row copied without pixel changes. No mirrored directions, drawing, isolated head compositing or synthetic poses.",
              "frameBoxCss": [48, 64], "frameBoxRaster": [WIDTH, HEIGHT], "sourcePixelRatio": 4,
              "anchorCss": [24, 56], "directionRows": DIRECTIONS, "crownBandHeightRaster": BAND,
              "frameDurationMs": 120, "cycleDurationMs": 720, "rows": records,
              "outputs": {str(p.relative_to(ROOT)): sha(data) for p, data in outputs.items()},
              "limits": "Within-facing crown metrics check scale/position, not identical head pixels or anatomical gait quality. Cross-facing proportions, native motion/foot contact, idle facings, game integration and browser/performance acceptance remain pending."}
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
