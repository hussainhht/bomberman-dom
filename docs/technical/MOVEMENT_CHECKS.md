# C5 browser connection and movement hookup: implementation and checks

> Historical record. The server described here was removed on 2026-12-31
> (commit 3dbed29); its files and commands no longer exist. See the
> [current server modules](ARCHITECTURE.md#current-server-modules).
> Live tests: [game/movement.test.ts](../../tests/game/movement.test.ts),
> [game/match.test.ts](../../tests/game/match.test.ts),
> [server/match-delivery.test.ts](../../tests/server/match-delivery.test.ts),
> [client/movement-sync.test.ts](../../tests/client/movement-sync.test.ts).

**Diagonal movement and one body — 2026-12-24, Proposed:** Two held keys move
diagonally at the same total speed, and a player slides along a wall. Terrain,
bombs and players share one 0.7-tile body. The separate damage hurtbox is gone: a
player is in one tile, and a flame hurts only in that tile. Older sizes and
the last-key-wins rule below are history. See
[GAME_RULES.md section 13](../product/GAME_RULES.md#13-proposed-update-2026-12-24),
the [movement tests](../../tests/game/movement.test.ts) and the
[match tests](../../tests/game/match.test.ts).

**Fluid movement follow-up — 2026-11-09:** The shared swept movement helper now
keeps the 0.5-tile movement collider separate from the 0.7-tile damage hurtbox,
adds narrow-lane soft alignment, and carries a short early-turn buffer in the
movement state. The combat server preserves that state through steps and
snapshots; the local predictor consumes it and uses the same helper. The replay
snapshot copier also preserves these fields. Focused
movement, compatibility, input, match, and prediction tests cover corners,
closed lanes, bombs, upgrades, release, and different logical step sizes.
`npm run check`, those 90 focused tests, eight consumer/replay checks, and
`npm run build` passed in this workspace. Native
browser feel, multiplayer latency, and the submission gates remain pending.

**Current footprint update — 2026-11-07:** A user-requested correction uses a
centered 0.5-tile movement body and a separate centered 0.7-tile swept flame
hurtbox. The movement sweep, compatibility adapter, lobby bounds, bomb exit
allowances and debug hitbox share the smaller size. Corner assistance moves
only enough to clear the blocked lane, spending at most 0.2 tile of sideways
travel from the usual speed budget. The historical checks below retain their
original dimensions; current unit/integration tests and Bader/native-browser
review are separate.

**Date:** 2026-10-17. **Owner:** Hussain. **Reviewers:** Bader and Qasim; team
review pending. **Authorization:** the user's scoped C5 task. The working tree was
clean on `feat/websocet` before edits. No bombs, explosions, upgrades, lives,
outcomes, replay, artwork, RV animation, prediction/interpolation or new
dependencies were added. The movement event schemas below are implemented under
that authorization, not formally approved; see
[MESSAGES.md](MESSAGES.md#implemented-movement-slice-c5).

## What exists now

```text
Bader's input controller -> connection.sendMovement -> WebSocket "player:move"
  -> server identifies the connection's player -> admission (shape, claims, match, sequence)
  -> fixed 1,000/60 ms step -> Qasim's movePlayer on the generated map
  -> buildPlayerMovementSnapshot -> "game:update" to every member of that room
  -> client validation -> Rel3c action -> keyed DOM
```

| Piece | Where | Notes |
| --- | --- | --- |
| Movement rules | [movement.ts](../../src/game/movement.ts), `map.ts`, `movementSnapshot.ts`, `seedGen.ts` | Qasim's modules, used unchanged through `generateMap`, `assignSpawns`, `movePlayer`, `buildPlayerMovementSnapshot` and the 500 ms expiry helpers. The adapter contains no wall, block, corner-assistance, speed or body-size logic |
| Input controller | [controller.ts](../../src/client/input/controller.ts), [rel3c.ts](../../src/client/input/rel3c.ts) | Bader's modules, unchanged |
| Server adapter | `movement-match.ts` | Per-match admission, fixed steps, snapshots. Reads no clock or randomness: server-process time and the seed are supplied |
| Manager and driver | `matches.ts` | Room-to-match registry, one fixed-step driver, room-isolated publication, departure hook |
| Dispatch | `websocket.ts`, `connections.ts` | `player:move` joins the existing request registry; a playing room's first published `room:update` starts its match |
| Wire shapes | [game.ts](../../src/shared/protocol/game.ts) | Shared validators and explicit copies used by both sides |
| Browser socket | [connection.ts](../../src/client/network/connection.ts) and the former preview request adapter | One session socket, `sendMovement`, per-match `inputSeq`, match context and handler detachment |
| Input wiring | Former preview file `src/client/gameplay/movement-input.ts` | Connected the controller to `sendMovement` using one owner that chat focus could clear |
| Placeholder view | Former preview file `src/client/screens/match-movement.ts` | Held the plain-data `match` slice, keyed players and a text/board readout. Bader's arena display replaced the board |

Qasim's and Bader's modules were not on this branch. Merging
`origin/feat/add-map-movement` or `origin/feat/arena-display` whole conflicts in
documentation, `package.json`, `tsconfig.json` and `src/client/main.ts`, so only the
needed files were copied byte for byte from `fe7153b` and `2796d1c` (with their own
tests). Keep them identical to the teammates' versions so the eventual merge is clean.

## Browser connection lifecycle

- **Connect:** `connect()` is idempotent; there is one socket per page session and
  screens, re-renders and the lobby-to-match change never open or close it.
- **Send:** only `sendMovement(direction)` reaches the wire for movement. It needs a
  current match, an open socket and a valid direction, allocates the next `req_N` and
  `inputSeq` only when the message is actually sent, and never queues or retries.
- **Receive:** frames pass the common preflight, then the shared validator. A
  `game:start` is accepted once, for the joined room, naming this player. A
  `game:update` needs the current room and match, a greater `seq`, a nondecreasing
  tick and match time, exactly the match's players, and positions inside the map.
  Accepted data is copied field by field before subscribers or Rel3c see it.
- **State boundary:** sockets, events, timers and callbacks stay in modules and
  closures. `NicknameState.match` holds plain serializable data; the action guards
  reject native events, promises and sockets (tested).
- **Dispose:** `disconnect()` removes the open/error/message/close handlers
  immediately, clears match and room context and closes the socket. A natural close
  detaches the same way. The movement panel's scope owns its controller, refresh timer
  and input-owner registration; it releases them (sending one stop) when the match
  view goes away, and never touches the socket.

## Movement request and server rules

```json
{ "protocolVersion": 1, "type": "player:move", "requestId": "req_7",
  "matchId": "match_…", "payload": { "inputSeq": 4, "direction": "right" } }
```

- Identity is the connection's. A request carrying any position, identity, timing,
  lives, outcome or confirmation claim (top level or payload) is rejected with
  `system:error` `INVALID_MESSAGE`. Harmless additive fields are ignored.
- Valid requests register their `req_N` in the existing per-connection registry. A
  duplicate is silent and never renews freshness; a reused ID with different content
  is `REQUEST_ID_CONFLICT`. Movement has no response message.
- Requests for no match, another match, an older or equal `inputSeq`, or a departed
  player are ignored without changing direction or expiry.
- Admission only queues the intention (bounded to 16 per player; the oldest is
  coalesced and settled). Each fixed step applies intentions received before it began,
  limits movement to the 500 ms expiry, and calls `movePlayer` for `1000/60` ms.
  Nothing moves on message arrival.
- Catch-up follows TIMING.md: at most five steps per room per pass, one step per due
  room per round, a 5 ms work budget, a 60-step (1,000 ms) backlog cap that discards
  only the oldest whole steps without advancing logical time, and input expired as of
  the pass time is cleared before any backlog runs.
- A routine `game:update` is published after every third completed step
  (20 per second) with one increasing `seq`; the identical serialized text goes to
  each member of that room only.

## Evidence

All commands ran from the repository root on Node v24.18.0.

| Check | Result |
| --- | --- |
| `npm run check` | Passed (client, client tests, server projects) |
| `npm test` | 461 tests passed, 0 failed (414 after copying in the teammates' modules and their 50 tests, before new tests) |
| `npm run build` | Passed |
| `git diff --check` | Clean |
| New tests | `tests/contracts/game.test.ts` (6), `tests/server/movement-match.test.ts` (18), `tests/server/matches.test.ts` (8), `tests/server/movement-sync.test.ts` (2, real sockets), `tests/client/movement.test.ts` (13) |
| Existing tests changed | Three client state expectations gained `match: null`; one lobby-control test now reads the `game:start` that follows the `playing` snapshot |
| Stability | The real-socket and manager files passed in four consecutive runs |

The movement-match tests drive Qasim's rules with supplied time only (no sleeping): they
compare the adapter with direct `movePlayer` calls, check free movement (100 ms gives
x = 1.8, 1,000 ms gives three tiles), flush stops at a wall, a block and the map edge,
corner assistance, packet-count independence, immediate direction changes, 100 ms
refresh, the 500 ms stop and resume, duplicate and stale numbers, departure, publication
cadence, confirmation fields, the backlog cap and the intent bound.

### Real browsers

Server: `npm run build`, then `npm start` (127.0.0.1:3000, built frontend and `/ws`).
Each browser used its own context or session, hence its own socket and clock origin. A
private lobby was created in one browser and joined by code in the other; the real
20 s wait and 10 s countdown then started the match (about 32 s).
Scripts were run from the session scratchpad and are not committed. Both scripts were
rerun on the final build after the last browser-side edit, and both passed in full.

| Run | Browsers | Result |
| --- | --- | --- |
| 1 | Chrome (Playwright, `channel="chrome"`, headless) as Walter and as Jesse, two contexts | 33 of 33 checks passed on the final execution. An earlier execution of the same script failed 3 checks that were faults in the script's instrumentation (Playwright delivers frame events only while pumped, and one check counted refreshes sent before a click landed), not in the product; it was corrected and rerun in full |
| 2 | Chrome as Walter, Firefox 157.0.1 (geckodriver, headless) as Jesse | 18 of 18 checks passed |

Observed in both runs:

- **Request:** the sending page's frames were `player:move` with `inputSeq` 1, 2, 3, …
  and directions `right … right none`; keys exactly `protocolVersion`, `type`,
  `requestId`, `matchId`, `payload{inputSeq, direction}`; no coordinate or player ID
  text. In-page send times showed the first send immediately and then 100–101 ms
  refreshes in Chrome (and 100–109 ms in Firefox).
- **Server calculation:** the page displayed exactly the last server-published number.
  Holding `d` for 0.55 s moved Walter from x = 1.5 to 3.15, which is 3 tiles per second
  of server time, although the browser sent no distance or time.
- **Receipt:** both browsers received byte-identical `game:start` frames and
  byte-identical `game:update` frames for every shared `seq` (23 shared updates for the
  first move in the Chrome run, 45 across the Firefox run), and displayed identical
  coordinates for both players after Walter's moves, Jesse's moves and the collisions.
- **Collisions:** holding toward a generated block stopped flush at the block cell
  (x = cell − 0.35, that is 3.65 or 5.65 depending on the generated map); the border walls stopped at
  1.35, and the bottom wall at y = 11.65 in the Firefox run. Both browsers agreed each time
  while the key stayed held and kept refreshing.
- **Forged input:** through each page's real socket, `x/y`, `playerId`, timing and
  distance claims each returned `system:error` `INVALID_MESSAGE`; no position changed
  and nobody teleported.
- **Stop safety:** chat focus (both engines) and a window `blur` event (Chrome) each sent
  `none` and stopped the refresh; typing WASD into the chat box sent nothing (Chrome).
- **Disposal and cleanup:** leaving while holding a key sent a `none` and then no further
  movement frames (both engines); the leaver's page returned to the entry form with no board. The remaining
  browser kept receiving updates showing the departed player stopped. The server logged
  `[match] ended … (all players departed … 0 active)` for each match.

## Limits and open items

- **Map size:** The host chooses 15×15, 13×13, or 11×11 before the countdown.
  `generateMap` builds that square, including the border, and the movement board
  shows the published columns and rows. New lobbies start at 15×15. The layout is
  still a placeholder pillar grid (`generic_pillars`); section 11's lab and desert
  wall lists are not in use. The room's chosen setting is passed through as
  `settingId`. The connected `/ws` arena now uses the selected size; the local
  top-down fixture remains 13×11. Full browser/performance qualification is pending.
- **Spawns:** `assignSpawns` gives corners in join order. The Approved shuffled
  assignment for three and four players ([section 10](../product/GAME_RULES.md#10-approved-starting-corner-assignment))
  is not implemented in the rule module yet.
- **Slice contents:** `game:update` carries `players` only. Blocks are sent once in
  `game:start`, together with the match limit (see the C6 record below); bombs, flames,
  pickups, lives and outcomes are not published because the rules that produce them do
  not exist yet. Until they do, a client must not read an omitted dictionary as removal.
- **Expiry edge:** the pass that finds an input expired at the exact 500 ms boundary
  clears it before running the step that ends there, so an unrefreshed hold travels at
  most one step (0.05 tile) short of 1.5 tiles. This applies the Approved "clear input
  expired as of current server time" literally.
- **Start delay:** the room flips to `playing` on the existing once-per-second
  maintenance or on the next admission-related request, so the match starts up to a
  second after the countdown reaches zero. The phase logic is unchanged.
- **Departures:** a departed player's input stops and their body stays; forfeiture,
  winners and the "playing room with no players" record are C7. A match ends only when
  its last connected player leaves.
- **Hidden tab:** the hidden-document reset reaches the controller through the same
  Rel3c reset path as window blur (tested at the controller level and with a `blur`
  event in Chrome), but a real hidden tab was not exercised in these headless runs.
- **Not covered:** movement rate limiting, slow-client back-pressure and per-message
  work budgets (resource policy is Open); prediction and interpolation (Approved,
  separate task); four-player and cross-machine runs; latency and jitter tests; frame
  timing, p95 work or any 60 FPS claim; headed browsers. The placeholder board shows
  the 20 Hz snapshots directly.
- **Process note:** the geckodriver started for the Firefox run (snap-confined) could
  not be stopped from the agent shell and may still be listening on port 4466.

---

# C6 match-state broadcast: partial record

**Date:** 2026-10-17. **Owner:** Hussain; **reviewers:** Bader and Qasim, team review
pending. **Authorization:** the user's scoped C6 task. The working tree was clean on
`feat/websocet` before edits. **Overall result: PARTIAL.** What can be published and
verified without Qasim's unwritten rules is done; the rest is **blocked** on those rules
and was deliberately not simulated in the network layer.

## Dependency finding

`src/game` contains only `map.ts`, `movement.ts`, `movementSnapshot.ts` and `seedGen.ts` on this
branch and on every local and remote branch (`origin/main`, `origin/feat/add-map-movement`,
`origin/feat/arena-display`, `origin/feet/backend-start`). A search of `src` for bomb, flame,
explosion, lives, damage, pickup, power-up, outcome and winner finds only the movement-collision
hooks (`hasBomb: () => false`, `grantBombExit`), the map's initial-range constant and escape-lane
check, the client's Space-to-bomb key mapping, ID-prefix syntax and the forbidden-claim list. Qasim's
[B3–B6](../planning/PROJECT_PLAN.md) (bombs, blasts and chains, damage/lives/elimination and the
timeout/outcome decision, drops and pickups) are not implemented, and `createMatch` / `stepMatch` /
`getMatchSnapshot` from [INTERFACES.md](INTERFACES.md) do not exist. Publishing those entities now
would mean inventing the rules and Proposed entity schemas in the transport layer, which
[AGENTS.md](../../AGENTS.md) and the C6 task forbid.

## What was implemented

| Piece | Where | Behavior |
| --- | --- | --- |
| Match-limit configuration | `movement-match.ts`, [game.ts](../../src/shared/protocol/game.ts) | `game:start` carries `payload.configuration = { matchLimitMs: 300000 }` (the Approved GAME_RULES.md value; step 18,000 at 60 steps/s). The reader requires a positive safe integer and copies only that field; a start without it is invalid. Updates never repeat or change it |
| Client authority | [game.ts](../../src/shared/protocol/game.ts) | `matchLimitMs`, `matchLimit`, `limitMs`, `configuration` and `config` join the forbidden client claims for `player:move`, at the top level or in `payload`: `system:error` `INVALID_MESSAGE` |
| Client state and HUD derivation | Former preview file `src/client/screens/match-movement.ts` | `MatchView.matchLimitMs` held the server's limit, `matchRemainingMs` was `max(0, limit − matchTimeMs)`, and `formatClock` rounded up whole seconds. The placeholder `#match-clock` showed match time, limit and remaining |

Existing C5 behavior that already satisfies the cadence rows of
[MATCH_SYNC.md](MATCH_SYNC.md#network-publication-recommendation): routine complete snapshots after every
third completed step (ticks 3, 6, 9 …), one shared increasing `seq`, one publication at most per
completed step (`stepOnce` returns one message or none), room-isolated delivery, five steps per
room per pass with the 60-step backlog cap. New tests make those properties explicit.

Not changed: `RULES_VERSION` stays `movement-slice-1` because the rule set is unchanged; the start
payload gained a field. The limit field name is a scoped implemented choice (MESSAGES.md leaves it
Open). The limit is **published but not enforced**: this adapter keeps stepping past step 18,000,
because the timeout outcome belongs to Qasim's B5 and the final `game:end` to a result that does
not exist. Logical time is `tick × 1000/60`, a binary quotient (30 ticks give `500.00000000000006`);
B5 should test the limit on the step count (18,000, where the product is exactly 300000) rather than
on the float.

## Evidence

All commands ran from the repository root on Node v24.18.0.

| Check | Result |
| --- | --- |
| `npm run check` | Passed |
| `npm test` | 474 tests passed, 0 failed (461 before; 13 new) |
| `npm run build` | Passed |
| `git diff --check` | Clean |
| New contract tests | `tests/contracts/game.test.ts` +2: limit shape (14 invalid forms), forged limit claims |
| New server tests | `movement-match.test.ts` +4 (start limit/18,000 steps, logical time vs a 100 s stall, one publication per step and per catch-up, fresh-match timing); `matches.test.ts` +2 (four members get one serialized start and identical updates, a later match for the same players restarts at seq 0 / tick 0 / time 0 with the limit again and cannot be moved by the old match ID); `movement-sync.test.ts` +2 (four real sockets in one room, forged limit rejected over real sockets with another room unaffected) |
| New client tests | `tests/client/movement.test.ts` +3: remaining time and clamp, a start without a usable limit never becomes a match, a late Match A update cannot touch Match B's view |

### Real browsers

Server: `npm run build`, then `npm start` (127.0.0.1:3000). Each browser used its own context or
session; every join was a real private-lobby create and join by code through the page, followed
by the real wait and countdown. Scripts ran from the session scratchpad and are not committed.

| Run | Browsers | Result |
| --- | --- | --- |
| 1 | Four Chrome contexts (Walter, Jesse, Hank, Gus), headless | 19 of 19 checks passed |
| 2 | Chrome (Walter) plus Firefox 157.0.1 (Jesse), headless | 15 of 15 checks passed |

Observed in both runs: every browser received one `game:start`, byte-identical, with the same
`matchId`, `seq`/`tick`/`matchTimeMs` 0 and `configuration.matchLimitMs` 300000. Every update
sequence number seen by several browsers was byte-identical (65 shared updates in run 1, 62 in run 2).
Each update had `tick = 3 × seq` and `matchTimeMs = tick × 1000/60`, advanced 50 ms of logical time
per update, and repeated no configuration. Each page's `#match-clock` text equalled the value
derived from its own last applied update (for example `Match time 3150.0 ms · limit 300000 ms ·
remaining 4:57`), and over two seconds every page advanced about 123 ticks, from server steps and
not its own frame rate. A forged `matchLimitMs` sent through a page's real socket (Chrome in run 1,
Firefox in run 2) returned `system:error` `INVALID_MESSAGE` correlated to its request; the other
browsers saw no error and every page kept showing limit 300000 ms. The server logged each match
ending with `all players departed`.

## C6 item status

| Item | Status | Why |
| --- | --- | --- |
| Publish match-limit configuration | **Done and verified** | Tests above and both browser runs |
| Connected players share match time and limit | **Done and verified** | Four Chrome contexts and a Chrome + Firefox pair |
| Publish bombs, flames, lives, power-ups | **Blocked** | No B3–B6 rule output exists; nothing authoritative to publish |
| Publish blocks (current state) | **Blocked** | Initial blocks are in `game:start`, but block destruction (B4) does not exist, so there is no change to publish |
| Publish final results and reasons; exactly one final state; frozen early outcome; time-expired outcome | **Blocked** | The outcome rules (B5) and the `game:end` result/reason schema do not exist. Nothing is finalized and no `game:end` is sent |
| MATCH_SYNC cadence | **Partial, left unchecked** | Routine every-third-step publication, at-most-one-per-step and room isolation are implemented and tested; the extra publication for important changes has no producer until Qasim's transitions exist, so it was not built or tested |
| Reset timing for rematches | **Partial, left unchecked** | Every match owns its sequence, tick, time, backlog counters and limit by construction, and a later match for the same players restarts cleanly in tests. The rematch path from a finished match (finalization plus C7 room handling) cannot run end to end, and there are no final-state flags to reset |

## Hand-off to Qasim and Bader

When `createMatch` / `stepMatch` / `getMatchSnapshot` land, C6 needs: the agreed entity and
`transitions` schemas; a `game:end` carrying the complete final state, the outcome kind and a reason
that separates time-expired draws from zero-survivor draws, and the actual end time; the adapter's
publication rule changed from `tick % 3` to "routine third step or any important transition, one
message per completed step"; and a one-shot final guard so a second finalization neither republishes
nor changes the result. The checks in the C6 task (same-step coalescing, last-step precedence,
freeze after the end, rematch reset with no stale final state, and four clients agreeing on early
and time-expired outcomes) have not run and are not claimed.

## Remote walk display clock fix — 2026-11-01

The default arena's frame loop passed browser uptime into the remote interpolator,
which expects elapsed match time. This exhausted the interpolation buffer and
selected idle sprites for remote players while local walking still animated.
The consumer now owns a match-relative presentation cursor, paced by the existing
frame loop's elapsed time with the configured 50 ms buffer. It holds at the latest
confirmed sample on underrun and resets its cursor and samples for a new match.
No animation messages or gameplay authority changes were added.

`tests/client/match-consumer.test.ts` covers remote movement/facing, multiple walk
frames, stopping at rest/underrun, and new-match reset. The focused consumer,
movement-sync, player-animation and four-client combat/replay integration tests
passed (21 tests), along with `npm run check`, `npm run build` and
`git diff --check`, using Node 26.3.0. Browser automation reported no available
browser connection; visual Chrome/Firefox and Node 24 qualification remain pending.

## Remote movement smoothness follow-up — 2026-11-02

The earlier clock fix did not check the actual paths in server publications.
The default orchestrator published every three steps but sent only the final
step's movement path. Remote interpolation therefore jumped over the first two
steps, then traversed the remaining short segment. The orchestrator now collects
the confirmed waypoints from every step since its previous publication, clears
them after publication and at match start, and leaves deterministic rule state
unchanged. The existing `path` field now spans the full publication interval.
Position and walk facing use the same segment through turns and return paths.

The presentation cursor also anchors once rather than jumping forward on each
early packet; only elapsed frame time advances ordinary buffered playback.
Long stalls beyond retained history rebase to the newest buffered timeline.
The configured 50 ms buffer and hold-on-underrun policy are unchanged.

The four-client socket/replay integration test now checks successive published
path endpoints and bounds each interpolated quarter-interval displacement by
the authoritative speed. Added fixtures cover early packet arrival, crossing
snapshot boundaries, long-stall recovery and path-segment facing. All 30 focused
consumer/interpolator/animation/orchestrator/socket integration tests passed;
`npm run check`, `npm run build` and `git diff --check` passed on Node 26.3.0.
Browser discovery again returned no available connection. Visual Chrome/Firefox,
cross-machine jitter and Node 24 qualification remain pending; these automated
checks do not establish the game's 60 FPS target.

## Solid combat player collision (2026-11-30)

The [combat rule](../product/GAME_RULES.md#4-approved-movement-and-controls)
applies centered 0.7 × 0.7 tile solid bodies to living, connected participants.
Elimination and forfeiture remove the body from contact checks. Temporary
protection leaves it solid. The H overlay in the development arena shows this
footprint.

At each fixed step, the server applies due departures and movement intentions,
then proposes each eligible player's route under the terrain and bomb rules.
Ordinary movement, soft alignment, corner assistance and buffered turns share
the existing travel budget. The resolver advances the proposals together at
each player's intended speed, checking relative swept AABB contact up to the
next route vertex. At the earliest contact it stops the inward-moving bodies
for the rest of that step and checks the remaining proposals again. It applies
simultaneous contact constraints together, independent of player insertion
order. Two opponents stop at their common boundary, while a stationary blocker
holds position and a leader moving away can continue. Same-speed following and
movement along a contact face are
allowed. Optional lane recentering yields if its first leg would enter another
body, so it cannot prevent clear travel along the contact face. A pre-existing
overlap can remain stationary or separate under its own movement. The sweep
blocks moves that deepen it and never forces a position correction.

The server commits the accepted route prefixes before bomb placement. Bomb
exits, swept flame damage and published waypoints use the travel that actually
occurred. The 60 Hz scheduler resolves contact independently for every executed
step, including catch-up. The four-player limit gives at most six candidate
pairs per interval between route vertices or contacts. A reach check skips the
pair resolver when the proposed distances cannot bring any pair into contact.
The sweep uses only the logical routes and body dimensions.

The [client display](MATCH_SYNC.md#movement-display-recommendation) uses the
same sweep against confirmed remote bodies for local prediction. The
[replay workers](REPLAY.md#live-playback-worker) play the recorded paths and
positions, including earlier recordings with overlapping players.

On Node 24.21.0 and a Ryzen 7 5700U, the four-player movement benchmark ran
all four bodies at 3.9 tiles/second in a 13 × 13 grid with border walls. Each
case alternated seven 11,000-step samples of independent terrain sweeps with
seven samples of simultaneous player resolution after warm-up. The median
process CPU times cover all four movers in one step.

| Four-player workload | Terrain only | With player contact | Added CPU time |
| --- | ---: | ---: | ---: |
| Separated paths | 27.0 µs | 31.3 µs | 4.3 µs |
| Two simultaneous head-on pairs | 34.1 µs | 46.8 µs | 12.7 µs |
| Same-speed following at contact | 27.0 µs | 31.2 µs | 4.2 µs |

The head-on case consumed about 0.08% of the 16.67 ms step budget in added
movement work. The probe measures the rule functions and excludes match
bookkeeping, network publication and rendering.

The rule and lifecycle tests check obstacle ordering, contact at upgraded
speed, reversed processing order, catch-up, disconnection and rematch spawns.
The capture-worker test compares every replayed publication with authoritative
positions and paths through contact, separation and elimination. The legacy
fixture plays back its recorded overlap and subsequent pass-through. Saved
Phase 2 and Phase 3 recordings also played through 224 and 237 publications,
respectively, with their saved checkpoints verified. The serial suite passed
782 tests on Node 24.21.0. Type checking, the production build and the diff
check passed.

The [browser check](../../tests/browser/player-collision.mjs) runs separate
browser contexts against the real HTTP/WebSocket application. Use Node 24 and
an independent Playwright install, with `BROWSER_AUTOMATION_MODULE` pointing
to its module when it is outside the project. Run `npm run build` before
the production check. The script stages a clear lane and speed pickups at
tick zero to reproduce contact and a nearby explosion; the keyboard, scheduler,
rules, publications, capture and playback use the live application. For example,
`node --import tsx tests/browser/player-collision.mjs --players=4 --map=desert_rv`
runs the production case. Use `--mode=dev` to include the H overlay. The script
writes screenshots and a run summary under `test-results/player-collision/`.

Chrome 158 passed the six production cases for two, three and four connected
players across both arena maps on 11 × 11 grids. The test collected both speed
upgrades, held at the 0.7-tile contact distance, reversed away, and tested
head-on contact with ordered 25–55 ms delays on each side of the connection.
It compared the published player records across peers and sampled settled
displayed separation over 20 frames. A bomb destroyed the adjacent block and
eliminated the guest. The three- and four-player rounds verified passage through
that position and replayed the movement after elimination. Offline playback
reached the authoritative results in every case. A four-player development
screenshot also shows the H overlay boxes touching.

Firefox 157 passed the two-player Super Meth Lab case, including the jittered
contact and offline replay. Larger Firefox sessions still need qualification.

These sessions ran on one machine. During concurrently loaded Desert RV runs,
the existing emergency scheduler cap discarded 83 wall intervals with three
players and 79 with four. The isolated four-player Super Meth Lab run discarded
zero. Collision and replay checks passed through the measured catch-up. Native
play feel, cross-machine testing and the R14 rendering qualification remain
pending.

### Visible player contact follow-up (2026-11-30)

Normal matches opened through `127.0.0.1:5173` reproduced pass-through on both
maps. The Vite client was serving the collision module, but its `/ws` proxy
pointed at a Node process started before the rules change with a one-shot
`tsx` import. Three-client keyboard runs that cleared the seeded lanes with
bombs reached minimum authoritative center gaps of 0.005 tile on Super Meth
Lab and 0.049 tile on Desert RV. The same room flow against a fresh backend
with the previous frontend stopped at 0.700 tile on both maps. This separated
the stale server problem from the visual treatment at legitimate contact.
After its client connections closed, the idle backend was replaced with
`npm run dev:server`. Normal matches on both maps at port 5173 confirmed the
current server and client together.

At a measured Super Meth Lab contact, the 11 × 11 board at 1280 × 720 used
56 screen pixels per 44 logical pixels of tile width. The server and both
presentations held the player centers 0.700 tile apart. Measurements below
use the board's logical pixels unless indicated otherwise.

| Geometry | Previous presentation | Corrected presentation |
| --- | ---: | ---: |
| Tile width | 44 | 44 |
| Center distance at horizontal contact | 30.8 | 30.8 |
| Player contact square | 30.8 × 30.8 | 30.8 × 30.8 |
| Terrain and bomb square | 22 × 22 | 22 × 22 |
| Rendered sprite frame | 48 × 64 | 34.56 × 46.08 |
| Shadow ellipse bounds | 36 × 16 | 25.92 × 11.52 |
| Combined maximum opposing opaque overhangs | 42.25 | 30.42 |

The runtime atlases use 192 × 256 image pixels per player frame. CSS previously
displayed them at 48 × 64 logical pixels with a ground anchor at (24, 56).
Across the shipped idle, walk and fidget atlases, decoded alpha at 128 or
greater reached x = 3.25 on one character and x = 45.5 on another in this
48-pixel reference frame. The widest single visible frame measured 34.5
logical pixels. The 42.25-pixel opposing overhang bound uses the extrema of
two different poses. It exceeded the legitimate 30.8-pixel horizontal center
spacing. The sampled Walter/Hank contact happened to have clear opaque
silhouettes. In that sample the shadow rectangles overlapped by 135 screen
pixels² and the labels by 1,054 screen pixels². Both rectangle overlaps were
zero in the corrected contact.

Live and replay now scale the sprite and shadow to 72% about the same ground
anchor. This gives the measured horizontally opposing silhouette bound
0.38 logical pixel of clearance at contact. The artwork files and physics
geometry remain as supplied. Vertical arrangements can still have natural
occlusion above separate ground anchors. Name labels take bounded slots
around the displayed silhouettes and other labels, with leader lines when
offset. Positions use board coordinates and the roster, with no layout reads.
The H overlay in development shows the latest authoritative centers, with a
cyan 0.7-tile contact square and an amber 0.5-tile terrain square.

Interpolation uses the existing buffered paths. If two displayed paths would
overlap, the client first tries the local position on the buffered timeline.
If the pair remains conflicted, the displayed players hold one common confirmed
publication. A local sprite enters a walk cycle only while prediction translates
it. Replay applies the shared art and label treatment to the recorded positions.

Run the [normal contact browser check](../../tests/browser/player-contact-visual.mjs)
against a running development or production app with `BROWSER_AUTOMATION_MODULE`
pointing at an independent Playwright install. For example,
`node tests/browser/player-contact-visual.mjs --players=4 --map=desert_rv --hitboxes`
uses the development app on port 5173. Pass `--origin` for a different listener
and omit `--hitboxes` for production. The check admits normal rooms, navigates
from standard spawns and clears blocks with ordinary bomb placements. Its
screenshots and model/render measurements go into `test-results/contact-visual/`.
The staged upgraded-speed case in `tests/browser/player-collision.mjs` checks
jitter, contact at 3.9 tiles/s and offline replay in addition to the normal matches.

Normal keyboard runs passed with two, three and four clients across the two
maps in Chrome development and production. Firefox passed the normal
three-player Desert RV production match. The four-player Desert RV development
run at port 5173 sampled 1,353 rendered frames with zero overlapping body pairs. The
production four-player upgraded-speed run held both sprite centers at the
0.7-tile distance with separate labels and shadows while the test delayed
ordered WebSocket traffic. Tests compared peer publications and checked the
offline replay through the contact. The full 786-test serial suite, type
checking, the production build and the diff check passed.

On Node 24.21.0, median label placement CPU for four players was 7.0 µs per
scene frame when separated and 30.5 µs in a crowded corner, over seven runs
of 100,000 placements per case. A 120-frame Chrome sample at three-player
contact measured 30.0 FPS before (33.5 ms p95) and 60.0 FPS after (16.8 ms
p95). The baseline also ran alongside another browser run. These short samples
describe observed frame pacing. The sustained R14 workload remains pending.
