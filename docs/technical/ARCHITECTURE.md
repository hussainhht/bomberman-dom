# Project structure and how the parts work together

**Decision status:** Mixed — Approved authority/conventions/technology/compression;
Approved coding/shared-file ownership; Proposed detailed folder tree;
runtime/dependency pins and local configuration Approved; hosting Open.
**Implementation status:** Rel3c/Vite placeholder arena display and WebSocket
configuration factory, Node startup, built-frontend serving, and Vite proxy
implemented; game protocol, gameplay, and full-stack qualification pending.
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

## Confirmed technology and setup

**Initial setup approved by Bader on 2026-10-09; application language changed to
TypeScript on 2026-10-11.** Bader confirmed that the assignment does not
restrict these libraries/tools; separate evaluator permission for `ws` or Vite
is not required. The lobby-rule clarification in GAME_RULES.md remains separate.

| Part | Selected decision | Reason / implementation follow-up |
| --- | --- | --- |
| Language | TypeScript with ES modules and strict checking for browser, server, game rules, shared definitions, tests, and code configuration | Approved on 2026-10-11, replacing the earlier JavaScript choice. Shared types keep consumers aligned; existing source migrated, game qualification pending |
| Backend runtime | Node.js 24 LTS | Exact patch in `.nvmrc` and supported major in `package.json`; minimal startup qualified below, game/backend qualification pending |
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
library. `npm run check` runs both. Negative checker probes rejected `process`
in browser code and `document` in server code. Vite builds the frontend; `tsx`
runs Node startup and the built-in test runner. First-party `.js`/`.mjs` siblings
were removed to prevent ambiguous module resolution; `.js` import specifiers
follow TypeScript's NodeNext convention and resolve through `tsx`/Vite.

The backend retains the separately Approved local runtime settings, `/ws`
transport, development/preview proxy, built-frontend serving, and signal cleanup.
The incoming `GET /health` endpoint is retained as an additional HTTP route.
`rooms.ts` and its six tests are a storage scaffold only: they do not implement
nickname validation, deadline/phase eligibility, one-room membership, countdown,
or the Proposed join/snapshot schemas. No game dispatcher is attached.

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
| Vite | 8.3.4 | `package.json` and `package-lock.json` |
| Rel3c 0.1.0 | `d8ae13c89a26c182040cc98d7f7a43543b5d3be4` | Full Git SHA in `package.json` and `package-lock.json`; keyboard reset fix adopted 2026-10-15 below |
| ws | 8.22.0 | `package.json` and `package-lock.json`; checks in the compression section |

**Keyboard reset fix, 2026-10-15:** Bader explicitly approved applying,
publishing, and adopting a localized framework fix after the input fixture exposed
an `Unidentified`-code collision. Two fallback keys shared one framework held-key
identity; releasing one could suppress a later blur/hidden reset. The
[published four-file fix](https://github.com/l3acler/Rel3c/commit/d8ae13c89a26c182040cc98d7f7a43543b5d3be4)
on `fix/unidentified-key-resets` uses key/location when code is empty or
`Unidentified`, adds two regression tests, and updates both public guides. It
changes no API or declaration. All 675 framework tests and `npm run smoke` passed
under Node 24.21.0. The game installs that exact reachable commit through npm;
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

`src/client/main.ts` now mounts the local [placeholder arena display](ARENA_DISPLAY.md)
through public Rel3c APIs and disposes it through Vite's hot-reload lifecycle.
The original heading-only setup has been replaced; gameplay and integrated
screens remain follow-up tasks. The display fixture adds no simulation loop.

Bader requested the newly pushed framework revision on 2026-10-10. Its package
identifier changed from `mini-framework` to `Rel3c`; dependency/import guidance
now uses that public name. The previous installed revision is replaced through
the updated lockfile rather than retained as a second framework.

Development uses loopback port 5173; built preview uses loopback port 4173, both
with strict port selection. No environment variables are required for defaults.
The later [local runtime setup](#local-runtime-configuration) adds Node startup,
the `/ws` proxy, and same-origin built serving. Two-client game message exchange
remains pending S1 work. The transport factory and `ws` pin are recorded in the
compression section. No game messages are dispatched.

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
[createGameWebSocketServer(server)](../../src/server/websocket.ts), using the
public `WebSocketServer` constructor from `ws` **8.22.0**, pinned in package.json
and package-lock.json. The factory attaches `/ws` upgrade handling to a supplied
HTTP server. Its caller owns connection handlers, validation, admission, and
shutdown. [Application startup](#local-runtime-configuration) now supplies those
resource lifecycles and a Vite proxy; there is no game dispatcher.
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

[websocket.test.ts](../../tests/server/websocket.test.ts) uses the real factory
with an isolated echo fixture. It checks compression offers/negotiation, Unicode
text, inclusive whole/fragmented byte boundaries, oversize connection isolation,
and rejection of upgrades outside `/ws`. Run the existing `npm test` command;
these tests need loopback sockets. The standalone common-contract command still
requires no installed dependencies or sockets.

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
| Vite development/preview | Loopback ports 5173/4173; strict ports; both proxy exactly `/ws` (including its query string) to the configured backend with WebSocket support |
| Environment | Process environment only; no environment file loaded. Set backend overrides consistently on backend and Vite commands. Wildcard bind addresses use loopback as the proxy target |
| Built serving | Node serves only files within `dist/`, including `/` as `index.html`; supports GET/HEAD and asset MIME types, rejects traversal/escaping symlinks, and returns 404 for unknown routes |
| Startup/shutdown | Development watches the backend; built startup fails if `dist/index.html` is missing. Occupied ports fail. SIGINT/SIGTERM close HTTP connections and terminate transport sockets |

[config.ts](../../src/server/config.ts) shares backend settings with
[vite.config.ts](../../vite.config.ts). [application.ts](../../src/server/application.ts)
owns HTTP/transport resources; [main.ts](../../src/server/main.ts) handles startup
and signals. Paths resolve from the entry file, independently of the shell's
working directory. There are no sessions, heartbeat scheduling, event dispatch,
or application messages yet. Receiver errors remain local to their connection.
Transport shutdown is separate from the eventual healthy-session departure rules.

**Reason/impact:** This completes the missing local startup boundary and gives
future admission/protocol code a real server to attach to. The root
[README commands](../../README.md#run-the-frontend-shell) are executable.
Hosting, TLS termination, deploy configuration, schema/admission integration,
and four-player/performance qualification remain open. S1 is not fully Done.

**Verification on 2026-10-11:** macOS 15.7.1 arm64, Node 24.21.0, npm 11.16.0.
The root and a separate locked-install checkout passed all 59 Node tests and
the Vite production build. Clean `npm ci` completed with zero reported vulnerabilities.
[Application checks](../../tests/server/application.test.ts) cover GET/HEAD/MIME
delivery, missing builds, source/traversal/symlink protection, occupied ports,
connection-local oversize failure, repeated shutdown, and two independent clients
exchanging Unicode text through the real Vite proxy with a test-only echo handler.
No echo handler is installed by application startup.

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
The root package/lock/runtime/Vite/HTML files, `src/client/main.ts`, and
`src/server/{websocket,config,application,main}.ts` with transport/application tests
now exist.
The standalone `src/shared/protocol/common.ts`, its JSON fixtures, and Node
checks also exist; see [CONTRACT_CHECKS.md](CONTRACT_CHECKS.md). This is not
a playable game. The future TEST_PLAN.md remains planned.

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
| [GAME_RULES.md](../product/GAME_RULES.md) | Selected provisional lobby policy, approved movement/controls, bomb/life/upgrade/outcome/departure rules, room assignment/admission, shared map rules, and planned checks; record remaining decisions as agreed | Bader approved sections 4–7 on 2026-10-10; Qasim maintains gameplay and Hussain contributes sessions under the Approved coding split; evaluator clarification remains pending for lobby timing |
| [ASSETS.md](../art/ASSETS.md) | Confirmed Breaking Bad theme, shared style decisions, sprite owners/checklist, sizes/states, file paths, sources/credits or AI records, and status | Created; each owner maintains their groups, Bader coordinates; samples Day 4, required files Day 7 |
| [STYLE_GUIDE.md](../art/STYLE_GUIDE.md) | Bombing Bad industrial pixel-art palette, isometric DOM presentation, top HUD, corrected pickup mapping, and generation prompts | Bader supplied direction on 2026-10-10; all three review references, sample integration, dimensions, and performance before full production |
| `docs/planning/TEST_PLAN.md` (planned) | Map PRD requirements and replay scope to manual/automated checks; record browsers/machines, four-player tests, performance evidence, failures, and fixes | Each person adds checks as features arrive; use it together on Days 11–12 |

Keep these short and useful. PRD remains the product requirement reference;
PROJECT_PLAN remains the task/date reference; README remains the setup reference.
Record decisions/reasons in the relevant document rather than repeating the same
rule in several places. A separate contribution guide or decision-log folder can
wait until there is enough material to justify it.
