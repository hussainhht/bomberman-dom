# Lobby admission implementation and checks

**Date:** 2026-10-12. **Authorization:** User requested implementation and verification
of Public Quick play assignment, Private lobby creation, and Admission by room code.
**Owner:** Hussain's lobby/server track, implemented through this request.
**Reviewers:** Bader and Qasim; team review remains pending.
**Sources:** [LOBBIES.md](../product/LOBBIES.md),
[GAME_RULES.md](../product/GAME_RULES.md#6-approved-room-assignment-and-full-room-behavior),
[POST_MATCH.md](../product/POST_MATCH.md), and
[MESSAGES.md](MESSAGES.md#implemented-lobby-entry-paths).

## Behavior and implementation boundary

Before this change, `player:join` validated/normalized nicknames, selected the
oldest waiting room or created one, acknowledged membership, and broadcast a
room-local roster. One connection had one membership; leaving/closing cleaned
membership and empty rooms. Server/API rematches already protected accepted
nicknames and seats and atomically transferred eligible identities.

Public/private visibility, codes and their live registry, initial/transfer Host,
countdown admission transitions, explicit private/code requests, and a waiting
view were missing. These are now implemented using the existing room mutation,
WebSocket envelope, nickname helper, connection identity, and Rel3c app.

- Quick play keeps `player:join`. Apply due deadlines, then choose the first
  eligible **public** room in server Map insertion order. Waiting/countdown rooms
  need an unreserved slot and a strictly future countdown deadline. A conflict
  with that room's normalized nickname rejects without choosing another room.
  When no candidate exists, create a public room and admit its first member.
- `room:create` creates a **private** room and admits its creator as initial Host.
  Validation precedes allocation. A failed allocation or admission leaves no
  new room, code mapping, Host, membership, nickname claim, or room deadline.
- `room:join` normalizes only surrounding whitespace and ASCII lowercase code
  letters, then targets the corresponding live public/private room. Invalid,
  missing/expired, full/reserved, playing/finished, and other-room membership
  failures are explicit; they never invoke Quick play.
- `room-codes.ts` uses Node `crypto.randomInt` for six independent selections from
  `ABCDEFGHJKLMNPQRSTUVWXYZ`. Room creation checks a server-only live
  `code -> room UUID` Map with at most 16 candidates total, including the first.
  It never overwrites a mapping. Deletion removes it; no historical code registry
  is retained. Rematch API creation inherits visibility and excludes the source
  code even if its room was deleted.
- The first admitted member hosts; departure transfers Host to the earliest
  remaining member. Public/private status, code, phase, players, Host and deadline
  come from the server. No visibility/map-control requests or manual Start are added.
- Selection, deadline processing, eligibility recheck, nickname/seat insertion,
  and timer changes run synchronously with no `await`. Socket sends follow commit.
  A second last-slot request sees four members; a code request fails and Quick
  play chooses another eligible public room. This applies to the selected single
  Node process, without a database/distributed locking claim.
- Supplied monotonic time drives provisional wait/countdown transitions. A late
  maintenance callback catches up without extending deadlines. Countdown expiry
  marks the room `playing` and closes admission; gameplay initialization remains
  separate unfinished work. Departures cancel deadlines below two members.
- Per-connection request registration retains a greatest-seen counter and up to
  256 completed outcomes, including rejections, each expired at exactly 30,000 ms
  after completion (Approved by Bader on 2026-10-11; aligned on 2026-10-14, after
  these checks were first recorded under a user-selected latest-result-only
  stand-in). Matching normalized duplicates replay the retained outcome without
  renewing it; changed meaning is rejected with `REQUEST_ID_CONFLICT`; evicted or
  expired IDs report `RESULT_UNAVAILABLE` and cannot execute. Unknown additive
  authority fields are ignored. Close releases the result records. The
  256-record and exact 30,000 ms bounds have no focused automated check yet.
- The existing Rel3c screen exposes Quick play, Create lobby and a separate code
  form (including Enter). Failures preserve both drafts. On authoritative update
  the waiting view shows code/Copy code, visibility, Host, count and roster/phase.
  Clipboard failure leaves selectable text and reports manual copying. Leave and
  manual Connect reuse the session lifecycle; no automatic reconnect is added.

## Automated coverage

[Server room tests](../../tests/server/lobbies.test.ts) cover ordering, public/private
eligibility, full/closed phases, racing Quick play and private creation, shared
nickname validation/uniqueness, rematch seat/name protections, deadlines, host
transfer, code normalization, unknown/deleted/expired targets, no fallback,
repeated membership, live uniqueness, bounded collision allocation, creation
failure/rollback, and cleanup. The 15-collision test succeeds on candidate 16;
16 collisions fail without candidate 17 or leaked room/member/deadline/code.

[Real WebSocket tests](../../tests/server/lobby-admission.test.ts) exercise all
three entry paths through `/ws`, server-generated identities/room UUIDs, directional
validation/forged fields, room isolation, retained-result deduplication/rejection
caching, unavailable old IDs, concurrent last-slot admission, failed allocation retry, Host
transfer/deletion, maintenance and exactly-at-deadline closure. Existing
`player:join`, `player:joined`, `room:update`, `player:leave`, `system:error`,
connection, nickname, rematch, and byte-limit checks remain in the suite.

[Protocol tests](../../tests/contracts/lobby.test.ts) verify new request shapes,
direction, error schemas, malformed metadata and legacy version-1 membership
snapshot compatibility. Client request/network/state tests verify one socket and
counter, send/byte guards, code normalization, draft retention, authoritative
metadata, and close cleanup. Old tests that reused an ID for different intentions
now use fresh IDs, matching the Approved duplicate policy; their original input,
nickname, capacity and cleanup assertions are retained.

## Verification record

Environment: Linux, Node **24.18.0**, npm **11.16.0**, pinned Rel3c
`c7ad9e2b90a2a9b727673e2cab2f8cdb0885e5be`, Chrome **153.0.8010.52**,
Firefox **157.0.1**. Only Node 24.18.0 is installed; the `.nvmrc` patch
**24.21.0** has not been qualified by these checks.

Final commands/results are recorded below; browser/suite logs are local diagnostic artifacts.

## Limits

This completes the three admission paths, not all of C2 or R04. The provisional
lobby timing still needs Bader's evaluator clarification. The later countdown and host-control checks below cover the numeric clock and
waiting-page settings. Full Los Pollos art/walking/RV, character selection, chat,
room revisions, heartbeat, rate/room/cache-byte/outbound
budgets, gameplay start/state, rematch protocol/UI, and replay remain pending.
Tests use localhost; cross-machine and gameplay/performance qualification remain
submission work. The rematch API checks do not claim a playable rematch UI.

## Final checks and commands

All three admission paths passed final verification on 2026-10-12.

| Check | Result |
| --- | --- |
| Focused lobby/join/membership/rematch/contracts/client tests | 151 passed, 0 failed |
| Full project test suite | 222 passed, 0 failed, 0 skipped |
| TypeScript | `npm run check` passed |
| Frontend production build | `npm run build` passed; 54 modules transformed |
| Chrome and Firefox | All scenarios below passed through real browser inputs and `/ws` |
| Documentation local links/anchors | Passed |
| Whitespace/conflicts | `git diff --check` passed |
| Formatter/linter | No formatter/linter script or configuration is present; no such check claimed |

Exact verification commands (log redirection omitted where it only saved output):

```sh
npx tsx --test tests/server/lobbies.test.ts
npx tsx --test tests/server/lobby-admission.test.ts
npx tsx --test tests/server/lobbies.test.ts tests/server/lobby-admission.test.ts tests/server/rooms.test.ts tests/server/join.test.ts tests/server/rematch.test.ts tests/contracts/join.test.ts tests/contracts/nickname.test.ts tests/contracts/room.test.ts tests/contracts/lobby.test.ts tests/client/*.test.ts
npm run check
npm test
npm run build
git diff --check
python3 /tmp/bombing-bad-lobby-doc-check.py
```

Browser processes and final verification command:

```sh
npm start
npm run dev
google-chrome --headless=new --no-sandbox --disable-dev-shm-usage --remote-debugging-port=9227 --remote-allow-origins=http://127.0.0.1:9227 --user-data-dir=/tmp/bombing-bad-lobby-chrome about:blank
geckodriver --host 127.0.0.1 --port 4447
python3 /tmp/bombing-bad-lobby-browser-check.py
```

The local `/tmp` harness/logs are diagnostic artifacts, not dependencies or
committed application code. Earlier harness runs were corrected for Vite module
identity, viewport scrolling and Firefox native key release/clearing; final runs
used real keyboard/button input. Both browsers passed blank input, private
creation/Host/code, Quick play excluding private rooms, public/private code entry,
normalized nickname conflict preserving drafts, lowercase/outer-whitespace code
and Enter, full/invalid/unknown targets without fallback, deliberate Quick play
retry, four-player rosters/countdown, fifth-player routing, Copy code feedback,
Leave/Host transfer/stable code, and manual fresh-connection code rejoining.

- [x] Public Quick play assignment
- [x] Private lobby creation
- [x] Admission by room code

## Changed file manifest

- [README.md](../../README.md)
- [docs/README.md](../../docs/README.md)
- [docs/planning/OPEN_DECISIONS.md](../../docs/planning/OPEN_DECISIONS.md)
- [docs/planning/PROJECT_PLAN.md](../../docs/planning/PROJECT_PLAN.md)
- [docs/product/GAME_RULES.md](../../docs/product/GAME_RULES.md)
- [docs/product/LOBBIES.md](../../docs/product/LOBBIES.md)
- [docs/product/POST_MATCH.md](../../docs/product/POST_MATCH.md)
- [docs/technical/ARCHITECTURE.md](../../docs/technical/ARCHITECTURE.md)
- [docs/technical/CONVENTIONS.md](../../docs/technical/CONVENTIONS.md)
- [docs/technical/INTERFACES.md](../../docs/technical/INTERFACES.md)
- [docs/technical/LOBBY_ADMISSION_CHECKS.md](../../docs/technical/LOBBY_ADMISSION_CHECKS.md)
- [docs/technical/MESSAGES.md](../../docs/technical/MESSAGES.md)
- [src/client/main.ts](../../src/client/main.ts)
- [src/client/network/connection.ts](../../src/client/network/connection.ts)
- [src/client/network/requests.ts](../../src/client/network/requests.ts)
- [src/client/screens/nickname.ts](../../src/client/screens/nickname.ts)
- [src/client/styles.css](../../src/client/styles.css)
- [src/server/connections.ts](../../src/server/connections.ts)
- [src/server/room-codes.ts](../../src/server/room-codes.ts)
- [src/server/rooms.ts](../../src/server/rooms.ts)
- [src/server/websocket.ts](../../src/server/websocket.ts)
- [src/shared/protocol/connection.ts](../../src/shared/protocol/connection.ts) — formatting-only workspace change preserved
- [src/shared/protocol/join.ts](../../src/shared/protocol/join.ts)
- [src/shared/protocol/room.ts](../../src/shared/protocol/room.ts)
- [src/shared/room-code.ts](../../src/shared/room-code.ts)
- [src/shared/types.ts](../../src/shared/types.ts)
- [tests/client/connection.test.ts](../../tests/client/connection.test.ts)
- [tests/client/nickname.test.ts](../../tests/client/nickname.test.ts)
- [tests/client/requests.test.ts](../../tests/client/requests.test.ts)
- [tests/contracts/lobby.test.ts](../../tests/contracts/lobby.test.ts)
- [tests/contracts/room.test.ts](../../tests/contracts/room.test.ts)
- [tests/fixtures/contracts/room.json](../../tests/fixtures/contracts/room.json)
- [tests/server/join.test.ts](../../tests/server/join.test.ts)
- [tests/server/lobbies.test.ts](../../tests/server/lobbies.test.ts)
- [tests/server/lobby-admission.test.ts](../../tests/server/lobby-admission.test.ts)
- [tests/server/rooms.test.ts](../../tests/server/rooms.test.ts)

## Waiting-page roster display

**Date:** 2026-10-14. **Authorization:** User requested the "Waiting page: player names"
stage only. No countdown clock, chat, lobby movement, map/character choice or gameplay.
**Reviewers:** Bader and Qasim; team review remains pending.

No protocol or server change was needed. The existing `room:update` already carries the
committed roster and `hostPlayerId`, the server publishes it to every member of that
room after each join, `player:leave` and close, and rejects a fifth member. The client
already validated it and passed plain data to `showRoom`. This stage changes only how
the Rel3c waiting view presents that state in
[nickname.ts](../../src/client/screens/nickname.ts) and
[styles.css](../../src/client/styles.css):

- A "Waiting for players" heading (uppercased by CSS) and `Players n / 4`, using the
  shared `MAX_PLAYERS`.
- One keyed row per member (key = internal player ID, nickname rendered as text with
  `dir="auto"`). The Host badge is a `when` on `hostPlayerId`, so a Host transfer
  toggles the badge without recreating rows.
- A second keyed region of `Waiting...` rows for open seats, never numbered; no
  P1–P4 labels.
- Room code/Copy code, visibility, phase text and Leave are kept, now below the roster.

Added [client tests](../../tests/client/nickname.test.ts): the roster in state follows
successive updates including departure and Host transfer and stays JSON-serializable,
and a five-member update is rejected, keeping the last valid roster.

**Real-browser evidence.** Each player was a separate browser context/session with its own
WebSocket, using real typing and clicks. The production build was served by an isolated
scratch server importing the unmodified `src/server` modules (the repository's own
`npm start` server was not touched); the Vite dev-proxy path was not exercised.

| Scenario | Chromium 151, Chrome 153 | Firefox 157.0.1 |
| --- | --- | --- |
| 1 player: `Players 1 / 4`, one Host | passed | passed |
| 2, 3, 4 players: identical names/count in every browser, exactly one Host | passed | passed |
| Closing a non-host browser; Leave lobby button; closing the Host (Host transfers) | passed | closing a non-host and the Host only |
| Fifth player lands in a separate room and is shown nowhere in the full room | passed | not run |
| Private code room and two public rooms see only their own names | passed | not run |
| Existing roster row node reused across later updates; RTL nickname has `dir="auto"` | passed | not run |

Chromium and Chrome ran the same 24 assertions with no console or page errors; the
Firefox run asserted 6 scenarios. Local harness scripts lived in the session scratch
directory and are not committed.

**Limits.** Localhost only; no cross-machine run. Placeholder styling, not Los Pollos
artwork. The 20-second/10-second timers are server-side and the view still shows only
phase text, not a synchronized clock. Chat, character selection and host controls remain
pending. Firefox did not run the room-isolation and fifth-player scenarios.

## Waiting-page player count, room code, and countdown

**Date:** 2026-10-14. **Authorization:** User requested the three waiting-page stages
"player count out of four", "approved six-letter code with a Copy code button" and
"countdown" only. No chat, map/character choice, lobby movement, RV animation,
gameplay or replay. **Reviewers:** Bader and Qasim; team review remains pending.
This supersedes the roster section's remark that the view shows only phase text.

**Already present.** The server already owned the six-letter code (16-candidate
allocation, live registry), membership, the 20,000/10,000 ms transitions and admission
closure, and `room:update` already carried `code`, `players`, `phase` and `deadlineMs`.
Those were reused unchanged; no room or timer logic was rewritten.

**Added.**

- **Count:** `Players n / 4` is derived from the committed roster length, with no
  separate counter.
- **Code panel:** "Room code" label, the code as large selectable text (one click selects
  exactly the six letters) and Copy code. The button label changes to `Copied!` for
  2,000 ms only after `navigator.clipboard.writeText` resolves; a rejection or missing
  API shows "Select the room code and copy it manually." and never claims success. A late
  result after leaving the room is ignored; the copy timer is disposed with the view.
- **Countdown:** the `countdown` phase shows `Game starts in N`, `Starting...` at zero, or
  `Synchronizing clock...` when no usable clock estimate exists (no invented deadline).
  One display ticker (100 ms, in [countdown.ts](../../src/client/countdown.ts)) runs in a
  Rel3c keyed scope per deadline and is stopped on cancellation, a replaced deadline, the
  phase change, leaving the page and disposal. For an unchanged deadline the estimate is
  never allowed to lengthen the number. The waiting period shows no countdown. Reaching zero
  only waits for the server's next phase.
- **Clock alignment:** deadlines are on the server's monotonic clock (Approved in
  TIMING.md), so a browser cannot subtract its own clock from them. The Approved
  four-timestamp probe is implemented in [clock.ts](../../src/client/network/clock.ts):
  one outstanding probe, five initial samples spaced at least 250 ms, a refresh every
  5,000 ms, a 2,000 ms response deadline, at most eight samples evicted after 30,000 ms,
  lowest round trip preferred (newest on ties), probes suspended while the tab is hidden
  and calibration restarted on return. Wire fields: [MESSAGES.md](MESSAGES.md#implemented-clock-probe).
  Using `Date.now()` was not adopted: it would contradict the Approved monotonic
  clock and still need an offset, since browser wall clocks differ from the server's.

**Automated checks (all passed).** `npm test` 247 passed, 0 failed (224 before this
change); the 23 new tests are
[contracts/clock](../../tests/contracts/clock.test.ts) (probe schemas),
[client/clock](../../tests/client/clock.test.ts) (offset sign, handling-time subtraction,
invalid/late/duplicate/timed-out replies, selection, eviction, cadence, hidden tab, stop),
[client/countdown](../../tests/client/countdown.test.ts) (rounding, non-increasing display,
idempotent stop, deadline-keyed reset, payload guards) and
[server/countdown-sync](../../tests/server/countdown-sync.test.ts). The last runs real
sockets with four clients whose local clock origins differ by up to 90,000,000 ms and
covers: one player without a timer; the second starting the wait; a third not moving the
deadline; a fourth during the wait starting the countdown; wait expiry with two players
(deadline = wait deadline + 10,000 ms); a third and a fourth joining mid-countdown with
the deadline unchanged; the server closing admission and refusing a late join; a
departure leaving two keeping the deadline; dropping below two cancelling and a new pair
getting a fresh wait; and two rooms keeping separate codes, counts and deadlines. Two
deliberate regressions in `membershipChanged` (third join resetting the wait; a join
during countdown resetting it) each made these tests fail, then the code was restored.
`npm run check`, `npm run build` (57 modules) and `git diff --check` passed. Three existing
whole-state assertions gained the two new display fields.

**Real-browser checks.** Environment: Linux, Node 24.18.0, Vite 8.3.4 dev server with the
`/ws` proxy, Chrome **153.0.8010.52** (Playwright 1.62 driving real clicks/typing) and
Firefox **157.0.1** (geckodriver 0.37.1 native element input). A scratch server importing
the unmodified `src/server` modules ran on spare ports because an older repository
server was already listening on 8080. Every player was a separate browser context or
Firefox session with its own socket and clock origin. Each page logged text changes with
`Date.now()`; all pages share the machine clock, so the logs compare directly.

| Scenario | Result |
| --- | --- |
| One player: `Players 1 / 4`, six-letter code from the approved alphabet, "Waiting for another player.", no countdown | Chrome passed |
| Second joins by code: both `Players 2 / 4`, same code, no final countdown during the wait | Chrome passed |
| Third joins during the wait: `Players 3 / 4`, still no countdown | Chrome passed |
| Fourth joins during the wait: all four `Players 4 / 4`, countdown starts immediately (8.3 s after the second player); every second shown on all four within 37 ms; no value ever increased; match start seen within 1 ms | Chrome passed |
| Mixed room, two Chrome and two Firefox: every second within 35 ms; match start within 8 ms | Passed |
| Two players only: countdown began 19.9 s after the second player, both at `10`; spreads at most 3 ms; match start at 29.9 s | Chrome passed |
| Three players, fourth joins at `Game starts in 7`: all four `Players 4 / 4` and `6`, not `10`; match start at 30.1 s | Chrome passed |
| Three players, one leaves during countdown: `Players 2 / 4`, countdown continued downward | Chrome passed |
| Second leaves too: `Players 1 / 4`, "Waiting for another player.", no match started 12 s later; a new second player gets a fresh wait (countdown began 20.7 s after) | Chrome passed |
| Copy code: clipboard holds exactly the six letters; `Copied!` then `Copy code` after about 2 s; one click selects the exact code | Chrome (clipboard read back); Firefox (pasted into the code box with the keyboard: exact code) |
| Clipboard rejected or absent: manual-copy message, label stays `Copy code`, no success claim | Chrome (both); Firefox (rejection) |
| No page or console errors on any Chrome session (the production build was compiled but not browser-tested; these runs used the Vite dev server) | Passed |

The Chrome run asserted 51 checks and the mixed/Firefox run 13, all passed. Scenarios ran
concurrently in separate private lobbies, which also showed that updates stay in their
room. Harness scripts lived in the session scratch directory and are not committed.

**Limits.** Localhost only; no cross-machine run, so real-network clock error is
unmeasured. The 50 ms estimation-accuracy target under controlled 50/100/200 ms
round trips, jitter and asymmetric delay was **not** tested (loopback agreement was
within 37 ms). Hidden-tab behaviour is covered by fake-clock unit tests, not real
background tabs. The server publishes phase changes on its existing 1,000 ms maintenance
tick, so a transition can reach clients up to 1 s after its deadline (the deadline itself
is exact and admission closes on time). The Clipboard API needs a secure context, so a
page opened over plain HTTP on a LAN address falls back to manual copying. LOBBIES.md also
suggests showing time remaining during the waiting period; this task shows none, as
requested. The 20 s/10 s policy is still Provisional pending evaluator clarification
(GAME_RULES.md section 2); nothing here records that approval. Firefox did not repeat the
timer-cancellation scenarios.

## Host label and host-only lobby controls

**Date:** 2026-10-15. **Authorization:** User requested only the waiting-page Host
label and host-only destination/visibility controls. **Owner:** Hussain's lobby/server
track; reviewers Bader and Qasim, team review pending. The implemented scoped
[message extension](MESSAGES.md#implemented-lobby-host-controls) follows the existing
version-1 protocol, public Rel3c bindings/lifecycle and Approved host/map policies.
No gameplay, art, RV, chat or replay feature was added.

**Implemented:** The existing server-owned Host assignment/earliest-admission
transfer is preserved. The compact Host badge now follows the nickname in its
stable keyed row. All clients display the server's accepted map and visibility
through selected buttons; guests see disabled controls. The current Host can edit
map only while waiting, and visibility while waiting/counting down. Due deadlines
are applied before authorization; neither a stale enabled button nor a forged
request can bypass the countdown-start map lock. Cancellation below two players
retains the map and restores editing in waiting. New rooms default to Lab; the
existing rematch API retains the finished map. Code, members/reservations, other
settings and deadlines survive control changes. Public/Private immediately affects
Quick play eligibility while retaining code admission.

Controls share the session socket/request counter and existing bounded duplicate
registry. Final control outcomes use the Approved `request:result` wrapper; room
updates remain the sole selection authority. Client result correlation is bounded
to 32 unsettled controls and checks original room/session context; stale results
cannot overwrite settings. No extra subscription, timer or application lifecycle
was introduced. View-owned event handlers use Rel3c's existing scope disposal.

**Automated checks:** `npm test` passed **265 tests, 0 failed, 0 skipped** (247 before
this slice). Four new contract tests, ten real-socket integration tests and four
client tests cover:

- Shared map/visibility IDs, request/result validation, forbidden identity/Host
  claims, invalid values/context and additive/legacy snapshot compatibility.
- Initial Host and Lab default; two clients seeing identical accepted settings;
  non-host/non-member/invalid requests preserving authoritative state.
- Both visibility directions preserving code/roster/wait/countdown deadlines;
  Quick play exclusion/inclusion and continued private code admission.
- Four-client countdown lock, exact wait/start boundaries, stale map rejection,
  Leave/disconnect Host transfer preserving the countdown, cancellation/unlock,
  cached duplicates/conflicts/rejected-ID reuse, empty-room cleanup and rematch
  default/first-returnee Host at the existing server API boundary.
- Shared request counter, bounded result correlation/failed sends, ignored
  unrelated/old-context/session results, normalized feedback and no optimistic
  setting mutation; validated Rel3c state/identity and exit cleanup.

`npm run check`, `npm run build` (58 modules) and `git diff --check` passed.
All 482 local links/anchors in the ten changed Markdown files passed validation.
Existing admission,
nickname, countdown, clock, membership/rematch and transport checks also passed.
The focused new contract/socket command is:

```sh
npx tsx --test tests/contracts/lobby-controls.test.ts tests/server/lobby-controls.test.ts
```

**Browser checks:** Linux, Node **24.18.0**, Chrome **153.0.8010.52** driven by
Playwright **1.63.0**, Firefox **157.0.1** driven by geckodriver **0.37.1**, at
1366 × 900. Scratch harnesses imported the unchanged server modules with Vite
middleware on an isolated localhost port; browser checks used native clicks and
text input. Harnesses/screenshots remain local diagnostic artifacts outside the repo.

| Scenario | Result |
| --- | --- |
| Exactly one Host badge alongside the same nickname on every client; no P1–P4 labels; guest buttons disabled; both map/visibility values synchronize | Chrome (four separate contexts) and Firefox (two separate pages/sockets) passed |
| Malicious guest map request using the adapter receives server rejection; selection stays unchanged | Chrome passed; both control types/non-member cases also covered by real-socket tests |
| Map changes, Public/Private toggles preserve code, roster and wait deadline | Chrome passed; Firefox checked synchronized values and unchanged code |
| Countdown disables map buttons; an adapter request bypassing disabled UI is rejected; Host visibility remains editable without changing countdown deadline | Chrome passed |
| Host leaves during countdown: badge moves to earliest remaining member, visibility controls transfer, map stays locked and deadline stays unchanged | Chrome passed |
| Leaving below two cancels countdown, retains map and restores Host map controls | Chrome passed |
| Host leaves during waiting: new Host receives badge and enabled controls, then changes map | Firefox passed |
| Keyed retained player row keeps its DOM node across settings and Host updates | Chrome passed |
| Leave returns to entry with nickname retained; Arabic nickname survives transfer/Leave | Chrome/Firefox passed; Arabic checked in Firefox |
| Page errors | None in Chrome; Firefox rendering/input assertions passed (no console-error collection claimed) |

Visual inspection confirmed compact readable selected/disabled controls in the
existing steel/cyan/yellow panel, with code/count/countdown/roster/Leave preserved.
The current simple waiting page scrolls at this viewport; no scene redesign or
whole-game viewport qualification is claimed.

**Remaining limits:** Protocol field/event additions are scoped user-authorized
implementation choices pending team schema review; unrelated Open events, room
revisions, resource/rate/queue budgets and the earlier admission acknowledgement
stand-ins are unchanged. The provisional automatic start policy still requires
Bader's evaluator clarification before R04 sign-off. These checks used localhost;
no cross-machine, full gameplay/replay/performance qualification, rematch wire/UI
flow, or qualification of the `.nvmrc` Node 24.21.0 patch is claimed.
