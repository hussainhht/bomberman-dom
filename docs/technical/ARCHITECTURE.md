# Project structure and how the parts work together

**Decision status:** Mixed — Approved authority/conventions/technology/compression;
Proposed folder/module ownership;
runtime/dependency pins selected during authorized setup; Open remaining configuration/hosting.
**Implementation status:** Minimal Rel3c/Vite browser shell, WebSocket
configuration factory, server startup, connection UUID assignment, and nickname
entry/sending and public/private/code lobby admission/updates implemented; full lobby/gameplay
and full-stack qualification pending.
Use the [decision status guide](../planning/OPEN_DECISIONS.md#decision-status-guide) for labels.

Server authority, core multiplayer conventions, and the technology
choices below are confirmed. Folder/module ownership remains proposed. The frontend
shell uses the selected TypeScript/Vite setup; the rest of the application tree
remains planned. See the setup record below for installed pins and check scope.

The [confirmed interface decisions](CONVENTIONS.md#2-confirmed-decisions-and-remaining-conventions)
record server-generated UUID player/room IDs, `x`/`y` axes, millisecond timers,
server authority, and `namespace:event` naming. Bader confirmed them to prevent
different implementations from depending on incompatible formats. Per-event
payload fields are still drafts. Coordinate units/anchors are Approved
in [CONVENTIONS.md](CONVENTIONS.md#approved-coordinate-units-and-anchors).

## Confirmed technology and setup

**Approved by Bader on 2026-10-09.** Bader confirmed that the assignment does not
restrict these libraries/tools; separate evaluator permission for `ws` or Vite
is not required. The lobby-rule clarification in GAME_RULES.md remains separate.

| Part | Selected decision | Reason / implementation follow-up |
| --- | --- | --- |
| Language | TypeScript with ES modules for browser, server, game rules, shared definitions, tests, and tool configuration | One language across the three development tracks; agree actual module signatures in INTERFACES.md. Changed from JavaScript on 2026-10-11; see the language change note below |
| Backend runtime | Node.js 24 LTS | Exact patch in `.nvmrc` and supported major in `package.json`; backend qualification remains pending |
| Transport | `ws` on the Node server; native `WebSocket` in browsers | Use direct WebSocket messages following the agreed conventions; `ws` stays out of the browser bundle |
| Frontend framework | Rel3c installed through npm from `https://github.com/l3acler/Rel3c`, pinned to a full Git commit SHA | Its current package identifier is `Rel3c`; use the supported package entry, not runtime internals or a sibling-checkout path |
| Browser tooling | Vite with TypeScript | Serve browser modules/assets during development and build the frontend; Rel3c owns UI lifecycle/state/DOM/events |
| Dependency installation | npm with committed `package-lock.json` | Select exact dependency versions during setup and use locked installation from clean checkouts |
| Rule/server tests | Node's built-in test runner | Test DOM-independent rules and room transitions; real browser/multiplayer checks remain required |
| Initial server/storage | One authoritative Node process; room/session handling separate from gameplay rules; rooms and matches in memory | Keeps initial operation simple; server restart loses active rooms/matches, with no server-side persistence planned |
| Development connection | Vite serves the browser app and proxies `/ws` to Node | Browser connections use the frontend origin; choose/document actual ports and configuration during setup |
| Deployment shape | Node serves the built frontend and `/ws` from one origin on a host supporting a continuously running process and WebSockets | Hosting provider is still open; deployment/setup has not been verified |

**Language change (2026-10-11):** The user directed that all JavaScript become
TypeScript; the backend was already TypeScript, so this removes a mixed-language tree.
This supersedes the 2026-10-09 JavaScript approval for the language only; the other
selections above are unchanged. Impact: `tsx` runs the server and tests, Vite compiles
the browser code, `npm run check` type-checks every `.ts` file together, `@types/ws`
was added for `ws`, and the common-contract checks now need `npm ci` because
Node cannot run them directly. Relative imports keep the `.js` extension.

**Version and compatibility follow-up:** Frontend/runtime pins are recorded below;
the `ws` pin and transport checks are in the compression section. Full backend
qualification remains pending. Inspect each adopted
framework commit's public guide and exports before integration. The framework
guide reports Node 26 verification; check this project's selected Node 24 runtime
and actual frontend in Chrome/Firefox rather than assuming compatibility.
Framework/dependency updates must be reviewed and adopted deliberately by updating
pins and running affected checks.

**Impact:** Setup can proceed with the selected tools. The HTML entry now lives
at the repository root for Vite; future runtime assets belong in `public/assets`
and source art outside it. The root README documents the frontend commands.
The initial setup task and its planned acceptance checks are
in [PROJECT_PLAN.md](../planning/PROJECT_PLAN.md#first-setup-task).

### Frontend framework initialization

**Task:** Install Rel3c from GitHub and mount a minimal DOM-rendered page.
**Owner:** Bader, through the authorized framework-initialization task on 2026-10-10.
**Reviewers:** Qasim and Hussain; team review pending. **Dependencies:** Approved
JavaScript/Vite/npm/Rel3c stack and access to the public framework repository.
These setup selections implement that request; they do not approve game schemas.

| Dependency | Exact selection | Recorded in |
| --- | --- | --- |
| Node.js | 24.21.0 | `.nvmrc`; `package.json` supports 24.x |
| npm | 11.16.0 | `package.json` engines/packageManager |
| Vite | 8.3.4 | `package.json` and `package-lock.json` |
| Rel3c 0.1.0 | `c7ad9e2b90a2a9b727673e2cab2f8cdb0885e5be` | Full Git SHA in `package.json` and `package-lock.json` |

Before integration, the selected revision's
[quick start](https://github.com/l3acler/Rel3c/blob/c7ad9e2b90a2a9b727673e2cab2f8cdb0885e5be/docs/quickstart.md),
[application guide](https://github.com/l3acler/Rel3c/blob/c7ad9e2b90a2a9b727673e2cab2f8cdb0885e5be/docs/api/application.md),
[DOM guide](https://github.com/l3acler/Rel3c/blob/c7ad9e2b90a2a9b727673e2cab2f8cdb0885e5be/docs/api/dom.md),
[event guide](https://github.com/l3acler/Rel3c/blob/c7ad9e2b90a2a9b727673e2cab2f8cdb0885e5be/docs/api/events.md),
and package exports were inspected. The supported package root resolves to
`src/index.js`; application code imports only `Rel3c`, with no runtime
internals, copied framework source, sibling dependency, or substitute UI framework.

The initial `src/client/main.ts` shell imported `createApp`, `element`, and `p`
from `Rel3c`, mounted one declarative DOM view, and disposed it through Vite's
hot-reload lifecycle. The nickname-entry task below now supplies the view to
that same app; gameplay/other screens remain follow-ups, with no simulation loop.

Bader requested the newly pushed framework revision on 2026-10-10. Its package
identifier changed from `mini-framework` to `Rel3c`; dependency/import guidance
now uses that public name. The previous installed revision is replaced through
the updated lockfile rather than retained as a second framework.

Development uses loopback port 5173; built preview uses loopback port 4173, both
with strict port selection. The frontend requires no environment variables.
The same-origin production server and two-client game message exchange remain
pending S1 work. The later transport factory and `ws` pin are recorded in the
compression section, and backend startup with the development `/ws` proxy in the
[connection setup check](#connection-setup-check). No game messages are dispatched.

**Reason/impact:** This gives the team a portable frontend starting point and
checks the experimental framework at a reproducible revision without waiting
for pending gameplay schemas. Future updates must deliberately change pins and
rerun affected checks. Full S1 acceptance remains open until backend and integrated
game qualification are complete.

**Verification on 2026-10-10:** macOS 15.7.1 arm64, Node 24.21.0, npm 11.16.0.
Updated-lockfile `npm ci` replaced the installation; the old `mini-framework`
package is absent from both lockfile and `node_modules`. The new public `Rel3c`
entry reports its updated name and passed an action/owned-state/disposal smoke
check. All 42 existing contract tests and the production build passed.
Headless Chrome 154.0.8037.98 and Playwright Firefox 157.0 rendered the development
and built pages with no console/page errors. In both browsers a source update
disposed the previous app, removed its DOM, and retained exactly one mounted view.
Browser tooling was temporary and is not a project dependency. These checks
qualify only minimal startup/hot reload, not gameplay, browser input/assets,
WebSockets, replay, or the 60 FPS performance requirement.

<a id="websocket-compression-recommendation"></a>

### Approved WebSocket compression policy

**Prepared:** 2026-10-10. **Approved by Bader:** 2026-10-10. **Decision status:** Approved.
**Implementation status:** Transport configuration factory and application server
startup implemented; isolated handshake/byte-limit checks verified.
Game protocol integration, bandwidth, and performance checks pending.

**Approved decision:** Disable WebSocket message compression for the initial release
by explicitly setting the server's public `ws` option `perMessageDeflate: false`.
The server declines that compression extension, so browsers exchange the Approved
JSON text messages directly. Keep native browser WebSocket and the selected
server `ws` library; no compression wrapper or additional dependency is needed.

The approved setup options are:

```js
{
  maxPayload: 8192,          // Approved incoming client-message maximum.
  perMessageDeflate: false  // Approved initial-release compression policy.
}
```

These settings are implemented by
[createGameWebSocketServer(server)](../../src/server/websocket.ts), using the
public `WebSocketServer` constructor from `ws` **8.22.0**, pinned in package.json
and package-lock.json. The factory attaches `/ws` upgrade handling to a supplied
HTTP server. Its caller owns connection handlers, validation, admission, and
shutdown. It has no game dispatcher, application startup script, or browser proxy.
The [Approved 8 KiB client cap](INTERFACES.md#client-request-size-recommendation)
still applies to each complete incoming message. Server snapshots, publication
order, gameplay timing, and replay's normalized data retain their agreed meaning.
This decision concerns WebSocket message compression; HTTP asset delivery is a
separate hosting/setup subject.

**Reason and tradeoff:** Compression can reduce transmitted bytes, especially for
repeated full snapshots, but it adds processing and memory work. The
[ws maintainers' compression guidance](https://github.com/websockets/ws#websocket-compression)
recommends enabling it only when needed and testing the representative workload.
Start with explicit configuration and measure uncompressed traffic plus server
and browser work before reviewing whether compression is worthwhile. This is a
project decision, not proof that uncompressed bandwidth or frame timing
already meets requirements. Recheck the selected exact dependency pin's public
guide during setup.

**Proposed owner:** Hussain for server configuration/transport. **Reviewers:**
Bader for browser performance and Qasim for demanding publication workloads;
coding ownership remains Proposed. **Dependencies:** Selected setup, Approved
encoding/client cap/publication policies, exact pins, and implemented clients.
**Acceptance when implemented; checks pending:** In Chrome and Firefox verify the
handshake does not negotiate `permessage-deflate`; real request/snapshot/chat
traffic and the 8 KiB boundary still work. Profile four-player busy matches,
multiple rooms where supported, transmitted bytes, queue growth, server work,
browser frame intervals, and resource growth. Record the workload/results before
considering any later compression-policy change. The transport checks below
support these settings; actual game traffic and workload profiling remain pending.

#### Compression and byte-limit checks

**Task:** Configure uncompressed WebSockets and enforce the Approved request-byte
cap. **Implementation owner:** Bader through this authorized task on 2026-10-10.
**Reviewers:** Hussain and Qasim; team review pending. The broader coding split
remains Proposed. **Dependencies:** Approved compression/client-cap policies,
the selected Node runtime, and the `ws` public API. The pin was selected during
implementation after inspecting ws 8.22.0's public README and exports.

[websocket.test.ts](../../tests/server/websocket.test.ts) uses the real factory
with an isolated echo fixture. It checks compression offers/negotiation, Unicode
text, inclusive whole/fragmented byte boundaries, oversize connection isolation,
and rejection of upgrades outside `/ws`. Run the existing `npm test` command;
these tests need loopback sockets. The common-contract checks need no sockets and
can run alone with `npx tsx --test tests/contracts/common.test.ts`.

**Verified on 2026-10-10:** macOS 15.7.1 arm64, Node 24.21.0, npm 11.16.0,
ws 8.22.0. All **51** repository tests passed (42 common-format + 9 transport).
A separate clean installation from the lockfile also passed all 51 tests and
the frontend production build.
A separate temporary harness imported the same factory and exercised native
WebSocket clients in headless Chrome 154.0.8037.98 and Playwright Firefox 157.0.

| Check | Observed result |
| --- | --- |
| Node clients with compression disabled and offered | Both connected with an empty negotiated extension; Unicode JSON text round-tripped unchanged |
| Native Chrome and Firefox WebSocket | Both offered `permessage-deflate`; the server declined it, preserved Unicode text, and closed normally with code 1000 |
| Whole/fragmented text at 8,191 and 8,192 UTF-8 bytes | Accepted once per complete message and echoed unchanged |
| Whole/fragmented text at 8,193 UTF-8 bytes | Closed with code 1009 before any server message callback; a healthy peer remained usable |
| Browser harness teardown | No retained WebSocket connections; browsers and HTTP/WebSocket server closed |

The fixtures use a test-only `test:probe` type; that is not an approved game event
or dispatcher. These checks do not establish browser send prevention, event
authorization, room departure handling, replay, or four-player performance.
**Pending:** approved schemas and admission, lifecycle integration, and
representative traffic/server/browser profiling. The 60 FPS
requirement remains unverified; no game workload was available for profiling.

#### Connection setup check

**Task:** Attach the transport factory to the existing Node HTTP server and confirm a
browser connects, with development logging. **Requested:** by the user on 2026-10-12;
coding ownership remains Proposed. **Reviewers:** team review pending. Socket.IO was
requested first and not used, because it conflicts with the Approved native-WebSocket
transport, message format, and heartbeat above.

[main.ts](../../src/server/main.ts) passes its single HTTP server to
`createGameWebSocketServer` (the existing server and port 8080 are unchanged) and
[connections.ts](../../src/server/connections.ts) logs each connection and
disconnection, plus transport errors that would otherwise stop the process.
[connection.ts](../../src/client/network/connection.ts) owns the page's one browser
`WebSocket`, opened from [main.ts](../../src/client/main.ts) after mounting and closed
when hot reload replaces the app. It stays outside Rel3c state, uses the page origin
(`/ws`, proxied by Vite for development and preview), logs only in development, and
does not reconnect automatically (manual recovery is Approved in
[LOBBIES.md](../product/LOBBIES.md#approved-connection-recovery)). The `#n` in
server logs is a log label, not a player ID. At this setup step, no message was
sent or dispatched; the subsequent identity task is recorded below.
[connections.test.ts](../../tests/server/connections.test.ts) checks the log lines,
two simultaneous clients, and survival of an oversized message.

**Verified on 2026-10-12:** Linux (Ubuntu 24.04), Node 24.18.0 (not the 24.21.0 in
`.nvmrc`), npm 11.16.0, ws 8.22.0. `npm test` (60 tests), `npm run check`, and
`npm run build` passed. Headless Chromium 151.0.7922.34 against the dev server:
one `/ws` socket per page load; two simultaneous tabs logged `#1`/`#2` with `2 open`;
a reload logged the old disconnect and exactly one new connection; closing a tab
logged its disconnect; a Vite hot reload closed the old socket (code 1000) and opened
exactly one new one; `/health` and the 404 response were unchanged. The built
frontend also connected through `vite preview` with a silent console. Headless
Firefox 157.0.1 (geckodriver 0.37.1) rendered the page, connected two tabs
(`2 open`), and its tab close and quit were logged by the server; its browser console,
reload, and hot reload were not inspected.

This does not establish cross-machine play, heartbeat/ping-pong behavior, the
production same-origin server, or any game traffic.

#### Player connection check

**Task:** Assign a server UUID to each accepted WebSocket, keep connection records
separate from gameplay, and tell that browser its ID. **Authorization:** User's
Player Connection request, 2026-10-12. **Reviewers:** Team review pending.
**Dependencies:** Existing `ws`/native WebSocket setup and Approved common
envelope/UUID conventions. Nickname admission and rooms are excluded from this
task; the existing room API is unchanged.

[trackConnections](../../src/server/connections.ts) owns one in-memory
`Map<string, Connection>` per transport, keyed by player UUID. It calls
`crypto.randomUUID()` from `node:crypto` inside the accepted-connection handler,
retrying a candidate already in that registry before publishing it. Each frozen
record contains only `{ playerId, socket }`. The server sends the minimal
[player:connected message](MESSAGES.md#connection-identity-assignment) to that
socket only. The user's allocation timing supersedes the older admission-time
plan in [CONVENTIONS.md](CONVENTIONS.md#approved-internal-player-identity-lifecycle).

The [browser network module](../../src/client/network/connection.ts) applies common
preflight and the shared event guard, retains only the validated UUID outside
Rel3c application/recorded state, and exposes `getPlayerId()`. Development logs
show the assignment; production logging remains silent. On close, the server
deletes its record and removes its error listener; the browser clears its ID and
removes its message listener. Explicit disconnect clears the local ID immediately,
and delayed callbacks from an old socket cannot affect a replacement. There are
no new timers, browser requests, or automatic retries/reconnections.

**Verified on 2026-10-12:** Ubuntu 24.04.5 LTS, Node 24.18.0 (the available Node 24
patch, different from `.nvmrc`'s 24.21.0), npm 11.16.0, ws 8.22.0.
`npm test` passed **76 tests**: 42 existing common-contract, 12 connection-contract,
7 connection-server, 6 room, and 9 transport checks. `npm run check` and
`npm run build` passed. The connection checks cover UUID v4 format, distinct IDs,
server crypto allocation before any client request, spoofed IDs in the upgrade
URL and message data, forced UUID collision retry, transport-only records, and
normal/oversize/abrupt cleanup while preserving a healthy peer.

A temporary browser harness used the actual `npm start` and Vite development
server with two independent profiles/sessions in each browser:

| Browser | Observed IDs on simultaneous fresh connections | Result |
| --- | --- | --- |
| Headless Chrome 153.0.8010.52 | `7effbcc7-71aa-4367-bbcb-65d14a5205f7`, `09b77567-aa9a-4814-ad80-a6adbef33d0b` | Both valid UUID v4, distinct |
| Headless Firefox 157.0.1 / geckodriver 0.37.1 | `15805796-73c3-4e9e-8a23-a54345998d9a`, `019f4764-1fb9-43f5-ab1e-5a86f6caf0fd` | Both valid UUID v4, distinct |

Both browsers cleared the ID on explicit disconnect, received a new ID after
fresh manual connection, and preserved the simultaneous peer's ID. Repeated
`connect()` calls opened one replacement game socket in Chrome; no application
exceptions were observed there. Server logs returned to zero open sockets after
browser teardown. Browser tooling was temporary, with no added project dependency.
These headless checks do not establish human UI review, cross-machine play,
heartbeat, admission, production hosting, gameplay/replay, or performance.

#### Nickname entry and outbound join check

**Task:** Show a controlled nickname input and Join button, reject blank drafts,
and send one `player:join` per submit through the existing connection.
**Authorization:** User's Nickname / Join implementation request, 2026-10-12.
**Reviewers:** Bader/Qasim; team review pending. **Dependencies:** Pinned public
Rel3c input/action APIs, existing connection identity, common envelope, request ID
and byte-limit conventions. Server Join Handling is a separate next task.

[nickname.ts](../../src/client/screens/nickname.ts) returns configuration for the
existing [main.ts](../../src/client/main.ts) app; it creates no app or socket.
Public `input`/`value` bindings and `onText` keep `nicknameDraft` in serializable
Rel3c state alongside a feedback string. Pure string actions update that state.
A single framework `form.on.submit` handler prevents native navigation, reads
the current draft, applies `trim().length > 0`, and invokes the injected network
callback outside recorded actions. Both Join and native Enter use that handler.
Validation/send failure keeps the draft; successful sending stays on the entry
screen with “Join request sent.” feedback. Styling is a small CSS placeholder
using the Approved STYLE_GUIDE.md palette.

[connection.ts](../../src/client/network/connection.ts) exposes `sendJoin()` and
owns one [request adapter](../../src/client/network/requests.ts) per existing
socket. The adapter serializes the [documented request](MESSAGES.md#implemented-nickname-entry-request),
allocates connection-scoped `req_N`, checks native OPEN state and whole-message
UTF-8 bytes, and sends once. It neither generates player IDs nor opens sockets.
Close/disconnect releases the adapter with the existing identity cleanup;
there is no queue, retry, automatic reconnect, or send triggered by state changes.
The server source, room API, identity records, and admission behavior are unchanged.

**Verified on 2026-10-12:** Ubuntu 24.04.5 LTS, Node 24.18.0 (available Node 24
patch; `.nvmrc` selects 24.21.0), npm 11.16.0, pinned Rel3c and ws 8.22.0.
`npm test` passed **101 tests**, including all 76 prior checks and 25 new checks:
2 nickname-state, 8 mocked send-path, 14 outbound join-contract, and 1 live transport
receipt check. `npm run check` and `npm run build` passed. Tests cover blank/tab
drafts, normal/Arabic strings, unchanged drafts, serializable state, no effects
from actions, one send per call, increasing/fresh request IDs, unusable/throwing
transports, inclusive 8,191/8,192/8,193-byte boundaries and JSON escaping. The live
test receives the request at the existing server socket and confirms unchanged
player identity and transport-only records; it implements no admission handler.

Actual native control interaction was checked with a temporary headless harness
against `npm start` and the Vite development server:

| Browser | Observed result |
| --- | --- |
| Chrome 153.0.8010.52 | One Rel3c screen, controlled typing, no sends for empty/spaces, draft retained, one Bader Join send, one Arabic Enter send, one Hussain Join send, original socket/UUID retained, and disconnected-send feedback with Hussain still visible |
| Firefox 157.0.1 / geckodriver 0.37.1 | The same input/validation/click/Enter/send/draft/identity checks passed |

Both browsers observed the exact version-1 `player:join` shape with `req_1`,
`req_2`, and `req_3`. Chrome's native WebSocket frames confirmed the three sends
on one game socket with no application exceptions. Firefox's test-only wrapper
observed the same messages while calling the real native `send`; no production
logging/instrumentation or browser dependency was added. The Chrome screen was
visually inspected; server logs returned to zero open sockets after teardown.
These are headless browser checks, not human interactive review or R02 sign-off.
Full authoritative nickname normalization, format/uniqueness, admission,
acknowledgements, room/lobby transitions, recovery UI, and gameplay remain pending.

#### Server join and room updates check

**Task/authorization:** User's Server Join Handling + Room Updates request,
2026-10-12. **Reviewers:** Bader, Qasim, and Hussain; team review pending.
**Dependencies:** Existing server/socket/identity/nickname screen, Approved
nickname/room/UUID conventions, and the user-authorized minimal schemas in
[MESSAGES.md](MESSAGES.md#implemented-room-membership-messages).

[connections.ts](../../src/server/connections.ts) attaches the
[WebSocket room handler](../../src/server/websocket.ts) to each existing identity.
The shared parser and per-event guards run before authoritative nickname
validation and synchronous room selection/`addPlayer()`. The single existing
room registry uses creation order, skips full/closed rooms, prevents cross-room
duplicate memberships, and checks normalized room-local names at insertion.
Repeated joins return the existing assignment without additional updates.
The existing `removePlayer()` commits departures; the transport departure helper
deletes empty waiting rooms and broadcasts before connection cleanup. The direct
room API still lets callers inspect an empty room after `removePlayer()`; session
cleanup invokes the separate guarded `deleteEmptyRoom()`.

Client networking validates/stores accepted IDs and copied public room data
outside replay; its subscription forwards server rejection/success to existing
Rel3c feedback actions without replacing the nickname screen. Close clears
network data; HMR unsubscribes before disposing the app/session.

**Verified on 2026-10-12:** Ubuntu 24.04.5 LTS, Node 24.18.0 (available Node 24
patch, not `.nvmrc`'s 24.21.0), npm 11.16.0, ws 8.22.0, and the pinned Rel3c.
`npm test` passed **141 tests**; `npm run check` and `npm run build` passed.
Focused contract/client/room tests and real loopback WebSocket tests cover Unicode
normalization/invalid controls and characters, exact grapheme/UTF-8 bounds,
malformed/binary/unknown/version/direction failures, unchanged rejected state,
connection-only identity, room UUID collision retry, four-player capacity,
fifth-player routing, repeated joins, normalized conflicts without rerouting,
room isolation, snapshot copying, explicit Leave, abrupt/normal/oversized close,
pre-join close, duplicate cleanup, listener removal, and empty-room deletion.

A temporary headless harness ran the real `npm start` + Vite development app
through its native nickname controls in Chrome **153.0.8010.52** and Firefox
**157.0.1** (geckodriver 0.37.1). Each browser used five independent pages:
Hussain/Bader/Qasim/Fourth shared the same four-member snapshot and unique
connection IDs; a fifth Hussain joined another room. Blank input sent nothing;
invalid-character/server-name-conflict feedback preserved drafts. Repeated Join
kept the original roster/identity. Closing Bader's page removed him from all
three remaining peers; the other room stayed unchanged. Teardown returned the
server log to zero open sockets. Firefox's probe ran in the page module realm
to inspect the live receiver rather than WebDriver's separate import realm.
Browser tooling/probes were temporary and added no project dependencies.

These are automated headless browser checks, not human manual review or
cross-machine/performance/R04 qualification. Waiting UI, countdowns, codes,
host controls, reservations, general request caches, heartbeat/resource budgets,
production hosting, game departure rules, and gameplay remain pending. Only the
two requested Todo sections are marked complete; later sections remain unchecked.

#### Membership and rematch nickname claims check

**Task/authorization:** User's “Make name claims follow membership and protect
eligible rematch returnees” request, 2026-10-12. **Reviewers:** Bader, Qasim,
and Hussain; team review pending. This implements the Approved policies in
[GAME_RULES.md](../product/GAME_RULES.md#approved-nickname-uniqueness) and
[POST_MATCH.md](../product/POST_MATCH.md#approved-shared-rematch-lobby-policy)
without adding C2/C7 messages or changing their open schemas.

The existing [room store](../../src/server/rooms.ts) derives nickname ownership
from accepted roster entries and room-owned pending rematch reservations. There
is no global name registry. `addPlayer()` uses the shared validator/comparison
and copies the normalized accepted name. `finishRoom(roomId, nowMs)` snapshots
eligible roster identities/names at authoritative match completion. The first
`joinRematch()` creates the shared destination; later calls use that destination.
Admission checks member names, reserved names, and reserved seats synchronously
before moving membership. Success consumes that identity's reservation; failure
preserves the old membership/name. Repeated returns keep one membership.

The [transport admission boundary](../../src/server/websocket.ts),
`admitRematch(connection, connections, nowMs)`, verifies the exact registered,
open connection and derives its identity; it accepts no nickname or destination.
Normal `player:join` also checks the same protected names. The shared departure
path releases pending eligibility even after results membership has expired.
Deadlines use supplied monotonic server time, expire at match end + 60,000 ms,
and are processed before admission. Connection tracking performs idle deadline
maintenance every 1,000 ms and disposes that interval when the transport closes;
delayed maintenance cannot extend admission protection. Expired reservations do
not revive through legacy room calls that omit time. Joined members retain their
names. Late healthy return eligibility is held only by an existing destination;
deleting it removes the reference/protections. Empty destinations can be recreated
for remaining eligible members only while the original results room exists.

**Verified on 2026-10-12:** Ubuntu 24.04.5 LTS, Node **24.18.0** (available Node 24
patch, not `.nvmrc`'s 24.21.0), npm **11.16.0**, ws **8.22.0**.
[rematch.test.ts](../../tests/server/rematch.test.ts) adds 20 logical-time checks;
[join.test.ts](../../tests/server/join.test.ts) adds 10 real loopback WebSocket
checks using its existing fixture. They cover room-local normalization, unchanged
repeated joins/returns, releases on Leave/close/expiry/deletion, spoofed identities,
failed transfers/allocation, late returns, racing names/shared first returns,
four-player reservations, one membership per connection, idle maintenance, and
repeated match cleanup. The focused nickname/room/join/rematch command passed
**51 tests**, all server tests passed **65**, and `npm test` passed **171**;
`npm run check` passed. All 184 local documentation links/anchors in the five
edited documentation/checklist files passed a content check. Task-file whitespace
checks passed; full `git diff --check` reports only the two pre-existing trailing
spaces at MESSAGES.md lines 19–20, preserved with the user's edits. No lint/format
script is configured. The requested checkbox is checked in the existing local
`Todo projet.md`, which remains Git-ignored under the existing user change.

This completes the C1 nickname-ownership task at the server/API boundary. Gameplay
still needs to call `finishRoom()` at authoritative outcome, and C7 still needs
its agreed Play again request/confirmation and expiry notification, UI, and
client cleanup. Countdown admission/deadlines, visibility/codes/host/map settings,
gameplay reset, heartbeat, and browser/cross-machine qualification remain their
existing tasks. No full rematch experience, R04 sign-off, or browser performance
qualification is claimed by these checks.

#### Lobby admission check

**Authorization/date:** User's Public Quick play assignment, Private lobby
creation, and Admission by room code implementation request, 2026-10-12.
**Implementation:** Real synchronous server admission and secure live code
allocation, reservation/name protection, initial/transfer Host, due provisional
lobby deadlines, latest-result request retention (selected by the user), and
Rel3c entry/waiting integration. The prior Join/Leave flow and envelope are reused.
**Evidence and limits:** [LOBBY_ADMISSION_CHECKS.md](LOBBY_ADMISSION_CHECKS.md)
records focused/full checks, browser scenarios, environment and remaining work.
This does not qualify gameplay, R04, the full Los Pollos scene, or post-match UI.

## 1. Suggested folder structure

Documentation uses the grouped layout below; see the [documentation index](../README.md).
Most application, asset, and test files remain planned until their tasks start.
The root package/lock/runtime/Vite/HTML files, `src/client/main.ts`, and
`src/server/websocket.ts` with its transport tests now exist.
The standalone `src/shared/protocol/common.ts`, its JSON fixtures, and Node
checks also exist; see [CONTRACT_CHECKS.md](CONTRACT_CHECKS.md). This is not
a playable game. The future TEST_PLAN.md remains planned.

```text
bomberman-dom/
├── README.md                  How to set up and run the project
├── AGENTS.md                  Instructions for coding agents
├── .gitignore
├── package.json               ES modules, runtime/dependencies, actual scripts at setup
├── package-lock.json          Committed npm dependency lockfile at setup
├── .nvmrc                     Exact Node 24 patch version at setup
├── tsconfig.json              TypeScript settings shared by browser, server, and tests
├── vite.config.ts             Browser build and /ws development proxy at setup
├── index.html                 Vite HTML entry loading src/client/main.ts
│
├── docs/
│   ├── README.md              Documentation index and reading guide
│   ├── product/
│   │   ├── PRD.md             Requirements, scope, and acceptance conditions
│   │   ├── GAME_RULES.md      Detailed gameplay and session rules
│   │   ├── LOBBIES.md         Public/private lobbies, codes, and host proposals
│   │   └── POST_MATCH.md      Results, rematches, replay access, and cleanup
│   ├── technical/
│   │   ├── ARCHITECTURE.md    This structure and the selected stack
│   │   ├── INTERFACES.md      Contract index and module boundaries
│   │   ├── CONVENTIONS.md     Approved common formats and coordinates
│   │   ├── TIMING.md          Clocks, input, simulation, and heartbeat
│   │   ├── MATCH_SYNC.md      Publication order and snapshot recovery
│   │   ├── MESSAGES.md        Proposed event/entity field examples
│   │   ├── REPLAY.md          Rel3c state/capture/playback boundary
│   │   └── CONTRACT_CHECKS.md Implemented subset and schema handoff
│   ├── planning/
│   │   ├── PROJECT_PLAN.md    Owners, tasks, dates, and completion checks
│   │   ├── OPEN_DECISIONS.md  Decision status guide and checklist
│   │   ├── MEETING_PREP.md    Optional local notes; ignored by Git
│   │   └── TEST_PLAN.md       Planned checks/results; not created yet
│   └── art/
│       ├── ASSETS.md          Sprite checklist, sources, and credits
│       └── STYLE_GUIDE.md     Bombing Bad UI/art direction and generation prompts
│
├── public/                    Static files served by Vite and copied to the build
│   ├── styles/
│   └── assets/
│       ├── players/
│       ├── arena/
│       ├── bombs/
│       ├── explosions/
│       ├── powerups/
│       └── ui/
│
├── assets/
│   └── source/                Original downloaded/AI images and editable files
│
├── src/
│   ├── client/                Code running in each player's browser
│   │   ├── main.ts            Start Rel3c and connect the application parts
│   │   ├── state/             Rel3c state and actions for game/UI updates
│   │   ├── screens/
│   │   │   ├── nickname.ts    Name text box and Join button
│   │   │   ├── waiting.ts     Joined players and shared countdown
│   │   │   ├── game.ts        Playable match screen
│   │   │   ├── results.ts     Winner and Watch replay button
│   │   │   └── replay.ts      Replay screen
│   │   ├── components/
│   │   │   └── chat.ts        Chat message list, text box, and Send button
│   │   ├── rendering/         Display map, players, bombs, and other game objects
│   │   ├── input/             Keyboard controls and lost-focus handling
│   │   ├── network/           Connect to server; send/receive messages
│   │   └── replay/            Recording, playback timing, and controls
│   │
│   ├── game/                  Game rules; no browser screens or sockets
│   │   ├── match.ts           Create/advance a match and return its information
│   │   ├── map.ts             Walls, random blocks, and safe starts
│   │   ├── movement.ts        Movement and collisions
│   │   ├── bombs.ts           Bomb placement/timing and flame spread
│   │   ├── players.ts         Lives, recovery, and elimination
│   │   └── powerups.ts        Random drops and upgrade effects
│   │
│   ├── server/                Connect players and run authoritative matches
│   │   ├── main.ts            Start the server
│   │   ├── connections.ts     WebSocket connections and assigned player IDs
│   │   ├── rooms.ts           Player groups, waiting, and countdown
│   │   ├── chat.ts            Deliver messages within each match
│   │   └── matches.ts         Call game rules and send results to browsers
│   │
│   └── shared/                Small definitions used by more than one part
│       ├── protocol/
│       │   └── common.ts      Existing standalone Approved common-format helpers
│       ├── messages.ts        Planned event registry; agree schemas before dispatch
│       └── constants.ts       Agreed common values; no duplicate rule authority
│
└── tests/
    ├── contracts/             Existing standalone common-format checks
    ├── game/                  Rule checks without a browser/server
    ├── server/                Connections, rooms, chat, and timer checks
    ├── client/                Screens, keyboard, rendering, and replay checks
    ├── fixtures/              Existing common-contract JSON plus future rule fixtures
    └── helpers/               Temporary replacements used by development/tests
```

Create files when their task starts, rather than filling every folder with empty
files. Keep fixtures/helpers small. Generated build/test output is excluded by
the root .gitignore. Commit original assets, runtime sprites, source code,
documentation, and the chosen dependency lockfile.

The source documents and their approval status are listed in the
[documentation authority/task map](../README.md#document-authority). Gameplay and
lobby decisions live in product documents; contract details live in the topics
linked from [INTERFACES.md](INTERFACES.md). Read those sources before implementing
an interaction. The [common-contract check record](CONTRACT_CHECKS.md) distinguishes
existing helpers from pending event schemas, transport, and application startup.
Keep cosmetic lobby/RV animation separate from server match start and approved
logical coordinates. TEST_PLAN.md remains planned as real feature checks arrive.

## 2. Who owns each part

| Owner            | Main files/folders                                                                                             |
| ---------------- | -------------------------------------------------------------------------------------------------------------- |
| Bader (Player 1)  | Client startup/state coordination, game/results/replay screens, rendering, input, replay; public/assets/players and character originals |
| Qasim (Player 2) | Game rules in src/game and their tests; public/assets/bombs, explosions, powerups, ui, and their originals |
| Hussain (Player 3) | Server, client/network, nickname/waiting screens, chat component, connection/room tests; public/assets/arena and map originals |
| Shared agreement | src/shared, message/data examples, root setup, and interfaces between modules                                  |

Bader coordinates the shared state/action definitions. Hussain's screen modules
use the agreed Rel3c actions/context instead of creating a competing app lifecycle.
Coordinate changes to shared setup/definitions so two people do not silently
change the same interface differently.

The asset split is confirmed for the Breaking Bad theme. Each person prepares
their images and source records; Bader coordinates style and game-view integration.
Hussain's arena artwork is separate from Qasim's map-generation rules. Keep
originals in matching category folders under assets/source to avoid shared-file
conflicts. All three maintain their sections of docs/art/ASSETS.md.

The confirmed brief covers five characters, super meth lab and desert-with-cooking-RV
map settings, and the three themed pickups. Keep character identity separate from
player identity; the match still has 2–4 participants. Agree map identifiers,
layouts and selection request/update schemas before extending
message examples. Follow the approved ASSETS.md section 8 character assignment
rules. Include the chosen map and character appearances in initial match data
so live display and replay use the same assets. Lily of the Valley, the Fulminated
Mercury replacement bomb-pickup idea, Ricin as a poison power-up, and a methylamine
barrel obstacle are future considerations only; none has a planned module or message.

## 3. How a player action travels through the game

Example: a player presses a key to place a bomb.

1. Bader's input code recognizes the key and asks the connection code to send a request.
2. Hussain's connection code sends the request over WebSocket.
3. The server identifies the player and validates the request, then calls Qasim's rules.
4. Qasim's rules decide whether the bomb is allowed and update the match.
5. Hussain sends the updated match information to every connected player.
6. Bader applies the received information through Rel3c and displays the bomb.

The backend is one Node application with separate connection and game-rule modules.
The server decides positions, bombs, damage, power-ups, and outcomes. Browser
display/interpolation affects appearance, not authoritative results.

## 4. Rules that keep the structure manageable

- Game-rule code does not import browser UI or socket code. It accepts supplied
  inputs/time and returns information that can be tested independently.
- Server code calls the game rules. It does not duplicate collision or damage logic.
- Client code sends requests and displays results. It does not declare authoritative
  lives, pickups, or victories.
- Shared definitions contain small data/message conventions rather than UI,
  sockets, or a second copy of the game rules.
- Install Rel3c through npm from its Git repository at an exact commit and import
  the supported `Rel3c` package entry. A sibling checkout can be a local
  reference but cannot be the portable dependency. Record the chosen SHA at setup.
- Runtime sprite files are served from public/assets. Originals are kept outside
  the publicly served asset folder. Each asset owner maintains their category and
  source records in docs/art/ASSETS.md, following the visual brief in
  [STYLE_GUIDE.md](../art/STYLE_GUIDE.md).
- Replay uses recorded match updates in a separate view. It can reuse rendering,
  while playback controls remain outside the read-only replay app.
- Use the root `index.html` as Vite's entry and `public/` for static assets.
  Vite serves browser source modules during development and builds them for
  production; the Node deployment serves the built output. Exclude generated
  `dist/` output from version control and verify both development and built startup.
- Document the real startup commands, ports, and environment variables in README
  when setup exists. Add a shareable .env.example only for settings actually needed.

## 5. Essential next documents

| Document      | What to put in it                                                                                                                                                     | Owner / timing                                                                                          |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| [INTERFACES.md](INTERFACES.md) and linked contract topics | Common formats, timing, ordering/recovery, Proposed message/entity fields, module signatures, and replay boundary | Bader maintains the entry point; Qasim/Hussain supply rule/transport data. Detailed decisions have one topic source |
| [GAME_RULES.md](../product/GAME_RULES.md) | Selected provisional lobby policy, approved movement/controls, bomb/life/upgrade/outcome/departure rules, room assignment/admission, shared map rules, and planned checks; record remaining decisions as agreed | Bader approved sections 4–7 on 2026-10-10; Qasim maintains gameplay and Hussain contributes sessions under the proposed coding split; evaluator clarification remains pending for lobby timing |
| [ASSETS.md](../art/ASSETS.md) | Confirmed Breaking Bad theme, shared style decisions, sprite owners/checklist, sizes/states, file paths, sources/credits or AI records, and status | Created; each owner maintains their groups, Bader coordinates; samples Day 4, required files Day 7 |
| [STYLE_GUIDE.md](../art/STYLE_GUIDE.md) | Bombing Bad industrial pixel-art palette, isometric DOM presentation, top HUD, corrected pickup mapping, and generation prompts | Bader supplied direction on 2026-10-10; all three review references, sample integration, dimensions, and performance before full production |
| `docs/planning/TEST_PLAN.md` (planned) | Map PRD requirements and replay scope to manual/automated checks; record browsers/machines, four-player tests, performance evidence, failures, and fixes | Each person adds checks as features arrive; use it together on Days 11–12 |

Keep these short and useful. PRD remains the product requirement reference;
PROJECT_PLAN remains the task/date reference; README remains the setup reference.
Record decisions/reasons in the relevant document rather than repeating the same
rule in several places. A separate contribution guide or decision-log folder can
wait until there is enough material to justify it.
