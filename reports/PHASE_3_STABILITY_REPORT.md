# Bombing Bad Phase 3 stability report

29 November 2026, Bahrain. Baseline `9732008` on `perf/replay-capture`.
Bader owns the performance gate. Hussain's transport and lifecycle review
and Qasim's authority, ordering, and replay review remain pending.

**Replay visual follow-up, 30 November 2026.** The playback acceptance below
covered controls, clock changes, cleanup, and offline playback in the diagnostic
production bundle. The browser checks did not inspect painted arena pixels or
test clipping at short viewport heights. On localhost development, a short
viewport could clip the entire arena while verified frames still advanced.
The first offline open in Vite development also tried to fetch the playback
worker. See the [replay implementation record](../docs/technical/REPLAY.md#live-playback-worker)
and the [visual browser regression](../tests/browser/replay.ts). The replay
checks passed all 16 combinations of development and production builds,
Chrome and Firefox, both maps, and short and five-minute recordings. The
full-length tests accelerated wall scheduling and verified the final
300,000 ms match frame.

## Executive summary

Phase 3 implements monotonic combat scheduling, worker-owned recording and
playback, the Classic Lobby layout fix, and disposal on route exit. Results
render from the final authoritative publication. The current result's Watch
Replay control becomes available when its complete capture is ready. R14
remains unqualified. The [Phase 2 investigation](PERFORMANCE_PHASE_2.md)
and the [Phase 1 investigation](REPLAY_PERFORMANCE_FIX.md) are the historical
reference.

## Baseline and environment

The tree was clean at `9732008`. Its application already included sparse
live scene updates, lossless replay patches, and the dependency guard. The
manifest, lockfile, and installed npm metadata agreed on Rel3c
`d67b47759843bae998599505c12cc1b64350e8e0`. The installed recorder blob
was `d1a77bcf49d07d14fe01d6e403ce22ebc9d6953d`. The version string was
`0.1.0` on both arms. Tests used Node 24.21.0 and npm 11.16.0. Browser
telemetry used headless Chromium 159.0.8154.6, 1280 × 720, independent
Playwright contexts, production bundles, and a real loopback WebSocket
server on a Windows AMD Ryzen 7 5700U laptop with 15.34 GiB RAM.

The preserved pre-edit backend and client bundle reproduced the five-minute
drift and end-of-match freeze. Four players reached tick 18,000 after 438.122
wall seconds, about 41.08 delivered ticks/s. The longest task, 9,530 ms,
began at receipt of `game:end`. The capture had 6,001 roots and 54,560,613
bytes. Browser capture heap sampled 167.03 MiB at its greatest observed
value and 61.34 MiB after result GC. Phase 2's historical sample reached
203.92 MiB and measured an 8,618 ms task. These are different runs with
different sampling schedules.

## Server scheduling and lifecycle

`GameOrchestrator.startMatch` previously advanced one step per callback.
A delayed Windows timer therefore omitted elapsed intervals from the
simulation. The live server now supplies `performance.now()` to a shared
indexed timeline and rotates active rooms through one scheduler. Each
pass allows five fixed steps per room and checks the shared 5 ms work
budget between steps. Work resumes after yielding. At 60 overdue intervals
plus the fractional remainder, the emergency cap retires the oldest
excess wall intervals. Rule ticks and deadlines advance only for executed
steps. The supplied-time tests cover the cap, budget yield, repeated stalls,
input ordering and expiry, delayed bombs, departures, timeout, and disposal.
[Scheduler](../src/server/fixed-step.ts) · [Orchestrator](../src/server/orchestrator.ts) · [Timing contract](../docs/technical/TIMING.md#live-combat-scheduler-implementation) · [Scheduler tests](../tests/server/orchestrator-timing.test.ts)

The server timestamps intentions on receipt, preserves eligible receipt order,
and clears expired movement before draining delayed work. Departures are applied
once ahead of a departing player's input. The deterministic step receives
logical time and normalized input data. It performs the existing fuse, flame,
protection, pickup, and timeout rules. Live `draft-1` retains its deployed
sequence origin of 1 and rounded wire milliseconds. The scheduler runs
60 logical ticks/s, publishes normally every third tick, and delivers required
transitions as their steps execute. It stops and releases the match on its
terminal tick. Finished room expiry uses process time and sends the existing
`room:expired` envelope. [Rules](../src/game/match.ts) · [Publication contract](../docs/technical/MATCH_SYNC.md#approved-network-publication)

The loopback harness ran the same instrumentation on both revisions. It
reports the shared server and peer process's CPU as a percentage of one core.
The deliberate event-loop spin counts toward CPU in the delayed runs.

| Player and room workload | Before ticks/s | Phase 3 ticks/s | Phase 3 observations |
| --- | ---: | ---: | --- |
| Two peers, normal | 45.62 | 59.99 | No publication gap |
| Two peers, five 360 ms stalls | 32.50 | 59.99 | No publication gap |
| Four peers, normal | 46.22 | 59.95 | CPU 7.53% → 10.67%, with more steps delivered |
| Four peers, five 360 ms stalls | 32.57 | 59.98 | 121 catch-up steps, peak debt 23, zero caps, 19.99 updates/s. CPU 36.68% → 36.63%. Event-loop delay p99 375.65 ms. Loopback delivery p95 4.66 ms |
| Two rooms of four, 360 ms stalls | — | About 60 each | No publication gaps or caps |
| Two rooms of four, three 1.6 s stalls | — | 46.50 / 46.51 | Six room cap events, 217 discarded wall intervals in aggregate, peak debt 60, no publication gaps |

A sustainable loopback match should deliver 300 logical seconds within
one wall second of 300. The tolerance is approximately 0.33%. It allows
ordinary timer and socket variation and up to about one second of recoverable
debt near the final step. Sustained host contention can activate the cap and
extend the match. Server buffered-byte observations were sampled on loopback.
Cross-machine latency and browser queue depth are separate qualifications.
[Real WebSocket timing probe](../scripts/perf/server-timing.mjs)

## Recording and playback

`MatchRecorder.stop` exported and canonically imported the entire recording
inside the former browser match-end handler. The application's accepted
publications now go to a module worker owning the headless Rel3c app, patch
actions, checkpoints, hashes, export, and canonical preflight. Main-thread
requests carry the version, match ID, generation, sequence, tick, and match
time. Each ordered start or update receives an admission acknowledgment. A
finalize request gets one completion with an immutable Blob or a failure.
The coordinator clears the timer and detaches handlers on either outcome.
[Capture worker](../src/client/replay/capture-worker.ts) · [Capture protocol](../src/client/replay/capture-protocol.ts) · [Coordinator](../src/client/replay/worker-capture.ts)

The maximum pending queue is 256 unacknowledged publications, including the
baseline and final publication. A gap, limit, backlog, invalid recording, or
worker failure makes that match's replay unavailable. The existing 64 MiB,
100,000 charged slot, and 600-slot checkpoint settings still apply. The
120-second finalization watchdog covers a worker without a terminal response.
Unused live captures are canceled on departure. An accepted final capture can
finish through Leave, rematch admission, disconnect, or expiry. A new match
or root disposal cancels any outstanding predecessor. The latest valid
recording is replaced only by a complete recording for the newer match.
[Replay retention](../src/client/replay/store.ts) · [Capture and worker tests](../tests/client/replay-capture.test.ts)

The playback overlay shows the captured baseline while an inline worker
prepares the controller and keeps Back to Results available. Bundling the
worker with the application allows a fresh offline open to instantiate it.
The worker runs the public controller and verifies each root. The separate
Rel3c view applies verified frames in order. The driver allows one in-flight
request of at most eight roots and one paused reply. Restart immediately
resets the visible baseline. Up to 64 already verified roots can be replayed
from an overlay-local cache. Later restart repeats canonical controller
construction off-thread after disposal of the previous controller.
[Playback worker](../src/client/replay/playback-worker.ts) · [Playback driver](../src/client/replay/worker-player.ts) · [Replay overlay](../src/client/replay/overlay.ts)

The pinned public `createReplay` API synchronously imports the complete wire.
It serializes even a branded, immutable `Recording` through the canonical
import, and a copy transferred across workers loses the brand. The public
history API restores keyframes and can bypass executing intervening roots
when moving its cursor. It was unsuitable as the deterministic forward
player. A public API for an independently validated same-realm recording
and a verified reset operation would need separate Rel3c approval and
equivalence testing. Phase 3 changes no framework file or pin. The inline
worker adds roughly 47 kB gzip to the main bundle compared with the probe
without playback.

## Classic Lobby and route cleanup

The Classic route's container-sized frame was inside an auto-sized flex item.
It collapsed to 3.69 px in Chrome and 0 px in Firefox in the 1280 × 720
baseline probe. Chrome received trusted key events but produced no text input.
Firefox deposited text only after forced focus on the tiny control. The
CSS-only differential restored the frame to 1,208.88 px on both engines and
restored trusted typing. The scoped width rule fixes both Classic screens.
The entry forms use the shared Unicode validator and allow the full approved
visible-character and UTF-8 limits. The regression exercises spaces,
punctuation, 16 non-BMP letters, and an over-limit name. The alternate client's
`src/client/styles.css` was retired during the 2026-11-30 consolidation. The
[browser test](../tests/browser/classic-lobby.ts) now covers the root entry.

Results Leave closes and detaches the old connection, preserves the nickname
and completed recording, and offers an explicit Connect action. Expiry
releases online room access while preserving the results and local playback.
Starts from a different room or outside the current lobby are ignored.
The route exit and input tests reproduced retained scene graphs and a stale
movement stop that recreated a retired input-sequence counter. The app now
releases exited scene and lobby snapshots, cancels retired held-input
refresh, and prevents the results frame loop from reinstalling combat input.
[Session lifecycle](../src/client/session/lifecycle.ts) · [Connection](../src/client/network/connection.ts) · [Client state](../src/client/state.ts) · [Input retirement](../src/client/input/controller.ts)

## Rejected approaches and scope

We rejected variable-duration simulation steps, a wall clock that outruns
simulated gameplay, dropping replay publications to reduce load, replaying
the old capture under a newer match ID, and replacing the DOM renderer.
Phase 3 retains the existing layouts, assets, public Rel3c rendering path,
fixed gameplay duration, and approved basic replay controls. The independent
QA agent identified the stale-start edge before its turn reached the session
usage limit. The coordinating agent implemented and tested that guard and
completed integration. Teammate reviews are still required.

## Integrated results

The four-player tests kept the same four browser contexts and sockets
through two rematches on 15 × 15 Super Meth Lab. A separate full match used
two browsers on 15 × 15 Desert RV. The test used real movement, bomb, and
chat intentions. After 15 logical seconds, the clients paced within their
spawn cells so the matches could reach the real timeout with bomb rain
active. The fresh Phase 2 full run used wider held movement throughout.
The full-duration results therefore describe stability, capture capacity,
and retention under the stated loads. The paired short test uses the
same movement workload for direct rendering comparison.

| Full browser run | Wall seconds | Results after end | Watch Replay enabled after end | Complete roots | Recording bytes |
| --- | ---: | ---: | ---: | ---: | ---: |
| Phase 3 four players, first match | 300.010 | 65 ms | 4.731 s | 6,004 | 23,776,497 |
| Phase 3 four players, rematch 1 | 300.012 | 60 ms | 4.191 s | 6,004 | 23,372,426 |
| Phase 3 four players, rematch 2 | 300.007 | 62 ms | 4.798 s | 6,004 | 24,039,281 |
| Phase 3 two players, Desert RV | 300.002 | 51 ms | 3.565 s | 6,004 | 19,787,868 |

Each match reached tick 18,000. The four-player server executed 54,000
steps across the three rounds, including 957 catch-up steps. It recorded
zero emergency caps and a maximum debt of 13 steps. The two-player server
executed 18,000 steps, including 92 catch-up steps, with zero caps. Some
static checks and separate browser probes overlapped the long runs.

The browser reported zero long tasks of 50 ms or more during the measured
completion and preparation window in these four runs. Worker finalization
took 3.50–4.73 s, of which canonical validation took 3.24–4.38 s and export
0.16–0.25 s. The four-player opens showed the overlay in 0.21–0.27 s and
enabled Play in 5.20–5.74 s, including the offline reopen. The two-player
open took 0.20 s to show the overlay and 4.69 s to enable Play. Early
restart was ready in 0.16–0.33 s. The final replay survived the original
room expiry, played with the browser context offline, and reopened offline.
Back to Results also canceled an in-progress open. The longest recorded
long task in these open or cancellation interactions was 192 ms.

On the same 54,560,613-byte source, the independent Node before probe
measured 13.38 s to open and 15.02 s to restart the Phase 2 player after
timeline reuse. The Phase 3 handler measured 14.08 s to open, including
14.01 s in Rel3c controller construction and preflight. Early cached
restart took 0.024 ms at the handler. These are single CPU-path probes on
the same recording with separate runs and some concurrent host activity.
The browser stays available through cold preparation. The matching-source
probe does not demonstrate a cold CPU speedup. A late restart follows the
same off-thread import path. Both restart paths were exercised by the
verified-prefix regression. [Controller probe](../scripts/perf/replay-open.ts)

The independent offline validator passed all four full recordings. It applied
24,016 roots through Rel3c's trace and hash checks and compared the initial
world plus nine saved publications per recording through the final outcome.
The live acceptance
tests exercised two-player Classic Lobby and four-player fullscreen lobby
on Chrome 158.0.8127.37 and Firefox 157.0 across both maps. They checked
trusted keyboard entry, invalid names, Quick Play, private creation, joining
by code, host controls, assigned characters, chat, movement, countdown,
arena entry, replay controls, Leave, reconnect, and rematch. Selectable
character choice remains an existing product gap. The four-player full
matches observed up to four detonations in one publication. The dedicated
22-second live browser probe observed six destroyed blocks, two pickup
spawns, and one collection. [Offline verifier](../scripts/perf/verify-replay.ts) · [Fullscreen browser tests](../tests/browser/lobby-game.ts)

## Memory and resource measurements

MiB below is sampled V8 used heap in the host's main renderer or dedicated
worker. Sampled peaks may miss transient allocations within one synchronous
worker task. Blob bytes are the retained canonical wire length. This measure
does not assign all Blob backing, embedder, GPU, or overall browser-process
memory to targets. Diagnostic GC runs after results, replay disposal, and
Leave. The production app calls no forced GC.

| Four-player round | Main sampled peak | Capture Worker sampled peak | Playback Worker sampled peak | After results GC | After replay disposal and GC | Capture queue high-water |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| First match | 35.00 | 70.71 | 54.24 | 8.69 | 9.03 | 6 |
| Rematch 1 | 32.72 | 65.66 | 37.31 | 9.18 | 9.28 | 6 |
| Rematch 2 | 36.09 | 63.63 | 57.45 | 9.24 | 9.26 | 12 |

The host began at 2.43 MiB after entry GC and ended at 5.67 MiB after
Leave. One newest 24,039,281-byte recording remained intentionally retained.
The previous complete recording survived rematch start and was superseded
after the next validated recording. No workers remained after each replay
disposal. The two-player run sampled a 32.05 MiB main peak and 64.93 MiB
capture Worker peak, with 8.77 MiB main heap after replay disposal and
5.37 MiB after Leave. Its queue high-water was seven.

In the four-player run, CDP document count stayed at one. After replay
disposal, CDP reported 2,110, 2,110, and 2,084 nodes with 49 JS event
listeners. The final entry screen had 96 nodes, 39 listeners, zero wrapped
timeouts or intervals and two outstanding frame callbacks, with the live
root and instrumentation still mounted. The browser's replay view,
playback driver, capture worker, and old room resources had been disposed.
The server heap sampled 12.27 MiB after the initial diagnostic GC,
19.97 MiB at its sampled peak and 11.89 MiB after Leave and diagnostic GC.
The final server sample showed zero rooms, active matches, debt, and sockets.
The snapshots and route regressions verify the specific resource lifetime
fixes. They cannot establish a leak-free plateau for arbitrary longer
sessions. CDP listener totals do not directly enumerate Rel3c subscriptions.
[Lifecycle harness](../scripts/perf/phase3-lifecycle.mjs) · [Browser resource probe](../scripts/perf/chromium-resources.mjs)

## Rendering regression check

The repeated 35-second before/after ran the same four-client game workload and
map with recording enabled and tracing off. It used the saved pre-edit server
for the before arm. The after arm received 707 publications by the last host
sample, up from 490, as the faster server delivered more logical play in the
same wall time. Both arms observed the same detonation and destruction
counts over the sampled opening. [Browser performance harness](../scripts/perf/browser.mjs)

| Four-client repeated pair | Before | Phase 3 |
| --- | ---: | ---: |
| Average FPS | 58.06 | 58.17 |
| Median / p95 / p99 interval | 16.7 / 17.0 / 17.4 ms | 16.7 / 17.1 / 17.5 ms |
| 1% low FPS | 14.14 | 14.77 |
| Frames over 25 ms | 18 | 16 |
| Estimated missed 60 Hz intervals | 68 | 64 |

The first pair had a cadence change during the before arm. Its overall
averages were 35.73 and 58.03 FPS. The full lifecycle runs also had a 33.3 ms
median, which an empty renderer reproduced. The repeated pair had a shared
16.7 ms median and supports a like-for-like comparison on this host.
It showed similar rendering performance, with measured gaps in both arms.
Headless callback intervals estimate missed refreshes against 60 Hz.
They cannot count physical presentation. R14 remains FAIL.

## Test results and acceptance

`npm run check`, all 752 `npm test` cases, the standard production
build, `git diff --check`, and the changed Markdown link checks passed.
Focused tests cover receipt and expiry under catch-up, bombs and simultaneous
transitions, teardown and timeout, worker queue overflow, terminal
completeness, generations, recorder limits, watchdog failure, playback
verification and restart, incompatible/corrupt imports, stale starts, and
held-input retirement. Vite reports a chunk-size advisory for the main
bundle with the inline replay worker.

| Acceptance criterion | Status | Evidence or remaining limit |
| --- | --- | --- |
| Fixed 60 Hz, ordinary wall time, logical deadlines | PASS | All four full matches reached 18,000 steps within 13 ms of 300 s. |
| Approved catch-up, fairness, and overload limits | PASS | Supplied-clock scheduler tests and real two-room delayed/overload probes. |
| Input ordering, expiry, no duplicated or skipped logical steps | PASS | Mock-clock and real-socket timing regressions plus contiguous browser captures. |
| Correct outcomes, bombs, destruction, and pickups | PASS | Timeout and departure tests, real browser combat transitions, and offline outcome comparison. |
| Results ready independently of finalization | PASS | Results appeared in 51–65 ms, with no measured completion long task in four full runs. |
| Capture queue, completeness, and failure | PASS | Bounded queue, equal-time roots, compatible capture, stale/failed worker tests, independent replay verification. |
| Rematch, Leave, disconnect, and expiry cleanup | PASS | Same-session rematches, short real-browser Leave/reconnect, stale capture and disconnect tests, live expiry and final zero room count. |
| Playback controls, cancellation, and offline reproduction | PASS | Real browser Play, Pause, Restart, Back, cancellation during open, offline reopen, and hash-verified playback. |
| Near-one-second cold preparation on full recordings | FAIL | Same-wire cold preparation remains 14.08 s in the Node probe. Browser Play readiness was 4.69–5.74 s. The visible overlay and early restart meet the responsiveness target. |
| Classic root cause, admission, and existing lobby flows | PASS | Chrome and Firefox native interaction, both maps, two-player Classic and four-player fullscreen coverage. |
| Selectable character chooser | UNVERIFIED | The documented chooser is absent. Distinct assigned characters were verified. |
| Confirmed resource fixes and three consecutive full four-player matches | PASS | Three real same-session matches, explicit diagnostic GC and worker/scheduler disposal. |
| Whole-browser/native memory, direct subscription counts, and cross-machine qualification | UNVERIFIED | Sampled host/Worker V8 and server resources only, on one machine. |
| Automated regressions, TypeScript, and build | PASS | 752 tests, strict checks, and production Vite build. |
| Rendering regression check under the paired workload | PASS | 58.06 → 58.17 FPS, p99 17.4 → 17.5 ms under the matched cadence. |
| Official sustained 60 FPS with no frame drops (R14) | FAIL | Sustained 60 FPS and zero missed refreshes were not measured. Physical presentation and cross-machine qualification remain unverified. |

## Phase 2 comparison

| Phase 2 problem | Phase 3 outcome |
| --- | --- |
| Five-minute logical match took 433.262 wall seconds, then 438.122 in the fresh baseline | Three same-session four-player rounds took 300.007–300.012 s. The two-player match took 300.002 s. |
| Main-thread finalization stalled for 8,618 ms, then 9,530 ms in the fresh baseline | Results appeared within 65 ms. The four full runs measured no completion long task. Watch Replay became available in 3.565–4.798 s. |
| Cold open and restart rebuilt the replay controller synchronously | The overlay appeared within 0.27 s in the measured full-match opens. Early restart was ready within 0.33 s. Cold import still takes several seconds on the measured recordings. |
| Classic nickname edits failed in Chrome and the layout collapsed in Firefox | Scoped CSS restored a usable entry frame. Both engines passed the Classic admission, gameplay, and results flow. |
| Full-match main heap sampled as high as 203.92 MiB and repeated full matches were unqualified | Main heap peaked at 36.09 MiB across three full four-player rounds. Capture and playback Workers were measured separately and released. Different full-run movement workloads and wire sizes apply. |
| R14 failed at 57.63 FPS with missed refresh intervals | The repeated pair measured 58.06 → 58.17 FPS and 68 → 64 estimated missed intervals. R14 still fails. |

## Reproduce

Select Node 24.21.0 and npm 11.16.0. Use an independent Playwright install
and set `BROWSER_AUTOMATION_MODULE` to its absolute module path and
`PERF_BROWSER_EXECUTABLE` to the Chromium executable. Create the baseline
bundle with the same label from a checkout at `9732008`. Preserve that
checkout's server source and perf serve script for the before arm.

```powershell
npm run check
npm test
npm run build
git diff --check

$env:PERF_EXPOSE = '1'
node scripts/perf/build.mjs phase3-integrated
$env:PERF_TRACK_TIMERS = '1'
node scripts/perf/phase3-lifecycle.mjs phase3-integrated 4 3
Remove-Item Env:PERF_TRACK_TIMERS
$env:PERF_MAP = 'desert_rv'
$env:PERF_EXPIRY = '0'
node scripts/perf/phase3-lifecycle.mjs phase3-integrated 2 1
Remove-Item Env:PERF_MAP, Env:PERF_EXPIRY

1..3 | ForEach-Object {
  node --import tsx scripts/perf/verify-replay.ts "test-results/replay/phase3-integrated-4-lifecycle/round-$_"
}
node --import tsx scripts/perf/verify-replay.ts test-results/replay/phase3-integrated-2-lifecycle/round-1

node --import tsx scripts/perf/server-timing.mjs 6 0 4
node --import tsx scripts/perf/server-timing.mjs 6 360 4
node --import tsx scripts/perf/server-timing.mjs 6 0 2
node --import tsx scripts/perf/server-timing.mjs 6 360 2
node --import tsx scripts/perf/server-timing.mjs 6 360 4 2
node --import tsx scripts/perf/server-timing.mjs 8.1 1600 4 2
```

For the server before arm, set `PERF_SERVER_SOURCE` to the preserved
`src` directory and run the first four timing commands again. For the
browser before arm, set `PERF_SERVER_SCRIPT` to the preserved
`scripts/perf/serve.ts`, serve the baseline bundle, and use the same
unprofiled settings and workload as the after arm. Remove the override
for the after arm.

```powershell
# In the baseline checkout, before editing its source
$env:PERF_EXPOSE = '1'
node scripts/perf/build.mjs phase2-phase3-baseline

# Fresh full baseline in the Phase 3 harness checkout, with the archived server
$env:PERF_PROFILE = '0'
$env:PERF_MAP = 'super_meth_lab'
$env:PERF_UNTIL_END = '1'
$env:PERF_HELD = '1'
$env:PERF_EXPORT = '1'
$env:PERF_REPLAY_UI = '1'
node scripts/perf/suite.mjs phase2-phase3-baseline:4:600
Remove-Item Env:PERF_UNTIL_END, Env:PERF_HELD, Env:PERF_EXPORT, Env:PERF_REPLAY_UI

$env:PERF_PROFILE = '0'
$env:PERF_MAP = 'super_meth_lab'
node scripts/perf/suite.mjs phase2-phase3-baseline:4:35
# Clear PERF_SERVER_SCRIPT before the following commands
node scripts/perf/suite.mjs phase3-integrated:4:35
$env:PERF_WORKLOAD = 'pickup'
node scripts/perf/suite.mjs phase3-integrated:4:22
Remove-Item Env:PERF_WORKLOAD

node --expose-gc --import tsx scripts/perf/replay-open.ts test-results/replay/phase2-phase3-baseline-4-600 1 --worker
```

For browser flows, serve the built frontend with `npm start` and set
`BROWSER_TEST_ORIGIN` accordingly. The Classic probe accepts
`CHROME_EXECUTABLE` and `FIREFOX_EXECUTABLE`. The fullscreen test can also
use the included Playwright adapter through `BROWSER_AUTOMATION_MODULE`.

```powershell
npm run test:browser:classic
npm run test:browser:classic -- --browser=firefox --map=super_meth_lab
npm run test:browser:lobby -- --map=desert_rv
npm run test:browser:lobby -- --browser=firefox --map=super_meth_lab
```

## Evidence and changed files

Evidence and saved builds are under the ignored `test-results/replay/`
tree. The fresh before arm is `phase2-phase3-baseline-4-600`. The
same-session runs are `phase3-integrated-4-lifecycle` and
`phase3-integrated-2-lifecycle`. The lifecycle summaries contain outcomes,
UI interaction timings, and frame intervals. `resources.json` has the
per-stage browser, worker, and server samples. Each round subdirectory has
the captured wire, authoritative checkpoints, and offline verification.
The standalone server samples use `phase3-scheduler-*.json`. The Classic
differential uses `phase3-classic-phase2-final*`. Browser tests wrote
`phase3-classic-lobby-*.log` and `phase3-lobby-game-*.log`. The package
checks wrote `phase3-check.log`, `phase3-tests.log`, and `phase3-build.log`.
The paired comparison directories are `phase2-phase3-baseline-4-35*`
and `phase3-integrated-4-35*`. The steadier pair used `PERF_RUN_LABEL=repeat`.
The pickup check wrote `phase3-integrated-4-22`. The two controller probes
wrote `phase3-replay-cpu-before.jsonl` and `phase3-replay-cpu-after.jsonl`.

| Area | Files |
| --- | --- |
| Scheduling and rules | `src/server/fixed-step.ts`, `orchestrator.ts`, `matches.ts`, `movement-match.ts`, `src/game/match.ts` |
| Capture and playback | `src/client/replay/capture*`, `worker-capture.ts`, `recorder.ts`, `store.ts`, `types.ts`, `playback*`, `worker-player.ts`, `overlay.ts`, `view.ts`, and the replay integration in the arena and app |
| Lobby and disposal | `src/client/screens/classic-lobby.ts`, `entry.ts`, `arena.ts`, `styles.css`, `app.ts`, `state.ts`, `session/lifecycle.ts`, `network/connection.ts`, `input/controller.ts`, `testing/same-keyboard.ts` |
| Tests and evidence tooling | `tests/server/orchestrator*.test.ts`, browser and client regression tests, `scripts/perf/` |
| Documentation | README, timing and replay contracts, this report |
