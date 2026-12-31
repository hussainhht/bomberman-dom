# 01 · Legacy audit

**After Session 1 the repository still held a complete second server. It is gone, together
with everything only it used.** Commits are named by what they did; the starting point is
`432a208`.

## How it was searched

- **Load graph.** From `src/server/main.ts` and `src/client/main.ts` every import was
  followed: direct, re-exported, dynamic, and Vite `?worker` imports. A file nobody loads is
  a candidate, not a verdict.
- **Coverage of the running code**, to find lines and members the live game never reaches.
- **By hand** for each candidate: tests, fixtures, `scripts/`, npm scripts, Vite and
  TypeScript configuration, and every document that names it.

Both checks now find nothing. `tests/server/architecture.test.ts` repeats the load graph on
every test run, so an unused source file fails the suite.

## Decisions

| Candidate | What it was | Decision |
| --- | --- | --- |
| `websocket.ts`, `rooms.ts`, `connections.ts`, `matches.ts`, `movement-match.ts`, `rule-session.ts`, `authoritative-delivery.ts`, `lobby-preview.ts` in `src/server/` | The first server: its own transport, rooms, admission, countdown, chat and match delivery. Only its own tests loaded it | **DELETE**, after its useful rules and tests moved |
| `authority`, `chat`, `connection`, `join`, `lifecycle`, `room` in `src/shared/protocol/`, and `src/shared/types.ts` | Messages of the first server | **DELETE** |
| `src/client/network/authoritative.ts` | The receiver for those messages | **DELETE** |
| `src/game/map.ts`, `seedGen.ts`, `movementSnapshot.ts` | A first map generator and snapshot type, used only by the first server | **DELETE** |
| `scripts/demo-map-movement.ts` | A demonstration of that map generator | **DELETE** |
| 26 test files and 6 fixtures for the above | See [06](06_TEST_COVERAGE.md) | **MIGRATE** useful cases, then **DELETE** |
| `enableOrchestrator`, `createGameOrchestrator` | A switch between two servers, and its factory | **DELETE**: there is one server |
| `orchestrator.ts`, 1,200 lines | Rooms, matches, lobby, chat and messages in one class | **CONSOLIDATE** into modules by state owned, see [04](04_FINAL_ARCHITECTURE.md) |
| Match message types inside `src/client/arena/match-consumer.ts` | The rules imported types from the client | **CONSOLIDATE** into `src/shared/protocol/match.ts` |
| Second definitions of the step length and of the five-minute limit | The same number in two places | **CONSOLIDATE**: one each |
| Nickname and character copied onto connections; a second index of rooms by code | Two owners of one fact | **DELETE** the copies |
| Replay actions `startMatch` and `updateMatch`; session methods `replaceConnection`, `manualRecovery`, `getMatchConsumer`; `getActiveDirection`; the chat getter `allowance` | Only tests still called them | **DELETE** |
| Builds `baseline`, `disabled`, `no-status`, `fixed`, `legacy` in `scripts/perf/build.mjs` | They mixed in client sources from an old commit and no longer built | **DELETE** |

## Kept on purpose

| Kept | Why |
| --- | --- |
| `room:set-map` | Looks replaced by the map vote, but it sets the map used when nobody votes. Documented, and tests and benchmarks use it |
| `src/game/movement-compat.ts` | Despite the name it is how the match moves everyone. Its header now says so |
| `getRooms`, `getMatchTiming`, `runMatchTimingPass` on the server, and the read-only getters of the client session and replay | Tests and measuring tools read the state through them. They change nothing |
| `ReplayPlayer` on the main thread, and reading a timeline from a recording that came without one | Used by the arena preview, the tests and the perf tools |
| Same-keyboard play | A development tool, shown only in development builds |
| `scripts/perf/recorder.mjs`, `checkpoint-hash.mjs`, `summarize.mjs`, `phase2-*`, `phase3-*` | They reproduce published replay measurements and do not touch the server |
| `enableOrchestrator: true` in five benchmark scripts | They also start older checkouts, which need it. The current server has no such option |
| Documents and reports about the first server | History. Each says so at the top, and links to deleted files became plain names |
