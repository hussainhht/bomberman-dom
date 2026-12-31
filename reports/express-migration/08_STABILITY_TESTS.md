# 08 · Stability over 15 minutes

> **Historical.** Written for Session 1. The first server was removed afterwards; the current
> state is in [Session 2](../session-2-cleanup/11_FINAL_REPORT.md).

**No leak found in either version.** Original (`beb2931`) and migrated (`049510a`) ran side by side for
15.1 minutes on the machine described in [07](07_PERFORMANCE_COMPARISON.md), with nothing else running.

```sh
node --expose-gc --import tsx scripts/perf/express-soak.mjs 15 <checkout> dist
```

One server stays up. Four players repeat the same round, about 26 seconds long:

1. Join a private room, start, walk in changing directions and chat.
2. Pause by vote and resume. One player loses the connection and takes the seat back.
3. Bomb until the match ends, then start a rematch.
4. All drop at once.

Meanwhile 20 other connections a second come and go for ten seconds: ten open the game connection and
leave, ten are refused. The built page is loaded once a second, fresh and again with its ETags. After
each round, garbage is collected and everything still held is counted. The script fails if a
connection, room, match or timer is left, if an update is missed, or if memory grows by more than
64 KiB a round. Raw data: [original](evidence/compare-soak-before.jsonl),
[migrated](evidence/compare-soak-after.jsonl).

| After each round | Original | Migrated |
| --- | --- | --- |
| Rounds, each with a finished match and a rematch | 35 | 35 |
| Connections, rooms, running matches left | 0, 0, 0 every time | 0, 0, 0 every time |
| Timers of the server's own code | 2 every time, the standing ones | 2 every time |
| Connection listeners | 2 every time | 2 every time |
| Match steps discarded | 0 | 0 |
| Updates missed or out of order | None | None |
| Heap after collection, first → last | 16.5 → 17.3 MiB | 18.8 → 19.5 MiB |
| Heap growth per round, after the fourth | 12 KiB | 12 KiB |
| Total memory (RSS), lowest to highest | 96–137 MiB | 120–167 MiB |
| Event loop delay p95, median of first and second half | 17.2 → 17.2 ms | 17.2 → 17.2 ms |
| HTTP p95, median of first and second half | 33.5 → 23.9 ms | 28.7 → 25.1 ms |
| Clean shutdown at the end | Yes | Yes |

The migrated server keeps about 2.3 MiB more heap, which is Express itself, and its total memory is
about 24–30 MiB higher here. Both grow by the same 12 KiB a round. That growth slows down over the run,
and most of it came in the first ten rounds.

## Would it notice a leak?

Yes, for connections. I planted two leaks in copies of the server, one at a time, and ran 11 rounds of each:

| Version | Growth per round | Result |
| --- | ---: | --- |
| Current code | 21 KiB | Pass |
| Closed players are never forgotten | 395 KiB | **Fails** |
| Refused connections are never forgotten | 209 KiB | **Fails** |

## Read with care

- Players and server share one process here, so memory includes both. HTTP times include the 20 other
  connections a second, so do not compare them with report 07.
- A leak below about 50 KiB a round would pass. That is roughly 250 bytes for each connection.
- 15 minutes and 35 matches do not prove that nothing leaks over days.
- An older, simpler version of this script ran for 15.4 minutes on `c35bb57`. Nobody moved there and no
  match ended, so this run replaces it. Its data is in the Git history, at `871c558`.
  [A run from the first session](evidence/before-soak-partial.jsonl) was cut short and is not used.
