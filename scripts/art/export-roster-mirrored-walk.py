#!/usr/bin/env python3
"""Mirror existing final right walks for left, as explicitly requested by Bader.

Pillow is required. No generation, resampling, drawing or frame-order reversal.
Existing source packages are read-only; output is a separate selected package.
"""
import argparse
import hashlib
import io
import json
from pathlib import Path

from PIL import Image, PngImagePlugin

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "assets/source/players/roster-mirrored-walk-v1"
OUT = ROOT / "public/assets/review/roster-mirrored-walk-v1"
DIRECTIONS = ["up", "right", "down", "left"]
WIDTH, HEIGHT, COUNT, DURATION = 192, 256, 6, 120


def sha(data):
    return hashlib.sha256(data).hexdigest()


def encode(image, following=None, duration=DURATION):
    buffer = io.BytesIO()
    if following is None:
        info = PngImagePlugin.PngInfo()
        info.add(b"sRGB", b"\x00")
        image.save(buffer, format="PNG", pnginfo=info, optimize=True)
    else:
        image.save(buffer, format="WEBP", save_all=True, append_images=following,
                   duration=duration, loop=0, lossless=True, minimize_size=False)
    return buffer.getvalue()


def json_bytes(value):
    return (json.dumps(value, indent=2) + "\n").encode()


def build():
    manifest = json.loads((SOURCE / "selection.json").read_text())
    outputs, records, roster = {}, [], []
    characters = manifest["characters"]
    assert len({entry["id"] for entry in characters}) == len(characters) == 4
    contact = Image.new("RGBA", (WIDTH * COUNT, HEIGHT * len(characters)))
    for index, entry in enumerate(characters):
        directory, target = ROOT / entry["directory"], OUT / entry["id"]
        metadata_bytes = (directory / "sprite.json").read_bytes()
        metadata = json.loads(metadata_bytes)
        assert metadata["assetFormatVersion"] == 1 and metadata["sourcePixelRatio"] == 4
        assert [metadata["frameWidthPx"], metadata["frameHeightPx"]] == [48, 64]
        assert metadata["anchorPx"] == {"x": 24, "y": 56} and metadata["directionRows"] == DIRECTIONS
        assert metadata["sheets"]["walk"] == {"file": "walk.png", "columns": 6, "rows": 4, "frameDurationMs": DURATION}
        path = directory / "walk.png"
        with Image.open(path) as original:
            assert original.mode == "RGBA" and original.size == (WIDTH * COUNT, HEIGHT * 4)
            sheet = original.copy()
        frames = {d: [sheet.crop((column * WIDTH, row * HEIGHT, (column + 1) * WIDTH, (row + 1) * HEIGHT))
                      for column in range(COUNT)] for row, d in enumerate(DIRECTIONS)}
        source_frames = frames["right"]
        frames["left"] = [frame.transpose(Image.Transpose.FLIP_LEFT_RIGHT) for frame in source_frames]
        for column, frame in enumerate(frames["left"]):
            # Replace the complete cell, including transparent pixels. Alpha-
            # compositing over the old left pose could leave ghost limbs.
            sheet.paste(frame, (WIDTH * column, HEIGHT * 3))
            contact.paste(frame, (WIDTH * column, HEIGHT * index))
        outputs[target / "walk.png"] = encode(sheet)
        outputs[target / "sprite.json"] = metadata_bytes
        inputs = {str(path.relative_to(ROOT)): sha(path.read_bytes()),
                  str((directory / "sprite.json").relative_to(ROOT)): sha(metadata_bytes)}
        for direction in DIRECTIONS:
            if direction == "left":
                outputs[target / "left.webp"] = encode(frames[direction][0], frames[direction][1:])
            else:
                loop = directory / f"{direction}.webp"
                data = loop.read_bytes()
                inputs[str(loop.relative_to(ROOT))] = sha(data)
                outputs[target / loop.name] = data
        preview = []
        for column in range(COUNT):
            frame = Image.new("RGBA", (WIDTH * 2, HEIGHT * 2))
            for row, direction in enumerate(DIRECTIONS):
                frame.paste(frames[direction][column], ((row % 2) * WIDTH, (row // 2) * HEIGHT))
            preview.append(frame)
        outputs[target / "preview.webp"] = encode(preview[0], preview[1:])
        records.append({**entry, "sourceFileSha256": inputs,
                        "framePixelSha256": {d: [sha(f.tobytes()) for f in frames[d]] for d in DIRECTIONS},
                        "leftTransform": "Pillow FLIP_LEFT_RIGHT of final right frame with the same column index."})
        roster.append(frames)
    comparison, slow = [], []
    for column in range(COUNT):
        frame = Image.new("RGBA", (WIDTH * len(characters), HEIGHT * 2))
        for index, frames in enumerate(roster):
            for row, direction in enumerate(["right", "left"]):
                frame.paste(frames[direction][column], (WIDTH * index, HEIGHT * row))
        comparison.append(frame)
        matte = Image.new("RGBA", frame.size, (75, 80, 86, 255))
        matte.alpha_composite(frame)
        slow.append(matte)
    outputs[OUT / "preview.webp"] = encode(comparison[0], comparison[1:])
    outputs[OUT / "slow-preview.webp"] = encode(slow[0], slow[1:], 360)
    for direction, row in [("right", 0), ("left", 1)]:
        frames = [frame.crop((0, HEIGHT * row, WIDTH * len(characters), HEIGHT * (row + 1))) for frame in comparison]
        outputs[OUT / f"{direction}.webp"] = encode(frames[0], frames[1:])
    outputs[OUT / "left-contact.png"] = encode(contact)
    record = {"recordedDate": manifest["recordedDate"], "requestedBy": manifest["requestedBy"],
              "method": manifest["operation"], "newImageGenerations": 0,
              "characterOrder": [entry["id"] for entry in characters], "comparisonRows": ["right", "left"],
              "frameBoxCss": [48, 64], "frameBoxRaster": [WIDTH, HEIGHT], "sourcePixelRatio": 4,
              "anchorCss": [24, 56], "directionRows": DIRECTIONS,
              "frameDurationMs": DURATION, "cycleDurationMs": DURATION * COUNT,
              "characters": records, "outputs": {str(path.relative_to(ROOT)): sha(data) for path, data in outputs.items()},
              "limits": "Exact reflection preserves existing source anatomy, gait, camera and shading, including mirrored lighting/asymmetry. It does not establish new visual acceptance or in-game/browser/performance qualification."}
    outputs[SOURCE / "export-record.json"] = json_bytes(record)
    return outputs


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    outputs = build()
    for path, data in outputs.items():
        if args.check:
            assert path.read_bytes() == data, f"Stale export: {path}"
        else:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)
    print(f"{'Checked' if args.check else 'Wrote'} {len(outputs)} derived artifacts; source files unchanged.")
