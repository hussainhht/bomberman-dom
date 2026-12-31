# 13 · Express migration: final report

> **Historical.** Written for Session 1. The first server was removed afterwards; the current
> state is in [Session 2](../session-2-cleanup/11_FINAL_REPORT.md).

**Status: PARTIALLY VERIFIED.** The backend runs on Express 5.3.0 and everything that can be
checked on this machine was checked. Still open:

- **Two real computers** have not played over Wi-Fi with this version.
- **60 FPS on a real screen** has not been measured. Automated browsers cannot show it.

The branch is `refactor/express-backend-migration`. It is local: nothing was pushed, merged
or deployed.

## What changed

| | Before (`beb2931`) | Now |
| --- | --- | --- |
| HTTP | Hand-written routing in `application.ts` | Express in `http/app.ts`, with the same file delivery in `http/frontend.ts` |
| WebSocket | `ws` 8.22.0, set up in the file of an older implementation | `ws` 8.23.4, set up in `realtime/transport.ts` |
| Live server | One orchestrator of 1,442 lines | About 1,200 lines, with connections, queued input, pauses and replies in their own files |
| Older implementation | Partly loaded by the running server | Kept with its tests, never loaded; a test guards that |
| Startup and shutdown | Could hang or leave listeners behind | Always finish |

Messages, game rules, timing, addresses, headers and commands are the same, apart from the
[listed differences](06_DIFFERENTIAL_TESTING.md#every-difference-found). See the
[original](01_CURRENT_ARCHITECTURE.md) and [new](09_FINAL_ARCHITECTURE.md) diagrams.

Express was requested. The previous routing worked, and Express gives players nothing they can
see. It gives new routes a familiar place. It costs 84 more packages in the lockfile, and the
resources in the table below.

## Before and after

| Metric | Before | After | Difference | Status |
| --- | ---: | ---: | ---: | --- |
| Tests passed | 893 | 943 | +50 | Pass |
| Tests failed | 0 | 0 | 0 | Pass |
| Build time, median | 3.32 s | 3.34 s | +0.5% | Same |
| Startup time | 633 ms | 976 ms | +54% | **Limit failed.** Loading Express, once per launch. Accepted |
| HTTP P95 | 3.4 ms | 3.5 ms | +3% | Pass. Failed once at 50 players: 5.0 → 6.4 ms, not repeated |
| WebSocket P95 | 4.3 ms | 4.2 ms | −2% | Pass. Failed once at 50 players: 5.4 → 7.0 ms, not repeated |
| Unchanged page P95 | 7.5 ms | 9.1 ms | +23% | Pass here. **Limit failed** at 10 (7.4 → 11.1 ms) and 50 players (13.3 → 17.9 ms). Accepted |
| Memory (RSS) | 100 MiB | 92 MiB | −8% | Pass. **Side by side it is higher**: about 103 → 125 MiB. It grows no faster than before |
| CPU, % of one core, taking turns | 59 | 84 | +42% | **Limit failed.** Too noisy to trust, so measured again side by side |
| CPU, % of one core, side by side | 87 and 92 | 104 | about +15–20% | **Higher.** At 50 players lower: 100 and 102 → 89. Probably V8's heap size |
| Event-loop delay P99 | 17.3 ms | 17.2 ms | −1% | Pass |
| Simulation stability | 59.97 steps/s, 0 discarded | 59.99 steps/s, 0 discarded | 0 | Pass |
| Frame timing P95, Chromium | 33.3 ms | 33.4 ms | 0 | Same. Not a 60 FPS test |
| Frame timing P95, Firefox | 100 ms | 117 ms | +17% | Within the noise: 100–150 ms in both. Not a 60 FPS test |

Rows from startup to event loop are for 25 players and three visitors loading the page. In "side by side", two
copies of the original and the migrated version ran at the same moment. In all, 11 of 48 limits failed:
startup four times, CPU three times, the unchanged page twice, HTTP and WebSocket once each.

**In short: no game step or update was lost, and answers to players stay as fast. The price of Express is
about 0.35 s at startup, a few milliseconds per page load, up to about 30 MiB, and some CPU at 25 players.**

Details: [performance](07_PERFORMANCE_COMPARISON.md), [stability](08_STABILITY_TESTS.md),
[tests](10_TEST_RESULTS.md).

## Files

**Added to the server:** `http/app.ts`, `http/frontend.ts`, `realtime/transport.ts`,
`realtime/peers.ts`, `realtime/replies.ts`, `match-inputs.ts`, `match-pause.ts`,
`pause-replies.ts`, `lobby-preview.ts`.
**Changed in the server:** `application.ts`, `orchestrator.ts`, `lobby-movement.ts`,
`connections.ts`, `websocket.ts`.
**Removed:** none.
**Tests:** seven new files and one browser script. Existing tests changed only where an import
or an internal name moved. Two got new tests (`orchestrator-pause`, `seats`), and two no
longer depend on a fast computer (`application`, `movement-sync`).
**Scripts:** `express-differential`, `express-load`, `express-soak` and `live-scenario` in
`scripts/perf`, and a count check in `server-timing`.
**Only text changed:** comments in `src/client` and `src/game`, and the `status` of three maps in `public/assets/arena`.
**Not touched:** `src/shared`, the Vite configuration and the Rel3c pin.

**Packages:** `express` 5.3.0 and `@types/express` 5.0.6 added, `ws` 8.22.0 → 8.23.4,
Vite 8.3.4 → 8.3.7, none removed. `npm audit` went from one critical and one high advisory to none.

## Bugs

Nine were in the original and are fixed. The three that matter most: one client could stop the
whole server by resetting its connection at the wrong moment, one client could fill the
server's memory with pings, and a game opened in two tabs could put two people under one player. I introduced or missed four more; reviews found them and they are fixed too.
Both lists, and what did not work along the way, are in [issues and fixes](11_ISSUES_AND_FIXES.md).

## Reviews

| Review | By | On | Verdict |
| --- | --- | --- | --- |
| [1 Architecture](opus/01_ARCHITECTURE_REVIEW.md) | Claude Opus 5.6 | `b0debef` | Proceed, with conditions |
| [2 Express](opus/02_EXPRESS_REVIEW.md) | Claude Opus 5.6 | `bc84138` | Pass |
| [3 Real-time](opus/03_REALTIME_REVIEW.md) | Claude Opus 5.6 | `6c1a4bc` | Pass |
| [Extra](opus/EXTRA_GEMINI_REVIEW.md) | Gemini Neon | `a1b51b4` | Pass with conditions, since met |
| [4 Testing and performance](opus/04_TESTING_PERFORMANCE_REVIEW.md) | Claude Opus 5.6 | `871c558` | Pass with conditions, since met |
| [5 Final audit](opus/05_FINAL_CODE_REVIEW.md), [verdict](opus/07_FINAL_VERDICT.md) | Claude Opus 5.6 | `db511ef` | **Approved with minor issues**, since fixed |

Every finding and its fix is in the [tracker](opus/06_FINDINGS_TRACKER.md). The first session was
led by Codex. The rest was led and written by Claude Opus 5.6, the same model as the required
reviewers. They worked in separate threads without my conversation, but may share my blind spots.
That is why the extra review used another model.

## Risks that remain

- **More packages to keep updated.** Express brings its own dependencies.
- **An uncaught error still ends the process and every match**, as before.
- **The older server code is still in the repository.** It is tested but unused; you can
  decide to delete it.
- **Some tests depend on timing** and can fail by chance, on the original too: the lobby browser suite, the
  in-game menu suite and, on a very slow computer, the multiplayer suite in Firefox, and one server test. See
  [test results](10_TEST_RESULTS.md#two-original-tests-can-fail-by-chance).
- **`npm start` needs the development package `tsx`**, as before.

## Run it

```sh
npm ci
npm run build
npm start             # this computer, http://127.0.0.1:3000
npm run play          # builds, then also serves other computers on the network
npm run dev:server    # development: this and `npm run dev`, in two terminals
```

## Test it

```sh
npm run check && npm test
node --import tsx scripts/perf/express-differential.mjs <original> .
node --import tsx scripts/perf/express-load.mjs <original>,. 5 3 4,10,25,50 dist
node --expose-gc --import tsx scripts/perf/express-soak.mjs 15 . dist
```

`<original>` is a checkout of `beb2931` with its packages installed. The load command ends with an error,
because startup breaks its limit. That is expected. Browser suites need
Playwright; see [DEVELOPMENT](../../docs/technical/DEVELOPMENT.md#browser-tests).

## Go back

Follow the [rollback guide](12_ROLLBACK_GUIDE.md). It returns to `adb6a90`: the original routing
with the security and crash fixes.

## Next

1. Play one LAN match on two computers, and measure frames on a real screen.
2. Fix the timing of the lobby suite, the menu suite and that server test.
3. Decide whether to delete the older server code.
4. Optionally look at a fixed heap size for Node. It lowered CPU in both versions.
