# Project structure and how the parts work together

**Decision status:** Mixed — Approved authority/conventions/technology/compression;
Approved coding/shared-file ownership; Proposed detailed folder tree;
runtime/dependency pins and local configuration Approved, including the
[2026-12-30 pins](#express-and-security-pins--2026-12-30); hosting Open.
**Implementation status:** The Classic Rel3c client at `/` owns entry, lobby,
fullscreen arena, results and offline replay. Node serves the authoritative
game through `/ws`. `movement-compat.ts` adapts combat input and path shapes to
the shared swept movement kernel. Full submission qualification remains open.
Use the [decision status guide](../planning/OPEN_DECISIONS.md#decision-status-guide) for labels.

Server authority, core multiplayer conventions, and the technology
choices below are confirmed. Coding/shared-file ownership is Approved; the detailed folder tree remains Proposed. The frontend
shell and server use the Approved TypeScript/Vite stack; existing source, tests,
and executable configuration have been migrated. The rest of the application tree
remains planned. See the setup record below for installed pins and check scope.

The [confirmed interface decisions](CONVENTIONS.md#2-confirmed-decisions-and-remaining-conventions)
record server-generated UUID player/room IDs, `x`/`y` axes, millisecond timers,
server authority, and `namespace:event` naming. Bader confirmed them to prevent
different implementations from depending on incompatible formats. Per-event
payload fields are still drafts. Coordinate units/anchors are Approved
in [CONVENTIONS.md](CONVENTIONS.md#approved-coordinate-units-and-anchors).

## Approved single Classic Client

Bader selected Classic at `/` as the sole official application on 2026-11-30.
The Modern restaurant-art entry and alternate lobby were intentionally removed.
They provided an alternate presentation of the same live room and combat
session. The older independent lobby preview originated as a movement and
networking prototype and has also been retired from application startup. Its
server half and the rest of the first server were removed on 2026-12-31
(commit 3dbed29). The [current server modules](#current-server-modules) are listed
below.

[main.ts](../../src/client/main.ts) mounts the live Rel3c application at `/`.
Old client-selection query parameters are stripped while fixture and artwork
parameters remain available. Classic Entry, Classic Lobby, arena and results
all use the same [application](../../src/client/app.ts) and
[session controller](../../src/client/session/lifecycle.ts). The supported
journey stays at `/` during room and match transitions.

The browser session owns one connection to `/ws`. The optional same-keyboard
test helper uses a separate connection for its simulated second player. The
server mounts one authoritative orchestrator, and Vite proxies its endpoint in
development and preview. The arena/art fixture mounts its own local view for
development and uses no live room. [Consolidation report and checks](../../reports/CLASSIC_CLIENT_CONSOLIDATION.md)

## Confirmed technology and setup

**Initial setup approved by Bader on 2026-10-09; application language changed to
TypeScript on 2026-10-11.** Bader confirmed that the assignment does not
restrict these libraries/tools; separate evaluator permission for `ws` or Vite
is not required. The lobby-rule clarification in GAME_RULES.md remains separate.

| Part | Selected decision | Reason / implementation follow-up |
| --- | --- | --- |
| Language | TypeScript with ES modules and strict checking for browser, server, game rules, shared definitions, tests, and code configuration | Approved on 2026-10-11, replacing the earlier JavaScript choice. Shared types keep consumers aligned; existing source migrated, game qualification pending |
| Backend runtime | Node.js 24 LTS | Exact patch in `.nvmrc` and supported major in `package.json`; minimal startup qualified below, game/backend qualification pending |
| HTTP | Express 5 for ordinary requests, on the one Node server that also carries `/ws` | Requested by the user on 2026-12-30, replacing hand-written routing. It adds no feature a player can see. [Record](#express-and-security-pins--2026-12-30) |
| Transport | `ws` on the Node server; native `WebSocket` in browsers | Use direct WebSocket messages following the agreed conventions; `ws` stays out of the browser bundle |
| Frontend framework | Rel3c installed through npm from `https://github.com/l3acler/Rel3c`, pinned to a full Git commit SHA | Its current package identifier is `Rel3c`; use the supported package entry, not runtime internals or a sibling-checkout path |
| Browser tooling | Vite with TypeScript; separate TypeScript checking | Vite transforms browser source; the checker verifies types. Rel3c owns UI lifecycle/state/DOM/events; separate browser/server checks installed |
| Dependency installation | npm with committed `package-lock.json` | Select exact dependency versions during setup and use locked installation from clean checkouts |
| Rule/server tests | Node's built-in test runner | Test DOM-independent rules and room transitions; real browser/multiplayer checks remain required |
| Initial server/storage | One authoritative Node process; room/session handling separate from gameplay rules; rooms and matches in memory | Keeps initial operation simple; server restart loses active rooms/matches, with no server-side persistence planned |
| Development connection | Vite serves the browser app and proxies `/ws` to Node | Browser connections use the frontend origin; choose/document actual ports and configuration during setup |
| Deployment shape | Node serves the built frontend and `/ws` from one origin on a host supporting a continuously running process and WebSockets | Built-frontend startup checked locally; hosting provider and deployment remain open |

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

### Approved TypeScript adoption

**Approved by Bader:** 2026-10-11. **Decision status:** Approved.
**Implementation status:** Existing source, tests, and code configuration migrated
on 2026-10-11. Strict browser/server checks, tests, build, and minimal startup
verified; gameplay/protocol implementation and full game qualification remain pending.

**Approved decision:** Use TypeScript with ES modules and `strict: true` for all
first-party application code: client/Rel3c views and state, Node server, shared
gameplay/protocol modules, tests, and executable code configuration. Keep HTML,
CSS, JSON fixtures, Markdown, and artwork in their existing formats. This
supersedes the JavaScript language selection from 2026-10-09; Node 24, Vite,
`ws`/native WebSocket, npm, DOM-only Rel3c, and their installed pins remain the
selected baseline.

- Start migration with shared contracts and types, then update their server and
  browser consumers. Keep one definition of each agreed shape and use simple
  types; avoid broad `any` or unchecked assertions that conceal contract errors.
  A type definition does not approve a Proposed payload or gameplay decision.
- Use the pinned Rel3c package's public TypeScript declarations. It exports
  `src/index.d.ts` through the supported `Rel3c` entry; its guide records strict
  checking with TypeScript 5.9.3. Do not rewrite framework/dependency code or import
  internal modules to make application code TypeScript. This is declaration
  availability, not qualification of this game's future TypeScript integration.
- Retain synchronous shared runtime validators and separate server authorization.
  Treat decoded external data as untrusted until validated and normalized.
  Type annotations disappear at runtime; they cannot enforce message shape,
  finite coordinates, ownership, context, ordering, or gameplay legality.
- Add a separate type-check command and require it alongside relevant tests and
  builds. Vite transforms `.ts` files but does not check their types. Keep browser
  and Node environments distinct in checker configuration so server-only imports
  and globals do not accidentally become browser dependencies.
- During migration, preserve existing startup/test behavior and actual file links.
  Temporary JavaScript is migration work, not a second long-term application
  language. Update scripts/imports/HTML and docs when files really move; do not
  document proposed commands as already available. Generated JavaScript/build
  output remains outside committed source.

**Reason/impact:** Shared checked contracts help the three owners find incompatible
fields, missing values, and incorrect calls before integration. Early migration
limits later conversion work. It adds compiler configuration, checking, and team
learning time; it does not establish runtime correctness or measured performance.
Existing JavaScript check evidence remains valid for those files and does not
qualify migrated code.

**Migration task:** Bader coordinates root tooling and client/replay conversion;
Qasim converts gameplay/shared rule values and their tests; Hussain converts
server/network/protocol/lobby/chat code and their tests. Each area's existing
reviewers in the Approved ownership contract review its conversion. Start with
shared contracts so owners can migrate against one checked boundary.
**Dependencies:** Approved module/field contracts, coordinated shared-file edits,
the pinned public Rel3c declarations, and selection/locking of the TypeScript and
needed Node/`ws` declaration package versions. The migration setup and its exact
tooling pins/check scope are recorded below; future game integration remains work.
**Acceptance; checks pending:** From a clean checkout, type checking passes with
strict application types; malformed typed call examples are caught; existing
runtime validator and Node tests pass; development server/proxy and built startup
work; the Rel3c shell mounts/disposes in Chrome and Firefox. Verify no Node-only
dependency enters the browser bundle and no duplicate shared definitions remain.
Record actual commands, pins, and check evidence. Full game qualification remains
separate.

**Migration setup and checks — 2026-10-11:** During the authorized merge repair,
existing client/server/shared source, tests, and Vite configuration were converted
to TypeScript. The current document decisions were retained. This setup uses
TypeScript **5.9.3** (matching the pinned Rel3c declaration-check baseline),
`tsx` **4.23.15**, `@types/node` **24.10.1** for Node 24, and `@types/ws`
**8.18.2**, with exact package versions and a regenerated lockfile.

`tsconfig.json` supplies strict/no-emit defaults and project references;
`config/tsconfig.client.json` checks browser/shared/game code with DOM and Vite
types; `config/tsconfig.server.json` checks
server/shared/game code, tests, and Vite configuration with Node types and no DOM
library. After the 2026-10-14 merge of the lobby-admission work,
`config/tsconfig.client-tests.json` also checks the Node-run `tests/client` files, which
import DOM-using browser modules, with DOM and Node types; the server project
excludes them so browser code stays out of it. `npm run check` runs all three.
Negative checker probes rejected `process` in browser code and `document` in
server code. Vite builds the frontend; `tsx`
runs Node startup and the built-in test runner. First-party `.js`/`.mjs` siblings
were removed to prevent ambiguous module resolution; `.js` import specifiers
follow TypeScript's NodeNext convention and resolve through `tsx`/Vite.

The backend retains the separately Approved local runtime settings, `/ws`
transport, development/preview proxy, built-frontend serving, and signal cleanup.
The incoming `GET /health` endpoint is retained as an additional HTTP route.
At that time `rooms.ts` and its six tests were a storage scaffold only, without a
game dispatcher. They were removed on 2026-12-31 (commit 3dbed29).

**Verification:** macOS 15.7.1 arm64, Node **24.21.0**, npm **11.16.0**.
Root and a separate clean `npm ci` installation passed strict checking, all
**65** Node tests, and the frontend build. Registry access failed with
ECONNRESET; installation used cached packages in a temporary npm cache. A locked
clean install succeeded offline; online fetching was not requalified.
Headless Chrome **154.0.8037.98** and Playwright Firefox **157.0** each rendered
one DOM view with no page/console errors in development, preview, and Node built
serving. Two isolated clients per mode connected to same-origin `/ws` without
compression; an oversize message closed only its sender with 1009, and its peer
closed normally with 1000. Hot reload disposed the previous app, removed its
old DOM node, and retained exactly one view in both browsers. Both entry modes
started from another working
directory; SIGINT and SIGTERM released open WebSockets and exited 0.
Browser tools/harnesses are temporary and are not project dependencies.
These checks qualify minimal migration/startup, not gameplay, replay, cross-machine
or four-player play, artwork/input, or the 60 FPS performance requirement.

References: [TypeScript checking, strictness, and erased annotations](https://www.typescriptlang.org/docs/handbook/2/basic-types.html),
[Vite TypeScript support and separate checking](https://vite.dev/guide/features.html#typescript),
and the installed pinned Rel3c package's public guide/declarations.

### Frontend framework initialization

<a id="approved-runtime-and-dependency-pins"></a>

**Exact runtime/dependency pins approved by Bader:** 2026-10-11.
**Decision status:** Approved for the runtime/dependency pin set in the table below,
including the later transport dependency. Bader accepted the implemented setup
after reviewing the local configuration and exact versions.
The later TypeScript migration selects checker/declaration versions in its
separate setup record above. Runtime/transport pins remain; the later framework
reset fix is recorded below.
**Reason/impact:** Use one reproducible baseline across clean installations;
framework/dependency updates deliberately change the pins and rerun affected checks.
Full game/browser/performance qualification and teammate review remain pending;
approval does not expand the existing startup/transport verification scope.

**Task:** Install Rel3c from GitHub and mount a minimal DOM-rendered page.
**Owner:** Bader, through the authorized framework-initialization task on 2026-10-10.
**Reviewers:** Qasim and Hussain; team review pending. **Dependencies:** Approved
then-selected JavaScript/Vite/npm/Rel3c stack and access to the public framework
repository. TypeScript migration is a separate task approved on 2026-10-11 above.
These setup selections implement that request; they do not approve game schemas.

| Dependency | Exact selection | Recorded in |
| --- | --- | --- |
| Node.js | 24.21.0 | `.nvmrc`; `package.json` supports 24.x |
| npm | 11.16.0 | `package.json` engines/packageManager |
| Vite | 8.3.7 (Approved baseline: 8.3.4) | `package.json` and `package-lock.json`; [2026-12-30 record](#express-and-security-pins--2026-12-30) |
| Express | 5.3.0, with `@types/express` 5.0.6 (not in the Approved baseline) | `package.json` and `package-lock.json`; [2026-12-30 record](#express-and-security-pins--2026-12-30) |
| Rel3c 0.1.0 | `d67b47759843bae998599505c12cc1b64350e8e0` | Full Git SHA in `package.json` and `package-lock.json`; published recorder fix adopted 2026-11-01 below |
| ws | 8.23.4 (Approved baseline: 8.22.0) | `package.json` and `package-lock.json`; checks in the compression section |

<a id="express-and-security-pins--2026-12-30"></a>

#### Express and security pins — 2026-12-30

**Requested by:** the user, in the Express migration task of 2026-12-30.
**Decision status:** Accepted by the user on 2026-12-31, as the
[only owner of the project](../planning/OPEN_DECISIONS.md#one-owner--2026-12-31).
Implemented on the branch `refactor/express-backend-migration`.

| Change | Reason |
| --- | --- |
| Express 5.3.0 added | Requested. It replaces hand-written routing for three kinds of address. The previous code worked, and this adds packages to install and keep updated |
| ws 8.22.0 → 8.23.4 | 8.22.0 queues answers without limit for a peer that pings and never reads. `connection-abuse.test.ts` fails on it and passes on 8.23.4 |
| Vite 8.3.4 → 8.3.7 | `npm audit` reported a critical advisory for the development server |

**Impact:** Addresses, statuses, headers, bodies, messages, timing and commands
stay the same, apart from the differences listed in the
[final report](../../reports/express-migration/13_FINAL_MIGRATION_REPORT.md). Do not go back
to the older `ws` or Vite; the [rollback guide](../../reports/express-migration/12_ROLLBACK_GUIDE.md)
keeps both.

### Published recorder fix adoption — 2026-11-01

**Selected by Bader:** Adopt the published Rel3c GitHub update in this game;
publish no new framework branch. **Reason:** Recording size accounting traversed
and serialized accumulated history on every update, causing progressive lag.
The exact published revision is
[`d67b47759843bae998599505c12cc1b64350e8e0`](https://github.com/l3acler/Rel3c/commit/d67b47759843bae998599505c12cc1b64350e8e0).
It retains public API/format/limits and introduces incremental recorder accounting
and cached status. Its public guide and package exports were inspected. npm installs
it from GitHub; no installed runtime is patched and no sibling dependency is used.
Only Rel3c changes in the package/lockfile; existing work remains intact.

**Verification:** `npm run check`, `npm test` (671 tests), `npm run build` and
`git diff --check` passed against the installed revision. The game's 1,200-update
headless benchmark now stays near 1 ms/update; workload/results and limits are
recorded in [REPLAY.md](REPLAY.md#installed-recorder-performance-check--2026-11-01).
Checks ran on Node 26.3.0/npm 11.16.0; selected Node 24 and actual browser
paint/input/frame-rate qualification remain pending.

**Known compatibility limit:** Published main branches before the separately
adopted fallback-key reset fix below; this revision does **not** contain that fix.
The fallback `Unidentified`/empty-code multi-key reset edge case is therefore an
upstream follow-up. Ordinary game tests do not establish that browser edge case
is resolved. No combined unpublished revision is used as a dependency.

**Keyboard reset fix, 2026-10-15:** Bader explicitly approved applying,
publishing, and adopting a localized framework fix after the input fixture exposed
an `Unidentified`-code collision. Two fallback keys shared one framework held-key
identity; releasing one could suppress a later blur/hidden reset. The
[published four-file fix](https://github.com/l3acler/Rel3c/commit/d8ae13c89a26c182040cc98d7f7a43543b5d3be4)
on `fix/unidentified-key-resets` uses key/location when code is empty or
`Unidentified`, adds two regression tests, and updates both public guides. It
changes no API or declaration. All 675 framework tests and `npm run smoke` passed
under Node 24.21.0. That adoption installed the exact reachable commit through npm;
no installed-package patch or sibling dependency is used. See the
[keyboard implementation/evidence](KEYBOARD_INPUT.md) for game checks and remaining
Firefox/session qualification. This approval does not settle protocol schemas.

Before the original integration, revision `c7ad9e2`'s
[quick start](https://github.com/l3acler/Rel3c/blob/c7ad9e2b90a2a9b727673e2cab2f8cdb0885e5be/docs/quickstart.md),
[application guide](https://github.com/l3acler/Rel3c/blob/c7ad9e2b90a2a9b727673e2cab2f8cdb0885e5be/docs/api/application.md),
[DOM guide](https://github.com/l3acler/Rel3c/blob/c7ad9e2b90a2a9b727673e2cab2f8cdb0885e5be/docs/api/dom.md),
[event guide](https://github.com/l3acler/Rel3c/blob/c7ad9e2b90a2a9b727673e2cab2f8cdb0885e5be/docs/api/events.md),
and package exports were inspected. The supported package root resolves to
`src/index.js`; application code imports only `Rel3c`, with no runtime
internals, copied framework source, sibling dependency, or substitute UI framework.

`src/client/main.ts` selects the Classic Client or an explicit arena/art fixture.
Both mount through public Rel3c APIs and dispose through Vite's hot-reload
lifecycle. The fixture adds no live session or simulation loop.

Bader requested the newly pushed framework revision on 2026-10-10. Its package
identifier changed from `mini-framework` to `Rel3c`; dependency/import guidance
now uses that public name. The previous installed revision is replaced through
the updated lockfile rather than retained as a second framework.

Development uses loopback port 5173; built preview uses loopback port 4173, both
with strict port selection. No environment variables are required for defaults.
The Approved [local runtime configuration](#local-runtime-configuration) now
provides Node startup/shutdown, the configured `/ws` proxy, and same-origin built
serving. The one [game server](#current-server-modules) behind it handles lobby,
match, pause and chat messages. The transport factory and `ws` pin are recorded in
the compression section.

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
**Implementation status:** Transport configuration factory implemented;
isolated handshake/byte-limit checks verified. Application startup is implemented
in the local runtime section; game protocol, bandwidth, and performance checks pending.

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
[createGameTransport()](../../src/server/realtime/transport.ts), using the
public `WebSocketServer` constructor from `ws`, pinned in package.json
and package-lock.json. It opens no port of its own.
[application.ts](../../src/server/application.ts) hands it `/ws` upgrades from the
one HTTP server and owns the lifetime of both; [main.ts](../../src/server/main.ts)
handles startup and signals. The [server module map](#current-server-modules) lists the rest.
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

**Owner:** Hussain for server configuration/transport. **Reviewers:**
Bader for browser performance and Qasim for demanding publication workloads;
coding ownership is Approved. **Dependencies:** Selected setup, Approved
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
is Approved; this historical task owner record is unchanged. **Dependencies:** Approved compression/client-cap policies,
the selected Node runtime, and the `ws` public API. The pin was selected during
implementation after inspecting ws 8.22.0's public README and exports.

**Now:** [match-delivery.test.ts](../../tests/server/match-delivery.test.ts) checks
the byte boundary (whole and fragmented) and that compression is never negotiated,
and [realtime-dispatch.test.ts](../../tests/server/realtime-dispatch.test.ts) checks
that an oversized message closes only its sender. Run `npm test`; these tests need
loopback sockets. The record below describes the first transport tests, removed on
2026-12-31 (commit 3dbed29).

`websocket.test.ts` used the real factory with an isolated echo fixture. It checked
compression offers/negotiation, Unicode text, inclusive whole/fragmented byte
boundaries, oversize connection isolation, and rejection of upgrades outside `/ws`.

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
**Pending:** approved schemas and admission, game/session lifecycle
integration, and representative traffic/server/browser profiling. The 60 FPS
requirement remains unverified; no game workload was available for profiling.

#### Connection setup check

> Historical record. The server code checked here was removed on 2026-12-31
> (commit 3dbed29); see the [current server modules](#current-server-modules).
> Live tests: `tests/server/application.test.ts`, `startup.test.ts`.

**Task:** Attach the transport factory to the existing Node HTTP server and confirm a
browser connects, with development logging. **Requested:** by the user on 2026-10-12;
coding ownership remains Proposed. **Reviewers:** team review pending. Socket.IO was
requested first and not used, because it conflicts with the Approved native-WebSocket
transport, message format, and heartbeat above.

**Historical implementation (2026-10-12):** [main.ts](../../src/server/main.ts)
passed its single HTTP server to `createGameWebSocketServer` on port 8080, and
`connections.ts` logged each connection and
disconnection, plus transport errors that would otherwise stop the process.
The [2026-10-17 integration](#local-runtime-configuration) now creates transport
through `application.ts`, attaches those same handlers before listening, and
uses the Approved configurable backend port.
[connection.ts](../../src/client/network/connection.ts) owns the page's one browser
`WebSocket`, opened from [main.ts](../../src/client/main.ts) after mounting and closed
when hot reload replaces the app. It stays outside Rel3c state, uses the page origin
(`/ws`, proxied by Vite for development and preview), logs only in development, and
does not reconnect automatically (manual recovery is Approved in
[LOBBIES.md](../product/LOBBIES.md#approved-connection-recovery)). The `#n` in
server logs is a log label, not a player ID. At this setup step, no message was
sent or dispatched; the subsequent identity task is recorded below.
`connections.test.ts` checks the log lines,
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

> Historical record. The server code checked here was removed on 2026-12-31
> (commit 3dbed29); see the [current server modules](#current-server-modules).
> The live server assigns a player ID at the first seat and sends no
> `player:connected`.

**Task:** Assign a server UUID to each accepted WebSocket, keep connection records
separate from gameplay, and tell that browser its ID. **Authorization:** User's
Player Connection request, 2026-10-12. **Reviewers:** Team review pending.
**Dependencies:** Existing `ws`/native WebSocket setup and Approved common
envelope/UUID conventions. Nickname admission and rooms are excluded from this
task; the existing room API is unchanged.

`trackConnections` owns one in-memory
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

> Historical record. The server code checked here was removed on 2026-12-31
> (commit 3dbed29); see the [current server modules](#current-server-modules).
> Live tests: `tests/server/admission.test.ts`, `tests/client/lobby-integration.test.ts`.

**Task:** Show a controlled nickname input and Join button, reject blank drafts,
and send one `player:join` per submit through the existing connection.
**Authorization:** User's Nickname / Join implementation request, 2026-10-12.
**Reviewers:** Bader/Qasim; team review pending. **Dependencies:** Pinned public
Rel3c input/action APIs, existing connection identity, common envelope, request ID
and byte-limit conventions. Server Join Handling is a separate next task.

The preview's former `src/client/screens/nickname.ts` returned configuration for the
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
owned one preview request adapter per existing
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

> Historical record. The server code checked here was removed on 2026-12-31
> (commit 3dbed29); see the [current server modules](#current-server-modules).
> Live tests: `tests/server/admission.test.ts`, `room-lifecycle.test.ts`.

**Task/authorization:** User's Server Join Handling + Room Updates request,
2026-10-12. **Reviewers:** Bader, Qasim, and Hussain; team review pending.
**Dependencies:** Existing server/socket/identity/nickname screen, Approved
nickname/room/UUID conventions, and the user-authorized minimal schemas in
[MESSAGES.md](MESSAGES.md#implemented-room-membership-messages).

`connections.ts` attaches the
`WebSocket room handler` to each existing identity.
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

> Historical record. The server code checked here was removed on 2026-12-31
> (commit 3dbed29); see the [current server modules](#current-server-modules).
> Live tests: `tests/server/admission.test.ts`, `room-lifecycle.test.ts`.

**Task/authorization:** User's “Make name claims follow membership and protect
eligible rematch returnees” request, 2026-10-12. **Reviewers:** Bader, Qasim,
and Hussain; team review pending. This implements the Approved policies in
[GAME_RULES.md](../product/GAME_RULES.md#approved-nickname-uniqueness) and
[POST_MATCH.md](../product/POST_MATCH.md#approved-shared-rematch-lobby-policy)
without adding C2/C7 messages or changing their open schemas.

The existing `room store` derives nickname ownership
from accepted roster entries and room-owned pending rematch reservations. There
is no global name registry. `addPlayer()` uses the shared validator/comparison
and copies the normalized accepted name. `finishRoom(roomId, nowMs)` snapshots
eligible roster identities/names at authoritative match completion. The first
`joinRematch()` creates the shared destination; later calls use that destination.
Admission checks member names, reserved names, and reserved seats synchronously
before moving membership. Success consumes that identity's reservation; failure
preserves the old membership/name. Repeated returns keep one membership.

The `transport admission boundary`,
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
`rematch.test.ts` adds 20 logical-time checks;
`join.test.ts` adds 10 real loopback WebSocket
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

> Historical record. The server code checked here was removed on 2026-12-31
> (commit 3dbed29); see the [current server modules](#current-server-modules).
> Live tests: `tests/server/admission.test.ts`.

**Authorization/date:** User's Public Quick play assignment, Private lobby
creation, and Admission by room code implementation request, 2026-10-12.
**Implementation:** Real synchronous server admission and secure live code
allocation, reservation/name protection, initial/transfer Host, due provisional
lobby deadlines, Approved completed-result request retention (aligned 2026-10-14), and
Rel3c entry/waiting integration. The prior Join/Leave flow and envelope are reused.
**Evidence and limits:** [LOBBY_ADMISSION_CHECKS.md](LOBBY_ADMISSION_CHECKS.md)
records focused/full checks, browser scenarios, environment and remaining work.
This does not qualify gameplay, R04, the full Los Pollos scene, or post-match UI.

### Local runtime configuration

**Selected:** 2026-10-11, during Bader's delegated decision/setup task.
**Approved by Bader:** 2026-10-11, after reviewing the implemented runtime defaults.
**Decision status:** Approved local configuration within the already Approved
development/deployment shape. Team implementation review and hosting selection
remain pending. This approval does not select game event schemas or operational
resource budgets.
**Task:** Start the Node backend, proxy `/ws` during development, and serve the
built Rel3c page and WebSockets from one Node origin. **Owner:** Bader through
this authorized task. **Reviewers:** Hussain and Qasim; review pending.
**Dependencies:** Selected Node 24/Vite/ws pins and Approved transport settings.
The player sees the existing minimal page; no demonstration/game controls were added.

| Setting | Selected behavior |
| --- | --- |
| Backend | `SERVER_HOST` defaults to `127.0.0.1`; `SERVER_PORT` defaults to 3000 and must be an integer from 1 through 65535 |
| Added 2026-12-23: port and LAN | `PORT` is used when `SERVER_PORT` is unset (hosting platforms). `--lan` (in `npm run play`) binds `0.0.0.0` unless `SERVER_HOST` is set and prints the address for other computers on the network |
| Added 2026-12-23: HTTP | `GET /share-origin` returns that address (or null) for invite links. Built files carry ETags (304 on match), text is gzipped, and hashed JS/CSS is cached as immutable; other files use `no-cache` |
| Vite development/preview | Loopback ports 5173/4173; strict ports; both proxy exactly `/ws` (including a query string) to the configured backend with WebSocket support |
| Environment | Process environment only; no environment file loaded. Set backend overrides consistently on backend and Vite commands. Wildcard bind addresses use loopback as the proxy target |
| Built serving | Node serves only files within `dist/`, including `/` as `index.html`; supports GET/HEAD and asset MIME types, rejects traversal/escaping symlinks, and returns 404 for unknown routes |
| Startup/shutdown | Development watches the backend; built startup fails if `dist/index.html` is missing. Occupied ports fail. SIGINT/SIGTERM close HTTP connections and terminate transport sockets |

**Now:** [config.ts](../../src/server/config.ts) validates `SERVER_HOST`/`SERVER_PORT`
and shares settings with [vite.config.ts](../../vite.config.ts).
[application.ts](../../src/server/application.ts) owns HTTP/transport resources and
built serving and creates the one
[orchestrator](../../src/server/orchestrator.ts), which handles gameplay dispatch
and runs the Approved heartbeat; [main.ts](../../src/server/main.ts) owns startup
and signal shutdown. Paths resolve from the entry file.

**Update 2026-12-30:** [Express](../../src/server/http/app.ts) answers ordinary
requests on the same Node server. The settings above are unchanged. `listen` and
`close` now always settle, also when the server is closed while it is starting,
and shutdown ends connections that never finish their request.

**Reason/impact:** Preserve both main's Approved runtime behavior and the PR's
user-authorized lobby work. No schema, gameplay or tuning decision changes.
The [development guide commands](DEVELOPMENT.md#run-the-frontend-shell) describe the
integrated startup. Hosting, TLS/deploy configuration, remaining protocol work,
four-player gameplay and performance qualification remain open. S1 is not fully Done.

**Integration verification on 2026-10-17:** macOS arm64, Node 24.21.0, npm
11.16.0. A fresh `npm ci` using the unchanged lockfile, all three strict checker
projects, **364 tests**, and the Vite production build passed.
The new [real-entry-point test](../../tests/server/startup.test.ts) starts
`src/server/main.ts --dev` on a configured port, checks health/source isolation,
assigns distinct connection UUIDs, creates/joins a code lobby with two independent
clients, exchanges authoritative Unicode chat, then checks SIGTERM closes sockets
and releases the port. Existing application tests retain built GET/HEAD/MIME,
missing-build, traversal/symlink isolation, occupied-port, oversize/shutdown and
real Vite-proxy checks. Test logs remain in
`/private/tmp/bombing-bad-pr4-tests.log` for this run. These are automated Node
integration checks; no new browser, cross-machine or gameplay performance claim.

**Historical verification on 2026-10-11:** main's original startup implementation
passed 59 Node tests and the production build in the root and a separate locked
checkout; its clean installation reported zero vulnerabilities. The following
browser observations belong to that earlier minimal startup, rather than the
newly integrated lobby/chat flow.

A temporary browser harness checked headless Chrome 154.0.8037.98 and Playwright
Firefox 157.0 against development (5173), built preview (4173), and Node built
serving (3001 override, alongside the development backend on 3000). Each mode
rendered one Rel3c view with no page/console errors and connected two isolated
browser contexts to same-origin `/ws`. Compression was absent; an 8,193-byte
message closed only its sender with 1009, and the other client closed normally
with 1000. Both Node entries started from another working directory and exited
with code 0 after SIGTERM. Browser tools/harnesses are temporary, outside the
project dependencies. A separate entry-point check sent both SIGINT and SIGTERM
while a WebSocket was open: each process exited 0, released the connection, and
allowed the next process to reuse the port. These checks establish minimal startup/transport, not
game dispatch, heartbeat/departures, cross-machine/four-player play, or performance.

References checked during implementation: [Vite proxy options](https://vite.dev/config/server-options#server-proxy),
[Node 24 HTTP lifecycle](https://nodejs.org/docs/latest-v24.x/api/http.html), and
the pinned [ws public API](https://github.com/websockets/ws/blob/8.22.0/doc/ws.md).

## 1. Suggested folder structure

Documentation uses the grouped layout below; see the [documentation index](../README.md).
Most application, asset, and test files remain planned until their tasks start.
The game is playable, and the `src/server/`, `src/game/` and protocol files that
exist are listed under [current server modules](#current-server-modules) and in the
tree below. Shared contract checks are described in
[CONTRACT_CHECKS.md](CONTRACT_CHECKS.md). The future TEST_PLAN.md remains planned.

Existing application/test/configuration files use TypeScript. The additional
application folders below remain planned; the detailed folder layout remains
Proposed. TypeScript adoption is separately Approved.

```text
bomberman-dom/
├── README.md                  How to set up and run the project
├── AGENTS.md                  Instructions for coding agents
├── .gitignore
├── package.json               ES modules, runtime/dependencies, actual scripts at setup
├── package-lock.json          Committed npm dependency lockfile at setup
├── .nvmrc                     Exact Node 24 patch version at setup
├── vite.config.ts             Browser build and /ws development proxy at setup
├── index.html                 Vite HTML entry loading src/client/main.ts
├── tsconfig.json              Shared strict defaults and environment references
│
├── config/                    Environment-specific TypeScript checking
│   ├── tsconfig.client.json   Browser/shared/game code with DOM types
│   ├── tsconfig.client-tests.json  Node-run client tests with DOM and Node types
│   └── tsconfig.server.json   Server/shared/game/tests and Vite config with Node types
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
│   │   ├── movement.ts, player-collision.ts, movement-compat.ts
│   │   ├── abilities.ts       Bad Blood abilities
│   │   ├── bots.ts            What a bot presses
│   │   └── lobby-patrol.ts    Where lobby bots walk
│   │
│   ├── server/                Connect players and run authoritative matches
│   │                          (files: see "Current server modules" below)
│   │
│   └── shared/                Small definitions used by more than one part
│       ├── protocol/          Common envelope and per-event validators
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

<a id="server-files"></a>
<a id="current-server-modules"></a>

#### Current server modules

The `src/server/` part of the tree above was a proposal and the code has grown past
it. This is the whole server. "None" means the module keeps nothing between calls.

| Module | State it owns |
| --- | --- |
| [main.ts](../../src/server/main.ts) | The process: command line, environment, signals |
| [config.ts](../../src/server/config.ts) | None: host, port and share addresses |
| [application.ts](../../src/server/application.ts) | The one HTTP server, `/ws` upgrades, startup and shutdown |
| [http/app.ts](../../src/server/http/app.ts) | None: Express routes and failures |
| [http/frontend.ts](../../src/server/http/frontend.ts) | The cache of compressed built files |
| [realtime/transport.ts](../../src/server/realtime/transport.ts) | None: `ws` settings |
| [realtime/peers.ts](../../src/server/realtime/peers.ts) | Connected sockets, their listeners and the heartbeat timer |
| [realtime/replies.ts](../../src/server/realtime/replies.ts) | None: private replies |
| [heartbeat.ts](../../src/server/heartbeat.ts) | Each connection's outstanding probe |
| [orchestrator.ts](../../src/server/orchestrator.ts) | The rooms: admission, seats, settings and closing; message dispatch |
| [room.ts](../../src/server/room.ts) | None: what a room and a connection are, and `room:update` |
| [room-start.ts](../../src/server/room-start.ts) | Each room's wait and countdown timers |
| [room-list.ts](../../src/server/room-list.ts) | The list of open rooms and who has seen what |
| [room-codes.ts](../../src/server/room-codes.ts) | None: makes a six-letter code |
| [lobby-movement.ts](../../src/server/lobby-movement.ts) | Lobby positions and queued lobby input |
| [match-runner.ts](../../src/server/match-runner.ts) | Every running match; the only writer of a room's match |
| [match-inputs.ts](../../src/server/match-inputs.ts) | One match's queued input |
| [match-pause.ts](../../src/server/match-pause.ts) | One match's pause vote and pause |
| [pause-replies.ts](../../src/server/pause-replies.ts) | One connection's remembered pause answers |
| [fixed-step.ts](../../src/server/fixed-step.ts) | Step timelines and the one match scheduler |
| [chat.ts](../../src/server/chat.ts) | One connection's chat allowance; adds lines to a room's chat log |

Two fields of a room are shared. Its phase is set where each phase begins:
`room-start.ts` for the countdown, `match-runner.ts` for the results and the
orchestrator otherwise. Its players belong to the orchestrator, but a match that
ends drops those who never came back.

Rooms and admission stay together in `orchestrator.ts` because they change the
same records in one step. Splitting them into separate room and match stores, as
first proposed, would have needed one shared context object that everything can
write to. There are no controller, service or repository folders, because three
addresses and no database give them nothing to hold.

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

**Since 2026-12-31** [one owner](../planning/OPEN_DECISIONS.md#one-owner--2026-12-31)
maintains every part and no second reviewer is required. The split below records
who built what.

The coding split below is Approved by Bader on 2026-10-11. The
[ownership contract](#coding-ownership-recommendation) records primary
maintainers and reviewers for shared files.
The separately Approved sprite split is unchanged.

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

<a id="coding-ownership-recommendation"></a>

### Approved coding and shared-file ownership

**Prepared:** 2026-10-11. **Approved by Bader:** 2026-10-11.
**Decision status:** Approved.
**Implementation status:** Assignments recorded; most feature files
and their integration checks remain planned.

**Approved decision:** Keep the existing three development tracks. Give each area
one primary maintainer and at least one other person to review its changes.
Primary maintenance means coordinating edits, keeping that area's tasks/docs
current, and verifying its handoff; it does not prevent teammates from helping.
Bader coordinates integration and records project decisions. Every owner remains
responsible for their own rule, server, or browser checks before integration.

| Area / planned or existing files | Primary maintainer | Reviewer and handoff |
| --- | --- | --- |
| Client startup, Rel3c state/actions, game/results/replay screens, rendering and gameplay input | Bader | Hussain reviews screen/session lifecycle; Qasim reviews rule-to-display and prediction consistency |
| `src/game/`, shared movement/collision primitives, and `tests/game/` | Qasim | Bader reviews movement reuse/display data; Hussain reviews supplied inputs/time and server integration |
| `src/server/`, authoritative scheduling, rooms/chat/connections, and `tests/server/` | Hussain | Qasim reviews rule admission/timing/outcomes; Bader reviews browser-facing behavior and cleanup |
| `src/client/network/`, nickname/waiting screens, and chat component | Hussain | Bader reviews use of the existing Rel3c app/actions, input focus, and disposal; Qasim reviews lobby movement integration where affected |
| `src/shared/protocol/`, event registry/validators, and contract fixtures/tests | Hussain | Bader and Qasim review changed message/entity contracts and their affected consumers. This includes future maintenance of the existing `common.ts`; its original authorship/check evidence stays intact |
| Shared gameplay values/catalogs in the planned `src/shared/constants.ts` | Qasim | Hussain reviews validation/server use; Bader reviews asset/display/replay mapping. Other shared modules receive an explicit owner when their purpose is agreed |
| Root runtime/dependency/build files: package/lockfile, Node/npm settings, Vite configuration, and HTML entry | Bader | Hussain reviews server/proxy/runtime effects. Server-specific configuration remains Hussain's area; contribute coordinated changes rather than maintaining separate root setups |
| Cross-area demonstrations and fixes | Each affected area's maintainer owns their part; Bader coordinates the gate | Use actual rule + server + browser integration at the recorded milestones. A local replacement function or fixture alone does not complete the gate |

Tests and fixtures follow the area they verify; mixed fixtures have a named
maintainer in the task. Bader maintains the contract/document entry points and
decision checklist, while owners supply accurate topic changes and evidence.
This ownership decision does not relocate files or create the entire planned tree.
The Approved validation decision places its registry under
`src/shared/protocol/`; the older suggested `src/shared/messages.ts` target path is not
an additional competing registry.

**Shared-file coordination:** Name the maintainer and reviewer when a task starts.
Coordinate overlapping edits before working on the same file, then keep changes
small enough for the affected people to review. A public rule/protocol/state
contract change includes its source document, accepted/rejected fixtures, and
checks for affected callers; consumers review its meaning together before
integration. Bader resolves consequential scope/behavior choices. This is task
coordination, not a requirement to request permission for routine edits already
authorized by the user.

Continue with mock inputs, replacement rule functions, and sample snapshots while
another owner's implementation is unfinished. Use the Approved game-rule
signatures, validation strategy, and separately Approved browser/screen interfaces;
remaining exact schemas retain their Proposed/Open status. Replace mocks with real
integrations at M1–M4. The [client-foundation review](CLIENT_FOUNDATION.md) records
current independent checks and the remaining controller/session handoff.
Keep sprite work with the Approved owners: Bader characters, Qasim equipment/UI
images, Hussain map/lobby artwork. Artwork ownership never transfers map-generation
or collision rules away from Qasim.

**Reason and impact:** This preserves the planned split, gives shared code a
clear maintainer, and distributes implementation/review instead of assigning
all integration fixes to Bader. Calendar/capacity still need agreement; ownership
does not establish that the two-week estimates fit available hours. Daily check-in,
task-board location, and merge/review tooling remain separate Open decisions.
GitHub's [code-owner documentation](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-code-owners)
describes mapping repository paths to people and requesting reviews. That can
automate this map later, once actual GitHub identities/access are known; no
CODEOWNERS file, review requests, or repository enforcement is configured here.

**Coordinator:** Bader. **Reviewers:** Qasim and Hussain.
**Dependencies:** Agreed public interfaces and actual capacity/calendar review.
**Acceptance checks; pending:** Every active task names
an owner, reviewer, dependencies, and observable completion condition; shared
files have one recorded maintainer; affected consumers check interface changes;
the next milestone uses all three real implementations with recorded evidence.
Approved assignments alone do not verify any game feature.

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

### Fullscreen live and replay presentation

The live shell owns the session, resize observations, held inputs, and the
animation-frame scene sampler. The [fullscreen stage](FULLSCREEN_ARENA.md)
fits the logical board from its dimensions and viewport size. The HUD is in
screen space. Rel3c keeps terrain and entities keyed while chat, results, and
connection notices enter and exit their own scopes. The [shared room chat](ROOM_CHAT_UI.md)
uses one component on the connected lobby, arena, and results. The session owns
history and acknowledged sends. Chat-only deliveries update the chat field
while the scene sampler and scoped terrain bindings retain their existing jobs.
Rematch actions use the same connection and acknowledgement flow.

Playback mounts its own Rel3c view over the frozen live result. It shares the
viewport fit and HUD and accepts frame batches from the existing playback worker.
Capture remains in its own worker. Both workers retain their existing disposal
boundaries. Client overlay state stays outside the recording.

## 4. Rules that keep the structure manageable

- Game-rule code does not import browser UI or socket code. It accepts supplied
  inputs/time and returns information that can be tested independently.
- Server code calls the game rules. It does not duplicate collision or damage logic.
- Review the [Approved game-rule function contract](INTERFACES.md#game-rule-function-contract-recommendation)
  for create/step/snapshot functions and a shared server/browser movement helper;
  its signatures are Approved and its data schemas remain Open.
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
- Replay presents recorded updates in a separate Rel3c view with its own
  playback controls and lifetime. It reuses the live board fit and HUD.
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
| [GAME_RULES.md](../product/GAME_RULES.md) | Selected provisional lobby policy, approved movement/controls, bomb/life/upgrade/outcome/departure rules, room assignment/admission, shared map rules, and planned checks; record remaining decisions as agreed | Bader approved sections 4–7 on 2026-10-10; Qasim maintains gameplay and Hussain contributes sessions under the Approved coding split; evaluator clarification remains pending for lobby timing |
| [ASSETS.md](../art/ASSETS.md) | Confirmed Breaking Bad theme, shared style decisions, sprite owners/checklist, sizes/states, file paths, sources/credits or AI records, and status | Created; each owner maintains their groups, Bader coordinates; samples Day 4, required files Day 7 |
| [STYLE_GUIDE.md](../art/STYLE_GUIDE.md) | Bombing Bad industrial palette, smooth 2D sprites, top-down DOM presentation, top HUD, corrected pickup mapping, and generation prompts | Initial direction supplied on 2026-10-10; Bader approved smooth 2D/top-down revisions on 2026-10-29 and the generated smooth chibi look for every asset on 2026-10-30; renderer/art migration pending; all three review references, sample integration, dimensions, and performance before full production |
| `docs/planning/TEST_PLAN.md` (planned) | Map PRD requirements and replay scope to manual/automated checks; record browsers/machines, four-player tests, performance evidence, failures, and fixes | Each person adds checks as features arrive; use it together on Days 11–12 |

Keep these short and useful. PRD remains the product requirement reference;
PROJECT_PLAN remains the task/date reference; README remains the setup reference.
Record decisions/reasons in the relevant document rather than repeating the same
rule in several places. A separate contribution guide or decision-log folder can
wait until there is enough material to justify it.
