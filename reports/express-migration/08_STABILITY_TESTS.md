# 08 · Stability over 15 minutes

**No leak in either version.** Original (`beb2931`) and migrated (`c35bb57`) ran side by side
for 15.4 minutes on the machine described in [07](07_PERFORMANCE_COMPARISON.md).

```sh
node --expose-gc --import tsx scripts/perf/express-soak.mjs 15 <checkout> dist
```

One server stays up. Four players join, start, place bombs and play for 30 seconds while the built
page is loaded once a second, fresh and again with its ETags. Then all four drop their
connection at once, garbage is collected, and everything still held is counted. This repeats
until time is up. Raw data: [original](evidence/compare-soak-before.jsonl),
[migrated](evidence/compare-soak-after.jsonl).

| After each match | Original | Migrated |
| --- | --- | --- |
| Matches played | 28 | 28 |
| Open connections, rooms, running matches | 0, 0, 0 every time | 0, 0, 0 every time |
| Timers left | 0 every time | 0 every time |
| Connection listeners | 2 every time | 2 every time |
| Match steps discarded | 0 | 0 |
| Updates missed or out of order | None | None |
| Heap after collection, first → last | 14.3 → 14.8 MiB | 16.6 → 17.0 MiB |
| Highest heap after collection | 14.9 MiB | 17.2 MiB |
| Heap growth after the fifth match | 0.012 MiB per match | 0.008 MiB per match |
| Total memory (RSS), lowest to highest | 74–118 MiB | 77–119 MiB |
| Event loop delay p95, median of first and last 7 matches | 20.5 → 19.8 ms | 20.4 → 19.7 ms |
| HTTP p95, median of first and last 7 matches | 8.3 → 10.6 ms | 7.4 → 8.3 ms |
| Clean shutdown at the end | Yes | Yes |

The migrated server keeps about 2 MiB more, which is Express itself, and it does not grow. This
also answers the higher memory seen once in the [side-by-side load run](07_PERFORMANCE_COMPARISON.md):
total memory moved up and down over the same range in both versions.

## Read with care

- Browser suites ran on the same machine for most of this time. That explains single slow HTTP
  values, up to 21 ms in the original and 52 ms in the migrated version. The timing rows above are for
  spotting growth, not for comparing speed.
- Players and server share one process here, so memory includes both.
- 15 minutes and 28 matches do not prove that nothing leaks over days.
- [An earlier run](evidence/before-soak-partial.jsonl) from the first session was cut short and is not used.
