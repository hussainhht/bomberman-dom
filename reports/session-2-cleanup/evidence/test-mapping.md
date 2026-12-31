# Every test of the removed server files, and where its behaviour is checked now

`admission 5` is the fifth test in `tests/server/admission.test.ts`; `room-lifecycle`, `room-chat` and
`match-delivery` work the same way. COVERED: an existing test already proved it. MIGRATED: a new test
against the live server proves it. RETIRED: the behaviour was changed by a decision or was internal to the
removed code. "See 03" is [03](../03_MIGRATED_FUNCTIONALITY.md).

| Removed file | Old test | What it protected | Result | Checked now by, or why not |
| --- | --- | --- | --- | --- |
| matches | match starts once, members only | one start per room | MIGRATED | match-delivery 1 |
| matches | updates go to the mover's room only | rooms are isolated | MIGRATED | match-delivery 1, match-delivery 2 |
| matches | movement outside own match ignored | no cross-match control | MIGRATED | match-delivery 2 |
| matches | at most five steps per room per pass | catch-up yields | COVERED | `orchestrator-timing`: "the live scheduler preserves contact across catch-up…" |
| matches | work budget stops a pass, no step lost | server stays responsive | MIGRATED | match-delivery 4 |
| matches | rooms take turns | fairness | MIGRATED | match-delivery 4 |
| matches | departure stops input and publication | leaver is out | MIGRATED | match-delivery 5; `hybrid-room`: "a match stops when the last person leaves its bots behind" |
| matches | automatic driver, dispose stops timers | match runs, shutdown is clean | COVERED | `orchestrator`: "two players trigger countdown, game:start, movement, bombs, and game:end"; `orchestrator-timing`: "a capped stall yields in both rooms…" |
| matches | four members get same start, limit, time | all see one match | COVERED | `combat-replay-integration`: "four real clients share combat…". The limit field is no longer sent |
| matches | later match is a new match | fresh ID and clock | COVERED | `orchestrator-timing`: "a wire rematch spawns separated players…", "catch-up respects receipt and expiry…". Live `seq` starts at 1, not 0 |
| movement-match | intention reaches the movement rule | 100 ms moves 0.3 tile, sender only | COVERED | `match.test`: "combat holds movement between 100 ms refreshes…"; match-delivery 2 for sender only |
| movement-match | free space, 3 tiles per second | speed | COVERED | same `match.test` |
| movement-match | walls and map edges stop flush | no walking through walls | MIGRATED | match-delivery 2 |
| movement-match | intact block stops flush | blocks are solid | MIGRATED | match-delivery 2 |
| movement-match | corner assistance slides past a pillar | easy turning | COVERED | `movement-compat.test`: "corner assistance nudges only far enough…"; `match.test`: "combat steps retain an early turn…" |
| movement-match | distance depends on time, not packets | spam adds no speed | COVERED | `match.test`: "multiple intentions cannot multiply travel…" |
| movement-match | direction change applies next step | no backdating | COVERED | `orchestrator-timing`: "catch-up respects receipt and expiry…"; `match-control`: "inputs wait for their step…" |
| movement-match | refreshes keep moving, stop at 500 ms | stale input stops | COVERED | `match.test`: "movement stops immediately, turns on new input and expires…" |
| movement-match | expired at the deadline, catch-up cannot restore | stale input stays stale | COVERED | `orchestrator-timing`: "pending combat work has a per-connection ceiling and expired queued turns settle…" |
| movement-match | fresh input resumes without replaying the gap | no jump after idle | MIGRATED | match-delivery 2 |
| movement-match | explicit stop settles | stop works | COVERED | `match.test`: "movement stops immediately…" |
| movement-match | duplicate, older, wrong or departed input | cannot steer or renew | MIGRATED | match-delivery 2; `match-control`: "inputs wait for their step…" |
| movement-match | departed body stays, input cleared | abandoned character | RETIRED | Changed rule: a bot takes over (`seats`: "leaving a match never ends it for the others…") |
| movement-match | update every third step, one sequence | publish rate | MIGRATED | match-delivery 1 |
| movement-match | confirmation settles only after application | client reconciliation | COVERED | `orchestrator-timing`: "catch-up respects receipt and expiry…" (`ackSeq`). The other fields are old-only |
| movement-match | backlog over 1 s drops oldest steps | no fast-forward after a stall | COVERED | `orchestrator-timing`: "a capped stall yields in both rooms…" |
| movement-match | many intentions, bounded queue | bounded memory | RETIRED | Changed: live caps at 32 and drops the newest (`match-inputs.ts`; `orchestrator-timing` "…per-connection ceiling…") |
| movement-match | start holds map data and corner starts | correct spawns | COVERED | `match.test`: "createMatch initializes…", "selected lobby sizes…" |
| movement-match | start publishes the 300,000 ms limit | match length | RETIRED | Live sends no limit; the client has its own constant. The limit is enforced: `orchestrator-timing` "a delayed pass executes the 18,000th step once…" |
| movement-match | match time advances only with steps | stall does not use up time | COVERED | `orchestrator-timing`: "a capped stall yields…" |
| movement-match | at most one publication per step | ticks never repeat | COVERED | `orchestrator-timing`: "catch-up respects receipt and expiry…" (ticks strictly rise) |
| movement-match | fresh match has its own timing | rematch starts at zero | COVERED | `orchestrator-timing`: "a wire rematch spawns separated players…" |
| movement-match | grid is the selected size | map size choice | COVERED | `orchestrator`: "host map size and destination reach the authoritative arena…" |
| movement-sync | same positions, other room sees nothing | sync and isolation | MIGRATED | match-delivery 1, match-delivery 2. The old sender fixture is old-only |
| movement-sync | malicious client | no teleport, spoofing or replay | MIGRATED | match-delivery 2, match-delivery 6. Error replies are no longer sent |
| movement-sync | four clients, same ID, limit and time | one shared match | COVERED | `combat-replay-integration`: "four real clients…"; match-delivery 1 for match time |
| movement-sync | client cannot change the limit | fixed limit | RETIRED | No input path exists; `MATCH_LIMIT_MS` is a constant in `match.ts`. match-delivery 2 shows extra claims are ignored |
| authoritative-delivery | full snapshots and ordered transitions | effects shown once | MIGRATED | match-delivery 3; `combat-replay-integration` for full state |
| authoritative-delivery | one final publication | match ends once, results replay | COVERED | `orchestrator-timing`: "a capped stall yields…", "…18,000th step…"; `seats`: "a refresh on the results shows them again" |
| authoritative-delivery | bad rule frames do not publish | internal validation | RETIRED | Old delivery port; live publishes rule state directly |
| authoritative-delivery | rule port, identities, bounded queues | internal port | RETIRED | Private API. Queue limits: `orchestrator-timing` and `match-control` |
| chat | bucket burst, refill, cap | rate limit | MIGRATED | room-chat 1 |
| chat | one room receives, another does not | chat isolation | MIGRATED | room-chat 2 |
| chat | failures and spoofed fields spend nothing | fair limit, no impersonation | MIGRATED | room-chat 2, room-chat 3. Extra fields are now ignored rather than refused |
| chat | refill and duplicate requests | refill; no double post | MIGRATED | room-chat 1, room-chat 3. A repeated request is a new line live, see 03 |
| chat | text boundaries, Arabic, emoji, markup | literal safe text | MIGRATED | `contracts/chat.test`: "chat visible boundary", "chat byte boundary"; live use in room-chat 2, room-chat 3 |
| chat | history cap, order, sender, sent at join | history | MIGRATED | room-chat 5, room-chat 6 |
| chat | playing/results, rematch, allowance | chat across phases | MIGRATED | room-chat 4 |
| chat | phases; history destroyed at 60 s | chat by membership | RETIRED | 60 s expiry changed (`POST_MATCH.md`, 2026-12-24); phases are in room-chat 4; closure: `orchestrator`: "a finished room stays open…" |
| chat | two rooms isolated, no relabelling | isolation, stable names | MIGRATED | room-chat 2, room-chat 5 |
| chat | late rematch return gets destination history | histories stay separate | MIGRATED | room-chat 4, room-chat 6 |
| chat | scenarios A–H | limit not reset by phase or room | MIGRATED | room-chat 1, room-chat 3, room-chat 4 |
| connections | logs connect and disconnect | server log | RETIRED | Live logs no connections |
| connections | two clients logged independently | one leaving does not affect another | COVERED | `realtime-dispatch`: "an oversized live message closes only its sender…" |
| connections | oversized message logged, server continues | survives bad input | COVERED | `application.test`: "receiver failure stays local…" |
| connections | two connections get distinct UUIDs | server identity | MIGRATED | match-delivery 6 |
| connections | client IDs cannot replace identity | no spoofing | MIGRATED | match-delivery 6, match-delivery 2 |
| connections | UUID collision retried | internal | RETIRED | Live uses `randomUUID` without a registry |
| connections | departure releases identity | new connection, new ID | RETIRED | Changed: the seat is held for return (`seats`: "a refresh in the lobby keeps the seat…") |
| connections | join reaches the transport | old transport wiring | RETIRED | Old message shape and internal record |
| websocket | uncompressed text (loop of 2) | no compression | MIGRATED | match-delivery 7 |
| websocket | accepts 8191/8192, whole or fragmented (4) | size limit | MIGRATED | match-delivery 7 (8192) |
| websocket | 8193 closes only that connection (2) | size limit | MIGRATED | match-delivery 7 |
| websocket | rejects upgrades outside `/ws` | one game path | COVERED | `application-routing`: "the sole WebSocket route…"; `http-contract`: "only the exact upgrade path accepts a query…" |
| lobby-countdown | 1. zero or one player | Alone, nothing starts | COVERED | `live-play.test.ts`: "two or three players wait for others before the shared countdown"; `hybrid-room.test.ts`: "three bots never start a room for one person who is not ready" |
| lobby-countdown | 2. second player starts one wait | Second person starts the wait | MIGRATED | room-lifecycle 2. Changed from 20 s to 60 s (LOBBIES.md, Ready and the wait) |
| lobby-countdown | 3. third keeps the deadline | Arrival does not move the wait | COVERED | `live-play.test.ts`: "two or three players wait…" |
| lobby-countdown | 4. fourth ends the wait | Countdown at once; old wait is dead | MIGRATED | room-lifecycle 2, room-lifecycle 3 |
| lobby-countdown | 5. two at wait deadline | Countdown starts | COVERED | `live-play.test.ts`: "two or three players wait…" |
| lobby-countdown | 6. three at wait deadline, once | One countdown, one match | MIGRATED | room-lifecycle 3 |
| lobby-countdown | 5b. late pass never extends | Maintenance delay adds no time | RETIRED | The live server has no maintenance pass. A timer starts the countdown |
| lobby-countdown | 7. third joins countdown | Deadline kept | MIGRATED | room-lifecycle 3 |
| lobby-countdown | 8. fourth joins countdown | Deadline kept | MIGRATED | room-lifecycle 3 |
| lobby-countdown | 8b. fourth after wait expiry, before maintenance | Admission applies due deadlines first | RETIRED | Order inside the old supplied-time code. Keeping the deadline is in room-lifecycle 3 |
| lobby-countdown | 9. leave with two or more | Wait or countdown keeps its deadline; host passes on | MIGRATED | room-lifecycle 4, room-lifecycle 5 |
| lobby-countdown | 9b. survivors start on time | No restart | MIGRATED | room-lifecycle 4 |
| lobby-countdown | 10. below two cancels | Back to waiting, no timer | MIGRATED | room-lifecycle 6 |
| lobby-countdown | 11. later pair gets a fresh wait | Old timer never resumes | MIGRATED | room-lifecycle 6 |
| lobby-countdown | 12. deadline starts match, closes admission | Match starts, late join refused | MIGRATED | room-lifecycle 3. Refusal code is now `MATCH_ALREADY_STARTED` |
| lobby-countdown | 12b. one delayed pass catches up | Single match after a stall | RETIRED | No pass-based catch-up for lobby timers |
| lobby-countdown | 13. same due time again | No second match | MIGRATED | room-lifecycle 3 |
| lobby-countdown | 13b. departure after start | No lobby timer reopens | COVERED | `seats.test.ts`: "leaving a match never ends it for the others, and the seat is really gone" |
| lobby-countdown | 14. stale callback of a cancelled countdown | Cannot start a match | MIGRATED | room-lifecycle 6 |
| lobby-countdown | 14b. emptied or deleted room | Stays dead | MIGRATED | room-lifecycle 7 |
| lobby-countdown | 15. fifth admission | `ROOM_FULL`, deadline unmoved, Quick play elsewhere | MIGRATED | room-lifecycle 10 |
| lobby-countdown | join and due deadline at the same instant | Deadline resolves first | RETIRED | Supplied-time ordering; the live server has real timers |
| countdown-sync | clock probe before joining | Server time, no membership | MIGRATED | room-lifecycle 1 |
| countdown-sync | malformed or wrong-direction clock messages | Connection unharmed | MIGRATED | room-lifecycle 1. The old error reply is gone |
| countdown-sync | four clients, one countdown | Same server deadline for all | MIGRATED | room-lifecycle 2. Client clock maths stays in `tests/client/{clock,countdown}.test.ts` |
| countdown-sync | wait expiry, then server starts the match | Late arrivals share the deadline; late join refused | MIGRATED | room-lifecycle 3 |
| countdown-sync | departure keeps or cancels | As 9–11 above | MIGRATED | room-lifecycle 4, room-lifecycle 5, room-lifecycle 6 |
| countdown-sync | forged start, phase or deadline | Nothing changes | MIGRATED | room-lifecycle 8 |
| countdown-sync | two rooms separate | Own code, count, deadline | MIGRATED | room-lifecycle 9 |
| rematch | membership owns the normalized name | Unique however typed; freed on leave | MIGRATED | room-lifecycle 11 |
| rematch | claims are room-local | Same name allowed in another room | MIGRATED | room-lifecycle 11. Reused room ID is internal |
| rematch | results retain names, rematch protects roster | Seats and names kept for returners | MIGRATED | room-lifecycle 14; names: admission 15 |
| rematch | return atomically moves the name | One room per person, no second allocation | MIGRATED | room-lifecycle 14, room-lifecycle 16. A repeat request is now refused |
| rematch | reserved seats cannot be filled | Arrivals get `ROOM_RESERVED` | MIGRATED | room-lifecycle 14 |
| rematch | nickname never authorizes a return | A name gives no rights | MIGRATED | room-lifecycle 14 |
| rematch | Leave releases claim and reservation | No way back; seat freed | MIGRATED | room-lifecycle 15; the seat and name: admission 15 |
| rematch | expiry strict at 60 s | Seats open at exactly 60 s | MIGRATED | room-lifecycle 14 |
| rematch | expired results cleaned, no eligibility | Old room closes after 60 s | RETIRED | Changed: the room stays until the last person leaves (POST_MATCH.md, 2026-12-24; `orchestrator.test.ts`: "a finished room stays open…") |
| rematch | expiry cannot revive via untimed calls | Internal API | RETIRED | Old function signatures only |
| rematch | late healthy return | Same room and identity, no reservation | MIGRATED | room-lifecycle 14 |
| rematch | Leave after expiry | No late return | MIGRATED | room-lifecycle 15 |
| rematch | failed allocation and closed destination | Refused player keeps their results seat | MIGRATED | room-lifecycle 16. Forced allocation failure is an old internal hook |
| rematch | destination cleanup and recreate | Empty rematch room replaced | MIGRATED | room-lifecycle 15 |
| rematch | destination deleted after results expiry | No orphan claim | RETIRED | Results no longer expire; replacement is in room-lifecycle 15 |
| rematch | fresh admission after expiry | Joining elsewhere ends eligibility | MIGRATED | room-lifecycle 15 |
| rematch | racing claims and returns | One name owner, one rematch room | MIGRATED | room-lifecycle 11, room-lifecycle 16 |
| rematch | empty finished or countdown cleanup | Empty rooms deleted | MIGRATED | room-lifecycle 7, room-lifecycle 15. `deleteEmptyRoom` itself is internal |
| rematch | repeated matches | New room each time, old ones released | MIGRATED | room-lifecycle 16 |
| lobby-movement | collision, receipt order, stale stop, departure reset | Lobby walking rules | MIGRATED | room-lifecycle 13. Collision: `lobby-integration.test.ts`: "real clients share restaurant collisions…" |
| lobby-movement | invalid configuration | Bad tuning rejected | RETIRED | The movement values are constants now; there is nothing to configure |
| lifecycle-network | silent peer, late input | One departure, late message ignored | MIGRATED | room-lifecycle 12 |
| lifecycle-network | start near the deadline | Not early, not late | COVERED | `lobby-integration.test.ts`: "boarding and departing accept late joins, reject walking and start the real four-player match on the original deadline" |
| lifecycle-network | oversize, 1009 | Only the sender is closed | COVERED | `realtime-dispatch.test.ts`: "an oversized live message closes only its sender with status 1009". Changed: the seat is normally held |
| lifecycle-network | five clients, lobby positions | Four per room, shared positions, forged and boarding input ignored | MIGRATED | room-lifecycle 10, room-lifecycle 13, plus `lobby-integration.test.ts`: "default /ws shares four lobby avatars…" and the boarding test above |
| lifecycle-network | final state, rematch, expiry notice | Shared rematch, reserved seats, refusal once started | MIGRATED | room-lifecycle 14, room-lifecycle 16. `room:expired` is retired (POST_MATCH.md, 2026-12-24) |
| lifecycle-network | one returnee waits past expiry | Late return joins the same room | MIGRATED | room-lifecycle 14 |
| lifecycle-network | socket closure, shutdown, recreation | One departure; old rooms and seats gone | COVERED | `seats.test.ts`: "a refresh in a match…"; `orchestrator-timing.test.ts`: "a capped stall yields in both rooms…". Unknown code and token: room-lifecycle 7 |
| rooms | create a room manually | new room has default settings | MIGRATED | admission 11 |
| rooms | selection uses creation order | oldest open room first | MIGRATED | admission 1 |
| rooms | membership and nickname conflicts | one seat per person, unique names | MIGRATED | admission 5 |
| rooms | departure cleanup | only an empty room closes | MIGRATED | admission 11; "repeatable delete" is internal |
| rooms | add one player | a join seats you | COVERED | `orchestrator.test.ts`: "orchestrator: player joins, receives accepted result and room:update" |
| rooms | add up to four | four seats | MIGRATED | admission 4 |
| rooms | remove a player | others stay, place reusable | COVERED | `client/lobby-integration.test.ts`: "default /ws shares four lobby avatars, accepts intentions only, stops stale input and removes departures", admission 9 |
| rooms | state follows joins and leaves | rooms independent | MIGRATED | admission 7, admission 9 |
| rooms | reject a fifth | full room unchanged | MIGRATED | admission 3, admission 4 |
| lobbies | Quick play creates then joins oldest | public matchmaking | MIGRATED | admission 1; `orchestrator.test.ts`: "orchestrator: two players trigger countdown, game:start, movement, bombs, and game:end" |
| lobbies | oldest eligibility | skip private, full, playing, finished | MIGRATED | admission 1 |
| lobbies | concurrent last-slot Quick play | never five | MIGRATED | admission 4 |
| lobbies | name conflict does not reroute | refused in the chosen room | MIGRATED | admission 5 |
| lobbies | nickname validated before allocating (loop) | bad name creates nothing | MIGRATED | admission 5 |
| lobbies | Create lobby makes private Host | code-only room | COVERED | `client/lobby-integration.test.ts`: "Create Lobby stays private; code admission targets it and chat stays in that room"; also admission 1 |
| lobbies | code reaches public/private (loop) | trim and lowercase accepted | MIGRATED | admission 2 |
| lobbies | invalid code (loop) | refused, no fallback | MIGRATED | admission 3 |
| lobbies | unknown/deleted/expired codes | refused | MIGRATED | admission 3, admission 11. Expiry retired: finished rooms stay (POST_MATCH 2026-12-24, `orchestrator.test.ts`: "orchestrator: a finished room stays open for the people in it and closes behind the last one") |
| lobbies | playing/finished target (loop) | closed to admission | MIGRATED | admission 3 |
| lobbies | full target and name collision | refused without change | MIGRATED | admission 3, admission 5 |
| lobbies | code join never transfers a member | must leave first; repeat keeps seat | MIGRATED | repeat: admission 2 |
| lobbies | waiting/countdown deadlines | late joins keep the deadline; start closes | COVERED | `client/lobby-integration.test.ts`: "boarding and departing accept late joins, reject walking and start the real four-player match on the original deadline", `live-play.test.ts`: "two or three players wait for others before the shared countdown"; admission 3, admission 8. Deadline applied on request is internal (live uses timers) |
| lobbies | departures preserve deadlines | cancel below two, host passes on | MIGRATED | admission 9, admission 10; `live-play.test.ts`: "dropping below two players cancels the wait and a later arrival gets a full one" |
| lobbies | rematch inherits visibility (loop) | new code, host, kept seats and names | MIGRATED | admission 13, admission 14 |
| lobbies | generated codes are unique | six letters, no I or O | MIGRATED | admission 12 |
| lobbies | forced collisions (loop) | at most 16 tries | MIGRATED | admission 12 |
| lobbies | UUID collision / random failure | no partial room | RETIRED | fault injection into the old store |
| lobbies | deleting frees the code | code reusable | MIGRATED | admission 12 |
| lobbies | concurrent private creations | different codes | MIGRATED | admission 12 |
| lobbies | failure after allocation rolls back | no leftovers | RETIRED | injected through the old allocator callback |
| lobbies | one code survives every phase | code is stable | MIGRATED | admission 7, admission 8, admission 9, admission 3 |
| lobbies | shared rematch allocates once | one destination | MIGRATED | admission 13 |
| lobbies | mixed last-slot race (loop) | code and Quick play, one winner | MIGRATED | admission 4 |
| lobbies | Host transfer (loop) | old host loses authority | MIGRATED | admission 9; `seats.test.ts`: "someone away does not block the ready people, and the host's controls pass on meanwhile" |
| lobby-admission | private/public create, join, transfer, clean | basic flow | MIGRATED | admission 2, admission 9, admission 11; `client/lobby-integration.test.ts`: "Create Lobby stays private; code admission targets it and chat stays in that room" |
| lobby-admission | failed allocation cached | 16 tries, then retry works | MIGRATED | admission 12; no cached reply live |
| lobby-admission | simultaneous last-slot codes | one in, one "full" | MIGRATED | admission 4 |
| lobby-admission | failures and spoofs never route elsewhere | refused, still usable | MIGRATED | admission 3, admission 5, admission 6 |
| lobby-admission | maintenance publishes countdown closure | wait, countdown, start | COVERED | `client/lobby-integration.test.ts`: "boarding and departing accept late joins, reject walking and start the real four-player match on the original deadline", `live-play.test.ts`: "two or three players wait for others before the shared countdown" |
| lobby-admission | cancelled countdown, fresh wait | nothing stale starts | MIGRATED | admission 10; `live-play.test.ts`: "dropping below two players cancels the wait and a later arrival gets a full one" |
| lobby-admission | friend's code beats Quick play order | code targets its room | MIGRATED | admission 2 |
| lobby-admission | code failure with a public room open (loop) | stays unjoined | MIGRATED | admission 3 (full, playing, finished), admission 14 (reserved). Expired retired (`orchestrator.test.ts`: "orchestrator: a finished room stays open for the people in it and closes behind the last one") |
| lobby-admission | duplicate joins | one member, one wait | MIGRATED | admission 2; `live-play.test.ts`: "two or three players wait for others before the shared countdown" |
| lobby-admission | empty room cleanup (loop) | timers and code gone | MIGRATED | admission 11 |
| lobby-controls | host picks 15/13/11 | size choice and lock | MIGRATED | admission 7, admission 8; `orchestrator.test.ts`: "host map size and destination reach the authoritative arena; invalid and late changes are rejected" |
| lobby-controls | clients agree on the room | same view for all | MIGRATED | admission 7, admission 9 |
| lobby-controls | non-host and invalid requests | nothing changes | MIGRATED | admission 7 |
| lobby-controls | Private excludes Quick play | code works for both | MIGRATED | admission 1, admission 2 |
| lobby-controls | Host leave/disconnect (loop) | authority passes, no restart | MIGRATED | admission 9; disconnect holds the seat (LOBBIES "Returning to a seat", `seats.test.ts`: "someone away does not block the ready people, and the host's controls pass on meanwhile") |
| lobby-controls | map locks at deadline | visibility stays open | MIGRATED | admission 8 |
| lobby-controls | fourth starts countdown | settings unchanged | MIGRATED | admission 4 |
| lobby-controls | cancellation keeps the map | host can edit again | MIGRATED | admission 10 |
| lobby-controls | empty lobby resets | new lobby gets defaults | MIGRATED | admission 11 |
| lobby-controls | rematch keeps the map (loop) | arena, visibility, first returner hosts | MIGRATED | admission 13 |
| join | joins through room mutation | same id, reply before update | COVERED | `orchestrator.test.ts`: "orchestrator: player joins, receives accepted result and room:update", `orchestrator.test.ts`: "orchestrator: rematch transfers eligible participants to a shared rematch room with fresh code and preserved player UUID"; admission 2 |
| join | invalid, unknown, binary messages | create nothing | MIGRATED | admission 5, admission 6; unknown types get no reply by design (`realtime-dispatch.test.ts`: "dispatch preserves chat publication, private reply, error and clock order") |
| join | forged fields, name conflicts | ignored, no reroute | MIGRATED | admission 5, admission 6 |
| join | four-player cap routes fifth | overflow room, updates stay in their room | MIGRATED | admission 1, admission 4; `client/lobby-integration.test.ts`: "Create Lobby stays private; code admission targets it and chat stays in that room" |
| join | departure removes membership (loop) | roster updates once | COVERED | `client/lobby-integration.test.ts`: "default /ws shares four lobby avatars, accepts intentions only, stops stale input and removes departures", `realtime-dispatch.test.ts`: "an oversized live message closes only its sender with status 1009" |
| join | disconnect before joining | no trace | COVERED | `realtime-disposal.test.ts`: "a closed connection is forgotten" |
| join | room UUID collision, closed rooms | closed rooms not joined | RETIRED | UUID collision is internal; closed rooms in admission 1 |
| join | oversized request after join | 1009, normal departure | COVERED | `realtime-dispatch.test.ts`: "an oversized live message closes only its sender with status 1009" |
| join | racing name claim | one winner | MIGRATED | admission 5 |
| join | departure frees nickname (loop) | name reusable | MIGRATED | admission 5 |
| join | four returnees share one room | one seat each | MIGRATED | admission 13, admission 14 (not four at once) |
| join | idle results expiry | results expire | RETIRED | results stay open (POST_MATCH 2026-12-24, `orchestrator.test.ts`: "orchestrator: a finished room stays open for the people in it and closes behind the last one") |
