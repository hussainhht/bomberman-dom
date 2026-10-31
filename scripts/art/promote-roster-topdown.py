#!/usr/bin/env python3
"""Install rebuilt walks and matching neutral idles, preserving Walter's idle.

Pillow is required. Original generated art is only cropped/resampled/registered;
no painting, isolated-head compositing or new idle behavior.
"""
import argparse
import hashlib
import importlib.util
import json
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "assets/source/players/roster-topdown-walk-v2"
REVIEW = ROOT / "public/assets/review/roster-topdown-walk-v2"
PLAYERS = ROOT / "public/assets/players"
CHARACTERS = ["walter_white", "jesse", "mike", "hank"]
DIRECTIONS = ["up", "right", "down", "left"]
spec = importlib.util.spec_from_file_location("gus_walk_preparation", ROOT / "scripts/art/export-gus-topdown-walk.py")
assert spec and spec.loader
gus = importlib.util.module_from_spec(spec)
spec.loader.exec_module(gus)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def build():
    outputs, records = {}, []
    for character in CHARACTERS:
        target, previous = PLAYERS / character, SOURCE / "runtime-previous" / character
        metadata = json.loads((REVIEW / character / "sprite.json").read_text())
        record = {"character": character, "walkSource": str((REVIEW / character / "walk.png").relative_to(ROOT)),
                  "walkSourceSha256": sha((REVIEW / character / "walk.png").read_bytes())}
        if character == "walter_white":
            retained = json.loads((previous / "sprite.json").read_text())
            retained["sheets"]["walk"] = metadata["sheets"]["walk"]
            metadata = retained
            outputs[target / "idle.png"] = (previous / "idle.png").read_bytes()
            record["idle"] = "Previously selected breathing/blinking PNG and idleMotion retained byte-for-byte."
        else:
            path = SOURCE / f"{character}-neutral.png"
            with Image.open(path) as original:
                assert original.mode == "RGBA"
                atlas = original.copy()
            walk_record = json.loads((SOURCE / character / "export-record.json").read_text())
            sheet = Image.new("RGBA", (192, 1024))
            regions = []
            for row, direction in enumerate(DIRECTIONS):
                x, y = row % 2, row // 2
                region = (x * atlas.width // 2, y * atlas.height // 2,
                          (x + 1) * atlas.width // 2, (y + 1) * atlas.height // 2)
                cell = atlas.crop(region)
                cell.putalpha(cell.getchannel("A").point(lambda a: a if a > 8 else 0))
                bounds = cell.getchannel("A").getbbox()
                assert bounds and 0 < bounds[0] < bounds[2] < cell.width and 0 < bounds[1] < bounds[3] < cell.height, (character, direction, bounds)
                part = cell.crop(bounds)
                scale = min(184 / part.height, 168 / part.width)
                sprite = part.resize((round(part.width * scale), round(part.height * scale)), Image.Resampling.LANCZOS)
                frame = Image.new("RGBA", (192, 256))
                frame.alpha_composite(sprite, ((192 - sprite.width) // 2, 40))
                reference = walk_record["rows"][row]["crownReference"]
                frame, factor, _ = gus.registration.register_head(frame, reference, 32)
                # Register planted soles after matching the walk's head scale.
                box = frame.getchannel("A").getbbox()
                assert box and 0 < box[0] < box[2] < 192 and 0 < box[1] < box[3] < 256, (character, direction, "Clipped registered neutral", box)
                boots = frame.getchannel("A").crop((0, box[3] - 24, 192, box[3])).getbbox()
                assert boots
                dx, dy = round(96 - (boots[0] + boots[2]) / 2), 224 - box[3]
                aligned = Image.new("RGBA", frame.size)
                aligned.alpha_composite(frame, (dx, dy))
                final = aligned.getchannel("A").getbbox()
                crown = gus.registration.crown_metrics(aligned, 32)
                assert final and 0 < final[0] < final[2] < 192 and 0 < final[1] < final[3] == 224
                assert crown["upperCrownWidthRaster"] == reference["upperCrownWidthRaster"]
                sheet.paste(aligned, (0, row * 256))
                regions.append({"direction": direction, "sourceRegion": region, "sourceBounds": bounds,
                                "initialScale": scale, "headScaleFactor": factor, "soleTranslationRaster": [dx, dy],
                                "crown": crown, "rasterBounds": final, "pixelSha256": sha(aligned.tobytes())})
            outputs[target / "idle.png"] = gus.encode(sheet)
            outputs[REVIEW / character / "idle-neutral.png"] = outputs[target / "idle.png"]
            metadata["sheets"] = {"idle": {"file": "idle.png", "columns": 1, "rows": 4, "frameDurationMs": None}, **metadata["sheets"]}
            record["idle"] = {"source": str(path.relative_to(ROOT)), "sourceSha256": sha(path.read_bytes()), "frames": regions}
        outputs[target / "walk.png"] = (REVIEW / character / "walk.png").read_bytes()
        outputs[target / "sprite.json"] = gus.json_bytes(metadata)
        outputs[SOURCE / character / "runtime-metadata.json"] = outputs[target / "sprite.json"]
        record["previous"] = {p.name: sha(p.read_bytes()) for p in sorted(previous.iterdir()) if p.is_file()}
        records.append(record)
    result = {"recordedDate": "2026-10-31", "requestedBy": "Bader", "method": "Install rebuilt walk PNGs unchanged; preserve Walter breathing idle; pack generated static neutral standing views for Jesse/Mike/Hank at matching head scale and planted soles.",
              "characters": records, "outputs": {str(path.relative_to(ROOT)): sha(data) for path, data in outputs.items()},
              "limits": "Static neutral idles are placeholders for still-unselected character-specific behaviors; native transitions/camera matching and browser/performance qualification remain pending."}
    outputs[SOURCE / "runtime-promotion-record.json"] = gus.json_bytes(result)
    return outputs


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    # Later selected Jesse fidgets own these runtime files; this older neutral
    # promotion still reproduces its historical source/record without replacing them.
    jesse_fidgets = (ROOT / "assets/source/players/jesse-idle-fidgets-v1/export-record.json").exists()
    walter_purity = (ROOT / "assets/source/players/walter-purity-idle-v1/export-record.json").exists()
    for path, data in build().items():
        if jesse_fidgets and path.parent == PLAYERS / "jesse":
            continue
        if walter_purity and path == PLAYERS / "walter_white/sprite.json":
            continue
        if args.check:
            assert path.read_bytes() == data, f"Stale promoted asset: {path}"
        else:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)
    print(f"{'Checked' if args.check else 'Installed'} rebuilt roster walks and matching neutral idles; Walter idle preserved.")
