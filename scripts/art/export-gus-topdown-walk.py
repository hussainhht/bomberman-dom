#!/usr/bin/env python3
"""Mechanically pack generated elevated Gus walks; Pillow is required.

Only alpha cleanup, crop, uniform whole-pose resampling and crown registration,
plus exact per-frame reflection when explicitly selected. No drawing, head
compositing or synthetic poses.
"""
import argparse
import hashlib
import importlib.util
import io
import json
from pathlib import Path

from PIL import Image, PngImagePlugin

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "assets/source/players/gus-topdown-walk-v1"
OUT = ROOT / "public/assets/review/gus-topdown-walk-v1"
DIRECTIONS = ["up", "right", "down", "left"]
WIDTH, HEIGHT, BAND = 192, 256, 32
FRAME_DURATION = 120
POSES = ["contact_a", "weight_a", "passing_to_b", "contact_b",
         "weight_b", "passing_to_a"]
spec = importlib.util.spec_from_file_location("walter_crown_registration", ROOT / "scripts/art/export-walter-walk-v2.py")
assert spec and spec.loader
registration = importlib.util.module_from_spec(spec)
spec.loader.exec_module(registration)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def json_bytes(value):
    return (json.dumps(value, indent=2) + "\n").encode()


def encode(image, following=None, frame_duration=FRAME_DURATION):
    buffer = io.BytesIO()
    if following is None:
        info = PngImagePlugin.PngInfo()
        info.add(b"sRGB", b"\x00")
        image.save(buffer, format="PNG", pnginfo=info, optimize=True)
    else:
        image.save(buffer, format="WEBP", save_all=True, append_images=following,
                   duration=frame_duration, loop=0, lossless=True)
    return buffer.getvalue()


def build():
    selections = json.loads((SOURCE / "selection.json").read_text())
    has_side_review = SOURCE.name in {"gus-topdown-walk-v2", "gus-topdown-walk-v3"}
    sheet = Image.new("RGBA", (WIDTH * 6, HEIGHT * 4))
    outputs, records, all_frames = {}, [], []
    for row, direction in enumerate(DIRECTIONS):
        choice = selections[direction]
        if "mirrorOf" in choice:
            source_index = DIRECTIONS.index(choice["mirrorOf"])
            assert source_index < len(all_frames), "Mirror source must be prepared first"
            source_frames, source_record = all_frames[source_index], records[source_index]
            frames = [frame.transpose(Image.Transpose.FLIP_LEFT_RIGHT) for frame in source_frames]
            cells = []
            for column, (frame, source_cell) in enumerate(zip(frames, source_record["frames"])):
                crown = registration.crown_metrics(frame, BAND)
                bounds = frame.getchannel("A").getbbox()
                assert bounds and 0 < bounds[0] < bounds[2] < WIDTH and 0 < bounds[1] < bounds[3] < HEIGHT
                assert crown["topRaster"] == 40 and abs(crown["centerXRaster"] - 96) <= .5
                cells.append({**source_cell, "crown": crown, "rasterBounds": bounds,
                              "pixelSha256": sha(frame.tobytes()),
                              "mirroredFrom": {"direction": choice["mirrorOf"], "column": column,
                                               "pixelSha256": source_cell["pixelSha256"]},
                              "sourceTransform": "Horizontal reflection of the final registered frame; time order retained."})
                sheet.alpha_composite(frame, (WIDTH * column, HEIGHT * row))
            assert len({cell["pixelSha256"] for cell in cells}) == 6
            assert len({cell["crown"]["upperCrownWidthRaster"] for cell in cells}) == 1
            outputs[OUT / f"{direction}.webp"] = encode(frames[0], frames[1:])
            outputs[OUT / f"{direction}-mirrored.webp"] = outputs[OUT / f"{direction}.webp"]
            records.append({"direction": direction, "mirrorOf": choice["mirrorOf"],
                            "baseScale": source_record["baseScale"], "crownReference": cells[0]["crown"], "frames": cells})
            all_frames.append(frames)
            continue
        parts, cells = [], []
        for index in choice["cells"]:
            override = choice.get("overrides", {}).get(str(index), {})
            file = override.get("file", choice["file"])
            path = (SOURCE / file).resolve()
            with Image.open(path) as original:
                assert original.mode == "RGBA" and original.format == "PNG", path
                atlas = original.copy()
            columns, rows = override.get("grid", choice.get("grid", [3, 2]))
            source_cell = override.get("cell", index)
            assert 0 <= source_cell < columns * rows
            x, y = source_cell % columns, source_cell // columns
            region = (x * atlas.width // columns, y * atlas.height // rows,
                      (x + 1) * atlas.width // columns, (y + 1) * atlas.height // rows)
            if "regions" in choice:
                region = tuple(choice["regions"][index])
            cell = atlas.crop(region)
            cell.putalpha(cell.getchannel("A").point(lambda a: a if a > 8 else 0))
            bounds = cell.getchannel("A").getbbox()
            assert bounds and 0 < bounds[0] < bounds[2] < cell.width and 0 < bounds[1] < bounds[3] < cell.height, (direction, index, bounds, cell.size)
            parts.append(cell.crop(bounds))
            cells.append({"source": str(path.relative_to(ROOT)), "sourceSha256": sha(path.read_bytes()),
                          "sourceSize": atlas.size, "sourceCell": source_cell, "sourceGrid": [columns, rows], "sourceRegion": region,
                          "sourceBoundsAbove8": bounds})
        assert len(parts) == 6
        # Shared initial scale; do not fit individual frames to moving boots.
        base_scale = min(184 / max(p.height for p in parts), 168 / max(p.width for p in parts))
        frames, reference = [], None
        for column, (part, cell) in enumerate(zip(parts, cells)):
            sprite = part.resize((round(part.width * base_scale), round(part.height * base_scale)), Image.Resampling.LANCZOS)
            frame = Image.new("RGBA", (WIDTH, HEIGHT))
            frame.alpha_composite(sprite, ((WIDTH - sprite.width) // 2, 40))
            source_crown = registration.crown_metrics(frame, BAND)
            if reference is None:
                reference = {**source_crown, "centerXRaster": 96, "topRaster": 40}
            frame, factor, offset = registration.register_head(frame, reference, BAND)
            assert .95 <= factor <= 1.05, (direction, column, "Excessive source size drift", factor)
            crown = registration.crown_metrics(frame, BAND)
            assert crown["upperCrownWidthRaster"] == reference["upperCrownWidthRaster"]
            assert crown["topRaster"] == reference["topRaster"]
            assert abs(crown["centerXRaster"] - 96) <= .5
            bounds = frame.getchannel("A").getbbox()
            assert bounds and 0 < bounds[0] < bounds[2] < WIDTH and 0 < bounds[1] < bounds[3] < HEIGHT, (direction, column, bounds)
            assert any(0 < a < 255 for a in frame.getchannel("A").getdata())
            cell.update({"column": column, "intendedPose": POSES[column], "sourceCrown": source_crown,
                         "crown": crown, "uniformCrownScale": factor, "offsetRaster": offset,
                         "rasterBounds": bounds, "pixelSha256": sha(frame.tobytes())})
            frames.append(frame)
            sheet.alpha_composite(frame, (WIDTH * column, HEIGHT * row))
        assert len({cell["pixelSha256"] for cell in cells}) == 6, (direction, "Repeated pixel cells")
        outputs[OUT / f"{direction}.webp"] = encode(frames[0], frames[1:])
        records.append({"direction": direction, "baseScale": base_scale, "crownReference": reference, "frames": cells})
        all_frames.append(frames)
    preview = []
    for column in range(6):
        frame = Image.new("RGBA", (WIDTH * 2, HEIGHT * 2))
        for row in range(4):
            frame.alpha_composite(all_frames[row][column], ((row % 2) * WIDTH, (row // 2) * HEIGHT))
        preview.append(frame)
    outputs[OUT / "preview.webp"] = encode(preview[0], preview[1:])
    if has_side_review:
        sides, slow_sides = [], []
        side_sheet = Image.new("RGBA", (WIDTH * 6, HEIGHT * 2))
        for column in range(6):
            frame = Image.new("RGBA", (WIDTH * 2, HEIGHT))
            for panel, row in enumerate([3, 1]):
                frame.alpha_composite(all_frames[row][column], (WIDTH * panel, 0))
                side_sheet.alpha_composite(all_frames[row][column], (WIDTH * column, HEIGHT * panel))
            sides.append(frame)
            # Opaque review matte makes each frame unambiguous even in viewers
            # that mishandle transparency. Runtime artwork stays transparent.
            matte = Image.new("RGBA", frame.size, (75, 80, 86, 255))
            matte.alpha_composite(frame)
            slow_sides.append(matte)
        outputs[OUT / "side-preview.webp"] = encode(sides[0], sides[1:])
        outputs[OUT / "side-slow.webp"] = encode(slow_sides[0], slow_sides[1:], 360)
        outputs[OUT / "side-frames.png"] = encode(side_sheet)
    outputs[OUT / "walk.png"] = encode(sheet)
    metadata = {"assetFormatVersion": 1, "frameWidthPx": 48, "frameHeightPx": 64,
                "sourcePixelRatio": 4, "anchorPx": {"x": 24, "y": 56}, "directionRows": DIRECTIONS,
                "sheets": {"walk": {"file": "walk.png", "columns": 6, "rows": 4, "frameDurationMs": FRAME_DURATION}}}
    outputs[OUT / "sprite.json"] = json_bytes(metadata)
    record = {"method": "Independently generated directional atlases/half-cycle strips, selected whole-body cells; alpha <=8 cleanup, shared initial scale per facing, Lanczos resampling and uniform whole-pose crown width/top/center registration. No head compositing, body warping, mirrors or synthesized poses.",
              "frameBoxCss": [48, 64], "frameBoxRaster": [WIDTH, HEIGHT], "sourcePixelRatio": 4,
              "anchorCss": [24, 56], "directionRows": DIRECTIONS, "crownBandHeightRaster": BAND,
              "frameDurationMs": FRAME_DURATION, "cycleDurationMs": FRAME_DURATION * 6,
              "rows": records, "outputs": {str(p.relative_to(ROOT)): sha(data) for p, data in outputs.items()},
              "limits": "Crown registration and distinct pixel cells do not prove identical head pixels, correct anatomical phases, natural foot contact or a smooth last-to-first loop. Native motion, cross-facing/idle proportions, game/replay integration and browser/performance acceptance remain pending."}
    if has_side_review:
        record["sideReview"] = {"panelOrder": ["left", "right"], "normalFrameDurationMs": 120,
                               "slowFrameDurationMs": 360, "slowBackground": [75, 80, 86, 255],
                               "contactSheetRows": ["left", "right"], "contactSheetColumns": 6}
    if any("mirrorOf" in choice for choice in selections.values()):
        record["method"] = "Generate/prepare non-mirrored rows using the original crop/shared scale/Lanczos/crown registration method; explicitly selected mirror rows are exact horizontal reflections of final source frames, preserving chronological order and alpha. No additional resizing, drawing, head compositing or synthetic poses."
    outputs[SOURCE / "export-record.json"] = json_bytes(record)
    return outputs


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    parser.add_argument("--revision", type=int, choices=[1, 2, 3], default=1,
                        help="Select the versioned source/export package (default: 1).")
    args = parser.parse_args()
    SOURCE = ROOT / f"assets/source/players/gus-topdown-walk-v{args.revision}"
    OUT = ROOT / f"public/assets/review/gus-topdown-walk-v{args.revision}"
    for path, data in build().items():
        if args.check:
            assert path.read_bytes() == data, f"Stale export: {path}"
        else:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)
        print(f"{sha(data)}  {path.relative_to(ROOT)}")
