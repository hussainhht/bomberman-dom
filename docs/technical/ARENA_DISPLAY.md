# Placeholder arena display

**Implemented:** 2026-10-14 on `feat/arena-display`. **Owner:** Bader.
**Reviewers:** Qasim for coordinates/depth and Hussain for screen/chat fit; team
review pending. This covers the rendering portion of A1/A5 and sections 2–3 of
Bader's local checklist. A5 controls/network integration and M1 remain open.

## Scope and boundaries

The default frontend shows a local 13 × 11 development fixture with 143 floor
cells, sparse walls/blocks, four corner markers, and two example players. The
page and source label the geometry/data as examples. They are neither proposed
production wall layouts nor event/entity wire schemas. Corner markers do not
qualify collision or safe-spawn rules. No server is needed to view this fixture.

`src/client/arena/fixture.ts` owns local fixture types/data. `geometry.ts` projects
cell centers and fractional player-body centers using the Approved 64 × 32
isometric basis and asset anchors. `state.ts` provides synchronous local actions;
`screen.ts` returns Rel3c descriptors through `createScreen({ context, commands, input })`.
`app.ts` owns the fixture lifecycle; `arena.css` contains CSS placeholder shapes.
`main.ts` mounts it and retains the existing hot-reload disposal.

The initial display used Rel3c revision
`c7ad9e2b90a2a9b727673e2cab2f8cdb0885e5be`. Its public guide, package exports,
DOM/collection/lifecycle documentation, and TypeScript declarations were inspected.
Only the supported `Rel3c` entry is imported. Public `keyed`, property/derived
bindings, `computed`, `createActionSchema`, `schedule("frame")`, `onDispose`, and
`onClick` own rendering and interaction. No canvas, WebGL, manual DOM patching,
custom animation loop, simulation, socket, or replay is added. The separate
[2026-10-15 keyboard fixture](KEYBOARD_INPUT.md) adds mock intentions and adopts
the approved framework reset fix; it does not implement gameplay.
The local fixture state is not a production authoritative-state/replay boundary.

Floors retain cell keys. Obstacles and players share ground-depth ordering with
stable layer/ID ties. Sample updates replace player objects with the same keys,
change both positions and Jesse's example lives, and preserve floor/obstacle
state. Rel3c reuses the existing entity DOM, including depth-order moves.
The button toggles back to the initial state; it does not implement movement or
damage. Names render as isolated, automatically directed DOM text. Placeholder
characters differ by color and silhouette; there are no removed P1–P4 badges.
No lobby Host status is invented for the arena fixture.

A view-owned `ResizeObserver` measures the actual host content box and sends only
finite width/height numbers to a synchronous action. It starts through the scoped
frame scheduler and disconnects on disposal. Resize updates local presentation
only; it does not change logical scene data or reconstruct entities.

## Layout and dependencies

The [Approved viewport policy](../art/STYLE_GUIDE.md#approved-viewport-and-scaling)
sets the 1280 × 720 stage, uniform fit capped at 2×, 96-pixel HUD band, and
288-pixel side reservation. The fixture preserves those regions and at least
32 pixels around all sprite frames. Chat has reserved space, not an implemented
chat component. The smaller-window suggestion is noninteractive in a 64-pixel
unscaled band above the stage; below target, the stage fits the remaining content
height. At FHD/reference/minimum content sizes the scale is 1.5/1/0.8.

The [coordinate contract](CONVENTIONS.md#approved-coordinate-units-and-anchors)
and [frame/anchor contract](../art/ASSETS.md#7-approved-export-and-animation-contract)
govern display arithmetic. Player frames are 48 × 64 anchored at 24/56; floors
64 × 32 at 32/16; walls/blocks 64 × 64 at 32/48. Placeholder solids are deliberately
low. Final-art occlusion, hazards, pickup readability, and RV overhang remain
unverified. No production layout, final artwork, or downloaded font is added.
The Approved body font stack currently uses available system fallbacks; actual
same-origin font files, licensing, shaping, and font-loading checks remain work.

## Run and repeat checks

Follow the [root setup/run instructions](../../README.md#run-the-frontend-shell).
For this local display only, `npm run dev` is sufficient; open
http://127.0.0.1:5173/ and use **Apply sample update** / **Reset sample**.
`npm run build` followed by `npm run preview` serves the built fixture on port 4173.

Focused checks (with the pinned Node version):

```sh
node --import tsx --test tests/client/arena.test.ts tests/contracts/common.test.ts
```

The original seven arena tests cover center/anchor arithmetic, fit/cap/letterboxing, frame
overhang, deterministic depth ties, immutable sample replacement, resize
preserving logical scene data, dimension normalization/ownership, and atomic
rejection of invalid inputs. Browser checks must additionally retain references
to `.tile`/`.entity` nodes across sample updates and resizing, inspect corners and
names, and verify observer cleanup on disposal. Static arithmetic alone does not
qualify rendering.

## Verification record

The [2026-10-15 client-foundation review](CLIENT_FOUNDATION.md) adds a focused
resize-input normalization fix, two tests, fresh pinned-runtime install/build/test
evidence, and the exact remaining session/state dependencies. Browser results below
are from 2026-10-14; a separate heart-display follow-up below records the limited
2026-10-15 Chrome checks.

**Environment:** macOS 15.7.1 arm64, Node 24.21.0, npm 11.16.0. The shell defaults
to Node 26.3.0; these checks explicitly used the pinned Node 24 executable.

- `npm run check` and `npm run build` passed.
- The focused command above passed **47 tests**, including **5 arena tests** and
  the existing common-contract fixtures, without live sockets.
- Headless Chrome **155.0.8059.79** and Playwright Firefox **157.0** passed in
  both Vite development and built preview. The in-app Browser runtime reported no
  available browser; checks used the existing temporary Playwright installation
  and browser binaries, without adding project dependencies.
- Each browser/mode checked available CSS content sizes **1920 × 1080**,
  **1280 × 720**, **1024 × 576**, **1366 × 650**, **1800 × 720**, **1024 × 900**,
  **800 × 450**, and **3200 × 1800**. All cells, entity frames, and player labels
  stayed inside the arena; HUD/chat regions remained separate, the stage stayed
  uniformly fitted, no page scrollbars or side-panel/text overflow occurred,
  and smaller-window feedback appeared only below target.
- Sample update/reset and window resizing retained the existing tile/entity DOM
  nodes. Element mutations during sample updates moved existing keyed nodes for
  depth ordering; they introduced no replacement arena nodes. Position bindings
  and the example life label updated successfully.
- Development checks also resized only the host container, confirmed the scene
  state remained unchanged by resize, and triggered hot reload. The replaced app
  was disposed, its observer disconnected, its old root removed, and exactly one
  root/active observer remained. No page or console errors occurred in either mode.
- Screenshots were inspected at minimum and FHD sizes in both browser families,
  and for the smaller-window suggestion. Arabic/Latin example names, player
  heads, all four corner markers, and reserved HUD/chat space were visible.

`git diff --check` and local documentation link/content checks passed at handoff.
These results apply to this two-player placeholder fixture. Headed browser use on
an FHD monitor, browser zoom 125%/150%, DPR 1.25/2, loaded/failing final fonts,
four-player overlap, both production maps, final sprites/RV/hazards, and demanding
frame/layout/paint/resource profiling remain unverified. Controls, networking,
prediction/interpolation, and replay require their separate implementations and
integration checks. This fixture does not qualify R14 or multiplayer acceptance.

## Heart-display review follow-up — 2026-10-15

This is separate from the client-foundation resize fix. Review found that full
and depleted hearts shared one red span, despite the Approved empty-heart color
in STYLE_GUIDE.md. The roster now renders three stable Rel3c-managed spans per
player; derived full/empty classes and glyphs follow the current example lives.
Full slots use `#E63946`; depleted slots use `#2B2B2B`. The parent keeps an
accessible life-count label and the individual glyphs are hidden from assistive
technology to avoid duplicate announcements. These remain CSS/text placeholders.

**Environment checked directly:** macOS **27.0.1**, build **26A434**, Darwin
**27.0.0**, arm64; Node **24.21.0**, npm **11.16.0**. This is today's environment;
the dated October 14 environment record above was not changed.

`npm run check`, all **49** focused arena/common tests, `npm run build`, local
documentation checks, and `git diff --check` passed. A temporary Playwright
harness using system Chrome **155.0.8059.79** checked development on port **5174**
and built preview on **4173**, leaving the existing service on 5173 untouched.
At **1920 × 1080**, **1280 × 720**, and **1024 × 576**, each player retained three
slots. Sample B showed Jesse's two red full slots and one depleted slot with
computed color `rgb(43, 43, 43)`; reset restored all red/full slots. Slot and arena
nodes were retained, labels and cards fit without overflow or page scrollbars,
and no page/console errors occurred. Development disposal removed the view and
disconnected its observer. The updated minimum-size built screenshot was
visually inspected.

The in-app Browser runtime reported no available browser. System Chrome was
checked through the temporary standalone harness, without changing project
dependencies. A Firefox test binary was unavailable, so this change has no fresh
Firefox verification. Zoom/DPR, final artwork/fonts, broader viewport coverage,
and full game/session/performance qualification retain the limits above.

## Keyboard fixture follow-up — 2026-10-15

The side reservation now contains a Rel3c-managed mock text input, bounded mock
intention feedback, and local reset/context controls. The legend moved into the
arena caption; stage dimensions, overhang, keyed scene, and sample update remain
the same. See [KEYBOARD_INPUT.md](KEYBOARD_INPUT.md) for current browser evidence,
the eighth arena test (bounded feedback), exact framework pin, and limitations.
Earlier rendering and heart evidence above remains dated to its actual checks.
