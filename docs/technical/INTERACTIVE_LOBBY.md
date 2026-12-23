# Interactive default lobby

**2026-11-30 consolidation:** The tiled lobby continues as Classic Lobby at
`/`. References below to a separate preview describe the development setup
at the time. [Current routing](ARCHITECTURE.md#approved-single-classic-client)

**2026-11-09 redesign:** The fullscreen restaurant, HUD and keyboard chat
supersede the design-stage layout below. The user's follow-up request authorizes
new 20 × 10 lobby geometry and matching collisions. The update retained the
existing countdown/boarding timing and combat grids. See
[current implementation and checks](RESTAURANT_LOBBY.md).

Implemented under the user's 2026-11-06 task. The default `/` application now
contains the playable Los Pollos gathering scene and still enters the existing
real Bomberman arena through `/ws`. This is implementation evidence, not a new
team approval of the provisional layout or final artwork.

## State and transport

`createInputController` and `keyboardScope` handle WASD/arrows, newest-held-key
priority, 100 ms intent refresh, editable focus, composition and focus reset.
The session sends the existing `lobby:move` envelope with a room, request counter,
input sequence and direction. It never sends coordinates. `GameOrchestrator`
validates `isLobbyMove`, connection-owned membership and phase before handing
the request to the extracted `createLobbyStepper`.

Both existing server stacks use that same stepper implementation through room
registry, deadline, collision and spawn adapters. The historical preview retains
its empty bounds and old sample slots, avoiding invisible furniture colliders
on its old background. The default product supplies the tile world. The engine
calls `movePlayer` at 1,000/30 ms steps, keeps at most
five catch-up steps and 16 queued intents, rejects stale input sequences, stops
input after 500 ms without refresh and stops immediately on a sequenced release.
Changed positions are published in `room:update.payload.lobby` using the existing
`{columns, rows, positions}` contract. Each publication advances the room revision.
Room departure, match start, deletion and orchestrator disposal remove movement
state. Other players remain non-solid.

The session validates `readLobbyPositions` against membership and ignores stale
or foreign-room revisions before updating Rel3c state. Match movement retains
its own predictor/interpolator and protocol. The lobby presenter uses the existing
`RemotePlayerInterpolator` with a 50 ms buffer and holds on network underrun;
it does not extrapolate a client's position or advance simulation. Presentation
points are checked against the shared body footprint before display.

The existing application frame driver samples lobby presentation as well as
combat. Idle avatars reuse unchanged presentation values; unchanged gathering
frames skip actions. Retained avatar rows update through Rel3c bindings, with
field changes applied to existing rows. There is no per-avatar timer or new
browser simulation. Screen changes reset the shared input controller, retire its
sequence context and retain a healthy socket. Application disposal also closes
that owned socket.

**2026-11-07 movement repair:** The same-keyboard partner now receives its own
`lobby:move` destination after code admission, so arrow-key input reaches the
server while waiting; it still switches to combat intentions at `game:start`.
The 30 Hz lobby step/publication cadence reduces visible holds from the former
50 ms cadence. Lobby-only position publications no longer reassign roster/chat
state through Rel3c; avatar facing, motion and sprite-frame attributes are
reactive bindings. The 50 ms interpolation buffer is unchanged. Native browser
smoothness and network latency still need measurement.

## World and presentation

`src/shared/lobby-world.ts` owns all 96 floor tiles of the provisional 12 × 8
layout, object kinds, solid footprints, four gathering positions, the RV door
and its approach. Restaurant tiles, parking and the marked boarding approach
are individually addressable DOM elements. Solid walls, counter, tables,
chairs, plant and RV use those same footprints for server collision. Dimension
changes must update this shared map rather than independently resizing motion
bounds. Furniture and RV colliders do not enter the combat maps.

The ground stays orthogonal. Manifest-anchored PNG furniture and wall modules,
ground shadows and ground-Y z-index provide depth without rotating the movement
plane. Static objects and floor nodes are constructed once per lobby screen.
Avatar transforms and sprite positions are bound independently. The full world,
chat, code/Copy, count, Host labels, countdown and Leave fit the existing 1280 ×
720 design-stage scaling at 1024 × 576, 1280 × 720 and 1920 × 1080 viewports.

All five actual player `sprite.json` files supply frame dimensions, 24/56 foot
anchor, direction order, sheet widths and frame durations. `animationFrameAt`
handles variable-duration idle sheets, six-frame walks, and single-column
Mike/Hank idles. Existing smooth PNG sheets load through static CSS classes,
as required by Rel3c's prohibition on bound inline URL styles. Nicknames and
appearances come from server identity; the local player has a separate label.
The server's current four-character assignment remains unchanged; the renderer
also supports Mike. Character selection is a separate existing unfinished feature.

The default scene now uses the supplied cream/olive RV's registered body, closed
leaf, open leaf, foreground jamb/step and shadow. Its threshold is pinned to the
existing logical door. A clipped mirror of the same character frame handles the
final 300 ms inside the cabin; the ground representation is hidden during that
interval. The [asset integration record](LOBBY_ASSET_INTEGRATION.md) covers the
inspected pack, unchanged footprints, scale tradeoffs and current verification.
The preview keeps its historical sample artwork and room controls.

## Boarding and match handoff

The default server answers the existing four-timestamp `clock:ping` exchange.
`createClockSync` maps browser monotonic time onto the default server clock.
Until calibration, the latest publication and its receipt time provide a display
anchor. Neither estimate starts a match.

`departurePresentation` still divides the final 3,000 ms of the server deadline
into 2,000 ms boarding and 1,000 ms vehicle departure. The server rejects walking
at that boundary. The client clears held keys, follows a cosmetic breadth-first
route through walkable tiles to the door, walks behind the RV's foreground,
then hides boarded avatars. The RV translates as one entity. Reduced-motion
presentation hides automatic transit while preserving the deadline.

Cancellation restores the authoritative waiting positions and requires fresh
input. Late joins sample the current shared progress, including during departure.
Suspended clients catch up on return. `game:start` immediately routes to the
existing real arena; no animation completion callback can delay it or alter
corner assignments, bombs, combat collision or replay capture.

This task preserves the current default orchestrator's ten-second countdown
triggered by the second player. The preview's separate provisional 20-second
wait / ten-second countdown policy remains separate. This is not a claim that
those older timing policies have been unified.
**Update 2026-12-23:** the live server now applies the 20-second wait before that
countdown; see [GAME_RULES section 1](../product/GAME_RULES.md#1-selected-provisional-lobby-policy). Existing preview host map and
visibility controls remain there; this task adds no new default host controls.

## Changed files

| Existing file | Change |
| --- | --- |
| `src/server/lobby-movement.ts` | Extract registry-adaptable engine; shared collision/spawns; sequenced release and cleanup |
| `src/server/orchestrator.ts` | Default movement and clock dispatch; publication/revisions; movement lifetime |
| `src/client/session/lifecycle.ts` | Validated positions, revisions, clock/deadline, intent delivery and cleanup |
| `src/client/state.ts` | Typed session normalization and lobby presentation state/actions |
| `src/client/app.ts` | Lobby input destination; existing display-driver integration and disposal |
| `src/client/screens/lobby.ts` | Interactive world replaces roster; retained shell/chat/controls; stage fitting |
| `src/client/screens/screens.css` | Fit world and separated chat into the lobby composition |
| `src/client/styles.css` | Remove the preview chat button's inherited arena margin so its composer stays below the log at small sizes |
| `package.json` | Add `test:browser:lobby`; no dependency changes |
| `tests/client/lobby-integration.test.ts` | Four real sessions, intention validation, stop/timeout/departure and late joins |
| `tests/client/session.test.ts` | Stale/foreign/malformed room positions and identity preservation |
| `tests/client/client-app.test.ts` | Account for clock probes separately from join requests and guarantee cleanup |
| `README.md`, `docs/README.md`, `docs/product/LOBBIES.md`, `docs/technical/HUSSAIN_NETWORKING.md` | Current integration and provisional boundaries |

Added: shared `lobby-world.ts`; client `lobby-world.ts`, `lobby-world.css` and
`lobby-presentation.ts`; `tests/client/lobby-world.test.ts`;
`tests/browser/lobby-game.ts`; this record.

## Verification and manual checks

Final checks on 2026-11-06 used Node 24.21.0 / npm 11.16.0 and a freshly built
frontend served by the actual Node application on loopback port 3099.

| Command/check actually run | Result |
| --- | --- |
| `npm run check` | PASS, all three strict TypeScript projects |
| `npm test` | PASS, 693 tests, zero failures/skips; final run 11.49 s |
| `npm run build` | PASS, 129 modules; no new dependency |
| `npm run test:browser:lobby` | PASS, Chromium 151.0.7922.34, four actual browser clients |
| `npm run test:browser:lobby -- --browser=firefox` | PASS, Firefox 157.0, four actual browser clients |
| `npm run test:browser` | PASS, preview in Chromium 156.0.8078.4, five clients, 12/12 checks |
| `git diff --check` and modified-document link check | PASS; 175 local Markdown targets checked |

The default browser runs reported zero page/console errors. The preview test
initially exposed overlap between its chat log and composer at small sizes:
its Send button inherited the arena's 16 px top margin. The scoped margin fix
passes the unchanged preview acceptance suite. A concurrent full test run also
hit the existing accelerated combat/replay test's publication timeout; the
subsequent complete run without parallel type checking passed all 693 tests.
No test assertion was disabled.

Actual short display measurements (2 s per sample, same machine, headless):

| Workload | Intervals | Median ms | p95 ms | Intervals over 25 ms |
| --- | ---: | ---: | ---: | ---: |
| Chromium, four visible browser clients, with timeline capture | 114 | 16.70 | 33.30 | 7 |
| Firefox, four visible browser clients | 26 | 99.98 | 150.00 | 18 |
| Firefox, one rendered client and three real WebSocket movement peers | 92 | 16.66 | 50.00 | 22 |

The Chromium timeline's longest captured animation-frame callback was 2.806 ms;
that is an individual callback measurement across the captured workload, not
complete frame cost. **The strict sustained 60 FPS/no-frame-drop gate has not
passed.** Firefox in particular requires further profiling/optimization. These
measurements establish a real limitation rather than a nominal 60 Hz claim.
JSON reports, screenshots and the Chromium timeline are retained locally under
ignored `test-results/`; cross-machine and sustained performance qualification
remain pending.

Use Node 24.21.0 / npm 11.16.0 from the repository's existing setup. Run
`npm run check`, `npm test`, `npm run build` and `git diff --check`.
The default browser suite is `npm run test:browser:lobby`; add
`-- --browser=firefox` for Firefox. It requires an independently installed
Playwright and browsers; `BROWSER_AUTOMATION_MODULE` may name its absolute ESM
entry, and `BROWSER_TEST_ORIGIN` selects an already running server.
`npm run test:browser` exercises the live Classic flow through `/`.

The default browser suite checks actual WebSockets, all ten idle/walk image
loads, stable tile/object/avatar nodes, three viewport sizes, four facings,
Copy (Chromium), focus reset, chat isolation from movement, shared movement,
four participants, cancellation during boarding, reduced motion, departure,
held-input retirement, real arena movement and a server-published bomb.
Chromium also suspends a client during boarding and resumes it after match start.
It writes screenshots, a short frame-interval sample and a Chromium timeline
under ignored `test-results/`. Individual traced callback durations are not
complete frame cost. These same-machine samples do not certify sustained 60 FPS
or cross-machine/network qualification. Firefox headless with four simultaneously
visible client windows has shown substantial frame gaps and still needs profiling.

To try it manually:

1. Run `npm run dev:server` and `npm run dev` in separate terminals; open `/` at
   `http://127.0.0.1:5173/` in two windows.
2. Enter a nickname in the first, Create Lobby, and try WASD/arrows before a
   second player arrives. Check walls, tables/chairs, counter and RV boundaries.
3. Copy the code; join that code with another nickname in the second window.
   Observe both avatars moving and send a chat message. Typing must stop walking.
4. During the ten-second countdown, the final three seconds board the crew and
   drive the RV away. Keep a key held to verify fresh input is needed in combat.
5. Both windows enter the real arena; click it, move and place bombs with Space.
   Repeat with three/four players. Leave during boarding in a two-player room
   to verify cancellation restores the remaining player's waiting scene.

All five requested feature phases are implemented. Final artwork acceptance,
the older policy/host-control convergence and full performance/network
qualification remain outside this implementation's evidence.
