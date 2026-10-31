#!/usr/bin/env python3
"""Pack generated Gus napkin/glasses idle art and lossless motion previews.

Requires Pillow. Mechanical crop/resampling/registration only; no drawing,
head/foot compositing, body warping or fabricated/mirrored poses.
"""
import argparse
import hashlib
import importlib.util
import io
import json
from pathlib import Path

from PIL import Image, PngImagePlugin

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "assets/source/players/gus-napkin-idle-v1"
OUT = ROOT / "public/assets/review/gus-napkin-idle-v1"
DIRECTIONS = ["up", "right", "down", "left"]
WIDTH, HEIGHT = 192, 256
# Measure the unobscured upper crown, above the glasses-adjusting fingers.
BAND = 32
DURATIONS = [2200, 300, 500, 500, 350, 250, 350, 350]
POSES = ["rest", "napkin_out", "wipe_fingertips", "fold_square", "tuck_away",
         "hand_to_glasses", "adjust_glasses", "lower_hand"]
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
                   duration=DURATIONS, loop=0, lossless=True, minimize_size=False)
    else:
        info = PngImagePlugin.PngInfo()
        info.add(b"sRGB", b"\x00")
        image.save(buffer, format="PNG", pnginfo=info, optimize=True)
    return buffer.getvalue()


def planted_registration(frame, density=1):
    # Align the generated soles using a rigid translation, never a body-height
    # fit or neutral-foot overlay. The hand prop never reaches this lower band.
    alpha = frame.getchannel("A")
    body_bounds = alpha.getbbox()
    assert body_bounds
    bottom = body_bounds[3]
    lower = alpha.crop((0, bottom - 24 * density, frame.width, bottom)).getbbox()
    assert lower
    center = (lower[0] + lower[2]) / 2
    offset = (round(96 * density - center), 224 * density - bottom)
    registered = Image.new("RGBA", (WIDTH * density, HEIGHT * density))
    registered.alpha_composite(frame, offset)
    boots = registered.getchannel("A").crop((0, 200 * density, WIDTH * density, 224 * density)).getbbox()
    assert boots and boots[3] + 200 * density == 224 * density
    assert abs((boots[0] + boots[2]) / 2 - 96 * density) <= .5
    return registered, offset, boots


def build():
    selections = json.loads((SOURCE / "selection.json").read_text())
    outputs, rows, all_frames = {}, [], []
    sheet = Image.new("RGBA", (WIDTH * 8, HEIGHT * 4))
    for row, direction in enumerate(DIRECTIONS):
        choice = selections[direction]
        path = SOURCE / choice["file"]
        with Image.open(path) as original:
            assert original.mode == "RGBA" and original.format == "PNG"
            atlas = original.copy()
        parts, records = [], []
        for index in choice["cells"]:
            frame_path = SOURCE / choice.get("overrides", {}).get(str(index), {}).get("file", choice["file"])
            frame_atlas = atlas
            if frame_path != path:
                with Image.open(frame_path) as correction:
                    assert correction.mode == "RGBA" and correction.format == "PNG" and correction.size == atlas.size
                    frame_atlas = correction.copy()
            x, y = index % 4, index // 4
            region = (x * frame_atlas.width // 4, y * frame_atlas.height // 2,
                      (x + 1) * frame_atlas.width // 4, (y + 1) * frame_atlas.height // 2)
            if "regions" in choice:
                region = tuple(choice["regions"][index])
            cell = frame_atlas.crop(region)
            cell.putalpha(cell.getchannel("A").point(lambda a: a if a > 8 else 0))
            bounds = cell.getchannel("A").getbbox()
            assert bounds and 0 < bounds[0] < bounds[2] < cell.width and 0 < bounds[1] < bounds[3] < cell.height, (direction, index, bounds, cell.size)
            parts.append(cell.crop(bounds))
            records.append({"source": str(frame_path.relative_to(ROOT)), "sourceSha256": sha(frame_path.read_bytes()),
                            "sourceCell": index, "sourceRegion": region, "sourceBoundsAbove8": bounds})
        assert len(parts) == 8
        # Shared neutral scale, with explicitly recorded tiny uniform corrections
        # where new camera variants need crown registration. Never warp a body
        # or resize/paste an isolated head. Crown AND planted-foot checks apply.
        base_scale = min(184 / parts[0].height, 168 / max(p.width for p in parts))
        frames, hero_frames, reference = [], [], None
        for column, (part, record) in enumerate(zip(parts, records)):
            pose_factor = choice.get("scaleAdjustments", {}).get(str(column), 1)
            assert .98 <= pose_factor <= 1.02, (direction, column, pose_factor)
            pose_scale = base_scale * pose_factor
            sprite = part.resize((round(part.width * pose_scale), round(part.height * pose_scale)), Image.Resampling.LANCZOS)
            frame = Image.new("RGBA", (WIDTH, HEIGHT))
            frame.alpha_composite(sprite, ((WIDTH - sprite.width) // 2, 40))
            source_crown = registration.crown_metrics(frame, BAND)
            # Sole translation must also leave crown top within two pixels;
            # scale corrections cannot trade head stability for body bobbing.
            frame, feet_offset, boots = planted_registration(frame)
            crown = registration.crown_metrics(frame, BAND)
            if reference is None:
                reference = crown
            bounds = frame.getchannel("A").getbbox()
            assert bounds and 0 < bounds[0] < bounds[2] < WIDTH and 0 < bounds[1] < bounds[3] < HEIGHT, (direction, column, bounds)
            assert any(0 < a < 255 for a in frame.getchannel("A").getdata())
            record.update({"column": column, "pose": POSES[column], "durationMs": DURATIONS[column],
                           "poseScaleFactor": pose_factor,
                           "sourceCrown": source_crown, "crown": crown,
                           "feetRegistrationOffsetRaster": feet_offset,
                           "bootBandBounds": boots, "rasterBounds": bounds, "pixelSha256": sha(frame.tobytes())})
            sheet.alpha_composite(frame, (WIDTH * column, HEIGHT * row))
            frames.append(frame)
            if direction == "down":
                # Prepare the enlarged review directly from original art.
                hero_sprite = part.resize((round(part.width * pose_scale * 2), round(part.height * pose_scale * 2)), Image.Resampling.LANCZOS)
                hero = Image.new("RGBA", (WIDTH * 2, HEIGHT * 2))
                hero.alpha_composite(hero_sprite, ((WIDTH * 2 - hero_sprite.width) // 2, 80))
                hero, _, _ = planted_registration(hero, 2)
                hero_frames.append(hero)
        tops = [r["crown"]["topRaster"] for r in records]
        widths = [r["crown"]["upperCrownWidthRaster"] for r in records]
        assert max(widths) - min(widths) <= 1, (direction, "Head width drift", widths)
        assert max(tops) - min(tops) <= 2, (direction, "Head position drift", tops)
        assert len({r["pixelSha256"] for r in records}) == 8
        outputs[OUT / f"{direction}.webp"] = encode(frames[0], frames[1:])
        outputs[OUT / f"{direction}-neutral.png"] = encode(frames[0])
        if hero_frames:
            outputs[OUT / "down-large.webp"] = encode(hero_frames[0], hero_frames[1:])
        rows.append({"direction": direction, "source": str(path.relative_to(ROOT)),
                     "sourceSize": atlas.size, "sourceSha256": sha(path.read_bytes()),
                     "baseScale": base_scale, "crownReference": reference, "frames": records})
        all_frames.append(frames)
    overview = []
    for column in range(8):
        frame = Image.new("RGBA", (WIDTH * 2, HEIGHT * 2))
        for row in range(4):
            frame.alpha_composite(all_frames[row][column], ((row % 2) * WIDTH, (row // 2) * HEIGHT))
        overview.append(frame)
    outputs[OUT / "preview.webp"] = encode(overview[0], overview[1:])
    outputs[OUT / "idle.png"] = encode(sheet)
    metadata = {"assetFormatVersion": 1, "frameWidthPx": 48, "frameHeightPx": 64,
                "sourcePixelRatio": 4, "anchorPx": {"x": 24, "y": 56}, "directionRows": DIRECTIONS,
                "sheets": {"idle": {"file": "idle.png", "columns": 8, "rows": 4,
                                    "frameDurationMs": None, "frameDurationsMs": DURATIONS}}}
    outputs[OUT / "sprite.json"] = json_bytes(metadata)
    outputs[SOURCE / "preview-metadata.json"] = json_bytes(metadata)
    record = {"method": "Eight generated poses per facing, 4x2 source grid; conservative alpha <=8 cleanup, neutral-based shared scale with explicit bounded uniform whole-pose scale adjustments where recorded, then rigid sole-center/baseline translation. Unobscured upper-crown width checked within one raster pixel and crown top within two. Lanczos with resampled alpha; no head/feet compositing, body warping, mirrored or synthetic poses.",
              "frameBoxCss": [48, 64], "frameBoxRaster": [WIDTH, HEIGHT], "sourcePixelRatio": 4,
              "anchorCss": [24, 56], "crownBandHeightRaster": BAND,
              "frameDurationsMs": DURATIONS, "cycleDurationMs": sum(DURATIONS), "poseOrder": POSES,
              "rows": rows, "outputs": {str(p.relative_to(ROOT)): sha(data) for p, data in outputs.items()},
              "limits": "Head-width/sole-anchor metrics do not prove identical head/boot pixels, anatomical hand action or final motion quality. Native loop, prop visibility, cross-facing proportions, game/replay integration and browser/performance acceptance remain pending."}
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
