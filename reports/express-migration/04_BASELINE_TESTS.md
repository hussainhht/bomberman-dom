# 04 · Baseline tests

> **Historical.** Written for Session 1. The first server was removed afterwards; the current
> state is in [Session 2](../session-2-cleanup/11_FINAL_REPORT.md).

The starting branch was clean local `main`, tracking origin/main. No push or
deployment was performed. From the migration branch we ran
`git worktree add --detach ../bb-express-before beb2931b02f8725788c304f4e3fcab5e4c7ea137`.
The shell default was Node 22.19.0 / npm 10.9.3. All recorded runs use the
project pins, Node 24.21.0 and npm 11.16.0.

In the detached checkout, `npm ci` installed 24 packages and audited 25.
See the [original audit](02_DEPENDENCY_AUDIT.md) for both advisories.
[Command results](evidence/before-tests.jsonl) include elapsed time and log tails.
The dependency guard, three strict TypeScript projects, production and Pages
builds and map piece checks passed. Vite warned about chunk size. The production
build including npm hooks took 5,794 ms. All 893 Node tests passed with zero
failed, cancelled, skipped or todo.

## Characterization before source edits

The [additional run](evidence/before-characterization.json) used the original
source and four new test files. Eight tests captured exact HTTP behavior,
WebSocket compatibility, dispatch and retention, seat transfer and isolation.
Five new assertions failed and one timed out. These are separate from the
original 893. They exercise listener retention after a bind error, closing
during a bind, a half-open retired upgrade that stalls close, explicit
orchestrator disposal, terminal socket errors and transport-first shutdown.
The original-to-original [control](evidence/before-differential.json) checked
112 raw HTTP exchanges and 186 WebSocket frames with supplied time and IDs.

## Browser checks

The [original suite log](evidence/before-browsers.jsonl) records each command
and exit. Both engines passed five-context multiplayer. Chromium missed the
brief boarding observation and timed out waiting for the dev replay nickname
field. Firefox observed a visible avatar on another client's boarding boundary.
These checks overlapped other workloads. See [results](10_TEST_RESULTS.md)
for retries and the complete matrix. The independent four-player scenario
passed in [Chromium](evidence/session-before-chromium.json) and
[Firefox](evidence/session-before-firefox.json), including results, replay,
rematch, consecutive publications identical on all peers and zero open rooms
and sockets after disconnect. Local automation cannot establish LAN reachability.
