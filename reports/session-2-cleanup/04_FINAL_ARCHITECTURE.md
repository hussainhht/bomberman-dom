# 04 · Architecture after the cleanup

One process, one HTTP server, one game server.

```mermaid
flowchart LR
  main --> application
  application --> http["http/app + http/frontend<br/>Express"]
  application --> transport["realtime/transport<br/>ws"]
  application --> orchestrator
  orchestrator --> peers["realtime/peers + heartbeat"]
  orchestrator --> start["room-start<br/>wait, countdown, vote"]
  orchestrator --> list["room-list"]
  orchestrator --> lobby["lobby-movement"]
  orchestrator --> chat
  orchestrator --> runner["match-runner"]
  runner --> inputs["match-inputs"]
  runner --> pause["match-pause"]
  runner --> step["fixed-step"]
  runner --> rules["src/game<br/>rules, no clock, no network"]
```

| | Original | Session 1 | Now |
| --- | ---: | ---: | ---: |
| Server files | 16 | 25 | 21 |
| Server lines | 4,086 | 4,279 | 2,323 |
| of these, the first server | 1,951 | 1,958 | 0 |
| `orchestrator.ts` | 1,442 | 1,200 | 593 |

The full list of modules and the state each owns is in
[ARCHITECTURE.md](../../docs/technical/ARCHITECTURE.md#current-server-modules).

## What was taken out of the orchestrator, and why

| Module | Reason |
| --- | --- |
| `match-runner.ts` | The match had many writers. Now only this file sets a room's match, its sequence and its rematch, and a test checks it. The orchestrator still updates who may join the rematch |
| `room-start.ts` | The wait, the countdown and the map vote share two timers. They can be read and stopped in one place |
| `lobby-movement.ts` | Lobby steps run on their own clock and need nothing but the room |
| `room-list.ts` | The list of open rooms has its own subscribers and delay |
| `chat.ts` | One function with an allowance per connection |
| `room.ts` | What a room is, and the one place that writes `room:update` |

Admission, seats and settings stay together in the orchestrator: they change the same record
in one step, and splitting them needed a shared object that everything could write to.

## Held in place by a test

`tests/server/architecture.test.ts` fails when:

1. a source file is loaded by nothing;
2. a retired module or the old switch comes back;
3. a layer imports against its direction, or the rules read a clock or random number of their own;
4. Express is used outside `http/`, `ws` opened outside `realtime/transport.ts`, or a package is used
   without being declared or declared without being used;
5. there is a second HTTP server, WebSocket server, Express application or entry point;
6. one of 13 named room fields gets a second writer (the match, its sequence, finale and rematch, the lobby
   timers and vote, lobby positions, chat), or server modules import each other in a circle.

Two fields are shared on purpose. `phase` is set where each phase begins: `room-start.ts` for the
countdown, the orchestrator for waiting and playing, `match-runner.ts` for the results. `players` belongs to the
orchestrator, but the match runner drops the people who never came back when a match ends.

Eight deliberate violations were tried and all eight were caught.
