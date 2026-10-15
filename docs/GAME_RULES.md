# Game rules

**Owner:** qalnasha. Items marked **proposed** need team agreement; open rules are
listed in [PRD.md](../PRD.md) section 5.

## Map

Code: [src/game/map.ts](../src/game/map.ts), tests:
[tests/game/map.test.ts](../tests/game/map.test.ts).

- **Size:** 15 x 13 cells (`x` 0–14, `y` 0–12), stored as `tiles[y][x]`. The size
  includes the outer ring of indestructible walls and the alternating fixed interior
  pillars, leaving 13 x 11 walkable cells. A variable size could be implemented later;
  nothing in the movement code depends on the grid size. **Open conflict:** the
  contract approved on `origin/feat/arena-display` says the map is 13 x 11 and
  `PRD.md` says 15 x 13 is decided. Bader must settle which number is meant (see
  "Open questions" under Movement).
- **Walls:** the border, plus a pillar wherever `x` and `y` are both even. Identical every match.
- **Blocks:** each other cell gets a block with a 70% chance (**proposed**). The server
  supplies the seed; the same seed always produces the same map.
- **Safe corners:** each corner and the two cells along each of its edges stay clear,
  e.g. top-left (1,1), (2,1), (3,1), (1,2), (1,3). With flame range 1, a player who
  bombs the corner escapes by walking two cells. Revisit if the starting range changes.
- **Spawns** (**proposed**): players take corners in join order: top-left, bottom-right,
  top-right, bottom-left. All four corners are cleared regardless of player count.

Example, seed 1 (`#` wall, `x` block, `.` floor):

```text
###############
#...xxx..xx...#
#.#.#x#.#x#x#.#
#.xxxxxxx.xxx.#
#x#x#.#x#x#x#x#
#.x.x..x.xxxxx#
#.#x#x#x#x#x#.#
#x..xxx..x...x#
#x#.#x#.#x#.#.#
#.xx.x.xxxxxx.#
#.#x#x#x#.#.#.#
#...xxx.xxx...#
###############
```

## Movement (task B2)

Code: [src/game/movement.ts](../src/game/movement.ts), tests:
[tests/game/movement.test.ts](../tests/game/movement.test.ts). Function and type
details are in [INTERFACES.md](INTERFACES.md#movement-function-task-b2).

**Status of the rules.** The rules below were approved by Bader on 2026-10-10 in
sections 4 and 5 of `GAME_RULES.md` on `origin/feat/arena-display`; those sections are
not in this branch. This section records how the code applies them. Anything labelled
**proposed** is my choice to confirm.

Implemented in `movePlayer` and covered by unit tests:

- Four cardinal directions only. `none`, zero elapsed time or zero speed leave the
  position unchanged.
- Distance = `speed * elapsedMs / 1000`, base speed 3 tiles per second. A clear
  route covers exactly 3 tiles in 1000 ms; 100 ms to the right from (1.5, 1.5) gives (1.8, 1.5).
- A player's position is the **centre** of a 0.7-tile square body (half-size 0.35),
  in tile units. Cell (c, r) covers x in [c, c+1) and y in [r, r+1).
- Walls, intact blocks and anything outside the map stop the body flush against the
  cell edge. Players pass through each other (the function never sees other players).
- The body is swept cell by cell, so a long step or a fast speed-power-up cannot skip
  a wall or block. It is correct for any `elapsedMs` and `speed`. The server is meant
  to call it in 1000/60 ms steps and keep the fraction (not 16 ms).
- **Corner assistance.** When the body is stopped at a corridor entrance, only one of
  the two lanes it overlaps is clear, and the offset from the body centre to that
  lane's centreline is at most 0.2 tile, the body slides toward the centreline.
  The distance budget is spent in this order: travel until blocked, then alignment,
  then travel in the requested direction. It never adds speed, teleports, crosses an
  obstacle, or continues after input stops. Beyond 0.2 the body stays blocked.
- **Bombs (movement side only).** Bombs block movement. Each player whose body
  overlaps a bomb cell when the bomb is placed gets an exit allowance for that cell
  (`grantBombExit`). The allowance ends once the body fully clears the cell (touching
  the edge counts as clear), after which that player cannot re-enter. Other players
  can never enter the cell. An allowance never covers a neighbouring bomb.
- The result includes the traversed path as straight segments (`getPathCells` turns
  it into the cells the body overlapped), so a later damage check can detect crossing flames.

**Proposed assumptions (pending agreement):**

1. "Overlap" always means overlap with positive area. A body flush against a cell edge
   does not overlap the neighbouring cell.
2. A player who stands in a bomb cell without an allowance (for example because the
   caller forgot to grant one) can still walk out, because only newly entered cells are
   tested. The caller is expected to grant allowances at placement.
3. Corner assistance starts only after the body has been stopped by an obstacle in its
   direction of travel; it does not start early while the route ahead is still clear.
4. `path` is empty when the body does not move. Damage for a standing player is
   checked at their position, not through the path.
5. A bomb in the destination lane blocks assistance, like a wall or block.
6. Invalid calls (non-finite values, negative speed or time, unknown direction) throw
   `RangeError`. Normal gameplay refusals are not errors.

**Not implemented yet:** bomb placement, capacity and detonation; flames and flame
damage; pickups and the speed upgrade; lives; `createMatch`, `stepMatch` and
`getMatchSnapshot`; input expiry and queueing inside a match step; sockets. Nothing
here has been integrated with Bader's or Hussain's code, run with several players, or
checked in a browser. Bader's `move(direction)` and `bomb()` keyboard callbacks are
still mocks.

**Open questions for Bader:**

1. **15 x 13 or 13 x 11?** The approved contract's coordinate examples use a 13 x 11
   map, while `PRD.md` and `src/game/map.ts` use 15 x 13 including the border. Movement
   works with either; map generation and spawns were not changed.
2. **Bomb-exit details.** Confirm assumptions 1 and 2 above, and who calls
   `grantBombExit` for players whose bodies overlap a new bomb (proposal: the bomb
   placement rule in B3).
3. **Snapshot field names.** See the proposed fields in [INTERFACES.md](INTERFACES.md#movement-snapshot-fixture-proposed);
   in particular, whether `appliedAtMatchTimeMs` means the time the direction was
   applied or the snapshot's own match time. The fixture uses 100 ms.
