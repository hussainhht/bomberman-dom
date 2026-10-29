---
name: Person 2 game-rules plan
overview: "Person 2's (Qasim) plan for game rules (B1–B8) and bomb, explosion, pickup, and interface art (B9). Status as of 2026-10-29. Map v1 and movement are in the tree and the lobby movement slice calls movement. createMatch/stepMatch/getMatchSnapshot exist as a first draft and the /ws orchestrator calls them. Map size is a pre-match host choice of 15×15, 13×13, or 11×11, shown on the lobby demo board. Seeded corners, one shared map module, the section 5 acceptance checks, and B9 art remain."
todos:
  - id: b1-map-v1
    content: "B1 map v1 is in src/game/map.ts and seedGen.ts with tests. It is a 15×13 grid, even pillars, and a fixed spawn order. The lobby movement adapter still uses it. Rework is map-v2."
    status: completed
  - id: b2-movement
    content: "B2 movement, collision, bomb-exit, and movement snapshot are in src/game/movement.ts and movementSnapshot.ts, with tests. Hussain's /ws/lobby adapter calls them. The full-rules path goes through movement-compat.ts."
    status: completed
  - id: reconcile
    content: "The tree already has docs/product, docs/technical, docs/art, config/tsconfig.client.json, config/tsconfig.server.json, and npm test on tests/**/*.test.ts. The old branch merge is done."
    status: completed
  - id: map-v2
    content: "One map module. Size is a pre-match host choice of 15×15, 13×13, or 11×11. The lobby demo already generates and shows that square pillar fixture. Seeded blocks on eligible cells. Seeded corner assignment, independent of the block and drop seeds, is still open. Section 11 wall grids stay proposed."
    status: pending
  - id: match-api
    content: "Finish the approved createMatch/stepMatch/getMatchSnapshot contract. The draft in src/game/match.ts is hardcoded 13×11, has no layout or spawn seed, and stepMatch omits interval and serverTimeMs. /ws already calls this draft."
    status: pending
  - id: rules-b3-b6
    content: "Finish B3–B6 on that one module. The draft places bombs, chains flames, applies lives/protection, drops, and the five-minute outcome. It still assigns corners by roster index."
    status: pending
  - id: tests-b7-b8
    content: "B7: GAME_RULES.md section 5 acceptance checks. B8: fixes from real four-client matches with Hussain and Bader. Seven match tests exist; they do not cover that list."
    status: pending
  - id: b9-art
    content: "B9: bombs, two-frame explosions, three themed pickups, three heart slots, and interface icons. ASSETS.md still marks all of these not started. No files under public/assets/bombs, explosions, powerups, or ui."
    status: pending
  - id: field-names
    content: "At implementation, ask Qasim for snapshot and game:end field names. The MESSAGES.md outcome record is Proposed. match.ts already uses those proposed names; that is not an approved wire schema."
    status: pending
isProject: false
---

# Person 2 plan: game rules (status 2026-10-29)

Status words follow the source documents: **Approved** (Bader approved it), **Proposed** (suggested, not approved), **Open** (undecided). A draft in the tree is not a finished task. `docs/product/GAME_RULES.md` sections 7 and 10, `docs/technical/INTERFACES.md`, and `docs/technical/MOVEMENT_CHECKS.md` still describe map generation and B3–B6 as not started; that is behind this tree.

## Done

- **B1 map v1.** `src/game/seedGen.ts`, `src/game/map.ts`, `tests/game/map.test.ts`. One 15×13 grid, border plus pillars where both x and y are even, about 70% blocks, reserved corner lanes, fixed spawn order top-left, bottom-right, top-right, bottom-left.
- **B2 movement.** `src/game/movement.ts` and `src/game/movementSnapshot.ts`, with `tests/game/movement.test.ts`. Approved starting values: 3 tiles/second, 0.7-tile body, 0.2-tile corner assistance, bomb-exit allowance, players pass through each other. `src/server/movement-match.ts` calls this on `/ws/lobby`.
- **Tree reconcile.** Docs live under `docs/product`, `docs/technical`, `docs/art`, and `docs/planning`. Typecheck is split in `config/tsconfig.client.json` and `config/tsconfig.server.json`. `npm test` runs `tests/**/*.test.ts`. The 2026-10-16 branch-merge steps are obsolete.
- **B3–B6 first draft, not accepted.** `src/game/match.ts` and `tests/game/match.test.ts` (seven tests) cover bomb capacity and fuse, a chain, one life plus 1,500 ms protection, a third-hit elimination, pickup caps, a five-minute draw, and a snapshot. `src/server/main.ts` sets `enableOrchestrator: true`, so `/ws` calls this draft. `/ws/lobby` does not.

## Still two rule paths

| Path | Modules | What a match gets |
| --- | --- | --- |
| `/ws` | `src/server/orchestrator.ts` → `src/game/match.ts` | Hardcoded 13×11 pillars, corners by roster index, bombs through outcome |
| `/ws/lobby` | `src/server/movement-match.ts` → `src/game/map.ts` and `movement.ts` | Host-chosen 15×15, 13×13, or 11×11 pillar map, movement and positions only |

`src/game/movement-compat.ts` is the bridge `match.ts` uses to call `movement.ts`. `movement-match.ts` still says `createMatch` would replace it. Map v2 is the change that makes both paths use one map and one spawn rule.

## Remaining, in order

1. **Map v2.** Size is a host choice of **15×15, 13×13, or 11×11**, changed before the countdown and shown on the lobby demo (2026-10-29). The demo uses a border-and-pillar fixture at that size. Section 11's lab and desert grids stay **Proposed**; do not copy them in as the real maps. Blocks stay about 70% of eligible cells. All four corner lanes stay clear. Seeded corners and one rules path for `/ws` and `/ws/lobby` are still open. `/ws` match creation is still the hardcoded 13×11 draft.
2. **Seeded corners** in `createMatch`, using the approved rule in `GAME_RULES.md` section 10. Two players: one of the two diagonals, then assign those two players. Three or four: Fisher–Yates shuffle of top-left, top-right, bottom-left, bottom-right, in room admission order. The unused corner stays reserved. This draw does not use the block seed or the drop seed.
3. **Finish the function contract** in `docs/technical/INTERFACES.md`. `createMatch({ matchId, roster, mapId, layout, rules, seeds })`. `stepMatch(state, { tick, interval, serverTimeMs, inputs })` advances one 1,000/60 ms step and does not read a clock or `Math.random()`. `getMatchSnapshot(state)` returns the serializable display state and omits generator state.
4. **B7, then B8.** Run the acceptance list in `GAME_RULES.md` section 5: initial-bomb escape, capacity and duplicate bombs, chain order, crossing flames, protection expiry, drops that wait until the cell is clear, caps, forfeits that leave bombs behind, and step 18,000 deciding a last survivor before a time-expired draw. Equal seeds and inputs must match. Four-client and replay checks wait on Hussain and Bader.
5. **B9 art**, in parallel. Bombs, two-frame flame cells, bomb with a small meth piece, blue meth, chili-powder meth, three hearts, and interface icons, in Bader's style. Record sources in `docs/art/ASSETS.md`. `ASSETS.md` still marks every one of these not started.

## Decisions

### Map size

**Decided 2026-10-29:** before the countdown the host chooses 15×15, 13×13, or 11×11. New lobbies start at 15×15. The lobby demo publishes and draws that square. `GAME_RULES.md` section 7 records this choice. Exact section 11 wall lists remain **Proposed**; the demo uses the pillar fixture. The `/ws` rules draft is still 13×11 until it takes the same size.

### Seeds

`seeds` on `createMatch` are three independent streams the server supplies. Clients do not send them. The published start carries the resulting walls, blocks, and start cells.

| Field | Decides | Must not change |
| --- | --- | --- |
| `spawn` | Corner assignment only | Blocks or later pickups |
| `blocks` | Which eligible cells get a destructible block | Corners or later pickups |
| `drops` | The 30% drop and which of the three pickup types, for the rest of the match | The starting map or the corners |

The current draft has `seeds.map` and `seeds.drops` only, and it fills in `12345` and `67890` when they are missing. Corners ignore both. `seedGen.ts` and `createPrng` in `match.ts` are different algorithms. The generator and the numeric encoding are still **Open**. Use an explicit three-number input inside the rules module until a wire format is chosen. A rematch gets three new seeds.

### Snapshot and `game:end` names

Ask Qasim for these names at implementation time. Do not treat the draft as the wire schema.

`MESSAGES.md` proposes `kind`, `winnerPlayerId`, `reason` (`last_player_standing`, `no_survivors`, `time_limit`), and `endedAtMatchTimeMs`, carried on `game:end` at `payload.state.outcome`. That section is **Proposed**. `match.ts` already uses those names. `getMatchSnapshot` returns `players`, `blocks`, `bombs`, `flames`, `powerups`, and `outcome`. The approved snapshot also includes the map, movement confirmation, and the match configuration, and it calls the items pickups.

### Rules that stay as approved

| Setting | Value |
| --- | --- |
| Bomb fuse | 3,000 ms |
| Flame lifetime | 500 ms per explosion |
| Damage protection | 1,500 ms after a hit |
| Match limit | 300,000 ms of logical match time (step 18,000 at 60 steps per second) |
| Start values | 3 lives, bomb capacity 1, flame range 1 |
| Caps | capacity 5, range 6, speed +15% per pickup for up to 4 pickups |
| Drops | 30% per destroyed block, equal chance for each of the three types, hidden until no flame covers the cell |

Step order: expire flames and protection; departures, then intentions and movement; due bombs and chains; one damage result per player; remove burned pickups and reveal eligible drops; pickups; outcome. Corner assistance stays 0.2 tile and the body stays 0.7 until a playtest changes them.

## Still to confirm

**With Qasim, when implementing**

1. Snapshot field names, including `pickups` or `powerups`.
2. `game:end` outcome field names and the three reason codes.
3. The three seed field names and which generator to keep.

**With Bader**

1. Approval of the section 11 wall grids. Until then, ship fixture layouts only.
2. Whether the `/ws` rules draft should take the same 15×15, 13×13, or 11×11 choice the lobby demo already uses. Section 7 now records that choice.

**With Hussain**

1. Point `/ws/lobby` at the same map and `stepMatch` as `/ws`.
2. The 500 ms movement expiry stays on the adapter today. `stepMatch` does not take `serverTimeMs` yet; the approved contract says the step receives it and expiry inside an interval limits movement.
3. `game:start` should publish the generated map and starts, not a second 15×13 grid.

## Next session prompt

```text
I am Person 2 (game rules). Read AGENTS.md, plans/PERSON_2_PLAN.md,
docs/product/GAME_RULES.md (sections 5, 7, 10, 11), and the game-rule function
contract in docs/technical/INTERFACES.md.

Before editing snapshot or game:end fields, ask me for the field names.
Map size is already decided: before the countdown the host chooses 15×15, 13×13, or 11×11. The lobby demo shows that board.

Task: replace the split between src/game/map.ts (15×13, fixed corners) and
src/game/match.ts (hardcoded 13×11, roster-index corners) with one layout-driven
map. Use a fixture wall list, not the postponed section 11 grids. Add seeds.spawn,
seeds.blocks, and seeds.drops as independent streams. Assign corners with the
approved section 10 rule. Keep createMatch, stepMatch, and getMatchSnapshot
synchronous, with no Math.random, clock, sockets, or DOM. Update the tests and
this plan. Mark proposals as proposed.
```
