# Game rules

**Owner:** qalnasha. Items marked **proposed** need team agreement; open rules are
listed in [PRD.md](../PRD.md) section 5.

## Map

Code: [src/game/map.ts](../src/game/map.ts), tests:
[tests/game/map.test.ts](../tests/game/map.test.ts).

- **Size:** 15 x 13 cells including the border (`x` 0–14, `y` 0–12), stored as `tiles[y][x]`.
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
