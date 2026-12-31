# 05 · Native server performance

> **Historical.** Written for Session 1. The first server was removed afterwards; the current
> state is in [Session 2](../session-2-cleanup/11_FINAL_REPORT.md).

Windows 10.0.26300, AMD Ryzen 7 5700U, 16 logical processors, 16,473,051,136 bytes
physical memory. See [raw observations](evidence/before-load.jsonl) and
[server timing](evidence/before-timing.json). Run on the migration checkout
against the isolated original with its dependencies installed.

```sh
node --import tsx scripts/perf/express-load.mjs ../bb-express-before 3 3
```

For the existing instrumented movement workload, run
`node --import tsx scripts/perf/server-timing.mjs 6 0 4 2` from the original
checkout or set `PERF_SERVER_SOURCE` to its src directory. Two four-person
matches ran on the same event loop as clients. The first room delivered
59.98 logical ticks and 20.16 updates per wall second. No sequence gaps.

The load probe runs the server in a fresh child for each size. It includes
TypeScript loader and first successful health response in startup. Each
sample warms up for one second, then probes a rotating peer with clock:ping
and GET /health for three seconds. Rooms hold up to four members, with the
last five split 3+2. One client stays in a lobby. Network counts are inbound
application payloads observed by the peers, excluding framing. RSS and heap
are end samples. CPU is process time as a percentage of one core. The loop
histogram samples at 2 ms. Each row below is a median of three run values.

| Clients | HTTP p95 ms | WS p95 ms | Ticks/s per active room | Steps discarded |
|---:|---:|---:|---:|---:|
|1|2.04|1.72|N/A|0|
|2|2.16|2.17|60.08|0|
|4|1.99|2.61|59.89|0|
|8|2.38|3.03|60.08|0|
|10|2.50|4.00|60.10|0|
|25|3.11|5.12|60.07|0|
|50|7.29|8.45|60.48|0|
|100|9.14|10.30|40.64|1000|

This first series overlapped browser automation. At 100 peers the baseline
already exceeded scheduler capacity. Four-player startup varied from 1.06
to 4.61 seconds. Use [the comparison](07_PERFORMANCE_COMPARISON.md) for
controlled follow-up. This run cannot establish a speedup or a capacity target.
