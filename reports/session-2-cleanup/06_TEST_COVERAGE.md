# 06 · Tests

**943 tests became 680. The 320 that went tested the removed server; what they protected in the
live game is covered by 42 new tests against the live server and by tests that already existed.**

| Category | Before | Removed | Migrated | Added | After |
| --- | ---: | ---: | ---: | ---: | ---: |
| Server | 353 | 228 | 42 | 15 | 182 |
| Client | 325 | 15 | 0 | 0 | 310 |
| Message contracts | 135 | 64 | 0 | 0 | 71 |
| Game rules | 126 | 13 | 0 | 0 | 113 |
| Dependencies, start guard | 4 | 0 | 0 | 0 | 4 |
| **Total** | **943** | **320** | **42** | **15** | **680** |
| Test files | 113 | 26 | 4 | 1 | 92 |

- **Removed:** 311 tests in 26 deleted files, and 9 cases in files that stay (old message shapes,
  the old snapshot type, two session methods nobody called).
- **Migrated:** new tests against the live server for behaviour only the old tests proved.
- **Added:** five for the [rules that were carried over](03_MIGRATED_FUNCTIONALITY.md), six for the
  architecture, and four for what the
  [independent reviews](09_OPUS_REVIEW.md) found.

## Was anything lost?

The [mapping](evidence/test-mapping.md) goes through the removed server tests one by one, 187 rows (a
loop of similar cases is one row):

| Result | Rows | Meaning |
| --- | ---: | --- |
| Migrated | 124 | A new test against the live server proves it |
| Covered | 40 | A live test already proved it |
| Retired | 23 | Changed by a later decision, or internal to the removed code |

Five behaviours in those rows differ in the live game. They are listed in
[03](03_MIGRATED_FUNCTIONALITY.md) and marked "not implemented" in the documents.

The removed contract and client tests checked only the removed messages. The checks of chat
text, host requests, lobby movement, map vote and character choice stay. The map tests became
cases in `match.test.ts`.

**Each new test was seen failing.** The server was broken on purpose, one rule at a time: more than
100 variants for the 42 migrated tests, 7 for the carried-over rules and 8 for the architecture. Two tests
that first missed a variant were strengthened.

## Known weak spots

- The lobby and countdown tests use short real timers. A very slow machine could upset them.
- Browser suites depend on timing more than the rest; see the [final report](11_FINAL_REPORT.md).
