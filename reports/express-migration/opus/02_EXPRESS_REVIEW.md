# Review 2 · Express integration

> **Historical.** Written for Session 1. The first server was removed afterwards; the current
> state is in [Session 2](../../session-2-cleanup/11_FINAL_REPORT.md).

| | |
| --- | --- |
| Reviewer model | Claude Opus 5.6, `claude-opus-5-6` (independent review task; did not write this code) |
| Reviewed | `bc84138da7b4165914eabafa7e2d46da9bed226e` against `beb2931b02f8725788c304f4e3fcab5e4c7ea137` |
| Commits | `fb0a2a6` (ws), `0693bf5` (Vite), `adb6a90` (lifecycle), `bc84138` (Express) |
| Date | 2026-12-30 |
| Scope | Express factory, routes, error path, file delivery, upgrades, startup and shutdown, connection binding and dispose, the five test files, dependency commits |

## Verdict: pass, with two P2 items to close or accept before merge

Express is integrated correctly. I found no P0 or P1 and no HTTP response that
changed because of Express. The server crash from Review 1 is fixed.

Before merge:

1. **EX-01:** one hostile connection can still keep `close()` from finishing.
2. **EX-02:** the Approved version table and README still name the old `ws` and Vite.

The P3 items are optional. EX-03 is a small change in behavior that no commit declares.

Severity: **P0** blocks; **P1** must fix; **P2** fix or justify; **P3** optional.

## Findings

### EX-01 · P2 · Confirmed defect, already in baseline · A peer that does not read can hold shutdown open

- **Where:** `src/server/application.ts:10-14`, `:32-35`, `:46-56`
- **Explanation:** A refused socket is destroyed on `finish`, which needs the reply to be
  sent. If the client first requests a large file on the same connection, does not read
  it, and then sends an upgrade, `finish` never comes. Node no longer counts an upgraded
  socket as an HTTP connection, so `closeAllConnections()` skips it and `serverClosed`
  never settles. A `/ws` handshake that `ws` rejects behaves the same way.
- **Impact:** `application.close()` hangs until that peer disconnects. Play is not affected,
  and browsers do not send this sequence. `main.ts` removes its signal handlers first, so
  a second Ctrl+C should still end the process. It is P2 because `adb6a90` says a
  refused half-open upgrade "no longer holds shutdown open", which is true only if the
  peer reads.
- **Correction:** In `onUpgrade`, add the socket to a `Set` and remove it on `close`. After
  `server.closeAllConnections()`, destroy whatever remains in the set.
- **Verification:** Pipelined `GET` of a 30 MB file, no reading, then an upgrade to `/nope`
  and to `/ws`. Both hung past my 3 s limit on the baseline and on `bc84138`. With the
  correction in a scratch copy, both closed. Add this case to `application-lifecycle.test.ts`.
- **Status:** Open.

### EX-02 · P2 · Confirmed · Approved version records no longer match the code

- **Where:** `docs/technical/ARCHITECTURE.md:219`, `:221`, `:333`; `README.md:10-11`, `:96-97`
- **Explanation:** These still give `ws` 8.22.0 and Vite 8.3.4, and the version table has no
  Express entry. The table is marked Approved by Bader. The risk report says the
  request authorizes Express, but I found no record of who approved the new versions.
- **Impact:** A reader could restore a vulnerable version from an Approved document.
- **Correction:** Update the current-state lines and leave dated history alone. Record who
  authorized the change, the date and the reason. Do not write "Approved by Bader"
  unless Bader did.
- **Verification:** Search the docs for the old versions; only dated history should remain.
- **Status:** Open. The checklist already plans technical docs before Review 5.

### EX-03 · P3 · Confirmed, undeclared change · A silent oversized sender keeps its socket for 30 s instead of 10 s

- **Where:** `src/server/orchestrator.ts:344-352`
- **Explanation:** `depart` runs on `error` and removes the peer from the heartbeat. The
  heartbeat used to terminate a peer that never finished closing. Now only the 30 s
  close timer in `ws` does.
- **Impact:** Small and bounded: a misbehaving connection stays about three times longer.
  Normal clients are closed at once with 1009 in both versions.
- **Correction:** Move `heartbeat.remove` and `sockets.delete` from `depart` into the `close`
  handler, or declare the change in the commit record.
- **Verification:** Half-open client, one 8,193-byte frame, no close reply: 9.8 s on the
  baseline, 30.1 s on `bc84138`, 10.9 s with the correction. 1009 arrived every time.
- **Status:** Open.

### EX-04 · P3 · Confirmed · Two error paths do the same job

- **Where:** `src/server/http/app.ts:39`, `:45`
- **Explanation:** The error middleware and the `if (error)` branch of the final callback both
  call `fail`. I removed each one separately and all 24 tests still passed. The final
  callback has to stay, because it keeps Express's HTML page unreachable.
- **Impact:** No wrong behavior. A later edit could change one path and miss the other.
- **Correction:** Delete the middleware on line 39 and its unused imports. If the team prefers
  the usual Express layout, keep it and say in a comment that the callback is a backstop.
- **Verification:** The 500 and broken-download tests pass without the middleware.
- **Status:** Open. The rest of the structure is proportionate: two HTTP files, no extra layers.
  The routing settings on lines 27-28 have no effect beside `exactGet`, but they are a
  reasonable guard for future routes.

### EX-05 · P3 · Confirmed gap · Some shutdown and environment claims have no test

- **Where:** `tests/server/application-lifecycle.test.ts`; `tests/server/http-contract.test.ts:139`
- **Explanation:** All tests still pass if `closeAllConnections()` is removed, or if the server
  keeps accepting until the transport has closed. No test covers an upgrade that
  arrives during shutdown. The test titled "in any NODE_ENV" runs only in the current one.
- **Impact:** The behavior is right today, but a regression would go unnoticed.
- **Correction:** Add a shutdown test with a half-sent HTTP request and one with an upgrade
  arriving after `close()` starts. Loop over `NODE_ENV` or shorten the title.
- **Verification:** I checked each case directly. A half-sent request did not delay closing.
  During shutdown `/ws` got 503 and `/nope` got 404, with no client admitted. The
  contract file passed under `production`, `test` and `development`.
- **Status:** Open.

### EX-06 · P3 · Confirmed, undeclared · Two harmless visible differences

- **Where:** `package.json` (`ws`); `src/server/http/app.ts:8`
- **Explanation:** `ws` 8.23.4 adds `Allow: GET` to its 405 reply for a non-GET upgrade to
  `/ws`. The server log prefix changed from "Frontend request failed" to "HTTP request
  failed"; nothing in the repository depends on the old text.
- **Impact:** None for the game client.
- **Correction:** Mention both in the migration record. No code change.
- **Verification:** The header was the only difference in the raw comparison below.
- **Status:** Open, documentation only.

### EX-07 · P3 · Speculative risk, checked · The DEP0170 warning is acceptable

- **Where:** Express's `parseurl`, reached from `src/server/http/app.ts:48`
- **Explanation:** A target such as `http://[::1/` makes Node print one line per process.
  The message says future Node versions will throw. That is safe here: the router
  catches the exception and calls the final callback. Node 24.21.0 already throws for this
  target after warning, and the reply is still an empty 400.
- **Impact:** One log line that any client can trigger once. No crash and no flooding.
- **Recommendation:** Accept it, and do not hide it with a process flag. If quiet logs matter,
  send targets that do not start with `/` to `frontend` before calling Express. That
  could replace the non-error branch of the final callback, so the file does not grow.
- **Verification:** With `url.parse` patched to throw, the replies stayed 400 and 405 and
  `/health` stayed 200. The optional version gave the same raw result as `bc84138` in the
  comparison below and printed no warning.
- **Status:** For the lead to decide.

## Review 1 findings in scope

| Finding | Resolved? | Basis |
| --- | --- | --- |
| AR-01 rejected-upgrade crash | **Yes** | The same hostile traffic crashed the baseline after 114 sends. `bc84138` was healthy after 17,494 |
| AR-02 malformed targets, HTML errors | **Yes** | Empty statuses in three `NODE_ENV` values. Removing the callback fails a test |
| AR-03 unbounded pongs | **Yes** | The new test fails with `ws` 8.22.0 and passes with 8.23.4. Default limit kept |
| AR-04 separate dependency commits | **Partly** | Commits are separate, pins exact, Rel3c unchanged, both audits report 0. Approval record and docs remain (EX-02) |
| AR-07 seat hold and 1009 | **Yes** | An error keeps the seat, close does not restart the timer, resume works, 1009 arrives. Side effect: EX-03 |
| AR-08 startup and shutdown | **Mostly** | Bind races settle and listeners are removed. EX-01 remains |
| AR-14 Express defaults | **Yes** | No ETag, redirect, range, automatic HEAD or `X-Powered-By` appeared |

## What I ran

Node 24.21.0, npm 11.16.0, Windows, loopback only.

| Check | Result |
| --- | --- |
| `npm ci`, `npm run check`, both audits | Passed; 0 vulnerabilities |
| Full test suite on `bc84138`, four shards | 917 of 917 passed, none skipped |
| Lead's differential | Digests equal: 112 HTTP rows, 249 and 248 frames |
| Raw byte comparison (`Date` excluded), baseline against three `NODE_ENV` values | 3,457 requests, 10,371 comparisons. One request differed, in all three (EX-06). Node's own parser rejected 691 before either application saw them |
| Real production build, all 264 files, GET, HEAD, gzip and 304 | 1,590 comparisons, 0 differences |
| File delivery source | Identical except for an added return type |
| 15 single changes to the source, plus `ws` 8.22.0 | 11 of 16 caught by the new tests; the 5 missed are the two in EX-04, the two in EX-05, and the `depart` guard, which is redundant because `holdSeat` already runs once |
| New tests on original source | All HTTP contract tests passed, as claimed; 10 lifecycle and abuse tests failed, as intended |
| Close before listen, double close, close during bind (5 hosts, 3 timings), failed bind and retry | All settled, no added listeners left. On the baseline, `listen()` hung in 5 of the 15 bind cases |
| Close with 20 WebSockets, an idle and a half-sent HTTP connection | About 40 ms, port free again |
| `main.ts`: occupied port; simulated SIGINT with an open WebSocket | Exit code 1; exit code 0 |

The corrections for EX-01, EX-03, EX-04 and the EX-07 option were tried together in a scratch
copy: 33 of 33 focused tests passed.

## Not checked

- Browsers, load, soak, memory growth, request latency, other machines, Linux or macOS.
- A real Ctrl+C. I emitted the signal event inside the process.
- Whether the new Vite version changes the built client. Both servers served the same new build.
- The performance and soak scripts, and the later extraction work (AR-05, AR-06, AR-09 to AR-12).

Probes ran in a temporary folder outside the repositories. This is the only file I wrote in
the main checkout.
