# 10 · Test results

> **Historical.** Written for Session 1. The first server was removed afterwards; the current
> state is in [Session 2](../session-2-cleanup/11_FINAL_REPORT.md).

Windows 11, Node 24.21.0, npm 11.16.0. "Original" is `beb2931`.

## Automated tests

| Check | Original | Migrated |
| --- | --- | --- |
| `npm test` | 893 of 893 pass, 3 of 3 runs | **943 of 943 pass**, 3 of 3 runs on `032bba8` |
| Failed, cancelled, skipped | 0 | 0 |
| `npm run check`, three strict TypeScript projects | Pass | Pass |
| `npm run build`, `build:pages`, `check:pieces` | Pass | Pass |
| `npm ci` from an empty folder, then all of the above | Pass | Pass at `4d8c240`, with `npm start` answering |
| `npm audit` | 1 critical, 1 high | 0 |

[Every run](evidence/npm-test.jsonl) used plain `npm test`, as you would type it, on `beb2931` and
on four migrated commits. It takes 20 to 30 seconds. While working I also used a script that runs the same
files with fewer processes at once.

**Two of the recorded runs failed.** The first on `abadb69`: the test of the Vite proxy timed out, and the command
hung until my limit stopped it. The same test had timed out once before, right after the `ws` update. The cause
is how long Vite takes to load from a busy disk, on the original too. The test now loads it first
([what happened](11_ISSUES_AND_FIXES.md#things-that-failed-for-other-reasons)). The other is Review 5's own run on
`1a1497e`, 942 of 943, described [below](#two-original-tests-can-fail-by-chance). Both tests are fixed, and the three
runs after that passed.

**No test was weakened, skipped or removed.** All original tests are still there and pass. Ten
existing files changed only in an import path or the name of an internal field. `orchestrator-pause.test.ts` got
one more test and `seats.test.ts` two. The Vite proxy test in `application.test.ts` loads Vite before it starts,
skips a scan it does not use, and always closes it. `movement-sync.test.ts` waits longer when it has to, never shorter.

The new tests cover exact HTTP answers under three `NODE_ENV` values, startup and shutdown,
hostile connections, message dispatch, queued input, pause votes, seat return, and that the
running server loads none of the older code. **Each test for a fix was seen failing with that
fix removed.** The [comparison of both servers](06_DIFFERENTIAL_TESTING.md) is separate.

### Two original tests can fail by chance

I saw each of them fail once, in two full runs of the [rollback version](12_ROLLBACK_GUIDE.md)
right after its packages were installed. The next two full runs there passed. `movement-sync` failed
once more on the current code, in Review 5. Both tests depend on a fixed amount of time, so I tried a short delay on all three
versions, before I fixed the first:

| Test | What breaks it | `beb2931` | `adb6a90` | Now |
| --- | --- | --- | --- | --- |
| `movement-sync`, "a malicious client…" | It waits exactly 150 ms for an update. I stopped the process for 200 ms at that point, in `settle()` | Fails | Fails | Fails |
| `hybrid-room`, "two people and two bots…" | Its pretend clock jumps minutes ahead while the heartbeat runs. I delayed a client's pong by 150 ms, with [this script](evidence/slow-pong.mjs) | Fails | Fails | Fails |

[Review 4](opus/04_TESTING_PERFORMANCE_REVIEW.md) repeated both, with the same result. So the tests are
fragile on every version, not the server.

**`movement-sync` is fixed** in `032bba8`. It still waits 150 ms, and then until two later updates have arrived. With
a stall of 300 ms the old test failed three of three times and the new one passed three of three.

**`hybrid-room` is unchanged.** It has not failed on the current code, `heartbeat.ts` did not change, and in play the clock
is real and a client has 10 seconds to answer. If it fails, run it again. If it fails twice, look for a real problem.

## Browsers

Chromium 161 and Firefox 159, driven by Playwright on this machine. Each player has a separate
browser context and a real WebSocket. The last complete run of each version, with both engines at
the same time and the stability test running ([all runs](evidence/compare-browsers.jsonl)):

| Suite | Migrated, `c35bb57` | Original |
| --- | --- | --- |
| Full four-player session | Pass in both | Pass in both |
| Multiplayer, classic lobby, replay | Pass in both | Pass in both |
| In-game menu | Pass in both | Chromium passes, Firefox fails |
| Lobby | Pass in both | Fails in both |

The full session is `tests/browser/express-session.mjs`. Four players join one room, chat,
choose characters, vote for a map, walk around, start, move at the same time, set off
overlapping bombs, finish, see results, watch the replay and play a rematch. It fails on any page error,
failed request or HTTP error, compares what every player received, and checks that no room
or socket is left after they leave. Pictures: [arena](evidence/session-after-chromium-arena.jpg) and
[results](evidence/session-after-chromium-results.jpg) in Chromium,
[arena](evidence/session-after-firefox-arena.jpg) and
[results](evidence/session-after-firefox-results.jpg) in Firefox. On `049510a` I repeated
the full session three times in both engines, and all six passed.

On `1a1497e`, which runs the same server code as the final commit, I repeated the full session and the multiplayer suite. **Both pass in both engines.**

An earlier try ran while the laptop was in standby, as the Windows log showed me afterwards. The session passed in
both engines and multiplayer in Chromium, but multiplayer failed in Firefox: a chat message had arrived, and its
preview, which lasts seven seconds, was not on the page when the test looked. Still in standby, I repeated that
suite in Firefox on both versions. In all, the migrated version passed 5 of 6 there and the original 4 of 5, failing at another
step. So a very slow computer can break this suite on either version.

I did not repeat the classic, menu, replay and lobby suites.

### The migration did not fix the last two

Both suites are unreliable on both versions, so their results here **do not show that the new server is
better, or that it is worse**.

**Lobby** passed 3 of 6 runs on the migrated version and 0 of 9 on the original. Three of those nine are
in the older [baseline](evidence/before-browsers.jsonl) [files](evidence/retry-before-browsers.jsonl). Six
of the 15 used a temporary copy of the suite with more logging; the data marks them. It fails in one of
three places, each time in the browser and after the server's messages have arrived:

- Line 249 looks at one player's page at the instant another player's page changes. The two
  draw at slightly different moments.
- Line 256 waits for a picture that lasts about 300 ms, but takes a full-page screenshot first.
- Line 264 waits for the "departing" scene, and can miss it for the same reason.

**In-game menu** passed 2 of 2 in Firefox on the migrated version and 0 of 3 on the original. Two more
tries on the original, alone, also did not pass: one failed the same way and one reached my time limit. I
did not keep their output. The suite starts the match 1.5 seconds after the second player joins. Firefox
opens four windows slowly, so a late player is told `MATCH_ALREADY_STARTED`. I ran only that start, to see
whether the server matters. I kept these counts, but not the output or the temporary script:

| Start only, Firefox | Migrated | Original |
| --- | --- | --- |
| Alone, taking turns | 3 of 4 complete | 3 of 3 complete |
| Three at the same time, 9 runs | None complete | None complete |

I did not change either suite. Their owner should decide how to fix the timing.

### Frame timing

Time between frames in the four-player session on `049510a` and the original. Three runs each, taking
turns, with both engines at the same time and nothing else running. Median, and the range in brackets:

| | Original | Migrated |
| --- | --- | --- |
| Chromium p50 | 16.7 ms | 16.7 ms |
| Chromium p95 | 33.3 (33.3–33.4) ms | 33.4 (33.3–50.0) ms |
| Chromium p99 | 50.0 (50.0–66.7) ms | 66.7 (50.0–83.3) ms |
| Firefox p50 | 16.7 (16.7–66.7) ms | 16.7 (16.7–50.0) ms |
| Firefox p95 | 100 (100–150) ms | 117 (100–150) ms |
| Firefox p99 | 233 (174–233) ms | 200 (167–200) ms |

The ranges overlap, so I see no difference that three runs could prove. The page itself has the same
source in both. Eight browser windows share one processor here, so these numbers do **not** show whether
the game reaches 60 FPS on a real screen.

## LAN

`main.ts` and `config.ts`, which choose the address and print the link for friends, did not change
at all. Their tests pass, and `--lan` printed the same text and link on both versions. **A match
between two separate computers has not been played with this version**, so LAN play is not verified.

## Not covered

- A real screen at 60 FPS, Safari and phones.
- Linux and macOS.
- Networks with delay or loss, apart from the simulated cases in the test suite.
