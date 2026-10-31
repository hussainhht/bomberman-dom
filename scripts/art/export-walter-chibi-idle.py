#!/usr/bin/env python3
"""Historical static v3 exporter; current animation: export-walter-idle-animation.py.

Requires Pillow. Run from any directory; --check verifies reproducibility without
writing. Source originals are never changed. Idle remains one static column.
"""
import argparse
import hashlib
import io
import json
from pathlib import Path

from PIL import Image, PngImagePlugin

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "assets/source/players"
OUT = ROOT / "public/assets/players/walter_white"
SELECTED = SOURCE / "walter-chibi-idle-v3"
RECORD = SELECTED / "export-record.json"
DIRECTIONS = ["up", "right", "down", "left"]
THRESHOLD = 8
SOURCE_PIXEL_RATIO = 4
FRAME_WIDTH, FRAME_HEIGHT = 48 * SOURCE_PIXEL_RATIO, 64 * SOURCE_PIXEL_RATIO
ANCHOR_X, ANCHOR_Y = 24 * SOURCE_PIXEL_RATIO, 56 * SOURCE_PIXEL_RATIO


def sha(data):
    return hashlib.sha256(data).hexdigest()


def encoded_json(value):
    return (json.dumps(value, indent=2) + "\n").encode()


def clean_alpha(image):
    image.putalpha(image.getchannel("A").point(lambda a: a if a > THRESHOLD else 0))
    return image


def build():
    sources = {}
    path = SELECTED / "atlas.png"
    with Image.open(path) as original:
        assert original.mode == "RGBA" and original.format == "PNG", path
        atlas = original.copy()
    for index, direction in enumerate(DIRECTIONS):
        column, row = index % 2, index // 2
        region = (column * atlas.width // 2, row * atlas.height // 2,
                  (column + 1) * atlas.width // 2, (row + 1) * atlas.height // 2)
        image = atlas.crop(region)
        raw_bounds = image.getchannel("A").getbbox()
        clean_alpha(image)
        box = image.getchannel("A").getbbox()
        assert box and 0 < box[0] < box[2] < image.width and 0 < box[1] < box[3] < image.height
        sources[direction] = (path, image, raw_bounds, box, image.crop(box), region)

    # Preserve cross-facing source scale/anatomy, including narrower profiles.
    # Retain the 48x64 CSS box but prepare 4 source pixels per design pixel.
    # Downscale directly from original art, never enlarge the former 1x PNG.
    scale = min(48 * SOURCE_PIXEL_RATIO / max(v[4].height for v in sources.values()),
                38 * SOURCE_PIXEL_RATIO / max(v[4].width for v in sources.values()))
    assert scale <= 1, "Use source art large enough for the selected pixel ratio"
    sheet = Image.new("RGBA", (FRAME_WIDTH, FRAME_HEIGHT * 4))
    rows = []
    for row, direction in enumerate(DIRECTIONS):
        path, image, raw_bounds, box, crop, region = sources[direction]
        resized_size = (round(crop.width * scale), round(crop.height * scale))
        # Preserve the full antialiased output edge; remove source noise only.
        resized = crop.resize(resized_size, Image.Resampling.LANCZOS)
        resized_box = resized.getchannel("A").getbbox()
        assert resized_box
        resized = resized.crop(resized_box)
        # Register the boot span, rather than the head/profile silhouette.
        # The lower fifth contains the soles in all four selected idle poses.
        foot_box = resized.getchannel("A").crop((0, resized.height * 4 // 5, resized.width, resized.height)).getbbox()
        assert foot_box
        foot_center = (foot_box[0] + foot_box[2]) / 2
        x, y = round(ANCHOR_X - foot_center), ANCHOR_Y - resized.height
        assert abs(x + foot_center - ANCHOR_X) <= 0.5
        assert 0 < x and x + resized.width < FRAME_WIDTH and y > 0
        frame = Image.new("RGBA", (FRAME_WIDTH, FRAME_HEIGHT))
        frame.alpha_composite(resized, (x, y))
        assert frame.getchannel("A").getbbox() == (x, y, x + resized.width, ANCHOR_Y)
        assert sum(a > 0 for a in frame.getchannel("A").getdata()) == sum(a > 0 for a in resized.getchannel("A").getdata()), "Clipped pixels"
        sheet.alpha_composite(frame, (0, row * FRAME_HEIGHT))
        rows.append({
            "direction": direction, "row": row,
            "source": str(path.relative_to(ROOT)), "sourceSha256": sha(path.read_bytes()),
            "atlasSize": list(atlas.size), "sourceRegion": region,
            "sourceSize": list(image.size), "sourceFullAlphaBounds": raw_bounds,
            "sourceBoundsAtAlphaAbove8": box,
            "sourceHeightWidthRatio": crop.height / crop.width,
            "resizedSizeBeforeTrim": resized_size, "resizedBoundsBeforeTrim": resized_box,
            "frameAlphaBounds": frame.getchannel("A").getbbox(),
            "frameAlphaBoundsCss": [value / SOURCE_PIXEL_RATIO for value in frame.getchannel("A").getbbox()],
            "frameHeightWidthRatio": resized.height / resized.width,
            "bootSpanCenterX": x + foot_center,
            "bootSpanCenterXCss": (x + foot_center) / SOURCE_PIXEL_RATIO,
            "footBaselineYExclusive": ANCHOR_Y,
            "footBaselineYExclusiveCss": 56, "framePixelSha256": sha(frame.tobytes()),
        })
    png = PngImagePlugin.PngInfo()
    png.add(b"sRGB", b"\x00")
    buffer = io.BytesIO()
    sheet.save(buffer, format="PNG", pnginfo=png, optimize=True)
    metadata = {
        "assetFormatVersion": 1, "frameWidthPx": 48, "frameHeightPx": 64,
        "sourcePixelRatio": SOURCE_PIXEL_RATIO,
        "anchorPx": {"x": 24, "y": 56}, "directionRows": DIRECTIONS,
        "sheets": {"idle": {"file": "idle.png", "columns": 1, "rows": 4, "frameDurationMs": None}},
    }
    outputs = {OUT / "idle.png": buffer.getvalue(), OUT / "sprite.json": encoded_json(metadata)}
    # Synchronous Rel3c preview catalog; Vite must not import from public/.
    outputs[SELECTED / "preview-metadata.json"] = encoded_json(metadata)
    record = {
        "method": "Direct 4x-density export from original atlas; source alpha <=8 removed before Lanczos, full resampled alpha preserved; shared uniform scale; boot span centered at raster x=96 within 0.5px, bottom y=224; CSS frame/anchor remain 48x64 and 24/56; no stretching, upscaling from 1x, palette quantization or pose synthesis.",
        "alphaThresholdBeforeResize": THRESHOLD, "alphaThresholdAfterResize": 0,
        "sharedScale": scale, "sourcePixelRatio": SOURCE_PIXEL_RATIO,
        "frameBox": [48, 64], "anchor": [24, 56], "rows": rows,
        "rasterFrameBox": [FRAME_WIDTH, FRAME_HEIGHT], "rasterAnchor": [ANCHOR_X, ANCHOR_Y],
        "sourceLayout": "2 columns x 2 rows: up, right / down, left; repacked into one column and four rows",
        "outputs": {str(p.relative_to(ROOT)): sha(data) for p, data in outputs.items()},
        "limits": "Static idle only. Source ratios approximate 1:2; exact camera/reference acceptance and Chrome/Firefox jitter/frame-drop qualification remain pending. Walk and portrait are not delivered.",
    }
    outputs[RECORD] = encoded_json(record)
    return outputs


def main():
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


if __name__ == "__main__":
    main()
