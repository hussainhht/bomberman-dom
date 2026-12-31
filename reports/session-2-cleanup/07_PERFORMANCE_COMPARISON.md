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

## Changes to the plan, written before the run they apply to

1. **The first main run is invalid and is not used.** All four arms were driven by one
   player process. At 50 players it was the bottleneck: round trips of about 150 ms in every
   arm, against about 5 ms in Session 1, and the arm that started last measured while the
   others were already finished. Its
   [data](evidence/side-by-side-invalid-shared-client.jsonl) is kept. Now each arm has its
   own player process and all of them measure in the same seconds. The limits did not change.
2. **Fewer runs.** The owner asked for less testing, and the laptop is on battery at under 20%.
   The main run is A, B and C, 3 rounds of 5 s, without the second copy of A. The stress run
   is left out, and the stability run is short.

## Result

**The cleanup made the server neither faster nor slower. Compared with the original, Express still
costs about 0.4 s at startup and 12–28% more CPU. No match step and no update was lost in any run.**

C against B: 47 of 48 limits pass. C against A: 37 of 48 pass.

Medians, A → B → C. **Bold** fails its limit against A.

| | 4 players | 10 players | 25 players | 50 players |
| --- | --- | --- | --- | --- |
| Startup ms | **904 → 1430 → 1362** | **867 → 1328 → 1261** | **821 → 1348 → 1285** | **799 → 1230 → 1210** |
| HTTP p50 ms | 1.2 → 1.3 → 1.4 | 1.1 → 1.2 → 1.2 | 1.8 → 2.2 → 2.2 | 2.1 → 2.4 → 2.3 |
| HTTP p95 ms | **4.9 → 6.0 → 6.0** | 5.0 → 5.1 → 5.0 | 6.4 → 6.4 → 7.3 | 6.4 → 8.1 → 6.7 |
| HTTP p99 ms | 9.5 → 11.2 → 11.4 | 8.8 → 6.9 → 8.6 | 10.1 → 10.7 → 11.9 | 10.8 → 12.3 → 12.3 |
| WebSocket p50 ms | 1.3 → 1.6 → 1.6 | 1.6 → 1.6 → 1.6 | 2.7 → 2.8 → 2.6 | 3.0 → 3.1 → 2.9 |
| WebSocket p95 ms | **4.7 → 5.2 → 5.8** | 4.5 → 4.9 → 4.4 | **5.8 → 6.4 → 7.5** | 6.3 → 6.8 → 6.2 |
| WebSocket p99 ms | 8.5 → 8.7 → 9.4 | 10.3 → 8.6 → 7.8 | 11.4 → 11.4 → 14.6 | 14.4 → 13.7 → 10.7 |
| Update interval p95 ms | 61 → 61 → 61 | 62 → 61 → 61 | 61 → 60 → 60 | 60 → 59 → 60 |
| First page p95 ms | 71 → 81 → 81 | 77 → 80 → 75 | 109 → 133 → 122 | 99 → 109 → 110 |
| Unchanged page p95 ms | 16.4 → 15.8 → 16.0 | 12.5 → 15.4 → 14.6 | 28.6 → 20.8 → 22.7 | 16.0 → 24.5 → 17.6 |
| Event loop p99 ms | 15.6 → 15.7 → 15.6 | 15.9 → 16.1 → 15.9 | 17.3 → 16.2 → 16.6 | 18.5 → 18.3 → 18.6 |
| CPU, % of a core | **88 → 98 → 99** | **80 → 99 → 100** | **90 → 117 → 115** | **98 → 114 → 117** |
| Main thread, % of a core | 47 → 50 → 50 | 48 → 52 → 53 | 60 → 69 → 63 | 63 → 64 → 65 |
| Collections per second | 9.2 → 10.0 → 9.6 | 3.8 → 9.6 → 11.2 | 3.6 → 9.2 → 9.6 | 4.0 → 8.8 → 8.4 |
| Memory MiB | 81 → 94 → 88 | 91 → 98 → 96 | 97 → 100 → 95 | 97 → 112 → 111 |
| Heap MiB | 14 → 18 → 17 | 18 → 20 → 17 | 24 → 20 → 19 | 17 → 24 → 24 |
| Steps per second and room | 60.0 → 60.1 → 60.1 | 60.0 → 60.0 → 60.0 | 60.0 → 60.0 → 60.1 | 60.1 → 60.1 → 60.1 |
| Sent to players MiB/s | 0.35, all | 0.83, all | 2.09, all | 4.27 → 4.26 → 4.27 |

36 runs, [raw data](evidence/side-by-side.jsonl). Every server ended with no connection, no room and
no open file. The absolute times are higher than in Session 1 because three servers and three
sets of players share the computer; compare within a row only.

## The limits that failed

| Limit | Cause |
| --- | --- |
| Startup, 4 of 4 sizes | Loading Express. Alone it takes 420–466 ms in plain Node, most of it finding and reading the files of 68 packages, and compiling them is only 63 ms of that. It happens once per launch. Removing the retired server saved about 20–70 ms |
| CPU, 4 of 4 sizes | Present since Session 1 and not changed by the cleanup. The main thread, which runs the game, does 3–10% more. The rest is garbage collection in helper threads: more than twice as many collections at 10, 25 and 50 players. Session 1 showed that the gap closes when both versions get the same fixed size for new objects |
| WebSocket p95 at 4 and 25 players, against A and once against B | About 1 to 1.7 ms. At 10 and 50 players C is faster than B and no slower than A, so I read it as noise of three 5-second rounds. I did not prove that |
| HTTP p95 at 4 players | 1.1 ms. B has the same value, so it is not from the cleanup |

Of the 11 limits that failed in Session 1, startup and CPU fail again. The unchanged page, HTTP and
WebSocket p95 at 50 players pass this time.

**Nothing was optimised.** The one change with evidence behind it is a larger fixed area for new
objects (`--min-semi-space-size=16 --max-semi-space-size=16`), which lowered CPU in both versions in
Session 1. It changes how everyone starts the game, so it is a decision for later, not part of a cleanup.

## Limits of this comparison

- Three rounds of 5 s, on one laptop. It just came back on power with a nearly empty battery.
- No 100 player run and no separate startup or match timing runs. The owner asked for less testing.
- C was measured at `e62d511`, before the fixes from the [reviews](09_OPUS_REVIEW.md). They change joining, a late
  rematch and pauses, and nothing that runs in every match step.
