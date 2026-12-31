# Replay performance investigation and fix

Date: 2026-11-27 (Asia/Bahrain). Branch: `perf/replay-capture`.
Baseline application: `169291e`. Owner: Bader; review handoff: Hussain for
lifecycle/network delivery and Qasim for authoritative state reproduction.
Review assignments are not claims of completed team review.

**Verification in progress:** Final measurements and limits below will be updated
after the remaining benchmarks and production runs. No 60 FPS qualification is claimed.

## Executive summary and confirmed root cause

The local dependency installation did not match the repository. Both project
manifests already selected Rel3c `d67b47759843bae998599505c12cc1b64350e8e0`,
but `node_modules/.package-lock.json` identified installed
`c7ad9e2b90a2a9b727673e2cab2f8cdb0885e5be`. Both report package version `0.1.0`.
The installed recorder's Git blob was `b69d54b40766bc05a30a98d6d8f7a930d91a5a8a`,
exactly matching that old revision. After reinstalling the unchanged lockfile,
the recorder blob is `d1a77bcf49d07d14fe01d6e403ce22ebc9d6953d`, matching the pin.

The old recorder serializes/encodes accumulated history for every append and
status read. Removing the application's preflight status read alone leaves the
append traversal. The already approved pin accounts immutable fragments once
and keeps byte/action totals; its status reads do not serialize retained history.
No framework source or dependency reference was changed. A new build/check/start
guard catches this same-version, different-revision installation mismatch.

Recording alone was not the entire browser problem. With capture disabled,
the original four-client arena averaged 18.46 FPS. Profiles show reactive
dependency maintenance, graph copying and DOM binding work. The application
replaced every scene object each frame, including unchanged terrain. The scoped
display fix preserves static entries, sends only changed display rows through
Rel3c actions, retains equal wall-piece lists, and avoids unchanged timer actions.
All entities/assets, simulation and network cadence remain present.

## Preservation and repository evidence

- Initial `git status --short` was empty on `main`; an isolated local branch was
  created. No reset, merge, remote push, shared framework edit or pin update occurred.
- Recent restaurant recovery is merged by `169291e`; `8dde15b` adjusted lobby
  tests and `b8636af` connected the classic lobby to the arena. The fullscreen
  restaurant sources, styles, assets and shared lobby geometry are unchanged.
- The old installed package was preserved under ignored `tmp/rel3c-stale/` for
  experiments before reinstalling. A separate read-only reference checkout proves
  source identity. No permanent `node_modules` patch was made.

## Application-to-framework call graph

```text
WebSocket message -> createConnection: parseCommonMessage -> session subscriber
  -> AuthoritativeMatchConsumer.applyGameStart
     -> MatchCaptureSession.startCapture
        -> headless createApp(authoritativeMatchSchema, initial start state)
        -> MatchRecorder.start -> app.startRecording(session policy)
           -> createRecorder -> initial checkpoint/baseline/end
  -> accepted applyGameUpdate (context/sequence checks, gap marks incomplete)
     -> capture.recordUpdate -> lightweight active-status check
        -> createMatchPatch(previous confirmed state, full publication)
        -> app.actions.patchMatch({seq,tick,matchTimeMs,patch})
           -> dispatch/recordRun -> recorder.run(root, action)
              -> encode root; queued/dispatched/committed trace events
              -> synchronous schema action copies authoritative state
              -> captureRecording -> checkpoint encoding
              -> accept -> endpoint hashes + budget accounting
  -> applyGameEnd -> capture.recordEnd -> endMatch action
     -> MatchRecorder.stop -> app.stopRecording -> exportRecording
        -> readRecording preflight -> StoredReplay -> session replayStore
     -> capture app.dispose (releases logs)
Results -> ReplayPlayer -> readRecording + createReplay(schema, separate view)
  -> bounded step() on local playback clock, paced by matchTimeMs
  -> trace/state/control hash comparisons -> complete/diverged
  -> Pause/Restart/Back/dispose cancel driver and dispose replay app
New match -> fresh capture; clear current partial; preserve previous complete
Leave/session disposal -> discard unfinished capture without export/import
```

Capture is headless and separate from live predicted/interpolated display. The
start is an initial baseline, not a separately recorded action. Routine updates
are full authoritative snapshots at every third 60 Hz logical step, plus
transition publications; final data is an `endMatch` action. Each preserves
publication `seq`, simulation `tick` and fractional elapsed `matchTimeMs`.
Chat, socket effects, keys, UI, local prediction and interpolation are excluded.
The current server sends start seq 1; capture preserves the supplied value.

The recorder stores graph-encoded root/event strings, periodic full checkpoints,
an initial baseline and the latest endpoint. Each root owns its trace. Replay
re-executes that root once; it does not independently execute nested trace events.
Import checks canonical format/budgets and replay verifies trace/state hashes.
The application separately decides match completeness.

## Exact costs and ownership

Paths below refer to installed Rel3c `src/runtime/` for framework internals;
the application continues to import only the supported `Rel3c` entry.

| Location/function | Invocation and confirmed work | Before / selected pin |
| --- | --- | --- |
| `recording/recorder.js`: `accept`, `bytes`, `slots` | Once per root; old `bytes()` stringifies the complete wire, old `slots()` reduces all retained roots | O(history bytes + roots) / O(new record + current checkpoint + small metadata) in session mode |
| `recording/recorder.js`: status getter | Capture preflight on every accepted update; old getter repeats the same byte encoding/reduction | O(history) / O(1) cached totals plus a small frozen status object |
| `recording/format.js`: `byteLength` | `new TextEncoder().encode(text).length` allocates UTF-8 bytes | Repeated old history allocation removed; current fragment encoding remains |
| `recording/recorder.js`: `run`, `append` | Graph-encode the incoming root and trace, capture current state; not an O(1) raw array push | O(current payload/state), retained in both versions |
| `recording/format.js`: `endpoint` | SHA-256 of previous/new checkpoint at root boundaries | Current-state hashing, not a hash of the whole recording on each status read |
| `recording/recorder.js`: `export` | Explicit JSON stringify of the full canonical wire | O(history), still required at finalization/export |
| `recording/format.js`: `readRecording` | Full bounded parse/canonical validation/decoded graphs | O(history), remains at finalization and playback setup |
| `src/client/state.ts`: scene synchronization | Previously copied/replaced full scene each animation frame | Unchanged display data now retains identity; sparse main-client display actions |
| `src/client/arena/desert-terrain.ts` | Previously recreated equal wall-piece objects after scene invalidation | Retains the current equal wall geometry's list |

Source anchors: old recorder `bytes`/`slots` lines 40/43, `append` 54,
`accept` 78, export/status 269/272; pinned recorder fragment accounting 44–73,
`append` 86, `accept` 113, export/status 315/318. Pinned format `endpoint`
starts at 205 and `readRecording` at 481. Application capture starts at
`src/client/replay/capture.ts:31`, updates at 63, end at 89 and abort at 144;
sparse scene submission is `src/client/app.ts:269`, state actions are
`src/client/state.ts:221`/234 and wall memoization is
`src/client/arena/map-pieces.ts:59`. Framework line numbers are revision-specific.

For fixed-size publications, old cumulative append/status accounting is
O(1+2+...+N) = O(N²). Selected-pin session accounting is O(total new wire),
with O(current state/payload) capture/hash costs per update and one O(history)
explicit export/import. It does not defer safety byte accounting until the end.
No existing public option makes the old append cheap while preserving limits.
Increasing budgets or removing status calls cannot repair its `accept()` path.

This is an installed-framework defect already fixed by the project's selected
revision, plus application display/lifecycle defects. A separate shared-framework
patch is unnecessary. Explicit export/import can still block the main thread;
no claim is made that all encoding or hashing has disappeared.

## Controlled browser experiments

Windows, Lenovo 82R9, AMD Ryzen 7 5700U (8 cores/16 logical), approximately
15.34 GiB physical RAM. Independent Playwright 1.64.1 with the installed
Chromium 1255 binary; exact browser version is in each raw JSON. Viewport
1280×720, four independent browser contexts, the default fullscreen lobby into
the same selected 15×15 map, fixed default map/drop seeds, same bot intentions.
All four clients remain active. A single host renderer is measured consistently.
Other desktop applications remain open; results are single-run diagnostics,
not cross-machine or native-display certification. Browser profiling adds overhead.

Movement directions alternate every 800 logical ms. Every player requests a
bomb at 10 logical seconds; chat occurs at 20 seconds. Real server publications
include simultaneous detonations, block destruction and seeded pickup appearance.
No artificial state injection, feature removal, reduced player count, publication
rate change or simulation-timing change is used. Baseline processing falls far
behind authoritative delivery, so it reaches fewer combat events in equal wall time.

| Experiment (first 65 wall seconds) | FPS | Median ms | p95 / p99 ms | 1% low FPS | Slow frames | Long tasks |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| A: original app + actual stale install | 3.85 | 250.10 | 366.60 / 416.60 | 2.34 | 250 / 250 (100%) | 502 |
| B: temporary capture disabled, same old app | 18.46 | 50.00 | 66.80 / 100.10 | 6.05 | 1199 / 1199 (100%) | 702 |
| C: temporary per-update status preflight removed | 4.85 | 200.00 | 316.60 / 383.30 | 2.55 | 314 / 314 (100%) | 626 |
| D: original app + already pinned incremental recorder | 14.38 | 66.70 | 100.00 / 133.40 | 5.04 | 934 / 934 (100%) | 709 |
| Intermediate: retain equal scene rows/wall pieces | 33.27 | 33.20 | 50.10 / 83.40 | 7.21 | 1212 / 2162 (56.06%) | 32 |
| Final sparse display + lossless capture | 28.74 | 33.30 | 33.50 / 66.80 | 7.12 | 1867 / 1867 (100%) | 10 |

Experiment D is the supported equivalent of deferred historical processing:
new fragments are measured once, whole-history export remains explicit. Replay
is enabled in D and in final builds. B/C exist only as diagnostic transforms.

Five-second FPS windows starting at wall seconds 0 / 5 / 10 / 30 / 60:

| Variant | 0 | 5 | 10 | 30 | 60 |
| --- | ---: | ---: | ---: | ---: | ---: |
| A | 5.00 | 4.17 | 4.90 | 3.92 | 2.96 |
| B | 12.64 | 18.99 | 18.14 | 17.80 | 19.06 |
| C | 7.58 | 5.80 | 4.49 | 5.07 | 3.52 |
| D | 11.39 | 14.75 | 15.30 | 14.40 | 12.24 |
| Intermediate | 26.09 | 38.13 | 30.70 | 29.80 | 20.20 |
| Final | 21.54 | 29.80 | 30.00 | 26.80 | 29.60 |

The final run improves the severe tail and keeps cadence stable, but does not
beat the intermediate build's average in this single sample. No statistically
significant ranking is claimed between those application variants. Its roughly
33.3 ms cadence exceeds the 16.67 ms target; the official 60 FPS gate is **not met**.

| Variant | CDP interval s | Script ms/s | Layout ms | Style recalc ms | Sampled peak JS heap MiB |
| --- | ---: | ---: | ---: | ---: | ---: |
| A | 70.588 | 982.60 | 13.48 | 192.54 | 62.86 |
| B | 65.005 | 930.08 | 136.02 | 738.55 | 54.90 |
| C | 67.645 | 976.21 | 105.58 | 240.74 | 77.44 |
| D | 65.007 | 938.29 | 137.39 | 649.16 | 76.70 |
| Intermediate | 65.014 | 887.69 | 166.48 | 1156.47 | 61.21 |
| Final, first 65 s | 65.017 | 687.43 | 140.62 | 1067.15 | 54.55 |

A/B/C/D/intermediate trace Paint totals were 764.65/2514.41/1026.46/2158.45/
4484.08 ms. The final full-match trace totals 28,752.33 ms over its much longer
interval; it is not a like-duration paint comparison. First-65-second final
long-task duration totals 872 ms, versus baseline 62,860 ms.

Metric definitions: FPS = 1000 / mean rAF interval; median/p95/p99 use sorted
intervals, index floor(N×quantile). 1% low = 1000 / mean slowest ceil(1%×N)
intervals. A slow frame exceeds 25 ms (1.5× the 60 Hz budget). Estimated missed
vsyncs sum max(0, round(interval/16.6667)-1); this is a cadence estimate, **not**
a compositor dropped-frame counter. No slow frames are removed. Five-second
windows use interval endpoints. Overall frames are explicitly trimmed to the
first 65 seconds; collection can be delayed on an overloaded renderer.

Long tasks start within that same interval and have browser-reported durations.
CDP ScriptDuration/LayoutDuration/RecalcStyleDuration deltas cover their actual
recorded Timestamp interval, which is longer than 65 s in overloaded runs.
Scripting is also normalized per observed wall second. Paint durations come
from main-thread `Paint` trace events over the trace interval; more rendered
frames naturally produce more total paint. CPU profiles and raw intervals are
retained, rather than treating rAF cadence as total CPU utilization.

## Recorder microbenchmark

The reproducible script uses only public APIs, one growing fixed-state recording per revision,
three status reads at each requested size, full export/encoding/import timings,
and actual encoded-byte counters. Node crypto SHA-256 timing is explicitly a
reference cost, not a measurement of Rel3c's JavaScript checkpoint SHA-256.
Append includes that real framework checkpoint/hash work. Heap observations are
samples, not whole-machine or true-peak memory measurements.

| Events | Old mean append ms | Old last 100 ms | Old status ms | Pinned mean append ms | Pinned last 100 ms | Pinned status ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 100 | 2.606 | 2.606 | 2.508 | 0.889 | 0.889 | 0.086 |
| 500 | 5.896 | 8.795 | 6.540 | 0.605 | 0.454 | 0.021 |
| 1,000 | 9.067 | 14.850 | 12.130 | 0.536 | 0.412 | 0.032 |
| 5,000 | 31.559 | 59.214 | 57.167 | 0.421 | 0.461 | 0.012 |
| 10,000 | 61.879 | 118.015 | 114.922 | 0.399 | 0.437 | 0.007 |

Total append time through 10,000 roots fell from 618,793 ms to 3,994 ms
(154.9×). Last-100 append time fell 270.2×. Cumulative append encoding fell
from 95,801,520,564 to 74,832,406 bytes, while exported wire sizes were identical
at every checkpoint (19,153,811 bytes at 10,000 roots). The old three sampled
status reads at each requested size encoded another 95,357,094 cumulative bytes;
the selected pin encoded zero bytes for those status reads. This establishes
quadratic old accounting versus approximately linear new accounting rather
than inferring complexity from FPS alone. Cold first-100 JIT effects remain;
this was one ordered run, not a repeated statistical benchmark.

| Events | Export ms old / pinned | Encode ms old / pinned | Reference SHA ms old / pinned | Import ms old / pinned |
| --- | ---: | ---: | ---: | ---: |
| 100 | 1.445 / 1.213 | 0.337 / 0.227 | 2.295 / 0.571 | 70.326 / 52.808 |
| 500 | 6.045 / 4.567 | 0.978 / 1.121 | 2.312 / 1.997 | 229.919 / 173.440 |
| 1,000 | 8.707 / 11.373 | 2.450 / 2.903 | 3.942 / 4.153 | 348.618 / 287.738 |
| 5,000 | 48.983 / 42.307 | 11.866 / 11.717 | 19.277 / 18.643 | 1,412.990 / 1,445.125 |
| 10,000 | 90.938 / 96.709 | 25.595 / 24.273 | 39.722 / 36.884 | 2,745.867 / 2,708.864 |

Heap before/after append/after import at 10,000 roots was 5.84/85.58/87.36 MB
for old and 36.46/60.73/185.50 MB for pinned. Collection schedules and retained
import graphs differ; these samples do not prove a memory reduction. Raw evidence:
`test-results/replay/recorder.json` and `recorder-sampled-status.log`.

The separate public `hashSnapshot()` probe measures checkpoint validation plus
the framework's actual JavaScript SHA-256, 100 calls after warm-up at each state
version. It does not hash recording history. Mean ms old/pinned at state versions
100/500/1,000/5,000/10,000 were 0.265/0.307, 0.307/0.365, 0.170/0.163,
0.197/0.234 and 0.150/0.145. Checkpoints were 482–486 bytes. These small-state,
ordered JIT-sensitive samples show no history-size scaling; they do not estimate
the full arena's hash cost or isolate SHA arithmetic from validation. Evidence:
`test-results/replay/checkpoint-hash.json`; all imports use public entries.

## Exact application changes and correctness

- Installation-revision guard: prevents silently profiling/building the old
  recorder after a branch change. Package version alone is insufficient.
- Capture gates recognize `limit-reached`; rejected publications do not advance
  captured-duration metadata. Total match duration remains separate.
- A sequence-gap capture is classified incomplete before the store sees it.
  The former save-then-reclassify sequence could transiently replace the previous
  complete replay. The regression test now checks that previous replay identity
  survives a gapped match's finalization.
- Leaving, session disposal and a fresh start release unfinished capture logs.
  Aborting no longer serializes/imports discarded history. Completed replay
  retention stays session scoped.
- Display reconciliation retains equal rows and wall pieces. Main arena frames
  submit only changed row indices and final array length; insertion, removal,
  ordering, nested upgrades and all player animation fields remain represented.
- Timer display dispatch occurs only when its displayed string changes.
- Replay pacing previously ran one publication per render frame, ignoring
  authoritative time. It now follows `matchTimeMs`, preserves equal-time order,
  freezes on Pause, resets on Restart and catches up at most eight roots/frame.
  Generic recordings without match timestamps retain the existing step behavior.
- Bader approved local lossless delta capture on 2026-11-27, conditional on
  exact state equivalence. Additive `patchMatch` roots preserve every accepted
  publication and its seq/tick/time, collection/field order, removals, transitions
  and empty changes. Existing `match/1` full-snapshot action bodies and canonical
  format remain playable. Paired apps compare exact `snapshot()` bytes after
  every publication, then offline replay compares them again. No second replay
  engine, downsampling, wire change or seeking/speed UI was introduced.

Tests compare every real-server publication against offline replay for a short
four-client combat match: player positions/paths/lives, blocks, bombs, flames,
pickups, warnings, transitions, seq/tick/time and the final winner. Existing
capture fixtures additionally exercise start, destruction, damage, pickup
appearance and upgraded final state. The new pacing test covers equal times,
pause/resume, bounded backlog, completion, restart and cancellation. Scene tests
check static identity and exact reconstruction after movement/upgrades/reorder/
spawn/removal. Current evidence does not establish every possible chain-reaction
or pickup-collection sequence in a full browser match.

An intermediate production recording replays offline through 1,152 publications
to 57,550 match ms; four authoritative browser checkpoints compare exactly.
That is a prefix check, not a completed five-minute match.

The final four-client Super Meth Lab 15×15 recording completes 6,001 roots and
replays to the authoritative final seq 6,002 at 300,000 ms. All nine sampled
authoritative checkpoints (including final) compare exactly, with the replay
controller reporting `complete`, not `diverged`. Raw transitions include 46
detonations, 43 block destructions and 12 pickup spawns. This browser scenario
does not claim a pickup collection or every chain-reaction case occurred;
the real-rule and capture fixtures cover additional state changes.

## Memory and full-match capacity

The unchanged full-snapshot representation accounted 30,242,591 bytes after
43,500 logical ms on 15×15. Its 64 MiB budget is finite; a five-minute capacity
guarantee cannot be inferred from restored append performance. Bader explicitly
approved the lossless local representation after this measurement, conditional
on state-equivalence evidence. That approval and its remaining qualification
checks are recorded in REPLAY.md and OPEN_DECISIONS.md; budget tuning remains
Proposed. Full browser capacity results are recorded below when complete.

Final four-client capture: 44,718,756 exported bytes (42.65 MiB), all 300,000
logical ms, complete metadata and no limit loss. At 420 wall seconds the active
recorder held 5,557 roots / 41,405,540 accounted bytes, with zero evictions.
The full run averaged 28.92 FPS; p95/p99 33.60/34.50 ms, 1% low 6.34 FPS,
15 long tasks / 12,583 ms. It included finalization stalls; they were not removed.
Five-second FPS at wall 120/180/240/300/360/420 was
30.00/29.90/29.80/30.00/29.80/29.80. There is no observed history-driven cadence
decline in that run. The client observed the actual end after roughly 466 wall
seconds; simulation timing was unchanged.

Full-run sampled heap rose from 15.71 to a maximum 144.93 MiB around finalization;
explicit post-result GC reported 54.08 MiB with the completed replay retained.
The public capture app status was `disposed`. This is evidence of capture
lifecycle completion, not a proof that all browser/native allocations are freed.
No public framework resource-count API was available, so internal resource
counts were not imported or asserted.

The full two-client Desert RV 15×15 run also reached 300,000 authoritative ms,
with 30,395,085 exported bytes (28.99 MiB), complete metadata and no evictions.
It averaged 29.52 FPS; median/p95/p99 were 33.30/33.60/33.90 ms, 1% low
11.41 FPS, 13,519/13,519 slow frames and 13,955 estimated missed vsyncs.
Seven long tasks totalled 6,396 ms, including finalization. Scripting averaged
524.43 ms/s over the 456.96 s CDP interval; layout/style/trace paint totalled
376.27/5742.83/12283.13 ms. Sampled maximum heap was 139.41 MiB, post-result GC
40.20 MiB; the capture app was disposed. Recorded transitions included 44
detonations, 43 destroyed blocks and eight spawned pickups. Two/four-player rows
are separate workloads/maps, not a causal player-count comparison.

In-browser offline replay controls passed on the full two-client recording:
Play advanced 05:00 to 04:58, Pause held the clock, Restart restored 05:00 and
Back disposed the overlay. No page errors were observed. Seeking and speed
controls are outside the product's basic replay scope, so they are not claimed.

The first full-match rematch attempt timed out: saving/parsing the 527 MB
diagnostic trace consumed the Approved 60-second finished-room window before
the clicks. The full-match recording and correctness results above remain valid;
that rematch is **not** counted as passed. A separate short, naturally eliminated
match scenario exercises timely rematch without changing server deadlines.

Sampled host heap maxima in A/B/C/D/intermediate were respectively
62.86 / 54.90 / 77.44 / 76.70 / 61.21 MiB. These captures contain different
amounts of logical history due to baseline backlogs; they are not equivalent
retained-duration memory comparisons or true peak measurements. Export/import,
previous replay retention and browser/native memory require separate accounting.

The unchanged server's timer delivered approximately 44 logical seconds in
65 wall seconds during healthy-client runs on this host. Full-length browser
checks must wait for the actual authoritative end rather than stopping at five
wall minutes. No server cadence change was used to improve measurements.

## Required before/after table

| Metric | Before | After | Improvement |
| --- | --- | --- | --- |
| Average FPS | 3.85 | 28.74 | 7.46× (first 65 s) |
| 1% low FPS | 2.34 | 7.12 | 3.05× |
| Frame time p95 | 366.60 ms | 33.50 ms | 90.9% lower |
| Frame time p99 | 416.60 ms | 66.80 ms | 84.0% lower |
| Dropped frames | 3,643 estimated missed vsyncs | 2,031 | 44.2% fewer estimates; actual compositor count unverified |
| Recorder append time | 61.879 ms mean through 10k roots | 0.399 ms | 154.9×; independent recorder benchmark |
| Serialization frequency | Full history per append + status | New fragments per append; explicit full export | Removes quadratic accounting |
| CPU scripting time | 982.60 ms/s over actual CDP interval | 687.43 ms/s | 30.0% lower |
| Peak memory | 62.86 MiB sampled JS heap | 54.55 MiB first 65 s; 144.93 MiB full run | Different retained histories; no memory reduction claim |
| Full-match replay correctness | Unverified | 4 clients: 6,001 roots, 9 checkpoints + final exact | Full replay reproduced; baseline full match unverified |

## Automated checks, remaining limits and git summary

The remaining CPU profile is dominated by reactive proxy reads, dependency
cleanup/reattachment, affected-property propagation, state graph validation/copy,
depth sorting and current-state SHA-256. The full trace also includes roughly
6.16 s of sampled GC time. Old whole-history status accounting is no longer the
dominant explanation. Final first-65-second scripting still costs 687 ms per
wall second. Public checkpoint hashing and full-state graph work remain necessary
per publication, and current display dependencies still touch broad scene state.
The finalization/import long task is another remaining main-thread cost.

Reaching 60 FPS requires a separate measured pass on reactive dependency breadth,
transaction graph work and playback/finalization allocation. A larger framework
rendering/transaction redesign, asynchronous recorder API or dependency change
is not included or implicitly approved here. The small scene fixes were measured;
they do not establish a framework-wide solution or physical-display certification.

Node 24.21.0 was obtained in ignored temporary tooling; npm 11.16.0 is available
there too. The global Node 22.19.0/npm 10.9.3 configuration was not changed.
Strict checks, the complete 735/735 tests and the production build passed on
Node 24.21.0/npm 11.16.0 after all source changes, including the gap-retention
regression and the real-rule chain/pickup/elimination fixture. An earlier
concurrent build/check/test run hit the existing real-socket combat test's
five-second deadline (729 passed, one timeout); both an isolated earlier run
(730/730), a subsequent 734/734 run and the final expanded suite passed. Logs are retained under
`test-results/replay/`.

Full-length two/four-client production runs, repeated browser rematches,
Firefox qualification, actual compositor dropped frames, GC-normalized retained
heap comparison and 60 FPS on a physical display are unverified until recorded
below. Browser tooling availability and exact failures will be reported, not
counted as passed. Broader renderer/framework redesign is outside this fix.

The tracked diff is confined to replay/capture lifecycle, arena display state
and terrain list stability, dependency checking, relevant tests, reproducible
diagnostic scripts and documentation. `package-lock.json`, the Rel3c pin,
server/game rules, lobby UI/styles/geometry and assets remain unchanged.
Generated builds, profiles, traces, recordings and logs remain ignored under
`test-results/replay/` and `tmp/`; no generated trace bundles are committed.

The local-link content sweep found three already-broken source-art links in
OPEN_DECISIONS.md (`desert-north-connections-v4`, `desert-stone-47-v2`, and
`desert-north-edge-repeat-v1` SOURCE.md files). All three also exist in baseline
commit `169291e`; they are unrelated to replay. New/edited replay links resolve.

## Reproduction

These commands belong to the tree this report measured (commit 9732008); check it out
first. The `baseline`, `disabled`, `no-status`, `fixed` and `legacy` builds compared
that tree with older sources and an older Rel3c. They could no longer be built and were
removed from `scripts/perf/build.mjs` on 2026-12-31; `optimized` remains.

Use the repository's Node/npm versions and `npm ci`, then:

```powershell
npm run check
npm test
npm run build
git diff --check

# Preserve the old revision only for controlled diagnostics, outside node_modules.
git clone https://github.com/l3acler/Rel3c.git tmp/rel3c-stale
git -C tmp/rel3c-stale checkout --detach c7ad9e2b90a2a9b727673e2cab2f8cdb0885e5be
node scripts/perf/build.mjs baseline
node scripts/perf/build.mjs disabled
node scripts/perf/build.mjs no-status
node scripts/perf/build.mjs fixed
$env:PERF_EXPOSE = '1'
node scripts/perf/build.mjs optimized
node scripts/perf/build.mjs legacy

# Independently installed Playwright; no application dependency added.
$env:BROWSER_AUTOMATION_MODULE = '<absolute path to playwright/index.mjs>'
$env:PERF_BROWSER_EXECUTABLE = '<absolute path to chrome.exe>'
node scripts/perf/suite.mjs baseline:4:65 disabled:4:65 no-status:4:65 fixed:4:65
$env:PERF_EXPORT = '1'
$env:PERF_UNTIL_END = '1'
$env:PERF_SCREENSHOTS = '1'
node scripts/perf/suite.mjs optimized:4:600
$env:PERF_MAP = 'desert_rv'
$env:PERF_REPLAY_UI = '1'
node scripts/perf/suite.mjs optimized:2:600
node --import tsx scripts/perf/verify-replay.ts test-results/replay/optimized-4-600
node --import tsx scripts/perf/verify-replay.ts test-results/replay/optimized-2-600

# Separate lifecycle workload: real stationary self-bombs, natural elimination.
$env:PERF_MAP = 'super_meth_lab'
$env:PERF_REPLAY_UI = '0'
$env:PERF_SUICIDE = '1'
$env:PERF_REMATCH = '1'
node scripts/perf/suite.mjs optimized:4:45
node --import tsx scripts/perf/verify-replay.ts test-results/replay/optimized-4-45
node --import tsx scripts/perf/verify-replay.ts test-results/replay/optimized-4-45/rematch

# Old runtime + old schema recording, replayed by current application code.
$env:PERF_SUICIDE = '0'
$env:PERF_REMATCH = '0'
$env:PERF_UNTIL_END = '0'
$env:PERF_FINISH = '1'
node scripts/perf/suite.mjs legacy:2:5
node --import tsx scripts/perf/verify-replay.ts test-results/replay/legacy-2-5
$env:PERF_FINISH = '0'
node --expose-gc scripts/perf/recorder.mjs
node scripts/perf/checkpoint-hash.mjs
node scripts/perf/summarize.mjs 65
node scripts/perf/summarize.mjs

# Separate terminal: production application, Node 24.
$env:SERVER_PORT = '3120'
npm start
# Test terminal: adapter allows separately installed browser binaries.
$env:PERF_AUTOMATION_MODULE = '<absolute path to playwright/index.mjs>'
$env:PERF_BROWSER_EXECUTABLE = '<absolute path to Google Chrome chrome.exe>'
$env:BROWSER_AUTOMATION_MODULE = '<file URL of scripts/perf/playwright.mjs>'
$env:BROWSER_TEST_ORIGIN = 'http://127.0.0.1:3120/'
npm run test:browser:lobby -- --map=desert_rv
npm run test:browser:lobby -- --browser=firefox --map=super_meth_lab
npm run test:browser:classic
npm run test:browser
```

Diagnostic baseline/C/B sources are explicitly read from application commit
`169291e`; D changes only its dependency implementation. Final optimized builds
use current source. The source-revision assertions and metadata in the report
make comparisons reproducible instead of relying on an unrecorded temporary edit.
