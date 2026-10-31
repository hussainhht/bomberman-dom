#!/usr/bin/env python3
"""Install/check approved Gus idle and walk assets without modifying their pixels."""
import argparse
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "assets/source/players/gus-runtime-v1"
TARGET = ROOT / "public/assets/players/gus"
IDLE = ROOT / "public/assets/review/gus-napkin-idle-v1"
WALK = ROOT / "public/assets/review/gus-topdown-walk-v3"


def sha(data):
    return hashlib.sha256(data).hexdigest()


def build():
    idle = json.loads((IDLE / "sprite.json").read_text())
    walk = json.loads((WALK / "sprite.json").read_text())
    for key in ["assetFormatVersion", "frameWidthPx", "frameHeightPx", "sourcePixelRatio", "anchorPx", "directionRows"]:
        assert idle[key] == walk[key], key
    idle["sheets"]["walk"] = walk["sheets"]["walk"]
    metadata = (json.dumps(idle, indent=2) + "\n").encode()
    inputs = {IDLE / "idle.png": TARGET / "idle.png", WALK / "walk.png": TARGET / "walk.png"}
    outputs = {target: path.read_bytes() for path, target in inputs.items()}
    outputs[TARGET / "sprite.json"] = metadata
    outputs[SOURCE / "preview-metadata.json"] = metadata
    previous = {path.name: sha(path.read_bytes()) for path in sorted((SOURCE / "previous").iterdir()) if path.is_file()}
    record = {"recordedDate": "2026-10-31", "requestedBy": "Bader",
              "sources": {str(path.relative_to(ROOT)): sha(path.read_bytes()) for path in inputs},
              "previous": previous,
              "outputs": {str(path.relative_to(ROOT)): sha(data) for path, data in outputs.items() if path.parent == TARGET},
              "portrait": "Existing placeholder preserved; no new portrait requested."}
    outputs[SOURCE / "promotion-record.json"] = (json.dumps(record, indent=2) + "\n").encode()
    return outputs


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    parade_installed = (ROOT / "assets/source/players/gus-parade-idle-v2/export-record.json").exists()
    for path, data in build().items():
        if parade_installed and path in {TARGET / "idle.png", TARGET / "sprite.json"}:
            continue  # Later parade-rest/fidget package owns these runtime files.
        if args.check:
            assert path.read_bytes() == data, f"Stale promoted asset: {path}"
        else:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)
    print("Historical Gus promotion checked; selected parade idle/metadata preserved." if parade_installed and args.check else "Selected parade idle/metadata preserved; historical Gus outputs refreshed." if parade_installed else f"{'Checked' if args.check else 'Installed'} approved Gus idle/walk PNGs and combined metadata.")
