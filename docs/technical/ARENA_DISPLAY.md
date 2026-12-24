# Placeholder arena display

The legacy stage and reserved chat space described here belong to the development
fixture. See [fullscreen arena](FULLSCREEN_ARENA.md) for live play and replay.

**Names and sprite position — 2026-12-24:** A character now stands inside the tile
the rules put it in: the sprite sits 0.35 tile lower than before. Names are outlined
text without a box, keep a readable size on phones, and move up when two would
overlap ([combat-names.ts](../../src/client/arena/combat-names.ts)).

**Map-size update — 2026-11-07:** Bader retained host-selectable 15×15, 13×13,
and 11×11 including the border, superseding the fixed 15×13 decision;
see [map rules](../product/GAME_RULES.md#7-approved-map-rules-and-layout-direction).
Earlier 13 × 11 implementation descriptions and evidence below retain their
original scope. Alignment and qualification at each selected size remain pending.

**2026-10-30 style update:** All asset groups now follow the
[smooth generated chibi direction](../art/STYLE_GUIDE.md#approved-smooth-art-direction-for-every-asset--2026-10-30).
Earlier pixel-art placeholders, sampling and screenshots below are dated evidence,
not acceptance of the replacement art. Walter's [chibi idle](../art/WALTER_CHIBI_IDLE.md)
is integrated; complete smooth/top-down artwork and browser qualification remain work.

**2026-10-29 direction update:** Bader selected
[top-down presentation](../art/STYLE_GUIDE.md#approved-top-down-presentation--2026-10-29).
The implementation and dated checks below describe the earlier isometric view;
its 64 × 32 basis, fit examples and depth ordering are not the new-view contract.
Renderer/export migration and fresh top-down checks remain pending.

**Implemented:** 2026-10-14 on `feat/arena-display`. **Owner:** Bader.
**Reviewers:** Qasim for coordinates/depth and Hussain for screen/chat fit; team
review pending. This covers the rendering portion of A1/A5 and sections 2–3 of
Bader's local checklist. A5 controls/network integration and M1 remain open.

## Scope and boundaries

The default frontend shows a local 13 × 11 development fixture with 143 floor
cells, sparse walls/blocks, four corner markers, and two example players. The
page and source label the geometry/data as examples. They are neither proposed
production wall layouts nor event/entity wire schemas. Corner markers do not
qualify collision or safe-spawn rules. **Show four players** selects the separately
verified [four-player development sample](#four-player-development-fixture--2026-10-15);
the default two-player data remains available. No server is needed to view this fixture.

`src/client/arena/fixture.ts` owns local fixture types/data. `geometry.ts` projects
cell centers and fractional player-body centers using the then-Approved 64 × 32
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

The original 2026-10-11 viewport policy set the 1280 × 720 stage, uniform fit
capped at 2×, 96-pixel HUD band, and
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

Follow the [setup/run instructions](DEVELOPMENT.md#run-the-frontend-shell).
For this local display only, `npm run dev` is sufficient; open
http://127.0.0.1:5173/ and use **Apply sample update** / **Reset sample**.
`npm run build` followed by `npm run preview` serves the built fixture on port 4173.

Focused checks (with the pinned Node version):

```sh
node --import tsx --test tests/client/arena.test.ts tests/client/input.test.ts tests/contracts/common.test.ts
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

## Four-player development fixture — 2026-10-15

**Owner:** Bader. **Reviewers:** Qasim for anchors/depth and Hussain for HUD/chat
integration; teammate review remains pending. This completes the local checklist's
four-player fixture item, not integrated four-client play or full A5/M1 acceptance.

Use **Show four players**, then **Apply sample update / Reset sample**. Walter,
Jesse, Hank and Gus have distinct CSS body/portrait silhouettes and full text
identities, four 16-character Arabic/Latin development nicknames, and three stable
life slots each. Sample A covers `(1.5, 1.5)`, `(11.5, 1.5)`, `(1.5, 9.5)` and
`(11.5, 9.5)`. Sample B places the four centers one tile apart near the middle,
including an equal-depth pair, and changes Jesse's example lives to two. This is
instant sample replacement, not movement/collision, damage, prediction or valid
production spawn/map data. The original two-player sample, including its names
and updates, is preserved. The sparse development map is unchanged.

`fixtureMode` and optional sample `nameOffset` values are local fixture data, not
wire fields or production phases. Switching mode resets the sample to corners;
it preserves cells/obstacles and the shared player keys. Rel3c property bindings
retain shared player, label, card and life nodes. Added/removed players receive
normal keyed scope creation/disposal. The four-card HUD keeps its identity order
while the world entity list remains sorted by ground depth, layer and stable ID.

The approved 1280 × 720 stage, 96-pixel HUD, 288-pixel chat reservation, 32-pixel
world overhang and player 48 × 64 / 24,56 anchor are unchanged. Four-card layout
uses 18-design-pixel nicknames and 16-pixel heart glyphs; smaller character captions
are secondary text. No nickname truncation/ellipsis is used. Hank/Gus are only
placeholder shape/outfit cues; no final assets or new appearance policy is adopted.

The clustered sample exposed labels sharing the same head space and card order
following the deliberately reordered sample data. Labels now have a separate
Rel3c-keyed overlay above sprites. Hand-picked sample offsets and colored leader
lines separate crowded names without shifting logical centers or sprite frames.
This is a fixture arrangement, **not a general production label-packing policy**.
There are no per-entity DOM measurements, timers or extra display/simulation loop.
The selector sits outside the arena keyboard scope: focusing it stops held
movement, and Space activates the button without sending a bomb.

### Checks and review

Actual environment: macOS **27.0.1** build **26A434**, Darwin **27.0.0** arm64,
explicit Node **24.21.0** / npm **11.16.0**; global runtime configuration and pins
are unchanged. System headless Chrome **155.0.8059.79**, temporary Playwright
**1.64.0** outside the repository. In-app browser discovery returned no available
browser. The existing service on 5173 was preserved; isolated checks used 5174 and
4173. No browser dependency was added.

- `npm run check`, the focused command above (**67 passed**: 11 arena, 14 input,
  42 common), `npm test` (**90 passed**), and `npm run build` passed. Three new
  focused tests cover distinct four-corner examples, mode/crowd snapshot/key and
  input-state preservation, and anchor/leader geometry. Existing keyboard tests
  remain unchanged. Documentation links/content and `git diff --check` passed.
- Chrome development and built preview checked both two/four-player modes, both
  corner/update states, at **1920 × 1080**, **1280 × 720**, **1024 × 576**,
  **1366 × 650**, **1800 × 720**, **1024 × 900**, **800 × 450**, and
  **3200 × 1800** CSS content space. Whole-stage fit, all 143 cells, world frames
  and name bounds, HUD/card/chat containment, correct small-window suggestion,
  full/empty heart colors, ground-anchor centers, stable depth ties, and absence
  of page/panel overflow passed. Name boxes did not overlap each other, bodies or
  selector; essential names remained 18 design pixels. Minimum/FHD corner/crowd
  screenshots were inspected. Below-minimum readability is still unqualified.
- Sample update/reset and resize reused cells/entities/labels/cards/life slots.
  Two/four switches retained the common players, their cards/labels, and floor
  nodes. Added player removal/recreation is expected. Four-player HUD ordering
  stayed stable through sample replacement; foreground sprites did not cover names.
- Trusted keyboard/focus exercises passed in both modes and both dev/build:
  priority/release fallback, aliases, held Space, actual held refresh/stopped
  silence, movement-to-text stop, neutral return/fresh press, and Space on the
  selector. The fuller development input harness additionally passed mock context
  gates/replacement, stale work, synthetic composition/shortcut/blur/hidden cases
  and five disposal/remount cycles with zero public Rel3c resources, active
  ResizeObservers and pending supplied refresh work afterward. No page/console
  errors occurred. See the [keyboard exercise review](KEYBOARD_INPUT.md#four-player-task-keyboard-review--2026-10-15).
- Firefox was attempted again; its Playwright executable is missing. **Fresh
  Firefox rendering/input remains unverified.** No historical pass was reused.

A final source and screenshot review found no blocking defect in this bounded
fixture. It caught tight selector focus-outline spacing below the legend; that
spacing and the heart size were adjusted, then the complete Chrome matrix was
repeated successfully. Arabic shaping/text direction, four distinct silhouettes,
corner heads/feet, clustered names/leaders, and reserved regions were reviewed.
The keyboard review records two wording ambiguities, subsequently resolved by
the label cleanup linked there.

Real four-client synchronization, arbitrary moving-player label packing, hazards/
final-art occlusion, loaded fonts, zoom/DPR variation, ordinary OS browser windows,
native background/IME transitions, replay and performance qualification remain
pending. This rendering fixture adds no networking, simulation or prediction and
does not complete the combined hazard-visibility checkbox or full game acceptance.
