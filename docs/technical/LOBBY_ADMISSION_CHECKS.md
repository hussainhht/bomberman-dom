# Lobby admission implementation and checks

The dated checks below record the original lobby admission work. The
[live lobby integration suite](../../tests/client/lobby-integration.test.ts)
exercises the supported Classic session and orchestrator.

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
- Former preview adapter `src/client/network/requests.ts`
- Former preview files `src/client/screens/nickname.ts` and `src/client/styles.css`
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
- Former preview tests `tests/client/nickname.test.ts`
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
the preview's former `nickname.ts` and `styles.css`:

- A "Waiting for players" heading (uppercased by CSS) and `Players n / 4`, using the
  shared `MAX_PLAYERS`.
- One keyed row per member (key = internal player ID, nickname rendered as text with
  `dir="auto"`). The Host badge is a `when` on `hostPlayerId`, so a Host transfer
  toggles the badge without recreating rows.
- A second keyed region of `Waiting...` rows for open seats, never numbered; no
  P1–P4 labels.
- Room code/Copy code, visibility, phase text and Leave are kept, now below the roster.

The former preview client tests showed the roster in state follows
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

## C2 acceptance audit

**Date:** 2026-10-16. **Authorization:** User requested only the ten specified C2
acceptance checks. **Owner:** Hussain's server/lobby track. **Reviewers:** Bader
and Qasim; team review remains pending. The working tree was clean before work.
Production behavior already satisfied the scoped checks, so no application,
protocol, dependency or configuration file was changed. Tests and documentation
were extended; no gameplay, chat, replay, artwork or RV work was started.

`ALREADY IMPLEMENTED` below means the existing behavior was inspected and passed
the checks in this audit. It does not mean final schema approval, complete C2,
playable matches or R04 sign-off.

| Requested check | Result | Evidence and boundary |
| --- | --- | --- |
| 1. Quick play code reaches that exact room | ALREADY IMPLEMENTED | Real sockets target the Quick play room while a different, older public room would win automatic assignment; six-letter format and identical friend/owner updates checked. Chrome/Firefox also join the displayed Quick play code |
| 2. Private exclusion and visibility switches | ALREADY IMPLEMENTED | Private creation excludes Quick play and admits by code. Both switch directions are exercised with subsequent automatic admissions; code/members/deadlines survive. Browser code admission into Private passes |
| 3. Stable code, cleanup and fresh rematches | ALREADY IMPLEMENTED | Actual room APIs drive joins, leaves, Host/map/visibility changes, waiting, countdown, playing and finished phases without changing the code. Rematches share one new room/code, reject the previous code candidate, and old codes fail both before and after source deletion. Playing/results/rematch checks are server API checks; there is no playable rematch UI |
| 4. Capacity and deadline races | ALREADY IMPLEMENTED | Concurrent real code requests for the last slot yield one admission/one full error. Mixed Quick play/code races exercise both commit orders. Supplied-time checks cover immediately before and exactly at closure, delayed maintenance, cancellation/replacement and one playing transition; no fifth or late admission |
| 5. Explicit-target failures | ALREADY IMPLEMENTED | Invalid, unknown/deleted/expired, full, playing, finished, exact-deadline and reserved failures remain unjoined; an eligible public room stays untouched. Rejections are retained, with no code generation/fallback. Browser invalid/deleted-code failures retain nickname/code drafts |
| 6. Duplicate joins | ALREADY IMPLEMENTED | Back-to-back same-ID and fresh-ID joins from one connection produce one membership, one changed roster broadcast, one wait deadline and stable acknowledgements. Existing conflict/unavailable-ID tests remain passing; duplicate IDs cannot repeat admissions |
| 7. Host transfer and authorization | ALREADY IMPLEMENTED | Initial Host, Leave/disconnect transfer to earliest admission, old/non-host denial for both controls, and new Host permissions checked. Full room comparisons preserve map/code/visibility/deadlines and only remove the departing member. Four browser clients agree on transfer and enabled controls |
| 8. Empty-room cleanup | ALREADY IMPLEMENTED | Waiting/countdown-origin rooms lose code lookup, membership, Host/deadline and socket message handlers. Repeated delayed maintenance cannot revive/start them. Old code fails and a new Quick play room starts with a fresh Host/defaults. There are no room-owned timers/subscriptions; the existing single transport maintenance interval survives rooms and is disposed on transport close |
| 9. Client agreement | ALREADY IMPLEMENTED | Independent sockets compare full authoritative snapshots after joins, both maps/visibilities, countdown, Host/non-host departures and transfer. Chrome/Firefox compare complete room state plus rendered names/count/Host/code/selected map with four clients; no client-only setting authority introduced |
| 10. Re-estimate after details settle | PASS | Dependencies are still unresolved. Days 2–3 remains explicitly Proposed; blockers/reason/impact are recorded in [the plan](../planning/PROJECT_PLAN.md#c2-acceptance-verification-and-estimate-status). No dates invented |

**Tests changed:**

- [lobbies.test.ts](../../tests/server/lobbies.test.ts): six new deterministic
  cases for full code lifecycle, shared fresh rematch code/source deletion,
  mixed last-slot ordering (both orders), and immediate Host authorization
  transfer without deadline/settings reset (waiting/countdown).
- [lobby-admission.test.ts](../../tests/server/lobby-admission.test.ts): ten new
  real-socket cases for exact targeting with competing public rooms, six
  explicit closed/full/reserved/expired target scenarios, pipelined duplicates,
  and empty waiting/countdown cleanup with stale maintenance/removed handlers.
- [lobby-controls.test.ts](../../tests/server/lobby-controls.test.ts): two existing
  tests strengthened to compare complete snapshots across up to four clients,
  settings, countdown and departures, and test Quick play immediately after a
  switch back to Private.

**Commands actually run** (stdout/stderr saved under `/tmp/bombing-bad-c2-*`):

```sh
npx tsx --test tests/server/lobbies.test.ts tests/server/lobby-admission.test.ts tests/server/lobby-controls.test.ts tests/server/rematch.test.ts
npm test
npm run check
npm run build
node --import tsx /tmp/bombing-bad-c2-server.mts
python3 /tmp/bombing-bad-c2-browser.py
python3 /tmp/bombing-bad-c2-firefox-run.py
python3 /tmp/bombing-bad-c2-doc-check.py
git diff --check
```

| Final verification | Result |
| --- | --- |
| Focused lobby/control/rematch suites | 90 passed; 0 failed, cancelled or skipped |
| Full project suite | 283 passed; 0 failed, cancelled or skipped |
| Strict TypeScript | Passed all three checker configurations |
| Production build | Passed; 58 modules transformed |
| Documentation links/anchors | Passed; 128 local links/anchors in four changed Markdown files |
| Whitespace | `git diff --check` passed |

**Browser verification:** Linux, Node **24.18.0**, npm **11.16.0**, Chrome
**153.0.8010.52** via installed Python Playwright, Firefox **157.0.1** via the
installed geckodriver, viewport **1366 × 900**. An isolated scratch HTTP/Vite
middleware server imported the unchanged production server modules and attached
the real `/ws` transport; no server clock override was used. Native browser
typing/clicks ran in separate Chrome contexts or Firefox tabs, each with its own
connection/UUID, with four clients sharing a room and another public room isolated.
Both browsers passed blank input, Quick play/code joining, private exclusion and
private code joining, synchronized settings/roster/count/code/Host, four-player
countdown, disconnect/Host transfer, Leave, cancellation below two, restored map
editing, deleted/invalid-code failure and draft retention. Chrome collected no
page errors; Firefox assertions passed without a page-error collection claim.

Scratch harness corrections preceded the passing runs: nickname-state inspection
in Firefox initially imported a second module/app in WebDriver's environment;
the final harness reads the page's actual app via a page module. An initial Chrome
assertion helper also needed a Python variable fix. These were harness issues;
application files were unchanged. Harnesses/logs stay local, outside the repository.

**Remaining decisions/limits:** [Admission schemas/final responses](MESSAGES.md#lobby-admission-request-recommendation),
room snapshot/protocol review, rematch/transfer wire/UI integration, remaining
resource budgets, team availability and Bader's evaluator clarification of the
provisional start policy still prevent a reliable C2 commitment. Tests qualify
the existing single-process lobby boundary and localhost clients. Cross-machine,
gameplay initialization/outcomes, actual rematch UI and performance are unverified.
The `.nvmrc` Node 24.21.0 patch was not run.

**Todo.md:** Its eight previously open Testing boxes are now safe to mark `[x]`:
one/two browsers, unique IDs, shared room, blank-name rejection, disconnect removal,
`npm test` and `npm run check`. They were marked with this evidence link. No full
C2, rematch UI or R04 completion checkbox was added or marked.

## C4 shared countdown audit

**Date:** 2026-10-16. **Authorization:** User requested only C4 (shared countdown):
server-owned deadline, "Game starts in N" display, the Provisional join/leave rules
and the evaluator clarification. **Owner:** Hussain's server/lobby track.
**Reviewers:** Bader and Qasim; team review remains pending. The working tree was
clean before work (HEAD `7e8678c`). Production behavior already satisfied the scoped
checks, so **no application, protocol, dependency or configuration file changed**;
tests and documentation were extended. No gameplay, chat, replay, artwork, map
rendering or RV work was started, and no Quick play, room-code, Host-control,
map-lock or chat behavior was touched.

**Evaluator clarification: NOT RECEIVED.** [GAME_RULES.md section 2](../product/GAME_RULES.md#2-evaluator-clarification)
still says the question has not been sent or answered, and no project document
records an answer. The policy stays Provisional, R04 is not signed off, and the
evaluator checkbox in the Todo stays unchecked. This is a missing external input,
not a coding failure. The rules live in two functions of
[rooms.ts](../../src/server/rooms.ts) (`membershipChanged`, `applyRoomDeadlines`)
plus the `WAIT_MS`/`COUNTDOWN_MS` constants, so an answer changes one place.

### Authoritative state and display

| Concern | Where it lives |
| --- | --- |
| Phase and deadline | `Room.phase` (`waiting`/`countdown`/`playing`/`finished`) and one `Room.deadlineMs` on the server's monotonic clock: the wait deadline while `waiting`, the match-start deadline while `countdown`, `null` otherwise. Published to every member as `room:update` `phase` + `deadlineMs`. No second field was added |
| Transitions | `addPlayer`/`removePlayer`/`departPlayer` call the private `membershipChanged`; `applyRoomDeadlines(nowMs)` applies due deadlines. All take supplied time and import no socket, DOM or ambient clock |
| Wait expiry | `countdown` deadline = wait deadline + 10,000, never "now" + 10,000, so a late maintenance pass cannot extend it |
| Stale timers | There are no per-room callbacks. The transport's single 1,000 ms maintenance interval and every admission/leave/chat/control request call `applyRoomDeadlines`, which re-reads the current room each time. A cancelled, replaced, emptied or deleted deadline therefore cannot fire |
| Match start | Reaching the countdown deadline sets `phase = "playing"`, clears the deadline and closes admission, once. The room appears in the returned changed-list a single time. Gameplay initialization is C6 and absent |
| Client authority | The wire protocol has no start/finish/countdown request. Unknown, wrong-direction and authority-bearing messages are rejected, and authority fields riding on a legitimate join are ignored |
| Display | `remainingSeconds = max(0, ceil((deadlineMs − estimatedServerNowMs) / 1000))` in [countdown.ts](../../src/client/countdown.ts), where the estimate comes from the Approved four-timestamp probe in [clock.ts](../../src/client/network/clock.ts). One ticker per deadline in a Rel3c keyed scope, stopped on cancel, replacement, phase change, leaving and disposal. Zero shows "Starting..." and waits for the server's `playing` update |

### Supplied-time matrix

[lobby-countdown.test.ts](../../tests/server/lobby-countdown.test.ts) (22 tests) runs
the rules with supplied milliseconds only; it never sleeps and reads no clock.

| Requested case | Result | Test |
| --- | --- | --- |
| 1. One player | waiting, no deadline, no start however late | `1.` |
| 2. Second joins at 1,000 | wait deadline 21,000 | `2.` |
| 3. Third joins at 5,000 | still 21,000 | `3.` |
| 4. Fourth joins at 7,000 | countdown, deadline 17,000; the old wait cannot start anything | `4.` |
| 5. Two at the wait deadline | 20,999 waiting; 21,000 countdown 31,000; late pass at 21,800 still 31,000 | `5.`, `5b.` |
| 6. Three at the wait deadline | one countdown, 31,000; repeats change nothing | `6.` |
| 7/8. Third or fourth joins during countdown | deadline stays 31,000; a fourth after the wait expired joins the existing countdown (31,000, not 31,500) | `7.`, `8.`, `8b.` |
| 9. Leave with two or more remaining | deadline preserved, including Host leaving and 4 → 3 | `9.`, `9b.` |
| 10. Drop below two | back to waiting, deadline `null` | `10.` |
| 11. Second player returns at 50,000 | fresh deadline 70,000; old timers do not resume | `11.` |
| 12. Countdown finishes | 30,999 no match; 31,000 exactly one match, admission closed | `12.`, `12b.` |
| 13. Duplicate processing | no second match across repeated and later passes | `13.`, `13b.` |
| 14. Stale callback | cancelled, emptied or deleted rooms are never started | `14.`, `14b.` |
| 15. Fifth player | `ROOM_FULL` by code, Quick play routed elsewhere, full room untouched | `15.` |

Also added: a join at exactly the wait deadline is a countdown join and one at
exactly the countdown deadline is closed; `countdown-sync.test.ts` gained a late
joiner who derives about 7 (not 10) and a real-socket test where room-start, match-start,
countdown-finished, forged `room:update` and join payloads carrying `phase`/`deadlineMs`
change nothing and publish nothing; `lobby-admission.test.ts` gained a maintenance test
that runs five ticks past a cancelled deadline and then expects a fresh 20,000 ms wait;
`countdown.test.ts` gained a frozen-then-resumed client (8 → 4, never back to 7), a
mid-countdown watcher (5, not 10), and zero as display-only. The existing four-client
real-socket test (different local clock origins) is the Multi-client agreement check.

**Regression check.** Ten deliberate defects were applied to `rooms.ts` one at a time
and each failed the suite, including the new file: third join resets the wait,
countdown join resets the countdown, below two keeps the deadline, late maintenance
extends the countdown, match start reported on every pass, fifth player admitted,
deadline compared with `>`, fourth player not starting the countdown, second player
not starting a wait, and a 15 s wait. `rooms.ts` was then restored; `git diff` on it is empty.

### Real-browser checks

Linux, Node **24.18.0**, npm **11.16.0**, Chrome **153.0.8010.52** driven by Playwright
**1.62.0**, Firefox **157.0.1** driven by geckodriver **0.37.1**. These ran against the
repository's own `npm start` server and `npm run dev` Vite proxy (no scratch server) at
1280 × 900. Every player was a separate Chrome context or Firefox session with its own
socket and clock origin, using real typing and clicks. Each page logged `#lobby-phase`
and `#lobby-count` changes with `Date.now()`; one machine's clock makes the logs
directly comparable. Two harness defects (a log anchored to an earlier countdown, and a
read of the in-flight "Join request sent." text) were corrected and the affected
scenarios re-run; application code did not change.

| Scenario | Result |
| --- | --- |
| One player: `Players 1 / 4`, "Waiting for another player.", no countdown for 1.5 s | Chrome passed |
| Second and third join: still "Waiting for more players."; countdown began 20.23–20.24 s after the **second** player although the third joined 8.2 s later, so the wait did not reset | Chrome passed (3 players) |
| Fourth joins: countdown shown 4–35 ms after the click on all four, first number 10; every second within 31 ms of each other (Chrome) / 37 ms (two Chrome + two Firefox); only decreasing; one "Admission closed" per client, within 1 ms (Chrome) | Chrome and Firefox passed |
| Two players: countdown 20.1 s after the second player, both at 10 | Chrome passed |
| Fifth player by code during the countdown: "Room is full", stays out; Quick play lands in a different lobby at 1 / 4 | Chrome passed |
| Late joiner at "Game starts in 7": sees 7, 6, 5 … 1, not 10; match start within 1 ms of the others | Chrome passed; Firefox joiner mid-countdown saw 8, matching Chrome |
| Chrome renderer frozen for 4 s at "7": resumes at "3", the same as the others, skipping 6–4; never rises | Chrome passed |
| Leave with two remaining: countdown continues (still "Game starts in 8") | Firefox leaver passed |
| Below two: `Players 1 / 4`, "Waiting for another player."; no match 11–13 s after the cancellation, which is past the old deadline | Chrome and Firefox passed |
| Second player returns: fresh wait, countdown 20.4 s (Chrome) / 20.95–20.97 s (Firefox) after their join | Chrome and Firefox passed |
| Page or console errors | None in Chrome |

### Commands and results

```sh
npx tsx --test tests/server/lobby-countdown.test.ts
npx tsx --test tests/server/countdown-sync.test.ts tests/server/lobby-admission.test.ts tests/client/countdown.test.ts
npm test
npm run check
npm run build
git diff --check
```

| Final verification | Result |
| --- | --- |
| New matrix file | 22 passed, 0 failed |
| Full project suite | **355 passed**, 0 failed, cancelled or skipped (328 before; 27 new tests) |
| Strict TypeScript | Passed all three checker configurations |
| Production build | Passed; 142 kB JavaScript |
| Whitespace | `git diff --check` passed |

### Limits

- **Publication can lag a deadline by up to 1,000 ms.** The deadline and admission
  closure are exact, but the `countdown` and `playing` updates go out on the existing
  1,000 ms maintenance tick (or the next request). Browsers measured the countdown
  starting 20.1–21.0 s after the second join (the Chrome four-player run measured a 10.6 s countdown). Changing the cadence was out of scope.
- The frozen-client check blocked the page's main thread for 4 s; it was **not** a real
  hidden/background tab, which remains unchecked. Localhost only: no cross-machine run, and the
  50 ms clock-accuracy target under controlled latency was not tested.
- The "match start" is the `playing` phase with admission closed. No match object,
  state publication or gameplay exists until C6.
- Firefox covered the mixed room, a mid-countdown joiner, leaving, cancellation and the
  fresh wait; the 3-player wait, frozen tab and fifth-player cases ran in Chrome only.
- Two idle snap `geckodriver` processes (ports 4501, 4502) from this run could not be
  killed from the agent shell (permission denied); their sessions were closed.
- Harness scripts and logs stayed in the session scratch directory and are not committed.
