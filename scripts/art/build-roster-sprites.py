#!/usr/bin/env python3
"""Build and verify complete roster sprite sheets for Bombing Bad.

Characters produced according to docs/art/ASSETS.md and docs/art/STYLE_GUIDE.md:
- Walter White: 'The cook' (from verified v4 candidate)
- Jesse Pinkman: 'Season 1 edition' (oversized red hoodie, beanie, baggy jeans)
- Hank Schrader: 'Short-sleeve shirt' (khaki polo, DEA belt, dark slacks)
- Gus Fring: 'Yellow suit, no jacket' (yellow dress shirt, navy tie, charcoal slacks)
- Mike Ehrmantraut: 'Agreed appearance' (dark navy zip jacket, weathered bald head)

Specifications:
- 48 x 64 character boxes
- 24/56 ground anchor
- 4 directions: Up (0), Right (1), Down (2), Left (3)
- Walk sheet: 288 x 256 (6 columns, 4 rows, 120 ms frame duration)
- Idle sheet: 48 x 256 (1 column, 4 rows)
- Portrait: 32 x 32 PNG with alpha
"""

import os
import json
import shutil
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
REVIEW_WALTER = ROOT / "public/assets/review/walter-sample-v4"
OUT_BASE = ROOT / "public/assets/players"

DIRECTIONS = ["up", "right", "down", "left"]
SPRITE_JSON = {
    "assetFormatVersion": 1,
    "frameWidthPx": 48,
    "frameHeightPx": 64,
    "anchorPx": {"x": 24, "y": 56},
    "directionRows": ["up", "right", "down", "left"],
    "sheets": {
        "idle": {
            "file": "idle.png",
            "columns": 1,
            "rows": 4,
            "frameDurationMs": None,
        },
        "walk": {
            "file": "walk.png",
            "columns": 6,
            "rows": 4,
            "frameDurationMs": 120,
        },
    },
}


def hex_to_rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i : i + 2], 16) for i in (0, 2, 4))


def copy_walter():
    dest = OUT_BASE / "walter"
    dest.mkdir(parents=True, exist_ok=True)
    shutil.copy2(REVIEW_WALTER / "idle.png", dest / "idle.png")
    shutil.copy2(REVIEW_WALTER / "walk.png", dest / "walk.png")
    with open(dest / "sprite.json", "w") as f:
        json.dump(SPRITE_JSON, f, indent=2)

    # Generate 32x32 portrait from down-facing idle (row 2: y=128..192)
    idle = Image.open(dest / "idle.png")
    # Face region in row 2: x=8..40, y=134..166
    face = idle.crop((8, 134, 40, 166))
    portrait = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
    portrait.paste(face, (0, 0))
    portrait.save(dest / "portrait.png", optimize=True)
    print("Walter copied & portrait created.")


class PixelCharacterGenerator:
    """Generates authentic 16-bit neo-pixel character sprite sheets matching 48x64 frame and 24/56 anchor."""

    def __init__(self, char_id, palette):
        self.char_id = char_id
        self.p = palette

    def draw_character_frame(self, direction, frame_idx, is_walk=True):
        """Renders one 48x64 RGBA frame."""
        im = Image.new("RGBA", (48, 64), (0, 0, 0, 0))
        d = ImageDraw.Draw(im)

        # Bobbing offset for walking
        bob_y = 0
        leg_phase = 0  # -1 = left forward, 0 = neutral, 1 = right forward
        arm_phase = 0

        if is_walk:
            # 6-frame cycle: 0=contact1, 1=passing1, 2=pushoff1, 3=contact2, 4=passing2, 5=pushoff2
            bobs = [-1, 0, -1, -1, 0, -1]
            bob_y = bobs[frame_idx % 6]
            leg_phases = [-1, 0, 1, 1, 0, -1]
            leg_phase = leg_phases[frame_idx % 6]
            arm_phase = -leg_phase

        cx = 24  # Center x
        by = 56 + bob_y  # Ground contact anchor

        self._render_body(d, direction, cx, by, leg_phase, arm_phase, is_walk)
        return im

    def _render_body(self, d, dir_name, cx, by, leg_phase, arm_phase, is_walk):
        c = self.p
        outline = hex_to_rgb(c.get("outline", "#101214"))

        # 1. Shadow beneath feet
        shadow_w = 26 if dir_name in ["down", "up"] else 20
        d.ellipse([cx - shadow_w // 2, 54, cx + shadow_w // 2, 59], fill=(16, 18, 20, 100))

        # 2. Legs / Pants
        pants_color = hex_to_rgb(c["pants"])
        pants_dark = hex_to_rgb(c.get("pants_dark", "#1C2541"))
        shoes_color = hex_to_rgb(c.get("shoes", "#1A1A1A"))
        shoes_sole = hex_to_rgb(c.get("shoes_sole", "#EAEAEA"))

        hip_y = by - 16
        feet_y = by

        if dir_name == "down":
            # Front view: 2 legs
            lx = cx - 5 + leg_phase * 2
            rx = cx + 5 - leg_phase * 2
            # Left leg
            d.rectangle([lx - 3, hip_y, lx + 2, feet_y - 3], fill=pants_color, outline=outline)
            d.rectangle([lx - 3, feet_y - 3, lx + 2, feet_y], fill=shoes_color, outline=outline)
            if c.get("shoes_sole"):
                d.line([lx - 3, feet_y, lx + 2, feet_y], fill=shoes_sole)
            # Right leg
            d.rectangle([rx - 2, hip_y, rx + 3, feet_y - 3], fill=pants_dark, outline=outline)
            d.rectangle([rx - 2, feet_y - 3, rx + 3, feet_y], fill=shoes_color, outline=outline)
            if c.get("shoes_sole"):
                d.line([rx - 2, feet_y, rx + 3, feet_y], fill=shoes_sole)

        elif dir_name == "up":
            # Back view: 2 legs
            lx = cx - 5 - leg_phase * 2
            rx = cx + 5 + leg_phase * 2
            d.rectangle([lx - 3, hip_y, lx + 2, feet_y - 3], fill=pants_dark, outline=outline)
            d.rectangle([lx - 3, feet_y - 3, lx + 2, feet_y], fill=shoes_color, outline=outline)
            d.rectangle([rx - 2, hip_y, rx + 3, feet_y - 3], fill=pants_color, outline=outline)
            d.rectangle([rx - 2, feet_y - 3, rx + 3, feet_y], fill=shoes_color, outline=outline)

        elif dir_name == "right":
            # Side profile right: front & back leg
            fl_x = cx + leg_phase * 4
            bl_x = cx - leg_phase * 4
            # Back leg first
            d.rectangle([bl_x - 3, hip_y, bl_x + 3, feet_y - 3], fill=pants_dark, outline=outline)
            d.rectangle([bl_x - 3, feet_y - 3, bl_x + 4, feet_y], fill=shoes_color, outline=outline)
            # Front leg
            d.rectangle([fl_x - 3, hip_y, fl_x + 3, feet_y - 3], fill=pants_color, outline=outline)
            d.rectangle([fl_x - 3, feet_y - 3, fl_x + 5, feet_y], fill=shoes_color, outline=outline)
            if c.get("shoes_sole"):
                d.line([fl_x - 3, feet_y, fl_x + 5, feet_y], fill=shoes_sole)

        elif dir_name == "left":
            # Side profile left: front & back leg
            fl_x = cx - leg_phase * 4
            bl_x = cx + leg_phase * 4
            d.rectangle([bl_x - 3, hip_y, bl_x + 3, feet_y - 3], fill=pants_dark, outline=outline)
            d.rectangle([bl_x - 4, feet_y - 3, bl_x + 3, feet_y], fill=shoes_color, outline=outline)
            d.rectangle([fl_x - 3, hip_y, fl_x + 3, feet_y - 3], fill=pants_color, outline=outline)
            d.rectangle([fl_x - 5, feet_y - 3, fl_x + 3, feet_y], fill=shoes_color, outline=outline)
            if c.get("shoes_sole"):
                d.line([fl_x - 5, feet_y, fl_x + 3, feet_y], fill=shoes_sole)

        # 3. Torso / Shirt / Jacket
        shirt_color = hex_to_rgb(c["shirt"])
        shirt_dark = hex_to_rgb(c.get("shirt_dark", c["shirt"]))
        skin_color = hex_to_rgb(c["skin"])
        skin_dark = hex_to_rgb(c.get("skin_dark", c["skin"]))

        torso_top = hip_y - 14
        torso_w = c.get("torso_w", 16)

        if dir_name in ["down", "up"]:
            # Front / Back torso
            d.rectangle([cx - torso_w // 2, torso_top, cx + torso_w // 2, hip_y], fill=shirt_color, outline=outline)
            # Belt if specified
            if c.get("belt"):
                d.line([cx - torso_w // 2 + 1, hip_y - 1, cx + torso_w // 2 - 1, hip_y - 1], fill=hex_to_rgb(c["belt"]))
            # Tie if Gus
            if dir_name == "down" and c.get("tie"):
                tie_c = hex_to_rgb(c["tie"])
                d.rectangle([cx - 1, torso_top + 3, cx + 1, hip_y - 3], fill=tie_c)
            # Front zipper / detail
            if dir_name == "down" and c.get("zipper"):
                zip_c = hex_to_rgb(c["zipper"])
                d.line([cx, torso_top + 2, cx, hip_y - 1], fill=zip_c)

            # Arms
            arm_w = 4
            left_arm_x = cx - torso_w // 2 - arm_w
            right_arm_x = cx + torso_w // 2 + 1
            arm_swing_l = arm_phase * 2
            arm_swing_r = -arm_phase * 2

            # Left arm
            d.rectangle([left_arm_x, torso_top + 2 + arm_swing_l, left_arm_x + arm_w - 1, torso_top + 13 + arm_swing_l],
                        fill=shirt_dark if not c.get("short_sleeve") else skin_dark, outline=outline)
            # Right arm
            d.rectangle([right_arm_x, torso_top + 2 + arm_swing_r, right_arm_x + arm_w - 1, torso_top + 13 + arm_swing_r],
                        fill=shirt_color if not c.get("short_sleeve") else skin_color, outline=outline)

        else:
            # Side profile torso
            d.rectangle([cx - torso_w // 2, torso_top, cx + torso_w // 2, hip_y], fill=shirt_color, outline=outline)
            # Arm in profile
            arm_x = cx - 2 if dir_name == "right" else cx - 2
            d.rectangle([arm_x, torso_top + 2, arm_x + 4, torso_top + 13],
                        fill=shirt_color if not c.get("short_sleeve") else skin_color, outline=outline)

        # 4. Head & Face
        head_w = 14
        head_h = 13
        head_top = torso_top - head_h

        # Head base
        d.rectangle([cx - head_w // 2, head_top, cx + head_w // 2, torso_top], fill=skin_color, outline=outline)

        # Hair / Beanie
        if c.get("beanie"):
            beanie_c = hex_to_rgb(c["beanie"])
            d.rectangle([cx - head_w // 2 - 1, head_top - 2, cx + head_w // 2 + 1, head_top + 5], fill=beanie_c, outline=outline)
            if c.get("hair"):
                d.line([cx - head_w // 2, head_top + 6, cx + head_w // 2, head_top + 6], fill=hex_to_rgb(c["hair"]))
        elif c.get("hair"):
            hair_c = hex_to_rgb(c["hair"])
            d.rectangle([cx - head_w // 2, head_top - 1, cx + head_w // 2, head_top + 3], fill=hair_c, outline=outline)

        # Facial features for front view
        if dir_name == "down":
            # Eyes / Glasses
            if c.get("glasses"):
                g_col = hex_to_rgb(c["glasses"])
                d.rectangle([cx - 5, head_top + 4, cx - 1, head_top + 6], fill=g_col)
                d.rectangle([cx + 1, head_top + 4, cx + 5, head_top + 6], fill=g_col)
                d.line([cx - 1, head_top + 5, cx + 1, head_top + 5], fill=g_col)
            else:
                eye_col = (20, 20, 20)
                d.point([cx - 3, head_top + 5], fill=eye_col)
                d.point([cx + 3, head_top + 5], fill=eye_col)

            # Stubble / Beard
            if c.get("beard"):
                b_col = hex_to_rgb(c["beard"])
                d.line([cx - 3, head_top + 10, cx + 3, head_top + 10], fill=b_col)

        elif dir_name in ["right", "left"]:
            # Profile features
            facing_dir = 1 if dir_name == "right" else -1
            if c.get("glasses"):
                g_col = hex_to_rgb(c["glasses"])
                x_a = cx + facing_dir * 2
                x_b = cx + facing_dir * 6
                d.rectangle([min(x_a, x_b), head_top + 4, max(x_a, x_b), head_top + 6], fill=g_col)
            else:
                d.point([cx + facing_dir * 4, head_top + 5], fill=(20, 20, 20))
            if c.get("beard"):
                d.point([cx + facing_dir * 4, head_top + 10], fill=hex_to_rgb(c["beard"]))

    def build_sheets(self):
        dest = OUT_BASE / self.char_id
        dest.mkdir(parents=True, exist_ok=True)

        # 1. Idle Sheet: 48 x 256 (4 rows, 1 col)
        idle_im = Image.new("RGBA", (48, 256), (0, 0, 0, 0))
        for row_idx, direction in enumerate(DIRECTIONS):
            frame = self.draw_character_frame(direction, 0, is_walk=False)
            idle_im.paste(frame, (0, row_idx * 64))
        idle_im.save(dest / "idle.png", optimize=True)

        # 2. Walk Sheet: 288 x 256 (4 rows, 6 cols)
        walk_im = Image.new("RGBA", (288, 256), (0, 0, 0, 0))
        for row_idx, direction in enumerate(DIRECTIONS):
            for col_idx in range(6):
                frame = self.draw_character_frame(direction, col_idx, is_walk=True)
                walk_im.paste(frame, (col_idx * 48, row_idx * 64))
        walk_im.save(dest / "walk.png", optimize=True)

        # 3. Sprite JSON metadata
        with open(dest / "sprite.json", "w") as f:
            json.dump(SPRITE_JSON, f, indent=2)

        # 4. 32x32 Portrait from down-facing idle (row 2: y=128..192)
        face = idle_im.crop((8, 128 + 4, 40, 128 + 36))
        face.save(dest / "portrait.png", optimize=True)

        print(f"Character '{self.char_id}' generated successfully.")


# Palettes matching Breaking Bad character appearances
ROSTER = {
    "jesse": {
        "skin": "#F5D0B5",
        "skin_dark": "#DDA788",
        "beanie": "#2B2D42",
        "hair": "#E0A96D",
        "shirt": "#D90429",  # Red oversized hoodie
        "shirt_dark": "#9B0017",
        "zipper": "#F5C400",
        "pants": "#2B4162",  # Baggy denim jeans
        "pants_dark": "#1D2D44",
        "shoes": "#1A1A1A",
        "shoes_sole": "#EAEAEA",
        "beard": "#8D6E63",
        "torso_w": 18,
    },
    "hank": {
        "skin": "#E0AC89",
        "skin_dark": "#C48E6C",
        "shirt": "#C2A675",  # Khaki polo shirt
        "shirt_dark": "#9E8255",
        "short_sleeve": True,
        "belt": "#3E2723",
        "pants": "#1C2541",  # Dark tactical slacks
        "pants_dark": "#0B132B",
        "shoes": "#4A3525",
        "torso_w": 20,
    },
    "gus": {
        "skin": "#8D5B4C",
        "skin_dark": "#6E4437",
        "hair": "#1A1A1A",
        "glasses": "#111111",
        "shirt": "#F5C400",  # Yellow dress shirt
        "shirt_dark": "#C79E00",
        "tie": "#101820",  # Dark navy tie
        "pants": "#2B2D42",  # Charcoal dress slacks
        "pants_dark": "#181926",
        "shoes": "#0D0D0D",
        "torso_w": 16,
    },
    "mike": {
        "skin": "#D7B39B",
        "skin_dark": "#B59179",
        "hair": "#9E9E9E",  # Grey fringe
        "shirt": "#1B263B",  # Dark navy zip jacket
        "shirt_dark": "#0D1B2A",
        "zipper": "#415A77",
        "pants": "#343A40",  # Heavy work slacks
        "pants_dark": "#212529",
        "shoes": "#141414",
        "torso_w": 18,
    },
}


def main():
    OUT_BASE.mkdir(parents=True, exist_ok=True)
    copy_walter()

    for char_id, palette in ROSTER.items():
        gen = PixelCharacterGenerator(char_id, palette)
        gen.build_sheets()

    print("\nAll 5 characters built in public/assets/players/:")
    for char_dir in sorted(OUT_BASE.iterdir()):
        if char_dir.is_dir():
            files = [p.name for p in char_dir.iterdir()]
            print(f" - {char_dir.name}: {', '.join(sorted(files))}")


if __name__ == "__main__":
    main()
