# Review 4 · Testing and performance

> **Historical.** Written for Session 1. The first server was removed afterwards; the current
> state is in [Session 2](../../session-2-cleanup/11_FINAL_REPORT.md).

- **Reviewer:** `claude-opus-5-6`, working alone, without the author's conversation
- **Date:** 2026-12-31
- **Reviewed:** `871c558f492a130b028cdd4340c1d3d4df7c8258`, compared with the original `beb2931`
- **Scope:** tests, earlier findings, the comparison of both servers, performance (07), stability (08),
  and the honesty of reports 10, 11 and 13

**What I ran**, on Windows 11 with Node 24.21.0, on loopback, in scratch copies:

- All 935 tests, in two halves with at most six processes.
- 25 deliberate breaks of the server, each against the tests that should notice.
- The comparison of both servers, a 1-minute soak, the timing script, and my own load, leak and
  closed-connection probes.
- Both "fragile" tests with an added delay, on the original and the current code.
- A recalculation of every table in 07, 08 and 13 from the raw files.

## Verdict: pass with conditions

The server is sound. I found no lost test strength, no broken behaviour and no leak. The game
itself is as fast as before. Every number I recalculated in the tables of 07 and 08 is correct.

There is no P0 or P1. The conditions are the four P2 items. One adds two tests. Three correct
the reports, which leave out some results that look bad for the migration and claim a little
more than was measured.

| ID | Severity | In short |
| --- | --- | --- |
| TP-01 | P2 | No test notices if the server keeps closed connections forever |
| TP-02 | P2 | Reports 07 and 13 leave out unfavourable results |
| TP-03 | P2 | The extra CPU is real at 25 players with normal settings, and the reports soften it |
| TP-04 | P2 | "`npm test`: 935 of 935" was not measured with `npm test` |
| TP-05 | P3 | The stability run does less, and sees less, than 08 says |
| TP-06 | P3 | Three sentences in 07 do not match the data |
| TP-07 | P3 | No test covers that the server closes a refused upgrade |
| TP-08 | P3 | Two places still act after sending, as in the original |
| TP-09 | P3 | Some claims in 10 have no raw data, or a different count |
| TP-10 | P3 | The documented load comparison always ends as failed |
| TP-11 | P3 | The limits of the server comparison are not written down |

## Findings

### TP-01 · P2 · No test notices if closed connections are kept

**Where:** `src/server/realtime/peers.ts:65-66`, `src/server/application.ts:36`

**What is wrong:** I made two breaks, one at a time. In the first, a closed connection is never removed
from the peer list and the heartbeat. In the second, a closed socket is never removed from the
`upgraded` set. All 21 test files that touch the live server still passed both times.

**Impact:** The current code is correct. I measured no leak: 0.83 KiB kept per two-player match,
against 0.86 in the original. But a later change could add a leak and nothing would fail. The first
break kept 7.76 KiB per match, the second 2.60. The soak script would not fail either, because it has no limit on
memory (TP-05).

**Fix:** Add one test for each. Open and close a few connections, then check that nothing is held.
This needs a small way to read the two counts, for example a `size` on the peers object.

**Verify:** Remove each of these lines in turn. The new test must fail each time.

### TP-02 · P2 · Unfavourable results are left out

**Where:** `07_PERFORMANCE_COMPARISON.md:18-55`, `13_FINAL_MIGRATION_REPORT.md:30-48`

**What is wrong:**

1. Report 07 says the load run covers 1–100 players. Its tables start at 4, and nothing says that
   1 and 2 were measured too. By the same limits, seven more results would fail there:

   | Players | Would fail, original → migrated |
   | --- | --- |
   | 1 | CPU 70 → 87, memory 76 → 90 MiB, startup 638 → 971 ms |
   | 2 | First page p95 45 → 74 ms, unchanged page p95 10.1 → 13.2 ms, CPU 85 → 94, startup 632 → 968 ms |

   Two players is a normal game size. The limits were set for 4, 10, 25 and 50 in advance, so not
   judging these is fair. Not mentioning them is not.
2. The table in 13 has no row for the unchanged page, which failed its limit at 10 and 50 players.
3. The table in 13 shows memory as −8%, "Pass". Side by side at 25 players it was 103 → 125 MiB (+22%). Report 07
   says that would fail. Report 13 does not mention it.
4. The table in 13 gives frame timing for Chromium only, where nothing changed. In Firefox p95 went from
   105.5 to 116.7 ms. Report 10 has both.

**Impact:** Someone who reads only 13 gets a better picture than the data gives. Most of
these gaps may be noise, but the reader should decide that.

**Fix:** Add sizes 1 and 2 to 07, marked "not judged". In 13, add the unchanged page, the
side-by-side memory and the Firefox value.

**Verify:** Every metric that failed in 07 appears in 13. Every size in the raw file appears in 07.

### TP-03 · P2 · The extra CPU is real at 25 players

**Where:** `07_PERFORMANCE_COMPARISON.md:54-55` and `:83-104`, `13_FINAL_MIGRATION_REPORT.md:41`

**What is wrong:** The reports explain the CPU failure by the heap size that V8 picks, and say "the gap
disappears". It disappears only with a fixed heap size, and the game does not start with that setting.

- **As shipped, the gap repeats.** At 25 players the author's four side-by-side rounds were all higher:
  1.11 to 1.19 times. My two rounds were higher too: 94 and 88, against 73–80 for four runs of the original.
  At 50 players the author measured less CPU, not more.
- **The cause is likely right, but not for the judged run.** In my rounds the main thread cost about the same, and
  the extra was in helper threads and garbage collection. That supports the heap explanation. But in the judged
  run (59 → 84) both versions collected garbage equally often, 4.7 and 5.0 times a second. "CPU followed the
  number of garbage collections" does not explain that run. Much of it is noise: the original alone ranged
  from 57 to 80 at the same rate.
- **The control is weaker than it sounds.** It had no failure in 36, but only in one order. Swap its two
  identical halves and CPU at 25 players fails, 80 → 95.

**Impact:** Small for players: no step was lost and response times held. But the team should know the
real cost before confirming Express.

**Fix:** Say it plainly in 07 and 13: "With normal settings, about 15–20% more CPU at 25 players and
less at 50. Probably V8's heap size. A fixed heap removes it, but we do not use one." Also say that the CPU
limit is within the noise of the alternating runs.

**Verify:** The CPU row in 13 gives the side-by-side result with normal settings, not only the fixed one.

### TP-04 · P2 · "`npm test`: 935 of 935" was a different command

**Where:** `10_TEST_RESULTS.md:9`, `13_FINAL_MIGRATION_REPORT.md:34` and `:117`, `11_ISSUES_AND_FIXES.md:49-51`

**What is wrong:** In the author's logs, the 935 came from a private script that splits the tests and limits
how many run at once. The only log I found of plain `npm test` after the original is from the `ws` update step, and one
Vite proxy test timed out in it. Report 11 mentions this. Reports 10 and 13 do not.

**Impact:** 935 of 935 is true: I got the same result, also with limited processes. But a teammate who types
`npm test` may see a failure that report 10 does not prepare them for.

**Fix:** Run plain `npm test` on the final commit, about three times, on a quiet machine, and report the result. If the proxy
test fails again, give it more time or document a command with `--test-concurrency`. Otherwise name the
real command in 10.

**Verify:** The command in the table, typed as written, gives the number in the table.

### TP-05 · P3 · The stability run does less than 08 says

**Where:** `scripts/perf/express-soak.mjs:103`, `08_STABILITY_TESTS.md:3`, `:10`, `:20`, `:32`

**What is wrong:**

- "Place bombs and play for 30 seconds": each player places one bomb and never moves. Results,
  rematch, pause, chat and the seat hold never happen, because the hold is set to 0.
- "Timers left: 0" cannot show much. The count leaves out timers marked `unref`, and the server's
  repeating timers are all marked that way. I confirmed that Node does not count them.
- "It does not grow" contradicts the table above it: 0.008 MiB per match. The original grew by 0.012.
- The script has no limit on memory, so it cannot fail because of a leak.

**Impact:** "No leak" is probably right, and my own probe agrees. But this run is weaker proof than it looks. A
leak of closed connections, as in TP-01, would be about the size of the growth it already shows.

**Fix:** Correct the wording: "about 8 KiB per match, no more than the original". List what is not covered.
Better: add movement and a finished match, and a memory limit.

**Verify:** With the first break from TP-01 in place, the soak fails or shows a clear difference.

### TP-06 · P3 · Three sentences in 07 do not match the data

**Where:** `07_PERFORMANCE_COMPARISON.md:24-25`, `:107-109`, `:111-113`

- **"Up to 3" ms for the unchanged page.** The judged gaps are 3.6 ms at 10 players and 4.6 ms at 50. One
  side-by-side round had 6.7 ms. The median request was also slower at every size.
- **"In the 10 s runs the migrated version was a little faster."** True at 50 players. At 25, HTTP p95 went
  from 3.8 to 4.3 ms and the unchanged page from 10.3 to 12.6 ms.
- **Limits committed "before the first comparison".** The author's folder has a 2-second trial of both versions, four
  minutes before that commit. It already used the same limits: all 24 pass or fail marks agree. So
  no limit was loosened afterwards, but the sentence should say "before the first full comparison".

**Impact:** Small. The conclusions stay the same.

**Fix:** Correct the three sentences.

**Verify:** Compare them with `compare-load.jsonl` and `compare-load-10s.jsonl`.

### TP-07 · P3 · Closing a refused upgrade is not tested

**Where:** `src/server/application.ts:12`

**What is wrong:** The server now closes a refused upgrade itself, even if the client never does. I removed that
line and all 21 test files still passed. The shutdown fix (EX-01) closes the same sockets later and hides the loss.

**Impact:** Without this line, a client can hold a refused connection open. I measured it 1.5 seconds after the
refusal: 1 socket open in the original, 0 now, 1 with the line removed.

**Fix:** Add a test with a half-open client. After the refusal, the server must have no connection left while it
is still running.

**Verify:** Remove the line. The new test must fail.

### TP-08 · P3 · Two places still act after sending

**Where:** `src/server/orchestrator.ts:981-984` and `:384-390`

**What is wrong:** This is the pattern behind GN-02. A send can close a connection at once, which can delete the
room, and then the code carries on.

- `startMatch` sends `game:start` and then adds the match to the scheduler. If everyone drops during the send,
  the room is gone but the match stays in the scheduler forever.
- `room:answer-join` answers the host and then admits the guest. If the host drops during the answer, the guest is
  told they are in a room that no longer exists.

**Impact:** Very small. I reached both only with simulated sockets and the seat hold set to 0. The game uses 30
seconds, so the room is still there. The original does the same. I read the other sends in this file and they are guarded.

**Fix:** In `startMatch`, add the match before sending. I tried this and the three related test files pass. In
`room:answer-join`, check that the room still exists before `admit`.

**Verify:** A test with a socket that closes during `send` and a seat hold of 0, like the one for GN-02.

### TP-09 · P3 · Some claims in 10 have no data behind them

**Where:** `10_TEST_RESULTS.md:25-39`, `:44`, `:68`, `:76-84`

- "Every run" links to a file without every run. Two further failures of the lobby suite on the original,
  from a temporary copy, and an earlier Firefox menu failure are only in the author's working folder.
- The Firefox menu suite is given as 0 of 4 on the original. I count 2 in the evidence and 3 in the working logs.
- Four of the lobby rows come from a temporary copy of the suite. The data says so, report 10 does not.
- The "start only" table and the two delay experiments have no raw data or script.

**Impact:** The conclusions are fair, and I repeated the delay experiments myself (see below). But a teammate cannot check them.

**Fix:** Add the missing rows and the two small experiment scripts to `evidence/`, or say "not kept". Correct the count.

**Verify:** Each count in report 10 can be counted in the linked file.

### TP-10 · P3 · The documented load comparison always ends as failed

**Where:** `docs/technical/DEVELOPMENT.md:197`, `13_FINAL_MIGRATION_REPORT.md:119`, `scripts/perf/express-load.mjs:285`

**What is wrong:** Startup now always breaks its limit, so the command always exits with an error. The docs do not say this.

**Impact:** A teammate will think they broke something, or will learn to ignore the result.

**Fix:** One sentence next to the command: "Compared with `beb2931`, startup fails by about 0.35 s. That is expected."

**Verify:** Read the docs next to the output of one run.

### TP-11 · P3 · Say what the server comparison cannot see

**Where:** `06_DIFFERENTIAL_TESTING.md:60-62`, `scripts/perf/express-differential.mjs`

**What is wrong:** The comparison is strong on message content and order. Its "Limits" section names only speed. It also
does not compare:

- the live 60-steps-a-second scheduler, or the time a message arrives against the time it is handled,
- heartbeat pings and WebSocket close codes,
- the order and spelling of HTTP headers in its 112 normal requests,
- large files, images, sound and fonts, or downloads that stop halfway.

Also, the output does not name the two versions compared.

**Impact:** Other tests cover much of this. But "identical" can be read as more than it is.

**Fix:** Add this list to the report, and print both commit numbers in the output.

**Verify:** Read the report. Run the script and find both commits in its output.

## Earlier findings, checked again

"Break" means I removed the fix in a copy and the intended test failed.

| Finding | Fixed? | How I checked |
| --- | --- | --- |
| EX-01 Shutdown waits for a peer that never reads | Yes | Break: both "peer that never reads" tests fail |
| EX-03 Failed connection stays in the heartbeat | Yes | Break: its test fails |
| EX-04 One path for file errors | Yes | Reading only. My break did not change behaviour, so it proves nothing |
| EX-05 Missing tests for shutdown and error answers | Yes | Three breaks, all noticed. The error answer is checked under all three `NODE_ENV` values |
| RT-01 Sending to a connection that closes | Yes | Two breaks, both noticed |
| RT-02 Pause timer not set again | Yes | Break: its test fails |
| RT-03 Three untested details of queued input | Yes | Three breaks, all noticed |
| GN-01 Late bind error ends the process | Yes | Break: the rewritten test, with a named pipe, fails |
| GN-02 Vote that ends with the room | Yes | Break: its test fails. Two similar places remain, TP-08 |

## Area by area

**Tests.** No finding on lost strength. I compared all test files with `beb2931`. Nothing was removed or
skipped. Ten existing files changed only an import or an internal name. My run: 345 of 345 server tests and
589 of 590 others. The one failure was my copy missing the `.githooks` folder. With the folder, that file passes. The new
tests check what they say, apart from the gaps in TP-01 and TP-07. One small gap more: I changed the content type of `.mp3` files,
and none of the three HTTP test files noticed.

**Comparison of both servers.** I ran it: 112 requests, 15 raw request lines and 18,722 messages, identical. The result is
the same digest as in the report, `4d59bc52…`.

**Performance.** The tables, the 11 failures of 48 and the control are correct. In 152 load runs no step was discarded and
no update lost. I confirmed the startup cost myself: about 0.34 s more, and 303–330 ms to import Express alone.

**Stability.** The numbers in 08 match the raw data. My 1-minute run ended with no open connection and no room. 7,500 refused
upgrades left about 0.01 KiB each, in both versions.

**The two fragile tests.** The claim is right. With no delay both pass. With the delay from report 10 both fail, on the original
and on the current code. The current code failed on the same lines as in the author's logs. The migration did not cause this.

**What is still open.** The status "partially verified" is fair. Report 13 says clearly that two real computers and 60 FPS have not
been tested. "Not better, not worse" is the right conclusion for the two unreliable browser suites.

**Commands.** The comparison, soak and timing commands work as written, except for the shorter soak time I used. I read the others and saw
nothing that would stop a teammate, apart from TP-04 and TP-10. `dist` needs `npm run build` first.

## What I could not check

- **Plain `npm test`.** It starts more processes than I was allowed. This is why TP-04 asks for it.
- **Browsers.** I ran none. I compared the claims with the saved results only.
- **The 15-minute soak and the full load comparison.** I recalculated them from the raw files. My own load runs were
  shorter: two rounds of 15 seconds at 25 players.
- **Real networks, a second computer and a real screen.**
- **A quiet machine.** Other programs were running, so my CPU values show a direction, not an exact cost.
- **`npm ci`, `npm audit`, the build and the type checks.** I did not repeat them.
