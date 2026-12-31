# 09 · Independent reviews

Two reviewers worked separately from the author and from each other, each in its own checkout of `0888ee0`.

| Reviewer | Verdict |
| --- | --- |
| Claude Opus 5.6 (`claude-opus-5-6`) | **APPROVED WITH MINOR ISSUES**, no P0 or P1 |
| Gemini Neon (`gemini-4-neon`) | **APPROVED WITH MINOR ISSUES**, no P0 or P1 |

After the fixes below, the Opus reviewer read every change up to `ea3fe57`, ran the three changed test files (34 of 34
pass) and gave its **final verdict for that commit: APPROVED WITH MINOR ISSUES, no P0, P1 or P2**. Only reports changed
after it. The reviewers saw the commits before the [history was cleaned](10_GIT_PRIVACY_AUDIT.md); the ids here are the
published ones, with the same content.

## Claude Opus: the ten questions

1. **Superseded backend still present?** No. Only the option `enableOrchestrator: true` remains in five
   benchmark scripts, which need it for older checkouts. The current server ignores it.
2. **Does the application depend on retired code?** No.
3. **Meaningful coverage lost?** None found. It read the four migrated files in full and compared about 45
   rows of the [mapping](evidence/test-mapping.md) with the tests they name; one row was wrong. Of its own 17
   deliberate faults, tests caught 15. The other two became O3 and O4.
4. **Express the only HTTP framework, one HTTP server?** Yes.
5. **Does `ws` still work?** Yes: upgrade, limits, heartbeat and disposal.
6. **Authoritative model preserved?** Yes. With the new join history taken out, the server's output in the
   differential run is identical to Session 1 and to the original, 18,722 sends.
7. **Duplicate owners of state?** No copies. Some fields have more than one writer (O5).
8. **Unexplained performance regressions?** None proven, one open point: WebSocket P95 at 25 players, 6.4 to
   7.5 ms against Session 1. The report calls it unproven noise, and the reviewer agrees with both words.
9. **Personal local paths in the final tree?** Yes, but none are new: the same 14 files had them in the published
   `beb2931`. See O8.
10. **Suitable for publication?** Yes, after O1 and the rewrite of the unpublished history.

## Its findings

| ID | Severity | Finding | What was done |
| --- | --- | --- | --- |
| O1 | P2 | The Session 1 reports link to a final report that did not exist yet | Written: [11](11_FINAL_REPORT.md) |
| O2 | P3 | Someone who comes to the rematch after the 60 s reservation, when a stranger has taken their name, was refused every time, whatever name they sent | **Fixed.** Their request may then carry a new name. A test fails without it |
| O3 | P3 | No test noticed when the vote of someone who left stayed. The client would then reject the room's updates | Test added, seen failing |
| O4 | P3 | No test noticed when people waiting for the host got no answer at the start of the match | Test added, seen failing |
| O5 | P3 | [04](04_FINAL_ARCHITECTURE.md) claimed one writer for every room field. The test covers 13 | Corrected |
| O6 | P3 | One mapping row said migrated for a configuration that no longer exists | Corrected, counts updated |
| O7 | P3 | The README showed test results of 2026-12-24 | Already updated after the reviewed commit |
| O8 | P3 | Home paths in `MATCH_DISPLAY.md` and in capture scripts of two art reviews, all published before | Removed from the document. The scripts stay as they are: four checksum lists name them |

It also found one older broken link, now fixed, and a blank line at the end of a file.

**What it ran:** the full suite once (675 of 675), all type checks, 17 faults, four rematch and chat experiments, the
differential run and a link check. **What it did not check:** browsers, load, long runs, a clean install and the
production build. Those are in the [final report](11_FINAL_REPORT.md#what-was-checked).

### In the second round

| ID | Severity | Finding | What was done |
| --- | --- | --- | --- |
| N1 | P3 | Someone asks to join a private room, then plays their own match to the end. Until that host answers, "Play again" is refused | Not changed. Already in the original. The browser offers asking only from the start screen, so players should not get there |
| N2 | P3 | The privacy report said there was no email address anywhere. One old, published report has one | Corrected |
| N3 | P3 | A blank line at the end of this file | Removed |

It also noted that the browser always sends the remembered name, so in O2 a player still has to leave to choose another.

## Gemini Neon

It read all 21 server files, compared them with the server before the split, and ran 15 server test
files one at a time, all passing. **It confirmed that the split kept message order, timers, host transfer, seats,
bots, pauses, rematch and shutdown.** It did not run the full suite, browsers or load.

| ID | Severity | Finding | What was done |
| --- | --- | --- | --- |
| G1 | P2 | Someone asks to join a private room, then their own room's match starts. If the host says yes now, they are pulled out of the match | **Fixed**, with a test. The bug is older than this work |
| G2 | P2 | The last living player pauses and leaves. Those who watch wait up to 63 s, and get a pause message their client cannot read | **Fixed**, with a test: the pause ends when that player leaves. After a lost connection it stays, because they may come back, and no unreadable message is sent. Also older |
| G3 | P2 | `phase`, `players`, `gameMode` and parts of the rematch and vote have more than one writer | Described in [ARCHITECTURE.md](../../docs/technical/ARCHITECTURE.md#current-server-modules) and [04](04_FINAL_ARCHITECTURE.md). Sending each change through callbacks would add code without adding safety |
| G4 | P3 | `player:leave` ignores the room it names | Not changed. Leave means the room you are in; the documents say so |
| G5 | P3 | A refused return echoes any request ID, also a malformed one | Not changed. Known: IDs are [not checked everywhere](03_MIGRATED_FUNCTIONALITY.md#not-moved-and-written-down-as-not-implemented) |
| G6 | P3 | Joining raises the room's revision by two, and a host's yes sends the room twice | Not changed. The original does the same, clients accept it, and it keeps the output comparable |
| G7 | P3 | Three small mismatches in the documents | Fixed |
