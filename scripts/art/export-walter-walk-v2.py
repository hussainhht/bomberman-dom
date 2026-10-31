#!/usr/bin/env python3
"""Pack the head-stabilized Walter atlas without fitting to total pose height.

Requires Pillow. Image corrections come from image_gen; this only resamples a
fixed grid, conservatively cleans alpha and encodes PNG/WebP review artifacts.
"""
import argparse
import hashlib
import io
import json
from pathlib import Path

from PIL import Image, PngImagePlugin

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "assets/source/players/walter-neckmask-walk-v2"
OUT = ROOT / "public/assets/review/walter-neckmask-walk-v2"
DIRECTIONS = ["up", "right", "down", "left"]
WIDTH, HEIGHT = 192, 256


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


def crown_metrics(frame, band_height=40):
    # Opaque upper crown silhouette is independent of boot/knee/arm positions.
    alpha = frame.getchannel("A").point(lambda a: 255 if a >= 180 else 0)
    bounds = alpha.getbbox()
    assert bounds
    top = bounds[1]
    band = alpha.crop((0, top, frame.width, top + band_height)).getbbox()
    assert band
    return {"topRaster": top, "upperCrownWidthRaster": band[2] - band[0],
            "centerXRaster": (band[0] + band[2]) / 2}


def register_head(frame, reference, band_height=40):
    # Small uniform resampling corrections to the generated atlas's remaining
    # 1-3 raster-pixel crown drift. The entire pose keeps its aspect ratio.
    # Never scale an isolated head, stretch a body or use boot/knee extents.
    crown = crown_metrics(frame, band_height)
    initial_factor = reference["upperCrownWidthRaster"] / crown["upperCrownWidthRaster"]
    # Search nearby uniform raster scales to avoid an antialias rounding jump
    # turning a nominal width match into alternating +/-1-pixel crowns.
    offsets = [0] + [sign * step for step in range(1, 41) for sign in (1, -1)]
    for adjustment in offsets:
        factor = initial_factor * (1 + adjustment / 1000)
        resized = frame.resize((round(frame.width * factor), round(frame.height * factor)), Image.Resampling.LANCZOS)
        measured = crown_metrics(resized, band_height)
        if measured["upperCrownWidthRaster"] == reference["upperCrownWidthRaster"]:
            break
    else:
        raise AssertionError("Cannot register crown scale")
    result = Image.new("RGBA", (WIDTH, HEIGHT))
    offset = (round(reference["centerXRaster"] - measured["centerXRaster"]),
              reference["topRaster"] - measured["topRaster"])
    result.alpha_composite(resized, offset)
    assert result.getchannel("A").getbbox()
    return result, factor, offset


def build():
    path = SOURCE / "atlas.png"
    with Image.open(path) as original:
        assert original.mode == "RGBA" and original.format == "PNG"
        atlas = original.copy()
    sheet = Image.new("RGBA", (WIDTH * 6, HEIGHT * 4))
    rows, all_frames, outputs = [], [], {}
    for row, direction in enumerate(DIRECTIONS):
        frames, records = [], []
        reference = None
        for column in range(6):
            region = (column * atlas.width // 6, row * atlas.height // 4,
                      (column + 1) * atlas.width // 6, (row + 1) * atlas.height // 4)
            cell = atlas.crop(region)
            cell.putalpha(cell.getchannel("A").point(lambda a: a if a > 8 else 0))
            # Preserve source grid placement. Never fit to a pose's total height
            # or re-anchor the head using the lowest lifted/planted boot.
            frame = cell.resize((WIDTH, HEIGHT), Image.Resampling.LANCZOS)
            original_crown = crown_metrics(frame)
            if reference is None:
                reference = original_crown
            frame, factor, offset = register_head(frame, reference)
            bounds = frame.getchannel("A").getbbox()
            assert bounds and 0 < bounds[0] < bounds[2] < WIDTH and 0 < bounds[1] < bounds[3] < HEIGHT
            crown = crown_metrics(frame)
            records.append({"column": column, "sourceRegion": region,
                            "rasterBounds": bounds, "sourceCrown": original_crown,
                            "uniformHeadRegistrationScale": factor, "registrationOffsetRaster": offset,
                            "crown": crown, "pixelSha256": sha(frame.tobytes())})
            frames.append(frame)
            sheet.alpha_composite(frame, (column * WIDTH, row * HEIGHT))
        widths = [r["crown"]["upperCrownWidthRaster"] for r in records]
        tops = [r["crown"]["topRaster"] for r in records]
        assert len(set(widths)) == 1, (direction, "crown width drift", widths)
        assert len(set(tops)) == 1, (direction, "crown position drift", tops)
        assert len({r["pixelSha256"] for r in records}) == 6
        rows.append({"direction": direction, "frames": records,
                     "upperCrownWidthRangeRaster": [min(widths), max(widths)],
                     "crownTopRangeRaster": [min(tops), max(tops)]})
        outputs[OUT / f"{direction}.webp"] = encode(frames[0], frames[1:])
        all_frames.append(frames)
    overview = []
    for column in range(6):
        frame = Image.new("RGBA", (WIDTH * 2, HEIGHT * 2))
        for row in range(4):
            frame.alpha_composite(all_frames[row][column], ((row % 2) * WIDTH, (row // 2) * HEIGHT))
        overview.append(frame)
    outputs[OUT / "preview.webp"] = encode(overview[0], overview[1:])
    outputs[OUT / "walk.png"] = encode(sheet)
    metadata = {"assetFormatVersion": 1, "frameWidthPx": 48, "frameHeightPx": 64,
                "sourcePixelRatio": 4, "anchorPx": {"x": 24, "y": 56}, "directionRows": DIRECTIONS,
                "sheets": {"walk": {"file": "walk.png", "columns": 6, "rows": 4, "frameDurationMs": 120}}}
    outputs[OUT / "sprite.json"] = json_bytes(metadata)
    record = {"method": "Image_gen head-size/registration correction, fixed 6x4 source grid, alpha <=8 cleanup, full-cell Lanczos resampling plus uniform crown-width registration to each facing's first frame. No pose-height fitting, per-pose boot registration, body warping or head compositing.",
              "sourceSha256": sha(path.read_bytes()), "sourceSize": atlas.size,
              "frameBoxRaster": [WIDTH, HEIGHT], "frameBoxCss": [48, 64], "sourcePixelRatio": 4,
              "frameDurationMs": 120, "cycleDurationMs": 720, "rows": rows,
              "outputs": {str(p.relative_to(ROOT)): sha(data) for p, data in outputs.items()},
              "limits": "Crown measurements are a scale/registration regression check, not proof of identical head pixels or full anatomical quality. Native motion, gait, idle alignment and browser/performance acceptance remain pending."}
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
