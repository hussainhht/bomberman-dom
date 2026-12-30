# 10 · Test results

Windows 11, Node 24.21.0, npm 11.16.0. "Original" is `beb2931`.

## Automated tests

| Check | Original | Migrated |
| --- | --- | --- |
| `npm test` | 893 of 893 pass | **935 of 935 pass** |
| Failed, cancelled, skipped | 0 | 0 |
| `npm run check`, three strict TypeScript projects | Pass | Pass |
| `npm run build`, `build:pages`, `check:pieces` | Pass | Pass |
| `npm ci` from an empty folder, then all of the above | Pass | Pass at `f6b16b7`, then 929 tests |
| `npm audit` | 1 critical, 1 high | 0 |

**No test was weakened, skipped or removed.** All original tests are still there and pass. Ten
existing files changed only in an import path or the name of an internal field, and
`orchestrator-pause.test.ts` got one more test.

The new tests cover exact HTTP answers under three `NODE_ENV` values, startup and shutdown,
hostile connections, message dispatch, queued input, pause votes, seat return, and that the
running server loads none of the older code. **Each test for a fix was seen failing with that
fix removed.** The [comparison of both servers](06_DIFFERENTIAL_TESTING.md) is separate.

### Two original tests can fail by chance

I saw each of them fail once, in two full runs of the [rollback version](12_ROLLBACK_GUIDE.md)
right after its packages were installed. The next two full runs there passed, and so did every full run of
the current code. Both tests depend on a fixed amount of time, so I tried a short delay on all three
versions:

| Test | What breaks it | `beb2931` | `adb6a90` | Now |
| --- | --- | --- | --- | --- |
| `movement-sync`, "a malicious client…" | It waits exactly 150 ms for an update. I stopped the process for 200 ms at that point | Fails | Fails | Fails |
| `hybrid-room`, "two people and two bots…" | Its pretend clock jumps minutes ahead while the heartbeat runs. I delayed a client's pong by 150 ms | Fails | Fails | Fails |

So the tests are fragile on every version, and `heartbeat.ts` did not change. In play the clock is
real and a client has 10 seconds to answer. If one of these two
fails, run it again. If it fails twice, look for a real problem.

## Browsers

Chromium 161 and Firefox 159, driven by Playwright on this machine. Each player has a separate
browser context and a real WebSocket. [Every run](evidence/compare-browsers.jsonl), both engines at
the same time, while the stability test ran:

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
[results](evidence/session-after-firefox-results.jpg) in Firefox.

### The migration did not fix the last two

Both suites are unreliable on both versions, so their results here **do not show that the new server is
better, or that it is worse**.

**Lobby** passed 3 of 6 runs on the migrated version and 0 of 7 on the original. It fails in one of
three places, each time in the browser and after the server's messages have arrived:

- Line 249 looks at one player's page at the instant another player's page changes. The two
  draw at slightly different moments.
- Line 256 waits for a picture that lasts about 300 ms, but takes a full-page screenshot first.
- Line 264 waits for the "departing" scene, and can miss it for the same reason.

**In-game menu** passed 2 of 2 in Firefox on the migrated version and 0 of 4 on the original. A fifth
try there reached my time limit without output. The suite starts the match 1.5 seconds after the
second player joins. Firefox opens four windows slowly, so a late player is told
`MATCH_ALREADY_STARTED`. I ran only that start, to see whether the server matters:

| Start only, Firefox | Migrated | Original |
| --- | --- | --- |
| Alone, taking turns | 3 of 4 complete | 3 of 3 complete |
| Three at the same time, 9 runs | None complete | None complete |

I did not change either suite. Their owner should decide how to fix the timing.

### Frame timing

Time between frames in the four-player session, p50 / p95 / p99:

| | Original | Migrated |
| --- | --- | --- |
| Chromium | 16.7 / 33.4 / 66.6 ms | 16.7 / 33.4 / 66.7 ms |
| Firefox | 16.7 / 105.5 / 166.7 ms | 16.7 / 116.7 / 176.4 ms |

One run each, with four browsers, a second engine and the stability test sharing one processor.
They show no large change. They do **not** show whether the game reaches 60 FPS on a real screen.

## LAN

`main.ts` and `config.ts`, which choose the address and print the link for friends, did not change
at all. Their tests pass, and `--lan` printed the same text and link on both versions. **A match
between two separate computers has not been played with this version**, so LAN play is not verified.

## Not covered

- A real screen at 60 FPS, Safari and phones.
- Linux and macOS.
- Networks with delay or loss, apart from the simulated cases in the test suite.
