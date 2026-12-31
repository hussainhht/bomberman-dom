# 11 · Session 2: final report

**The first server is gone. One server is left: Express for HTTP, `ws` for play, and the same rules
and timing as before.** Two independent
reviews approve it with minor issues, which are settled.

| Metric | Original | Session 1 | Session 2 |
| --- | ---: | ---: | ---: |
| Backend files | 16 | 25 | 21 |
| Backend lines | 4,086 | 4,279 | 2,323 |
| Legacy implementations | 1, partly loaded | 1, not loaded | 0 |
| Orchestrator lines | 1,442 | 1,200 | 593 |
| Dependencies in the lockfile | 74 | 158 | 158 |
| Tests passed | 893 | 943 | 680 |
| Tests failed | 0 | 0 | 0 |
| Startup time | 821 ms | 1,348 ms | 1,285 ms |
| HTTP P95 | 6.4 ms | 6.4 ms | 7.3 ms |
| WebSocket P95 | 5.8 ms | 6.4 ms | 7.5 ms |
| CPU usage, of one core | 90% | 117% | 115% |
| Memory usage | 97 MiB | 100 MiB | 95 MiB |
| Simulation stability | 60.0 steps/s, 0 lost | 60.0 steps/s, 0 lost | 60.1 steps/s, 0 lost |

The measured rows are medians with 25 players, all three versions at the same moment on one laptop.
See [07](07_PERFORMANCE_COMPARISON.md).

## What was done

- **52 files deleted**, 8,751 lines: 8 server modules, 7 files of messages and types, 1 client file, 3 of
  the rules, 1 script, 26 test files and 6 fixtures. [List](02_DELETED_FILES.md).
- **Production code:** 1,206 lines added and 4,697 removed in `src/`; the server alone went from 4,279 to 2,323 lines.
- **Seven Approved rules moved** from the retired server to the live one, such as chat history for
  someone who joins. [List](03_MIGRATED_FUNCTIONALITY.md).
- **The orchestrator was split** by who owns which state, and match messages moved out of the client,
  where the rules had been importing them. [Architecture](04_FINAL_ARCHITECTURE.md).
- **Tests:** 943 − 320 removed + 42 migrated + 15 added = 680. [Coverage](06_TEST_COVERAGE.md).
- **A test guards the result.** A second server, an unused file or a forbidden import now fails the suite.
- **Dependencies:** none could be removed. [Why](05_DEPENDENCY_CLEANUP.md).

What still looks old but is needed is listed under
[kept on purpose](01_LEGACY_AUDIT.md#kept-on-purpose).

## What was checked

| Check | Result |
| --- | --- |
| All Node tests | **680 of 680 pass**, none cancelled or skipped |
| Three strict TypeScript checks | Pass |
| `npm ci` in an empty checkout, `npm audit`, `npm run check:dependencies` | Installed, 0 vulnerabilities, Rel3c matches its pin |
| `npm run build`, `build:pages`, `check:pieces` | Pass |
| Chromium 161: full four-player session with rematch and replay, and multiplayer | Pass, repeated after the last change to the server |
| Chromium 161: classic lobby, replay, lobby | Pass. The lobby suite failed the first time because it looked at another page a frame too early; it waits now |
| Same messages as the original, in the same order | Identical at `920b959`. After that only the intended changes in [03](03_MIGRATED_FUNCTIONALITY.md); the Opus review repeated it at `0888ee0` with the join history taken out |
| Stability | [5.2 minutes, 12 matches, nothing left behind](08_STABILITY_RESULTS.md) |
| Links in all documents | 0 broken |
| `git diff --check` | Clean |

The owner asked for less testing during the work. So the full suite ran once per change rather than three
times at the end, the browser suites ran in Chromium only, the stability run was 5 minutes instead
of up to 60, and there was no 100 player run.

## Performance

The cleanup changed nothing measurable: 47 of 48 limits pass against Session 1. Against the original 11 of
48 fail: startup and CPU at every size, WebSocket P95 at two sizes and HTTP P95 at one. Startup is the cost of loading
Express, once per launch. CPU is mostly garbage collection in helper threads. No match step was lost.

## Reviews

| Reviewer | Verdict | Found |
| --- | --- | --- |
| Claude Opus 5.6 | APPROVED WITH MINOR ISSUES | 1 P2 and 10 P3 in two rounds. No P0 or P1 |
| Gemini Neon | APPROVED WITH MINOR ISSUES | 3 P2, 4 P3. No P0 or P1 |

Three were real bugs and are fixed: a late rematch player refused for good, someone pulled out of a running match by a
late yes, and a pause that outlived its last player. The last two are older than this work. The answers to the ten
questions and what was done with each finding are in [09](09_OPUS_REVIEW.md).

## Publication

The unpublished commits were cleaned of one private path before the first push
([10](10_GIT_PRIVACY_AUDIT.md)). The branch is `refactor/express-backend-migration` on GitHub. `main` is
unchanged, and nothing was merged, released or deployed.

## Known limits

- Two real computers over Wi-Fi, 60 FPS on a real screen and the sound by ear are still unchecked.
- Firefox was not tried again after Session 1.
- The lobby tests and some browser suites depend on real time and can fail on a very busy computer.
- Someone who asked to join a private room and then played elsewhere must wait for that host's answer before a
  rematch. The browser does not lead there.
- Five retired rules are [not implemented](03_MIGRATED_FUNCTIONALITY.md#not-moved-and-written-down-as-not-implemented)
  in the live game.

## Next

1. Play once on two computers over Wi-Fi.
2. Decide: does a lost connection forfeit the match, as the Approved rule says, or does the seat stay
   with a bot, as the game does?
3. Try the fixed area for new objects, which lowered CPU in both versions in Session 1.
4. Merge into `main` when the first point is done.
