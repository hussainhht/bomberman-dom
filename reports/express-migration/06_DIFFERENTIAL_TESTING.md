# 06 · Original and migrated server compared

> **Historical.** Written for Session 1. The first server was removed afterwards; the current
> state is in [Session 2](../session-2-cleanup/11_FINAL_REPORT.md).

`scripts/perf/express-differential.mjs` runs both versions with the same IDs, seeds,
clock and timers, sends both the same input and compares every reply. Nothing is
masked except the `Date` header.

```sh
node --import tsx scripts/perf/express-differential.mjs ../bb-express-before .
```

The first checkout is `beb2931`, with its dependencies installed.

## What is compared

| Part | Amount | Result |
| --- | --- | --- |
| HTTP requests: every route, method, bad escape, traversal, validator and encoding | 112 | Identical status, headers and body |
| Raw request lines that HTTP clients refuse to send | 15 | Identical bytes |
| Two-player match over real sockets, from join to result | 249 and 248 messages | Identical text and order |
| A whole evening of play, in one global order of every send to every client | 18,722 sends | Identical |
| Scheduler counters after that evening | 19,951 steps, 0 discarded | Identical |

Both versions gave the digest
`4d59bc52fe0a39d74cd29d1459b5c23badbd844c10fba1c1b919afae46a82064` on `a1b51b4`, twice in a row.
The evening covers lobbies, private requests, chat, settings, bots, countdowns, lost
connections, seat return and takeover, pause votes, results and rematches.

**Would it notice a fault?** I put seven deliberate faults into copies of the
orchestrator. The first version of the scenario missed three of them, so I extended it.
It now detects all seven. [Review 3](opus/03_REALTIME_REVIEW.md) tried 36 more: the
comparison caught 15 and the live-server tests 14. Four of the other seven mattered, and each
now has its own test.

[Review 2](opus/02_EXPRESS_REVIEW.md) compared independently: 3,457 raw requests under
three `NODE_ENV` values, and all 264 files of a real build (1,590 comparisons).
One request differed; it is the second row below. Review 3 played 1,126 random sessions on
both versions without a difference.

## Every difference found

| Difference | Class |
| --- | --- |
| A client that resets during a refused upgrade crashed the original server. Now it does not | Intended improvement |
| `ws` 8.23.4 adds `Allow: GET` to the 405 for a non-GET upgrade to `/ws` | Dependency change, harmless |
| A peer that pings and never reads is disconnected instead of filling memory | Intended improvement (`ws` 8.23.4) |
| A socket error starts the 30 s seat hold at once. Before, that waited for the close | Intended improvement. In normal play both happen together |
| Refused upgrades are closed by the server instead of waiting for the client | Intended improvement |
| `listen` and `close` always settle, and remove their listeners | Intended improvement |
| An oversized message from a client that never finishes closing kept its socket for 30 s instead of 10 s | **Migration regression, fixed** in `e921753` (EX-03) |
| Failure log line starts with "HTTP request failed" instead of "Frontend request failed" | Harmless |
| The first address that cannot be parsed prints Node's DEP0170 warning, once per process | Harmless. The reply is the same |
| `Accept-Encoding: gzip;q=0` still gets gzip | Existing baseline issue, kept |
| `If-None-Match` with a list or `W/` never gives a 304 | Existing baseline issue, kept |
| `npm start` needs the development package `tsx` | Existing baseline issue, kept |
| A first tab that joins again after a second tab took its seat gets a new player ID | Intended bug fix (FA-01) |
| Asking for a private room from the results leads into the rematch, instead of waiting for nobody | Intended bug fix (FA-02) |
| A connection that closes during a send while its seat is returned stopped the server | **Migration regression, fixed** (RT-01). Needed a stand-in socket to happen |

No known difference is left unexplained. The comparison cannot see live timers or socket errors;
tests cover those.

## Limits

"Identical" means the content and order of messages, and the status, headers and body of HTTP
answers. The comparison does **not** see:

- the live 60-steps-a-second scheduler, speed, or the moment a message is handled. Timers and
  clocks are simulated here. See the [performance comparison](07_PERFORMANCE_COMPARISON.md),
- heartbeat pings and WebSocket close codes. Server tests cover these,
- the order and spelling of header names in the 112 normal requests. The 15 raw ones include them,
- large files, images, sound and fonts, and downloads that stop halfway. Tests cover each content
  type and a broken download, and Review 2 compared a real build,
- browsers. See the [test results](10_TEST_RESULTS.md).

The output names the two commits it compared.
