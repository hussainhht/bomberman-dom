# Extra Independent Review · Express Backend Migration

> **Historical.** Written for Session 1. The first server was removed afterwards; the current
> state is in [Session 2](../../session-2-cleanup/11_FINAL_REPORT.md).

| | |
| --- | --- |
| Reviewer model | Gemini Neon (High), `gemini-4-neon` (independent review task; did not write this code) |
| Reviewed | `a1b51b4f459e389a52ead143dbcdff1627256fc1` (`a1b51b4`) against `beb2931b02f8725788c304f4e3fcab5e4c7ea137` (`beb2931`) |
| Date | 2026-12-30 |
| Scope | Part 1: every changed or new file in `src/server/` (`application.ts`, `http/app.ts`, `http/frontend.ts`, `realtime/transport.ts`, `realtime/peers.ts`, `realtime/replies.ts`, `match-inputs.ts`, `match-pause.ts`, `pause-replies.ts`, `lobby-movement.ts`, `lobby-preview.ts`, `orchestrator.ts`, plus diffs in `connections.ts`, `websocket.ts`, `package.json`, and related tests/scripts). Part 2: `README.md`, `docs/technical/ARCHITECTURE.md` ("Express and security pins", "Server files as built", compression policy, local runtime), `docs/technical/DEVELOPMENT.md`, `docs/technical/INTERFACES.md`, and `reports/express-migration/{01,02,03,06,09,11,12}` plus `opus/06_FINDINGS_TRACKER.md`. Read-only audit; no code, servers, tests, or browsers were executed. |

## Verdict: pass with conditions — no P0 or P1; fix or justify six P2 findings (GN-01 to GN-06) before merge

The Express 5 HTTP boundary, static file containment, WebSocket transport split, and realtime extractions preserve the baseline contract cleanly. Identity still comes from the connection, bombs are never auto-resent, message ordering matches `beb2931`, and no extra Express middleware or framework leaks were introduced.

This review adds what earlier Opus reviews (`opus/01` to `opus/03`) missed or what remained incomplete after `e3caa20` and `a1b51b4`:

- **Two P2 code items:** a new shutdown-during-failing-bind race in `application.ts` that can emit an unhandled `'error'` event (`GN-01`), and an incomplete RT-01 re-entrancy guard in `orchestrator.ts` (`GN-02`).
- **Four P2 documentation items:** a contradiction between `ARCHITECTURE.md` and `12_ROLLBACK_GUIDE.md` over keeping the security-patched `ws` and Vite pins (`GN-03`), a wrong "unchanged" claim for `lobby-movement.ts` (`GN-04`), dead links in permanent technical docs to the not-yet-created report 13 (`GN-05`), and stale/wrong commit references across the migration reports and findings tracker (`GN-06`).
- **Three P3 documentation items:** dependency diagram and line-count drift in `09_FINAL_ARCHITECTURE.md` (`GN-07`), a stale test count in `README.md` (`GN-08`), and two minor wording/CLI omissions in `INTERFACES.md` and `DEVELOPMENT.md` (`GN-09`).

Severity: **P0** blocks; **P1** must fix; **P2** fix or justify; **P3** optional.

---

## Findings

### GN-01 · P2 · Confirmed by reading (Node `net.Server` runtime emission not executed) · Closing during a failing `listen()` can crash the process with an unhandled `'error'` event

- **File and lines:** `src/server/application.ts:48-61`, `:67-92`
- **Explanation:** `listen()` registers `server.once("error", onError)` as the only `'error'` listener on the `http.Server` (neither `application.ts` nor `main.ts` attaches another). When `close()` is called while a bind is in flight, `shutdown.abort()` runs synchronously and triggers `onClosed -> onError(closed()) -> settle()`, which calls `server.off("error", onError)` (`:71`, `:76`). If `server.listen(options)` is failing asynchronously — for an occupied port (`EADDRINUSE`), Node's `net.Server` binds synchronously, clears `_handle`, and queues `server.emit("error", err)` on `process.nextTick`; for an unresolvable hostname (`ENOTFOUND`), `dns.lookup`'s callback emits `'error'` asynchronously — the queued `'error'` event fires after `onError` has already been removed. Because `server` now has zero `'error'` listeners, Node throws an uncaught `Unhandled 'error' event`.
  This race was introduced by the `adb6a90` lifecycle rewrite (`beb2931` did not remove `onError` on `close()`). `tests/server/application-lifecycle.test.ts:34-43` only tests `close()` during a *succeeding* bind on `{ host: "127.0.0.1", port: 0 }`, which cancels cleanly without emitting `'error'`.
- **Impact:** Calling `close()` right after `listen()` on an occupied port or bad hostname can crash the process instead of settling cleanly. It also makes the claim in `docs/technical/ARCHITECTURE.md:739` and `reports/express-migration/06_DIFFERENTIAL_TESTING.md:45` ("`listen` and `close` now always settle") overstate what is guaranteed.
- **Recommended correction:** Keep an `'error'` absorber attached to `server` when `onClosed` aborts a pending `listen()` — for example, in `onClosed`: call `settle()`, attach `server.once("error", () => {})` to absorb the in-flight bind/lookup error on the permanently-closing server, and reject with `closed()`.
- **How to verify:** Add two cases to `tests/server/application-lifecycle.test.ts`: (1) bind a busy server on port 0, then call `const binding = next.listen({ host: "127.0.0.1", port: busyPort }); const closing = next.close();`, await both settling, wait one tick/short delay, and verify no unhandled error fires; (2) repeat with an unresolvable host such as `host: "invalid.invalid"`. Confirm both fail with an unhandled `'error'` event before the fix and pass after.

### GN-02 · P2 · Confirmed by reading · Incomplete RT-01 fix: `onMatchTick` still dereferences `room.match.outcome` after `checkVoters()` can broadcast and delete the room

- **File and lines:** `src/server/orchestrator.ts:1057-1061` (and `src/server/match-pause.ts:95-102`, `src/server/orchestrator.ts:873-885`)
- **Explanation:** Commit `a1b51b4` addressed RT-01's related baseline crash by adding `if (!room.match) return;` at line `1057` right after answering pending bomb/ability requests. However, line `1058` immediately runs `if (!room.match.outcome && stepResult.important) active.pause.checkVoters(this.nowMs());`. When an important tick (such as an elimination) alters the voter roster while a pause vote is open, `checkVoters()` calls `this.set({ phase: "running", reason: "roster_changed" }, now) -> publish(now) -> broadcastToRoom(room.id, ...)` to send `game:pause-state`. Under the same re-entrant close-during-`send` condition targeted by RT-01 (`FakeSocket` closing on `game:pause-state` with `seatHoldMs: 0`, or `dispose()` during `send`), `deleteRoom -> stopMatch` clears `room.match = undefined`, and line `1059` (`if (room.match.outcome || ...)`) still throws `TypeError: Cannot read properties of undefined (reading 'outcome')`.
- **Impact:** Same narrow risk as RT-01: not observed with real `ws` 8.23.4 in Review 3's probes, but still throws an uncaught `TypeError` under a synchronous close or `dispose()` during `send`, leaving the RT-01 fix in `a1b51b4` and `opus/06_FINDINGS_TRACKER.md:41` incomplete.
- **Recommended correction:** Guard line `1059` as well — either add `if (!room.match) return;` between lines `1058` and `1059`, or write `if (room.match?.outcome || ...)` (since `publishMatchState` at `:1066` already starts with `if (!active || !match) return;`).
- **How to verify:** Add a `FakeSocket` test in `tests/server/realtime-disposal.test.ts` where a pause vote is active, an important tick voids the vote, and the last human socket closes on `game:pause-state`; confirm the test throws before the fix and deletes the room cleanly after.

### GN-03 · P2 · Confirmed by reading · `ARCHITECTURE.md` says the rollback guide keeps patched `ws` and Vite, but `12_ROLLBACK_GUIDE.md` does not

- **File and lines:** `docs/technical/ARCHITECTURE.md:238-239`; `reports/express-migration/12_ROLLBACK_GUIDE.md:14`, `:25-28`, `:37-40`
- **Explanation:** `ARCHITECTURE.md:238-239` states: *"Do not go back to the older `ws` or Vite; the rollback guide keeps both."* `12_ROLLBACK_GUIDE.md` does not do that:
  1. Its verification procedure (`:14`, `:25-28`) checks out `beb2931b02f8725788c304f4e3fcab5e4c7ea137`, which restores `ws` 8.22.0 and Vite 8.3.4 (the guide itself notes `"The previous revision restores two known dependency advisories"`).
  2. Its revert procedure (`:37-40`) says only to `"undo the relevant commits newest first with git revert after checking git log --oneline beb2931b..HEAD"` without naming which commits to keep (`fb0a2a6` for `ws` 8.23.4, `0693bf5` for Vite 8.3.7, and `adb6a90` for the rejected-upgrade server crash fix) or which Express/refactor commits to revert (`bc84138` onward).
- **Impact:** An operator following `12_ROLLBACK_GUIDE.md` on the strength of `ARCHITECTURE.md` could revert the security and crash-fix commits along with Express, reintroducing GHSA-37g9-w4hg-h9qr (`ws`), GHSA-p4f5-76q4-ffq7 (Vite), and the AR-01 upgrade-reset crash.
- **Recommended correction:** Update `12_ROLLBACK_GUIDE.md` to explicitly name the commits to preserve (`fb0a2a6`, `0693bf5`, `adb6a90`) and the Express/refactor commits to revert (`bc84138` onward), and align `ARCHITECTURE.md:238-239` with that exact procedure.
- **How to verify:** Compare `docs/technical/ARCHITECTURE.md:238-239` and `reports/express-migration/12_ROLLBACK_GUIDE.md` against `git log --oneline beb2931..HEAD`.

### GN-04 · P2 · Confirmed by reading · `ARCHITECTURE.md` inaccurately lists `lobby-movement.ts` as "unchanged by the migration"

- **File and lines:** `docs/technical/ARCHITECTURE.md:898` (compared with `git diff beb2931 HEAD -- src/server/lobby-movement.ts`)
- **Explanation:** Under *Server files as built — 2026-12-30*, line `898` groups `lobby-movement.ts` with four unchanged modules: `lobby-movement.ts, fixed-step.ts, heartbeat.ts, chat.ts, room-codes.ts | One job each, unchanged by the migration`. In fact, `lobby-movement.ts` was modified in commit `6ee577b` (`15` lines changed): `createLobbyMovement` and `type LobbyMovement` were moved out into `src/server/lobby-preview.ts`, and its imports of `movePlayer` and `getRoom` were removed so the live server no longer loads `src/server/rooms.ts`. Only `fixed-step.ts`, `heartbeat.ts`, `chat.ts`, and `room-codes.ts` are unchanged from `beb2931`.
- **Impact:** Contradicts the actual diff and obscures how `rooms.ts` was removed from the live server's import graph.
- **Recommended correction:** Give `lobby-movement.ts` its own note or row (e.g., *"Lobby movement stepper; its older `rooms.ts` adapter moved to `lobby-preview.ts`"*), leaving `fixed-step.ts`, `heartbeat.ts`, `chat.ts`, and `room-codes.ts` in the unchanged row.
- **How to verify:** Check `git diff --stat beb2931 HEAD -- src/server/lobby-movement.ts src/server/fixed-step.ts src/server/heartbeat.ts src/server/chat.ts src/server/room-codes.ts`.

### GN-05 · P2 · Confirmed by reading · Permanent technical docs contain broken links to the not-yet-created `13_FINAL_MIGRATION_REPORT.md`

- **File and lines:** `docs/technical/ARCHITECTURE.md:237`; `docs/technical/DEVELOPMENT.md:206`
- **Explanation:** Both permanent project documents link to `../../reports/express-migration/13_FINAL_MIGRATION_REPORT.md`, which does not exist at `a1b51b4`. (Draft reports `06_DIFFERENTIAL_TESTING.md:63` and `11_ISSUES_AND_FIXES.md:43` also link to the not-yet-created `07_PERFORMANCE_COMPARISON.md` and `10_TEST_RESULTS.md`; the absence of reports `07`, `08`, `10`, and `13` is known, but broken links inside `docs/technical/` violate `AGENTS.md`'s doc-link requirement right now.)
- **Impact:** Broken navigation in core repository docs and a failing doc-link check until report 13 is written.
- **Recommended correction:** Create `13_FINAL_MIGRATION_REPORT.md` before merge and re-run a link check across `docs/` and `reports/express-migration/`, or point these two links at an existing report (`06_DIFFERENTIAL_TESTING.md` / `CHECKLIST.md`) until report 13 exists.
- **How to verify:** Verify every local Markdown target in `docs/` and `reports/express-migration/` resolves to an existing file on disk.

### GN-06 · P2 · Confirmed by reading · Stale and wrong commit/status references in `11_ISSUES_AND_FIXES.md`, `opus/06_FINDINGS_TRACKER.md`, and `06_DIFFERENTIAL_TESTING.md`

- **File and lines:** `reports/express-migration/11_ISSUES_AND_FIXES.md:20`; `reports/express-migration/opus/06_FINDINGS_TRACKER.md:16`, `:41-43`; `reports/express-migration/06_DIFFERENTIAL_TESTING.md:24`, `:55`
- **Explanation:** Four concrete tracking discrepancies:
  1. `11_ISSUES_AND_FIXES.md:20` lists the RT-01 fix as `"With Review 3"`. Review 3 (`opus/03_REALTIME_REVIEW.md`) was committed earlier without the fix and explicitly noted RT-01 was *"Still present in `e3caa20`"*; the fix landed in `a1b51b4`.
  2. `opus/06_FINDINGS_TRACKER.md:41-43` puts `"This commit"` in the `Fix` column for `RT-01`, `RT-02`, and `RT-03` instead of the commit hash `a1b51b4` (unlike every other fixed row in the tracker). `"This commit"` becomes inaccurate as soon as any follow-up commit is added.
  3. `opus/06_FINDINGS_TRACKER.md:16` lists only `71c6530` for `AR-09` (*"Load tests never load the page"*). Review 1's `AR-09` named both `scripts/perf/express-load.mjs` and `scripts/perf/express-soak.mjs`; `71c6530` updated only `express-load.mjs`, while `c62f34a` (`test: load the page during the sustained run`) updated `express-soak.mjs`.
  4. `06_DIFFERENTIAL_TESTING.md:24` still cites the differential digest only on `e921753` (before `a1b51b4` edited `src/server/orchestrator.ts`), and line `55` marks RT-01 fixed without naming `a1b51b4` or stating that the differential was re-run after that edit.
- **Impact:** Audit traceability is inaccurate across the migration reports, and a reader cannot tell whether `express-differential.mjs` was re-verified on `a1b51b4`.
- **Recommended correction:** Replace `"With Review 3"` and `"This commit"` with exact commit SHAs (`a1b51b4`, plus any follow-up commit for GN-02), add `c62f34a` to `AR-09` in `opus/06_FINDINGS_TRACKER.md:16`, and re-run `express-differential.mjs` on the final commit and record that commit in `06_DIFFERENTIAL_TESTING.md:24` and `:55`.
- **How to verify:** Check `git show --stat 71c6530 c62f34a e3caa20 a1b51b4` against the tables in all three files.

### GN-07 · P3 · Confirmed by reading · `09_FINAL_ARCHITECTURE.md` dependency diagram omits two runtime edges while drawing a type-only edge, and cites an outdated line count for `orchestrator.ts`

- **File and lines:** `reports/express-migration/09_FINAL_ARCHITECTURE.md:3`, `:113-134`, `:140`
- **Explanation:**
  1. Line `3` says *"The diagrams below were drawn from the imports and calls in `src/server/`."* In the Dependencies diagram (`:113-134`), two actual **runtime** imports are missing: `lobby-movement.ts:4` imports `LOBBY_COLUMNS` and `LOBBY_ROWS` from `../shared/lobby-world.js` (missing `lobby --> shared`), and `room-codes.ts:2` imports `ROOM_CODE_ALPHABET` from `../shared/room-code.js` (missing `small --> shared`). Meanwhile, `pause --> shared` (`:133`) is drawn even though `match-pause.ts:1` is `import type` only, while all other `import type` edges (`match-inputs.ts` -> `shared`, `pause-replies.ts` -> `shared`, `peers.ts` -> `ws`, `replies.ts` -> `ws`, `orchestrator.ts` -> `ws`) are omitted.
  2. Line `140` says `orchestrator.ts` is `(1,442 lines before, 1,197 now)`. At `a1b51b4`, `src/server/orchestrator.ts` is **1,198** lines (commit `a1b51b4` added line `1057`).
- **Impact:** Minor inaccuracy in the post-migration architecture reference.
- **Recommended correction:** Make the Dependencies diagram consistently reflect runtime imports by adding `lobby --> shared` and `small --> shared` and removing the type-only `pause --> shared` edge. Update `1,197` on line `140` to the final line count of `src/server/orchestrator.ts`.
- **How to verify:** Inspect top-of-file imports of `src/server/lobby-movement.ts`, `src/server/room-codes.ts`, and `src/server/match-pause.ts`, and count lines in `src/server/orchestrator.ts`.

### GN-08 · P3 · Confirmed by reading · `README.md` has a stale test-file count in Project Structure (`105` vs `113`)

- **File and lines:** `README.md:100`, `:303`, `:305`
- **Explanation:** `README.md:100` (Tech Stack) correctly reports `113 *.test.ts files` (matching the 113 tracked `tests/**/*.test.ts` files at `a1b51b4`), and the badges, Tech Stack table, and Mermaid diagram were updated for Express 5.3.0. In the Project Structure tree below, line `305` still says `tests/ # 105 *.test.ts suites + Playwright browser & replay harnesses` (out of date even relative to `beb2931`, which had 106, and contradicting line `100`). Line `303` (`server/ # Authoritative Node/ws server, orchestrator, heartbeat, fixed step`) also omits Express.
- **Impact:** Contradictory test-suite counts in the same file.
- **Recommended correction:** Update `README.md:305` from `105` to `113`, and optionally mention Express on line `303`.
- **How to verify:** Compare `README.md:100` and `:305` against the count of tracked `tests/**/*.test.ts` files (`113`).

### GN-09 · P3 · Confirmed by reading · `INTERFACES.md` overgeneralizes `ws` 8.23.4 as having "the same defaults", and `DEVELOPMENT.md` omits the `dist` argument on `express-soak.mjs`

- **File and lines:** `docs/technical/INTERFACES.md:317-320`; `docs/technical/DEVELOPMENT.md:198`, `:203-205` (compared with `scripts/perf/express-soak.mjs:1-3`, `:14`)
- **Explanation:**
  1. `INTERFACES.md:319` adds `"The pin is now 8.23.4, with the same defaults."` right after discussing `maxFragments` (`16,384`). While `maxFragments` kept its `16,384` default in `ws` 8.23.4, `ws` 8.23.4 deliberately added a new default (`maxPendingPongs: 60`) to fix GHSA-37g9-w4hg-h9qr. Saying `"with the same maxFragments default"` is accurate without contradicting the security update.
  2. `DEVELOPMENT.md:198` gives `node --expose-gc --import tsx scripts/perf/express-soak.mjs 15 .` without noting the optional third `[built frontend]` argument (`dist`) added in `c62f34a` (`express-soak.mjs:1-3`, `:14`) to load the built page during the soak. The documented two-argument command still works without page loads.
- **Impact:** Minor wording imprecision in `INTERFACES.md` and an undocumented optional parameter in `DEVELOPMENT.md`.
- **Recommended correction:** Narrow `INTERFACES.md:319` to `"The pin is now 8.23.4, with the same maxFragments default."` Mention the optional `dist` argument for `express-soak.mjs` in `DEVELOPMENT.md:198` and `:203-205`.
- **How to verify:** Inspect `node_modules/ws/lib/websocket-server.js` for `maxFragments`, and read `scripts/perf/express-soak.mjs:1-14`.

---

## Verified accurate (not flagged)

- **Server code (`src/server/`):** `http/app.ts`, `http/frontend.ts`, `realtime/transport.ts`, `realtime/peers.ts`, `realtime/replies.ts`, `match-inputs.ts`, `match-pause.ts`, `pause-replies.ts`, `lobby-movement.ts`, `lobby-preview.ts`, `connections.ts`, and `websocket.ts` match `beb2931` behavior apart from the declared lifecycle/error improvements and the two P2 items above (`GN-01`, `GN-02`). Path traversal containment, symlink `realpath` checks, `x-powered-by` suppression, empty error responses, exact `/health` and `/share-origin` gates, `/ws` options (`perMessageDeflate: false`, `maxPayload: 8192`), connection-derived identity, bomb non-resend, and message ordering are intact.
- **Reports checked without discrepancies:** `01_CURRENT_ARCHITECTURE.md` (all checked constants, routes, lifecycles, and baseline behaviors match `beb2931`), `02_DEPENDENCY_AUDIT.md` (lockfile counts at `beb2931`: 74 package entries, 2 production, 72 dev, 53 package-level optional; pins and type-only `game/` imports verified), `03_MIGRATION_RISKS.md` (baseline counts verified: 106 tracked `*.test.ts` files, including 29 server, 12 contract, 10 game), and `ARCHITECTURE.md` compression policy and 25-file `src/server/` inventory (17 live + 8 older = 25 files; apart from `GN-04`). All cited commit SHAs exist in `git log`.

## What I did not check

- **No runtime execution:** Per instructions (an active performance measurement on this host must not be disturbed), I did not run `npm run check`, `npm test`, `npm ci`, `npm audit`, `npm run build`, servers, `express-differential.mjs`, `express-load.mjs`, `express-soak.mjs`, `server-timing.mjs`, or any browser suite.
- **Node `net.Server` runtime proof for GN-01:** `GN-01` was verified by reading `src/server/application.ts` and tracing Node's `net.Server` async error emission for `EADDRINUSE`/`ENOTFOUND`; it was not executed in a live process.
- **Uncreated reports and evidence files:** Reports `07`, `08`, `10`, and `13` do not exist yet, and I did not audit `04_BASELINE_TESTS.md`, `05_BASELINE_PERFORMANCE.md`, `CHECKLIST.md`, or the raw `evidence/` logs beyond `before-full-differential.json`.
- **Client, game rules, and cross-machine/browser behavior:** `src/client/`, `src/game/`, `src/shared/`, Vite's built bundle diff between 8.3.4 and 8.3.7, LAN play across separate hosts, and 60 FPS profiling were outside scope.
