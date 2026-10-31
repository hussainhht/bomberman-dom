#!/usr/bin/env python3
"""Pack generated breathing/blink poses with planted feet and 4x raster density.

Requires Pillow. --check verifies output without writing. Runtime pose pixels
are packed without warping/mirroring/palette reduction; review animations render
the same grounded upper-body transforms used by the DOM view.
"""
import argparse
import hashlib
import io
import json
import math
from pathlib import Path

from PIL import Image, PngImagePlugin

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "assets/source/players/walter-neckmask-idle-v6"
OUT = ROOT / "public/assets/players/walter_white"
DIRECTIONS = ["up", "right", "down", "left"]
# Longer breath holds; the eyelids lower/close briefly once per quiet cycle.
DURATIONS = [900, 600, 900, 70, 100, 600]
BREATH_PERIOD_MS, BREATH_TRAVEL_PX = sum(DURATIONS) / 2, 2.8
UPPER_PIVOT_Y, FEET_START_Y = 47, 46
REFERENCE_TOP_Y, WIDTH_EXPANSION, LEAN_DEG = 10, .025, .35
WIDTH, HEIGHT, RATIO = 192, 256, 4
ANCHOR_X, ANCHOR_Y = 96, 224


def sha(data):
    return hashlib.sha256(data).hexdigest()


def json_bytes(value):
    return (json.dumps(value, indent=2) + "\n").encode()


def grounded_pose(current, neutral, t, ratio):
    """Same two-layer rig as the DOM view: upper breathes, soles stay fixed."""
    breath = (1 - math.cos(t / BREATH_PERIOD_MS * math.pi * 2)) / 2
    sx = 1 + WIDTH_EXPANSION * breath
    sy = 1 + BREATH_TRAVEL_PX / (UPPER_PIVOT_Y - REFERENCE_TOP_Y) * breath
    angle = math.radians(LEAN_DEG * breath)
    a, b = math.cos(angle) * sx, -math.sin(angle) * sy
    c, d = math.sin(angle) * sx, math.cos(angle) * sy
    px, py = 24 * ratio, UPPER_PIVOT_Y * ratio
    tx, ty = px - a * px - b * py, py - c * px - d * py
    det = a * d - b * c
    ai, bi, ci, di = d / det, -b / det, -c / det, a / det
    result = current.transform(current.size, Image.Transform.AFFINE,
                             (ai, bi, -ai * tx - bi * ty, ci, di, -ci * tx - di * ty),
                             resample=Image.Resampling.BICUBIC)
    # The fixed wrapper clips the transformed child at the ankle seam; copying
    # the neutral lower region also clears transformed alpha behind the soles.
    result.paste(neutral.crop((0, FEET_START_Y * ratio, neutral.width, neutral.height)),
                 (0, FEET_START_Y * ratio))
    return result


def build():
    sheet = Image.new("RGBA", (WIDTH * 6, HEIGHT * 4))
    rows, frames, hero_frames = [], [], []
    for row, direction in enumerate(DIRECTIONS):
        path = SOURCE / f"{direction}.png"
        with Image.open(path) as original:
            assert original.mode == "RGBA" and original.format == "PNG"
            image = original.copy()
        parts = []
        for i in range(6):
            col, y = i % 3, i // 3
            region = (col * image.width // 3, y * image.height // 2,
                      (col + 1) * image.width // 3, (y + 1) * image.height // 2)
            part = image.crop(region)
            part.putalpha(part.getchannel("A").point(lambda a: a if a > 8 else 0))
            box = part.getchannel("A").getbbox()
            assert box and 0 < box[0] < box[2] < part.width and 0 < box[1] < box[3] < part.height, (direction, i, box)
            parts.append((part.crop(box), region, box))
        # One scale per direction, anchored to neutral source height; never fit
        # each pose independently (that would erase breathing / change anatomy).
        scale = 184 / parts[0][0].height
        assert scale <= 1
        prepared, records = [], []
        hero_prepared = []
        for i, (part, region, box) in enumerate(parts):
            if direction == "down":
                hero = part.resize((round(part.width * scale * 2), round(part.height * scale * 2)), Image.Resampling.LANCZOS)
                hero = hero.crop(hero.getchannel("A").getbbox())
                boots = hero.getchannel("A").crop((0, hero.height * 4 // 5, hero.width, hero.height)).getbbox()
                assert boots
                hero_frame = Image.new("RGBA", (WIDTH * 2, HEIGHT * 2))
                hero_frame.alpha_composite(hero, (round(ANCHOR_X * 2 - (boots[0] + boots[2]) / 2), ANCHOR_Y * 2 - hero.height))
                hero_prepared.append(hero_frame)
            part = part.resize((round(part.width * scale), round(part.height * scale)), Image.Resampling.LANCZOS)
            part = part.crop(part.getchannel("A").getbbox())
            boots = part.getchannel("A").crop((0, part.height * 4 // 5, part.width, part.height)).getbbox()
            assert boots
            center = (boots[0] + boots[2]) / 2
            x, y = round(ANCHOR_X - center), ANCHOR_Y - part.height
            assert 0 < x and x + part.width < WIDTH and y > 0
            frame = Image.new("RGBA", (WIDTH, HEIGHT))
            frame.alpha_composite(part, (x, y))
            bounds = frame.getchannel("A").getbbox()
            assert bounds == (x, y, x + part.width, ANCHOR_Y)
            assert sum(a > 0 for a in frame.getchannel("A").getdata()) == sum(a > 0 for a in part.getchannel("A").getdata())
            assert abs(x + center - ANCHOR_X) <= .5
            sheet.alpha_composite(frame, (i * WIDTH, row * HEIGHT))
            prepared.append(frame)
            records.append({"column": i, "sourceRegion": region, "sourceAlphaBoundsAbove8": box,
                            "rasterAlphaBounds": bounds, "cssAlphaBounds": [v / RATIO for v in bounds],
                            "bootSpanCenterCss": (x + center) / RATIO,
                            "pixelSha256": sha(frame.tobytes())})
        frames.append(prepared)
        if direction == "down":
            hero_frames = hero_prepared
        rows.append({"direction": direction, "source": str(path.relative_to(ROOT)),
                     "sourceSha256": sha(path.read_bytes()), "sourceSize": image.size,
                     "sharedDirectionScale": scale, "frames": records})
    png = PngImagePlugin.PngInfo()
    png.add(b"sRGB", b"\x00")
    buffer = io.BytesIO()
    sheet.save(buffer, format="PNG", pnginfo=png, optimize=True)
    metadata = {"assetFormatVersion": 1, "frameWidthPx": 48, "frameHeightPx": 64,
                "sourcePixelRatio": 4, "anchorPx": {"x": 24, "y": 56}, "directionRows": DIRECTIONS,
                "idleMotion": {"breathPeriodMs": BREATH_PERIOD_MS, "breathTravelPx": BREATH_TRAVEL_PX,
                               "upperPivotYPx": UPPER_PIVOT_Y, "feetStartYPx": FEET_START_Y,
                               "referenceTopYPx": REFERENCE_TOP_Y, "widthExpansion": WIDTH_EXPANSION,
                               "leanDeg": LEAN_DEG},
                "sheets": {"idle": {"file": "idle.png", "columns": 6, "rows": 4,
                                    "frameDurationMs": None, "frameDurationsMs": DURATIONS}}}
    outputs = {OUT / "idle.png": buffer.getvalue(), OUT / "sprite.json": json_bytes(metadata),
               SOURCE / "preview-metadata.json": json_bytes(metadata)}
    # Separate lossless animated review artifact; runtime remains PNG + Rel3c.
    review, hero_review, review_durations = [], [], []
    boundaries = [0]
    for ms in DURATIONS:
        boundaries.append(boundaries[-1] + ms)
    # ~30 FPS motion plus exact eyelid boundaries. Both bob cycles align with
    # the full idle loop, so the standalone preview has a seamless wrap.
    times = sorted(set(range(0, sum(DURATIONS), 33)) | set(boundaries))
    for t, following in zip(times, times[1:]):
        i = next(i for i in range(6) if boundaries[i] <= t < boundaries[i + 1])
        preview = Image.new("RGBA", (WIDTH * 2, HEIGHT * 2))
        for row in range(4):
            preview.alpha_composite(grounded_pose(frames[row][i], frames[row][0], t, RATIO),
                                    ((row % 2) * WIDTH, (row // 2) * HEIGHT))
        review.append(preview)
        hero_review.append(grounded_pose(hero_frames[i], hero_frames[0], t, RATIO * 2))
        review_durations.append(following - t)
    animation = io.BytesIO()
    review[0].save(animation, format="WEBP", save_all=True, append_images=review[1:],
                   duration=review_durations, loop=0, lossless=True, minimize_size=False)
    outputs[ROOT / "public/assets/review/walter-neckmask-idle-v6/preview.webp"] = animation.getvalue()
    hero_animation = io.BytesIO()
    hero_review[0].save(hero_animation, format="WEBP", save_all=True, append_images=hero_review[1:],
                        duration=review_durations, loop=0, lossless=True, minimize_size=False)
    outputs[ROOT / "public/assets/review/walter-neckmask-idle-v6/down-large.webp"] = hero_animation.getvalue()
    record = {"method": "Six generated poses per direction, 3x2 row-major; source alpha <=8 cleanup, Lanczos with full resampled alpha, one shared scale per direction, boot-span registration; no warping, palette quantization or duplicated synthetic poses.",
              "frameBoxCss": [48, 64], "rasterFrameBox": [WIDTH, HEIGHT], "sourcePixelRatio": RATIO,
              "anchorCss": [24, 56], "anchorRaster": [ANCHOR_X, ANCHOR_Y],
              "frameDurationsMs": DURATIONS, "cycleDurationMs": sum(DURATIONS), "rows": rows,
              "idleMotion": metadata["idleMotion"],
              "previewSampleCount": len(review),
              "outputs": {str(p.relative_to(ROOT)): sha(data) for p, data in outputs.items()},
              "limits": "Generated breathing and eye states inspected; exact loop polish, rendered browser jitter/Chrome/Firefox/performance remain pending; back view has no visible eyes."}
    outputs[SOURCE / "export-record.json"] = json_bytes(record)
    return outputs


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    purity_installed = (ROOT / "assets/source/players/walter-purity-idle-v1/export-record.json").exists()
    for path, data in build().items():
        if purity_installed and path == OUT / "sprite.json":
            continue  # Later purity pack owns the merged runtime metadata.
        if args.check:
            assert path.read_bytes() == data, f"Stale export: {path}"
        else:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)
        print(f"{sha(data)}  {path.relative_to(ROOT)}")
