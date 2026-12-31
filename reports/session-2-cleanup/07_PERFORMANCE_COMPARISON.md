# 07 · Performance: original, Session 1 and Session 2

## Plan, written and committed before the first measurement

| Arm | Commit | What it is |
| --- | --- | --- |
| A | `beb2931` | The original server without Express |
| A again | `beb2931` | A second process of the same checkout: shows what noise alone does |
| B | `032bba8` | The end of Session 1, with the retired server still in the tree |
| C | the current branch | Session 2 |

- **Main run:** all four arms at the same moment, 4, 10, 25 and 50 players, 5 rounds of 8 s
  each, plus three visitors per arm who keep loading the page. Another arm starts first in
  each round. Session 1 found that alternating runs cannot judge CPU: one copy of the
  original differed from another by up to 19%.
- **Stress:** A, B and C at the same moment with 100 players, 2 rounds. Reported, not judged.
- **Startup:** one server at a time, A and C alternating, then B and C, 5 starts each.
- **Match timing:** `server-timing.mjs`, 5 rounds per version, alternating.
- **Stability:** `express-soak.mjs` on C, up to 60 minutes.

The limits are the 12 at the top of `scripts/perf/express-load.mjs`, unchanged since `71c6530`.
A limit fails when the median is worse by more than both its percentage and its absolute
amount. C is judged against A and against B, and "A again" against A.

Every run uses the same `dist`, only this computer and only loopback addresses.
