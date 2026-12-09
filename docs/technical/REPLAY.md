# Rel3c state, capture, and replay boundary

**Map-size update — 2026-11-07:** Bader retained host-selectable 15×15, 13×13,
and 11×11 including the border, superseding the fixed 15×13 decision;
see [map rules](../product/GAME_RULES.md#7-approved-map-rules-and-layout-direction).
Earlier 13 × 11 implementation descriptions and evidence below retain their
original scope. Alignment and qualification at each selected size remain pending.

**Decision status:** Basic replay scope/state boundary and lossless local capture
(Bader, 2026-11-27 below) are Approved. Resource-budget tuning and partial-prefix
access remain Proposed; that approval does not select every recommendation here.
**Implementation status:** Live capture, canonical preparation, and deterministic
replay execution run in dedicated workers. The results and playback views remain
Rel3c apps on the main thread. The [Phase 3 report](../../reports/PHASE_3_STABILITY_REPORT.md)
records browser, correctness, and resource checks.
**Owner:** Bader. **Reviewers:** Qasim and Hussain.

Start with [INTERFACES.md](INTERFACES.md). [POST_MATCH.md](../product/POST_MATCH.md)
owns replay access/results lifetime; [MATCH_SYNC.md](MATCH_SYNC.md#replay-and-publication-limits)
owns missing-history handling and publication completeness.

Contents:

- [8. Rel3c application and replay boundary](#8-rel3c-application-and-replay-boundary)
- [Replay capture limits recommendation](#replay-capture-limits-recommendation)

## 8. Rel3c application and replay boundary

Hussain's network adapter parses/validates messages and supplies plain data to
Bader's shared client state/actions. Rel3c actions synchronously apply normalized
inputs; sockets, native events, responses, Promises, and DOM nodes stay outside
recorded state. Screen modules use the coordinated application lifecycle.
Use stable keys and property bindings for map/entities and public Rel3c APIs;
inspect the chosen version's guide/exports before naming or implementing APIs.

Bader's confirmed basic replay captures initial match data plus authoritative
updates and the final state with their match times/order. Keep chat, local screen
controls, socket effects, and connection errors outside the match recording.
The [Approved movement display policy](MATCH_SYNC.md#movement-display-recommendation)
also keeps local prediction/history/offsets and live interpolation queues outside
capture. Playback uses confirmed match time/state, with no local prediction or
extra live network buffer.
Record protocol/rules versions, the pinned framework version, and capture status
(`complete` or `incomplete`, with a reason). A complete capture needs the start,
contiguous update order, final result, and no recording-limit loss; also verify
the [transition-publication condition](MATCH_SYNC.md#network-publication-recommendation).

Playback uses a separate app/view without network effects, reusing arena display.
Apply records in bounded steps paced by `matchTimeMs`, retaining `seq` order when
times are equal. Put Play/Pause, Restart, and Back to results controls outside
the replay controller's suppressed handlers. Check recording limits explicitly. The
default rolling history can evict the beginning. Preserve only the latest
completed match in the current browser session. Storage/sharing, seeking, speed
controls, replay libraries, and chat playback are outside initial scope.

### Replay capture limits recommendation

**Prepared/revised:** 2026-10-10. **Decision status:** Proposed — awaiting Bader's approval.
**Implementation status:** Existing capture uses the bounds below; tuning and
partial-prefix UI remain Proposed. The separately Approved lossless local
representation is implemented; current qualification is recorded in the report.

**Recommendation:** Use Rel3c's public session recorder for a match-only app whose
synchronous actions apply compact, lossless server-confirmed changes. Record the
initial world once and preserve every accepted publication's order, time, and
relevant transitions. The separately [Approved five-minute gameplay limit](../product/GAME_RULES.md#approved-five-minute-match-limit)
bounds each combat match; add no independent elapsed-time capture cutoff. If a real
resource limit stops an otherwise valid capture, offer **Watch recorded portion**
from the initial state to the captured end, clearly labelled as partial. Complete
captures keep the existing **Watch replay** behavior.

This revises the earlier unapproved all-or-nothing limit recommendation. Partial
playback is a Proposed exception to the Approved complete-match access policy;
missing-start/history-gap and incompatible-capture handling remain unchanged.
The five-minute gameplay limit gives a bounded logical-duration workload; complete
capture within the proposed data/action budgets still needs qualification.

#### How Rel3c recording and replay work

The public recorder saves an initial baseline, executed roots with action/input
payloads and traces, periodic checkpoints, and an end snapshot. It does not
promise automatic delta compression of repeated full-snapshot action payloads.
`mode:'recent'` can evict the beginning; `mode:'session'` retains a contiguous prefix
and stops at action/byte limits while live actions continue. Its captured end can
therefore precede the actual match end.

`createReplay({recording, schema, view})` restores a separate app and re-executes
recorded roots with compatible actions, comparing traces and state/control hashes.
It verifies reproduction of the captured endpoint, not whether the recording
contains an entire multiplayer match. A controller reporting `complete` can mean
it finished a limited prefix; match completeness needs our separate metadata.

`step()` executes whole roots synchronously; `run()` immediately processes the
remaining recording. Our external playback driver must pace bounded steps against
recorded `matchTimeMs`, preserve order at equal times, and allow the browser to
paint. Play/Pause, Restart, and Back belong to a separate live controls app, because
normal replay-app input handlers and runtime drivers are suppressed. Closing
the overlay cancels the driver and disposes the playback worker and view.

The framework's game example records deterministic ticks for all locally simulated
actors. It has no authoritative network server. Our client must capture confirmed
server data for every participant rather than replay local key presses or rerun
server simulation from those keys.

#### Live capture worker

The live client forwards accepted start, update and end publications to one
dedicated module worker for the match. The worker creates the headless Rel3c app
from that baseline and applies the existing lossless match actions. It owns the
recording session, checkpoints, hashes, export and canonical preflight. The
results screen uses the authoritative outcome immediately and enables Watch
replay after this match's complete recording arrives.

The local [protocol](../../src/client/replay/capture-protocol.ts) carries a
version, generation and match ID. Start, update and finalize preserve the
original sequence, tick and logical time, including equal-time publications.
The worker acknowledges admitted start and update messages and returns one
completed recording or failure. A completion needs the terminal publication,
all preceding roots, a canonical import at the match schema version and no
evicted data. The worker returns the wire as an immutable `Blob`, plus timing
metadata and the initial state for playback preparation.

The [client coordinator](../../src/client/replay/worker-capture.ts) caps posted,
unacknowledged publications at 256. A gap, full queue, recorder limit or worker
failure makes this match's replay unavailable. The 120-second finalization
watchdog covers a worker that does not return a terminal response. The existing
action, byte and checkpoint settings govern the recording itself. Until a complete
replacement arrives, the previous complete recording remains retained by its own
match ID.

Leaving or disconnecting during live play releases the unfinished capture.
After an accepted final state, local replay preparation can continue through
Leave, rematch admission, connection loss or room expiry. Starting another
match or disposing the root app terminates any outstanding worker. The
coordinator invalidates old callbacks and releases its handlers and timer on
completion, failure or cancellation.

#### Live playback worker

The overlay mounts a small Rel3c presentation app with the captured initial
state and an active Back to Results button. An inline module worker reads the
retained Blob, constructs the public Rel3c replay controller, and verifies roots
in order. The worker code ships with the application bundle so opening the
recording after the network goes offline needs no worker-script request.
Vite's development transform normally serves the worker from a URL even with
`?worker&inline`. The development configuration bundles this worker into an
in-memory module loaded with the client, so a first offline replay can start it
from a Blob URL on both builds.
Playback pacing uses the capture's timeline. The display driver allows one
request of at most eight roots at a time and buffers at most one reply while
paused. Restart and disposal invalidate older replies by generation.

The replay fills the browser content area using the live arena's
[stage fitting and HUD](../../src/client/screens/arena-stage.ts). The existing
client ResizeObserver supplies viewport dimensions to the isolated playback app.
The complete recorded board scales uniformly and retains its DOM across resizes.
The clock displays verified recorded match time and the HUD shows recorded player
states. A compact playback dock holds Play/Pause, Restart, and Back to Results.
Opening focuses Back to Results while the initial board is visible and the worker
prepares. Back or Escape closes the replay and returns focus to the results
heading.

The [browser replay check](../../tests/browser/replay.ts) checks full-board fit,
focus, and painted screenshots for the baseline, movement, bombs, explosions,
pause, restart, and a short window. It opens the replay with the browser offline.
Replay selects a walking sprite only when the recorded path contains actual
displacement. An idle publication can still carry a single position. The
live arena keeps roster sprite sheets and pickup art loaded for the first
offline replay, including poses and pickups the live presentation skipped.

Solid combat player collision changes the paths the server produces. The
workers still record and play authoritative positions and waypoints through the
existing schema. Playback does not re-simulate movement or check player contact.
Earlier recordings can therefore display overlapping players at their recorded
positions, and newer recordings reproduce resolved contact and separation.

The worker can restart from up to 64 already verified roots, reusing the open
controller's position beyond that prefix as needed. Restart after processing
a longer prefix releases the old controller and performs canonical preparation
again in the worker. The initial view returns immediately in either case.
The installed public replay API imports the whole recording when constructing
a controller, even when given a branded immutable recording object. It has no
reset method. The cache exists only while the overlay is open.

#### Approved local lossless capture — 2026-11-27

**Approved by Bader:** 2026-11-27 in the replay performance investigation, after
being shown measured full-snapshot growth. Approval is conditional on proving
replay state equality and preserving old recordings. **Reason:** On 15×15, the
old representation accounted 30.24 MB at only 43.5 logical seconds, threatening
the existing 64 MiB limit before a five-minute match could finish.

**Selected implementation:** `createMatchPatch` compares the previous confirmed
match state with the next publication normalized through the existing copy
helpers. A synchronous `patchMatch` action applies changed entity fields, explicit
removals and collection/field order; transitions remain ordered and every
publication retains its seq/tick/matchTimeMs root, even for an empty patch.
Start remains a full baseline and the final action remains a full snapshot.
The existing `match/1` actions retain their bodies for old recordings; the new
action is additive. Canonical Rel3c format/version and wire protocol are unchanged.
Old clients need not understand new local recordings; no sharing product is added.

**Checks:** Paired legacy/patch apps produce identical checkpoint bytes at every
publication in a real-rule four-player sequence, including detonation/destruction,
plus supplied removal/appearance/collection-field/order cases. Offline replay
compares each checkpoint again. Full-length two/four-client browser qualification,
legacy installed-recorder compatibility and memory checks are recorded in the
[performance report](../../reports/REPLAY_PERFORMANCE_FIX.md); pending checks there
remain qualification work. Owner: Bader; reviewers: Qasim (state/effects), Hussain
(publication/lifecycle). Resource limits and partial access below retain their
separate statuses.

The selected representation follows these losslessness constraints:

1. Create the match-only Rel3c app from the validated initial map, rules/config,
   participants/appearances, and complete authoritative state at match time 0,
   publication seq 0. Start session recording at a supported idle boundary before
   accepting subsequent updates. Keep screen/chat/network state, local prediction,
   input history, and live display queues outside this app's recorded state.
2. Keep the Approved full-snapshot network protocol. After validating context,
   sequence, and data, the client adapter compares the new authoritative snapshot
   with the previous accepted state and supplies only changed fields, entity
   additions/removals, and the complete ordered transition data to a synchronous
   match action. Initial static map/config need not be repeated in each payload;
   mutable blocks, player state, bombs, flames, pickups, and outcome must reconstruct
   exactly. This is the Approved local recording representation, not a switch to
   delta messages over WebSocket or a new server replay service.
3. Preserve each accepted publication's seq, tick, and match time, even when little
   state changes. Retain authoritative acknowledgements/effective movement data
   as required by the agreed state schema. Do not downsample publications, round
   coordinates, guess missing actions, or drop effects created and removed within
   one step. Snapshot differences alone cannot recover those effects; use the
   separately Approved transition-publication policy.
4. Use the same deterministic match actions for live confirmed state and replay.
   Verify conversion/reconstruction against every full snapshot in contract
   fixtures, including short-lived transitions and the final result. The actual
   compact payload schema and validation are implemented by `createMatchPatch`
   and `patchMatch`; their qualification evidence is in the performance report.
   Do not retain the full incoming snapshot inside the recorded action alongside
   its compact changes, which would defeat the representation's purpose.
5. Let the public recorder retain its own baseline/end/checkpoints and validated
   format. Compact action payloads reduce repeated data; they do not eliminate
   full-state checkpoint/hash work or establish a performance guarantee. Do not
   edit exported graphs or introduce a parallel recorder to bypass public limits.

#### Resource bounds and player-visible behavior

| Proposed setting | Initial choice and meaning |
| --- | --- |
| Duration | Capture through the authoritative final result, including the Approved five-minute timeout at 300,000 ms. No separate recording-time cutoff. Gameplay duration does not prove capture capacity or impose a wall-clock recording timeout |
| Recording mode | `session`: preserve the initial baseline and ordered prefix; never evict the beginning to make room for newer actions |
| Recorded data | Initial `maxBytes: 67108864` (64 MiB), the reference API's maximum accounted canonical wire budget per capture, including baseline/end, traces, metadata, and checkpoints. This is not a total-tab heap limit |
| Recorded work | Initial `maxActions: 100000`, the reference API's maximum charged-slot budget per capture. Nested actions and otherwise empty/time/input roots also charge slots; one publication need not equal one slot |
| Checkpoints | Initial `keyframeInterval: 600` charged slots, subject to profiling. This reduces checkpoint frequency compared with the default 64 without adding seeking |
| Retention | At most one current capture/partial prefix plus the previous complete recording. Only a verified complete new match replaces the previous complete recording. Release a partial prefix before starting the next match; no accumulating replay library |

These numbers are tuning proposals, not measured capacity. Compact payloads do
not remove trace/hash/checkpoint overhead or the hard action bound. Profile actual
heap/resource growth, including the previous complete recording, live capture,
encoding temporaries, exports/imports, and playback. Qualify demanding four-player
captures through the full five-minute logical duration; changing to longer matches
or chunked storage would require revisiting capacity and scope. At 60 steps/s, a
full-length match executes 18,000 steps; actual charged slots and bytes depend on
publications, actions/time roots, payloads, traces, and checkpoints.

| Situation | Proposed player-visible and retention behavior |
| --- | --- |
| Start capture | Establish the validated initial baseline before later accepted updates. Mount before recording or keep the capture app headless. Missing baseline remains unavailable; integration buffering must be bounded |
| Valid match end | Include the authoritative final result, stop at an idle boundary, and verify contiguous publications/transitions, versions, final state/time, and no limit loss. Enable Watch replay and replace the previous complete recording only when these checks pass |
| Action/byte limit with a valid prefix | Live play, input, and network delivery continue. Preserve the usable prefix from match start; do not restart midway or pretend later live updates were captured. On results, offer Watch recorded portion with its captured duration and an explicit recording-limit explanation |
| Partial playback | Show, for example, `Recorded first 3:20 of this 5:00 match.` Stop at the verified captured endpoint and explain that the remaining portion was not recorded. Keep the actual winner/draw on results; do not inject it or later damage into truncated playback. Offer partial playback only when a nonempty valid publication prefix exists |
| Missing history, invalid capture, or incompatibility | Keep the Approved unavailable/incomplete policy and honest reason. This proposal does not enable partial playback after a sequence gap or missing start. Failed encoding/capture and playback divergence remain errors, not successful partial matches |
| Previous complete recording | Preserve its actual match identity; never relabel it as the current partial match. No historical-library UI is introduced. Release a current partial prefix at next-match capture/session reset and dispose unused copies |
| Room expiry/Leave/rematch | Follow Approved local results/replay lifetime rules. Server room expiry cannot erase locally retained data; capture a new match with fresh context/state |
| Playback ends or closes | Dispose the controller/view and driver; release temporary decoded copies. Retain one representation of each allowed recording for Watch/Restart. Incompatibility/divergence stops playback with an explanation while results stay available |

Keep capture status/reasons and actual final-match metadata outside deterministic
recorded match state. Read recorder status and start/stop/export/clear only at
supported idle boundaries, not inside actions, reactive reads, render, or tick
hooks. Release the stopped app's logs after obtaining the retained representation;
avoid holding exported strings, decoded recordings, and discarded apps together
unnecessarily. Playback creation/import can still allocate and needs profiling.

#### Reference evidence and acceptance

**Framework reference inspected:** Optional local Rel3c checkout at commit
`4f6a329f5ae7fd320e6b9fc48a07ef6994c72973`, its public
[recording guide](https://github.com/l3acler/Rel3c/blob/4f6a329f5ae7fd320e6b9fc48a07ef6994c72973/docs/api/recording.md),
[replay guide](https://github.com/l3acler/Rel3c/blob/4f6a329f5ae7fd320e6b9fc48a07ef6994c72973/docs/api/replay.md),
`DOCUMENTATION.md`, game-replay example guide, and package public entry/exports.
This is reference evidence, not selection of the production dependency pin.
Recheck the chosen exact commit's public API before integration.

**Check actually run:** A headless public-entry probe on 2026-10-10 with two allowed
action slots and three confirmed updates verified that live state reached update
3, session capture stopped with `action-limit` after updates 1–2, and isolated
`step()` playback reached the recorded endpoint without divergence. This checked
prefix replay semantics on the reference checkout with local Node.js 26.3.0; it
did not qualify our capture format, selected Node 24, browsers, duration, or memory.
No game implementation or replay spike/evaluation files were added.

**Owner:** Bader. **Reviewers:** Qasim for state/effect completeness and Hussain for
ordered authoritative delivery. **Dependencies:** Agreed capture/action schemas,
Approved publication/recovery/replay policies, pinned public Rel3c integration,
actual payload fixtures, and browser performance qualification.

**Acceptance when implemented; checks pending:** Reconstruct every authoritative
fixture publication exactly from initial state plus compact actions, including
spawn/removal within one step. Replay representative two/four-player matches on
both maps offline and compare map, players, bombs, flames, pickups, lives, and final
outcome, including a five-minute timeout draw with survivors and a final-step
winner. Force small action/byte limits: live play/results continue, valid prefixes
remain watchable with the correct partial label/endpoint, and the previous complete
recording retains its identity. Test missing start/update/end, capture failure,
incompatible schema, and divergence without enabling misleading playback. Verify
Play/Pause/Restart/Back and complete-versus-partial promotion/cleanup across matches.
Profile busy full-five-minute captures and repeated matches, Chrome/Firefox frame intervals, p95
encoding/application/playback work, actual memory growth, and repeated-cycle
cleanup before validating budgets or the assignment's performance target.


## Installed recorder performance check — 2026-11-01

The user selected the published incremental-accounting Rel3c revision for the
game; the [exact pin and compatibility limit](ARCHITECTURE.md#published-recorder-fix-adoption--2026-11-01)
are recorded in ARCHITECTURE.md. Recording remains enabled with unchanged
application payloads and policy; the Proposed compact capture design above was
not adopted by this dependency update.

The same headless harness was run against the installed dependency: four idle
players on the real seeded 13 × 11 map, 60 logical rule steps/s, full authoritative
updates at 20/s, 1,200 publications (60 simulated seconds), current capture status
preflight plus match-schema action. Simulation and logging are outside timed
updates. Node 26.3.0/npm 11.16.0 on macOS 27.0.1; each window contains 200 updates.
The measured installed-revision run had no concurrent test/build benchmark.

| Logical time at window end | Previous pin median / p95 ms | Recorder-fix pin median / p95 ms |
| --- | ---: | ---: |
| 10 s | 7.09 / 12.30 | 1.15 / 2.18 |
| 30 s | 31.59 / 36.97 | 1.00 / 1.20 |
| 60 s | 68.96 / 75.51 | 1.01 / 1.16 |

Both retained all 1,200 records and approximately 23.69 MiB of accounted wire at
60 s; the improvement does not come from dropping history. The installed fix
removes the growing per-update accounting cost for this workload. The full game
suite (671 tests) includes real-client combat and offline final-world replay.
These are CPU/headless checks, not browser FPS or total-heap guarantees; demanding
combat, Chrome/Firefox input/paint/layout, long recordings and Node 24 remain
qualification work. Explicit export/import still process the complete recording.

## Replay performance investigation — 2026-11-27

The local installation still contained `c7ad9e2…` despite the existing project
pin to `d67b477…`. Its installed-lock metadata and recorder blob matched the old
revision. Reinstalling the unchanged lockfile restores the already selected
incremental-accounting implementation. Check/build/dev/start now reject an
installed revision that differs from the project pin. No new framework patch,
dependency reference or budget was selected by the reinstall. Bader separately
approved the local lossless representation above during this investigation.

Capture now recognizes `limit-reached` as inactive. Leaving/disposing a live
match releases its capture app; abandoning an unfinished match disposes logs
without exporting/importing them. The previous completed session replay remains
retained. Network start/update/end payloads and recorded order/times are unchanged;
local update action payloads now use the approved lossless patch representation.

The [investigation report](../../reports/REPLAY_PERFORMANCE_FIX.md) records current
browser/recorder measurements, tests, and remaining qualification limits.
The [Phase 2 report](../../reports/PERFORMANCE_PHASE_2.md) records replay open
and restart measurements after reusing timing from finalization validation. Bader
owns this replay change; Hussain reviews lifecycle and Qasim reviews authoritative
state reproduction. These review assignments do not assert review completion.
