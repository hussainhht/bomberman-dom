# 01 · Original server architecture

> **Historical.** Written for Session 1. The first server was removed afterwards; the current
> state is in [Session 2](../session-2-cleanup/11_FINAL_REPORT.md).

This audit describes `beb2931b02f8725788c304f4e3fcab5e4c7ea137`, the clean
`main` checkout used to start `refactor/express-backend-migration`. File and
method names in this report refer to that revision. To inspect a historical
file, use e.g. `git show beb2931b:src/server/application.ts`.

## Entry points and ownership

```mermaid
flowchart LR
    Main["main.ts + config.ts"] --> Factory["application.ts / createApplication"]
    Factory --> Node["One node:http server"]
    Browser["Rel3c / app.ts"] -->|built frontend| Node
    Browser -->|development| Vite["Vite on loopback"]
    Vite -->|ws proxy| Node
    Browser <-->|same origin /ws| Node
    Node -->|request| Native["Exact GET checks and serveFrontend"]
    Native --> Dist["dist + per-app gzip cache"]
    Node -->|upgrade| WS["ws in noServer mode"]
    WS <--> Live["GameOrchestrator"]
    Live --> Registry["Clients, rooms, room codes, pending inputs"]
    Live --> Timing["Heartbeat, lobby stepper, fixed-step driver"]
    Live --> Rules["src/game deterministic rules"]
    Live --> Shared["src/shared types, protocol and validation"]
    Browser --> Shared
    Browser --> Local["Local bot connection"]
    Local --> Rules
```

- `npm start` serves built files. `npm run play` builds and starts with
  `--lan`. `npm run dev:server` uses `--dev`, with the UI served separately
  by `npm run dev`. Vite development and preview proxy only `/ws` with an
  optional query. Pages uses a separate local-only build.
- `main.ts` reads the host and port, determines the routed IPv4 address via a
  temporary UDP socket and ranks network interfaces. A wildcard bind enables
  invite addresses. Explicit environment values take precedence. Startup
  enables orchestration, although the factory default is transport-only.
- The factory checks for a built index before listening. It owns TCP
  listen/error handling, upgrade dispatch, a transport error handler and a
  per-peer error listener. SIGINT and SIGTERM detach both signal handlers and
  start shutdown. Startup failure logs the error, closes any application
  already returned and sets a failing exit code. Repeated closes share one
  promise. Baseline shutdown disposes orchestration, terminates WebSockets,
  closes the transport and then closes HTTP including active connections.
- The live orchestrator owns socket-to-client and heartbeat ID-to-socket maps,
  rooms and the code index **per instance**. Each room owns its members, bots,
  host selection, join queue, chat, deadlines, match and finale. The active
  match owns the timeline, movement paths, input queue, sequence tracking,
  pending requests and pause state. All disappear on process restart.

## HTTP contract

| Request | Original result |
| --- | --- |
| Exact `GET /health` | 200, `application/json`, `{"status":"ok"}` |
| Exact `GET /share-origin` | 200, same content type, object with `origin` set to the address or null, `Cache-Control: no-store` |
| Other GET and HEAD | Strip query, decode once. Serve a contained file when a frontend exists. HEAD omits bytes. Endpoint variants such as `HEAD /health` and `GET /health?x` take this path too |
| Frontend screens | `/`, `/solo`, `/lobby/ABCDEF`, `/match/ABCDEF`, `/results/ABCDEF` return index. Named screens accept a trailing slash. Codes here accept six mixed-case ASCII letters |
| Invalid path | Bad percent encoding, missing leading slash, NUL or backslash give 400. Missing frontend, parent traversal, resolved escapes, directories and missing files give 404 |
| Other methods reaching the request handler | Empty 405 with `Allow: GET, HEAD`, before decoding |
| Upgrade | Only `/ws` before the query reaches `handleUpgrade`. Other upgrade paths get HTTP 404 and close |

The file response uses an extension table, binary fallback, `nosniff` and
`no-cache` except for JS/CSS under `/assets/` with an eight-character hash
suffix (one year, immutable). HTML, JS, CSS, JSON and SVG vary by encoding.
The gzip token check is a case-sensitive word match. A quoted base-36
size/mtime ETag distinguishes compressed bytes. Only exact `If-None-Match`
equality produces 304. Gzip buffers are cached by real file path and ETag.
Plain files stream through a pipeline. Unexpected failures return an empty
500 before headers, or end the stream if committed.

## Live WebSocket dispatch

The protocol is version 1. The common parser checks JSON object shape, finite
numbers, version, a single colon in the event name and an object payload.
Malformed envelopes get `system:error` with `INVALID_MESSAGE`. Unknown valid
events can fall through silently. Individual handlers apply their own checks
for request IDs, membership, room, phase, authority and payload. A successful
common parse alone does not establish permission.

| Client events | Effects and server events |
| --- | --- |
| `clock:ping`, `rooms:watch` | `clock:pong` with receipt/send timestamps, `rooms:list` without private codes |
| `player:join`, `player:leave`, `player:resume` | Quick play, create, code, list entry and rematch use join modes. A private `request:result` carries seat data. Resume can issue `seat:moved` to the previous owner and restore chat, room or game state |
| `room:cancel-join`, `room:answer-join`, `room:ready`, `room:select-character`, `room:vote-map`, `lobby:move` | Pending admission, ready state, character exclusivity, countdown voting and walking feed revisioned `room:update` |
| `room:set-map`, `room:set-map-size`, `room:set-mode`, `room:set-visibility`, `room:set-bots`, `room:set-bot-difficulty` | Host-only settings with phase checks and room publication |
| `chat:send` | Validate text and allowance, append the line and broadcast `chat:message` before any acceptance result |
| `player:move`, `player:bomb`, `player:ability` | Validate context and queue for a step. Resolve private combat results before publishing the corresponding snapshot. Public stream is `game:start`, `game:update`, `game:end` |
| `game:pause-request`, `game:pause-vote`, `game:resume-request` | Private result and revisioned `game:pause-state` when state changes |

Player IDs and seat tokens are server UUIDs. Code admission uppercases input
and excludes I and O. Room codes are generated with up to 16 attempts.
Per-connection chat credit allows three messages initially and refills one
every two seconds. Each room retains 100 lines. A private room accepts at
most eight pending requests, with a 15-second cooldown after a decline.
Lists coalesce changes over 200 ms, cap output at 50 rooms and skip unchanged
text. Room broadcasts serialize once and filter members by current room.

## Room lifecycle

```mermaid
stateDiagram-v2
    [*] --> Waiting: admission creates room
    Waiting --> Waiting: join, controls, leave or seat recovery
    Waiting --> Countdown: wait expires, enough seats ready or full with two humans
    Countdown --> Waiting: departure drops roster below two
    Countdown --> Playing: resolve map vote at deadline
    Playing --> Results: authoritative outcome
    Results --> Waiting: eligible transfer to a separate rematch lobby
    Waiting --> [*]: empty
    Countdown --> [*]: empty
    Playing --> [*]: no humans or held seats left
    Results --> [*]: empty
```

The transfer arrow follows a player. Other members can remain in the old
results room. The first present member hosts, falling back to the first
member if all are away. The second human starts a 60-second wait by default.
All present humans ready with at least two occupied seats can start the
10-second countdown early. Walking stops for its final three seconds.
The match starts on the server independently of animations.

On connection close the server removes heartbeat and socket records,
withdraws pending admission and normally holds a seat for 30 seconds.
It clears that player's pending combat inputs. Away players receive bot
inputs. On expiry outside play, the member leaves. During play a stand-in
continues and the seat can still return while the room survives. Explicit
leave during play transfers the character to a bot if others remain.
Results retain a finale for reconnect. The live 60-second rematch reservation
does **not** expire the results room itself.

## Match lifecycle and scheduling

```mermaid
stateDiagram-v2
    [*] --> Running: createMatch and publish game start
    Running --> Voting: request with multiple eligible players
    Voting --> Running: decline, changed roster or expiry
    Voting --> Paused: unanimous
    Running --> Paused: sole eligible requester
    Paused --> Resuming: resume request or maximum duration
    Resuming --> Running: new wall timeline after countdown
    Running --> Finished: outcome
    Voting --> Finished: outcome while play continues
    Finished --> [*]: remove schedule and publish game end
```

- A 1-second heartbeat interval maintains transport probes. A new connection
  gets an immediate ping. A valid pong schedules another after 5 seconds.
  A 10-second window guards input and pong handling. A maintenance stall
  restarts the probe. Socket events are `message`, `pong`, `close` and `error`.
- One 30 Hz lobby interval advances changed scenes, with a 16-entry queue
  and five-step catch-up cap. Wait, countdown, away-seat and list updates
  use independent timeouts. Room deletion clears its timers, withdraws
  requests, forgets its scene, drops its code and unschedules its match.
- One rotating driver per orchestrator uses a timeout or immediate to reach
  the next deadline. Each pass allows up to five steps per room with a
  shared 5 ms work budget. It retains up to 60 steps of debt. Dropping
  older wall intervals does not advance logical ticks.
- Each step consumes intentions received by its interval start in order,
  then adds bot inputs. Movement expires after 500 ms. At most 32 combat
  inputs per player can be pending. The synchronous rules use supplied
  identities, seeds, movement intervals and ticks. The server accumulates
  movement paths and normally publishes every third 60 Hz tick, plus
  transitions, important changes, freeze and outcome. Initial sequence is 1.
- Voting lasts up to 15 seconds, with a 30-second requester cooldown.
  Freezing clears held movement and pending inputs. A pause lasts up to 60
  seconds, followed by 3 seconds of resuming. The existing driver handles
  these deadlines. No separate pause tick runs.

## Other consumers of the server modules

`connections.ts:trackConnections` is used by lower-level integration tests.
It allocates identity at connect, attaches `websocket.ts:handleRoomRequests`,
and owns a deadline wakeup, one-second fallback, departure callbacks, expiry
subscription, movement manager and per-transport connection registry.
`rooms.ts` has module-level maps and expiry subscribers. `websocket.ts` has a
weak room-publication cache. This path supports separate `room:create`,
`room:join`, `room:play-again`, `player:connected`, `player:joined` and
`room:expired` contracts. It uses a 20-second wait and explicit results
expiry. `matches.ts` indexes `movement-match.ts` by room and player.
`rule-session.ts` and `authoritative-delivery.ts` also have independent
fixtures. The production factory never calls `trackConnections`. Activating
it alongside the live orchestrator would duplicate listeners and change
protocol and timing behavior.

The client switches between a native WebSocket and a browser-local bot
connection. Its connection owns open/message/error/close handlers and
subscription cleanup. The session owns countdown display, chat timeout,
seat recovery and bounded reconnects. Clock synchronization samples the
connection separately from heartbeat. Replay capture and playback use
client workers. No server replay endpoint exists.
