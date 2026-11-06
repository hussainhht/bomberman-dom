#!/usr/bin/env python3
"""Pack generated Gus parade-rest/fidgets and install (requires Pillow).

Mechanical whole-pose crop, alpha cleanup, registration, PNG/WebP packing and
exact right-to-left reflection. No painting, isolated heads or body warping.
"""
import argparse
import importlib.util
import io
import json
from pathlib import Path

from PIL import Image, ImageChops

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "assets/source/players/gus-parade-idle-v2"
OUT = ROOT / "public/assets/review/gus-parade-idle-v2"
TARGET = ROOT / "public/assets/players/gus"
DIRECTIONS = ["up", "right", "down", "left"]
STATES = ["base", "tie", "wipe", "smile"]
CAMERA_REVIEW = ROOT / "public/assets/review/gus-parade-idle-camera-v3"


def module(name, file):
    spec = importlib.util.spec_from_file_location(name, ROOT / "scripts/art" / file)
    assert spec and spec.loader
    result = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(result)
    return result


# Reuse existing mechanical crop/registration utilities without invoking their
# character-specific builders or changing their assets.
crop = module("whole_pose_crop", "export-walter-purity-idle.py")
cap = module("charcoal_crown_registration", "export-jesse-idle-fidgets.py")
pack = crop.pack


def webp(frames, durations):
    buffer = io.BytesIO()
    frames[0].save(buffer, format="WEBP", save_all=True, append_images=frames[1:],
                   duration=durations, loop=0, lossless=True)
    return buffer.getvalue()


def register(frame, reference):
    measured = cap.crown_metrics(frame)
    ratio = reference["upperCrownWidthRaster"] / measured["upperCrownWidthRaster"]
    for step in [0] + [sign * n for n in range(1, 61) for sign in [1, -1]]:
        factor = ratio * (1 + step / 1000)
        resized = frame.resize((round(frame.width * factor), round(frame.height * factor)), Image.Resampling.LANCZOS)
        measured = cap.crown_metrics(resized)
        if measured["upperCrownWidthRaster"] == reference["upperCrownWidthRaster"]: break
    else: raise AssertionError("Cannot register cap width")
    offset = (round(reference["centerXRaster"] - measured["centerXRaster"]), reference["topRaster"] - measured["topRaster"])
    # Preserve all sole pixels until grounding, even when the generated pose
    # extends below the final box before its rigid vertical registration.
    result = Image.new("RGBA", (192, 384))
    result.alpha_composite(resized, offset)
    return result, factor, offset


def build():
    metadata = json.loads((SOURCE / "preview-metadata.json").read_text())
    layouts = json.loads((SOURCE / "layout.json").read_text())
    selection = json.loads((SOURCE / "selection.json").read_text()) if (SOURCE / "selection.json").exists() else {}
    camera_file = SOURCE / "camera-reference.json"
    camera = json.loads(camera_file.read_text()) if camera_file.exists() else None
    neutral_sheet = Image.open(SOURCE / "previous-runtime/idle.png").convert("RGBA")
    outputs, records = {}, {}
    for state in STATES:
        key = "idle" if state == "base" else f"idle-{state}"
        config = metadata["sheets"][key]
        count = config["columns"]
        sheet = Image.new("RGBA", (192 * count, 1024))
        all_frames, state_records = [], []
        for row, direction in enumerate(DIRECTIONS):
            frames, cells = [], []
            if direction == "left":
                frames = [f.transpose(Image.Transpose.FLIP_LEFT_RIGHT) for f in all_frames[1]]
                cells = [{"column": i, "mirroredFrom": "right", "pixelSha256": pack.sha(f.tobytes())} for i, f in enumerate(frames)]
            else:
                choice = selection.get(f"{state}-{direction}", {})
                neutral = neutral_sheet.crop((0, row * 256, 192, (row + 1) * 256))
                reference = camera["directions"].get(direction, cap.crown_metrics(neutral)) if camera else cap.crown_metrics(neutral)
                sole_bottom = neutral.getchannel("A").getbbox()[3]
                for column in range(count):
                    override = choice.get("overrides", {}).get(str(column), {})
                    path = SOURCE / override.get("file", choice.get("file", f"{state}-{direction}.png"))
                    atlas = Image.open(path).convert("RGBA")
                    grid = override.get("grid", choice.get("grid", layouts[state]))
                    source_index = override.get("cell", column)
                    region = tuple(override.get("region", crop.source_region(atlas, grid, source_index)))
                    cell = atlas.crop(region)
                    alpha = cell.getchannel("A")
                    points = {(x, y) for y in range(cell.height) for x in range(cell.width) if alpha.getpixel((x, y)) >= 64}
                    body = crop.largest_component(points)
                    trim = (max(0, body[0] - 4), max(0, body[1] - 4), min(cell.width, body[2] + 4), min(cell.height, body[3] + 4))
                    part = cell.crop(trim)
                    part.putalpha(part.getchannel("A").point(lambda a: a if a > 8 else 0))
                    bounds = part.getchannel("A").getbbox()
                    assert bounds
                    part = part.crop(bounds)
                    scale = min(184 / part.height, 164 / part.width)
                    sprite = part.resize((round(part.width * scale), round(part.height * scale)), Image.Resampling.LANCZOS)
                    frame = Image.new("RGBA", (192, 256))
                    frame.alpha_composite(sprite, ((192 - sprite.width) // 2, 40))
                    frame, factor, offset = register(frame, reference)
                    before_ground = frame.getchannel("A").getbbox()
                    assert before_ground and 0 < before_ground[0] < before_ground[2] < 192 and 0 < before_ground[1] < before_ground[3] < 384, (state, direction, column, before_ground)
                    dy = sole_bottom - before_ground[3]
                    grounded = Image.new("RGBA", (192, 256))
                    grounded.alpha_composite(frame, (0, dy))
                    frame = grounded
                    final = frame.getchannel("A").getbbox()
                    assert final and 0 < final[0] < final[2] < 192 and 0 < final[1] < final[3] == sole_bottom < 256
                    crown = cap.crown_metrics(frame)
                    assert crown["upperCrownWidthRaster"] == reference["upperCrownWidthRaster"]
                    cells.append({"source": str(path.relative_to(ROOT)), "sourceSha256": pack.sha(path.read_bytes()),
                                  "sourceGrid": grid, "sourceCell": source_index, "sourceRegion": region,
                                  "componentBounds": body, "extractionTrim": trim, "alphaBounds": bounds,
                                  "initialScale": scale, "uniformCapScale": factor, "translation": offset,
                                  "groundTranslationRaster": [0, dy], "cap": crown, "rasterBounds": final,
                                  "pixelSha256": pack.sha(frame.tobytes())})
                    frames.append(frame)
            for i, frame in enumerate(frames): sheet.paste(frame, (192 * i, 256 * row))
            outputs[OUT / f"{state}-{direction}.webp"] = webp(frames, config["frameDurationsMs"])
            all_frames.append(frames)
            state_records.append({"direction": direction, "frames": cells})
        outputs[TARGET / config["file"]] = pack.encode(sheet)
        outputs[OUT / config["file"]] = outputs[TARGET / config["file"]]
        outputs[OUT / f"{state}-contact.png"] = pack.encode(sheet)
        overview = []
        for i in range(count):
            frame = Image.new("RGBA", (768, 256))
            for row in range(4): frame.paste(all_frames[row][i], (192 * row, 0))
            overview.append(frame)
        outputs[OUT / f"{state}-preview.webp"] = webp(overview, config["frameDurationsMs"])
        if camera:
            outputs[CAMERA_REVIEW / f"{state}-preview.webp"] = outputs[OUT / f"{state}-preview.webp"]
        records[state] = state_records
    outputs[TARGET / "sprite.json"] = pack.json_bytes(metadata)
    outputs[OUT / "sprite.json"] = outputs[TARGET / "sprite.json"]
    if camera:
        outputs[CAMERA_REVIEW / "sprite.json"] = outputs[TARGET / "sprite.json"]
        before = Image.open(SOURCE / "camera-match-v3/previous-runtime/idle.png").convert("RGBA")
        after = Image.open(io.BytesIO(outputs[TARGET / "idle.png"])).convert("RGBA")
        comparison = Image.new("RGBA", (768, 512))
        for row in range(4):
            comparison.paste(before.crop((0, row * 256, 192, (row + 1) * 256)), (192 * row, 0))
            comparison.paste(after.crop((0, row * 256, 192, (row + 1) * 256)), (192 * row, 256))
        outputs[CAMERA_REVIEW / "camera-comparison.png"] = pack.encode(comparison)
    preserved = {}
    for file in ["walk.png", "portrait.png"]:
        assert (TARGET / file).read_bytes() == (SOURCE / "previous-runtime" / file).read_bytes()
        preserved[file] = pack.sha((TARGET / file).read_bytes())
    record = {"recordedDate": "2026-10-31", "states": records, "directionRows": DIRECTIONS,
              "method": "Generated whole poses, clear source gutters/component bounding-box extraction, alpha<=8 cleanup, Lanczos whole-pose charcoal cap-width registration to prior Gus and rigid sole registration. Cap measurement excludes skin/shirt/cloth and never recolors output. Left exactly mirrors final right. No painting, isolated heads or warped bodies.",
              "preserved": preserved, "outputs": {str(p.relative_to(ROOT)): pack.sha(data) for p, data in outputs.items()},
              "limits": "Cap-width and pixel/timing checks do not prove identical head pixels, anatomy or native motion/performance acceptance."}
    if camera:
        record["cameraCorrection"] = {"reference": camera, "referenceSha256": pack.sha(camera_file.read_bytes()),
                                      "scope": "Regenerated up/down projection to match preserved side camera; right/left row pixels and all animation metadata retained.",
                                      "comparisonRows": ["before", "after"], "comparisonColumns": DIRECTIONS}
    outputs[SOURCE / "export-record.json"] = pack.json_bytes(record)
    return outputs


def verify():
    metadata = json.loads((TARGET / "sprite.json").read_text())
    neutral = Image.open(SOURCE / "previous-runtime/idle.png").convert("RGBA")
    camera_file = SOURCE / "camera-reference.json"
    camera = json.loads(camera_file.read_text()) if camera_file.exists() else None
    raster_cells = decoded = samples = 0
    def visible(image):
        r, g, b, a = image.split()
        mask = a.point(lambda alpha: 255 if alpha else 0)
        return Image.merge("RGBA", (*[ImageChops.multiply(c, mask) for c in (r, g, b)], a)).tobytes()
    for state in STATES:
        config = metadata["sheets"]["idle" if state == "base" else f"idle-{state}"]
        count, durations = config["columns"], config["frameDurationsMs"]
        sheet = Image.open(TARGET / config["file"]).convert("RGBA")
        assert sheet.size == (192 * count, 1024)
        if camera:
            old = Image.open(SOURCE / "camera-match-v3/previous-runtime" / config["file"]).convert("RGBA")
            for side in [1, 3]:
                box = (0, side * 256, sheet.width, (side + 1) * 256)
                assert sheet.crop(box).tobytes() == old.crop(box).tobytes(), (state, "Side row changed", side)
            for corrected in [0, 2]:
                box = (0, corrected * 256, sheet.width, (corrected + 1) * 256)
                assert sheet.crop(box).tobytes() != old.crop(box).tobytes(), (state, "Up/down row not replaced", corrected)
        rows = [[sheet.crop((i * 192, row * 256, (i + 1) * 192, (row + 1) * 256)) for i in range(count)] for row in range(4)]
        for row, frames in enumerate(rows):
            target = neutral.crop((0, row * 256, 192, (row + 1) * 256)) if row != 3 else neutral.crop((0, 256, 192, 512)).transpose(Image.Transpose.FLIP_LEFT_RIGHT)
            expected_width = camera["directions"].get(DIRECTIONS[row], cap.crown_metrics(target))["upperCrownWidthRaster"] if camera else cap.crown_metrics(target)["upperCrownWidthRaster"]
            assert all(cap.crown_metrics(f)["upperCrownWidthRaster"] == expected_width for f in frames)
            for i, frame in enumerate(frames):
                b = frame.getchannel("A").getbbox()
                assert b and 0 < b[0] < b[2] < 192 and 0 < b[1] < b[3] == target.getchannel("A").getbbox()[3] < 256
                assert any(0 < a < 255 for a in frame.getchannel("A").getdata())
                if row == 3: assert frame.tobytes() == rows[1][i].transpose(Image.Transpose.FLIP_LEFT_RIGHT).tobytes()
                raster_cells += 1
        streams = {direction: rows[row] for row, direction in enumerate(DIRECTIONS)}
        overview = []
        for i in range(count):
            frame = Image.new("RGBA", (768, 256))
            for row in range(4): frame.paste(rows[row][i], (192 * row, 0))
            overview.append(frame)
        streams["preview"] = overview
        for name, expected in streams.items():
            with Image.open(OUT / f"{state}-{name}.webp") as animation:
                actual, ends, end = [], [], 0
                for i in range(animation.n_frames):
                    animation.seek(i); actual.append(visible(animation.convert("RGBA")))
                    end += animation.info["duration"]; ends.append(end); decoded += 1
                assert end == sum(durations)
                time = 0
                for i, frame in enumerate(expected):
                    encoded = next(j for j, end in enumerate(ends) if time < end)
                    assert actual[encoded] == visible(frame), (state, name, i)
                    time += durations[i]; assert time <= ends[encoded]
                    samples += 1
    if camera:
        assert (TARGET / "sprite.json").read_bytes() == (SOURCE / "camera-match-v3/previous-runtime/sprite.json").read_bytes()
    return {"rasterCells": raster_cells, "mirroredCells": raster_cells // 4,
            "decodedWebpFrames": decoded, "verifiedTimelineSamples": samples,
            **({"preservedSideRows": 8, "replacedUpDownRows": 8, "metadataUnchanged": True} if camera else {})}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    outputs = build()
    for path, data in outputs.items():
        if args.check: assert path.read_bytes() == data, f"Stale export: {path}"
        else:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)
    print(json.dumps(verify()))
    print(f"{'Checked' if args.check else 'Installed'} {len(outputs)} Gus parade-rest artifacts.")
