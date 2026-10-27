# Preparation script corrections — F1/F2/F3 re-review

Prepared 2026-10-16 in `/private/tmp/bombing-bad-fonts-2e92372` only. Independent
input review is `/private/tmp/bombing-bad-font-review/REVIEW.md`; it and its
fault-injection evidence remain read-only. Current font/CSS assets had no blocker.
This correction changes tooling behavior, not fonts, visual design or acceptance.

## Changes

- **F1:** `prepare.py` checks actual FontTools/Brotli versions against the reviewed
  tool record before staging/destination writes, then validates preserved source
  inputs. It regenerates only in a temporary directory and matches all four font
  byte counts/hashes and the total against the reviewed runtime expectations.
  Default operation verifies only. Optional `--output-dir NEW_EXTERNAL_DIRECTORY`
  exports verified results, their actual-tool report and an unchanged copy of the
  expected manifest. It never overwrites the reviewed fonts, notices or manifest.
- **F2:** `fetch-upstream.py` requires the complete reviewed source expectation
  manifest, downloads and verifies the pinned DSEG archive before opening it, then
  stages all 13 required originals. The full staged path/hash/byte set must pass
  before any optional export to a new external directory. Default operation
  verifies only. No bootstrap or implicit expectation replacement remains.
- **F3:** `verify.py` requires matching sampled glyph IDs/clusters at every weight,
  exact positions at required weights 400/600, and at most one font-unit difference
  only at intermediate 500. These checks use explicit exceptions, not `assert`.
  Default operation writes no report; `--report NEW_PATH` creates a new report
  exclusively and refuses existing paths. Old preparation evidence is preserved.

`preparation_common.py` holds the exact reviewed manifest SHA-256 pins, file
validation and fresh-directory publication checks. Missing, incomplete or altered
expectations fail before preparation/fetch work. A deliberate new asset version
requires an explicit independent review of both replacement manifests and their
new pins; these scripts provide no automatic update/approval mode. Existing
output directories and paths within the reviewed worktree are not export targets.

## Actual checks and commands

Used Python 3.13.5, FontTools 4.61.1, Brotli 1.2.0, HarfBuzz 11.4.5. No application
package or toolchain changes. The focused runner uses disposable copies and
executes all recipe subprocesses with Python `-O -B`; checks therefore remain
active with assertions disabled and local bytecode files are not generated.

A pinned official DSEG archive was fetched into a temporary fixture, independently
checked against SHA-256
`a6c2f43520971ca8067262e78d49025e605f749bf716ec5394bad9a0ee1c238c`.
The regression command run from the isolated worktree was:

```sh
/private/tmp/bombing-bad-font-tools-2e92372/bin/python -B assets/source/fonts/regression_checks.py --archive /private/tmp/bombing-bad-font-dseg-v046-hardening.zip --evidence /private/tmp/bombing-bad-font-hardening-regressions
```

[All 18 cases passed](regression-results.json); each has its own `.log` alongside
this file. Positive preparation ran the real FontTools conversion and reproduced
all four expected WOFF2 hashes and **505,468 font bytes**. Fault cases are:

| Case | Enforced result |
| --- | --- |
| Wrong FontTools / wrong Brotli | Fail before temporary staging is entered; no destination output |
| Regenerated Black Ops bytes changed | Fail against reviewed expected hash; expectations and runtime remain unchanged |
| Runtime expectation manifest altered/incomplete | Fail closed rather than rebaseline hashes |
| Fetch manifest missing / incomplete | Fail before network callback; originals remain unchanged |
| Bad DSEG archive | Fail before ZIP-open callback is entered |
| Valid staged fixture fetch | All 13 pinned inputs and manifest export correctly |
| Late download failure / corrupted final Google Fonts input | Fail with no exported directory and no reviewed-original changes |
| Missing archive member | Fail after staging only; no published source directory |
| Genuine verifier | Eight artifact/table checks and 24 shaping samples pass |
| Injected one-unit 400 / one-unit 600 positioning drift | Both fail explicitly |
| Injected one-unit 500 positioning drift | Passes within documented intermediate tolerance |
| Injected two-unit 500 drift / changed 500 glyph ID | Both fail explicitly |

Download fault cases use the real pinned archive and preserved official original
bytes through a controlled fetch callback, avoiding unnecessary network repetition.
Wrong-tool and bad-archive tests put sentinel callbacks at staging/ZIP opening,
proving those operations were not reached. Each case compares the full protected
set before/after in its own copy; failed cases also require no exported output.
The live reviewed bundle is compared before/after the whole regression run.

A separate real network fetch ran with the hardened script in a disposable copy:

```sh
cd /private/tmp/bombing-bad-font-hardening-real
/private/tmp/bombing-bad-font-tools-2e92372/bin/python -B -O assets/source/fonts/fetch-upstream.py --output-dir /private/tmp/bombing-bad-font-hardening-refetched
/private/tmp/bombing-bad-font-tools-2e92372/bin/python -B -O assets/source/fonts/verify.py --report /private/tmp/bombing-bad-font-hardening-verified.json
```

The real fetch returned `PASS`, with 13 verified originals and the pinned archive
hash. [Refetched-set evidence](real-fetch-summary.json) compares all downloaded
files, manifest and byte counts with the original expectations. The
[hardened positive verifier report](hardened-positive-verification.json) records
exact endpoint enforcement and the expected existing one-unit 500 cases.

## Preservation proof and handoff

[preservation-before.json](preservation-before.json) and
[preservation-after.json](preservation-after.json) match for all 25 protected files:
all four runtime fonts, CSS, four runtime notices, thirteen original source/font/
license/metadata files, both reviewed manifests and the standalone specimen.
[Preservation summary](preservation-summary.json) records zero differences.
The reviewed manifest hashes remain:

- Upstream: `fbb34ca7be7636597bb1f6583d54b11c64dfb62d0329e8346a87941afd59f2fb`
- Runtime: `15c513d10c7654214df28b2ccb6f4c70c4e84ae5384d387ff1d7a93ed9082495`

The specimen server and assets stayed stable for the separate concurrent browser
review. No application code, primary/Firefox worktree files, dependencies, source
font design, CSS roles, commit, push, integration or team-acceptance change.
New scripts/evidence and FONT_ASSETS.md links/syntax/whitespace were checked.

Re-review `prepare.py`, `fetch-upstream.py`, `verify.py` and their small shared
helper against F1/F2/F3; inspect the regression harness/fault logs and preservation
records. The recipe output/export behavior is intentionally verification-first.
Browser/specimen outcomes belong to the concurrent browser reviewer. Native
input/IME, actual game fallback/HUD/layout, zoom/DPR, hazards, live/replay and
four-player performance remain separate integrated checks.
