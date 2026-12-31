# Review 5 · Final code review

> **Historical.** Written for Session 1. The first server was removed afterwards; the current
> state is in [Session 2](../../session-2-cleanup/11_FINAL_REPORT.md).

- **Reviewer:** `claude-opus-5-6`, working alone, without subagents
- **Date:** 2026-12-31
- **Reviewed:** `db511ef6d2d486b4786e633689d202c4026b2e8a`, compared with the original `beb2931`
- **Latest implementation commit:** `abadb693b4ab4ac68bf12950461217cfb033a27a`, the last change to
  code that runs. `1a1497e` after it changes one test
- **Scope:** the whole branch: server code, tests, scripts, reports, evidence files, changed
  docs, dependencies and rollback

This is a technical review. It is not an approval in anyone else's name.

The review started on `0f6ca10`. Two commits arrived while it ran:

- `c017628` changes documents, comments and three `status` texts in picture data files. I
  compared the three changed source files without comments: identical. The built scripts and
  styles are identical too. It changes no behaviour. The three version pins are recorded as
  accepted by the project owner, and no other proposal changed its status. The requester told
  me about the owner's decision; I did not see the owner's own words.
- `b932169` fixes FA-01 and FA-02, which I was still tracing when the lead read my notes.

After my first version of this report, the lead handled the open findings in `abadb69`,
`1a1497e` and `db511ef`. A short follow-up review covers them. I confirm FA-03 to FA-06 and
add two small findings, FA-07 and FA-08.

Each result below names its commit. Between `0f6ca10` and `abadb69` only four lines of server
code differ in what they do, so I did not repeat the long runs.

## What I ran

Windows 11, Node 24.21.0, loopback only, in scratch copies outside the repositories.

| Check | Commit | Result |
| --- | --- | --- |
| `npm test` | `0f6ca10` | 940 of 940 |
| All test files, six workers | `c017628` | 940 of 940 |
| All test files, six workers | `b932169` | 942 of 942, none skipped |
| All test files, six workers | `1a1497e` | 943 of 943, none skipped |
| `npm test`, once | `1a1497e` | **942 of 943.** `movement-sync`, "a malicious client…", failed. See below |
| Three type checks | `c017628`, `b932169`, `1a1497e` | Clean |
| Production build | `c017628` | Works. Only the three `status` texts differ from the `0f6ca10` build |
| Comparison of both servers | `0f6ca10`, `b932169`, `1a1497e` | Same digest as the original, `4d59bc52…`: 112 HTTP requests, 15 raw request lines, 18,722 messages |
| Raw HTTP bytes on the real build | `0f6ca10` | 944 requests, 2 differ: the extra `Allow: GET` that report 06 declares |
| Random games on both servers, live scheduler | `0f6ca10` | 79 sessions, 86,008 messages, 0 different |
| Random games with rule checks, aimed at FA-01 and FA-02 | `b932169` | 323 sessions, 0 broken rules. Every first difference from the original is one of the two fixes |
| 19 faults put back, one at a time | `0f6ca10` | 18 noticed. The other has no lasting effect: the heartbeat drops that connection by itself |
| The fixes for FA-01, FA-02 and FA-03 removed, one at a time | `b932169`, `1a1497e` | The matching new test fails each time |
| Vite proxy test with Vite loading 11 s late | `beb2931`, `b932169`, `1a1497e` | The first two time out and hang. The new one passes |
| Vite proxy test without the `/ws` proxy | `1a1497e` | Fails and ends, exit 1 |
| Stability run, 9 rounds, and twice with a planted leak | `0f6ca10` | 41.8 KiB per round, passes. The leaks give 396.7 and 213.1, and fail |
| Real start, page, WebSocket, Ctrl+C, busy port | `c017628`, `b932169`, original | Exit 0 after Ctrl+C, exit 1 on a busy port, port free again. Same on all three |
| Rollback command from guide 12, in a throwaway clone | `b932169` | No conflict, and the checked-out files are identical to `adb6a90` |

**The failed test** is one of the two that report 10 calls fragile. It waits exactly 150 ms for an
update. When I stop the process for 150 ms at that point, it fails on the original and on the
current code, three times out of three on both. Its test file differs from the original only in
one import. So this is an old weakness of the test, not a fault of the server. It passed in my
next full run.

Ctrl+C was simulated inside the process. The rollback clone held source, tests, scripts, docs,
reports, config and root files, not the pictures.

**What I read:** every changed server file next to the original, all new tests, the measuring
scripts, reports 01 to 13, the tracker and the earlier reviews (Review 1 and the Gemini review
only in part). I recalculated the main tables of 07, 08 and 10 from the raw files. They match.

## Findings

No P0 and no P1. FA-01 to FA-06 are fixed. FA-07 and FA-08 are open, and both are optional.
FA-01 and FA-02 are old bugs of the game, not of the migration.

### FA-01 · P2 · Two tabs could share one player

- **Where:** `src/server/orchestrator.ts:462-467`, `handleResume`
- **Problem:** When a second tab took over a seat, the first tab kept the same player ID. If it
  joined again, two connections had one ID.
- **Impact:** A normal player could reach this by duplicating the tab. The lobby showed one
  person instead of two, both tabs controlled one character, and the room never closed. I saw
  it with real sockets on the original too. The ID could also end up in two rooms at once.
- **Fix:** Clear the ID on the old connection.
- **Verify:** Run `tests/server/seats.test.ts`. It fails without the fix.
- **Status:** Fixed in `b932169`, confirmed

### FA-02 · P3 · An empty rematch room could stay open forever

- **Where:** `src/server/orchestrator.ts:542-543`, `handlePlayerJoin`
- **Problem:** Someone on the results who asked for a room from the list, after a private match,
  opened an empty rematch room and then waited for a host who was not there.
- **Impact:** One small room stays in memory until a restart. The game's own page leaves the
  results first, so I expect this only from other clients.
- **Fix:** Take that person straight into the rematch, as every other join from the results does.
- **Verify:** Run `tests/server/seats.test.ts`. It fails without the fix.
- **Status:** Fixed in `b932169`, confirmed

### FA-03 · P3 · A third place still acts after sending

- **Where:** `src/server/orchestrator.ts:409`, making a private room public
- **Problem:** The server let everyone waiting in, one after another, from a copied list. It did
  not check again whether a person was still waiting. TP-08 fixed this in two other places.
- **Impact:** If a connection closed during one of these sends, that person still got a seat. I
  got a room that stays open forever with nobody in it, and, with no seat hold, a seat in a
  room that was already deleted. I saw this only with fake sockets. From reading `ws`, a
  real socket reports its close later, never during a send. The original has the same loop.
- **Fix:** `for (const request of [...room.joinRequests]) if (room.joinRequests.includes(request)) this.admit(room, request);`
  I tried this line. Both cases are gone. Then correct "Two more places" in report 11.
- **Verify:** Run `tests/server/realtime-disposal.test.ts`. The new test fails without the fix.
- **Status:** Fixed in `abadb69`, confirmed. Report 11 is corrected

### FA-04 · P3 · A personal folder path is in a report

- **Where:** `reports/express-migration/opus/03_REALTIME_REVIEW.md:190`
- **Problem:** The line contained a home folder path with the user name.
- **Impact:** Private detail in a tracked file. An older file in the original has a similar path,
  so little new is revealed.
- **Fix:** Write "a temporary folder outside the repositories". Do it before the branch is
  pushed. The old text stays in the branch history unless that commit is rewritten.
- **Verify:** Search the lines this branch adds for `AppData`. Only this sentence should remain.
- **Status:** Fixed in `db511ef`, confirmed. The old text is still in the local history, in `a1b51b4`

### FA-05 · P3 · The new owner note blurs "Proposed"

- **Where:** `docs/planning/OPEN_DECISIONS.md:15-16`, `src/game/movement.ts`,
  `src/game/movementSnapshot.ts` (from `c017628`)
- **Problem:** The note said the 📝 mark "only means that no final choice was written down". The
  guide on the same page says it "has not been approved". Two code comments that called types
  PROPOSED were also removed, while two others in `movement.ts` still said Proposed.
- **Impact:** A reader may take a proposal as decided. The counts and marks did not change.
- **Fix:** Say "They stay in the game. They are still not approved until the owner says so." Then
  make the comments in `movement.ts` agree with each other.
- **Verify:** Read the note next to the status guide. They should say the same.
- **Status:** Fixed in `abadb69`, confirmed

### FA-06 · P3 · Two reports give different line counts

- **Where:** `reports/express-migration/09_FINAL_ARCHITECTURE.md:135` said 1198,
  `13_FINAL_MIGRATION_REPORT.md:18` said 1,199
- **Impact:** None for the software. `orchestrator.ts` now has 1,200 lines.
- **Fix:** Write "about 1,200" in both.
- **Verify:** Read both lines.
- **Status:** Fixed in `db511ef`, confirmed

### FA-07 · P3 · The Vite proxy test can still hang if its server starts slowly

- **Where:** `tests/server/application.test.ts:178-184`
- **Problem:** `1a1497e` moves the loading of Vite out of the ten seconds. The cleanup is still
  registered only after `createServer` has finished. If that step alone takes over ten seconds,
  the test times out, nothing closes the late server, and `npm test` does not end.
- **Impact:** Only on a very slow computer, and only for the tests. It is much less likely than
  before. I made this step 11 s late: the command was still hanging when my 32 s limit ended it.
- **Fix:** Register the cleanup first. I tried this. With the same delay the test fails and ends
  after 15 s, exit 1:

  ```ts
  const starting = createServer({ /* as now */ });
  t.after(async () => { await (await starting).close(); });
  const vite = await starting;
  if (t.signal.aborted) return;
  ```

- **Verify:** Delay `createServer` by 11 s. The command must end with exit 1.
- **Status:** Open, optional

### FA-08 · P3 · Two sentences in the reports are not exact

- **Where:** `reports/express-migration/10_TEST_RESULTS.md:38-39` and
  `13_FINAL_MIGRATION_REPORT.md:72`
- **Problem:** Report 10 says neither fragile test has failed in a full run of the current code.
  That was true when it was written. One has now failed in mine. Report 13 lists `src/client` and
  `src/game` as "not touched", but comments in three of their files changed.
- **Impact:** None for the software. A reader who sees that test fail may look for a new bug.
- **Fix:** Add my run to report 10: 942 of 943 on `1a1497e`, then 943 of 943 with six workers.
  In report 13, write "only comments changed".
- **Verify:** Read both sentences. `git diff beb2931 -- src/client src/game src/shared` shows only
  comments.
- **Status:** Open

**No finding** in: Express setup, static files, upgrades, startup and shutdown, scheduler,
match input, pauses, chat, replay, dependencies, test strength, performance numbers and
rollback. `src/client`, `src/shared` and `src/game` differ from the original only in comments.

## The follow-up: `abadb69`, `1a1497e` and `db511ef`

- **The proxy test is not weaker.** It still uses the real Vite configuration, two real clients and
  the same ten seconds. It still fails when the proxy is missing. The scan that is now off
  prepares packages for a page, and this test opens none.
- **What report 10 says about the failed runs is right.** I counted the evidence: one of three
  runs on `abadb69` failed, three of three on `1a1497e` passed. In standby, Firefox multiplayer
  passed 5 of 6 on the migrated version and 4 of 5 on the original. All four final browser runs
  passed. The Windows log shows standby from 18:01 to 18:18, which fits.
- **The failed `npm test` was not caused by standby.** From the times of the lead's log files, it
  began about a minute before. I can confirm how it failed and hung. That a busy disk was the
  reason is the lead's conclusion, and it is plausible.
- **Older runs are not affected by standby.** From commit times and file times, the load, stability
  and frame-timing runs used in the comparison fall outside the standby periods in the Windows log.
- The three passing runs on `1a1497e` were made during standby. That makes them harder, not easier.

## The two fixes in `b932169`

- **One ID twice in a room, or a room with nobody in it:** I found no other path in play with
  real sockets. The last one needed a close during a send. That was FA-03, now fixed. In 323
  random sessions I checked after every action that no ID appears twice, no room is empty, and
  every connected seat has exactly one connection. The fixed code broke no rule. The original broke
  them in most of these sessions.
- **Clearing the ID:** I followed every place that reads it. Lobby moves, chat, pause votes and
  match input all need a room first, and the old connection has none. Its queued bombs were
  already dropped when the seat moved. For a rematch the ID now counts only for the new tab,
  which is right.
- **Replies in ordinary play:** Unchanged. Only two replies differ from the original: a first tab
  that joins again gets a new ID, and asking for a private room from the results leads into
  the rematch.

## Findings of Review 4, checked again

| ID | My result | How |
| --- | --- | --- |
| TP-01 | Fixed | Tests fail with each fault put back. The stability run notices both |
| TP-02 | Fixed | Read 07 and 13. The missing results are there and match the raw files |
| TP-03 | Fixed | Read. More CPU at 25 players is stated first |
| TP-04 | Fixed | Ran `npm test` myself: 940 of 940, and later 942 of 943 (FA-08). The recorded runs match |
| TP-05 | Fixed | Ran the new script, with and without planted leaks |
| TP-06 | Fixed | Read and recalculated |
| TP-07 | Fixed | Test fails without that line |
| TP-08 | Fixed | Both tests fail with the faults put back. The third place, FA-03, is fixed too. The start message still arrives before the first update |
| TP-09 | Fixed | Counts match the files. What was not kept is marked |
| TP-10 | Fixed | Read. The note stands next to the command |
| TP-11 | Fixed | The limits are listed in 06. The output names both commits |

## The tracker

I agree with it, including the new rows for this review. FA-03 to FA-06 can now say "Confirmed by
Review 5". FA-07 and FA-08 need a row.

| ID | My view |
| --- | --- |
| AR-13 | Accept. Express was requested, and it stays in one small file |
| AR-15 | Accept as follow-ups. All three were there before |
| EX-06 | Accept. My byte comparison found only what report 06 declares |
| EX-07 | Accept. One warning line per process, same reply. Look again before a new major Node version |
| RT-05 | Accept. Splitting the commit now would add risk and no value |
| RT-06 | Accept. Only the orchestrator holds these objects, and it only reads them |

## Definition of done

| Item | Status | Proof |
| --- | --- | --- |
| Express is the primary HTTP framework | Verified by me | Every normal HTTP request goes through `http/app.ts`. Upgrades go to `ws`, as planned |
| Manual routing replaced | Verified by me | The old route code is gone |
| WebSocket preserved | Verified by me | Native `ws`, same messages and digest |
| Frontend compatible | Verified by evidence | Client code differs only in comments. The browser runs are the lead's, two suites repeated on `1a1497e` |
| Rules, rooms, matches, chat and replay preserved | Verified by me | Digest and random games. The only changes are FA-01 and FA-02, on purpose |
| LAN behaviour preserved | Verified by evidence | `main.ts` and `config.ts` are unchanged and tests pass. I did not run `--lan` |
| Startup | Verified by me | Real start, page and health reply |
| Graceful shutdown | Verified by me | Exit 0, connections closed, port free |
| Clean install | Verified by evidence | Installed packages match the lockfile. I had no registry access |
| Type checks | Verified by me | Three of three clean |
| Production build | Verified by me | Built `c017628`. After it only a server file, comments and tests changed |
| Migration-related failures resolved | Verified by me | None left. The one failure I saw is an old fragile test |
| No test weakened | Verified by me | Read every changed old test, and tried the new proxy test with faults |
| New regression tests pass | Verified by me | All pass. They fail when the faults return |
| Differential test done | Verified by me | Repeated on `1a1497e` |
| Performance documented | Verified by evidence | Tables recalculated from the raw files |
| No unexplained critical regression | Verified by evidence | More CPU at 25 players is explained. Match timing is as before |
| No known leaks | Verified by me | Stability run passes. FA-02 and FA-03 are fixed |
| Docs match the architecture | Verified by me | The diagram matches the real imports. One small point: FA-08 |
| Rollback available | Verified by me | Tried in a throwaway clone. It also brings FA-01 to FA-03 back, and guide 12 says so |
| Final review done | Verified by me | This file and `07_FINAL_VERDICT.md` |
| `git diff --check` passes | Verified by me | From `beb2931` to `db511ef` |

## What I could not check

- Two real computers on a network, and `--lan` itself.
- 60 FPS on a real screen, and anything that needs a browser. I did not repeat the browser runs.
- A fresh `npm ci` and `npm audit`, because I used no outside service.
- The full load comparison and the 15-minute stability run. I checked their raw files instead.
- Ctrl+C from a real terminal.
- Other operating systems.
