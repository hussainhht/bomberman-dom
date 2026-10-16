# C3 room chat implementation and checks

**Date:** 2026-10-16. **Owner:** Hussain. **Reviewers:** Bader and Qasim;
team review pending. **Authorization:** The user's six scoped lobby/chat tasks,
including the detailed history, request, validation, focus and lifecycle checks.
The working tree was clean before edits. No dependencies, gameplay, map/art,
replay, RV, persistence or unrelated feature work was added.

## Contract and behavior

The [C3 contract](MESSAGES.md#c3-room-chat-contract) was recorded before UI
implementation. It is finalized under this task's authorization, without
claiming formal team schema approval. It reuses `protocolVersion: 1`, the
connection's `req_N` counter, existing `request:result`/`system:error` wrappers,
room UUIDs and room-local `chat_N` identifiers.

- `chat:send` carries top-level `requestId` and `payload: { text }`. The server
  derives membership, player UUID and nickname from the active connection.
  Supported sender/room/message/time/order claims are rejected; harmless extra
  fields are ignored and never copied into state.
- `chat:message` carries `roomId`, monotonic `serverTimeMs`, and
  `payload: { messageId, playerId, nickname, text }`. Each receiver gets the same
  accepted record. The numeric message-ID suffix gives authoritative order.
- Accepted `request:result` carries the matching request ID and
  `{ status: "accepted", data: { roomId, messageId } }`. It never appends a row.
  Rejections carry `{ status: "rejected", code, message }`. Codes are
  `INVALID_REQUEST`, `NOT_IN_ROOM`, `CHAT_EMPTY`, `CHAT_TOO_LONG`,
  `CHAT_TOO_MANY_BYTES`, `CHAT_INVALID_TEXT`, `CHAT_RATE_LIMITED` and
  `CHAT_ID_EXHAUSTED`. Existing protocol failures retain `system:error` codes;
  raw internal exceptions are not sent.
- Newly admitted members get retained history in the existing private
  `player:joined.payload.chatHistory`. Each entry also contains `serverTimeMs`.
  Optional omission means empty history. History precedes subsequent live chat;
  existing members receive no replay. Duplicate join acknowledgements are ignored
  by the client so old history cannot replace newer entries.
- Server room state and client chat state each retain at most 100 entries.
  Deleting a room deletes its history. Sender UUID/name are copied at acceptance,
  so a new participant reusing a name cannot relabel old messages. New rooms and
  server-API rematches start empty at `chat_1`; failed transfer preserves history.
- Chat reuses the connection-wide greatest-seen request counter and existing
  256-record/30,000-ms completed-result cache. A normalized duplicate returns
  only its original outcome. It spends no token, allocates no ID and broadcasts
  nothing. Changed/stale IDs use `REQUEST_ID_CONFLICT`/`RESULT_UNAVAILABLE`.

## Validation, rate, rendering and lifetime

`validateChatText` applies the Approved NFC/whitespace/control/joining-character
rules. Nicknames and chat share `visibleCharacters` (`Intl.Segmenter`, grapheme
clusters) and `utf8Bytes` (`TextEncoder`, checked against Node `Buffer.byteLength`
in boundary tests). Both the 200-grapheme and 800-byte bounds apply after
normalization. Combining sequences test byte failures with just one/two visible
characters. Invalid input is rejected without truncation or markup parsing.

One bucket belongs to each connection's existing request handler. Supplied
monotonic receipt time refills a capacity of three at one token per 2,000 ms.
It stores equivalent credit in refill milliseconds to avoid token rounding at
the exact boundary. Membership/text validation precede spending. Only acceptance
spends a token or allocates a message ID. Transfers preserve allowance; fresh
manual connections follow the existing new-UUID policy. There are no rate timers,
client authoritative limits, resend queues or automatic reconnections.

The existing Rel3c app owns chat state/actions, keyed message rows, text/value
bindings and all form/text/keyboard/focus handlers. Incoming data is validated
and copied through the existing session subscriber; chat opens no socket or
subscription of its own. Nickname and message each have isolated `dir="auto"`
text bindings. Send and Enter submit once, Shift+Enter adds no newline, and
composition/repeated Enter cannot send accidentally. One pending chat request
disables Send; acceptance clears only the submitted draft, preserving newer
edits. Rejection/send failure/disconnection keeps the draft.

Chat's keyboard handler stops key propagation to parent Rel3c gameplay scopes;
focus changes call the supplied `clearGameplayInput` command and expose
`chat.focused`. Escape uses a scope-owned normal callback to move focus after the
keyboard event ends. Keyboard reset events keep propagating so focusout cleanup
runs. Disposal cancels scheduled focus work and all framework-owned listeners.
Leaving clears room history/pending state; retired socket callbacks cannot update
a new session. Actual movement controls still need to wire the reset command,
honor focus, ignore repeats until a fresh press, and send the Approved stop intention.

## Files changed

| Files | Change |
| --- | --- |
| [shared/chat.ts](../../src/shared/chat.ts), [shared/text.ts](../../src/shared/text.ts), [nickname.ts](../../src/shared/nickname.ts) | Canonical chat validation; reuse grapheme/byte measurements without changing nickname policy |
| [protocol/chat.ts](../../src/shared/protocol/chat.ts), [protocol/room.ts](../../src/shared/protocol/room.ts) | Shared chat/history/result types, constructors and runtime guards; additive admission history |
| [server/chat.ts](../../src/server/chat.ts), [rooms.ts](../../src/server/rooms.ts), [websocket.ts](../../src/server/websocket.ts) | Supplied-time connection bucket, room-owned bounded history, validated/authorized deduplicated delivery |
| [requests.ts](../../src/client/network/requests.ts), [connection.ts](../../src/client/network/connection.ts), [main.ts](../../src/client/main.ts) | Shared-counter sends, one pending operation, normalized current-context receipt and application actions |
| [nickname screen](../../src/client/screens/nickname.ts), [styles.css](../../src/client/styles.css) | Existing app's safe keyed chat list, input/Send/feedback, lifecycle and focus boundary |
| [contract tests](../../tests/contracts/chat.test.ts), [server tests](../../tests/server/chat.test.ts), [client tests](../../tests/client/chat.test.ts) | 28 focused tests described below |
| [existing nickname tests](../../tests/client/nickname.test.ts), [existing connection tests](../../tests/client/connection.test.ts) | Expected initial state includes local chat state |
| [README](../../README.md), [docs index](../README.md), [PRD](../product/PRD.md), [game rules](../product/GAME_RULES.md), [plan](../planning/PROJECT_PLAN.md), [decision checklist](../planning/OPEN_DECISIONS.md), [interfaces](INTERFACES.md), [conventions](CONVENTIONS.md), [messages](MESSAGES.md), [contract checks](CONTRACT_CHECKS.md), this record | Contract/status/evidence links and scoped completion limits |

## Verification

Commands actually run from the repository root (logs and scratch browser harness
under `/tmp/bombing-bad-c3-*`):

```sh
npx tsx --test tests/contracts/chat.test.ts tests/server/chat.test.ts tests/client/chat.test.ts
npx tsx --test 'tests/server/*.test.ts'
npm test
npm run check
npm run build
node --import tsx /tmp/bombing-bad-c2-server.mts
python3 /tmp/bombing-bad-c3-browser.py
python3 /tmp/bombing-bad-c3-doc-check.py
git diff --check
```

| Check | Result |
| --- | --- |
| Focused chat/protocol/client/server tests | 28 passed; none failed, cancelled or skipped |
| Server suite | 148 passed; none failed, cancelled or skipped |
| Full project suite | 311 passed; none failed, cancelled or skipped |
| Strict TypeScript | Passed all three checker configurations |
| Production build | Passed; 61 modules transformed |
| Changed documentation links/anchors and whitespace | Passed |

Focused tests cover shapes/authority claims, correlated success/errors, duplicate
and expired request results, 199/200/201 graphemes and 799/800/801 bytes, NFC,
Arabic/Latin/emoji/joining characters, controls/invalid Unicode, literal markup,
exact supplied-time burst/refill/cap, no history/broadcast on rejection, independent
sockets/rooms, latest 100 and numeric ordering, private joining history, sender
name reuse, playing/results access, failed and successful server rematch transfer,
unchanged session allowance, draft edits/acceptance/failure, one pending send,
foreign results/live messages, Leave and retired sockets. Counter exhaustion is
guarded but not reached by a runtime test.

**Browser environment:** Linux, Node **24.18.0**, npm **11.16.0**, Chrome
**153.0.8010.52** via installed Python Playwright, Firefox **157.0.1** via installed
geckodriver; Chrome viewport 1366 × 900 and the Firefox headless default window. The existing scratch HTTP/Vite middleware harness
imports the real server modules and `/ws` transport with production monotonic
time. It adds no committed browser dependencies or product test endpoints.

Both browsers passed native typing/click/Enter with three same-room clients and
one client in an isolated room, identical rendered chat, retained admission history, Arabic
and emoji, literal script/image payloads without inserted elements, stable first
chat/roster nodes, Shift+Enter, synthetic composition suppression, real server
rate rejection with preserved draft, Leave and fresh-room clearing. Chrome
collected no page errors. Firefox assertions passed without a page-error
collection claim. A separate public-Rel3c parent keyboard fixture passed held-key
reset, arrow/Space suppression, Escape, fresh-press/repeat behavior, pending-send
blocking and inert disposed handlers in both browsers. This is an input-boundary
fixture, not gameplay integration. Real OS IMEs are not qualified.

Browser verification found and fixed Escape's nested focus event and reset-event
propagation. Earlier scratch harness failures involved Vite's old module URL,
reading disposed fixture state and Snap driver cleanup; the final harness uses
the driver's Snap profile for process cleanup. These failures are not counted as
passing runs. No Rel3c internals were changed.

## Todo guidance and remaining limits

No tracked `Todo.md` exists in this checkout. The existing local ignored
`Todo projet.md` was preserved. Safe C3 implementation checks to mark `[x]` with
this record: chat list; text box/Send; Rel3c text rendering; server character/byte
validation; burst/refill; latest 100; failure draft preservation; room isolation
and historical identity; supplied-time limits; separate Chrome/Firefox UI checks.

History/ack/error schemas are finalized and used under the user's instruction;
mark that implementation prerequisite complete only with this authorization note.
Formal Bader/Qasim schema review is still pending. Keep full C3, live gameplay
shortcut/elimination integration and actual rematch UI/history acceptance open.
The server/API behavior and fixture checks above do not complete those features.

There is no new open field choice for this scoped chat implementation. Remaining
protocol/integration work includes formal shared schema review, the existing join
acknowledgement's planned migration to `request:result`, rematch/transfer wire/UI
work, gameplay/input integration and broader queue/backpressure/abuse budgets.
Uncorrelated protocol errors cannot prove which uncertain pending operation
settled; the UI preserves its draft and never automatically resends it. Performance,
cross-machine play, actual eliminated gameplay, replay, real OS IMEs and the exact
`.nvmrc` Node patch are unverified. No full-game/R04 sign-off is claimed.
