# Review 3 · Real-time systems

> **Historical.** Written for Session 1. The first server was removed afterwards; the current
> state is in [Session 2](../../session-2-cleanup/11_FINAL_REPORT.md).

| | |
| --- | --- |
| Reviewer model | Claude Opus 5.6, `claude-opus-5-6` (independent review task; did not write this code) |
| Reviewed | `6c1a4bc5ef1ecbfa5cbf6b5802b7ec055608224e` against `beb2931b02f8725788c304f4e3fcab5e4c7ea137` |
| Commits | `adb6a90` (lifecycle), `6ee577b` (module split), `1c8d25c` (scenario), `6c1a4bc` (extraction) |
| Also looked at | `e3caa20`, the main checkout's latest commit, only to see whether findings still apply. It was not fully reviewed |
| Date | 2026-12-30 |
| Scope | Orchestrator, `realtime/*`, match inputs, pause, pause replies, lobby split, lifetime in `application.ts`, comparison and timing scripts. HTTP and Express belong to Review 2 |

## Verdict: pass, with two P2 items to fix or justify before merge

There is no P0 or P1. In conditions real `ws` can produce, I found no
behavior change except the declared ones and RT-04. My own randomized comparison
of 1,126 sessions against the original gave no differences.

1. **RT-01:** the extraction dropped one guard. A connection that closes during a
   send can now crash the server. I could not trigger this with real `ws`. The fix
   is one character.
2. **RT-02:** no test would notice if Resume stopped waking the match.

Severity: **P0** blocks; **P1** must fix; **P2** fix or justify; **P3** optional.

## Findings

### RT-01 · P2 · Confirmed defect, not reachable with real `ws` in my tests · Resuming a seat can throw

- **Where:** `src/server/orchestrator.ts:476`. Original: `:603` and `:1106`
- **Explanation:** `handleResume` sends `game:start`, then calls
  `room.activeMatch.pause.rosterChanged(...)`. The original went through
  `pauseRosterChanged`, which read `room.activeMatch?.pause`. If the connection
  closes, or the orchestrator is disposed, during that send, the room is already
  gone and the new code throws a `TypeError`.
- **Impact:** An exception in a message handler ends the process and every match.
  `ws` 8.23.4 did not close or fail inside `send()` in my probes with destroyed and
  reset sockets, so I do not expect it in play.
- **Evidence:** With in-memory sockets that close during `send`, 2 of 1,209 sessions
  threw here and the original did not. With `dispose()` during `send`, 5 of 1,116
  did. No other line differed.
- **Fix:** `room.activeMatch?.pause.rosterChanged(this.nowMs())`.
- **Verify:** Done in a temporary copy: 694 closing and 1,104 disposing sessions, no
  differences. Add a unit test with a socket that closes during `send`.
- **Related, in baseline:** `:1057` reads `room.match.outcome` after private answers
  were sent. Both versions throw there under the same artificial condition.
  `room.match?.outcome` would close it.
- **Status:** Open. Still present in `e3caa20`.

### RT-02 · P2 · Confirmed test gap · Nothing checks that Resume wakes the live scheduler

- **Where:** `src/server/orchestrator.ts:884`; `src/server/match-pause.ts:25-26`;
  `tests/server/orchestrator-pause.test.ts:292`; `scripts/perf/live-scenario.mjs:14`
- **Explanation:** During a pause the scheduler sleeps until the pause limit, 60 seconds
  by default. When a player resumes, `matchScheduler.reschedule()` moves that wake-up
  forward. After the extraction this call sits inside a callback documented only as
  "Tell the room about `state`". The comparison turns the live scheduler off, and the
  one live scheduler test lets the pause expire instead of resuming it.
- **Impact:** The current code is correct: Resume took 246 ms with a 200 ms countdown.
  If the call is lost, players press Resume and the match stays frozen.
- **Evidence:** I removed the call. The full comparison and all 88 live-server tests
  passed. On a real clock, the match had not resumed after 3 seconds.
- **Fix:** Add a live scheduler test in which a player resumes well before the pause
  limit. Say in the `publish` comment that it must also reschedule.
- **Verify:** The new test fails when line 884 is removed.
- **Status:** Open. The pause test file is unchanged in `e3caa20`.

### RT-03 · P3 · Confirmed test gap · Three more faults pass every check

- **Where:** `src/server/match-inputs.ts:70`, `src/server/match-pause.ts:41`,
  `src/server/realtime/peers.ts:44`
- **Explanation:** These faults passed both the comparison and the live-server tests:
  - `forget` keeps the player's waiting-input count, so a returning player gets
    `SERVER_BUSY` too early;
  - `apply` does not expire the vote first, so a vote after the deadline still counts;
  - input from a connection the heartbeat has already expired is still handled.
- **Impact:** The code is correct today. A later edit could break it unnoticed.
- **Fix:** One unit test each: fill the queue, `forget`, then press again; vote after the
  deadline without a pass in between; send input after expiry.
- **Verify:** Each test fails with its fault. My randomized comparison detected all three.
- **Status:** Open, optional.

### RT-04 · P3 · Confirmed, undeclared · A failed connection that never answers stayed open longer

- **Where:** `src/server/realtime/peers.ts:50-56`
- **Explanation:** An error also removed the connection from the heartbeat. A client that
  sends an oversized message and never finishes closing was then left to the 30-second
  timer in `ws`.
- **Impact:** Small and limited. The socket closed after 30.0 s instead of 14.2 s.
- **Status:** Same as EX-03. Fixed later in `e921753`; I measured 14.2 s on `e3caa20`.

### RT-05 · P3 · Confirmed · The whole extraction is one commit

- **Where:** `6c1a4bc`, against AR-05
- **Explanation:** Four modules moved together with about 50 mechanical changes from
  `this.sendResult(` to `sendResult(`. The lost guard in RT-01 is hidden among them.
- **Impact:** Harder to review and bisect. It does not affect correctness, and the
  comparison covers the result as a whole.
- **Fix:** None. Rewriting history now would cost more than it gains. Next time, commit
  the mechanical rename separately.
- **Status:** Accept.

### RT-06 · P3 · Risk · The new classes leave their state writable

- **Where:** `src/server/match-inputs.ts:14-19`, `src/server/match-pause.ts:17-18`
- **Explanation:** All four input collections, and the pause `state` and `revision`, are
  public. Outside the classes, production code only reads them; tests read the queues.
- **Impact:** None today. A later edit could change a count or a phase from outside.
- **Fix:** Make the counts and pending requests private, and expose `state` and `revision`
  through getters.
- **Status:** Open, optional.

## The two declared changes

| Change | Judgment |
| --- | --- |
| A socket error starts the seat hold at once | **Safe, and better.** A stuck player was marked away after 15 ms instead of 14.2 s. The later close neither restarts nor drops the hold, and 1009 still arrives. From reading, the seat can also be taken back while the old socket is still closing. A plain network reset does not raise `error` in `ws`, so it still goes through close as before |
| Listeners are removed on dispose | **Safe.** Dispose can run twice. The error listener stays until the socket has closed, so a late error cannot end the process. A transport that closes first also releases held seats and timers |

## Review 1 findings in scope

| ID | Resolved? |
| --- | --- |
| AR-05 | **Yes, except one commit per part** (RT-05). Six connection fields left the class and eight match fields became two. No module receives `rooms` or `clients`. Dispatch and admission stayed in place, including the `room:set-*` rule |
| AR-06 | **Yes, with limits.** All but one row of its table are covered, in one global order and with the default seat hold. The mock clock cannot show the last row (heartbeat, receipt time, parsing); I confirmed that order by reading. RT-02 and RT-03 list what it misses |
| AR-07 | **Yes.** One path that runs once, tested with the default hold and a real 1009 |
| AR-08 | **Yes for the real-time part.** Closing during a pending bind also left nothing listening 300 ms later, for `127.0.0.1` and `localhost`. HTTP shutdown is in Review 2 |
| AR-11 | **Yes.** I recorded the modules Node really loads: 43, none of the older ones |
| AR-12 | **Yes.** Both methods are still called through `this`. The requested count check was missing in `6c1a4bc` and was added in `71c6530` |

## What I checked line by line

- **Identity:** always from the connection record. Pause messages that name a player are refused.
- **Order:** chat, pause, resume, take seat, set bots, match end and match tick match the original.
- **Bombs:** never resent. A repeated request that is still waiting changes nothing. Waiting
  bombs are answered on step, pause and match end. They are dropped without an answer when
  the player leaves or reconnects, as in the original.
- **Pause:** deadlines, cooldown, votes, vote loss and the fresh timeline after a pause match.
- **Retention:** 256 records and 30,000 ms, oldest first, per connection.
- **Determinism:** inputs, pause and replies receive the time as an argument and use no clock,
  timer or randomness.
- **Unreachable difference:** the reply "The match has ended." no longer exists. That branch
  needed the match to vanish while a vote was expiring.

## Is the comparison good enough?

**Good at order and content; blind to timers, errors and rare timing.** I tried 36 faults of my own:

| Caught by | Faults |
| --- | --- |
| The full comparison | 15 |
| Only the live-server tests | 14 |
| Neither, with a real effect (RT-02, RT-03) | 4 |
| Neither, with no effect or only a few extra wake-ups | 3 |

The scenario is stable: every run without a visible fault gave the same digest. I could not
repeat the lead's seven faults because I found no list of them, but the result is
believable. The reports should not say that no difference is unexplained until RT-01 is
fixed or listed.

`server-timing.mjs` still measures the right work: 604 samples for 604 steps on the original
and 600 for 600 on the candidate, with 202 broadcasts and one JSON encoding per publication
on both. I used only the counts, because other processes were running.

**Is the extraction worthwhile?** Yes. The orchestrator went from 1,442 to 1,197 lines, and
each new part has state and rules that can be tested alone. I would not split it further:
what remains is admission and publication, which change the same rooms together.

## Evidence

| Check, on Node 24.21.0 and Windows | Result |
| --- | --- |
| `express-differential.mjs`, original against `6c1a4bc` | Identical, 18,722 sends |
| Type checks: client, client tests, server | Passed |
| All 36 server test files | 333 of 333 passed (245 in the checkout, 88 in a temporary copy) |
| Randomized comparison, normal closing | 1,126 sessions, 0 differences |
| Same, closing during `terminate` | 1,179 sessions, 0 differences |
| Same, closing during `send` | 1,209 sessions, 2 differences, both RT-01 |
| Same, disposing during `send` | 1,116 sessions, 5 differences, all RT-01 |
| `e3caa20`, normal closing | 840 sessions, 0 differences |
| Live clock and real sockets | Pause, resume and stuck connection, on both versions |

The randomized comparison plays the same seeded actions on both versions through
in-memory sockets. It covers repeated IDs, takeovers, late votes, full queues, bots, rematches
and time jumps, and compares every send plus the room state after each action. It was given
12 of the faults above and detected 11; the last one has no visible effect.

**Not checked:** client tests, browsers, load, soak, other machines, and anything in HTTP
beyond the comparison. Randomized sessions end at 260 actions and do not use the live scheduler.

The scripts and raw output are in a temporary folder outside the repositories. I removed
the modified copies. This file is the only repository file I wrote.
