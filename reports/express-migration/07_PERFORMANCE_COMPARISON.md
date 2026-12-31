# 07 · Performance, original against migrated

> **Historical.** Written for Session 1. The first server was removed afterwards; the current
> state is in [Session 2](../session-2-cleanup/11_FINAL_REPORT.md).

**The game keeps its timing. The server starts about 0.35 s later, does a little more work per
page request, and with normal settings uses about 15–20% more CPU at 25 players and less at 50.**
Eleven of the 48 limits I had fixed in advance failed. Four are that startup time. The other
seven are discussed below.

Original is `beb2931`. Migrated is `dbf6608`, or `c35bb57` for the side-by-side runs;
between them only two small guards were added. The current code, `abadb69`, adds five small changes to joining
and starting a room, and none to a running match. I did not repeat the load runs for that.

## How it was measured

One Windows 11 laptop (Ryzen 7 5700U, 16 threads, 16 GB), Node 24.21.0. Server and players
run on this machine, in separate processes for the load runs, while ordinary desktop
programs were open. Both versions serve the same `dist`.

| Run | What it does | Raw data |
| --- | --- | --- |
| Match timing | 2 rooms × 4 players, 5 s, 5 rounds each, alternating | [timing](evidence/compare-timing.jsonl) |
| Load | 1–100 players, plus three visitors who keep loading the page, 3 s, 5 rounds each, alternating | [load](evidence/compare-load.jsonl) |
| Control | The original against itself, same script | [control](evidence/compare-load-control.jsonl) |
| Longer load | 25 and 50 players, 10 s, 4 rounds each, alternating | [10 s](evidence/compare-load-10s.jsonl) |
| Side by side | Original, a second copy of it, and migrated **at the same moment**, 20 s, 4 rounds | [default](evidence/compare-side-by-side.jsonl), [fixed heap](evidence/compare-side-by-side-fixed-heap.jsonl) |

The limits are at the top of `scripts/perf/express-load.mjs` and were committed in
`71c6530`, before the first full comparison. A 2-second trial of both versions four minutes earlier
already used the same limits. A limit fails when the median is worse by more than
both a percentage and an absolute amount.

## The match itself

| Two rooms of four, medians | Original | Migrated |
| --- | ---: | ---: |
| Match steps per second | 59.97 | 59.99 |
| Steps run, of 600 | 600 | 600 |
| Steps discarded, updates missed | 0, 0 | 0, 0 |
| One step, mean / p95 (ms) | 0.467 / 1.235 | 0.462 / 1.219 |
| Update reaching a player, p95 (ms) | 2.58 | 2.55 |
| Event loop delay p99 (ms) | 18.8 | 18.4 |

In all 152 load runs, both versions discarded no step and lost no update. With 2 to 100
players each room kept 59.7 to 60.5 steps per second.

## Under load

Medians, original → migrated. **Bold** failed its limit.

| Players | HTTP p95 ms | WebSocket p95 ms | Unchanged page p95 ms | CPU, % of a core | Memory MiB | Startup ms |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1, not judged | 3.1 → 3.6 | 2.8 → 3.0 | 9.8 → 10.9 | 70 → 87 | 76 → 90 | 638 → 971 |
| 2, not judged | 3.3 → 4.2 | 3.1 → 3.3 | 10.1 → 13.2 | 85 → 94 | 84 → 83 | 632 → 968 |
| 4 | 4.1 → 3.7 | 3.7 → 3.7 | 10.5 → 11.1 | 83 → 78 | 89 → 95 | **750 → 1092** |
| 10 | 3.3 → 3.5 | 3.2 → 3.7 | **7.4 → 11.1** | **71 → 78** | 112 → 92 | **656 → 980** |
| 25 | 3.4 → 3.5 | 4.3 → 4.2 | 7.5 → 9.1 | **59 → 84** | 100 → 92 | **633 → 976** |
| 50 | **5.0 → 6.4** | **5.4 → 7.0** | **13.3 → 17.9** | **78 → 98** | 91 → 98 | **635 → 1077** |
| 100, not judged | 4.8 → 5.2 | 5.6 → 5.6 | 11.4 → 14.1 | 96 → 100 | 103 → 107 | 646 → 972 |

"Unchanged page" is five files requested again with their ETag. I had set limits for 4, 10, 25 and 50
players only. By the same limits, CPU, memory and startup would also fail at 1 player, and startup, CPU,
the unchanged page and the first page (p95 45 → 74 ms) at 2.

The control had no failed limit in 36. That is weaker than it sounds: CPU at 25 players was 95 for
one copy of the original and 80 for the other. In the other order it would have failed. **So the CPU
limit is within the noise of the alternating runs**, and I repeated it side by side.

## More measurements

Medians of the alternating load runs, original → migrated.

| | 4 players | 25 players | 50 players | 100 players |
| --- | --- | --- | --- | --- |
| HTTP p50 / p95 / p99 ms | 0.8 / 4.1 / 7.3 → 0.9 / 3.7 / 6.7 | 0.8 / 3.4 / 5.3 → 0.9 / 3.5 / 6.0 | 1.7 / 5.0 / 8.0 → 1.7 / 6.4 / 10.1 | 2.0 / 4.8 / 7.8 → 2.1 / 5.2 / 7.8 |
| WebSocket p50 / p95 / p99 ms | 1.2 / 3.7 / 5.9 → 1.2 / 3.7 / 6.6 | 1.7 / 4.3 / 5.4 → 1.7 / 4.2 / 5.1 | 2.5 / 5.4 / 6.3 → 2.5 / 7.0 / 9.7 | 2.5 / 5.6 / 7.5 → 2.8 / 5.6 / 7.3 |
| Update interval p50 / p95 / p99 ms | 49.3 / 61.7 / 63.8 → 48.6 / 61.6 / 63.8 | 49.0 / 61.7 / 64.0 → 48.8 / 61.6 / 63.6 | 49.3 / 60.7 / 63.4 → 49.6 / 60.9 / 63.6 | 49.5 / 60.2 / 64.5 → 49.5 / 60.1 / 65.0 |
| First page load p50 / p95 ms | 39 / 66 → 42 / 60 | 38 / 49 → 39 / 47 | 58 / 102 → 58 / 115 | 59 / 76 → 61 / 81 |
| Event loop p50 / p99 ms | 2.2 / 15.8 → 2.3 / 15.7 | 2.3 / 17.3 → 2.3 / 17.2 | 2.5 / 18.2 → 2.7 / 18.1 | 2.6 / 19.3 → 2.7 / 18.4 |
| Heap MiB | 15 → 18 | 22 → 21 | 22 → 23 | 25 → 27 |
| Collections per second, longest ms | 8.3 / 3.7 → 5.6 / 3.8 | 4.7 / 0.8 → 5.0 / 1.0 | 7.3 / 0.9 → 9.6 / 3.8 | 10.9 / 3.1 → 6.7 / 1.0 |
| Sent to players, messages/s and MiB/s | 141 / 0.4 → 142 / 0.3 | 561 / 2.1 → 561 / 2.1 | 1058 / 4.3 → 1060 / 4.3 | 2065 / 8.6 → 2058 / 8.6 |

Every run ended with no open connection, no room left and every opened file closed.

**Build time is the same.** `npm run build`, six times each, taking turns: median 3.32 s for the original
and 3.34 s migrated ([raw data](evidence/compare-build.jsonl)). Both produce 264 files, and 261 of them are
identical. The page and its two scripts differ because of the newer Vite.

## Why the limits failed

**Startup: Express has to be loaded.** Importing it alone takes 305–341 ms in plain Node and
392–430 ms through `tsx`. Nothing else at startup changed. It happens once per launch.

**CPU: more at 25 players, less at 50.** Running both at the same moment removes the effect of
clock speed and other programs. With normal settings:

| Side by side, medians | Original | Original again | Migrated | Migrated ÷ originals, each round |
| --- | ---: | ---: | ---: | --- |
| CPU %, 25 players | 87 | 92 | 104 | 1.11, 1.19, 1.14, 1.16 |
| CPU %, 50 players | 100 | 102 | 89 | 0.85, 0.93, 0.83, 0.96 |
| Collections per second, 25 players | 7.2 | 7.2 | 9.3 | 1.10, 1.52, 1.32, 1.12 |
| Collections per second, 50 players | 8.7 | 9.3 | 4.9 | 0.44, 0.67, 0.44, 0.79 |

At 25 players the migrated version was higher in all four rounds, and [Review 4](opus/04_TESTING_PERFORMANCE_REVIEW.md)
saw the same in two more. At 50 it was lower. The probable cause is V8: in these runs CPU followed the
number of garbage collections. V8 grows its area for new objects in steps, and a small change in what a
program allocates moves those steps. To test that, I gave all three the same fixed size
(`--min-semi-space-size=16 --max-semi-space-size=16`):

| Side by side, fixed heap area | Original | Original again | Migrated | Migrated ÷ originals, each round |
| --- | ---: | ---: | ---: | --- |
| CPU %, 25 players | 79 | 81 | 80 | 0.96, 0.91, 1.04, 1.01 |
| CPU %, 50 players | 90 | 91 | 92 | 0.97, 1.00, 0.93, 1.07 |
| Main thread %, 25 players | 51.7 | 52.4 | 53.6 | 1.04, 1.02, 1.04, 1.01 |
| Main thread %, 50 players | 63.8 | 63.8 | 64.1 | 0.98, 0.99, 1.00, 1.03 |

With that setting the gap is gone, apart from roughly 1–2 points of one core for about 250 page and
health requests a second. **But we do not start the game with that setting**, so the first table is what
you get. The explanation also does not cover the judged run (59 → 84): there both collected garbage
equally often. Much of that difference is noise, as the original alone ranged from 57 to 80.

**WebSocket and HTTP p95 at 50 players did not come back.** In the 10 s runs at 50 players the migrated
version was a little faster (HTTP 4.0 against 4.3 ms, WebSocket 4.5 against 5.4 ms). At 25 it was a little
slower (HTTP 4.3 against 3.8 ms, WebSocket 4.3 against 4.2 ms). Side by side they were equal within the
spread of the two originals.

**The unchanged page is a little slower.** Its median was higher at every size in the judged run, by
0.6 to 1.6 ms for five files. Its p95 was up to 4.6 ms higher there, and 6.7 ms in one side-by-side round.
This is the extra work Express does for each request. A player pays it once, when the page loads.

**Memory is a little higher side by side.** At 25 players the originals used 100 and 106 MiB and the
migrated version 125, or 112 and 113 against 125 with the fixed heap. At 50 there was no difference with normal
settings. The judged run did not show it. In the [stability run](08_STABILITY_TESTS.md) it was 24–30 MiB.

## Verdict against the limits

| Metric | Result |
| --- | --- |
| Match steps, discarded steps, missed updates, update interval, event loop | Pass in every run |
| HTTP and WebSocket p95 | Failed once at 50 players, not repeatable |
| CPU | Failed at 10, 25 and 50 when alternating, and at 25 and 50 in the 10 s run. Side by side it is 15–20% higher at 25 and about 12% lower at 50. Accepted: no step was lost |
| Unchanged page p95 | Failed at 10 and 50. A few ms per page load, accepted |
| Memory | Pass in the judged run. Side by side at 25 players 125 against about 103 MiB, which would fail. It grows no faster than before, see the [stability run](08_STABILITY_TESTS.md) |
| Startup | Fails, about +0.35 s, accepted as the price of Express |

I changed no limit after seeing results, and no Node setting. A fixed heap area lowered CPU
in both versions at 25 players and could be looked at later, on its own.

## What this does not show

- Real networks. Every player was on this machine.
- A maximum number of players. At 100 both versions still kept 60 steps per second here,
  while the [first baseline run](05_BASELINE_PERFORMANCE.md), taken while browsers ran, did not.
- The last original row of the 10 s run overlapped two short test files. The side-by-side
  runs do not have that problem.

## Repeat it

```sh
node --import tsx scripts/perf/express-load.mjs <original>,<migrated> 5 3 1,2,4,10,25,50,100 dist
```

For side by side, start `express-load.mjs <checkout> 1 20 25 dist` three times at once. The
heap flags go before `--import`.
