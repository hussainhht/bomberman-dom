# Express migration checkpoints

Resume here after an interruption. Order follows the accepted part of
[Review 1](opus/01_ARCHITECTURE_REVIEW.md).

- [x] Clean main at beb2931b02f8725788c304f4e3fcab5e4c7ea137, create refactor/express-backend-migration and detached ../bb-express-before.
- [x] Verify local toolchain Node 24.21.0, npm 11.16.0, independent Playwright and both browser engines.
- [x] Freeze original tests, HTTP and live characterization, benchmark and browser evidence. Review 1 (proceed, with conditions).
- [ ] `ws` 8.23.4, then Vite 8.3.7, one commit each (AR-03, AR-04).
- [ ] Rejected-upgrade crash and lifecycle fixes on the native server (AR-01, AR-08).
- [ ] Express 5.3.0 at the HTTP boundary (AR-02, AR-14). Review 2.
- [ ] Split transport and historical adapter out of the live import graph (AR-11). Extended differential (AR-06).
- [ ] Extract realtime parts that own state (AR-05, AR-07, AR-12). Review 3.
- [ ] Interleaved load with frontend traffic, sustained run, both browser engines, isolated npm ci (AR-09, AR-10). Review 4.
- [ ] Resolve findings, technical docs, rollback and evidence. Review 5 and verdict.
- [ ] Beyond this host: independent LAN machines and physical-display rendering stay unverified.

Lead change: the first session ran under a Codex lead and stopped after Review 1.
A Claude Opus 5.6 session continued as lead and implementer from commit `b0debef`.
Reviews 2 to 5 run in separate Opus 5.6 threads without the lead's conversation.
