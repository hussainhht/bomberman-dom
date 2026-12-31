# 03 · Migration risks and checks

> **Historical.** Written for Session 1. The first server was removed afterwards; the current
> state is in [Session 2](../session-2-cleanup/11_FINAL_REPORT.md).

The requested HTTP migration authorizes Express. It leaves the project's
[decision statuses](../../docs/planning/OPEN_DECISIONS.md) and
[R01–R14 acceptance criteria](../../docs/product/PRD.md) intact. These are
risks identified from the original revision, before any comparison results.

## Where compatibility can break

| Risk | What to preserve or check |
| --- | --- |
| Express dispatch defaults | Exercise queries, trailing slash, mixed case, automatic HEAD, OPTIONS, non-GET methods, invalid escapes, encoded delimiters and a missing frontend. Compare exact JSON headers and empty error bodies |
| Unintended frontend access | Decode once. Retain root containment after realpath, including symlink escapes. Only known screens map to index. Compare file bytes, gzip variants, exact ETag matches, HEAD and immutable hashed assets |
| Upgrade handling | Keep one server and exactly one upgrade owner. Verify `/ws?...`, retired paths, 8,192-byte cap, disabled per-message deflate and isolation of receiver errors. Requests and WS upgrades have separate failure paths |
| Duplicate dispatch | Route the production socket through the live orchestrator only. Neither transport-only tests nor historical connection fixtures should acquire a second session or publish duplicate events |
| Request retention | The lower-level dispatcher and live pause controls each retain up to 256 completed results for 30 seconds per connection. Live combat deduplicates pending player/request pairs. Do not assume that every live event replays a cached result. Never retry a bomb automatically |
| Identity and seat transfer | Derive identities from the active connection. Check old connections cannot affect a resumed match, pending intentions are forgotten on departure, waiting private requests withdraw, held seats expire and unrelated rooms keep receiving updates |
| Timing and replay | Capture receipt time before dispatch. Keep one fair scheduler, due-input order, tick-derived match time, path accumulation, pause deadlines, ordered publications and terminal cleanup. Replay must work offline after results |
| Shutdown and startup failure | Test occupied ports, missing build, multiple instances, close while connected, repeated close and a fresh bind. Baseline anonymous server/socket listeners complicate selective disposal. Check for late callbacks and upgrades after shutdown starts |
| Load and memory | Measure active players separately from open sockets. Observe pending steps, discarded steps, buffers, delay and room counts after seat holds. Compare repeated runs on one machine. Disclose client CPU when using same-process peers |
| Invitations and browsers | Preserve wildcard address selection, `/share-origin`, proxy routing and native WebSocket. Loopback and mocked interface tests leave cross-machine LAN and physical rendering unqualified |

## Existing differences from design records

- [GAME_RULES](../../docs/product/GAME_RULES.md) retains a Provisional start
  policy. The December update and [LOBBIES](../../docs/product/LOBBIES.md)
  describe the implemented 60-second wait, Ready, discovery, seat recovery
  and bot behavior. Keep the live code's behavior. The 20-second assignment
  wording still requires R04 clarification.
- [POST_MATCH](../../docs/product/POST_MATCH.md) approves 60-second results
  cleanup. In the live code this duration instead bounds rematch reservations.
  Connected members can keep results alive. The historical path implements
  expiry. Adding a new live expiry event would change the current client
  contract described in [MESSAGES](../../docs/technical/MESSAGES.md).
- [INTERFACES](../../docs/technical/INTERFACES.md) documents Approved targets
  including 32 connections, eight active and 16 retained rooms, inbound rate
  limits and a slow-client budget. The baseline live path enforces per-room
  capacity, chat allowance, queue and payload bounds, without implementing
  all of those process-wide controls. Tests beyond those targets are local
  stress observations. They do not raise supported capacity.
- Treat [CONVENTIONS](../../docs/technical/CONVENTIONS.md),
  [TIMING](../../docs/technical/TIMING.md) and
  [MATCH_SYNC](../../docs/technical/MATCH_SYNC.md) as section-specific
  decisions. The [networking handoff](../../docs/technical/HUSSAIN_NETWORKING.md)
  and [contract tests](../../docs/technical/CONTRACT_CHECKS.md) include
  historical or isolated paths. Passing those checks alone does not validate
  the production process.

## Verification map

The original revision has 106 tracked `*.test.ts` files, including 29
server, 12 contract and 10 game files. These counts are inventory, independent
of the number of test cases actually run.

- Server application, routing and startup tests cover the real entry point,
  file containment, Vite proxy, retired routes and shutdown. Extend coverage
  for framework defaults and listener ownership before extraction.
- Contracts exercise malformed envelopes, IDs, authority claims, nickname,
  chat, clock, lobby, movement and lifecycle. Live server suites cover seats,
  discovery, hybrid rooms, timing, pause, rematch and match events. The game
  tests cover maps, collision, movement, bombs, power-ups, bots, abilities and
  standings. Preserve these alongside client session, keyboard and replay
  tests. [REPLAY](../../docs/technical/REPLAY.md) defines capture and
  playback boundaries.
- Four npm browser suites cover multiplayer, lobby, Classic and replay.
  Additional scripts target fullscreen, menus, collision, contact and voting.
  Exercise a complete synchronized browser session and inspect errors,
  delivery, frames and cleanup separately.
- [Phase 2](../PERFORMANCE_PHASE_2.md) found frame misses and wall-time
  drift. [Phase 3](../PHASE_3_STABILITY_REPORT.md) introduced elapsed-time
  scheduling and worker-owned replay. [Earlier replay measurements](../REPLAY_PERFORMANCE_FIX.md)
  explain why recording should remain enabled in demanding browser runs.
  None of these historical measurements is the migration baseline.
- `scripts/perf/server-timing.mjs` instruments `broadcastToRoom` and
  `onMatchTick` directly. Preserve the instrumentation or adapt it on both
  comparison arms. It samples real loopback peers in the server process.
  The build, browser, matrix, recorder, checkpoint and lifecycle scripts
  additionally rely on prepared bundles, browser tooling or IPC. Keep
  recording diagnostics distinct from normal startup performance.
