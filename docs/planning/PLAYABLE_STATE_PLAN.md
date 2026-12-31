# Playable-state plan

> Historical record. An audit of 2026-11-11. The first server it mentions was removed on 2026-12-31
> (commit 3dbed29); its files and commands no longer exist. See the
> [current server modules](../technical/ARCHITECTURE.md#current-server-modules).
> Live tests are in [tests/server](../../tests/server/admission.test.ts).

**2026-11-30 decision update:** Bader selected the existing root experience as
Classic and retired the alternate client and movement preview. Section 4.2
records the new decision. Other tasks retain their original status.
[Current routing](../technical/ARCHITECTURE.md#approved-single-classic-client)

**Date:** 2026-11-11. **Status:** Proposed execution plan from an audit of the
working tree. It is not a product approval. Where it replaces an Approved rule,
the implementation session must update the subject document in the same change.

**Tree:** `feat/gameplay-powerups`. On 2026-11-11 `origin/main` (`2c5901e`,
including `400d171` lobby art) was merged as `77c69a0`. The uncommitted
movement, arena, and power-up diff was stashed, the merge was clean, and the
stash applied with no conflict markers. The branch is three commits ahead of
`origin/feat/gameplay-powerups` and has not been pushed. Do not revert the
local diff. This plan replaces the day-by-day split in
[PROJECT_PLAN.md](PROJECT_PLAN.md) as the order of work. It does not reopen
settled product choices except where a task below says so.

**Re-audit after that merge.** Lobby art from main is live on `/`.
`lobby-world.ts` draws the pack through `lobby-art.ts`. A fresh Quick Play
lobby loaded 133 images, 0 broken, from
`/assets/Bombing_Bad_Lobby_Asset_Pack/public/`. Movement, damage, ready, and
the arena frame loop are unchanged by the merge. `npm test` was run again
after the merge; the result is in section E.

**Audit limits.** Before the merge, `npm test` passed 715 tests. After the
merge and stash restore it passed 717 tests, 0 failures, about 15 seconds. Browser checks used the Vite client at `http://127.0.0.1:5173/`
and the dev server on `127.0.0.1:3000`. One player joined Quick Play, a
same-keyboard second player joined, and the match reached the Super Meth Lab
with the timer running. Bombs, flames, pickups, damage, and death were not
played in the browser. Focused Chrome FPS and CPU were not measured: in the
automation browser, `requestAnimationFrame` and `setTimeout` were clamped
(about 1.3 frames per second, and a 2 second timer took 4.5 seconds) while a
50 ms JavaScript loop still ran at full speed. Treat frame-cost conclusions
below as code findings unless a task says they were observed on screen.

## A. Current project status

The game is playable enough to enter a lobby and start a match. It is not yet
a polished Bomberman match.

**Works in this tree**

- Nickname entry, Quick Play, room code, host map size (15/13/11), destination
  (lab or desert), and public/private controls on `/`.
- Los Pollos lobby: 12×8 tile floor, furniture collision, one animated avatar,
  chat, and RV boarding. The 2026-11-07 asset pack now supplies the floor,
  counter, tables, chairs, plant, wall modules, signs, and layered RV.
  Logical solids are unchanged.
- Two-player handoff into a live arena. This session showed Walter at the
  top-left inner corner and Jesse at the bottom-right, three hearts each, and
  a countdown timer at about `04:56` shortly after start.
- Authoritative `createMatch` / `stepMatch` at a nominal 60 steps per second,
  with bombs, fuses, chains, flames, three lives, 1,500 ms protection,
  pickups, and a five-minute limit implemented in `src/game/match.ts`.
- Both map image sets are wired in `src/client/arena/map-pieces.ts` and
  `map-pieces.css`. The lab match rendered floor, border, pillars, and crates.
- Local prediction, remote interpolation, and replay capture exist.
- Node tests for movement, match rules, lobby, and the orchestrator pass.

**Broken or unreliable**

- Free movement still stops on pillar corners and can spend a turn continuing
  straight. See section D.
- The drawn character is not the collision box. The 48×64 sprite’s foot anchor
  sits on the movement center, so most of the body is painted above a 0.5-tile
  square.
- The lobby composition is taller than its stage and is clipped at 1920×1080.
- The arena rebuilds the whole scene in JavaScript on every animation frame.
- Walter’s HUD mark is an empty green square. `.identity.walter` has no portrait.
- There is no Ready control. The second player starts a 10 second countdown
  immediately.
- Provisional bomb rain is inside the live step, not behind a flag.
- Three lobby stacks still exist.

**Incomplete**

- Exact per-map wall art layouts (the live grid is still the shared pillar
  pattern).
- Shuffled corners for three and four players. Two players do use opposite
  corners, in join order.
- Mike is missing from the orchestrator’s four-character list.
- Character select, bomb/flame art, and a finished UI specification. The lobby
  theme itself is no longer missing: the pack is integrated, with 19 of 54
  runtime exports left unused on purpose so they do not block corridors.
  The 6.4 MB generated sources still sit under `public/`, so a production
  build would publish them. No separate UI specification beyond
  [STYLE_GUIDE.md](../art/STYLE_GUIDE.md) was found.
- Submission gates: four players, two machines, Chrome and Firefox, a real
  60 FPS profile, replay, and repeated-match cleanup.

## B. Audit findings

### B1. Arena frame loop rebuilds the world every frame

- **Severity:** Critical.
- **Evidence:** Code. Not a CPU percentage. During the live match the idle
  player’s `style` did not change over the observed window, so Rel3c is not
  writing identical transforms. The JavaScript still runs.
- **Root cause:** `src/client/app.ts` calls `getSceneEntities()`,
  `syncSceneEntities()`, and `updateMatchTime()` on every
  `requestAnimationFrame` while the screen is `arena` or `results`.
  `getSceneEntities()` in `src/client/arena/match-consumer.ts` allocates a new
  object for every wall, block, bomb, flame, pickup, and player.
  `syncSceneEntities` in `src/client/state.ts` copies that array into state
  every time. A 15×15 match in this session had 863 DOM nodes, 225 floor
  cells, 164 entities, 92 wall nodes, 70 blocks, and 36 pillar images.
- **Files:** `src/client/app.ts`, `src/client/arena/match-consumer.ts`,
  `src/client/state.ts`, `src/client/screens/arena.ts`,
  `src/client/arena/desert-terrain.ts`.
- **Fix:** Publish static geometry once per match. On later frames, write only
  players, bombs, flames, and pickups whose fields changed. Skip the Rel3c
  action when the timer string is unchanged.

### B2. Hidden floor cells and duplicated walls

- **Severity:** High.
- **Evidence:** `.map-pieces .floor-layer { visibility: hidden }` in
  `map-pieces.css`, while `arena.ts` still creates one tile per cell (225 at
  15×15). Pillars are both `<img class="map-piece">` nodes and `.wall` entity
  nodes. `visibility: hidden` still participates in layout.
- **Root cause:** The piece renderer was added on top of the placeholder grid
  instead of replacing it.
- **Files:** `src/client/screens/arena.ts`, `src/client/arena/desert-terrain.ts`,
  `src/client/arena/map-pieces.css`.
- **Fix:** When a piece set is active, do not create the floor-layer nodes.
  Keep one wall node only if the hitbox overlay needs it; otherwise let the
  piece image be the wall.

### B3. Lobby stage is still clipped; the floor is now real art

- **Severity:** Critical for clipping. Medium for paint cost.
- **Evidence:** Re-checked after the merge at a reported 1920×1080. The
  wrapper scale is still about 1.286. `.lobby-container` is still 1605×1117
  and still sticks out by about 19 pixels (`y = -19`, `bottom = 1099`). No
  document scroll. The world itself fits (864×576). The lobby DOM is now 340
  nodes, 96 floor tiles, and 133 images. None of those images were broken.
  The page requested 36 pack files, about 285 KB. Filters dropped from 22 to
  17, and box-shadows from 90 to 17. `fitStage` is still called with stage
  height 840, while the approved stage is 1280×720.
- **Root cause:** Flex centering still places a composition taller than the
  840-pixel stage inside a shell with `overflow: hidden`. The old per-tile
  gradients are gone. Remaining filters are the counter, tables, chairs,
  plant, and mounted details in `lobby-world.css`. The 96 floor images are
  the integrated art, not leftover placeholders.
- **Files:** `src/client/screens/lobby.ts`, `src/client/screens/screens.css`,
  `src/client/screens/lobby-world.css`, `src/client/screens/lobby-art.ts`.
- **Fix:** Fit the lobby in the 1280×720 stage. Keep the floor images. Remove
  the remaining drop-shadow filters if a focused profile shows they still
  cost frames. Move `sources/generated/` (6.4 MB) out of `public/` so the
  dev server and production build do not publish the raw rasters.

### B4. Sprite sheets are decoded for animations that are not on screen

- **Severity:** High.
- **Evidence:** This match’s resource list included
  `walter_white/idle-purity.png` (2,079 KB, 4608×1024, about 18 MB decoded),
  Jesse’s beanie, phone, and yo sheets, and both `idle.png` and
  `idle.png?v=…` for Walter and Jesse. JS heap was about 153 MB /
  187 MB total. All five walk and idle sheets are also named in
  `lobby-world.css`, so the lobby downloads every character.
- **Root cause:** Variant sheets are unconditional CSS `background-image`s.
  Cache-busting query strings duplicate the base file.
- **Files:** `src/client/arena/arena.css`, `src/client/screens/lobby-world.css`,
  `src/client/arena/player-animation.ts`.
- **Fix:** Reference only the sheet the current pose uses. Keep one URL per
  file. Leave purity, wipe, and fidget sheets out of the match stylesheet
  until that pose is shown.

### B5. No CSS 3D camera

- **Severity:** Low. Recorded so it is not “fixed” later.
- **Evidence:** `src/` has no `perspective`, `rotateX`, `rotateY`, or
  `transform-style`. Lobby height is a `translateY` on the object top. Walter’s
  idle uses a small 2D rotate and scale.
- **Hypothesis rejected:** the choppy lobby is not a hidden 3D scene.

### B6. Movement sticks, and an early turn goes the wrong way

- **Severity:** Critical.
- **Evidence:** Deterministic probe of `movePlayer` on the pillar grid, 60 steps
  per second, speed 3, body half-size 0.25. Holding down from `(2.15, 1.5)`
  moved to `y = 1.75` and then blocked for 44 steps. Walking right, then down,
  from `y = 1.85`, `1.90`, and `1.95` slid further right and never entered the
  downward gap (3 stuck offsets out of 19 sampled). An early down-press at
  `(2.35, 1.5)` while the last heading was right traveled to `x = 2.77` with
  `dy = 0` over 140 ms. That is the `EARLY_TURN_MAX_APPROACH` of 0.42 tile in
  `src/game/movement.ts`.
- **Root cause:** Corner help runs only when the body overlaps exactly two
  lanes and the center is already within 0.2 tile of the clear edge
  (`CORNER_ASSIST_MAX_OFFSET`). Soft recentering runs only inside a corridor
  walled on both sides and only within 0.16 tile. Past those bands the body
  stops flush. The early-turn buffer then spends up to 0.42 tile on the old
  heading, which carries the body past the opening.
- **Files:** `src/game/movement.ts`, `src/game/movement-compat.ts`,
  `src/game/match.ts`, `src/client/arena/movement-sync.ts`,
  `src/server/lobby-movement.ts` (lobby calls `movePlayer` directly).
- **Fix:** Replace combat movement. See section D. Do not add another assist
  constant.

### B7. The sprite does not sit on the collision box

- **Severity:** High.
- **Evidence:** `BODY_SIZE` is 0.5 tile (22 CSS pixels at `TILE_SIZE` 44).
  `FRAMES.player` is 48×64 with anchor `(24, 56)`, and `framePosition` places
  that anchor on the body center. The sprite extends 56 pixels above the
  center and 8 below; the box extends 11 pixels each way. Players steer the
  picture and collide with the box.
- **Files:** `src/client/arena/geometry.ts`, `src/game/movement.ts`,
  `public/assets/players/*/sprite.json`.
- **Fix:** After the grid change, park the foot anchor on the bottom center of
  the occupied cell. Bobbing stays a presentation offset and must not move the
  collision point.

### B8. Damage rules are mostly implemented; bomb rain is live; respawn is not a rule

- **Severity:** High for bomb rain. Medium for hurtbox feel. The “one explosion
  deletes every life” bug was not reproduced.
- **Evidence:** `stepMatch` removes at most one life per player per step, then
  sets `protectedUntilMs` to `now + 1500`. Overlapping flames share that one
  check. Flames last 500 ms, so one blast should not hit twice. Browser
  play of this path was not done. `RAIN_INTERVAL_MS` is 20,000 and the rain
  block in `stepMatch` has no switch. [GAME_RULES.md](../product/GAME_RULES.md)
  section 5 puts bomb rain outside the initial release. Poison, by contrast,
  is the 2026-11-08 requested Lily of the Valley effect and is implemented.
  There is no corner respawn. Section 5 says in-place recovery. Do not add
  respawn.
- **Hypothesis:** a 0.7-tile hurtbox overlaps a neighboring flame cell when the
  center is near a tile edge, so a player who looks safe still loses a life.
  The grid move removes that edge case if damage uses the occupied cell.
- **Files:** `src/game/match.ts`, `src/game/movement.ts`
  (`hurtboxPathTouchesCell`), `src/client/arena/arena.css` (protection is a
  cyan outline only).
- **Fix:** Gate bomb rain off. Add supplied-time tests for one hit per blast,
  no hit during protection, a new hit at the exact expiry, and elimination at
  zero lives with movement and bombs refused. Show protection for the full
  1,500 ms.

### B9. Power-up effects exist; HUD and a few sheets are unfinished

- **Severity:** Medium.
- **Evidence:** Capacity, range, speed, and poison are applied in
  `applyPickup`. Caps are 4 bombs, range 5, speed +30%. Drop rates match the
  2026-11-08 table. PNGs exist under `public/assets/powerups/`. Pickup entities
  use those images and hide the text glyph. Walter’s roster portrait does not.
  Bomb and flame entities are still CSS drawings and an emoji, not illustrated
  sheets. No extra Breaking Bad pickup was found beyond the four named ones.
- **Files:** `src/game/match.ts`, `src/client/arena/arena.css`,
  `src/client/arena/combat-fixture.ts`, `public/assets/powerups/`.
- **Fix:** Point `.identity.walter` at a portrait. Replace bomb and flame
  placeholders when art exists. Do not invent a fifth pickup.

### B10. The map fits the window by letterboxing, then shrinks again

- **Severity:** High.
- **Evidence:** Approved rule in [STYLE_GUIDE.md](../art/STYLE_GUIDE.md): one
  1280×720 stage, `s = min(W/1280, H/720, 2)`, no independent axis scale, no
  cropping the map to fill the window. The arena stage did that at 1920×1080
  (`scale(1.5)`, stage box exactly the viewport, no document scroll). The grid
  was then scaled by `arenaMapScale(15) = 0.797872`, so a 15×15 map sits in a
  box about 1187×747 inside that stage. The lobby does not use the 720-high
  stage (finding B3).
- **Files:** `src/client/arena/geometry.ts`, `src/client/screens/arena.ts`,
  `src/client/screens/lobby.ts`.
- **Fix:** Keep one uniform stage scale. Size the playfield slot to the cells
  that remain after HUD and chat, and choose a tile size that fills that slot
  for 11, 13, and 15. Do not crop and do not scale X and Y differently.

### B11. Matches start with no Ready control

- **Severity:** High. This changes an Approved lobby policy.
- **Evidence:** `GameOrchestrator` sets `countdown` as soon as
  `room.players.length >= 2` (`src/server/orchestrator.ts`). This session
  entered the arena with no Ready button. [LOBBIES.md](../product/LOBBIES.md)
  says players do not signal readiness. The provisional 20 second wait in
  [GAME_RULES.md](../product/GAME_RULES.md) section 1 is also not what the
  orchestrator does.
- **Requested behavior:** countdown begins only when every seated player is
  ready and at least two players are seated. A join or an unready cancels a
  countdown that has not reached the match. Below two players, the room waits.
  The server still owns the deadline. The RV animation still must not start or
  delay the match.
- **Files:** `src/server/orchestrator.ts`, `src/client/screens/lobby.ts`,
  `src/client/session/lifecycle.ts`, `src/shared/protocol/`,
  `docs/product/LOBBIES.md`, `docs/product/GAME_RULES.md`.

### B12. Three lobbies and two room engines

- **Severity:** Medium.
- **2026-11-11 evidence:** `/` showed the Pollos lobby on `/ws` (`createLobbyScreen`).
  `?client=lobby` showed the older entry and roster (`classic-lobby.ts`,
  `styles.css`) on the same socket. `?client=lobby-preview` used `/ws/lobby`,
  `rooms.ts`, and a stepper whose `isSolid` is always false. `map.ts` is only
  used by that older `movement-match.ts`. The live match uses `match.ts`.
- **Decision update:** Keep `/` and the orchestrator as Classic. The
  alternate route retained the older interface in a file named
  `classic-lobby.ts`. Bader's 2026-11-30 consolidation identifies the
  alternate restaurant-art entry as Modern and retires it and the preview.

### B13. Map generation is duplicated, and layouts are still pillars

- **Severity:** Medium.
- **Evidence:** `match.ts` `isWall` and `map.ts` `isFixedWall` both draw a
  border plus even pillars. `createMatch` does not call `generateMap`.
  [MAP_PIECES.md](../art/MAP_PIECES.md) says the current PNG sets are the live
  art. [ASSETS.md](../art/ASSETS.md) still says those exports are pending.
  No CSS 3D map pack is in this checkout.
- **Fix:** One wall function. When a newer art pack arrives, swap images and
  CSS only. Collision cells stay the server grid. Update the stale ASSETS
  sentence so it matches the files in `public/assets/arena/`.

### B14. Other confirmed gaps

- **Spawn shuffle:** `createMatch` assigns `cornerSpawns()[index]`. Three and
  four players are not shuffled. Approved in GAME_RULES section 10.
- **Roster:** orchestrator `CHARACTERS` is Walter, Jesse, Hank, Gus. Mike’s
  sprites exist and are not assigned.
- **Dev copy in the match UI:** the same-keyboard instructions render in the
  lobby and the arena. Fine for local testing; hide them from a normal match.
- **Server tick:** `setInterval(1000/60)` can bunch callbacks if a step runs
  long. Not observed. Replace with a deadline accumulator when touching the
  orchestrator.
- **Input expiry:** a direction dies 500 ms after the last accepted message.
  A stalled frame can stop a held key. The grid stepper should keep the held
  direction across a late frame instead of inventing a slide.

## C. Implementation roadmap

Each task lists the work, the files, dependencies, acceptance, priority, and
size. S is under a day, M is one to two days, L is a focused multi-day change.
Do the tasks in the listed order unless a dependency says otherwise.

### Phase 1 — Stabilization and performance

**1.1 Record a focused-browser baseline before changing frames.**  
Files: none, or a short note appended to section E.  
Depends on: a normal Chrome or Firefox window, not the automation browser.  
Accept when: idle lobby, idle 15×15 match, and two players moving each have
FPS, CPU, and a Performance panel breakdown (scripting, layout, paint).  
Priority: Critical. Size: S.

**1.2 Publish dynamic entities only.**  
In `app.ts`, do not call `syncSceneEntities` with a freshly built wall list.
Split `getSceneEntities` into a static snapshot (walls, blocks, map size) and
a dynamic snapshot (players, bombs, flames, pickups, warnings). Dispatch the
static snapshot on `game:start` and when a block is removed. Dispatch a
dynamic snapshot only when a compared field changes. Skip `updateMatchTime`
when the `mm:ss` string is the same.  
Files: `src/client/app.ts`, `src/client/arena/match-consumer.ts`,
`src/client/state.ts`.  
Depends on: 1.1 so the before/after is real.  
Accept when: an idle match updates the timer once per second and does not
replace wall or block state between seconds; a moving local player updates
that player only.  
Priority: Critical. Size: M.

**1.3 Delete the hidden placeholder grid.**  
Stop creating `.floor-layer` tiles when map pieces are active. Draw each wall
once.  
Files: `src/client/screens/arena.ts`, `src/client/arena/desert-terrain.ts`.  
Depends on: 1.2.  
Accept when: a 15×15 match no longer contains 225 hidden `.tile` nodes, pillars
are not doubled, and the lab and desert fixtures still show the correct cells.  
Priority: High. Size: M.

**1.4 Fit the lobby stage without discarding the new art.**  
The floor, furniture, and RV images from `lobby-art.ts` stay. Change the
lobby fit height from 840 to 720 and tighten the header, options, world, and
chat until `.lobby-container` lies inside the stage at 1920×1080, 1280×720,
and 1024×576. Drop the remaining `filter: drop-shadow` rules on furniture
and details. Move the pack’s `sources/generated/` rasters out of `public/`.
(2026-12-23: moved; pack sources, preview and README are now in
`assets/source/environments/lobby-pack/`.)
Files: `lobby-world.css`, `lobby.ts`, `screens.css`,
`public/assets/Bombing_Bad_Lobby_Asset_Pack/sources/generated/`.  
Depends on: none. Can run beside 1.2.  
Accept when: container bounds are inside the viewport at those three sizes,
document scroll size equals the viewport, the 133 lobby images still load,
and walking still collides with the counter and the RV.  
Priority: Critical. Size: M.

**1.5 Load the sheet that is on screen.**  
Remove duplicate `?v=` URLs. Do not list purity, wipe, tie, smile, beanie,
phone, or yo sheets on the base idle rule. Add Walter’s portrait on
`.identity.walter`.  
Files: `arena.css`, `lobby-world.css`.  
Depends on: none.  
Accept when: a Walter-and-Jesse match does not request `idle-purity.png` or
the Jesse fidget sheets, and Walter’s HUD mark is the portrait.  
Priority: High. Size: S.

### Phase 2 — Grid movement

**2.1 Add a combat stepper and stop using the sweep for matches.**  
New module, for example `src/game/grid-movement.ts`. Pure, no clock. State is
the occupied cell, the committed direction, progress from 0 to 1 along that
edge, and a short input buffer. See section D for the rules. `stepMatch` calls
it. Lobby walking keeps a small slide helper and must not import the grid
stepper. Leave `movement.ts` in place until lobby and the old tests have a
home, then delete the assist, soft-align, and early-turn branches.  
Files: new stepper, `src/game/match.ts`, `src/game/movement-compat.ts`,
`src/server/lobby-movement.ts`, `tests/game/movement.test.ts`.  
Depends on: phase 1 only so playtests are measurable. The stepper itself does
not depend on the DOM work.  
Accept when: from any in-progress offset, a held turn that reaches a center
with an open next cell takes that cell; a blocked turn stops on the center
instead of freezing on a corner; speed 3 still crosses one tile in about
333 ms of logical time; bombs and walls cannot be skipped at speed 3.9.  
Priority: Critical. Size: L.

**2.2 Drive prediction from the same stepper.**  
`LocalMovementPredictor` replays unacknowledged directions through the grid
stepper. Delete the 0.42-tile early-turn path. Keep the server authoritative.
Snap only when the server cell disagrees; do not blend a free-position error
that the new model cannot produce.  
Files: `src/client/arena/movement-sync.ts`, `src/client/input/controller.ts`.  
Depends on: 2.1.  
Accept when: a local client and `stepMatch`, given the same directions and
logical times, land on the same cell. A 150 ms stall does not expire a key
that is still held.  
Priority: Critical. Size: M.

**2.3 Interpolate the sprite between centers.**  
Render `from + (to - from) * progress`. Foot anchor on the cell’s bottom
center. Walk frames and Walter’s breath read progress or display time and do
not change the cell. Remote players interpolate published progress.  
Files: `src/client/arena/geometry.ts`, `src/client/screens/arena.ts`,
`src/client/arena/match-consumer.ts`.  
Depends on: 2.1 and 1.2.  
Accept when: motion on screen is continuous, the sprite’s feet stay on the
cell, and a corner turn never leaves the body overlapping a wall sprite.  
Priority: Critical. Size: M.

### Phase 3 — Combat rules

**3.1 Turn bomb rain off and lock the life tests.**  
Remove the rain branch from the default step, or require an explicit match
option that the orchestrator does not set. Add tests: one life from a blast
that covers the player; one life when two flames overlap on the same step; no
life while `matchTimeMs < protectedUntilMs`; a life at the exact expiry if a
flame is present; the third life eliminates, refuses movement and bombs, and
does not move the player to another corner.  
Files: `src/game/match.ts`, `tests/game/match.test.ts`, GAME_RULES if the rain
comment still says the feature is only provisional.  
Depends on: 2.1, because damage should use the occupied cell of the new
stepper.  
Accept when: those tests pass and a two-player browser match loses exactly one
life from one bomb.  
Priority: High. Size: M.

**3.2 Protection and poison on the sprite.**  
Drive the protected class from server time for the whole 1,500 ms, including
between snapshots. Keep the poison slowdown and the range reduction already in
`stepMatch`. A second poison refreshes the timer and does not stack.  
Files: `match-consumer.ts`, `arena.css`.  
Depends on: 3.1.  
Accept when: the outline is visible for the full protection window and a
poisoned player’s published speed is 80% of the current level.  
Priority: Medium. Size: S.

**3.3 Pickup pass.**  
Confirm the four PNGs are the images on the cell. Do not add items. Re-check
the caps after the grid move, because collection should be “same cell” rather
than a 0.7 radius around a free center.  
Files: `match.ts`, `arena.css`.  
Depends on: 2.1.  
Accept when: each of the four kinds changes the published stat once, a fifth
copy at the cap is consumed with no further change, and a flame destroys an
existing pickup.  
Priority: Medium. Size: S.

### Phase 4 — Lobby lifecycle

**4.1 Ready gate.**  
Each seated player sends a ready boolean. The server starts the existing 10
second countdown only when the count is at least 2 and every current member is
ready. A new member is not ready and cancels an in-progress countdown. Leaving
below 2 cancels it. The host’s map and size lock when the countdown starts, as
they do now. Update LOBBIES and GAME_RULES in the same change so the automatic
two-player start and the “no ready signal” sentence are not left in force.  
Files: orchestrator, lobby screen, session lifecycle, protocol validators,
`docs/product/LOBBIES.md`, `docs/product/GAME_RULES.md`.  
Depends on: 1.4 so the new control is visible.  
Accept when: one player cannot start; two unready players cannot start; both
ready starts one shared countdown; a third join cancels it; the RV still does
not delay `game:start`.  
Priority: High. Size: M.

**4.2 Keep one Classic Client.**

Bader approved the existing `/` flow as Classic on 2026-11-30. The
consolidation retires the alternate restaurant-art entry, the alternate waiting
room, and the separate movement preview. Obsolete bookmarks open Classic.
Owner: Bader. Reviewers: Hussain for runtime and Qasim for gameplay integration.

Depends on: The existing Classic entry, lobby, session, and arena.
The proposed ready gate in 4.1 continues separately.

Accept when: `/` is the only live client entry, `/ws` is the only runtime
game socket, and the Classic room and match transitions pass browser checks.
Priority: Medium. Size: M.

**4.3 Corners and Mike.**  
Shuffle the four corners for three and four players with the match seed.
Assign Mike in the rotation. Two players stay on opposite corners.  
Files: `src/game/match.ts`, `src/server/orchestrator.ts`.  
Depends on: none functional. Do it with 3.1 if that work is already in
`match.ts`.  
Accept when: a fixed seed repeats the same assignment, two-player matches are
diagonal, and a five-join sequence includes Mike.  
Priority: Medium. Size: S.

### Phase 5 — Map art and the playfield slot

**5.1 One tile size for the slot that is actually free.**  
After HUD and chat, compute the largest square tile that fits the selected
column and row count inside the 1280×720 stage. Use it for pieces, sprites,
and hitboxes. Remove the extra `arenaMapScale` shrink once the tile size
itself fits. Keep uniform stage scaling.  
Files: `geometry.ts`, `arena.ts`, `desert-terrain.ts`, `map-pieces.css`.  
Depends on: 1.3 and 2.3.  
Accept when: 11, 13, and 15 all sit fully inside the stage at 1024×576 and
1920×1080, with no page scroll and no stretched tiles.  
Priority: High. Size: M.

**5.2 Art swap is images and CSS, not a new coordinate system.**  
The checkout has no newer CSS-transformed map to merge. The live art is
`public/assets/arena/super_meth_lab/` and `desert_rv/`. If a newer pack is
added, it replaces `floor.png`, `wall.png`, `block.png`, and the border or
frame, and it keeps one image per cell. Do not rotate the collision grid.
Correct the ASSETS.md sentences that still say these exports are pending.
Per-map sculpted walls stay postponed until a layout is actually chosen.  
Files: `public/assets/arena/`, `map-pieces.css`, `docs/art/ASSETS.md`,
`docs/art/MAP_PIECES.md`.  
Depends on: 5.1.  
Accept when: both destinations render, server walls still match the pictures,
and the docs describe the files that are shipped.  
Priority: Medium. Size: M, or S if no new pack arrives.

### Phase 6 — UI

**6.1 Finish the lobby chrome around the integrated pack.**  
The Pollos floor, counter, furniture, and RV are already the live theme. See
[LOBBY_ASSET_INTEGRATION.md](../technical/LOBBY_ASSET_INTEGRATION.md). Do not
build a second lobby or replace those images. Add the ready control, keep the
room code fully visible, and hide the same-keyboard instructions unless the
partner control is enabled. There is still no separate UI specification beyond
the style guide.  
Files: `screens.css`, `lobby.ts`.  
Depends on: 1.4 and 4.1.  
Accept when: code, count, ready, map choice, and chat are readable at the
three viewport sizes, the asset-pack scene is still the one on screen, and
the test partner is not required to play.  
Priority: Medium. Size: S.

**6.2 HUD portraits and combat placeholders.**  
Walter portrait from 1.5. Jesse, Hank, Gus, and Mike already have portrait
URLs; check that `background-size: cover` does not crop the face out of the
32-pixel box. Leave bomb and flame as CSS until real sheets exist, then swap
the glyph for the sheet without moving the cell.  
Files: `arena.css`.  
Depends on: 1.5.  
Accept when: all five identities show a face, and a bomb still occupies one
cell.  
Priority: Medium. Size: S.

### Phase 7 — Proof

**7.1 Browser match.**  
Two browsers, then four. Place a bomb, escape the corner, take one hit, pick
up each stat, finish by elimination and by the timer. Watch the replay. Leave
and rematch.  
Depends on: phases 2 through 4.  
Accept when: both clients show the same cells and the same winner, and the
replay shows that match without a socket.  
Priority: Critical. Size: M.

**7.2 Performance proof.**  
Repeat 1.1 after the frame and asset changes.  
Accept when: idle lobby and idle match stay near 60 FPS on the same machine
that produced the baseline, scripting time drops, and the heap no longer
holds the unused sheets. Record the numbers in section E. Do not claim 60 FPS
without that capture.  
Priority: Critical. Size: S.

## D. Movement decision

**Use grid-centered movement for combat. Keep a plain slide for the lobby.**

The current combat move is free motion of a 0.5-tile square, plus three
patches: 0.2-tile corner help, 0.16-tile corridor recentering, and a 140 ms
early turn that may continue on the previous heading for up to 0.42 tile.
Those patches are the whole special-case half of `movePlayer`. The probe in
B6 shows they still miss ordinary pillar approaches, and the early turn moves
the player away from the opening they just pressed. The sprite anchor in B7
makes the picture disagree with the box, so the miss feels like the character
is caught on an invisible corner.

A further free-movement patch would raise the assist distance until the body
slides along a wall into any one-tile gap. That can be made to work, and it
preserves the Approved “continuous movement” sentence. It keeps fractional
positions, swept queries, prediction disagreement, and the sprite-versus-box
problem. The project has already tuned this path three times
(0.7 body, then 0.5 body, then soft align and the early buffer) without the
Bomberman feel.

Grid movement matches the maps that are actually generated. Every legal stop
is a cell center. A turn is accepted only at a center, from a buffer of about
120 ms before arrival and about 80 ms after the center is passed. If the
buffered direction’s next cell is open, that becomes the new edge. If not, the
previous direction continues when its next cell is open. Otherwise the player
stops on the center. Progress along the edge is `speed * dt / tile`, so the
sprite moves every frame and the server still steps in logical time. Bombs
block the cell. The placer may finish the exit onto a neighboring center.
Players do not block each other. Damage is the cell you occupy or are
crossing, which is separate from the clearance check and is stable. Animation
and breathing stay on the sprite.

Lobby furniture is not a pillar grid. The restaurant should keep a simple
body slide with no corner buffer. Sharing today’s `movePlayer` with combat is
why every combat experiment also risks the lobby.

This replaces the Approved continuous-body paragraph in GAME_RULES section 4.
The implementation change has to say that, with the date and the reason
(corner stops and the early-turn overshoot measured on 2026-11-11). Speed
stays 3 tiles per second. Cardinal keys and last-pressed priority stay.

## E. Performance baseline and targets

| Measure | This audit | Target after phase 1 and 7.2 |
| --- | --- | --- |
| Focused FPS and CPU | Not measured. Automation frames were clamped. | About 60 FPS idle and while moving, on the same window used for the baseline |
| Arena DOM, 15×15, two players | 863 nodes, 225 hidden floor tiles, 92 wall nodes plus 36 pillar images | Floor tiles gone; one node per wall; dynamic updates do not rewrite static nodes |
| Arena frame work | Full entity list allocated and assigned every animation frame | No Rel3c scene action on an unchanged frame; timer action once per displayed second |
| Lobby DOM, after the art merge | 340 nodes, 96 floor images, 133 images total, 17 drop-shadows, 17 box-shadows, 0 broken images, about 285 KB transferred | Same art, container inside the viewport, generated sources not served |
| Lobby fit at 1920×1080 | Container still overflowed about 19 px top and bottom. No document scroll | Container inside the viewport at 1024×576, 1280×720, and 1920×1080 |
| Network and heap | Purity sheet 2,079 KB plus Jesse fidget sheets; heap about 153 MB in that match | Those sheets absent until used; heap lower on a fresh match |
| Server | Not profiled. Match interval is `setInterval(1000/60)`; lobby step is 30 Hz and publishes only when positions change | Tick deadline does not stack callbacks |
| Tests after the merge | 717 passed, 0 failed | Same, plus the browser checks in section F |

How to verify: Chrome Performance, focused window, 1920×1080, 10 seconds idle
lobby, 10 seconds idle match, 10 seconds with two players moving and one bomb.
Record FPS, scripting time, layout, and paint. Repeat at 1024×576.

## F. Final validation

- One player in a private lobby sees the code, cannot start, and is not clipped.
- Two players both ready: one shared countdown, then the same map.
- A third player joining during countdown cancels it until they are ready.
- WASD and arrows turn at intersections, including a press slightly early and
  slightly late. Holding into a wall stops on a center. Nobody sticks on a
  pillar corner.
- A placed bomb blocks other players and lets the owner leave that cell. The
  blast removes one life, protection lasts 1,500 ms, and the third life
  eliminates in place.
- Each pickup changes the matching stat and respects its cap. Poison slows and
  shortens new bombs without stacking.
- 11×11, 13×13, and 15×15, lab and desert, fit 1024×576 and 1920×1080 with one
  scale factor and no page scroll.
- Four clients agree on positions and the winner. Replay plays offline. Leave
  and rematch clear the previous match.
- The performance capture in section E meets the targets on a focused browser.
- `npm test` and `npm run check` pass, and `git diff --check` is clean.

## Five urgent actions

1. Measure a focused Chrome lobby and match, then stop the per-frame scene
   replacement and the unused sprite downloads.
2. Fit the lobby inside the 720-high stage. Keep the merged floor and furniture art.
3. Replace combat movement with the grid stepper in section D. Do not tune the
   0.2 / 0.16 / 140 ms patches again.
4. Turn off bomb rain and prove one-hit protection in tests and in a browser
   match.
5. Start matches from an all-ready gate of at least two players, and delete the
   classic and preview lobbies once that gate is on `/`.

**Movement architecture:** grid-centered combat between tile centers, with a
short turn buffer and continuous visual interpolation. Lobby walking stays a
simple slide.
