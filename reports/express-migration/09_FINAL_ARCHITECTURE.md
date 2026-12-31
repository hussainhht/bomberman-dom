# 09 · Server architecture after the migration

> **Historical.** Written for Session 1. The first server was removed afterwards; the current
> state is in [Session 2](../session-2-cleanup/11_FINAL_REPORT.md).

Compare with the [original](01_CURRENT_ARCHITECTURE.md). The diagrams below were
drawn from the imports and calls in `src/server/`. The
[room](01_CURRENT_ARCHITECTURE.md#room-lifecycle) and
[match](01_CURRENT_ARCHITECTURE.md#match-lifecycle-and-scheduling) lifecycle
diagrams there still apply, because neither changed.

## Overview

```mermaid
flowchart LR
    Browser["Browser: Rel3c client"]
    Main["main.ts + config.ts"] --> App["application.ts"]
    subgraph Process["One Node process, one port"]
        App --> Server["node:http server"]
        Server -->|request| Express["http/app.ts: Express"]
        Express --> Files["http/frontend.ts: dist, ETag, gzip"]
        Server -->|"upgrade to /ws"| WS["realtime/transport.ts: ws"]
        WS --> Peers["realtime/peers.ts: sockets, heartbeat"]
        Peers --> Orch["orchestrator.ts: rooms, admission, dispatch"]
        Orch --> Match["match-inputs.ts, match-pause.ts"]
        Orch --> Rules["src/game: deterministic rules"]
    end
    Browser <-->|"page, /health, /share-origin"| Server
    Browser <-->|"/ws"| Server
```

Express answers ordinary requests only. A WebSocket upgrade never enters it: Node
raises `upgrade` on the same server and `application.ts` hands it to `ws`.

## An HTTP request

```mermaid
sequenceDiagram
    participant B as Browser
    participant N as Node server
    participant E as Express (http/app.ts)
    participant F as frontend.ts
    B->>N: GET /assets/index-….js
    N->>E: request
    alt exact GET /health or /share-origin
        E-->>B: 200 JSON
    else anything else
        E->>F: request
        F->>F: method, decode, stay inside dist, stat
        F-->>B: 200, 304, 400, 404 or 405
    end
    Note over E,F: Every failure ends in one place:<br/>empty 500, or a cut connection if bytes were already sent
```

Express would also answer `HEAD /health`, `/health?x` and `/health/`, add ETags to
JSON and send an HTML page on errors. The original did none of that, so the two
routes compare the exact address and replies use `writeHead` and `end`.
An address Express cannot parse runs no handler at all. The last callback gives
those to `frontend.ts` as well.

## A WebSocket message

```mermaid
sequenceDiagram
    participant C as Client
    participant P as peers.ts
    participant O as orchestrator.ts
    participant I as match-inputs.ts
    participant R as src/game
    C->>P: player:bomb
    P->>P: heartbeat allows it, note receipt time
    P->>O: record of this connection, text, time
    O->>O: parse, check room, match and membership
    O->>I: queue with the ID the connection owns
    Note over O,I: at most 32 waiting per player, a repeat changes nothing
    O->>I: at the next 60 Hz step, take what is due
    O->>R: stepMatch(inputs, logical time)
    R-->>O: new state and results
    O-->>C: private request:result
    O-->>C: game:update to the whole room
```

Every other event is answered inside the `orchestrator.ts` handler for its type.

## Who owns what

| Changing data | One owner |
| --- | --- |
| Open upgraded sockets, startup and shutdown | `application.ts` |
| Compressed copies of built files | the handler from `createFrontendHandler` |
| Connection list, listeners, heartbeat | `createPeers` |
| Rooms, codes, seats, chat lines, match state | `GameOrchestrator` |
| Queued input, requests waiting for a step, movement numbers | `MatchInputs`, one per match |
| Pause state, votes, cooldowns | `MatchPause`, one per match |
| Remembered pause answers (256, 30 s) | `PauseReplies`, one per connection |

Nothing is a module-level global, so two applications in one process stay separate.
A test starts two and closes one.

## Dependencies

```mermaid
flowchart TD
    main --> application
    main --> config
    application --> httpapp["http/app"]
    application --> frontend["http/frontend"]
    application --> transport["realtime/transport"]
    application --> orchestrator
    httpapp --> express(("express"))
    httpapp --> frontend
    transport --> ws(("ws"))
    orchestrator --> peers["realtime/peers"]
    orchestrator --> replies["realtime/replies"]
    orchestrator --> inputs["match-inputs"]
    orchestrator --> pause["match-pause"]
    orchestrator --> pr["pause-replies"]
    orchestrator --> lobby["lobby-movement"]
    orchestrator --> step["fixed-step"]
    orchestrator --> small["chat, room-codes"]
    orchestrator --> game["src/game"]
    orchestrator --> shared["src/shared"]
    peers --> heartbeat
    peers --> replies
    pause --> replies
    pr --> replies
    inputs --> game
    lobby --> game
    lobby --> shared
    small --> shared
```

Imports that only bring in types are left out. No arrow leads back, `src/game` and `src/shared` import nothing from the server,
and only `http/app.ts` imports Express.

## Why it stops here

- **Rooms and admission stay in `orchestrator.ts`** (1,442 lines before, about 1,200 now).
  Joining, leaving, hosting and starting change the same records in one step.
  Separate modules would have needed one shared object that all of them can write to.
- **No controllers, services, repositories or middleware chain.** Three kinds of
  address and no database give them nothing to hold.
- **No Helmet, CORS, body parser, `express.static` or compression package.** Each would
  change headers, redirects, ranges or caching that the client already relies on.
- **The older implementation is still in `src/server`** (`websocket.ts`, `connections.ts`,
  `rooms.ts`, `matches.ts` and four more). Its tests document earlier contracts and are
  not mine to delete. The running server no longer loads any of it, and
  `live-imports.test.ts` keeps it that way.
- **Express was requested, not needed.** The hand-written routing worked. Express adds
  packages to update and gives new routes a familiar place to go.
