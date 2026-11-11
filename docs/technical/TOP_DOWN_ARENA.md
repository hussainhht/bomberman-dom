# Top-down arena implementation and checks

**Map-size update — 2026-11-07:** Bader retained host-selectable 15×15, 13×13,
and 11×11 including the border, superseding the fixed 15×13 decision;
see [map rules](../product/GAME_RULES.md#7-approved-map-rules-and-layout-direction).
Earlier 13 × 11 implementation descriptions and evidence below retain their
original scope. Alignment and qualification at each selected size remain pending.

**Date:** 2026-11-01. **Owner:** Bader; reviewers Qasim and Hussain.
**Status:** Shared placeholder renderer implemented; visual, artwork, browser and
performance acceptance remain pending. The user authorized this migration and
combat/replay integration work; this record does not approve Open export values,
exact map layouts or Proposed protocol/resource policies.

## Renderer

`src/client/arena/geometry.ts` now projects logical centers directly onto screen
x/right and y/down. Live play, the development fixture and isolated offline replay
use these same helpers. Coordinates and collision rules are unchanged. Entity
ordering follows screen y, then the existing hazard/solid/player layers and stable
IDs. Character frames remain 48 × 64 with the retained 24/56 foot anchor.

The working sample uses 44-pixel square floor, obstacle and flame boxes, centered
at 22/22; grid origin is 280/92 within the existing 992 × 624 arena. The 13 × 11
floor occupies 572 × 484 design pixels. These are **sample settings awaiting
mixed-art review**, not final production exports. Bomb and pickup boxes retain
their existing anchors. CSS placeholders replace diamond floors, walls, flames
and pickup bases; existing original art/manifests are preserved. Typography
samples move to the left of the map to keep the map unobstructed.

The retained 1280 × 720 stage and uniform viewport fitting still reserve HUD/chat
space. Geometry tests check frame bounds with at least 32 design pixels of arena
margin, axis alignment, square hazard coverage and deterministic depth. This
does not qualify text readability, scenery or occlusion at supported viewports.

Replay now parses the authoritative wall-row format instead of treating each row
as a coordinate pair. It also renders a keyed floor layer. This prevents missing
walls and non-finite wall positions in playback.

## Combat and offline replay evidence

The existing default `/ws` orchestrator already calls the real `src/game/match.ts`
rules. This task adds `tests/client/combat-replay-integration.test.ts` against that
path, rather than introducing another combat driver. Four independent local
WebSocket clients join and receive identical initial worlds. The test then checks:

- Movement up changes y without changing x, followed by a confirmed stop.
- A real bomb request succeeds, detonates, publishes flames and removes one life;
  all four clients receive the same damage publication.
- Three departures run the real forfeiture rules and produce the remaining winner.
- Ordered real publications enter the Rel3c capture session. After server shutdown,
  offline playback restores the wall geometry and reproduces players, blocks,
  bombs, flames, pickups, match time and final outcome.

The test accelerates wall-clock scheduling while retaining 60 logical steps per
second. It establishes neither scheduler timing nor browser/network performance.
It does not force a random pickup drop; pickup effects retain their separate
rule-test coverage. Existing tests separately cover rematches and repeated rooms.

Checks run in this workspace on Node 26.3.0:

- `npm run check`: passed.
- `npm run build`: passed.
- `node --import tsx --test 'tests/**/*.test.ts'`: 667 passed, none failed/skipped.
- After adding movement/stop coverage and tightening replay view types, the
  four-client integration test and TypeScript check passed again.

The `node --import tsx` invocation avoids the `tsx` CLI's sandbox-blocked IPC pipe;
socket tests require local listener permission. No dependency was added.

## Remaining acceptance work

Review the sample at `/?fixture=arena`, with four players/combat samples, and in
live play and replay before final exports. Browser discovery returned no available
engines in this session. Actual keyboard/focus interaction, mixed-art occlusion,
Chrome/Firefox, cross-machine play, Node 24 qualification and demanding four-player
live/recording/playback frame/paint/layout/resource profiles remain unverified.

Full multiplayer sign-off also needs protocol unification/review between `/ws`
and `/ws/lobby`, authoritative context/order/duplicate/resource enforcement and
the Approved catch-up scheduler in the combat path. The existing experimental
orchestrator uses per-room intervals; passing these tests does not qualify its
scheduler or all input validation. Exact wall layouts remain postponed and the
Provisional lobby-start policy still needs evaluator clarification through Bader.
No final-art, performance or complete-game claim follows from these checks.

## Movement stall correction — 2026-11-01

Player testing reported sticking during movement. The combat engine advanced a
player only on steps containing movement messages, although the browser refreshes
a held direction every 100 ms. Consequently, most simulation steps stopped the
player. Combat now retains held direction, advances each player once per step,
applies immediate stop/turn inputs, and expires movement after the Approved
500-ms stale-input window. Duplicate/older movement counters cannot restart or
refresh movement; a batch of messages cannot multiply the step's travel budget.
Held-control bookkeeping remains internal to the rules, outside display snapshots.

Bomb placement also stored bomb IDs as exit allowances while the shared movement
helper expects cell keys. It now supplies cell keys so a placer can walk out of
the occupied cell and loses that allowance after leaving; re-entry stays blocked.

Four rule regressions cover continuous travel at 100-ms refresh cadence, stop/
turn/expiry, same-step input batching/stale counters, and bomb escape/re-entry.
The real-client combat/replay test now requires several simulation steps of
movement without another message, rather than merely checking the initial step.
After these fixes, TypeScript and all 671 tests passed on Node 26.3.0. Actual
browser control-feel acceptance remains pending; this does not complete the
separate scheduler/protocol work listed above.

## Hitbox debug shortcut — 2026-11-01

In live play and `/?fixture=arena`, focus the arena and press **H** to toggle
logical hitboxes; press again to hide them. Repeated keydown, composition,
modified shortcuts and text editing do not toggle. The overlay uses keyed Rel3c
bindings and does not change game rules or send network messages.

Cyan squares show the movement helper's 0.7-tile player bodies (eliminated
players are omitted). Yellow solid-cell, pink bomb-cell and red flame-cell
outlines show full tile footprints. Dashed green squares show the current
pickup collection test's center-distance trigger (1.4 tiles across), rather
than the artwork bounds. Overlays follow displayed player positions, including
prediction/interpolation. Offline replay and the separate lobby preview do not
have this toggle. Browser visual/focus acceptance remains pending.

## Desert terrain integration — 2026-11-03

**Superseded 2026-11-06:** Bader selected the [map pieces](../art/MAP_PIECES.md) as the
final maps. The contour renderer below was not merged; it remains on branch
`feat/arena-display` at commit `4a8cde2`.

After accepting the curved-terrain sample, Bader authorized adding it to the map.
The shared live/fixture/replay view now uses sand fill, connected sandstone rims
and the smooth RV for desert presentation. Artwork follows existing fixed-wall
cell unions, with exact-footprint clipping and safe fallback for unknown layouts.
At the time of that art integration, it did not change the 13×11 match rules.
The subsequent connected lobby/arena work passes the selected square size into
live combat. See the source and integration record
for generation commands, checks and remaining native browser/performance limits.
