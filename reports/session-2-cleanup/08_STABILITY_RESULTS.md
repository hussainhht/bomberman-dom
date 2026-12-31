# 08 · Stability

**5.2 minutes, 12 matches with 12 rematches: nothing was left behind.** This is short. The
60 minutes in the plan were cut because the owner asked for less testing. Session 1 ran
[15 minutes](../express-migration/08_STABILITY_TESTS.md).

One server stayed up while four players joined, moved, chatted, paused, lost a connection and took
the seat back, bombed each other to the end and started a rematch. Each round 200 other connections
came and went, and the page was loaded every second. The Chromium suites ran at the same time.

| After each round, and at the end | Result |
| --- | --- |
| Open connections, rooms, running matches | 0, 0, 0 |
| Match steps discarded | 0 |
| Updates missed by a player | 0 |
| Timers of the server while empty | 2 in every round, 0 after closing |
| Heap kept per round | +31 KiB. The limit is 64 |
| Heap after a round | 18.1 MiB at first, 18.7 after round 9, 18.7 after round 12 |
| Memory after a round | 101 to 134 MiB |

[Raw data](evidence/stability.jsonl).

- Almost all of the growth is before round 9; the last four rounds added nothing. Session 1 saw the
  same: 21 KiB a round in a short run, 12 KiB over 35 rounds.
- Five minutes cannot show a leak smaller than about 30 KiB a round.
- **The first attempt failed, and not because of the server:** I rebuilt the page while the server was
  delivering it, so one file was missing. The run was repeated with a separate build.
