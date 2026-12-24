# Map pieces — making map art with AI

**Requested by Bader, 2026-11-03.** **Status:** Workflow and renderer in place;
Bader's generated sets for both maps are the final maps and are live in matches
and replays (selected by Bader, 2026-11-06), including the continuous border band
textures. Hussain keeps map
art ownership and reviews; Qasim reviews collision alignment.

## What a map needs

Four square PNGs per map. Wall and block are standalone objects that fill
**exactly one grid cell**. Floor and border are seamless textures: the floor
repeats once per cell, and the border repeats along one continuous band around
the arena.

| File | What it is | Where it appears |
| --- | --- | --- |
| `floor.png` | Ground for one cell; must repeat seamlessly | Under every cell |
| `wall.png` | One permanent block | Inner fixed wall cells |
| `block.png` | One breakable crate | Breakable block cells |
| `border.png` | Seamless wall-top texture; must repeat, fully opaque | One band over the map's outer ring |

The border band gets its outline, darker front face and the shadow it casts on
the floor from CSS, so the texture must be flat: only the top surface, no
outlines, edges or objects. One texture repeat covers two cells; change
`--border-scale` on `.map-pieces-<map> .map-pieces-border` in
`src/client/arena/map-pieces.css` to adjust it. Separate border pieces were
tried first and dropped: rounded objects in a row never read as one wall.

A map can replace the band's look with a baked `border-frame.png` drawn over the
ring. The desert does: Bader wanted a rock-shaped border, so
`bake-border-frame.py` in its source folder overlaps seeded copies of the v1
border rock, on a darkened `border-band` backing, into one wall with an uneven
inner edge. Rocks stay inside the ring cells and are never rotated, so the front
face stays at the bottom on every side. Re-run the script after changing either
source image. `desert_rv/border.png` is then unused in the game, but stays for
the checker and as the band fallback.

Files go in `public/assets/arena/desert_rv/` or `public/assets/arena/super_meth_lab/`.
Replace the placeholders there and keep the same names.

## Maps drawn in code

*Midnight Freight*, *The Money Stash* and *The Laundry* are drawn as vectors in
[original-maps-v1](../../assets/source/environments/original-maps-v1/SOURCE.md), not
generated. They add three things that the pieces above do not have:

- **Three walls and three blocks per map.** `pieceVariant` picks one from the cell
  position, so all players and the replay see the same board.
- **A floor that repeats every two cells,** so the rail tracks follow the open rows.
- **Moving scenery:** a train, loose notes, and a garment rail with steam. It stays on
  the ring or under the players, never blocks anything, and stops with reduced motion.

## Generating the pieces

1. **One style sheet first.** In one image, ask for all four pieces as separate
   objects with clear gaps, on a plain flat background. Attach a character image
   (for example a Walter idle frame) as the style reference. Generating the
   pieces together keeps colors and lighting consistent.
2. **Fixed prompt.** Reuse this wording and change only the object line:

   > Single game asset for a top-down 2D game, one square grid cell, viewed from
   > above showing the top surface and a short front face at the bottom, smooth
   > illustrated 2D style matching the reference character, soft cel shading,
   > light from the top-left, clean dark outline, plain flat background, no text,
   > no shadow outside the object, no pixel art. Object: *a heavy sandstone wall block*.

3. **Floor.** Ask for a *seamless repeating texture* with low contrast and no
   objects. If the tool has a tile option, use it (Midjourney: `--tile`). Keep it
   quiet so walls, crates, bombs and flames stand out.
   **Border texture.** Same as the floor, but for the top of the outer wall:

   > Seamless repeating texture, square, viewed straight from above, the flat
   > top surface of a *heavy red sandstone canyon wall* (lab: *dark reinforced
   > concrete wall with subtle steel plates*), smooth illustrated 2D style
   > matching the reference character, soft cel shading, light from the
   > top-left, medium contrast, darker than the floor, no outlines, no edges, no
   > objects, no text, no perspective, no pixel art. The left and right edges and
   > the top and bottom edges must match so it tiles with no visible seam.

   Keep it fully opaque and do not remove any background.
4. **Readability rules.** Walls and crates must differ in **shape and color**,
   not only in texture. Walls are heavy and darker; crates are lighter wood with
   planks; the floor has the lowest contrast. Border pieces may be heavier than
   inner walls.
5. **Cleanup.** Remove the background (walls and crates only), crop each piece to
   a square with the object filling most of it, and export as 8-bit PNG, ideally
   256 × 256. Keep the floor fully opaque. No pixelated resizing.

## Checking the pieces

```sh
npm run check:pieces              # both maps
npm run check:pieces -- desert_rv # one map
```

✗ blocks use (wrong size, not square, a crate with no transparency, a floor
or border texture with holes). ! is a warning to check by eye (floor or border edges that
differ, a background that may not be removed).

Then run `npm run dev` and open:

- <http://127.0.0.1:5173/?fixture=arena&mapArt=desert_rv>
- <http://127.0.0.1:5173/?fixture=arena&mapArt=super_meth_lab>

**Random layout** loads a real seeded match layout. **Toggle grid** shows cell
lines. **Show combat samples** shows bombs and flames on top for readability.
No backend is needed.

## Putting pieces in real matches

`MAP_PIECES` in `src/client/arena/map-pieces.ts` has a `live` flag per map.
It is `true` for both: Bader selected these sets as the final maps on 2026-11-06
and the checker passes. Live matches and replays of a `live` map use its pieces.
Collision, rules and the server are unchanged either way.

## Recording sources

For each accepted set, add a `SOURCE.md` under
`assets/source/environments/map-pieces-<map>-v<N>/` with:

- the tool and model name, and the date;
- the exact prompts and reference images used;
- the original generated images (unedited);
- the cleanup steps;
- the final file sizes.

Then add a row to [ASSETS.md](ASSETS.md#map-pieces--2026-11-03). Current sets:
[desert v1](../../assets/source/environments/map-pieces-desert_rv-v1/SOURCE.md),
[lab v1](../../assets/source/environments/map-pieces-super_meth_lab-v1/SOURCE.md).

## Checks and limits

- Strict type checking, the full Node test suite and the Vite build pass.
  Renderer, layout, action and checker tests are in
  `tests/client/map-pieces.test.ts`.
- Headless Chrome screenshots of both previews showed every wall, crate and
  floor cell aligned to the grid, and the border band as one unbroken wall. The existing `mapArt=desert` preview still
  rendered.
- Not yet verified: Firefox, interactive use in a normal browser, live/replay
  with `live: true`, and 60 FPS profiling.
