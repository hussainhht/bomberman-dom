#!/usr/bin/env python3
"""Prepare generated south-facing walk sheets and lossless review loops.

Requires Pillow. Reuses the inspected Walter crown-registration helper to keep
head width/position fixed. No new artwork, mirrored or synthetic poses.
"""
import argparse
import hashlib
import importlib.util
import io
import json
from pathlib import Path

from PIL import Image, PngImagePlugin

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "assets/source/players/roster-south-walk-v1"
IDLE = ROOT / "public/assets/review/roster-south-chibi-v1"
OUT = ROOT / "public/assets/review/roster-south-walk-v1"
CHARACTERS = ["jesse", "mike", "hank", "gus"]
WIDTH, HEIGHT = 192, 256
# Include the full broad upper-head/ear silhouette for these character designs.
# A shallower slice can cut through a changing curved scalp cross-section.
CROWN_BAND_HEIGHT = 60
spec = importlib.util.spec_from_file_location("walter_crown_registration", ROOT / "scripts/art/export-walter-walk-v2.py")
assert spec and spec.loader
registration = importlib.util.module_from_spec(spec)
spec.loader.exec_module(registration)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def json_bytes(value):
    return (json.dumps(value, indent=2) + "\n").encode()


def encode(image, following=None):
    output = io.BytesIO()
    if following is not None:
        image.save(output, format="WEBP", save_all=True, append_images=following,
                   duration=120, loop=0, lossless=True, minimize_size=False)
    else:
        info = PngImagePlugin.PngInfo()
        info.add(b"sRGB", b"\x00")
        image.save(output, format="PNG", pnginfo=info, optimize=True)
    return output.getvalue()


def build():
    selections = json.loads((SOURCE / "selection.json").read_text())
    outputs, rows, all_frames = {}, [], []
    comparison = Image.new("RGBA", (WIDTH * 6, HEIGHT * 4))
    for row, character in enumerate(CHARACTERS):
        path = SOURCE / selections[character]["file"]
        with Image.open(path) as original:
            assert original.mode == "RGBA" and original.format == "PNG"
            atlas = original.copy()
        idle_path = IDLE / f"{character}.png"
        with Image.open(idle_path) as idle:
            assert idle.mode == "RGBA" and idle.size == (WIDTH, HEIGHT)
            reference = registration.crown_metrics(idle, CROWN_BAND_HEIGHT)
        parts, records = [], []
        for index in selections[character]["cells"]:
            x, y = index % 3, index // 3
            region = (x * atlas.width // 3, y * atlas.height // 2,
                      (x + 1) * atlas.width // 3, (y + 1) * atlas.height // 2)
            if "regions" in selections[character]:
                region = tuple(selections[character]["regions"][index])
            cell = atlas.crop(region)
            cell.putalpha(cell.getchannel("A").point(lambda a: a if a > 8 else 0))
            box = cell.getchannel("A").getbbox()
            assert box and 0 < box[0] < box[2] < cell.width and 0 < box[1] < box[3] < cell.height, (character, index, box)
            parts.append(cell.crop(box))
            records.append({"sourceCell": index, "sourceRegion": region, "sourceBoundsAbove8": box})
        assert len(parts) == 6
        # One initial scale per character, then uniform crown registration to
        # its accepted-for-animation idle sample. No per-pose height fitting.
        base_scale = min(184 / max(p.height for p in parts), 168 / max(p.width for p in parts))
        frames = []
        sheet = Image.new("RGBA", (WIDTH * 6, HEIGHT))
        for column, (part, record) in enumerate(zip(parts, records)):
            resized = part.resize((round(part.width * base_scale), round(part.height * base_scale)), Image.Resampling.LANCZOS)
            frame = Image.new("RGBA", (WIDTH, HEIGHT))
            frame.alpha_composite(resized, ((WIDTH - resized.width) // 2, 40))
            original_crown = registration.crown_metrics(frame, CROWN_BAND_HEIGHT)
            frame, factor, offset = registration.register_head(frame, reference, CROWN_BAND_HEIGHT)
            bounds = frame.getchannel("A").getbbox()
            assert bounds and 0 < bounds[0] < bounds[2] < WIDTH and 0 < bounds[1] < bounds[3] < HEIGHT, (character, column, bounds)
            assert any(0 < a < 255 for a in frame.getchannel("A").getdata())
            crown = registration.crown_metrics(frame, CROWN_BAND_HEIGHT)
            assert crown["upperCrownWidthRaster"] == reference["upperCrownWidthRaster"], (character, column, crown, reference)
            assert crown["topRaster"] == reference["topRaster"]
            record.update({"column": column, "sourceCrown": original_crown, "crown": crown,
                           "uniformCrownScale": factor, "offsetRaster": offset,
                           "rasterBounds": bounds, "pixelSha256": sha(frame.tobytes())})
            sheet.alpha_composite(frame, (WIDTH * column, 0))
            comparison.alpha_composite(frame, (WIDTH * column, HEIGHT * row))
            frames.append(frame)
        assert len({r["pixelSha256"] for r in records}) == 6, (character, "Repeated cells")
        outputs[OUT / f"{character}-walk.png"] = encode(sheet)
        outputs[OUT / f"{character}.webp"] = encode(frames[0], frames[1:])
        all_frames.append(frames)
        rows.append({"character": character, "source": str(path.relative_to(ROOT)),
                     "sourceSize": atlas.size, "sourceSha256": sha(path.read_bytes()),
                     "idleReferenceSha256": sha(idle_path.read_bytes()), "crownReference": reference,
                     "baseScale": base_scale, "frames": records})
    overview = []
    for column in range(6):
        frame = Image.new("RGBA", (WIDTH * 4, HEIGHT))
        for row in range(4):
            frame.alpha_composite(all_frames[row][column], (WIDTH * row, 0))
        overview.append(frame)
    outputs[OUT / "preview.webp"] = encode(overview[0], overview[1:])
    outputs[OUT / "comparison.png"] = encode(comparison)
    metadata = {"kind": "single-facing artwork review; not a complete four-direction runtime set",
                "facing": "down", "characters": CHARACTERS, "frameWidthPx": 48,
                "frameHeightPx": 64, "sourcePixelRatio": 4, "anchorPx": {"x": 24, "y": 56},
                "columns": 6, "rowsPerCharacter": 1, "frameDurationMs": 120,
                "cycleDurationMs": 720,
                "assets": {c: {"sheet": f"{c}-walk.png", "preview": f"{c}.webp"} for c in CHARACTERS}}
    outputs[OUT / "review.json"] = json_bytes(metadata)
    record = {"method": "Six generated cells per character; conservative source alpha <=8 cleanup, common initial scale per character, Lanczos resampling and uniform crown width/position registration to the corresponding idle sample. No head compositing, body warping, mirroring, duplicated or synthetic poses.",
              "frameBoxCss": [48, 64], "frameBoxRaster": [WIDTH, HEIGHT], "sourcePixelRatio": 4,
              "facing": "down", "crownBandHeightRaster": CROWN_BAND_HEIGHT,
              "frameDurationMs": 120, "cycleDurationMs": 720, "rows": rows,
              "outputs": {str(p.relative_to(ROOT)): sha(data) for p, data in outputs.items()},
              "limits": "Crown metrics check size/registration, not identical head pixels or anatomical gait quality. Native motion/foot contact, remaining facings, runtime/arena/lobby/replay and browser/performance acceptance remain pending."}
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
