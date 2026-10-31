#!/usr/bin/env python3
"""Pack generated Jesse idle poses, mirror left, and install (requires Pillow).

Mechanical alpha cleanup/cropping/whole-pose resampling only. No drawing,
isolated-head compositing, new animation driver or gameplay displacement.
"""
import argparse
import importlib.util
import io
import json
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "assets/source/players/jesse-idle-fidgets-v1"
OUT = ROOT / "public/assets/review/jesse-idle-fidgets-v1"
TARGET = ROOT / "public/assets/players/jesse"
DIRECTIONS = ["up", "right", "down", "left"]
STATES = ["base", "beanie", "yo", "phone"]
BAND = 64
spec = importlib.util.spec_from_file_location("gus_pack", ROOT / "scripts/art/export-gus-topdown-walk.py")
assert spec and spec.loader
pack = importlib.util.module_from_spec(spec)
spec.loader.exec_module(pack)


def crown_metrics(frame):
    """Measure the largest charcoal cap region, excluding skin/red sleeves.

    Measurement only: no image pixels are recolored or masked in the export.
    The opaque contour's upper band alone includes the raised beanie-tug hand.
    """
    alpha = frame.getchannel("A").point(lambda a: 255 if a >= 180 else 0)
    top = alpha.getbbox()[1]
    pixels = frame.load()
    candidates = {(x, y) for y in range(top, min(top + BAND, frame.height)) for x in range(frame.width)
                  if pixels[x, y][3] >= 180 and 12 <= min(pixels[x, y][:3])
                  and max(pixels[x, y][:3]) < 150 and max(pixels[x, y][:3]) - min(pixels[x, y][:3]) < 30}
    largest = []
    while candidates:
        first = candidates.pop()
        component, pending = [first], [first]
        while pending:
            x, y = pending.pop()
            for adjacent in [(x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)]:
                if adjacent in candidates:
                    candidates.remove(adjacent); component.append(adjacent); pending.append(adjacent)
        if len(component) > len(largest): largest = component
    assert len(largest) > 100, "Missing charcoal beanie region"
    xs, ys = zip(*largest)
    return {"topRaster": top, "upperCrownWidthRaster": max(xs) - min(xs) + 1,
            "centerXRaster": (min(xs) + max(xs) + 1) / 2}


def register(frame, reference):
    crown = crown_metrics(frame)
    ratio = reference["upperCrownWidthRaster"] / crown["upperCrownWidthRaster"]
    for step in [0] + [sign * n for n in range(1, 41) for sign in [1, -1]]:
        factor = ratio * (1 + step / 1000)
        resized = frame.resize((round(frame.width * factor), round(frame.height * factor)), Image.Resampling.LANCZOS)
        measured = crown_metrics(resized)
        if measured["upperCrownWidthRaster"] == reference["upperCrownWidthRaster"]: break
    else: raise AssertionError("Cannot register cap width")
    offset = (round(reference["centerXRaster"] - measured["centerXRaster"]), reference["topRaster"] - measured["topRaster"])
    result = Image.new("RGBA", (192, 256))
    result.alpha_composite(resized, offset)
    return result, factor, offset


def webp(frames, durations):
    buffer = io.BytesIO()
    frames[0].save(buffer, format="WEBP", save_all=True, append_images=frames[1:],
                   duration=durations, loop=0, lossless=True)
    return buffer.getvalue()


def build():
    metadata = json.loads((SOURCE / "preview-metadata.json").read_text())
    walk_sheet = Image.open(TARGET / "walk.png").convert("RGBA")
    selection = json.loads((SOURCE / "selection.json").read_text()) if (SOURCE / "selection.json").exists() else {}
    outputs, records = {}, {}
    for state in STATES:
        key = "idle" if state == "base" else f"idle-{state}"
        config = metadata["sheets"][key]
        count = config["columns"]
        sheet = Image.new("RGBA", (192 * count, 1024))
        contact = Image.new("RGBA", sheet.size)
        rows, state_record = [], []
        for row, direction in enumerate(DIRECTIONS):
            frames, cells = [], []
            if direction == "left":
                frames = [f.transpose(Image.Transpose.FLIP_LEFT_RIGHT) for f in rows[1]]
                cells = [{"mirroredFrom": "right", "column": i, "pixelSha256": pack.sha(f.tobytes())}
                         for i, f in enumerate(frames)]
            else:
                choice = selection.get(f"{state}-{direction}", {})
                source = SOURCE / choice.get("file", f"{state}-{direction}.png")
                atlas = Image.open(source).convert("RGBA")
                columns = count // 2
                reference = {**crown_metrics(walk_sheet.crop((0, row * 256, 192, (row + 1) * 256))),
                             "topRaster": 40, "centerXRaster": 96}
                for index in range(count):
                    override = choice.get("overrides", {}).get(str(index), {})
                    selected_source = SOURCE / override.get("file", source.name)
                    selected_atlas = Image.open(selected_source).convert("RGBA") if override else atlas
                    selected_columns, selected_rows = override.get("grid", [columns, 2])
                    selected_index = override.get("cell", index)
                    region = choice.get("regions", {}).get(str(index), [
                        selected_index % selected_columns * selected_atlas.width // selected_columns,
                        selected_index // selected_columns * selected_atlas.height // selected_rows,
                        (selected_index % selected_columns + 1) * selected_atlas.width // selected_columns,
                        (selected_index // selected_columns + 1) * selected_atlas.height // selected_rows])
                    cell = selected_atlas.crop(region)
                    cell.putalpha(cell.getchannel("A").point(lambda a: a if a > 8 else 0))
                    bounds = cell.getchannel("A").getbbox()
                    assert bounds and 0 < bounds[0] < bounds[2] < cell.width and 0 < bounds[1] < bounds[3] < cell.height, (state, direction, index, bounds, cell.size)
                    part = cell.crop(bounds)
                    scale = min(184 / part.height, 168 / part.width)
                    sprite = part.resize((round(part.width * scale), round(part.height * scale)), Image.Resampling.LANCZOS)
                    frame = Image.new("RGBA", (192, 256))
                    frame.alpha_composite(sprite, ((192 - sprite.width) // 2, 40))
                    try:
                        frame, factor, offset = register(frame, reference)
                    except AssertionError as error:
                        raise AssertionError((state, direction, index, reference, crown_metrics(frame))) from error
                    final = frame.getchannel("A").getbbox()
                    assert final and 0 < final[0] < final[2] < 192 and 0 < final[1] < final[3] < 256, (state, direction, index, final)
                    crown = crown_metrics(frame)
                    assert crown["upperCrownWidthRaster"] == reference["upperCrownWidthRaster"]
                    cells.append({"source": str(selected_source.relative_to(ROOT)), "sourceSha256": pack.sha(selected_source.read_bytes()),
                                  "sourceRegion": region, "sourceBounds": bounds, "initialScale": scale,
                                  "uniformCrownScale": factor, "translation": offset, "crown": crown,
                                  "rasterBounds": final, "pixelSha256": pack.sha(frame.tobytes())})
                    frames.append(frame)
            for column, frame in enumerate(frames):
                sheet.paste(frame, (column * 192, row * 256))
                contact.paste(frame, (column * 192, row * 256))
            outputs[OUT / f"{state}-{direction}.webp"] = webp(frames, config["frameDurationsMs"])
            rows.append(frames)
            state_record.append({"direction": direction, "frames": cells})
        outputs[TARGET / config["file"]] = pack.encode(sheet)
        outputs[OUT / config["file"]] = outputs[TARGET / config["file"]]
        outputs[OUT / f"{state}-contact.png"] = pack.encode(contact)
        preview = []
        for column in range(count):
            image = Image.new("RGBA", (192 * 4, 256))
            for row in range(4): image.paste(rows[row][column], (192 * row, 0))
            preview.append(image)
        outputs[OUT / f"{state}-preview.webp"] = webp(preview, config["frameDurationsMs"])
        records[state] = state_record
    outputs[TARGET / "sprite.json"] = pack.json_bytes(metadata)
    outputs[OUT / "sprite.json"] = outputs[TARGET / "sprite.json"]
    # Existing selected walks/portrait are never written by this exporter.
    for file in ["walk.png", "portrait.png"]:
        assert (TARGET / file).read_bytes() == (SOURCE / "previous-runtime" / file).read_bytes()
    record = {"recordedDate": "2026-10-31", "directions": DIRECTIONS, "crownBandRaster": BAND, "states": records,
              "method": "Generated whole poses, alpha<=8 cleanup, crop/Lanczos uniform whole-pose crown-width registration to selected Jesse walk; fixed crown top/center. Left exactly mirrors right. Small toe/knee/shoulder motion remains in frame; gameplay anchors unchanged.",
              "outputs": {str(p.relative_to(ROOT)): pack.sha(data) for p, data in outputs.items()},
              "preserved": {file: pack.sha((TARGET / file).read_bytes()) for file in ["walk.png", "portrait.png"]},
              "limits": "Crown measurements do not prove anatomical quality or identical head pixels. Native Chrome/Firefox motion and performance qualification are separate pending checks."}
    outputs[SOURCE / "export-record.json"] = pack.json_bytes(record)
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
    print(f"{'Checked' if args.check else 'Installed'} {len(outputs)} Jesse idle artifacts.")
