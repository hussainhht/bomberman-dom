#!/usr/bin/env python3
"""Mechanically prepare four static south-facing design samples (Pillow).

Originals are generated artwork. Only alpha cleanup, crop, uniform downsampling,
foot registration and packing occur here; no drawing or palette reduction.
"""
import argparse
import hashlib
import io
import json
from pathlib import Path

from PIL import Image, PngImagePlugin

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "assets/source/players/roster-south-chibi-v1"
OUT = ROOT / "public/assets/review/roster-south-chibi-v1"
CHARACTERS = ["jesse", "mike", "hank", "gus"]


def sha(data):
    return hashlib.sha256(data).hexdigest()


def encode(image):
    buffer = io.BytesIO()
    info = PngImagePlugin.PngInfo()
    info.add(b"sRGB", b"\x00")
    image.save(buffer, format="PNG", pnginfo=info, optimize=True)
    return buffer.getvalue()


def build():
    comparison = Image.new("RGBA", (192 * 4, 256))
    outputs, records = {}, []
    for index, character in enumerate(CHARACTERS):
        path = SOURCE / f"{character}.png"
        with Image.open(path) as original:
            assert original.format == "PNG" and original.mode == "RGBA"
            source = original.copy()
        source.putalpha(source.getchannel("A").point(lambda a: a if a > 8 else 0))
        box = source.getchannel("A").getbbox()
        assert box and 0 < box[0] < box[2] < source.width and 0 < box[1] < box[3] < source.height
        sprite = source.crop(box)
        # This is one static design per character, not an animation fit policy.
        factor = min(184 / sprite.height, 168 / sprite.width)
        sprite = sprite.resize((round(sprite.width * factor), round(sprite.height * factor)), Image.Resampling.LANCZOS)
        feet = sprite.getchannel("A").crop((0, sprite.height * 4 // 5, sprite.width, sprite.height)).getbbox()
        assert feet
        x, y = round(96 - (feet[0] + feet[2]) / 2), 224 - sprite.height
        assert 0 < x and x + sprite.width < 192 and y > 0
        frame = Image.new("RGBA", (192, 256))
        frame.alpha_composite(sprite, (x, y))
        assert any(0 < a < 255 for a in frame.getchannel("A").getdata())
        outputs[OUT / f"{character}.png"] = encode(frame)
        comparison.alpha_composite(frame, (192 * index, 0))
        records.append({"character": character, "sourceSize": source.size,
                        "sourceSha256": sha(path.read_bytes()), "sourceBoundsAbove8": box,
                        "scale": factor, "rasterBounds": frame.getchannel("A").getbbox(),
                        "pixelSha256": sha(frame.tobytes())})
    outputs[OUT / "comparison.png"] = encode(comparison)
    record = {"kind": "static character design samples, not complete runtime sheets",
              "facing": "down", "order": CHARACTERS, "frameBoxCss": [48, 64],
              "frameBoxRaster": [192, 256], "sourcePixelRatio": 4, "anchorCss": [24, 56],
              "method": "Source alpha <=8 cleanup, uniform Lanczos resampling, lowest-boot registration; no manual drawing, mirroring or palette quantization.",
              "characters": records, "outputs": {str(p.relative_to(ROOT)): sha(data) for p, data in outputs.items()},
              "limits": "Static design samples only; other directions, walk cycles, mixed-asset acceptance, browser/arena/lobby integration and performance remain pending."}
    outputs[SOURCE / "export-record.json"] = (json.dumps(record, indent=2) + "\n").encode()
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
