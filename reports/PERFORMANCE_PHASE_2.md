# Bombing Bad: Phase 2 performance investigation

29 November 2026, Bahrain. Application branch `perf/replay-capture`. Bader owns
the performance gate. Hussain reviews transport and lifecycle, and Qasim reviews
authority, order and replay equivalence. Those reviews are pending.

**R14 remains FAIL.** The final unprofiled four-client Chrome-engine run rose
from 44.62 to 57.63 FPS with recording enabled. It still had 83 estimated missed
refresh intervals, a 33.4 ms p99 interval and a 16.57 FPS 1% low. The simulation
clock still loses wall time on this host. The full match and verification
results are recorded below.

## What was running

The pre-Phase-2 working tree already contained the exact Git pin and stale-install
guard, lossless local capture, and sparse scene actions from the
[Phase 1 report](REPLAY_PERFORMANCE_FIX.md). The manifest, root lock and installed
npm metadata resolve to Rel3c `d67b47759843bae998599505c12cc1b64350e8e0`. The
installed recorder Git blob is `d1a77bcf49d07d14fe01d6e403ce22ebc9d6953d`.
`git ls-remote` also returned that commit for upstream HEAD. The package version
string is `0.1.0`. The public entry exposes the incrementally accounted recorder,
and the Phase 2 baseline did not depend on the stale installation.

Windows laptop, AMD Ryzen 7 5700U (8 cores/16 threads), 15.34 GiB RAM. Node
24.21.0, npm 11.16.0, independent Playwright in ignored temporary tooling,
Chromium 159.0.8154.6.
The benchmark used clean headless Chromium contexts, viewport 1280×720,
the application's real production route and local WebSocket server. Each
multi-client run includes separate active browser contexts on the same computer.
The measurement observes one host renderer. The trace probes add overhead. No
claim is made about a physical display, a different machine or a user profile.

The short comparison uses seeded 15×15 Super Meth Lab and the same inputs as
Phase 1: direction alternating every 800 logical ms, simultaneous bomb intentions
at 10 s and chat at 20 s. Held movement expires after 500 ms in this scenario.
The separate held-input option refreshes every 100 logical ms and was used for
the full capture. Both send real intentions through the existing socket.
The scripted inputs do not exercise the native keyboard or local movement prediction.
Separate browser checks use the real keyboard.

Frame statistics use all complete host rAF intervals in the measured window,
including startup and stalls. The 1% low is the reciprocal of the mean of the
slowest 1% of intervals. Missed refresh intervals are estimated by rounding each
interval to 60 Hz slots. CDP main-thread script duration uses a separate
start/end interval beginning shortly after match start. CDP layout and style
counters are host-only. Trace paint is reported only where the host can be
identified by CDP frame ID. Leaf CPU samples are exclusive, while callback
timings include their children and are not additive with those samples.
The harness parses each incoming frame once for observation in addition to the
actual application parser. A trace from a headless run cannot certify compositor
presentation or count physical display drops.

## Measured iterations

| Production Super Meth Lab, 35 wall seconds | FPS | Median / p95 / p99, ms | 1% low FPS | Estimated missed refreshes | Long tasks / ms | Script ms / wall second | Host DOM nodes at first sample |
| --- | ---: | --- | ---: | ---: | --- | ---: | ---: |
| Phase 2 baseline, 4 clients | 39.29 | 16.7 / 50.0 / 66.7 | 7.64 | 725 | 8 / 805 | 741.61 | 921 |
| Stable rows, plain depth order, conditional hitboxes, 4 clients | 51.91 | 16.7 / 33.3 / 50.1 | 10.27 | 283 | 8 / 748 | 636.51 | 754 |
| Authoritative wall rows and a single ordered entity array, 4 clients | 58.29 | 16.7 / 16.8 / 33.3 | 16.15 | 60 | 3 / 288 | 399.94 | 570 |
| Phase 2 baseline, 2 clients | 47.51 | 16.7 / 33.4 / 50.0 | 12.28 | 437 | 4 / 419 | 700.19 | 859 |
| Stable rows, plain depth order, conditional hitboxes, 2 clients | 56.97 | 16.7 / 16.8 / 33.4 | 15.00 | 106 | 7 / 550 | 568.29 | 694 |
| Authoritative wall rows and a single ordered entity array, 2 clients | 58.86 | 16.7 / 16.8 / 16.8 | 20.64 | 40 | 3 / 270 | 318.06 | 510 |

Four-client rows saw 499, 495 and 489 updates and each observed seven
detonations, five destroyed blocks and one pickup spawn. The preceding
Phase 1 numbers used a different run horizon and environment state. They are
historical evidence rather than the denominator for this comparison. These
are individual profiled runs. The staged changes were bundled within each
variant, so the table measures whole stages instead of assigning an isolated
effect to each line of code.

| Four clients, same 35-second workload without CPU or timeline profiling | FPS | p95 / p99, ms | 1% low FPS | Estimated misses | Script ms / wall second |
| --- | ---: | ---: | ---: | ---: | ---: |
| Baseline | 44.62 | 33.4 / 50.0 | 11.85 | 538 | 719.74 |
| Compact terrain, recording on | 58.46 | 16.8 / 33.3 | 18.80 | 54 | 389.21 |
| Compact terrain, recording disabled only for diagnosis | 58.32 | 16.8 / 33.3 | 18.25 | 59 | 257.06 |
| Final source, recording on, without capture exposure | 57.63 | 16.8 / 33.4 | 16.57 | 83 | 410.92 |

All three repeated the same counted combat transitions. The final rendering
path improves on the baseline with or without the profiler. Disabling
capture reduced host scripting by about 132 ms/s in the short diagnostic,
but it gave no observable FPS benefit in this comparison. The recorder's
main-thread finalization is still a distinct full-match problem. Moving
capture off-thread is therefore useful for the end-of-match stall and CPU
headroom, with no evidence that it alone closes R14.
The final rerun used normal runtime entry wiring and the same JavaScript
bundle hash as the checked production build. It observed the same counted
combat transitions, with 482 update receipts versus 505 in the unprofiled
baseline. The late adjustment restored the original entry and classic lobby
scope outside the arena. The optimized arena and capture paths from the full
run were retained.

| Desert RV idle, two authoritative participants, 12 wall seconds | FPS | p95 / p99, ms | 1% low FPS | Estimated misses |
| --- | ---: | ---: | ---: | ---: |
| Production with two browser renderers | 58.50 | 16.8 / 16.8 | 18.45 | 18 |
| Production with one browser renderer and one socket-only peer | 58.83 | 16.8 / 16.8 | 21.79 | 14 |
| Vite development with two browser renderers | 58.33 | 16.8 / 33.3 | 15.56 | 20 |

These runs include the arena transition and show that even the idle case
has initial slow frames. The five-second windows beginning at wall second
five both ran at 60.0 FPS. With only one run per idle case, the data cannot
establish a meaningful difference between one and two renderer processes.
The first Vite attempt exceeded the 30-second navigation budget while
dependency scanning was active. A retry with an explicit startup budget
entered the actual development arena and produced the row above.

### Rendering and Rel3c

- [Frame sampling](../src/client/app.ts) previously published replacement
  player rows. Rel3c treats the new object as a detached logical object.
  That creates work in dependency cleanup and keyed rebinding, and each
  movement dirtied the depth selector that read every entity's coordinates.
  The shipped frame sorts plain data with the original `compareDepth`, then
  [writes only changed row fields](../src/client/arena/scene-equality.ts)
  through the existing named action. The keyed selector reads row membership
  and ID. Plain depth sorting uses the same comparison and tie-breaker.
- [Arena screen](../src/client/screens/arena.ts) uses compact wall rows from
  the authoritative start for the existing terrain PNGs. Removing the
  hidden placeholder wall nodes removes their graph and binding costs.
  The floor tile structure, collision geometry and map art are preserved.
  Fallback maps still render wall entities. The H overlay draws the
  same wall coordinates from the authoritative rows while enabled, and
  disposal removes its nodes and subscriptions when toggled off.
- The arena uses the actual conditional view scope for computed bindings
  and replay cleanup. The replay overlay schedules mounting in its own
  scope. The browser sample callback and Rel3c's coalesced render callback
  have separate jobs. The public Rel3c scheduler rejects action dispatch
  inside its frame lane.

The earlier four-client CPU profile identifies the cause of the extra
work. Exclusive tracked gets in Rel3c `src/runtime/reactivity/tracking.js`
cost about 95 sample-weighted ms per wall second, about 49 of them under
the depth comparator. Other leading leaf costs were dependency `addUsage`
(59 ms/s), `inspectGraph` traversal and descriptor visits (44 and 30 ms/s),
SHA-256 (35 ms/s), and state property writes (21 ms/s). This was a prior
profile from the Phase 1 artifact, kept separate from the new comparison.

New host trace, four clients, exact callback counts and inclusive CPU
from the observed 35-second intervals:

| Callback or browser operation | First rendering stage | Compact wall rows |
| --- | ---: | ---: |
| `src/client/app.ts:234` `syncTick` | 1,887 calls, 14,253 ms, 7.55 ms/call | 2,085 calls, 6,964 ms, 3.34 ms/call |
| `src/client/network/connection.ts:74` socket handler | 492 calls, 5,013 ms, 10.19 ms/call | 491 calls, 4,885 ms, 9.95 ms/call |
| Rel3c `src/runtime/dom/queue.js:69` render callback | 1,289 calls, 1,354 ms | 1,451 calls, 1,203 ms |
| Host style recalculation | 824 ms CPU | 734 ms CPU |
| Host layout | 101 ms CPU | 87 ms CPU |
| Host main-thread paint | 778 ms CPU | 757 ms CPU |
| Host minor and major GC | 242 ms CPU | 220 ms CPU |

The final socket handler p95 was 15.13 ms elapsed or 14.09 ms of
thread CPU. This includes synchronous replay capture. The observation
listener used by the harness had p95 thread CPU of 0.33 ms in the same
trace. Inclusive sampled replay stacks account for about 136.50 ms/s.
The scene comparison and depth stack accounts for 9.29 ms/s, and
`movement-sync.ts` interpolation and prediction for 0.24 ms/s under
the scripted workload. These samples overlap broader callback intervals.

| Ranked final exclusive JavaScript leaf | Sample weight in ms/wall second | V8 samples |
| --- | ---: | ---: |
| Rel3c `src/runtime/state/data.js:44` `addUsage` | 48.22 | 1,183 |
| Rel3c `src/runtime/state/data.js:66` graph inspection `visit` | 41.95 | 1,060 |
| Rel3c `src/runtime/state/data.js:102` descriptor traversal | 33.10 | 819 |
| Rel3c `src/runtime/serialization/sha256.js:16` `sha256` | 26.81 | 605 |
| Rel3c `src/runtime/state/data.js:17` `put` | 23.29 | 524 |
| Rel3c `src/runtime/state/graph.js:25` graph walk `visit` | 20.68 | 441 |

Sample weights are elapsed estimates. The counts are samples rather than
function invocations. The biggest differences are JavaScript. Exclusive
graph inspection fell from about 131 to 42 sample-weighted ms/s and
`addUsage` from 114 to 48. SHA-256 moved from about 28.3 to 26.8 ms/s. Rel3c still
validates and materializes full transaction graphs in `state/transactions.js`,
computes graph differences and indexes reactive state in `tracking.js`.
State size and transaction count still matter even when the DOM is
already efficient. Paint time alone does not explain the frame improvement.

### Server and network

[GameOrchestrator](../src/server/orchestrator.ts) used to stringify the
same validated room message once per socket. It now serializes once per
room publication and reuses the start snapshot. It still sends every message
to all eligible peers. Tests compare complete start and update messages
across real sockets. The existing ticker, gameplay and publish conditions
remain in use.

| Four real loopback peers, 6 wall seconds | Before | After |
| --- | ---: | ---: |
| Stringifies per game publication | 4 | 1 |
| Mean stringify cost per publication, ordinary load | 0.412 ms | 0.231 ms |
| Median complete broadcast, ordinary load | 1.283 ms | 0.989 ms |
| Mean stringify cost per publication, with 360 ms injected stalls | 0.419 ms | 0.155 ms |
| Median complete broadcast with injected stalls | 1.327 ms | 0.950 ms |
| Executed tick rate, ordinary load | 45.11 Hz | 42.39 Hz |
| Executed tick rate, with injected stalls | 31.55 Hz | 31.06 Hz |

The timer in `GameOrchestrator.startMatch` runs one fixed step per interval callback.
An overdue callback omits elapsed steps. In the after run, 4.200 logical
seconds took 5.945 wall seconds without injected stalls. With five 360 ms
event-loop stalls, 3.100 logical seconds took 5.988 real seconds. Loop
delay p95 was 18.61 ms ordinary and p99 was 362.0 ms under injected stalls.
Loopback delivery p95 to any recipient was about 4.89 ms ordinary and
3.71 ms with stalls. The probe saw zero sequence gaps and zero pending
server bytes at its 100 ms samples. The workload carried about 65–69 KB/s
per peer with about 14–15 updates per wall second. It does not measure
kernel queues, remote latency or browser-side message queue depth.

The ordinary after result does not establish a tick-rate improvement.
The timer behavior reproduces logical clock drift without any browser.
The Phase 1 466 s result observation also included an approximately
11.5 s finalization task. Treat logical steps divided by the whole period
as an approximation, since browser processing is included.
[Approved timing](../docs/technical/TIMING.md#approved-server-catch-up-and-overload)
describes a bounded catch-up policy. Applying it to the combat path would
change when overdue ticks and inputs execute, so this pass leaves it for
an explicit integration decision. Receipt time and input expiry must be
tested to prevent backdating actions into overdue steps.

The browser runs the actual connection handler in
`src/client/network/connection.ts`, including parsing, validation and session
delivery into `AuthoritativeMatchConsumer`. The host trace times that path
inclusively. The loopback probe measures server publication to WebSocket
receive separately. It does not appear to be a double-send problem. The
benchmark observer's additional JSON parse is present in both comparison arms.

### Replay

Phase 2 preserves every accepted publication, relative timing, terminal
outcome, authoritative validation and the existing capture limits.
[Replay finalization](../src/client/replay/recorder.ts) extracts a small
timing array while the canonical log is already being read. The
[player](../src/client/replay/player.ts) reuses it instead of performing an
extra decode on open and restart. The framework still validates the full
wire when creating the replay controller. Legacy recordings without this
metadata keep the timing fallback. Extraction was at most 3.38 ms in the
full-log headless probes.

| Node 24 controller benchmark, two runs per arm | Before open / restart | After open / restart |
| --- | --- | --- |
| 30,395,085-byte two-player log, 6,001 roots | 11,583 / 12,458 ms | 7,197 / 7,339 ms |
| 44,718,756-byte four-player log, 6,001 roots | 17,043 / 17,835 ms | 9,946 / 10,327 ms |

The benchmark alternated before and after execution and stepped the replay
to verify it remained usable. These are CPU/controller measurements.
The synchronous full export and canonical import at `game:end` remain.
Checkout inspection found that installed Rel3c `src/runtime/recording/recorder.js`
recomputes the previous endpoint hash at each root start, although the value
used later for that prior endpoint is the version. The new endpoint hash is
needed for replay verification. A separate, reviewed upstream candidate could
cache the preceding version while preserving rollback and eviction semantics.
No framework source or dependency was changed.

### Full four-client match

The clean, unprofiled 15×15 Super Meth Lab run used the held-input refresh
option with recording active in every browser. All four players remained
connected. The host received tick 18,000 and sequence 6,002 at **433.262 s**
for **300.000 logical seconds**, or about **41.55 delivered ticks per wall
second**. The receipt clock includes delivery to the host browser and ends
before its synchronous finalization. The captured run observed 46
detonations, 41 destroyed blocks and six pickup spawns. These transitions
do not establish collection in this browser run.

| Full-match host measurement | Result |
| --- | ---: |
| Average FPS, including completion | 58.57 |
| Median / p95 / p99 frame interval | 16.7 / 16.8 / 16.8 ms |
| 1% low FPS | 17.43 |
| Frames over 25 ms / estimated missed refresh intervals | 76 / 631 |
| Long tasks / total / longest | 4 / 8,942 ms / 8,618 ms |
| Main-thread scripting | 381.61 ms per wall second |
| Layout / style recalculation | 229.43 / 11,391.30 ms |
| Observed JS heap at CDP start / sampled maximum / after result GC | 15.64 / 203.92 / 60.99 MiB |
| Complete roots and exported bytes | 6,001 roots, 54,493,389 B |

The 8,618 ms finalization task began at receipt of `game:end`. The final
frame was measured after that stall. The 1% low captures the gap even
though the p99 interval is below 17 ms. The full trace was intentionally
off, so paint and GC durations use the separate short profiled runs.
The headless capture app was disposed and the completed recording remained
available. The 64 MiB policy is a wire limit. This run does not establish
a whole-browser heap bound or match capacity for all possible inputs.

The offline verifier stepped all 6,001 roots to completion and compared
nine independent authoritative checkpoints, including the final state at
300,000 ms. Players, walls, blocks, bombs, flames, pickups, warnings,
transitions and outcome matched at the asserted checkpoints. The browser
also exercised Play, Pause, Restart and Back on the completed recording
without page errors. The real-rule pickup and chain-reaction fixtures
cover collection that the full browser workload did not observe.

### Rematches and retained heap

Four browsers played the initial Desert RV match and two subsequent
rematches without closing any peer or shortening the match limit. Each
ended naturally from stationary bomb damage at about 11.017 logical
seconds. The capture was replaced with a new complete replay at each
result. The initial short recording was independently replayed through
224 roots and four authoritative checkpoints.

| Host, after results and explicit GC | Initial | Rematch 1 | Rematch 2 |
| --- | ---: | ---: | ---: |
| JS heap in MiB | 8.80 | 9.09 | 9.27 |
| CDP document count | 1 | 1 | 1 |

The sampled heap rose by about 0.47 MiB across these three short captures.
The run measures retention across rematches within one browser context.
It cannot establish a leak-free plateau for repeated full-duration matches,
overall browser memory, or native/GPU allocations.

## Remaining qualification

PASS rows below describe the stated evidence scope. The overall R14 gate
requires sustained 60 FPS without frame drops under demanding gameplay.

| Criterion | Result | Evidence or limit |
| --- | --- | --- |
| Sustained 60 FPS with recording enabled | **FAIL** | 57.63 FPS in the exact final short run and 58.57 FPS in the full match with the optimized arena |
| Frame timing and tails within a refresh interval | **FAIL** | Short four-client p99 33.3 ms. Full-match 1% low 17.43 FPS and 76 frames over 25 ms |
| Zero missed refreshes | **FAIL** | 60 estimated in the profiled short run and 631 in the full run |
| Actual compositor drops and presented frames | **FAIL (unverified)** | Headless rAF and main-thread trace cannot count physical presentation |
| Long-task-free demanding play and finalization | **FAIL** | Four full-match long tasks, including the 8,618 ms finalization |
| Main-thread scripting, layout, paint and GC measured | **PASS** | Host CDP and source-attributed short trace. Full elapsed run uses low-overhead CDP counters |
| Server measures close to configured 60 steps/s and five wall minutes | **FAIL** | 433.262 wall seconds to receive 300.000 logical seconds. Late timer callbacks omit overdue ticks |
| Loopback processing and delivery measured | **PASS (sampled)** | Per-handler profiling, real-server delay probe, no sequence gaps in sampled runs |
| Browser queue depth and cross-machine latency qualified | **FAIL (unverified)** | Server buffered byte samples and host receipt timings cannot establish browser queue depth or remote latency |
| Complete capture, authoritative state and offline playback | **PASS** | Full 6,001-root replay, nine sampled checkpoints, correct final state and browser controls |
| Repeated rematch and sampled retained JS heap | **PASS (short matches)** | Three complete Desert RV captures across two rematches. Host post-GC heap 8.80 → 9.27 MiB |
| Repeated full-length retained memory | **FAIL (unverified)** | One full Phase 2 held-input match and three short rematch captures |
| Default lobby-to-arena correctness in Chrome and Firefox | **PASS** | Four real clients each. Chosen map, movement, bomb, authoritative wall hitboxes and retained player DOM nodes checked |
| Classic entry in this Chrome harness | **FAIL (also reproducible before Phase 2)** | Nickname stayed empty and Create lobby stayed disabled in both the saved before bundle and the final bundle |
| Extension-enabled, empty-arena and multi-machine performance coverage | **FAIL (unverified)** | This suite used clean profiles on one machine. The minimum live idle workload had two participants |

The configured publication and tick cadence, authoritative rules, game controls, capture
policy and public framework pin did not change. The recorder-disabled build is
only for diagnosis, and every measured production result includes capture.
The work rejects a broad renderer replacement, a lower simulation or snapshot
rate, and skipping replay validation. The intermediate separate depth-order
array improved binding work but added another graph to each state transaction.
Publishing a single ordered entity array preserves native key behavior with
less state. Running the active sample callback inside Rel3c's frame lane was
also rejected because its public API prevents dispatch there.

A Worker-owned headless capture session is the next application candidate.
It needs an ordered queue of accepted publications scoped to a match, an
explicit bounded backlog policy, and exactly one fully validated result
per completed match. The UI needs a replay readiness signal independent of
the immediately authoritative result. The previous replay must survive a
rematch until a complete replacement is ready. Count queue wait, worker
processing, export and import separately, then repeat full offline equivalence
and heap checks. This moves hashing, export and preflight off the browser main
thread through public APIs. A monotonic scheduler candidate must separately
measure and correct the late-callback loss while preserving the fixed logical
step, publication cadence and input receipt ordering.
If the transition still drops frames after replay work moves off-thread,
profile the first arena mount and asset decode separately before changing
placement, sprite behavior or the game loop.

## Automated verification

Node 24.21.0 and npm 11.16.0 passed strict TypeScript checks, all
735 tests, the standard production build and `git diff --check`.
The regression assertions cover exact projected wall geometry, no retained
placeholder walls in asset-backed arenas, H overlay creation and removal,
player node reuse during movement, sparse row and upgrade updates, equivalent
start and update packets across recipients, and complete replay pacing.

The production browser integration exercised Chrome 158.0.8127.37 on Desert RV
and Firefox 157.0 on Super Meth Lab. Both passed with four real clients and no
page errors. These are functional checks. Firefox's separate two-second lobby
sample registered 17 of 18 intervals over 25 ms, and no comparable full Firefox
arena performance profile was taken. The classic route stayed in scope for
regression comparison. In an isolated probe using the same Chromium binary,
both bundles opened the connection and focused the nickname input, but neither
received a native input event or enabled Create lobby. That scenario remains
unqualified. The original classic scope and product wiring are retained.

## Reproduce and inspect

Select the Node and npm recorded in the project, and run the dependency check.
Use an independent Playwright installation. Set `BROWSER_AUTOMATION_MODULE`
to its absolute entry path and, when using an existing binary,
`PERF_BROWSER_EXECUTABLE` to the browser executable.

```powershell
npm run check
npm test
npm run build
git diff --check

# Save the same label from the pre-Phase-2 checkout before applying changes.
# On this working tree the saved pre-change bundle is already in the baseline dir.
$env:PERF_EXPOSE = '1'
node scripts/perf/build.mjs phase2-baseline   # only in the before source tree
node scripts/perf/build.mjs phase2-terrain
$env:PERF_MAP = 'super_meth_lab'
node scripts/perf/suite.mjs phase2-baseline:4:35 phase2-baseline:2:35
node scripts/perf/suite.mjs phase2-terrain:4:35 phase2-terrain:2:35
node scripts/perf/phase2-analysis.mjs test-results/replay/phase2-terrain-4-35 test-results/replay/phase2-terrain-2-35

$env:PERF_PROFILE = '0'
$env:PERF_UNTIL_END = '1'
$env:PERF_HELD = '1'
$env:PERF_EXPORT = '1'
$env:PERF_REPLAY_UI = '1'
node scripts/perf/suite.mjs phase2-terrain:4:600
node --import tsx scripts/perf/verify-replay.ts test-results/replay/phase2-terrain-4-600

# These matrix cases clear the full-match flags internally.
node scripts/perf/phase2-matrix.mjs compare idle dev rematch

# Exact final source and normal runtime, without capture exposure.
$env:PERF_EXPOSE = '0'
$env:PERF_PROFILE = '0'
$env:PERF_UNTIL_END = '0'
$env:PERF_HELD = '0'
$env:PERF_EXPORT = '0'
$env:PERF_REPLAY_UI = '0'
node scripts/perf/build.mjs phase2-final
node scripts/perf/suite.mjs phase2-final:4:35

node --import tsx scripts/perf/server-timing.mjs 6 0 4
node --import tsx scripts/perf/server-timing.mjs 6 360 4
node --import tsx scripts/perf/replay-open.ts test-results/replay/optimized-4-600 2 tmp/phase2-tools/replay-player-before.ts
```

The baseline working tree had pre-existing Phase 1 edits that were not a
standalone Git commit. The saved production baseline bundle is required to
repeat that arm exactly. The intermediate `phase2-scene` bundle is also
retained for comparison. It was measured before the final layout change and
was replaced by the simpler single ordered array in the shipped source.
Only the diagnostic builds expose capture data to the harness. Raw files,
captures, profiles and traces are in the ignored `test-results/replay/` tree.
