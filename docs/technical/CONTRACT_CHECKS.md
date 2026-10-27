# Executable common contracts and event-schema handoff

**Decision status:** Uses already Approved common envelope/version/ID/numeric conventions.
**Implementation status:** Common helpers and fixtures implemented; a separate
WebSocket configuration factory has isolated transport checks. Application server
startup, configured local proxy and built serving are integrated with
connection UUID assignment, outbound nickname-entry sending, server nickname
admission, and room updates; event schemas, authorization, full lobby, and
game integration are not complete. See the
[runtime integration checks](ARCHITECTURE.md#local-runtime-configuration).
**Task owner:** Bader for this shared-contract preparation. **Reviewers:** Qasim and Hussain; review has not run.
**Dependencies:** Approved [CONVENTIONS.md](CONVENTIONS.md); exact event-field approval and setup before integration.

## Implemented subset

| Artifact | Purpose |
| --- | --- |
| [common.ts](../../src/shared/protocol/common.ts) | One browser/Node-compatible ES module for common preflight and Approved primitive formats |
| [common.json](../../tests/fixtures/contracts/common.json) | Shared positive/negative examples for envelope/version and ID formats |
| [common.test.ts](../../tests/contracts/common.test.ts) | Node built-in runner checks the fixtures and numeric boundaries |
| [connection.ts](../../src/shared/protocol/connection.ts), [connection.json](../../tests/fixtures/contracts/connection.json), and [connection.test.ts](../../tests/contracts/connection.test.ts) | Connection-only `player:connected` shape, using existing common preflight and UUID validation; see [its authorization/schema](MESSAGES.md#connection-identity-assignment) |
| [join.ts](../../src/shared/protocol/join.ts), [join.json](../../tests/fixtures/contracts/join.json), and [join.test.ts](../../tests/contracts/join.test.ts) | Existing outbound `player:join` shape/local blank check, plus inbound shape guard for authoritative nickname feedback |
| [nickname.ts](../../src/shared/nickname.ts) and [nickname.test.ts](../../tests/contracts/nickname.test.ts) | Approved Unicode normalization, characters, grapheme/byte limits, and normalized room-local comparison |
| [room.ts](../../src/shared/protocol/room.ts), [room.json](../../tests/fixtures/contracts/room.json), and [room.test.ts](../../tests/contracts/room.test.ts) | Exact join result, public room update, leave request, and error shapes for the [user-authorized membership slice](MESSAGES.md#implemented-room-membership-messages) |
| [game.ts](../../src/shared/protocol/game.ts) and [game.test.ts](../../tests/contracts/game.test.ts) | `player:move`, `game:start` and `game:update` shapes, forbidden client claims and normalizing readers for the [user-authorized movement slice](MESSAGES.md#implemented-movement-slice-c5); checks are in [MOVEMENT_CHECKS.md](MOVEMENT_CHECKS.md) |

`parseCommonMessage(text)` accepts only one JSON object with integer version 1,
a `namespace:event` string, an object payload, and finite numeric data.
It returns a local `{ ok: true, message }` after common preflight, or local
`invalid_message` / `unsupported_version` failure kinds. These are helper results,
not Approved wire error names or responses. Numeric JSON overflow is rejected.

`isPlayerId`, `isRoomId`, and `isMatchId` check their Approved UUID v4 syntax.
`isCounterId(value, prefix)` checks request/chat/entity prefix and canonical
positive digits; the Approved safe-integer bound is enforced for request/chat.
It does not allocate IDs, prove ownership, enforce lifetime, or execute duplicate
handling. Entity allocation limits still need separate agreement.
`isMilliseconds` accepts nonnegative finite numbers including fractions;
`isSequence` checks the Approved match-publication sequence's nonnegative
safe-integer format. It does not settle the Open input-sequence contract or
validate progression. Tick/publication/input sequences retain distinct contexts.

Successful preflight **does not authorize dispatch**. The helper intentionally
does not validate the event registry, request/context fields, payload schema,
membership/phase, map bounds, resource limits, or shared sequence progression.
Its tests explicitly show that an unknown event or spoofed lives can pass common
preflight: the later event/context validators must reject them before mutation.
Byte/rate budgets must be enforced by transport once their policy is agreed.
The [8 KiB client-message cap](INTERFACES.md#client-request-size-recommendation)
is Approved; the isolated WebSocket factory enforces its receiver cap, while
browser prevention and game/session integration remain pending. This common
helper does not count UTF-8 bytes or impose a receiver limit; success does not mean a message fits the Approved size policy.
The [incoming application-message allowance](INTERFACES.md#approved-incoming-message-rate)
was Approved by Bader on 2026-10-11; its transport implementation and tests remain
pending. Enforce it after the receiver size cap and before application text
conversion, parsing, and request registration. This standalone helper does not
enforce the allowance; a successful fixture is not evidence of rate-limit compliance.
No sockets, DOM, Rel3c APIs, dependencies, randomness, or timing drivers are added.

[TypeScript adoption](ARCHITECTURE.md#approved-typescript-adoption) was Approved
on 2026-10-11. The helpers and tests are now TypeScript with strict checking;
runtime validation and fixture behavior are retained. The migration setup and
checks are recorded in ARCHITECTURE.md; event dispatch remains unimplemented.

## Run and evidence

From the repository root, after `npm ci`:

```sh
npx tsx --test tests/contracts/common.test.ts
```

The command uses the [Node built-in test runner](https://nodejs.org/docs/latest-v24.x/api/test.html).
`tsx` executes TypeScript through the Node runner; `npm test` includes these checks.
On 2026-10-10, all 42 JavaScript helper tests passed on Node v26.3.0.
On 2026-10-11, all 42 migrated helper tests passed on Node 24.21.0 as part of
the 65-test suite in the root and a clean locked installation.
Full game Node 24 and Chrome/Firefox qualification remain pending;
this evidence does not qualify the game, WebSockets, Rel3c, or duplicate execution.

Acceptance for this subset: malformed/version-mismatched envelopes are separated;
binary/bundled input, non-finite numeric data, wrong UUID versions/variants,
noncanonical IDs, and unsafe request/chat counters fail; valid fractions and
safe sequence boundaries survive. The shared fixtures and tests record results.

## Event-schema handoff

The [final match outcome contract](MESSAGES.md#final-match-outcome-recommendation)
is Proposed. Its record fields, branch combinations, and final-state location
await approval; rule/wire/results/replay checks remain pending.

The [Leave request contract](MESSAGES.md#leave-request-recommendation) is Proposed.
Room context, final empty success data, stale-context rejection, and normal
closure ordering require approval; existing departure policies remain selected.
No Leave validator, dispatch, or browser behavior is implemented by this proposal.

The [host setting request contract](MESSAGES.md#host-setting-request-recommendation)
was Approved by Bader on 2026-10-12. Setter names/fields, success data, domain codes,
and shared setting fields are selected; validators, controls, and integration
checks remain pending.

The [chat delivery/history contract](MESSAGES.md#chat-delivery-and-history-recommendation)
was Approved by Bader on 2026-10-12. Event fields, admission history ordering,
acknowledgement/draft handling, and rejection codes are selected; implementing
validators/dispatch and the listed fixtures/browser checks remains pending.

The [movement/bomb request contracts](MESSAGES.md#movement-and-bomb-request-recommendation)
were Approved by Bader on 2026-10-12. Add fixtures for their context, fields,
feedback, and rejection cases when implementing validators/dispatch; those checks
and live integration remain pending. Remaining snapshot/entity schemas are separate.

The [browser connection/screen interfaces](INTERFACES.md#browser-connection-and-screen-interfaces-recommendation)
were Approved by Bader on 2026-10-11; no adapter implementation is implied.
The [request outcome response contract](MESSAGES.md#request-outcome-response-recommendation)
was Approved by Bader on 2026-10-11, including its event names, common final-result
fields, and protocol-error codes. Per-event success data/codes and outstanding
schemas/resource policies remain dependencies before complete dispatch integration.
The [lobby admission schema](MESSAGES.md#lobby-admission-request-recommendation) was
Approved by Bader on 2026-10-12. Its modes, success data, repeated-membership
handling, and join-specific codes are selected; validators/dispatch and the
listed admission/browser checks remain pending.

The [shared-validator strategy](INTERFACES.md#message-validation-strategy-recommendation)
is Approved by Bader on 2026-10-11: small TypeScript runtime validators and one event
registry, with shared
fixtures and server-only authorization. It does not make the existing common
preflight an event validator or approve any event fields.

For each event, complete the following before wiring a dispatcher or claiming a
client/server contract complete. Do not infer fields from Proposed MESSAGES examples.

1. Record approval in [MESSAGES.md](MESSAGES.md): event name, direction, allowed
   phase/context, required/optional fields and types, unknown-field handling,
   ID/ordering references, and success/failure/correlation behavior. Keep size,
   cache, and rate-limit dependencies explicit.
2. Add one shared pure validator under `src/shared/protocol/`; callers on both
   boundaries use the same schema definitions rather than copying field checks.
   Keep authorization/membership checks in the server context; shape alone grants no rights.
3. Add accepted/rejected fixtures under `tests/fixtures/contracts/`. Include
   missing/wrong-type/extra fields, wrong room/match/phase references, and duplicate
   semantics where relevant. Use the production map/rule settings when claiming
   a gameplay fixture, rather than the small illustrative protocol map.
4. Run focused Node checks, then real client/server integration. For snapshots,
   also verify order, short-lived transitions, recovery, and offline capture.
   Browser input/lifecycle and performance still require browser evidence.
5. Update the source's implementation/verification status, task acceptance, and
   links. Approval, implementation, and verification are separate facts.

Schema coding ownership is Approved: Hussain for event transport,
Qasim for rule/entity data, Bader for client application/replay; all three review.
Exact schemas, extra events, and integration are not settled by this preparation
task. [Exact runtime/dependency pins](ARCHITECTURE.md#approved-runtime-and-dependency-pins)
were separately Approved by Bader on 2026-10-11. The connection event and outbound
nickname-entry request above implement separate 2026-10-12 user requests; they do
not complete the pending admission/gameplay handoff.

## C3 chat validation and delivery

The user-authorized [C3 contract](MESSAGES.md#c3-room-chat-contract) is implemented
by the shared `chat.ts` event validators, server room/connection boundary and
existing Rel3c screen. Common preflight alone still grants no authority.
[CHAT_CHECKS.md](CHAT_CHECKS.md) records Unicode/byte boundaries, duplicate outcomes,
supplied-time rate limits, bounded history, independent sockets and browser UI
verification, with gameplay/rematch integration limitations.
