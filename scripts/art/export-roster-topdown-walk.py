#!/usr/bin/env python3
"""Pack the regenerated roster walks using the same registration as Gus.

Requires Pillow. Generated up/right/down cells; exact right-to-left reflection.
No drawing, isolated-head compositing or palette reduction.
"""
import argparse
import io
import importlib.util
import json
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "assets/source/players/roster-topdown-walk-v2"
OUT = ROOT / "public/assets/review/roster-topdown-walk-v2"
CHARACTERS = ["walter_white", "jesse", "mike", "hank"]
DIRECTIONS = ["up", "right", "down", "left"]
WIDTH, HEIGHT = 192, 256
spec = importlib.util.spec_from_file_location("gus_walk_export", ROOT / "scripts/art/export-gus-topdown-walk.py")
assert spec and spec.loader
gus = importlib.util.module_from_spec(spec)
spec.loader.exec_module(gus)


def build():
    outputs, roster, records = {}, {}, {}
    for character in CHARACTERS:
        gus.SOURCE, gus.OUT = SOURCE / character, OUT / character
        prepared = gus.build()
        outputs.update(prepared)
        record = json.loads(prepared[gus.SOURCE / "export-record.json"])
        records[character] = record
        with Image.open(io.BytesIO(prepared[gus.OUT / "walk.png"])) as sheet:
            roster[character] = {direction: [sheet.crop((i * WIDTH, row * HEIGHT, (i + 1) * WIDTH, (row + 1) * HEIGHT))
                                             for i in range(6)] for row, direction in enumerate(DIRECTIONS)}
    for direction in DIRECTIONS:
        frames = []
        contact = Image.new("RGBA", (WIDTH * 6, HEIGHT * 4))
        for column in range(6):
            frame = Image.new("RGBA", (WIDTH * 4, HEIGHT))
            for row, character in enumerate(CHARACTERS):
                cell = roster[character][direction][column]
                frame.paste(cell, (row * WIDTH, 0))
                contact.paste(cell, (column * WIDTH, row * HEIGHT))
            frames.append(frame)
        outputs[OUT / f"{direction}.webp"] = gus.encode(frames[0], frames[1:])
        outputs[OUT / f"{direction}-contact.png"] = gus.encode(contact)
    overview, sides, slow = [], [], []
    for column in range(6):
        frame = Image.new("RGBA", (WIDTH * 4, HEIGHT * 4))
        side = Image.new("RGBA", (WIDTH * 4, HEIGHT * 2))
        for x, character in enumerate(CHARACTERS):
            for row, direction in enumerate(DIRECTIONS):
                frame.paste(roster[character][direction][column], (WIDTH * x, HEIGHT * row))
            for row, direction in enumerate(["right", "left"]):
                side.paste(roster[character][direction][column], (WIDTH * x, HEIGHT * row))
        overview.append(frame)
        sides.append(side)
        matte = Image.new("RGBA", side.size, (75, 80, 86, 255))
        matte.alpha_composite(side)
        slow.append(matte)
    outputs[OUT / "preview.webp"] = gus.encode(overview[0], overview[1:])
    outputs[OUT / "side-preview.webp"] = gus.encode(sides[0], sides[1:])
    outputs[OUT / "side-slow.webp"] = gus.encode(slow[0], slow[1:], 360)
    record = {"recordedDate": "2026-10-31", "characterOrder": CHARACTERS, "directionRows": DIRECTIONS,
              "method": "Gus pose/camera templates repainted with each identity through image_gen. Same alpha cleanup/shared-scale/crown registration as Gus; left exactly mirrors final right frames.",
              "frameBoxCss": [48, 64], "frameBoxRaster": [WIDTH, HEIGHT], "anchorCss": [24, 56],
              "sourcePixelRatio": 4, "frameDurationMs": 120, "cycleDurationMs": 720,
              "characterRecords": records, "outputs": {str(path.relative_to(ROOT)): gus.sha(data) for path, data in outputs.items()},
              "limits": "Head-size/encoding/reflection checks are not automatic anatomical detection or native browser acceptance. Runtime installation and matching neutral-idle preparation are recorded by promote-roster-topdown.py; final native transitions and browser/performance qualification remain pending."}
    outputs[SOURCE / "export-record.json"] = gus.json_bytes(record)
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
    print(f"{'Checked' if args.check else 'Wrote'} {len(outputs)} roster artifacts.")
