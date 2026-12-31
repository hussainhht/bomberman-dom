# Review 1 · Architecture, before implementation

> **Historical.** Written for Session 1. The first server was removed afterwards; the current
> state is in [Session 2](../../session-2-cleanup/11_FINAL_REPORT.md).

| | |
| --- | --- |
| Reviewer model | Claude Opus 5.6, `claude-opus-5-6` (independent review task) |
| Baseline reviewed | `beb2931b02f8725788c304f4e3fcab5e4c7ea137` |
| Also read | `b0debef3d2cde8fd9afcc3033129fbb61108590d` (tests, harness, reports only; `src`, `package.json` and lockfile are identical to baseline) and the untracked `application-lifecycle.test.ts` and `realtime-disposal.test.ts` |
| Date | 2026-12-30 |
| Scope | Live server, HTTP boundary, planned extraction, dependency plan, verification plan. No implementation existed to review |

## Verdict: proceed, with conditions

The plan is sound: one HTTP server, `ws` kept, raw exact gates, existing file
logic reused. Nothing found blocks starting. There is no P0.

**Before or in the HTTP commit**

1. Fix the rejected-upgrade crash and add its regression test (AR-01, P1).
2. Pass Express an explicit final callback, so its HTML handler is unreachable (AR-02).
3. Commit the dependency security updates separately from Express (AR-03, AR-04).

**Before any realtime extraction**

4. Extend the differential scenario; it misses most code that would move (AR-06).
5. Limit extraction to pieces that take private state with them (AR-05).
6. Assert the default seat hold and the 1009 close in the socket-error test (AR-07).

**Before claiming "no regression"**

7. Put built-frontend traffic in the load comparison and interleave the arms (AR-09, AR-10).

Severity: **P0** stop; **P1** must be fixed before merge; **P2** fix or
explicitly accept before merge; **P3** improvement or note.
"Confirmed" means observed by running code or directly evident in source.
"Risk" means a predicted failure of the planned change.

## Findings

### AR-01 · P1 · Confirmed, already in baseline · A rejected upgrade can crash the whole server

- **Where:** `src/server/application.ts:150-155`
- **Explanation:** Node detaches its own socket error handler before emitting
  `upgrade`. For any path other than `/ws` the code calls `socket.end(...)`
  without adding one. If the client resets the connection, the socket emits
  `error` with no listener and the process exits. The `/ws` path is safe because
  `ws` installs a handler.
- **Impact:** One unauthenticated client ends every room and match, all of which
  are in memory. `npm run play` exposes this to the LAN. Express cannot catch it,
  since upgrades bypass Express.
- **Evidence:** On Node 24.21.0, `GET /nope` with upgrade headers followed by a TCP
  reset gave exit code 1 and `Unhandled 'error' event`: `write ECONNRESET` with an
  immediate reset, `read ECONNRESET` after 30 ms. `/ws` survived both. The immediate
  case also reproduced on Node 22.19.0.
- **Fix:** Use the pattern `ws` itself uses for aborted handshakes: add an error
  listener, destroy the socket on `finish`, then `end(response)`. This should also
  fix the half-open shutdown stall that the lead's lifecycle test already
  reproduces. Rejecting upgrades that arrive after shutdown starts belongs here too.
- **Verify:** Child-process test: send the rejected upgrade, call
  `resetAndDestroy()` at 0 ms and 30 ms, then require `GET /health` to return 200.
  The existing half-open test does not cover a reset.
- **Status:** Open. Missing from the lead's risk list and tests.

### AR-02 · P2 · Confirmed · Malformed targets skip all Express middleware, and default errors are HTML

- **Where:** replaces `src/server/application.ts:131-148`
- **Explanation:** When Express's router cannot parse a request target, it goes
  straight to the final handler. No middleware or error middleware runs, so even a
  raw gate registered first never sees the request.
- **Impact:** `GET http://[::1/` changes from an empty 400 to a 404 HTML page.
  Separately, the default handler returned the exception message and stack in the
  body when `NODE_ENV` was not `production`, and `npm start` does not set it.
- **Evidence:** 29 raw request lines compared against the baseline listener mounted
  behind Express 5.3.0. The planned raw-gate design matched byte for byte (`Date`
  excluded) on 28; this target was the only difference.
- **Fix:** `createServer((req, res) => app(req, res, done))`. Let `done` own both
  outcomes: return if `res.destroyed`; destroy if headers were sent; otherwise an
  empty 500 for an error, or an empty 400 when Express could not dispatch. Keep the
  frontend handler terminal so it never calls `next()` for a normal 404. The wrapper
  needs `req as Request, res as Response`; that form passes the project's strict flags.
- **Verify:** The pattern was tested: 400 with no HTML, a thrown error gives an empty
  500, a late rejection ends the stream. Add raw-socket cases for this target,
  `GET http://h/health` (400), `GET *` (400), `OPTIONS *` (405) and `GET ?x` (400).
  The current differential has none of these.
- **Status:** Open design condition.

### AR-03 · P1 · Confirmed, already in baseline · The `ws` pin is exploitable with this server's options; the update is justified

- **Where:** `package.json` (`ws` 8.22.0); `src/server/websocket.ts:55-63`
- **Explanation:** GHSA-37g9-w4hg-h9qr (high; npm range 8.0.0 to 8.22.2). A peer that
  sends pings and never reads makes the server buffer pongs without limit.
  `maxPayload` does not help, and `heartbeat.allow` guards messages, not incoming pings.
- **Impact:** Remote memory exhaustion by any client that can reach `/ws`.
- **Evidence:** With the application's exact options, one peer drove `bufferedAmount`
  to my 64 MB test cap on 8.22.0 with the connection still open. On 8.23.4 the
  connection was terminated (1006) and the peak rounded to 0.0 MB.
- **Assessment of 8.23.4:** I diffed `lib/` between the two packages. Relevant server
  changes are the new default of 60 pending automatic pongs, buffer-retention fixes,
  strict string matching of `Sec-WebSocket-Version`, and extra headers on some
  rejected handshakes. I found no change to the project's `noServer`, `maxPayload`
  or compression settings. Browser JavaScript cannot send ping frames, so normal
  players should not reach the new limit.
- **Fix:** Adopt 8.23.4 in its own commit before Express. Keep the default limit; do not set 0.
- **Verify:** 8,191/8,192/8,193-byte and fragmented tests, heartbeat tests, the Vite
  proxy test, plus a non-reading ping-flood test that expects termination.
- **Status:** Plan accepted, subject to AR-04.

### AR-04 · P2 · Risk · Four dependency changes in one step hide causes and need recorded approval

- **Where:** `package.json`; `docs/technical/ARCHITECTURE.md:194-221` (Approved pins) and
  `:934` (Bader maintains root dependency files); `CHECKLIST.md`, second open item
- **Explanation:** The checklist combines Express, its types and the security updates.
  The Vite update also moves its bundler (`rolldown` ~1.2.12 to ~1.2.18), so client
  bundles and hashed names can change with no source edit.
- **Impact:** A browser or timing difference could not be attributed to Express, and
  rolling Express back would also remove security fixes. Docs would disagree with an
  Approved pin table.
- **Assessment of Vite 8.3.7:** Reasonable. It is the smallest in-line fix for
  GHSA-p4f5-76q4-ffq7 (critical; range 8.3.0 to 8.3.6). Actual exposure is low because
  dev and preview bind to loopback. npm suggests 8.4.6; staying on 8.3.x is the
  smaller change.
- **Assessment of Express 5.3.0 and types 5.0.6:** Both were the registry's current
  stable versions. A scratch install audited clean and added 69 runtime packages
  where the server has two direct ones today (`ws`, `Rel3c`). See AR-13.
- **Fix:** Three commits: `ws`, then Vite, then Express with types. Use exact pins, with
  `express` in `dependencies` and the types in `devDependencies`. Generate the lock
  with npm 11.16.0; this machine's default is 10.9.3. Record who authorized the pin
  changes. Do not write "Approved by Bader" unless Bader did.
- **Verify:** The lock diff per commit contains only the expected packages; the Rel3c SHA
  is unchanged; `npm ci`, both audits and the full suite pass after each. Use the
  security-updated revision as a second comparison arm for Express.
- **Status:** Open.

### AR-05 · P2 · Risk · "Admission, dispatch and scheduling" is mostly the wrong place to cut

- **Where:** `src/server/orchestrator.ts:387-433`, `:612-749`, `:760-784`, `:1200-1224`
- **Explanation:**
  - **Scheduling** is already extracted (`fixed-step.ts`, 153 lines). What remains is
    a closure over room and pause state.
  - **Dispatch** is a flat 47-line chain. A registry adds indirection without removing
    state. It can also lose the `room:set-*` prefix rule, under which an unknown
    `room:set-foo` gets a rejection while other unknown events are silent. A plain
    object keyed by client text would also resolve names such as `constructor`.
  - **Admission** changes clients, rooms, bots, timers and publications together.
    Moving it means passing most of the class back in as callbacks.
- **Impact:** More files and wider interfaces, with ordering risk and no isolation gained.
- **Fix:** Keep `GameOrchestrator` as the owner. Extract only what takes state with it:
  1. pause request retention (`:968-998`), per connection;
  2. the pause and vote state machine (`:1000-1129`), if it returns effects or needs
     only a few narrow callbacks;
  3. the match input queue (`:201-230`), already free functions;
  4. the peer registry (sockets, heartbeat, listeners, send), which AR-07 and AR-08 touch anyway.

  Leave admission and dispatch in place unless a concrete need appears. Reject any
  extraction whose context object exposes `rooms` and `clients` wholesale. On the
  HTTP side, two files are enough: composition, and Express plus the frontend. No
  controllers, routers or config layers for two endpoints.
- **Verify:** Each extraction is its own commit, removes private fields from the class, and
  keeps the extended differential identical (AR-06).
- **Status:** Open; needs a lead decision.

### AR-06 · P2 · Confirmed gap · The differential misses most code that extraction would move

- **Where:** `scripts/perf/express-differential.mjs:46-106`
- **Explanation:** It runs one two-player match for 80 passes and records seven frame
  types. It never produces `game:end`, `game:pause-state`, `rooms:list` or
  `seat:moved`. It also omits abilities, private join requests, map votes, results,
  rematch and seat resume. `seatHoldMs: 0` disables seat holding.
- **Impact:** An identical digest would say little about pause, admission or seats. These
  orders are easy to break and should be captured first:

| Behavior | Baseline order | Lines |
| --- | --- | --- |
| Chat | broadcast, then private result (opposite of most handlers) | 954-957 |
| Pause granted | pending combat rejections, pause state, `game:update`, then result | 994-997, 1075-1092 |
| Resume seat | `seat:moved` to old socket, result, chat, `game:start`, roster change | 588-603 |
| Take seat | leave old room, result, schedule start, publish; revision rises twice | 700-720, 863 |
| Set bots | schedule start before the result | 528-538 |
| Match end | finale built, match stopped, pending requests rejected, then `game:end` | 1315-1337 |
| Match tick | combat results before the snapshot | 1277-1302 |
| Input | heartbeat check, then receipt time, then parsing | 329-332 |

- **Fix:** Add a second scripted scenario covering these rows with a non-zero seat hold. Log
  sends in one global order across sockets, since per-peer lists cannot show
  cross-peer order.
- **Verify:** Baseline against itself passes. Then swap two sends deliberately and confirm
  the harness fails.
- **Status:** Open; blocks extraction, not the HTTP work. This describes the script as committed
  in `b0debef`. The lead began editing it during this review; I did not assess that edit.

### AR-07 · P2 · Risk · The socket-error test describes a behavior change and could hide two regressions

- **Where:** `src/server/orchestrator.ts:335-345`, `:1360-1375`;
  `tests/server/realtime-disposal.test.ts:7`, `:48-57`
- **Explanation:** Today `error` is ignored and `close` holds the seat for 30 seconds. The new
  test requires the room to be gone right after `error`, but its fixture sets
  `seatHoldMs = 0`. It would also pass if an error discarded a seat that should be
  held. `ws` also emits `error` for an oversized message while it is sending the 1009
  close, so terminating there can lose that status.
- **Impact:** A brief network error could cost a player their seat, or clients could see 1006
  instead of 1009.
- **Fix:** Route `error` and `close` through one idempotent function that calls `holdSeat`. Do
  not terminate in the error handler while `ws` is already closing. Keep an error
  listener attached until `close`.
- **Verify:** With the default hold: error, then the member is away and can resume; close does
  not restart the hold timer. An oversized message still closes with 1009.
- **Status:** Open.

### AR-08 · P2 · Confirmed · Startup and shutdown leave listeners and unsettled work

- **Where:** `src/server/application.ts:169-192`; `src/server/orchestrator.ts:307`, `:1423-1434`
- **Explanation:** A failed bind leaves its `listening` callback registered. Closing during a
  pending bind does not settle correctly. `dispose()` keeps its `connection` and
  per-socket listeners. HTTP keeps accepting until the transport has closed.
- **Evidence:** I ran the lead's four new test files on Node 24.21.0 against unchanged source:
  14 tests, 8 passed, 5 failed, 1 timed out. This matches the lead's report.
- **Fix:** Named handlers removed on both outcomes. On close: mark closing, stop accepting,
  dispose the orchestrator, terminate sockets, close the transport, then close
  remaining HTTP connections. Start `server.close()` early but do not await it before
  sockets are terminated, or shutdown can deadlock. Keep the shared close promise.
  Keep `server.listen`: Express 5's `app.listen` passes `EADDRINUSE` to the success
  callback (confirmed).
- **Verify:** The six failing tests pass, along with repeated close and rebind. Label these in
  the commit as lifecycle fixes, not as preserved behavior.
- **Status:** Open; already planned.

### AR-09 · P2 · Confirmed gap · Load tests never touch the code being migrated

- **Where:** `scripts/perf/express-load.mjs:24`, `:64`; `scripts/perf/express-soak.mjs:13`, `:62`
- **Explanation:** Both start without `frontendDir` and request only `/health`, one at a time.
  File streaming, gzip, ETags and 304s are not measured.
- **Impact:** The comparison could pass while page loads delay match ticks.
- **Fix:** Add a case with a built frontend: concurrent cold and warm page loads (HTML, hashed
  JS, a large image, 304s, a few aborted downloads) during active matches.
- **Verify:** Compare tick rate, discarded steps and update intervals in both arms, and check
  that open files and sockets return to baseline.
- **Status:** Open.

### AR-10 · P2 · Confirmed · Baseline performance numbers are contaminated, partly by this review

- **Where:** `05_BASELINE_PERFORMANCE.md`; `evidence/before-load.jsonl`; `evidence/before-soak.jsonl`
- **Explanation:** The lead states that the first load series overlapped browser automation. The
  baseline soak also overlapped a Firefox replay suite, and **my own test runs and
  probes between about 22:36 and 22:50**. At 100 clients the baseline already drops
  steps (40.64 ticks/s), so that row cannot show a regression.
- **Impact:** A before/after difference could be noise in either direction.
- **Fix:** Repeat both arms on an idle machine, alternating before and after, at least five rounds
  each, with an acceptance threshold set in advance. Discard or annotate the
  overlapped soak. Use 4 to 50 clients for the gate and report 100 as stress only.
- **Verify:** The baseline-to-baseline spread is published beside the comparison.
- **Status:** Open. `quiet-before-*` files appeared during this review; I did not assess them.

### AR-11 · P2 · Confirmed · Test-only code sits in the live import graph and inflates confidence

- **Where:** `src/server/websocket.ts:3-47`, `:162-516`; `src/server/lobby-movement.ts:4`
- **Explanation:** The live server needs only `createGameWebSocketServer` from `websocket.ts`, but
  importing it also loads the older dispatcher and the module-level store in
  `rooms.ts`. Five more files are unreachable from `main.ts`: `connections`,
  `matches`, `movement-match`, `rule-session` and `authoritative-delivery`.
- **Impact:** 15 of the 29 baseline server test files exercise only that older path. A green
  suite therefore says less about production than its count suggests, and a fix can
  land in the wrong dispatcher.
- **Fix:** Move the transport factory to its own small module, and move the older
  `createLobbyMovement` adapter out of `lobby-movement.ts`. Leave the older modules and
  tests otherwise unchanged; several cover Approved contracts. Do not delete them here.
- **Verify:** An import-graph check from `main.ts` finds none of the six older modules. Report
  live-path and older-path test counts separately.
- **Status:** Open; mechanical, in its own commit.

### AR-12 · P2 · Risk · Extraction can silently disable the timing instrumentation

- **Where:** `scripts/perf/server-timing.mjs:42-61`; `src/server/orchestrator.ts:377`, `:1213`, `:1243`
- **Explanation:** The script replaces the private methods `broadcastToRoom` and `onMatchTick` on
  the instance. TypeScript does not check this. If extracted code stops calling them
  through the instance, the wrappers measure nothing.
- **Impact:** Missing samples or a crash, or a false improvement if only some calls are seen.
- **Fix:** Keep both as instance methods called through `this`, or adapt the script for both arms.
- **Verify:** The script fails if step or broadcast counts are zero or disagree with
  `executedSteps`.
- **Status:** Open.

### AR-13 · P3 · Note · Express is not technically needed here

- **Where:** `src/server/application.ts:131-148`
- **Explanation:** The HTTP surface is two exact GETs and one file handler. The plan correctly
  avoids Express's routing, static files, JSON replies and ETags because each would
  change behavior. Express then supplies mainly a middleware chain.
- **Impact:** More packages to update, for a familiar structure. That is a fair choice if the
  requester wants it, but the docs should not claim performance or security gains.
- **Fix:** Record the reason and the cost in ARCHITECTURE.md with the correct decision status.
- **Verify:** Documentation review.
- **Status:** For information. Does not block; the lead reports the migration was requested.

### AR-14 · P3 · Risk · Convenient Express defaults that would change the contract

- **Where:** replaces `src/server/application.ts:40-148`
- **Evidence:** Strict, case-sensitive `app.get("/health")` with `res.json` still differed from
  baseline: `HEAD /health` 404 to 200; `/health?x=1` 404 to 200; `http://h/health` 400
  to 200; `If-None-Match: *` 200 to 304; `charset=utf-8` added; chunked became
  `Content-Length`. `express.static` added redirects and 206 ranges and hid dotfiles.
- **Fix:** Keep the plan: compare `req.method` and `req.url` directly, use `writeHead` and
  `end`, disable `x-powered-by`, and do not use `res.json`, `res.send` or
  `express.static`. With raw comparison, the strict and case-sensitive settings do
  nothing; set them only as a guard for future routes.
- **Verify:** The existing contract test and differential cover most of this; add AR-02's cases.
- **Status:** Plan accepted.

### AR-15 · P3 · Note · Baseline quirks to preserve now and fix separately

- **Where:** `src/server/application.ts:83`, `:89`
- **Explanation:** `Accept-Encoding: gzip;q=0` still receives gzip. `If-None-Match` accepts only one
  exact tag. `npm start` needs `tsx`, a development dependency, so an install without
  dev packages cannot start.
- **Fix:** Leave all three unchanged in this migration and record them as follow-ups.
- **Verify:** The differential already pins the first two.
- **Status:** For information.

## Recommended order

1. Baseline tests, plus the AR-01 reset test.
2. `ws` 8.23.4, then Vite 8.3.7, as separate commits.
3. Upgrade and lifecycle fixes on the native server (AR-01, AR-08). They stay useful if
   Express is rolled back.
4. Express at the HTTP boundary only (AR-02, AR-14). **Review 2.**
5. Transport module split (AR-11) and extended differential (AR-06).
6. Limited realtime extraction (AR-05, AR-07, AR-12). **Review 3.**
7. Quiet, interleaved comparison with frontend traffic (AR-09, AR-10).

## Evidence and limits

| Check | Result |
| --- | --- |
| `application.test.ts` and `application-routing.test.ts`, clean baseline worktree, Node 24.21.0 | 10 of 10 passed |
| `application.test.ts`, same worktree, Node 22.19.0 | 9 of 9 passed |
| Lead's four new test files, unchanged source, Node 24.21.0 | 8 passed, 5 failed, 1 timed out, as the lead reported |
| Raw HTTP comparison behind Express 5.3.0 | 29 request lines, 3 Express variants |
| Upgrade reset, default error handler, final callback, `app.listen`, ping flood | Ran as described in the findings |
| `npm audit` on baseline | 1 critical (Vite), 1 high (`ws`) |

- **I did not complete a full suite run.** My attempt at the server tests used the system
  Node 22 in the shared checkout and exceeded 300 seconds. `application.test.ts` was
  the one test file I still saw running when I stopped it. That file passed on both
  Node versions in the clean worktree, so I did not establish the cause and do not
  count the stall as a defect. The 893-test result is the lead's evidence, which I
  read but did not reproduce.
- I did not run browsers, load, soak or cross-machine checks.
- The ping test used the real `ws` packages and the application's options in a minimal
  server, not the full application.
- Probes used a temporary folder outside the repository. This file is the only
  repository file I wrote.
