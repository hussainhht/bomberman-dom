# Review 5 · Final code review

- **Reviewer:** `claude-opus-5-6`, working alone, without subagents
- **Date:** 2026-12-31
- **Reviewed:** `b932169ea8db9f9429fc42773b007c2a71b457b5`, compared with the original `beb2931`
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

Each result below names its commit. Between `0f6ca10` and `b932169` only three lines of server
code differ, so I did not repeat the long runs.

## What I ran

Windows 11, Node 24.21.0, loopback only, in scratch copies outside the repositories.

| Check | Commit | Result |
| --- | --- | --- |
| `npm test` | `0f6ca10` | 940 of 940 |
| All test files, six workers | `c017628` | 940 of 940 |
| All test files, six workers | `b932169` | 942 of 942, none skipped |
| Three type checks | `c017628`, `b932169` | Clean |
| Production build | `c017628` | Works. Only the three `status` texts differ from the `0f6ca10` build |
| Comparison of both servers | `0f6ca10`, `b932169` | Same digest as the original, `4d59bc52…`: 112 HTTP requests, 15 raw request lines, 18,722 messages |
| Raw HTTP bytes on the real build | `0f6ca10` | 944 requests, 2 differ: the extra `Allow: GET` that report 06 declares |
| Random games on both servers, live scheduler | `0f6ca10` | 79 sessions, 86,008 messages, 0 different |
| Random games with rule checks, aimed at FA-01 and FA-02 | `b932169` | 323 sessions, 0 broken rules. Every first difference from the original is one of the two fixes |
| 19 faults put back, one at a time | `0f6ca10` | 18 noticed. The other has no lasting effect: the heartbeat drops that connection by itself |
| The two new fixes removed, one at a time | `b932169` | The matching new test fails each time |
| Stability run, 9 rounds, and twice with a planted leak | `0f6ca10` | 41.8 KiB per round, passes. The leaks give 396.7 and 213.1, and fail |
| Real start, page, WebSocket, Ctrl+C, busy port | `c017628`, `b932169`, original | Exit 0 after Ctrl+C, exit 1 on a busy port, port free again. Same on all three |
| Rollback command from guide 12, in a throwaway clone | `b932169` | No conflict, and the checked-out files are identical to `adb6a90` |

Ctrl+C was simulated inside the process. The rollback clone held source, tests, scripts, docs,
reports, config and root files, not the pictures.

**What I read:** every changed server file next to the original, all new tests, the measuring
scripts, reports 01 to 13, the tracker and the earlier reviews (Review 1 and the Gemini review
only in part). I recalculated the main tables of 07, 08 and 10 from the raw files. They match.

## Findings

No P0 and no P1. FA-01 and FA-02 are old bugs of the game, not of the migration.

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
- **Problem:** The server lets everyone waiting in, one after another, from a copied list. It does
  not check again whether a person is still waiting. TP-08 fixed this in two other places.
- **Impact:** If a connection closes during one of these sends, that person still gets a seat. I
  got a room that stays open forever with nobody in it, and, with no seat hold, a seat in a
  room that was already deleted. I saw this only with fake sockets. From reading `ws`, a
  real socket reports its close later, never during a send. The original has the same loop.
- **Fix:** `for (const request of [...room.joinRequests]) if (room.joinRequests.includes(request)) this.admit(room, request);`
  I tried this line. Both cases are gone. Then correct "Two more places" in report 11.
- **Verify:** Add a test in which the second person waiting closes while the first is let in. No
  room may be left once everyone is gone.
- **Status:** Open

### FA-04 · P3 · A personal folder path is in a report

- **Where:** `reports/express-migration/opus/03_REALTIME_REVIEW.md:190`
- **Problem:** The line contains a home folder path with the user name.
- **Impact:** Private detail in a tracked file. An older file in the original has a similar path,
  so little new is revealed.
- **Fix:** Write "a temporary folder outside the repositories". Do it before the branch is
  pushed. The old text stays in the branch history unless that commit is rewritten.
- **Verify:** Search the lines this branch adds for `AppData`. Nothing should remain.
- **Status:** Open

### FA-05 · P3 · The new owner note blurs "Proposed"

- **Where:** `docs/planning/OPEN_DECISIONS.md:15-16`, `src/game/movement.ts`,
  `src/game/movementSnapshot.ts` (from `c017628`)
- **Problem:** The note says the 📝 mark "only means that no final choice was written down". The
  guide on the same page says it "has not been approved". Two code comments that called types
  PROPOSED were also removed, while `movement.ts:32` and `:49` still say Proposed.
- **Impact:** A reader may take a proposal as decided. The counts and marks did not change.
- **Fix:** Say "They stay in the game. They are still not approved until the owner says so." Then
  make the comments in `movement.ts` agree with each other.
- **Verify:** Read the note next to the status guide. They should say the same.
- **Status:** Open

### FA-06 · P3 · Two reports give different line counts

- **Where:** `reports/express-migration/09_FINAL_ARCHITECTURE.md:135` says 1198,
  `13_FINAL_MIGRATION_REPORT.md:18` says 1,199
- **Impact:** None for the software. `orchestrator.ts` now has 1,200 lines.
- **Fix:** Write "about 1,200" in both.
- **Verify:** Read both lines.
- **Status:** Open

**No finding** in: Express setup, static files, upgrades, startup and shutdown, scheduler,
match input, pauses, chat, replay, dependencies, test strength, performance numbers and
rollback. `src/client`, `src/shared` and `src/game` differ from the original only in comments.

## The two fixes in `b932169`

- **One ID twice in a room, or a room with nobody in it:** I found no other path in play with
  real sockets. FA-03 is the one left, and it needs a close during a send. In 323 random
  sessions I checked after every action that no ID appears twice, no room is empty, and every
  connected seat has exactly one connection. The fixed code broke no rule. The original broke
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
| TP-04 | Fixed | Ran `npm test` myself: 940 of 940. The recorded runs match |
| TP-05 | Fixed | Ran the new script, with and without planted leaks |
| TP-06 | Fixed | Read and recalculated |
| TP-07 | Fixed | Test fails without that line |
| TP-08 | Two places fixed, a third is open | Both tests fail with the faults put back. See FA-03. The start message still arrives before the first update |
| TP-09 | Fixed | Counts match the files. What was not kept is marked |
| TP-10 | Fixed | Read. The note stands next to the command |
| TP-11 | Fixed | The limits are listed in 06. The output names both commits |

## The tracker

I agree with it, except TP-08: "Both fixed" is true for its two places, but FA-03 remains.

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
| Frontend compatible | Verified by evidence | Client code differs only in comments. The recorded browser runs are the lead's |
| Rules, rooms, matches, chat and replay preserved | Verified by me | Digest and random games. The only changes are FA-01 and FA-02, on purpose |
| LAN behaviour preserved | Verified by evidence | `main.ts` and `config.ts` are unchanged and tests pass. I did not run `--lan` |
| Startup | Verified by me | Real start, page and health reply |
| Graceful shutdown | Verified by me | Exit 0, connections closed, port free |
| Clean install | Verified by evidence | Installed packages match the lockfile. I had no registry access |
| Type checks | Verified by me | Three of three clean |
| Production build | Verified by me | Built `c017628`. Only a server file and a test changed after it |
| Migration-related failures resolved | Verified by me | No failing test |
| No test weakened | Verified by me | Read every changed old test |
| New regression tests pass | Verified by me | 942 of 942. They fail when the faults return |
| Differential test done | Verified by me | Repeated on `b932169` |
| Performance documented | Verified by evidence | Tables recalculated from the raw files |
| No unexplained critical regression | Verified by evidence | More CPU at 25 players is explained. Match timing is as before |
| No known leaks | Verified by me | Stability run passes. FA-02 is fixed. FA-03 needs a close that real sockets do not produce |
| Docs match the architecture | Verified by me | The diagram matches the real imports. Small points: FA-05, FA-06 |
| Rollback available | Verified by me | Tried in a throwaway clone. It also brings FA-01 and FA-02 back |
| Final review done | Verified by me | This file and `07_FINAL_VERDICT.md` |
| `git diff --check` passes | Verified by me | From `beb2931` to `b932169` |

## What I could not check

- Two real computers on a network, and `--lan` itself.
- 60 FPS on a real screen, and anything that needs a browser. I did not repeat the browser runs.
- A fresh `npm ci` and `npm audit`, because I used no outside service.
- The full load comparison and the 15-minute stability run. I checked their raw files instead.
- Ctrl+C from a real terminal.
- Other operating systems.
