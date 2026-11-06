#!/usr/bin/env python3
"""Extract generated Walter purity-check poses and install the cosmetic sheet.

Requires Pillow. Cropping, alpha cleanup, whole-pose registration, exact side
reflection and repeated wrist-cycle packing only; no painting/head compositing.
"""
import argparse
import importlib.util
import io
import json
from pathlib import Path

from PIL import Image, ImageChops

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "assets/source/players/walter-purity-idle-v1"
OUT = ROOT / "public/assets/review/walter-purity-idle-v1"
TARGET = ROOT / "public/assets/players/walter_white"
DIRECTIONS = ["up", "right", "down", "left"]
spec = importlib.util.spec_from_file_location("gus_pack", ROOT / "scripts/art/export-gus-topdown-walk.py")
assert spec and spec.loader
pack = importlib.util.module_from_spec(spec)
spec.loader.exec_module(pack)


def largest_component(points):
    largest = []
    while points:
        first = points.pop()
        component, pending = [first], [first]
        while pending:
            x, y = pending.pop()
            for adjacent in [(x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)]:
                if adjacent in points:
                    points.remove(adjacent); component.append(adjacent); pending.append(adjacent)
        if len(component) > len(largest): largest = component
    assert largest
    xs, ys = zip(*largest)
    return min(xs), min(ys), max(xs) + 1, max(ys) + 1


def crown_metrics(frame):
    # Skin-colored scalp measurement ignores clear glass, pale blue/white vapor,
    # yellow coverall and black gloves, including when a prop is raised higher.
    p = frame.load()
    points = {(x, y) for y in range(min(140, frame.height)) for x in range(frame.width)
              if p[x, y][3] >= 180 and p[x, y][0] > p[x, y][1] + 10
              and p[x, y][1] > p[x, y][2] + 10 and p[x, y][2] > 65}
    x0, y0, x1, _ = largest_component(points)
    return {"topRaster": y0, "widthRaster": x1 - x0, "centerXRaster": (x0 + x1) / 2}


def register(frame, reference):
    crown = crown_metrics(frame)
    ratio = reference["widthRaster"] / crown["widthRaster"]
    for step in [0] + [sign * n for n in range(1, 61) for sign in [1, -1]]:
        factor = ratio * (1 + step / 1000)
        resized = frame.resize((round(frame.width * factor), round(frame.height * factor)), Image.Resampling.LANCZOS)
        measured = crown_metrics(resized)
        if measured["widthRaster"] == reference["widthRaster"]: break
    else: raise AssertionError("Cannot register scalp width")
    offset = (round(reference["centerXRaster"] - measured["centerXRaster"]), reference["topRaster"] - measured["topRaster"])
    result = Image.new("RGBA", (192, 256))
    result.alpha_composite(resized, offset)
    return result, factor, offset


def source_region(atlas, grid, index):
    columns, rows = grid
    column, row = index % columns, index // columns
    assert 0 <= index < columns * rows
    x0, x1 = column * atlas.width // columns, (column + 1) * atlas.width // columns
    # Generated grids can have slightly irregular row gutters. Find the empty
    # scanline nearest each nominal cut, separately for each source column.
    alpha = atlas.getchannel("A").crop((x0, 0, x1, atlas.height))
    cuts = [0]
    for boundary in range(1, rows):
        nominal = boundary * atlas.height // rows
        candidates = range(max(cuts[-1] + 1, nominal - 24), min(atlas.height, nominal + 25))
        score = lambda y: (sum(a >= 64 for a in alpha.crop((0, y, alpha.width, y + 1)).getdata()), abs(y - nominal))
        cut = min(candidates, key=score)
        assert score(cut)[0] == 0, (grid, index, "No clear row gutter", cut)
        cuts.append(cut)
    cuts.append(atlas.height)
    return x0, cuts[row], x1, cuts[row + 1]


def webp(frames, durations):
    buffer = io.BytesIO()
    frames[0].save(buffer, format="WEBP", save_all=True, append_images=frames[1:],
                   duration=durations, loop=0, lossless=True)
    return buffer.getvalue()


def build():
    metadata = json.loads((SOURCE / "preview-metadata.json").read_text())
    sequence = json.loads((SOURCE / "sequence.json").read_text())
    selection = json.loads((SOURCE / "selection.json").read_text()) if (SOURCE / "selection.json").exists() else {}
    config = metadata["sheets"]["idle-purity"]
    order = sequence["sourceFrameOrder"]
    assert config["columns"] == len(order) == len(config["frameDurationsMs"])
    previous_idle = Image.open(SOURCE / "previous-runtime/idle.png").convert("RGBA")
    sheet = Image.new("RGBA", (192 * len(order), 1024))
    contact = Image.new("RGBA", (192 * 16, 1024))
    outputs, rows, records = {}, [], []
    for row, direction in enumerate(DIRECTIONS):
        frames, cells = [], []
        if direction == "left":
            frames = [f.transpose(Image.Transpose.FLIP_LEFT_RIGHT) for f in rows[1]]
            cells = [{"sourceCell": i, "mirroredFrom": "right", "pixelSha256": pack.sha(f.tobytes())} for i, f in enumerate(frames)]
        else:
            choice = selection.get(direction, {})
            neutral = previous_idle.crop((0, row * 256, 192, (row + 1) * 256))
            reference = crown_metrics(neutral)
            sole_bottom = neutral.getchannel("A").getbbox()[3]
            for index in range(16):
                override = choice.get("overrides", {}).get(str(index), {})
                path = SOURCE / override.get("file", choice.get("file", f"{direction}.png"))
                atlas = Image.open(path).convert("RGBA")
                grid = override.get("grid", choice.get("grid", sequence["sourceGrid"]))
                source_index = override.get("cell", index)
                region = tuple(override.get("region", source_region(atlas, grid, source_index)))
                cell = atlas.crop(region)
                alpha = cell.getchannel("A")
                points = {(x, y) for y in range(cell.height) for x in range(cell.width) if alpha.getpixel((x, y)) >= 64}
                body = largest_component(points)
                # Tight extraction plus four pixels retains soft contours and
                # isolated droplets within the body/prop extent, discarding
                # only unrelated neighboring-cell fragments and sparse specks.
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
                final = frame.getchannel("A").getbbox()
                assert final and 0 < final[0] < final[2] < 192 and 0 < final[1] < final[3] < 256, (direction, index, final)
                # Rigid whole-pose grounding keeps planted soles at the selected
                # idle anchor. Head position may tilt/bob; its scale stays fixed.
                ground_dy = sole_bottom - final[3]
                grounded = Image.new("RGBA", frame.size)
                grounded.alpha_composite(frame, (0, ground_dy))
                frame = grounded
                final = frame.getchannel("A").getbbox()
                assert final and 0 < final[0] < final[2] < 192 and 0 < final[1] < final[3] == sole_bottom < 256
                crown = crown_metrics(frame)
                assert crown["widthRaster"] == reference["widthRaster"]
                cells.append({"source": str(path.relative_to(ROOT)), "sourceSha256": pack.sha(path.read_bytes()),
                              "sourceCell": source_index, "sourceGrid": grid, "sourceRegion": region, "componentBounds": body,
                              "extractionTrim": trim, "alphaBounds": bounds, "initialScale": scale,
                              "uniformScalpScale": factor, "translation": offset, "scalp": crown,
                              "groundTranslationRaster": [0, ground_dy], "soleBottomRaster": sole_bottom,
                              "rasterBounds": final, "pixelSha256": pack.sha(frame.tobytes())})
                frames.append(frame)
        for index, frame in enumerate(frames): contact.paste(frame, (index * 192, row * 256))
        for column, index in enumerate(order): sheet.paste(frames[index], (column * 192, row * 256))
        outputs[OUT / f"{direction}.webp"] = webp([frames[i] for i in order], config["frameDurationsMs"])
        rows.append(frames)
        records.append({"direction": direction, "frames": cells})
    outputs[TARGET / "idle-purity.png"] = pack.encode(sheet)
    outputs[OUT / "idle-purity.png"] = outputs[TARGET / "idle-purity.png"]
    outputs[OUT / "contact.png"] = pack.encode(contact)
    previews = []
    for index in order:
        frame = Image.new("RGBA", (768, 256))
        for row in range(4): frame.paste(rows[row][index], (row * 192, 0))
        previews.append(frame)
    outputs[OUT / "preview.webp"] = webp(previews, config["frameDurationsMs"])
    outputs[TARGET / "sprite.json"] = pack.json_bytes(metadata)
    outputs[OUT / "sprite.json"] = outputs[TARGET / "sprite.json"]
    preserved = {}
    for file in ["idle.png", "walk.png", "portrait.png"]:
        if not (SOURCE / "previous-runtime" / file).exists():
            assert not (TARGET / file).exists()
            continue
        assert (TARGET / file).read_bytes() == (SOURCE / "previous-runtime" / file).read_bytes()
        preserved[file] = pack.sha((TARGET / file).read_bytes())
    record = {"recordedDate": "2026-10-31", "directionRows": DIRECTIONS, "sourceFramesPerFacing": 16,
              "sourceFrameOrder": order, "swirlCycles": 3, "cycleDurationMs": sum(config["frameDurationsMs"]),
              "method": "Generated whole poses; column-local clear-gutter cuts and whole-body component bounding-box extraction, alpha<=8 cleanup, Lanczos whole-pose scalp-width registration to prior idle, then rigid sole-bottom registration to the same idle anchor. Measurement-only skin-color component excludes vapor/glass. No head compositing or drawing. Left mirrors final right. Four generated swirl phases repeat three times in the packed timeline.",
              "rows": records, "preserved": preserved,
              "outputs": {str(p.relative_to(ROOT)): pack.sha(data) for p, data in outputs.items()},
              "limits": "Scale/crop/encoding checks do not prove anatomy, identical scalp pixels or native browser motion/performance acceptance."}
    outputs[SOURCE / "export-record.json"] = pack.json_bytes(record)
    return outputs


def verify():
    metadata = json.loads((TARGET / "sprite.json").read_text())
    config = metadata["sheets"]["idle-purity"]
    durations = config["frameDurationsMs"]
    sheet = Image.open(TARGET / config["file"]).convert("RGBA")
    assert sheet.size == (192 * config["columns"], 1024)
    assert config["columns"] == len(durations) == 24
    frames = [[sheet.crop((i * 192, row * 256, (i + 1) * 192, (row + 1) * 256))
               for i in range(24)] for row in range(4)]
    for row, cells in enumerate(frames):
        assert len({crown_metrics(f)["widthRaster"] for f in cells}) == 1
        neutral = Image.open(SOURCE / "previous-runtime/idle.png").crop((0, row * 256, 192, (row + 1) * 256))
        assert all(f.getchannel("A").getbbox()[3] == neutral.getchannel("A").getbbox()[3] for f in cells)
        for i, f in enumerate(cells):
            b = f.getchannel("A").getbbox()
            assert b and 0 < b[0] < b[2] < 192 and 0 < b[1] < b[3] < 256
            assert any(0 < a < 255 for a in f.getchannel("A").getdata())
            if row == 3: assert f.tobytes() == frames[1][i].transpose(Image.Transpose.FLIP_LEFT_RIGHT).tobytes()
        assert [f.tobytes() for f in cells[6:10]] == [f.tobytes() for f in cells[10:14]] == [f.tobytes() for f in cells[14:18]]

    def visible(image):
        r, g, b, a = image.split()
        mask = a.point(lambda alpha: 255 if alpha else 0)
        return Image.merge("RGBA", (*[ImageChops.multiply(c, mask) for c in (r, g, b)], a)).tobytes()

    streams = {direction: frames[row] for row, direction in enumerate(DIRECTIONS)}
    overview = []
    for i in range(24):
        frame = Image.new("RGBA", (768, 256))
        for row in range(4): frame.paste(frames[row][i], (192 * row, 0))
        overview.append(frame)
    streams["preview"] = overview
    decoded, samples = 0, 0
    for name, expected in streams.items():
        with Image.open(OUT / f"{name}.webp") as animation:
            # WebP can coalesce identical adjacent holds; compare timeline
            # intervals, rather than assuming one encoded frame per column.
            actual, ends, end = [], [], 0
            for i in range(animation.n_frames):
                animation.seek(i); actual.append(visible(animation.convert("RGBA")))
                end += animation.info["duration"]; ends.append(end); decoded += 1
            assert end == sum(durations)
            time = 0
            for i, expected_frame in enumerate(expected):
                encoded = next(j for j, end in enumerate(ends) if time < end)
                assert actual[encoded] == visible(expected_frame), (name, i)
                time += durations[i]
                assert time <= ends[encoded], (name, i, "Unexpected duration boundary")
                samples += 1
    return {"rasterCells": 96, "mirroredCells": 24, "swirlCycles": 3,
            "decodedWebpFrames": decoded, "verifiedTimelineSamples": samples,
            "cycleDurationMs": sum(durations)}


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
    print(f"{'Checked' if args.check else 'Installed'} {len(outputs)} Walter purity artifacts.")
