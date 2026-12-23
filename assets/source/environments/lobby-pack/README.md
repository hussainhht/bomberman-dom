# Bombing Bad · Los Pollos Hermanos lobby art

The pack contains **54 independent runtime PNGs**. The artwork uses a straight-on overhead view with visible front faces, warm upper-left light, and a cream, mustard, burgundy, charcoal, and olive palette.

The earlier red booth is the visual reference. The game repository, current lobby screenshot, player sprites, and prior RV art were unavailable during production. The arrangement in the preview is illustrative. **44 CSS px per tile** is the working assumption from the supplied brief. Confirm it in the renderer before wiring the pack into the game.

## Contents

| Group | PNGs | Use |
| --- | ---: | --- |
| `tiles/` | 10 | Cream variants, decorative and kitchen floors, parking and exterior pavement, safety stripes, transition band |
| `walls/` | 11 | Straight, front, side, inside corners, doorway, trim, accent, partition, boundary, glazing |
| `furniture/` | 12 | Two dining tables, two chairs, two booths, corner seating, counter modules, POS and menu display frame |
| `decorations/` | 14 | Editable sign plates, menu board, clock, bin, plant, tray, drink dispenser, condiments, vents, poster, light, mat |
| `rv/` | 7 | Body, closed and open door leaves, front step and jamb, shadow, and two fully composited states |

- Runtime files and `manifest.json` ship from [`public/assets/Bombing_Bad_Lobby_Asset_Pack/public/assets/lobby/`](../../../../public/assets/Bombing_Bad_Lobby_Asset_Pack/public/assets/lobby/). This folder holds only what the game does not serve. The manifest lists the path, PNG size, intended CSS size, visual anchor, suggested tile span, collision guidance, and source for every image.
- The tile textures are opaque 88 × 88 PNGs. Props and vehicle parts are RGBA PNGs. Runtime images use a 2× texture scale and embed an sRGB profile.
- `sources/generated/` holds the full-resolution raster originals. `sources/vector/` holds editable modular art and registered RV details. `sources/build_assets.py` rebuilds the runtime files, validates them, and rebuilds the contact sheet. It requires Python 3, Pillow, NumPy, Inkscape, and DejaVu fonts.
- `preview/contact-sheet.png` shows the full pack and `preview/scene-layout.png` shows the sample composition. `preview/index.html` provides a separate DOM layout with a visual boarding and departure demonstration.

## Preview

Run this from the repository root.

```sh
python3 -m http.server 8000
```

Open [the preview](http://localhost:8000/assets/source/environments/lobby-pack/preview/) and try **Open door**, **Board test marker**, **Depart**, and **Reset**. Four sample markers indicate scale and overlap. They represent neither the live sprites nor live multiplayer state.

## Integrate into the game

1. Inspect the current repository instructions and find the renderer's tile size, object geometry, existing layer order, world scaling, and RV departure transform. Candidate locations from the brief include `src/client/screens/lobby-scene.ts`, `src/client/screens/lobby.ts`, `src/client/screens/screens.css`, and `src/client/arena/geometry.ts`. Confirm those paths against the checkout.
2. Merge the contents of `public/assets/lobby/` into the game's existing public assets. Keep current paths live while switching visuals. When the game serves `public/` as its web root, an example sprite URL is `/assets/lobby/furniture/booth-red.png`. Adapt the prefix if the project is served from a subpath.
3. Map the existing floor categories to `tiles/` and use one image or a CSS background per existing floor cell. Render each at one actual tile by one actual tile. Pick cream variants deterministically by grid coordinate and keep them sparse. Safety stripes are periodic in both axes. All three cream tiles share their outer pixel edges. Decoration colors and floor transitions mark intentional material changes.
4. Map wall and prop categories to the manifest and attach art to the existing stable nodes using a background image or a child image with `pointer-events: none`. Match north wall runs edge to edge using the left baseline anchor and side walls using their top anchor. Keep decorative art on its existing layer. Place the restaurant name and “Order Here” as DOM text over their blank sign plates. In the default art frame, the restaurant text box is `x:37, y:13, w:54, h:26`; the order label box is `x:6, y:7, w:42, h:16`.
5. For each visual, multiply the manifest's CSS dimensions and anchor by `actualTileCssPx / 44`. Subtract that scaled anchor from the world location you want to pin to. Wall anchors are joint points; furniture and floor props use the ground-contact point. Keep sort keys tied to the entity's foot or base Y, rather than to the top of the art. Use the existing occlusion behavior when available. The rectangular tile spans are placement suggestions. Continue using authoritative blocked cells, including an existing L-shaped mask, doorway opening, or wider vehicle footprint where applicable.
6. After visual mapping, verify desktop and small viewport scaling, four-player readability, tile transitions, and loading. Exercise WASD and arrows, multiplayer movement and collisions, chat, room code and player count, countdown, boarding, RV departure, and arena transition with the actual game.

A minimal geometry adapter can reuse the renderer's normal placement and lifecycle.

```ts
type SpriteGeometry = {
  displayCssPx: [number, number];
  visualAnchorCssPx: [number, number];
};

function spritePlacement(sprite: SpriteGeometry, x: number, y: number, tilePx: number) {
  const scale = tilePx / 44;
  const [width, height] = sprite.displayCssPx;
  const [anchorX, anchorY] = sprite.visualAnchorCssPx;
  return {
    left: x - anchorX * scale,
    top: y - anchorY * scale,
    width: width * scale,
    height: height * scale,
  };
}
```

## RV registration and boarding

All seven RV images share the exact **440 × 212 PNG** canvas and should occupy the same **220 × 106 CSS px** frame at the working tile size. They face screen-right. The suggested logical span is five by two cells. The art projects above the ground footprint.

| Local reference point | CSS px at the working size |
| --- | --- |
| Vehicle ground anchor | `110, 103` |
| Door threshold | `135.84, 89.83` |
| Visual approach point | `135.84, 104.46` |
| End of visual cabin travel | `135.84, 61.08` |
| Portal clip bounds, left/top/right/bottom | `129.31, 42.35, 144.02, 89.32` |

Use the values from `rv/anchors.json` or the manifest in production. If the server already publishes a doorway world location, pin the image so the scaled threshold sits on that location. Use the visual approach and cabin end only for rendering. Keep the server route, boarding trigger, collisions, countdown and arena transition in their existing systems.

- **Closed** · Ground shadow → `rv-closed.png`. The alternate closed leaf can be layered over `body.png` if the renderer prefers a persistent body.
- **Open with a boarding actor** · Ground shadow → `body.png` → boarding actor within the doorway clip → `door-open.png` → `foreground-occlusion.png`. Both door layers use the whole frame so their top-left stays pinned to the body.
- **Open without a boarding actor** · Ground shadow → `rv-open.png`.
- Draw the walking actor in the existing scene until it reaches the server-defined threshold. At entry, render that actor in the clipped portal as it steps toward the cabin end, then hide it with the current boarded state. If the renderer cannot reparent a sprite, use a temporary visual mirror with its existing animation frame. Keep one visible actor representation at a time.
- Transform the existing vehicle wrapper as a group during departure. Verify the current departure direction against the right-facing artwork. Wheels are baked into the body and both composites.

## Validation

The pack build opened and verified all runtime PNGs, their sizes, sRGB profiles, transparent prop margins, exact repeatable tile edges, shared cream edges, straight wall joins, and pixel-for-pixel equality of the closed RV composite and layered closed state. All 54 textures loaded over local HTTP. The preview state sequence passed for opening, boarding, departing, and resetting in a test DOM. Browser rendering and real game behavior were not tested. The runtime art and preview were built independently of the game. Game checks, visual comparison against the live lobby, live player scale, and FPS measurement require the project and its references.
