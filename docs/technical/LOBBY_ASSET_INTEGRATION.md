# Lobby asset pack integration

**2026-11-09 follow-up:** The [restaurant redesign](RESTAURANT_LOBBY.md) recomposes
these preserved exports into the new lobby layout. Its shared geometry, current
asset placement and RV proportions supersede the earlier integration below.
The inventory and source paths remain valid; checks below are historical.

Implemented 2026-11-07 under the user's asset-integration task. This changes the
default interactive `/` lobby, using the existing Rel3c DOM renderer. It does
left the former alternate client and the logical map as they were at the time.

## Inventory and preparation

Source pack: [`public/assets/Bombing_Bad_Lobby_Asset_Pack/`](../../public/assets/Bombing_Bad_Lobby_Asset_Pack/).
The supplied [`manifest.json`](../../public/assets/Bombing_Bad_Lobby_Asset_Pack/public/assets/lobby/manifest.json)
is imported by the client adapter; paths, image sizes and anchors come from it.

**2026-12-23:** The pack's sources, preview and README moved to
[`assets/source/environments/lobby-pack/`](../../assets/source/environments/lobby-pack/README.md)
and are no longer shipped. Runtime PNGs stayed in place.
All images were opened with Pillow, and the contact sheet, illustrative scene,
old RV sample and actual browser output were visually inspected.

The pack contains 62 PNGs: 54 independent runtime exports, six high-resolution
raster sources, and two previews. There are also 36 SVG sources, a build script,
two metadata JSON files and a DOM preview. There is no runtime sprite atlas.
The contact sheet is a catalogue, not a usable texture atlas. No files are exact
byte-for-byte duplicates. The open/closed RV composites deliberately overlap the
layered RV's role and are left unused by the live renderer.

| Runtime group | Count | Verified format and size |
| --- | ---: | --- |
| Floors | 10 | Opaque RGB PNG, 88 × 88, intended 44 × 44 CSS px |
| Walls | 11 | RGBA PNG; 88 × 88, doorway 176 × 88, trim 88 × 24 |
| Furniture | 12 | RGBA PNG, 64–264 px wide, individual transparent props |
| Decorations | 14 | RGBA PNG, 56–208 px wide, individual transparent props |
| RV | 7 | Registered RGBA PNG layers, all 440 × 212 on the same canvas |

The 54 runtime exports total 623,334 bytes. They are already prepared at 2× the
pack's working CSS size, so no extraction, conversion or duplicate export tree
was needed. Live URLs point directly into the pack's nested `public/` directory.
The sources, previews and old `/assets/lobby/` images are preserved. No new image
generation, dependency, canvas, WebGL, server or network change was introduced.

## Visual mapping

The existing 56 px, 12 × 8 grid and all shared solid cells remain unchanged.
The adapter multiplies the pack's 44 px geometry by 56/44, subtracting the
manifest's visual anchor from each ground location. Each of the 96 floor nodes
contains an image descriptor: Rel3c forbids URL functions in inline styles.
Floor boundaries are exact 56 px multiples with no borders or fractional gaps.
The three cream variants share pixel-identical edges; all ten textures repeat
exactly on both axes. Cream wear/variation is deterministic and sparse. Kitchen,
mustard restaurant edge, darker pavement and safety stripes remain distinct.

North walls use straight, NW/NE corner and glass modules. West walls use side
modules over a burgundy solid-cell backing; the side artwork is narrower than
the existing full-cell collider, so the backing makes the entire wall legible.
There is no additional projection or CSS 3D rotation.

Small dining tables, orange/red chairs and the planter use bottom ground anchors.
The service counter is uniformly fitted across its existing four cells, rather
than accepting the pack's suggested three-cell layout. Its POS, drink machine,
condiments and order plate sit on the counter's layer. Restaurant branding and
order labels remain DOM text over the blank sign artwork. Menus, clock, poster,
grille, bin and food tray add detail on existing supporting surfaces.

Objects sort by footprint bottom Y; actors sort by their ground Y. Mounted
details share their support's sort depth. Furniture has restrained contact
shadows. All five existing player sprite metadata contracts, four facings,
idle/walk animation, names, local highlight and interpolation remain intact.

## RV and authoritative behavior

The new, right-facing RV matches the straight ground axes and restaurant style
better than `public/assets/lobby/cooking_rv_sample.png`. The original three-by-three
collider is preserved. The wider five-by-two suggested vehicle layout cannot fit
that collider without changing gameplay: the new RV is scaled uniformly to
168 × 80.95 CSS px and its actual threshold is pinned to logical `(9.5, 3.85)`.
This causes about 22 px of artwork overhang toward the restaurant; it adds no
collider. The pre-existing full vehicle footprint is visibly outlined and marked
as a reserved bay rather than leaving its larger blocked area unmarked.

The frame placement, portal clip and cabin endpoint come from the supplied RV
metadata. Stack: ground shadow → body → closed leaf, or clipped boarding actor
→ open leaf → foreground step/jamb. Wheels are already baked into the body.
The temporary portal mirror uses the exact same character frame and foot anchor;
only one character representation is visible. It introduces no second timer.

The final 3 seconds still use the existing server deadline: 2 seconds for visual
boarding and 1 second for departure. Of the boarding window, the last 300 ms are
reserved for cabin travel. Walking freezes and releases held keys as before;
the existing collision-safe route is sampled faster to reach the threshold by
that interval. The RV wrapper and all its layers depart together to screen-right.
Cancellation restores ground sprites and the closed door; reduced motion hides
automatic transit. `game:start` still immediately enters the real arena without
waiting for any animation callback.

Creation/code admission, Copy, player counts/Host, chat, WASD/arrows, transport,
server collisions, countdown, combat, results and replay logic are retained.

## Deliberately unused artwork

The renderer uses 35 of the 54 exports. Unused files are retained:

- `tiles/floor-transition.png`: no matching floor transition in the current map.
- `walls/front-section.png`, `entrance-doorway.png`, `decorative-trim.png`,
  `red-yellow-accent.png`, `kitchen-partition.png`, `exterior-boundary.png`:
  no matching additional wall runs or doorway; adding those would imply new bounds.
- `furniture/dining-large.png`, `booth-red.png`, `booth-yellow.png`,
  `corner-seating.png`, `counter-corner.png`, `food-pickup-counter.png`,
  `menu-display-frame.png`: larger/L-shaped footprints or duplicate display roles.
  Booths and the corner counter would obstruct existing clear corridors or imply
  collisions absent from the shared map.
- `decorations/kitchen-ventilation.png`, `industrial-light.png`,
  `entrance-mat.png`: no suitable additional mounting/entrance space without clutter.
- `rv/rv-open.png`, `rv/rv-closed.png`: static alternatives; the live sequence uses
  the registered layers to keep the actor visible behind the door.

## Files and verification

| File | Change |
| --- | --- |
| `src/client/screens/lobby-art.ts` | Added manifest/path, floor mapping, ground anchors and registered RV geometry |
| `src/client/screens/lobby-world.ts` | Replace prototype shapes with retained DOM images; layer portal passengers |
| `src/client/screens/lobby-world.css` | Asset presentation, contact shadows, sign text, bay marking and reduced motion |
| `src/client/screens/lobby-presentation.ts` | Add cosmetic cabin progress inside the existing boarding window |
| `tests/client/lobby-art.test.ts` | Added actual PNG paths/dimensions and RV registration checks |
| `tests/client/lobby-world.test.ts` | Verify cabin visibility state and cancellation |
| `tests/browser/lobby-game.ts` | Verify actual texture loading, label fit and one visible doorway representation |
| `README.md`, `docs/README.md` | Link the new integration and replace the obsolete default CSS-RV description |
| `docs/technical/INTERACTIVE_LOBBY.md` | Update the current visual/boarding implementation |
| `docs/technical/LOBBY_ASSET_INTEGRATION.md` | Added this inventory, implementation and verification record |

The supplied pack remains unmodified. Checks used Node 24.21.0 / npm 11.16.0
with the built frontend served by the actual Node application on port 3099.

| Check actually run | Result |
| --- | --- |
| `npm run check` | PASS, all three strict TypeScript projects |
| Focused lobby-art/world tests | PASS, 6 tests |
| `npm test` and `npm test -- --test-concurrency=2` | 694/695 pass; accelerated combat/replay publication timeout |
| `tsx --test tests/client/combat-replay-integration.test.ts` | PASS in isolation, including offline replay reproduction |
| `tsx --test --test-concurrency=1 "tests/**/*.test.ts"` | PASS, all 695 tests, no failures/skips, 83.86 seconds |
| `npm run build` | PASS, 131 modules; no added dependency |
| `npm run test:browser:lobby` | PASS, Chromium 151.0.7922.34, four real browser clients |
| `npm run test:browser:lobby -- --browser=firefox` | PASS, Firefox 157.0, four real browser clients |
| `npm run test:browser` | PASS, separate preview, Chromium 156.0.8078.4, five clients, 12/12 checks |
| Pillow inspection/texture checks | PASS, all export sizes, expected alpha channels, repeat edges, shared cream edges, layered closed RV equality |
| `git diff --check` and modified-document link check | PASS, 158 local Markdown targets checked |

The parallel-suite timeout occurs in an unchanged accelerated combat/replay test;
the isolated and serial runs both pass without changing or disabling an assertion.
The original default integration record also notes publication timing sensitivity.

Both browser runs report zero page/console errors. They exercise actual image
loads, stable DOM nodes, 1024 × 576 / 1280 × 720 / 1920 × 1080 layout, Copy in
Chromium, WASD/arrows/four facings, focus release, safe chat text, multiplayer
walking, cancellation, reduced motion, the portal mirror, grouped departure,
shared `game:start`, real arena movement and a server-published bomb. Chromium
also checks suspended-client catch-up. Screenshot inspection confirmed seamless
floors, clean alpha margins, planted furniture and readable characters. A clipped
parking label found in the first images was fixed and added to the viewport check.

Screenshots and reports are local artifacts under ignored `test-results/`:

- `default-lobby-chromium-1280.png`, `default-lobby-chromium-four.png`,
  `default-lobby-chromium-portal.png`, `default-lobby-chromium-departure.png`,
  `default-lobby-chromium-arena.png`; matching Firefox files and 1024/1920 views.
- `default-lobby-chromium.json`, `default-lobby-firefox.json`, Chromium timeline,
  `lobby-texture-validation.json` and full test logs.

Two-second display samples: Chromium median 16.70 ms / p95 33.30 ms, 10 of 110
intervals over 25 ms; Firefox median 16.66 ms / p95 16.68 ms, 4 of 111 over 25 ms.
These short measurements do not pass sustained 60 FPS/no-frame-drop acceptance.
Cross-machine qualification and sustained performance testing remain pending.
The RV bay/scale compromise and deliberately omitted larger furniture above are
the remaining layout constraints; using them at their suggested sizes needs a
separate shared-map change rather than new invisible collision barriers.
