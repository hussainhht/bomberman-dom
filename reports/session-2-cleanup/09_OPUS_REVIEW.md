# 09 · Independent reviews

Two reviewers worked separately from the author and from each other, each in its own checkout of `0888ee0`.

| Reviewer | Verdict |
| --- | --- |
| Claude Opus 5.6 (`claude-opus-5-6`) | **APPROVED WITH MINOR ISSUES**, no P0 or P1 |
| Gemini Neon (`gemini-4-neon`) | @@GEMINI@@ |

@@FOLLOWUP@@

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

## Gemini Neon

@@GEMINIBODY@@
