# Express migration checkpoints

> **Historical.** Written for Session 1. The first server was removed afterwards; the current
> state is in [Session 2](../session-2-cleanup/11_FINAL_REPORT.md).

Resume here after an interruption. Order follows the accepted part of
[Review 1](opus/01_ARCHITECTURE_REVIEW.md).

- [x] Clean main at beb2931b02f8725788c304f4e3fcab5e4c7ea137, create refactor/express-backend-migration and detached ../bb-express-before.
- [x] Verify local toolchain Node 24.21.0, npm 11.16.0, independent Playwright and both browser engines.
- [x] Freeze original tests, HTTP and live characterization, benchmark and browser evidence. Review 1 (proceed, with conditions).
- [x] `ws` 8.23.4, then Vite 8.3.7, one commit each (AR-03, AR-04).
- [x] Rejected-upgrade crash and lifecycle fixes on the native server (AR-01, AR-08).
- [x] Express 5.3.0 at the HTTP boundary (AR-02, AR-14). Review 2 (pass; findings fixed in `e921753`).
- [x] Split transport and historical adapter out of the live import graph (AR-11). Extended differential (AR-06).
- [x] Extract realtime parts that own state (AR-05, AR-07, AR-12), in one commit instead of one each.
- [x] Review 3 on that extraction (pass; findings fixed).
- [x] Clean `npm ci`, checks, both builds, map pieces and 929 tests in a fresh checkout (`f6b16b7`), again with 940 tests and `npm start` at `4d8c240`. Plain `npm test` on the final code: 943 of 943, three times.
- [x] Browser suites in both engines on the migrated build, with fair retries on the original.
- [x] Alternating and side-by-side load with frontend traffic, timing probe, 15-minute run, build time (AR-09, AR-10).
- [x] Rollback tried from `ebf52e8`: same files as `adb6a90`, clean install, checks, build and start.
- [x] Review 4 (pass with conditions; all eleven findings handled in `049510a` and the commit after it).
- [x] Review 5 and verdict: approved with minor issues. All eight findings handled (`b932169`, `abadb69`, `032bba8` and the reports).
- [ ] Beyond this host: independent LAN machines and physical-display rendering stay unverified.

Lead change: the first session ran under a Codex lead and stopped after Review 1.
A Claude Opus 5.6 session continued as lead and implementer from commit `b0debef`.
Reviews 2 to 5 run in separate Opus 5.6 threads without the lead's conversation.
