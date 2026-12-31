# C3 room chat implementation and checks

> Historical record. The server described here was removed on 2026-12-31
> (commit 3dbed29); its files and commands no longer exist. See the
> [current server modules](ARCHITECTURE.md#current-server-modules).
> Live tests: [server/room-chat.test.ts](../../tests/server/room-chat.test.ts),
> [contracts/chat.test.ts](../../tests/contracts/chat.test.ts),
> [client/local-chat.test.ts](../../tests/client/local-chat.test.ts).
> The Approved text rules, rate limit and history size it checks are still in force
> ([GAME_RULES.md](../product/GAME_RULES.md#approved-room-chat-rules)); the live contract is in
> [MESSAGES.md](MESSAGES.md#c3-room-chat-contract).

This record describes the original preview chat. For the connected lobby,
arena and results after the consolidation, see [shared room chat](ROOM_CHAT_UI.md).

**Date:** 2026-10-16. **Owner:** Hussain. **Reviewers:** Bader and Qasim;
team review pending. **Authorization:** The user's six scoped lobby/chat tasks,
including the detailed history, request, validation, focus and lifecycle checks.
The working tree was clean before edits. No dependencies, gameplay, map/art,
replay, RV, persistence or unrelated feature work was added.

The [remaining C3 audit](#remaining-c3-audit) below records the follow-up request
and supersedes the initial Todo guidance where indicated.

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
| `protocol/chat.ts`, `protocol/room.ts` | Shared chat/history/result types, constructors and runtime guards; additive admission history |
| [server/chat.ts](../../src/server/chat.ts), `rooms.ts`, `websocket.ts` | Supplied-time connection bucket, room-owned bounded history, validated/authorized deduplicated delivery |
| Former preview adapter `src/client/network/requests.ts`, [connection.ts](../../src/client/network/connection.ts), [main.ts](../../src/client/main.ts) | Shared-counter sends, one pending operation, normalized current-context receipt and application actions |
| Former preview files `src/client/screens/nickname.ts` and `src/client/styles.css` | Preview app's safe keyed chat list, input/Send/feedback, lifecycle and focus boundary |
| [contract tests](../../tests/contracts/chat.test.ts), `server tests` and former preview client tests | 28 focused tests at the time of this check |
| Former preview nickname tests and [connection tests](../../tests/client/connection.test.ts) | Expected initial state includes local chat state |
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
The formal team schema review never took place and is
[no longer required](../planning/OPEN_DECISIONS.md#one-owner--2026-12-31). Keep full C3, live gameplay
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

<a id="remaining-c3-audit"></a>

## Remaining C3 audit

**Date:** 2026-10-16. **Authorization:** Follow-up request limited to the six
remaining C3 checks; the user explicitly selected `Todo projet.md` when the
missing `Todo.md` was clarified. All pre-existing tracked/untracked changes and
previously checked local Todo items were preserved. No new protocol, membership
store, dependencies, gameplay, replay, art or rematch UI was introduced.

| Requested task | Status and evidence |
| --- | --- |
| Keep the latest 100 messages | **ALREADY IMPLEMENTED — verification PASS.** Expanded real-socket checks assert exact retained IDs at 100, 101, 102 and 150. Invalid/malformed requests leave full history unchanged. Both browsers sent 150 accepted messages through the real handler and checked server history, state and DOM at 100/101/150; evicted rows disconnect and retained rows keep identity |
| Waiting/countdown/playing/eliminated/results shared channel | **BLOCKED as a whole.** Waiting/countdown/playing/results pass real sockets and both browsers, and results membership/history expire at exactly 60 seconds. The handler uses roster membership only, with no lives/gameplay status predicate. There is no elimination model or rule integration in this checkout, so actual eliminated send/read cannot be verified and the box remains open |
| Preserve draft on failure | **ALREADY IMPLEMENTED — verification PASS.** Each agreed rejection code, protocol rejection, pending/uncertain delivery, phase changes and manual edited retry are checked. Browser rate rejection and results-expiry rejection preserve drafts; only matching accepted outcomes clear the submitted draft |
| Isolate rooms and preserve historical identity | **ALREADY IMPLEMENTED — verification PASS.** Bidirectional independent rooms, each room's late history, removed-member denial, retired sockets, Host transfer, reordered roster and sender-name reuse are covered. Both browsers show original sender labels after sender departure and new Host; the other room receives none of those messages |
| Rematch chat history | **BLOCKED as a whole.** Server-API and reducer boundaries pass: empty destination, failed transfer preserves source, late return gets destination history, source results remain independent, room cleanup and same-connection allowance. There is no Play again request/handler/UI, and the current browser adapter rejects a different room ID in `player:joined` ([connection boundary](../../src/client/network/connection.ts)). A request-correlated C7 admission/confirmation flow is still required; reducer fixtures do not prove it |
| Chat focus clears gameplay input and prevents shortcuts | **BLOCKED as a whole; scoped lifecycle fix PASS.** Chat keyboard propagation, focus/blur resets, WASD/arrows/Space suppression, Enter, Escape, pending-send prevention, fresh-press behavior and disposal pass a public-Rel3c parent fixture in both browsers. Window-blur/hidden keyboard resets now also call the existing clear command. Production startup supplies no `clearGameplayInput`, and there is no input controller or movement/bomb protocol, so stopping actual movement/network intentions is unverified |

**Implementation:** The only production change in this follow-up is in the
the former nickname/chat screen: a semantic keyboard
reset from window blur/hidden invokes the existing optional `clearGameplayInput`
command. Ordinary focus exits continue through the existing focusout handler;
reset propagation remains intact. No unmanaged keyboard listeners were added.
The eventual gameplay owner must wire the command, cancel held refreshes, send
stop, and require fresh input. The fixture is not a substitute for that integration.

**History and identity:** The server room-owned array drops its oldest entry
before appending the 101st retained message, and never resets the allocation
counter on eviction. Client keyed rows do the same. Private `player:joined`
history is validated, copied, ordered by numeric chat counter and capped at 100;
it is delivered before later live messages and never replayed to existing members.
Same-ID history/live packets are ignored. Acknowledgement and delivered message
are separate packets; the browser harness waits for both before asserting DOM.
Accepted entries copy the authoritative UUID, canonical nickname, message ID and
server time, independent of current roster lookup. Room changes clear reducer
history only at the provided confirmation boundary. Failed/pending transfer
fixtures leave source history intact, but transport/UI rematch remains blocked.

**Files changed in this follow-up only:**

- The former `src/client/screens/nickname.ts` contained the reset hook fix.
- `tests/server/chat.test.ts`: expanded 150-message
  checks and three new integration tests for phases/expiry, simultaneous rooms,
  sender identity/removal and late rematch return.
- The former `tests/client/chat.test.ts` added thirteen tests
  covering exact history, eight rejection codes, uncertain delivery, historical
  identity, reducer transfer and retired-session filtering.
- This record and local ignored `Todo projet.md`: evidence and exactly three
  newly checked C3 items. Existing application/contract work from the previous
  request was retained.

**Commands actually run** (logs under `/tmp/bombing-bad-c3-remaining-*`):

```sh
npx tsx --test tests/server/chat.test.ts
npx tsx --test tests/contracts/chat.test.ts tests/server/chat.test.ts tests/client/chat.test.ts
npx tsx --test 'tests/server/*.test.ts'
npx tsx --test tests/server/rematch.test.ts
npm test
npm run check
npm run build
node --import tsx /tmp/bombing-bad-c3-remaining-server.mts
python3 /tmp/bombing-bad-c3-remaining-browser.py
C3_BROWSER=firefox python3 /tmp/bombing-bad-c3-remaining-browser.py
python3 /tmp/bombing-bad-c3-doc-check.py
git diff --check
```

| Final check | Result |
| --- | --- |
| Focused chat/contract/client suites | 44 passed, 0 failed/cancelled/skipped |
| Room/server suites | 151 passed, 0 failed/cancelled/skipped |
| Explicit rematch suite | 20 passed, 0 failed/cancelled/skipped |
| Full suite | 327 passed, 0 failed/cancelled/skipped |
| TypeScript and production build | Passed; 61 modules transformed |
| Documentation links/anchors and whitespace | Passed |
| Checklist comparison against initial local copy | Exactly the three requested verified boxes below changed; all other checkbox lines preserved |

**Browser checks actually performed:** Chrome 153.0.8010.52 (1366 × 900) and
Firefox 157.0.1 (headless default window), Linux, Node 24.18.0, npm 11.16.0.
Existing Python Playwright/geckodriver wrappers were reused. An isolated scratch
HTTP/Vite harness imports the unchanged production server modules and injects
monotonic time; test-only control routes exist only in `/tmp`, not the product.
Each browser exercised independent WebSocket sessions in two simultaneous rooms,
150 accepted UI submissions, exact server/state/DOM bounds, retained node reuse,
evicted node removal, bounded private joining history followed by live delivery,
Host transfer and original labels after departure, phase transitions and results
expiry/denial/cleanup. Chat input/safe-text/error behavior and the parent input
fixture also passed. Chrome collected no page errors; Firefox assertions passed
without a page-error collection claim. Synthetic composition/window-blur and
mock gameplay input are explicitly fixture evidence, not actual OS IME/gameplay.

Initial harness assertions were corrected to wait for the render frame and the
separate delivery after acknowledgement. Firefox needed its surviving window
selected before opening the next scenario. Chrome completed the extended checks
in the combined run; Firefox completed them in the subsequent successful
Firefox-only command. Those harness failures are not reported as passing runs.

**Exact Todo changes from `[ ]` to `[x]`:**

```md
- [x] Keep the latest 100 messages
- [x] Preserve the draft on failure
- [x] Isolate rooms and keep historical sender identity
```

The other three requested boxes, the C3 parent, and unrelated checkboxes remain
unchanged. The separate limits/UI checklist items were not ticked by this request.
Remaining dependencies are the elimination/gameplay owner, movement/bomb input
and stop protocol, and the request-correlated rematch wire/UI contract under
[POST_MATCH.md](../product/POST_MATCH.md). Results-expiry notification/UI handling
also remains C7 work: server access is revoked now, while the current client
learns rejection when it tries to send. No full C3/gameplay/rematch sign-off,
performance or cross-machine qualification is claimed.

## Final C3 audit — Supplied-time limits and Chrome/Firefox UI verification

**Date:** 2026-10-16. **Owner:** Hussain. **Reviewers:** Bader and Qasim;
team review pending. **Authorization:** User verification request for the two
remaining C3 chat checklist items:
1. Limits verified with supplied time (no ambient clock)
2. UI verified in separate Chrome and Firefox sessions

### 1. Limits verified with supplied time (no ambient clock) — PASS

**Clock audit and time entry:**
- Core deterministic rate-limit calculation in [src/server/chat.ts](../../src/server/chat.ts)
  (`createChatAllowance`, `checkChatAllowance`) depends strictly on supplied
  monotonic timestamps (`nowMs: number`). No direct ambient clock calls
  (`Date.now()`, `new Date()`, `performance.now()`, `setTimeout`, or hidden global clocks)
  exist inside the rate-limit calculation.
- Real monotonic server time enters at the networking transport boundary:
  in `src/server/websocket.ts` (`handleRoomRequests`)
  and `src/server/connections.ts` (`trackConnections`),
  where `nowMs()` defaults to `performance.now()`. On message receipt,
  `const receivedAtMs = nowMs()` captures receipt time and passes it directly
  to `chatAllowance.spend(receivedAtMs)`.
- In deterministic tests, time is injected via `trackConnections` (`() => time`)
  and controlled explicitly via `f.at(timestamp)`. Zero tests use `setTimeout`,
  sleep, or wall clocks.

**Deterministic test scenarios (tests/server/chat.test.ts):**
- **Scenario A (Initial burst):** At supplied t = 10000, sends #1, #2, #3 accepted;
  send #4 immediately rejected with `CHAT_RATE_LIMITED`.
- **Scenario B (1,999 ms boundary):** At t = 11999 (1,999 ms from burst), send is
  rejected with `CHAT_RATE_LIMITED`.
- **Scenario C (2,000 ms boundary):** At t = 12000 (2,000 ms from burst), exactly
  one send is accepted (`chat_4`), and immediate second send at t = 12000 is rejected.
- **Scenario D (Fractional refill):** At t = 11000 (+1000 ms), fractional allowance
  is +0.5 tokens; send is rejected with `CHAT_RATE_LIMITED` without spending.
- **Scenario E (Capacity cap):** After long idle period (t = 200_000), allowance restores
  to exactly 3, never 4, 5, or 100 (3 sends succeed, 4th fails).
- **Scenario F (No reset on room/phase change):** Exhausting allowance in waiting
  preserves the rate limit across countdown, playing, finished/results, and rematch
  transfer to a new room. At t = 41000, destination send is rejected immediately;
  after refill at t = 42500, send succeeds in destination.
- **Scenario G (Invalid message immunity):** Invalid/rejected messages (empty, invalid text,
  >200 graphemes, >800 bytes) fail before rate check and do not consume allowance.
- **Scenario H (Rate-limited behavior):** Rate-limited messages are not stored in history,
  not broadcast to room peers, and generate no authoritative chat message.

### 2. UI verified in separate Chrome and Firefox sessions — PASS

**Environment and browsers:**
- Operating System: Linux x86_64
- Node.js: 24.18.0, npm: 11.16.0
- Google Chrome: 153.0.8010.52 (via Playwright chromium with independent contexts)
- Mozilla Firefox: 157.0.1 (via geckodriver 0.37.1 with independent session)
- Test server: Vite SPA middleware + Node HTTP + WebSocket server (`/tmp/bombing-bad-c3-final-server.mts`)
- Verification test runner: Python Playwright + WebDriver (`/tmp/bombing-bad-c3-browser-checks.py`)

**Scenarios verified:**
- **Check 1 (Basic Chat):** Chrome Client A and Client B join same room. A sends "hello".
  Both see "Walter: hello" with correct nickname and text, no duplicate rows.
  Firefox joins room by code and receives retained history ("Walter: hello"). -> **PASS**
- **Check 2 (Cross-Browser Delivery):** Firefox sends "hello from firefox". Firefox,
  Chrome A, and Chrome B all receive it. Chrome sends "hello from chrome". Firefox receives it. -> **PASS**
- **Check 3 (Chat Input Safety):** In Chrome and Firefox, typing "wasd", arrow keys, Space,
  and Enter inside `#chat-input` does not trigger arena movement or bomb placement. -> **PASS**
- **Check 4 (Held Input Clearing):** In Chrome and Firefox, holding W while focusing chat
  stops movement (`clearGameplayInput` invoked); typing in chat and leaving focus (Escape)
  does not resume movement; old repeat events are ignored; fresh key press resumes movement. -> **PASS**
- **Check 5 (Failure Draft):** Sending 3 valid messages exhausts rate limit; 4th attempt
  triggers server `CHAT_RATE_LIMITED`; failure feedback is displayed; rejected message is not
  added to chat; draft is preserved in `#chat-input`; player edits draft and successfully
  sends after refill, clearing draft and feedback in Chrome and Firefox. -> **PASS**
- **Check 6 (100 Message History):** Room populated to 150 messages; Chrome verifies DOM
  retains exactly 100 rows at 100, 101, and 150 messages; old message 1 is detached from DOM;
  Firefox joins populated room and renders exact latest 100 messages (51..150) without duplicate rows. -> **PASS**
- **Check 7 (Arabic / Latin / Emoji):** Representative messages ("Hello", "مرحبا",
  "Hello مرحبا", "👋💣", literal `<script>` and `<img>` tags) sent and verified in Chrome
  and Firefox; text direction isolated with `dir="auto"`; HTML rendered literally without element creation. -> **PASS**
- **Check 8 (Room Isolation):** Chrome A and Firefox in Room A; Chrome C in Room B.
  Messages sent in Room A are not received in Room B; messages sent in Room B are not received in Room A. -> **PASS**

### 3. Exact Todo changes

In `Todo projet.md`:

```md
- [x] Limits verified with supplied time (no ambient clock)
- [x] UI verified in separate Chrome and Firefox sessions
```
