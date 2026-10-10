# Interfaces between the browser, server, and game rules

**Decision status:** Mixed; each topic marks its Approved, Proposed, or Open choices.
**Implementation status:** Common-contract helpers implemented; game/transport/Rel3c integration not started.
**Maintainer:** Bader. **Reviewers:** Qasim and Hussain; coding ownership remains Proposed.

This is the contract entry point and module-boundary document. Read the topic
needed for your task; detailed decisions have one source below. Proposed payload
examples never approve fields, extra event names, or gameplay behavior.
Use the [status guide](../planning/OPEN_DECISIONS.md#decision-status-guide) and
[document authority/task map](../README.md#document-authority).

Contents:

- [Contract documents](#contract-documents)
- [1. Responsibilities and first integration](#1-responsibilities-and-first-integration)
- [6. How the server calls game rules](#6-how-the-server-calls-game-rules)
- [7. Validation, failures, and lifecycle](#7-validation-failures-and-lifecycle)
- [Message validation and failures](#message-validation-and-failures)
- [9. Review decisions and acceptance checks](#9-review-decisions-and-acceptance-checks)

## Contract documents

| Document | Read for |
| --- | --- |
| [CONVENTIONS.md](CONVENTIONS.md) | Envelope/version, authority, IDs, coordinate units, request duplication, and chat identity |
| [TIMING.md](TIMING.md) | Clock domains, input expiry, simulation, catch-up, and heartbeat |
| [MATCH_SYNC.md](MATCH_SYNC.md) | Approved publication/order/recovery and Proposed movement display |
| [MESSAGES.md](MESSAGES.md) | Proposed requests/responses and illustrative room/match/entity data |
| [REPLAY.md](REPLAY.md) | Rel3c state boundary, capture, and playback |
| [CONTRACT_CHECKS.md](CONTRACT_CHECKS.md) | Implemented common helpers, fixtures, real check commands, and event-schema handoff |

## 1. Responsibilities and first integration

Under the confirmed authoritative-server approach, with proposed module ownership:

| Part / proposed owner          | Receives                                                                  | Produces                                                               |
| ------------------------------ | ------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Browser display/input — Bader | Validated authoritative match data                                        | Movement and bomb intentions; Rel3c-driven DOM display; replay capture |
| Connections/screens — Hussain | Browser requests; game-rule results                                       | Room membership, chat, shared countdown, messages to browsers          |
| Game rules — Qasim            | Initial configuration, seeded randomness, identified inputs, logical time | Valid positions, map/entities, lives, pickups, and match outcome       |

The server identifies the sender from their connection. A client cannot choose
another player's ID, position, lives, pickup result, or victory. Game rules do
not receive sockets or DOM objects; server transport does not duplicate rules.

The first integration is joining, room chat, and synchronized movement with
placeholders. Bader can use sample snapshots, Qasim can use supplied inputs/time,
and Hussain can use temporary rule functions. Replace those examples with real
modules at the Day 4 gate. Real two-session testing is needed to finish that gate.

## 6. How the server calls game rules

These are conceptual operations, not implemented exports or Rel3c methods.
The selected backend is JavaScript ES modules on Node.js 24. Agree actual
JavaScript signatures before module integration; selecting the stack does not
approve the payloads or function boundaries below.

| Operation               | Supplied input                                                                                               | Returned information                                                                       |
| ----------------------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| Create match            | Match/player IDs, agreed character assignments, selected layout, approved rules/configuration, seed          | Initial authoritative state and deterministic random-generator state                       |
| Advance match           | Previous state/random-generator state, validated identified inputs in accepted order, next logical time/tick | Next state/random-generator state, accepted/rejected input results, optional final outcome |
| Obtain display snapshot | Authoritative state                                                                                          | Serializable map/state data using [MESSAGES.md](MESSAGES.md#5-initial-match-and-authoritative-updates)                                                |

Normalized gameplay input includes `playerId` assigned by the server, `inputSeq`,
the intention and its fields, and a server-assigned accepted order/tick. External
values such as detected disconnects are supplied as ordered inputs and follow the
approved forfeiture policy. Game functions read no ambient clock or randomness and perform
no network effects. The server advances each simulation interval exactly once,
then publishes the results. Lobby/chat timers remain in room/session handling.

Qasim implements the approved bomb blocking, chain reactions, in-place recovery /
protection, upgrades, and outcome rules and step order in GAME_RULES.md once module
boundaries/setup dependencies are ready. Movement rules are approved in section 4
of GAME_RULES.md; shared map rules are approved in section 7, while exact wall
layouts and remaining interface choices are pending. The
transport passes results through rather than inventing those rules.

## 7. Validation, failures, and lifecycle

### Message validation and failures

Validate JSON shape/version, required fields, finite numeric values, enums,
message size, membership, current match/phase, and input order on both boundaries.
Reject unsupported payload fields rather than trusting client authority.
Message bounds, rate limits, and disconnection thresholds for invalid/abusive
requests need agreement. Lost-connection detection follows the Approved heartbeat policy in TIMING.md.

Proposed request failure format, using the additional event `system:error`:

```json
{
  "protocolVersion": 1,
  "type": "system:error",
  "requestId": "req_4",
  "payload": {
    "code": "BOMB_CAPACITY_REACHED",
    "message": "All your bombs are already placed."
  }
}
```

Candidate codes include `INVALID_MESSAGE`, `UNSUPPORTED_VERSION`,
`INVALID_NICKNAME`, `ROOM_FULL`, and `MATCH_NOT_ACTIVE`. Correlate parseable
requests by `requestId`; use `null` if it cannot be read. These unicast errors
do not consume match sequence numbers or mutate recorded match state.
Do not silently retry a bomb request as a new input. Follow
[Approved manual recovery](../product/LOBBIES.md#approved-connection-recovery):
preserve nickname/code drafts, require explicit fresh admission, and defer
automatic reconnect/resume. Exact error/detection schemas remain Open. For results-screen connection loss,
the approved POST_MATCH.md fallback preserves local results/replay and offers
nickname entry to join using a fresh connection. Active-match
reconnect/grace periods are excluded by the approved gameplay policy.

The [Approved match ordering/recovery policy](MATCH_SYNC.md#approved-match-update-ordering-and-snapshot-recovery)
uses valid full snapshots to recover on the same healthy connection.
Ignore stale context; mark missed history incomplete for replay. Missing initial
data requests a complete baseline. Actual loss or bounded recovery failure uses
Approved manual rejoining. Recovery schemas, extra events, and exact budgets
remain Open; implementation and verification remain pending.

Chat focus and lost focus clear held gameplay keys. Send `direction: "none"`
when connected; the Approved server stale-input timeout covers failed delivery
under the [movement-delivery policy](TIMING.md#approved-movement-delivery).
Scope input handlers, timers, subscriptions, animations, and connections to their
actual owners: changing screens alone should not close a session-owned socket.
Dispose them when their owning scope ends, and clear room/match timers and input
queues when those scopes end. A new match has a distinct match ID and fresh
gameplay state; healthy continuing connections retain their player UUIDs.

## 9. Review decisions and acceptance checks

The confirmed decisions in [CONVENTIONS.md](CONVENTIONS.md) are already recorded. Before approving the
remaining version 1 details, record status, approver, date, reason, and affected
examples for each. Proposed payloads/conventions above are not approvals.

| Decision still needed                                                        | Proposed coordinator                  | What it blocks                                       |
| ---------------------------------------------------------------------------- | ------------------------------------- | ---------------------------------------------------- |
| Exact runtime/dependency pins, Rel3c commit, setup verification, actual JavaScript module signatures; technology choices are approved in ARCHITECTURE.md | Bader + all three | Portable setup and implemented boundaries |
| Schemas, extra events, publication, rates, clock synchronization, input ordering, and limits; coordinate units/anchors and player/room/match/entity/request/chat ID contracts are Approved; numeric request-cache budgets remain Open | All three | Reliable integration, countdown, and complete replay |
| Evaluator confirmation of the selected provisional lobby policy in GAME_RULES.md | Bader obtains evaluator clarification | Final lobby policy/R04 sign-off |
| Map layouts, RV role, appearance IDs/selection schemas; visible identity is Approved; host map choice/defaults/lock are Approved in GAME_RULES.md section 9 and character selection behavior in ASSETS.md section 8 | Bader + Qasim + Hussain | Final initial-match data and artwork mapping |
| Map layouts and input sequence/schema details; movement delivery is Approved in TIMING.md and movement/bomb/damage/upgrade/outcome rules in GAME_RULES.md | Qasim + team | Rule integration and representative fixtures |
| Chat and post-match message schemas remain Open. Manual recovery and heartbeat/disconnect detection are Approved; automatic reconnect/session restoration is deferred. Room chat rules, nickname uniqueness/format/editing, POST_MATCH.md's rematch/transfer/reset/cleanup/manual results fallback, and active-match forfeiture/no reconnect are Approved; countdown joins/leaves are Provisional | Hussain + team | Session transitions and connection handling |

Document review passes when all three can explain one join → movement request →
rule result → update example using the same IDs, coordinates, and time units,
and unresolved decisions have named coordinators. This is separate from runtime
verification, which has not been performed.

Checks to carry into TEST_PLAN.md as implementation arrives:

- **Bader + Hussain:** Two separate clients join, chat, send movement, and receive
  the same authoritative position through the real modules at M1.
- **Qasim + Bader:** A player at `(1.5, 1.5)` renders in cell `(1, 1)`; corners,
  collisions, and entity identity agree between rules and display.
- **Hussain + Qasim:** Malformed/spoofed/duplicate inputs cannot change another
  player or apply one bomb twice; full rooms and agreed countdown cases pass.
- **Hussain + Bader:** Player/room IDs are server-generated UUIDs, nicknames never
  identify a player, positions use the agreed axes, all timers use ms, and every
  message name follows `namespace:event`.
- **All three:** Four clients agree on map, bombs, flames, pickups, lives, and final
  result; late/duplicate/wrong-match updates and disconnect policies are checked.
- **Bader, reviewed by Qasim/Hussain:** Latest complete replay works without a live
  server, preserves short-lived effects, matches final state, and handles capture
  limits/gaps clearly; controls and cleanup pass.
- **All three:** Profile representative four-player live play and replay in Chrome
  and Firefox, including bandwidth, recording size, frame intervals, dropped
  frames, and resource growth across repeated matches. Approve rates/format from
  evidence, not this example contract.
