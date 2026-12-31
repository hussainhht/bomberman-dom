# Findings tracker

> **Historical.** Written for Session 1. The first server was removed afterwards; the current
> state is in [Session 2](../../session-2-cleanup/11_FINAL_REPORT.md).

Every finding from the independent reviews: the required ones by Opus 5.6 and an extra one
by Gemini Neon. "Fixed" means the lead changed it
and saw the check pass. "Confirmed" means a later reviewer checked it again.

## Review 1 · architecture, `b0debef`

| ID | Severity | Finding | Fix | Status |
| --- | --- | --- | --- | --- |
| AR-01 | P1 | A refused upgrade can crash the server | `adb6a90` | Confirmed by Review 2 |
| AR-02 | P2 | Addresses Express cannot parse skip it; its errors are HTML | `bc84138` | Confirmed by Review 2 |
| AR-03 | P1 | `ws` queues replies without limit | `fb0a2a6` | Confirmed by Review 2 |
| AR-04 | P2 | Separate dependency commits, recorded approval | `fb0a2a6`, `0693bf5`, `bc84138`, `f6b16b7` | Commits confirmed. Docs updated. The project owner accepted the pins on 2026-12-31 |
| AR-05 | P2 | Extract only parts that own their state | `6c1a4bc` | Confirmed by Review 3, except one commit per part (RT-05) |
| AR-06 | P2 | Comparison missed the code to be moved | `1c8d25c` | Confirmed by Review 3, with the gaps in RT-02 and RT-03 |
| AR-07 | P2 | Socket error must keep the seat hold and 1009 | `adb6a90` | Confirmed by Reviews 2 and 3 |
| AR-08 | P2 | Startup and shutdown leave work behind | `adb6a90`, `e921753` | Mostly confirmed by Review 2; the rest was EX-01 |
| AR-09 | P2 | Load tests never load the page | `71c6530`, `c62f34a`, `ebf52e8` | Measured, see [07](../07_PERFORMANCE_COMPARISON.md) |
| AR-10 | P2 | Baseline numbers are contaminated | `71c6530`, `ebf52e8` | Limits fixed in advance, runs repeated on a quieter machine with a control, see [07](../07_PERFORMANCE_COMPARISON.md) |
| AR-11 | P2 | Older code in the running import graph | `6ee577b` | Confirmed by Review 3 |
| AR-12 | P2 | Extraction can blind the timing script | `6c1a4bc`, `71c6530` | Confirmed by Review 3. The count check came in `71c6530` |
| AR-13 | P3 | Express is not technically needed | Documented | Accepted: it was requested |
| AR-14 | P3 | Express defaults would change replies | `bc84138` | Confirmed by Review 2 |
| AR-15 | P3 | Three baseline quirks | Documented | Kept on purpose, follow-up |

## Review 2 · Express, `bc84138`

| ID | Severity | Finding | Fix | Status |
| --- | --- | --- | --- | --- |
| EX-01 | P2 | A peer that never reads can hold shutdown open | `e921753` | Fixed. Test fails without the fix. Confirmed by Review 4 |
| EX-02 | P2 | Docs name the old `ws` and Vite | `f6b16b7` | Fixed, see AR-04 |
| EX-03 | P3 | Unresponsive oversized sender stays 30 s | `e921753` | Fixed. Test fails without the fix. Confirmed by Review 4 |
| EX-04 | P3 | Two error paths | `e921753` | Fixed: one path |
| EX-05 | P3 | Untested shutdown and `NODE_ENV` claims | `e921753` | Fixed. Tests fail with each fault put back. Confirmed by Review 4 |
| EX-06 | P3 | Two undeclared harmless differences | [06](../06_DIFFERENTIAL_TESTING.md) | Documented |
| EX-07 | P3 | DEP0170 warning | None | Accepted: one line per process, same reply |

## Review 3 · real-time, `6c1a4bc`

| ID | Severity | Finding | Fix | Status |
| --- | --- | --- | --- | --- |
| RT-01 | P2 | A connection that closes during a send in seat resume can crash the server; the original has the same weakness after a bomb answer | `a1b51b4` | Both fixed. Tests fail without the fixes. Confirmed by Review 4 |
| RT-02 | P2 | No test notices if Resume stops waking the match | `a1b51b4` | Fixed. Test fails without the call. Confirmed by Review 4 |
| RT-03 | P3 | Three more faults pass every check | `a1b51b4` | Fixed. Each test fails with its fault. Confirmed by Review 4 |
| RT-04 | P3 | Same as EX-03 | `e921753` | Confirmed by Review 3, 14.2 s again |
| RT-05 | P3 | The extraction is one commit | None | Accepted, as the reviewer advises |
| RT-06 | P3 | State in the two match classes can be written from outside | None | Accepted: only the orchestrator holds them, it only reads, and getters would add more code than they protect |

## Extra review · whole branch, `a1b51b4`, by Gemini Neon

Reading only. The lead ran the two code findings.

| ID | Severity | Finding | Fix | Status |
| --- | --- | --- | --- | --- |
| GN-01 | P2 | Closing while a start is failing can end the process | `c35bb57` | Fixed. Happens only without a host, because Node 24 drops a pending lookup; `main.ts` always gives one. Test fails without the fix. Confirmed by Review 4 |
| GN-02 | P2 | RT-01's fix missed one more read after a send | `c35bb57` | Fixed. Test fails without the fix. Confirmed by Review 4 |
| GN-03 | P2 | Rollback guide would undo the security updates | `c35bb57` | Fixed: it now keeps them |
| GN-04 | P2 | `lobby-movement.ts` called unchanged | `c35bb57` | Fixed |
| GN-05 | P2 | Links to report 13 before it exists | Report 13 | Fixed |
| GN-06 | P2 | Wrong or vague commit references | `c35bb57` | Fixed |
| GN-07 | P3 | Dependency diagram misses two arrows | `c35bb57` | Fixed |
| GN-08 | P3 | README test count | `c35bb57` | Fixed |
| GN-09 | P3 | `ws` defaults wording, soak argument | `c35bb57` | Fixed |

The reviewer's shorter alternative for EX-07 would not cover `//a@[::1/#`, which starts
with a slash and still cannot be parsed. The general last callback stays.

## Review 4 · testing and performance, `871c558`

| ID | Severity | Finding | Fix | Status |
| --- | --- | --- | --- | --- |
| TP-01 | P2 | No test notices if closed connections are kept | `049510a` | Fixed. A test for each of the two places, and the stability run now notices both |
| TP-02 | P2 | Unfavourable results are left out of 07 and 13 | `4d8c240` | Fixed: 1 and 2 players, unchanged page, side-by-side memory and Firefox added |
| TP-03 | P2 | More CPU at 25 players is real, and was softened | `4d8c240` | Fixed: said first in 07 and in its own row in 13 |
| TP-04 | P2 | 935 of 935 was not measured with `npm test` | `4d8c240` | Fixed: plain `npm test` passed 4 of 4 times, 940 tests, about 20 s. The original 3 of 3 |
| TP-05 | P3 | The stability run does less than 08 says | `049510a` | Fixed: new script with a whole match, 20 other connections a second and a memory limit; run again |
| TP-06 | P3 | Three sentences in 07 do not match the data | `4d8c240` | Fixed |
| TP-07 | P3 | Closing a refused upgrade is not tested | `049510a` | Fixed. Test fails without that line |
| TP-08 | P3 | Two places still act after sending | `049510a` | Both fixed. Tests fail without the fixes. Review 5 found a third, FA-03 |
| TP-09 | P3 | Some claims in 10 have no data | `4d8c240` | Fixed: missing runs and the pong script added, counts corrected, the rest marked as not kept |
| TP-10 | P3 | The load comparison always ends as failed | `4d8c240` | Documented next to the command |
| TP-11 | P3 | Limits of the server comparison not written down | `049510a` | Fixed: list in 06, commits in the output |

The reviewer also changed the content type of `.mp3` files and no test noticed. One does now.
Review 5 checked all eleven again and confirmed them.

## Review 5 · final audit, `b932169`, then `db511ef`

Verdict: [approved with minor issues](07_FINAL_VERDICT.md). No P0 or P1.

| ID | Severity | Finding | Fix | Status |
| --- | --- | --- | --- | --- |
| FA-01 | P2 | Two tabs could share one player; the original has it too | `b932169` | Fixed. Test fails without the fix. Confirmed by Review 5 |
| FA-02 | P3 | An empty rematch room could stay open; the original has it too | `b932169` | Fixed. Test fails without the fix. Confirmed by Review 5 |
| FA-03 | P3 | A third place acts after sending | `abadb69` | Fixed. Test fails without the fix. Confirmed by Review 5 |
| FA-04 | P3 | A personal folder path in the report of Review 3 | `db511ef` | Removed from the file. The text stays in the local history, in `a1b51b4`. Confirmed by Review 5 |
| FA-05 | P3 | The owner note blurs what "Proposed" means | `abadb69` | Fixed. Confirmed by Review 5 |
| FA-06 | P3 | Two reports give different line counts | `db511ef` | Fixed: "about 1,200" in both. Confirmed by Review 5 |
| FA-07 | P3 | The Vite proxy test can still hang if its server starts slowly | `032bba8` | Fixed as the reviewer suggested. With an 11 s delay it now fails and ends, exit 1. Not reviewed again |
| FA-08 | P3 | One sentence each in 10 and 13 is not exact | The commit with this row | Fixed. Not reviewed again |

The reviewer wrote that FA-07 and FA-08 need no further round: they concern a test and wording.
The lead also fixed `movement-sync`, which had failed once in the reviewer's run (`032bba8`). Nobody has reviewed that test
change. The last change to the server is
`abadb69`, and the verdict covers it.
