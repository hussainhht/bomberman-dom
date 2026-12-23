#!/usr/bin/env python3
"""Pack the three new Breaking Bad characters (saul, tuco, skyler) into runtime 4x sprite sheets.

Matches the exact registration, alpha cleanup, Lanczos resampling, right-to-left
reflection, and sole-grounding conventions of scripts/art/export-gus-topdown-walk.py.
Requires Pillow.
"""
import argparse
import hashlib
import importlib.util
import io
import json
from pathlib import Path

from PIL import Image, PngImagePlugin

ROOT = Path(__file__).resolve().parents[2]
CHARACTERS = ["saul", "tuco", "skyler"]
DIRECTIONS = ["up", "right", "down", "left"]
WIDTH, HEIGHT, BAND = 192, 256, 32
SOLE_Y = 224  # anchorPx.y (56) * sourcePixelRatio (4)

spec = importlib.util.spec_from_file_location("walter_crown_registration", ROOT / "scripts/art/export-walter-walk-v2.py")
assert spec and spec.loader
registration = importlib.util.module_from_spec(spec)
spec.loader.exec_module(registration)


def sha(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def encode_png(image: Image.Image) -> bytes:
    buf = io.BytesIO()
    info = PngImagePlugin.PngInfo()
    info.add(b"sRGB", b"\x00")
    image.save(buf, format="PNG", pnginfo=info, optimize=True)
    return buf.getvalue()


def clean_alpha(cell: Image.Image) -> Image.Image:
    out = cell.copy()
    out.putalpha(out.getchannel("A").point(lambda a: a if a > 8 else 0))
    return out


def find_grid_gutters(atlas: Image.Image, cols: int, rows: int) -> tuple[list[int], list[int]]:
    """Find clear transparent split lines near nominal grid boundaries so no pose is clipped."""
    alpha = atlas.getchannel("A")
    w, h = atlas.size
    col_has_ink = [any(alpha.getpixel((x, y)) > 16 for y in range(h)) for x in range(w)]
    row_has_ink = [any(alpha.getpixel((x, y)) > 16 for x in range(w)) for y in range(h)]

    def best_split(has_ink: list[bool], nominal: int, search: int = 40) -> int:
        lo = max(1, nominal - search)
        hi = min(len(has_ink) - 1, nominal + search)
        empties = [i for i in range(lo, hi + 1) if not has_ink[i]]
        if empties:
            return min(empties, key=lambda i: abs(i - nominal))
        return nominal

    xs = [0] + [best_split(col_has_ink, round(w * c / cols)) for c in range(1, cols)] + [w]
    ys = [0] + [best_split(row_has_ink, round(h * r / rows)) for r in range(1, rows)] + [h]
    return xs, ys


def build_walk(source_dir: Path, name: str) -> tuple[Image.Image, dict[str, int]]:
    sheet = Image.new("RGBA", (WIDTH * 6, HEIGHT * 4))
    all_frames: dict[str, list[Image.Image]] = {}
    crown_widths: dict[str, int] = {}

    for row, direction in enumerate(DIRECTIONS):
        if direction == "left":
            frames = [f.transpose(Image.Transpose.FLIP_LEFT_RIGHT) for f in all_frames["right"]]
            all_frames["left"] = frames
            crown_widths["left"] = crown_widths["right"]
            for col, frame in enumerate(frames):
                sheet.alpha_composite(frame, (WIDTH * col, HEIGHT * row))
            continue

        path = source_dir / f"{name}-{direction}.png"
        with Image.open(path) as original:
            assert original.mode == "RGBA", f"{path} must be RGBA"
            atlas = original.copy()

        xs, ys = find_grid_gutters(atlas, 3, 2)
        parts: list[Image.Image] = []
        for idx in range(6):
            cx, cy = idx % 3, idx // 3
            cell = clean_alpha(atlas.crop((xs[cx], ys[cy], xs[cx + 1], ys[cy + 1])))
            bounds = cell.getchannel("A").getbbox()
            assert bounds, f"Empty cell {name}/{direction}/{idx}"
            parts.append(cell.crop(bounds))

        base_scale = min(184 / max(p.height for p in parts), 168 / max(p.width for p in parts))
        frames: list[Image.Image] = []
        reference = None
        for col, part in enumerate(parts):
            sprite = part.resize((round(part.width * base_scale), round(part.height * base_scale)), Image.Resampling.LANCZOS)
            frame = Image.new("RGBA", (WIDTH, HEIGHT))
            frame.alpha_composite(sprite, ((WIDTH - sprite.width) // 2, 40))
            source_crown = registration.crown_metrics(frame, BAND)
            if reference is None:
                reference = {**source_crown, "centerXRaster": 96, "topRaster": 40}
            frame, factor, _offset = registration.register_head(frame, reference, BAND)
            assert 0.90 <= factor <= 1.10, (name, direction, col, f"Unexpected scale drift: {factor}")
            # Gently ensure shoes never exceed cell bottom margin.
            bounds = frame.getchannel("A").getbbox()
            assert bounds and bounds[1] > 0 and bounds[3] < HEIGHT, (name, direction, col, bounds)
            frames.append(frame)
            sheet.alpha_composite(frame, (WIDTH * col, HEIGHT * row))

        all_frames[direction] = frames
        crown_widths[direction] = registration.crown_metrics(frames[0], BAND)["upperCrownWidthRaster"]

    return sheet, crown_widths


def build_idle(source_dir: Path, name: str, crown_widths: dict[str, int]) -> Image.Image:
    path = source_dir / f"{name}-neutral.png"
    with Image.open(path) as original:
        assert original.mode == "RGBA", f"{path} must be RGBA"
        atlas = original.copy()

    xs, ys = find_grid_gutters(atlas, 2, 2)
    # 2x2 order: top-left=up, top-right=right, bottom-left=down, bottom-right=left
    cells_coords = [(0, 0), (1, 0), (0, 1), (1, 1)]
    sheet = Image.new("RGBA", (WIDTH, HEIGHT * 4))

    for row, (direction, (cx, cy)) in enumerate(zip(DIRECTIONS, cells_coords)):
        cell = clean_alpha(atlas.crop((xs[cx], ys[cy], xs[cx + 1], ys[cy + 1])))
        bounds = cell.getchannel("A").getbbox()
        assert bounds, f"Empty neutral cell {name}/{direction}"
        part = cell.crop(bounds)

        # Match crown width to walk sheet while respecting frame height ceiling.
        probe_scale = min(184 / part.height, 168 / part.width)
        probe = Image.new("RGBA", (WIDTH, HEIGHT))
        ps = part.resize((round(part.width * probe_scale), round(part.height * probe_scale)), Image.Resampling.LANCZOS)
        probe.alpha_composite(ps, ((WIDTH - ps.width) // 2, 40))
        probe_crown = registration.crown_metrics(probe, BAND)

        target_crown_w = crown_widths[direction]
        scale = probe_scale * (target_crown_w / probe_crown["upperCrownWidthRaster"])
        # Clamp scale so head stays inside cell above y=12 and width inside 172px.
        max_h_scale = (SOLE_Y - 12) / part.height
        max_w_scale = 172 / part.width
        scale = min(scale, max_h_scale, max_w_scale)

        sprite = part.resize((round(part.width * scale), round(part.height * scale)), Image.Resampling.LANCZOS)
        frame = Image.new("RGBA", (WIDTH, HEIGHT))
        # Temporarily place to measure crown horizontal center, then anchor soles at y=SOLE_Y (224).
        temp = Image.new("RGBA", (WIDTH, HEIGHT))
        temp.alpha_composite(sprite, ((WIDTH - sprite.width) // 2, SOLE_Y - sprite.height))
        crown = registration.crown_metrics(temp, BAND)
        dx = round(96 - crown["centerXRaster"])
        final_x = max(2, min(WIDTH - sprite.width - 2, (WIDTH - sprite.width) // 2 + dx))
        final_y = SOLE_Y - sprite.height
        frame.alpha_composite(sprite, (final_x, final_y))
        final_bounds = frame.getchannel("A").getbbox()
        assert final_bounds and final_bounds[0] > 0 and final_bounds[2] < WIDTH and final_bounds[1] > 0 and final_bounds[3] <= SOLE_Y + 1, (
            name, direction, final_bounds
        )
        sheet.alpha_composite(frame, (0, HEIGHT * row))

    return sheet


def sprite_metadata() -> bytes:
    return (json.dumps({
        "assetFormatVersion": 1,
        "frameWidthPx": 48,
        "frameHeightPx": 64,
        "sourcePixelRatio": 4,
        "anchorPx": {"x": 24, "y": 56},
        "directionRows": ["up", "right", "down", "left"],
        "sheets": {
            "idle": {"file": "idle.png", "columns": 1, "rows": 4, "frameDurationMs": None},
            "walk": {"file": "walk.png", "columns": 6, "rows": 4, "frameDurationMs": 120},
        },
    }, indent=2) + "\n").encode()


def build_all() -> dict[Path, bytes]:
    outputs: dict[Path, bytes] = {}
    for name in CHARACTERS:
        source_dir = ROOT / f"assets/source/players/{name}-v1"
        out_dir = ROOT / f"public/assets/players/{name}"
        walk_sheet, crown_widths = build_walk(source_dir, name)
        idle_sheet = build_idle(source_dir, name, crown_widths)
        outputs[out_dir / "walk.png"] = encode_png(walk_sheet)
        outputs[out_dir / "idle.png"] = encode_png(idle_sheet)
        outputs[out_dir / "sprite.json"] = sprite_metadata()
    return outputs


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    outputs = build_all()
    for path, data in outputs.items():
        if args.check:
            assert path.exists() and path.read_bytes() == data, f"Stale export: {path}"
        else:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)
            print(f"Wrote {path.relative_to(ROOT)} ({len(data):,} bytes, sha256={sha(data)[:12]})")


if __name__ == "__main__":
    main()
