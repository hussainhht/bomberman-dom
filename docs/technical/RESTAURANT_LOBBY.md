# Los Pollos restaurant redesign

## Current restaurant and forecourt, 2026-12-23

The user requested a new restaurant and a clearer dining layout. The shared
20 × 10 grid still uses 56 CSS pixels per tile. Two static paintings cover the
15-column restaurant and five-column forecourt. See the [source files,
generation prompts and WebP exports](../../assets/source/environments/pollos-restaurant/SOURCE.md).
The layered RV and keyed players remain independent of the paintings. The
camera scales them together to cover the screen and follows the local player
on cropped axes. Solo play uses the same floating plates
as an online room, with **Start** in place of Ready and no room code. Touch controls float over the floor. The logical 200 tiles remain available to movement and tests.

Esc or the gear opens sound, display, key bindings and Leave Lobby. The
settings panel shares the arena preferences. Opening it releases movement.
Esc closes chat first when typing. Lobby settings do not pause the countdown.

Four red booths sit in two rows by the windows. The counter occupies the
northeast corner. The old dividers, columns, loose chairs and pickup extension
have no remaining collision. Local bots walk along the counter, lower dining
aisle and exit side. Ordinary walking stops inside the restaurant. Boarding
uses the east doorway at (14.5, 6.5), crosses the stripes and turns up to the
RV door. The server still owns multiplayer movement and match start. The
browser-only build uses the same footprints and retains immediate Start.

Since 2026-12-24 the [shared geometry](../../src/shared/lobby-world.ts) measures each
wall, booth, plant and the counter on the painting, in fractions of a tile, and a
person's feet are 0.54 × 0.26 tile. Nobody walks over furniture or stops in front of
empty floor. Names stand above the characters without a box. Check the [swept movement and boarding tests](../../tests/client/lobby-world.test.ts)
and [art sizing tests](../../tests/client/lobby-art.test.ts) when replacing
either painting. The [browser test](../../tests/browser/lobby-game.ts) checks
image decoding, persistent nodes, viewport coverage, settings, boarding and departure.

## Historical layout and verification, November 2026

The following record describes the earlier modular artwork and geometry.

Implemented 2026-11-09 under the user's follow-up restaurant redesign request,
using the supplied current-lobby screenshot and restaurant photograph. This
replaces the earlier 12 × 8 composition documented in
[the fullscreen record](FULLSCREEN_LOBBY.md). It is a user-authorized lobby
layout, with final shared-art acceptance still pending.

### Composition and artwork

The shared lobby is 20 × 10 tiles at 56 CSS pixels per tile. Its western 15
columns form the restaurant; the eastern five form the RV forecourt: 75/25 of
the floor width. Four blue/red booths sit inside the left dining room, separated
by blue dividers with red rails. A separate table and two chairs occupy the
front dining area. Cream tiles have grout and occasional blue diamond insets.
The back wall has windows, lamps and a clock; cream columns and blue wainscot
tie the room together. The front stays open as a cutaway.

The right service area contains a five-tile counter, a connected corner return,
two registers, condiments, ventilation, soda equipment, branding and two menu
boards. Counter modules repeat at normal size, with the final module cropped;
making the counter longer does not enlarge its depth or equipment. The RV is
visible in its compact reserved bay throughout waiting. A marked exit, mat,
forecourt transition and departure gate connect it to the restaurant.

**2026-12-23:** Pack sources and preview now live in
[`assets/source/environments/lobby-pack/`](../../assets/source/environments/lobby-pack/README.md).

All PNGs retain their original paths in
[`public/assets/Bombing_Bad_Lobby_Asset_Pack/`](../../public/assets/Bombing_Bad_Lobby_Asset_Pack/).
Reused art includes cream/kitchen/pavement/transition tiles; wall, glass and trim
modules; `booth-red`, `service-counter`, `counter-corner`, `kitchen-partition`,
`dining-large`, `chair-red`; restaurant sign, menus, registers, clock, posters,
vent, dispenser, trays, condiments, lamps, plant, bin and mat. Registered RV body,
shadow, door and occlusion layers retain their common canvas and metadata anchors.
All five existing characters keep their idle/walk sheets and foot anchors.

The pack has no blue booth or long blue divider/cream-column PNG. Clipped copies
of the existing booth/wall/counter images supply the reference's color direction,
preserving tables, rails, outlines and shadows. Isolated CSS supplies divider and
column faces plus tile grout/insets; original trim sits over the architecture.
No raster artwork was created, stretched or overwritten. Smooth sampling follows
the existing approved art direction. These treatments remain approximations;
dedicated blue furniture and architectural artwork would improve the finish.

One uniform camera fits the complete floor, reserving space for the independent
HUD. Repeating interior coverage and the facade extend the same building into
extra viewport space. The previous outside booths and red service yard are gone.
Portrait fits the entire wide scene at a small scale; it is a fallback, not a
separate mobile composition.

### Movement, layers and lifetime

`src/shared/lobby-world.ts` owns furniture/wall footprints, spawns, exit and RV
anchors. The default server still calls the same sequenced movement stepper and
`movePlayer` with the shared solid-cell query: 0.7-tile bodies, speed 3, 50 ms
steps, 100 ms refresh and 500 ms stale-input stop. Clients send directions and
sequences only. Ordinary movement stays inside the restaurant, stopping before
the visible boarding gate. (The separate preview and its 12 × 8 bounds were removed
later.)

The existing cosmetic breadth-first boarding route uses the same footprints,
with only the exit's two exterior approach rows opened. It checks initial axis
alignment for off-center positions, reaches the forecourt approach and then
enters the registered RV threshold/portal. It is presentation, not another
authoritative movement engine. The final 3,000 ms still use the existing server
deadline: 2,000 ms boarding, then 1,000 ms departure. Only `game:start` enters
combat. Combat grids, match rules, replay and match scheduling are untouched.

Static tiles/objects remain mounted. Rel3c keyed rows retain avatars and portal
passengers; only bound presentation fields change. Ground Y controls depth.
The floor, architecture, furniture, avatars, RV portal/foreground and screen HUD
keep separate responsibilities. No new frame driver, listeners, subscription,
network message, framework or dependency was added. Existing chat acknowledgements,
focus/input resets, host permissions, cancellation and disposal remain in use.

### Changed files

| Files | Purpose |
| --- | --- |
| `src/shared/lobby-world.ts` | Restaurant geometry, footprints, spawns and boarding routes |
| `src/server/lobby-movement.ts` | Preserve the independent preview's bounds |
| `src/client/screens/lobby-art.ts` | Asset selection, anchors, counter modules and details |
| `src/client/screens/lobby-world.ts`, `lobby-world.css` | Retained layered scene, color variants, architecture, exit and gate |
| `src/client/screens/lobby-environment.ts`, `lobby-viewport.ts`, `lobby.css`, `lobby.ts` | Viewport coverage and uniform camera fitting; retain HUD/chat |
| `tests/client/lobby-world.test.ts`, `lobby-art.test.ts`, `lobby-viewport.test.ts`, `lobby-integration.test.ts` | Geometry, image contracts, responsive camera and real socket checks |
| `tests/browser/lobby-game.ts` | New tile count, selectable destination and separate artifacts |
| `README.md`, `docs/README.md`, `docs/product/LOBBIES.md`, `docs/technical/INTERACTIVE_LOBBY.md`, `FULLSCREEN_LOBBY.md`, `LOBBY_ASSET_INTEGRATION.md`, this record | Current implementation pointers and superseded historical geometry |

### Verification

Checks use Node 24.21.0 / npm 11.16.0 and the built frontend served by the Node
application. No dependency/lockfile changes. Artifacts remain ignored under
`test-results/`.

| Executed check | Result |
| --- | --- |
| `npm run check` | PASS, three strict TypeScript projects |
| `tsx --test --test-concurrency=1 "tests/**/*.test.ts"` | PASS, 707 tests; 13 focused art/geometry/socket checks rerun after furniture refinement |
| `npm run build` | PASS, 135 modules |
| `npm run test:browser:lobby -- --map=super_meth_lab` | PASS, Chromium 151.0.7922.34, four real browser clients |
| `npm run test:browser:lobby -- --browser=firefox` | PASS, Firefox 157.0, four real browser clients, Desert RV |
| Local Markdown links / `git diff --check` | PASS, 186 relative links in seven changed documents; no whitespace errors |

The unit checks sweep bodies into walls, booths, dividers, columns, counter and
gate; every walkable tile and off-center samples have clear boarding routes
through the exit. Real WebSocket clients agree on movement and the gate stop.
Browser runs cover seven sizes from 390 × 844 to 2560 × 1080, uniform fitting,
whole-world bounds/no vertical page scrolling, loaded textures, retained nodes,
four facings, chat/focus/rates, host controls, synchronized movement, cancellation,
reduced motion, RV portal occlusion, departure, selected-map starts and real arena
bombs/movement. Chromium also freezes/resumes a client across match start.
Both runs finish with zero page/console errors. Desktop, FHD, portrait,
four-player and portal screenshots were inspected against the supplied references.

Chromium's two-second four-browser walking sample measured median 16.7 ms,
p95 16.8 ms, with 0/120 intervals over 25 ms. Concurrent four-window headless
Firefox measured median 116.66 ms, p95 216.66 ms, with 16/19 intervals over 25 ms.
A separate warmed Firefox view with three real socket peers measured median
16.66 ms, p95 33.34 ms, with 7/108 intervals over 25 ms. The latter excludes
initial image decoding and uses one rendered view; it is a different workload.
These browser outcomes do not establish sustained 60 FPS. Cross-machine,
OS IME and full replay qualification were not performed for this visual change.

Screenshots and machine-readable reports:

- `test-results/restaurant-lobby-chromium-super_meth_lab-four.png`
- `test-results/restaurant-lobby-chromium-super_meth_lab-portal.png`
- `test-results/restaurant-lobby-firefox-desert_rv-1920.png`
- `test-results/restaurant-lobby-{browser}-{destination}.json`
- `test-results/restaurant-lobby-firefox-single-warm.json`

The independent preview's previously recorded constrained-height chat overlap
remains outside this redesign; see [the earlier evidence](FULLSCREEN_LOBBY.md).

### Restored onto current main — 2026-11-27

Requested by Hussain. `ee07e32` and `ae43289` were applied as a three-way patch
onto `6ea4d36` on branch `recover/restaurant-lobby`. The verification table above
describes the original 2026-11-09 build; these are the differences and checks now.

- Lobby collision uses the current shared footprint (`BODY_HALF_SIZE`, 0.5 tile)
  instead of 0.7, so bodies stop 0.1 tile closer to walls and furniture.
- Host lobby controls use the handler already on main, which includes map size.
- The destination plate gains a map-size control (11, 13, 15), added after the
  original design.
- The shared `.host-badge`, `.chat-sender` and `.chat-text` rules stay in
  `screens.css` for the arena and other screens.

Checks on Node 22.19.0 (the project requires 24, not rechecked there):
`npm run check` and the build pass; `npm test` 722/723, the one failure being the
load-sensitive combat replay test, which passes alone; the four-client browser
acceptance passes in Chromium for both destinations with no console errors.
Firefox and cross-machine play were not checked.
